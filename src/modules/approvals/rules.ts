import type {
  ApproverDecision,
  ClientUser,
  Deliverable,
  DeliverableAnnotation,
  DeliverableVersion,
} from '../../shared/types/domain';
import { assertPermission, assertRecordAccess } from '../clients/permissions';

export interface DeliverableActionCounts {
  waitingApproval: number;
  inAgencyAdjustment: number;
  approvedOrScheduledOrPublished: number;
  inProduction: number;
  total: number;
}

/**
 * Separates items waiting on client decision (`waiting_approval`) from items already
 * returned to agency execution (`adjustment_requested`).
 */
export function countDeliverablesByActionState(deliverables: Deliverable[]): DeliverableActionCounts {
  let waitingApproval = 0;
  let inAgencyAdjustment = 0;
  let approvedOrScheduledOrPublished = 0;
  let inProduction = 0;

  for (const item of deliverables) {
    if (item.status === 'waiting_approval') waitingApproval += 1;
    else if (item.status === 'adjustment_requested') inAgencyAdjustment += 1;
    else if (item.status === 'in_production') inProduction += 1;
    else approvedOrScheduledOrPublished += 1;
  }

  return {
    waitingApproval,
    inAgencyAdjustment,
    approvedOrScheduledOrPublished,
    inProduction,
    total: deliverables.length,
  };
}

export function appendDecisionHistory(
  history: ApproverDecision[],
  entry: ApproverDecision,
): ApproverDecision[] {
  const exists = history.some(
    (item) =>
      item.userId === entry.userId &&
      item.versionNumber === entry.versionNumber &&
      item.decidedAt === entry.decidedAt &&
      item.status === entry.status,
  );
  if (exists) return history;
  return [...history, entry];
}

export interface ApproveDeliverableInput {
  deliverable: Deliverable;
  actor: ClientUser;
  activeBrandId: string;
  expectedVersion: number;
  note?: string;
  timestamp: string;
}

export function approveDeliverableRule({
  deliverable,
  actor,
  activeBrandId,
  expectedVersion,
  note,
  timestamp,
}: ApproveDeliverableInput): {
  ok: boolean;
  error?: string;
  updated?: Deliverable;
  fullyApproved?: boolean;
} {
  const perm = assertPermission(actor.role, 'approve_deliverable', 'aprovar materiais');
  if (!perm.allowed) return { ok: false, error: perm.reason };

  const access = assertRecordAccess(actor, activeBrandId, deliverable.brandId);
  if (!access.allowed) return { ok: false, error: access.reason };

  if (expectedVersion !== deliverable.currentVersion) {
    return {
      ok: false,
      error: `Você está visualizando a versão v${expectedVersion}, mas a versão vigente é v${deliverable.currentVersion}. Selecione a v${deliverable.currentVersion} para aprovar.`,
    };
  }

  if (deliverable.status === 'published') {
    return { ok: false, error: 'Este material já foi publicado.' };
  }

  if (deliverable.status === 'adjustment_requested') {
    return {
      ok: false,
      error: 'Este material está em ajuste pela agência. Aguarde o envio da próxima versão para aprovar.',
    };
  }

  const trimmedNote = note?.trim() || undefined;
  const matchedById = deliverable.approvers.some((ap) => ap.userId === actor.id);

  const actorDecision: ApproverDecision = {
    userId: actor.id,
    userName: actor.name,
    roleLabel: actor.roleLabel,
    status: 'approved',
    decidedAt: timestamp,
    versionNumber: deliverable.currentVersion,
    note: trimmedNote,
  };

  let updatedApprovers: ApproverDecision[];
  if (matchedById) {
    updatedApprovers = deliverable.approvers.map((ap) =>
      ap.userId === actor.id ? actorDecision : ap,
    );
  } else {
    updatedApprovers = [...deliverable.approvers, actorDecision];
  }

  const allApproved = updatedApprovers.every((ap) => ap.status === 'approved');
  const nextStatus = allApproved
    ? deliverable.status === 'scheduled'
      ? 'scheduled'
      : 'approved'
    : 'waiting_approval';

  const updatedHistory = appendDecisionHistory(deliverable.decisionHistory ?? [], actorDecision);

  return {
    ok: true,
    fullyApproved: allApproved,
    updated: {
      ...deliverable,
      status: nextStatus,
      approvers: updatedApprovers,
      decisionHistory: updatedHistory,
    },
  };
}

export interface RequestAdjustmentInput {
  deliverable: Deliverable;
  actor: ClientUser;
  activeBrandId: string;
  expectedVersion: number;
  feedbackText: string;
  timestamp: string;
  slideIndex?: number;
  videoSeconds?: number;
}

