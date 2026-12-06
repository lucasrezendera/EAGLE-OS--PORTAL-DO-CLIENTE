import {
  CalendarPublication,
  Deliverable,
  DeliverableAnnotation,
  DeliverableStatus,
  UserRole,
} from '../types/portal';
import { assertPermission } from './permissions';

export interface WorkflowMutationResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

/**
 * Computes whether a calendar publication is at risk of missing its publish window
 * due to pending approval or active adjustment request within 72 hours.
 */
export function isPublicationAtRisk(
  pub: Pick<CalendarPublication, 'status' | 'date'>,
  referenceIsoDate = '2026-12-06',
): boolean {
  if (pub.status === 'approved' || pub.status === 'scheduled' || pub.status === 'published') {
    return false;
  }
  const ref = new Date(`${referenceIsoDate}T00:00:00`).getTime();
  const target = new Date(`${pub.date}T00:00:00`).getTime();
  const diffDays = (target - ref) / (1000 * 60 * 60 * 24);
  return diffDays <= 3;
}

/**
 * Evaluates deliverable approval action with RBAC enforcement and multi-approver consensus.
 * A deliverable moves to 'approved' only when all designated approvers have approved the current version.
 */
export function applyDeliverableApproval(
  deliverable: Deliverable,
  actor: { id: string; name: string; role: UserRole },
  nowIso: string,
  note?: string,
): WorkflowMutationResult<Deliverable> {
  const perm = assertPermission(actor.role, 'approve_deliverable', 'aprovar materiais');
  if (!perm.allowed) {
    return { ok: false, error: perm.reason };
  }

  if (deliverable.status === 'published') {
    return {
      ok: false,
      error: 'Este material já foi publicado. Para alterações, abra uma nova solicitação de versão.',
    };
  }

  const updatedApprovers = deliverable.approvers.map((ap) => {
    const isActor = ap.userId === actor.id || ap.userName === actor.name;
    if (isActor || ap.status === 'pending') {
      // If actor is not explicitly in list (e.g. switched demo admin), sign off on actor or first pending
      if (isActor) {
        return {
          ...ap,
          status: 'approved' as const,
          decidedAt: nowIso,
          versionNumber: deliverable.currentVersion,
          note: note?.trim() || 'Aprovado no portal',
        };
      }
    }
    return ap;
  });

  // Ensure actor is represented if admin approves on behalf of brand
  const actorPresent = updatedApprovers.some(
    (ap) => ap.userId === actor.id || ap.userName === actor.name,
  );
  if (!actorPresent) {
    updatedApprovers.push({
      userId: actor.id,
      userName: actor.name,
      roleLabel: 'Aprovação executiva',
      status: 'approved',
      decidedAt: nowIso,
      versionNumber: deliverable.currentVersion,
      note: note?.trim() || 'Aprovado no portal',
    });
  }

  const allApproved = updatedApprovers.every((ap) => ap.status === 'approved');
  const nextStatus: DeliverableStatus = allApproved ? 'approved' : 'waiting_approval';

  return {
    ok: true,
    data: {
      ...deliverable,
      status: nextStatus,
      approvers: updatedApprovers,
    },
  };
}

/**
 * Records an adjustment request with mandatory justification, logs annotation, and updates status.
 */
export function applyDeliverableAdjustmentRequest(
  deliverable: Deliverable,
  actor: { id: string; name: string; role: UserRole },
  reason: string,
  nowIso: string,
): WorkflowMutationResult<Deliverable> {
  const perm = assertPermission(actor.role, 'request_adjustment', 'solicitar ajustes em entregas');
  if (!perm.allowed) {
    return { ok: false, error: perm.reason };
  }

  if (reason.trim().length < 10) {
    return {
      ok: false,
      error: 'Descreva o ajuste desejado com pelo menos 10 caracteres para orientar a criação.',
    };
  }

  const newAnnotation: DeliverableAnnotation = {
    id: `ann-${Date.now()}`,
    versionNumber: deliverable.currentVersion,
    authorName: actor.name,
    authorOrg: 'client',
    createdAt: nowIso,
    text: `Solicitação de ajuste (v${deliverable.currentVersion}): ${reason.trim()}`,
    targetType: 'general',
  };

  const updatedApprovers = deliverable.approvers.map((ap) =>
    ap.userId === actor.id || ap.userName === actor.name
      ? {
          ...ap,
          status: 'adjustment_requested' as const,
          decidedAt: nowIso,
          versionNumber: deliverable.currentVersion,
          note: reason.trim(),
        }
      : ap,
  );

  return {
    ok: true,
    data: {
      ...deliverable,
      status: 'adjustment_requested',
      approvers: updatedApprovers,
      annotations: [...deliverable.annotations, newAnnotation],
    },
  };
}

/**
 * Simulates the agency publishing a revised version linked to the previous one,
 * preserving full version history and resetting approver sign-offs for the new version.
 */
export function createRevisedVersion(
  deliverable: Deliverable,
  changeSummary: string,
  agencyAuthor: string,
  nowIso: string,
): Deliverable {
  const prevVersion =
    deliverable.versions.find((v) => v.versionNumber === deliverable.currentVersion) ??
    deliverable.versions[deliverable.versions.length - 1];
  const nextNumber = deliverable.currentVersion + 1;

  const newVersion = {
    ...prevVersion,
    versionNumber: nextNumber,
    createdAt: nowIso,
    createdBy: agencyAuthor,
    changeSummary,
    copyText: prevVersion.copyText
      ? `${prevVersion.copyText}\n\n[Revisão v${nextNumber}: ${changeSummary}]`
      : undefined,
  };

  return {
    ...deliverable,
    currentVersion: nextNumber,
    status: 'waiting_approval',
    versions: [...deliverable.versions, newVersion],
    approvers: deliverable.approvers.map((ap) => ({
      ...ap,
      status: 'pending',
      decidedAt: undefined,
      versionNumber: undefined,
      note: undefined,
    })),
  };
}