export function requestAdjustmentRule({
  deliverable,
  actor,
  activeBrandId,
  expectedVersion,
  feedbackText,
  timestamp,
  slideIndex,
  videoSeconds,
}: RequestAdjustmentInput): {
  ok: boolean;
  error?: string;
  updated?: Deliverable;
} {
  const perm = assertPermission(actor.role, 'request_adjustment', 'solicitar ajustes em materiais');
  if (!perm.allowed) return { ok: false, error: perm.reason };

  const access = assertRecordAccess(actor, activeBrandId, deliverable.brandId);
  if (!access.allowed) return { ok: false, error: access.reason };

  if (expectedVersion !== deliverable.currentVersion) {
    return {
      ok: false,
      error: `Solicitações de ajuste devem ser registradas na versão vigente (v${deliverable.currentVersion}).`,
    };
  }

  if (deliverable.status === 'published') {
    return {
      ok: false,
      error: 'Materiais já publicados não podem receber solicitação de ajuste.',
    };
  }

  const trimmed = feedbackText.trim();
  if (trimmed.length < 10) {
    return {
      ok: false,
      error: 'Descreva o ajuste desejado com pelo menos 10 caracteres para orientar a equipe.',
    };
  }

  const annotation: DeliverableAnnotation = {
    id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    versionNumber: deliverable.currentVersion,
    authorName: actor.name,
    authorOrg: 'client',
    createdAt: timestamp,
    text: `Solicitação de ajuste (v${deliverable.currentVersion}): ${trimmed}`,
    targetType:
      videoSeconds !== undefined
        ? 'video_timestamp'
        : slideIndex !== undefined
          ? 'carousel_slide'
          : 'general',
    slideIndex,
    videoSeconds,
  };

  const actorDecision: ApproverDecision = {
    userId: actor.id,
    userName: actor.name,
    roleLabel: actor.roleLabel,
    status: 'adjustment_requested',
    decidedAt: timestamp,
    versionNumber: deliverable.currentVersion,
    note: trimmed,
  };

  const matchedById = deliverable.approvers.some((ap) => ap.userId === actor.id);
  const updatedApprovers = matchedById
    ? deliverable.approvers.map((ap) => (ap.userId === actor.id ? actorDecision : ap))
    : [...deliverable.approvers, actorDecision];

  const updatedHistory = appendDecisionHistory(deliverable.decisionHistory ?? [], actorDecision);

  return {
    ok: true,
    updated: {
      ...deliverable,
      status: 'adjustment_requested',
      annotations: [...deliverable.annotations, annotation],
      approvers: updatedApprovers,
      decisionHistory: updatedHistory,
    },
  };
}

export interface AddAnnotationInput {
  deliverable: Deliverable;
  actor: ClientUser;
  activeBrandId: string;
  annotation: Omit<DeliverableAnnotation, 'id' | 'authorName' | 'authorOrg' | 'createdAt'>;
  timestamp: string;
}

export function addDeliverableAnnotationRule({
  deliverable,
  actor,
  activeBrandId,
  annotation,
  timestamp,
}: AddAnnotationInput): { ok: boolean; error?: string; updated?: Deliverable } {
  const perm = assertPermission(actor.role, 'comment_deliverable', 'comentar em materiais');
  if (!perm.allowed) return { ok: false, error: perm.reason };

  const access = assertRecordAccess(actor, activeBrandId, deliverable.brandId);
  if (!access.allowed) return { ok: false, error: access.reason };

  if (!annotation.text.trim()) {
    return { ok: false, error: 'Escreva um comentário antes de enviar.' };
  }

  const newAnnotation: DeliverableAnnotation = {
    ...annotation,
    text: annotation.text.trim(),
    id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    authorName: actor.name,
    authorOrg: 'client',
    createdAt: timestamp,
  };

  return {
    ok: true,
    updated: {
      ...deliverable,
      annotations: [...deliverable.annotations, newAnnotation],
    },
  };
}

/**
 * Publishes a revised version v(n+1):
 * 1. Preserves all prior non-pending approver decisions inside `decisionHistory`.
 * 2. Resets current-version `approvers` back to `pending` so the revised asset is explicitly signed off.
 */
export function createRevisedVersionRule(
  deliverable: Deliverable,
  changeSummary: string,
  agencyAuthor: string,
  timestamp: string,
): Deliverable {
  const latest = deliverable.versions[deliverable.versions.length - 1];
  const nextVersionNumber = deliverable.currentVersion + 1;

  const newVersion: DeliverableVersion = {
    versionNumber: nextVersionNumber,
    createdAt: timestamp,
    createdBy: agencyAuthor,
    changeSummary,
    slides: latest.slides.map((s) => ({
      ...s,
      id: `${s.id}-v${nextVersionNumber}`,
      captionOverlay: s.captionOverlay ? `${s.captionOverlay} · rev. v${nextVersionNumber}` : undefined,
    })),
    videoDurationSec: latest.videoDurationSec,
    copyText: latest.copyText
      ? `${latest.copyText}\n\n[Atualização v${nextVersionNumber} aplicada conforme revisão]`
      : undefined,
    documentOutline: latest.documentOutline,
  };

  let preservedHistory = [...(deliverable.decisionHistory ?? [])];
  for (const ap of deliverable.approvers) {
    if (ap.status !== 'pending') {
      preservedHistory = appendDecisionHistory(preservedHistory, {
        ...ap,
        versionNumber: ap.versionNumber ?? deliverable.currentVersion,
      });
    }
  }

  return {
    ...deliverable,
    status: 'waiting_approval',
    currentVersion: nextVersionNumber,
    versions: [...deliverable.versions, newVersion],
    decisionHistory: preservedHistory,
    approvers: deliverable.approvers.map((ap) => ({
      userId: ap.userId,
      userName: ap.userName,
      roleLabel: ap.roleLabel,
      status: 'pending',
    })),
  };
}
