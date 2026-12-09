import type {
  AssetFile,
  ClientUser,
  ConversationThread,
  DeliverableAnnotation,
  MessageReplyRef,
  PortalClock,
  PortalState,
  UserRole,
} from '../../shared/types/domain';
import type { ToastItem } from '../../shared/ui';
import {
  addDeliverableAnnotationRule,
  approveDeliverableRule,
  createRevisedVersionRule,
  requestAdjustmentRule,
} from '../../modules/approvals/rules';
import {
  requestRescheduleRule,
  syncPublicationStatusFromDeliverable,
} from '../../modules/calendar/rules';
import { buildApprovedAssetFile } from '../../modules/files/rules';
import { markRequirementSentRule } from '../../modules/projects/rules';
import {
  addThreadParticipantRule,
  createRequestThreadRule,
  deleteMessageRule,
  deleteThreadRule,
  editMessageRule,
  linkThreadEntitiesRule,
  markThreadReadRule,
  removeThreadParticipantRule,
  sendMessageRule,
  toggleArchiveThreadRule,
  toggleMessageReactionRule,
  togglePinMessageRule,
  togglePinThreadRule,
  updateThreadDetailsRule,
  updateThreadStatusRule,
  type SendMessageAttachment,
} from '../../modules/conversations/rules';
import { uploadReceiptRule } from '../../modules/financial/rules';
import { assertPermission, assertRecordAccess } from '../../modules/clients/permissions';
import { DEMO_AGENCY_SPECIALISTS } from '../../demo/demoData';

export interface CoordinatedOutcome<T = undefined> {
  ok: boolean;
  state: PortalState;
  data?: T;
  error?: string;
  toast?: Omit<ToastItem, 'id'>;
}

/**
 * Coordinates approval across Deliverables, Calendar (without downgrading scheduled/published),
 * Files archive, and Notifications as one atomic, deterministic transition.
 */
export function coordinateApproveDeliverable(
  state: PortalState,
  params: {
    deliverableId: string;
    expectedVersion: number;
    note?: string;
    actor: ClientUser;
    activeBrandId: string;
    clock: PortalClock;
  },
): CoordinatedOutcome {
  const target = state.deliverables.find((d) => d.id === params.deliverableId);
  if (!target) {
    return { ok: false, state, error: 'Material não encontrado.' };
  }

  const nowIso = params.clock.nowIso();
  const result = approveDeliverableRule({
    deliverable: target,
    actor: params.actor,
    activeBrandId: params.activeBrandId,
    expectedVersion: params.expectedVersion,
    note: params.note,
    timestamp: nowIso,
  });

  if (!result.ok || !result.updated) {
    return {
      ok: false,
      state,
      error: result.error,
      toast: { tone: 'error', title: 'Aprovação bloqueada', description: result.error },
    };
  }

  const updated = result.updated;
  const nextDeliverables = state.deliverables.map((d) => (d.id === updated.id ? updated : d));

  let nextCalendar = state.calendar;
  let nextFiles = state.files;

  if (result.fullyApproved) {
    nextCalendar = state.calendar.map((pub) =>
      pub.deliverableId === updated.id
        ? syncPublicationStatusFromDeliverable(pub, updated.status)
        : pub,
    );

    const archivedFile = buildApprovedAssetFile(updated, params.actor.name, params.clock);
    const alreadyExists = state.files.some((f) => f.id === archivedFile.id);
    if (!alreadyExists) {
      nextFiles = [archivedFile, ...state.files];
    }
  }

  const notification = {
    id: `notif-${Date.now()}`,
    brandId: updated.brandId,
    category: 'approval' as const,
    title: result.fullyApproved
      ? `Material aprovado: ${updated.title}`
      : `Aprovação parcial registrada (${params.actor.name})`,
    description: result.fullyApproved
      ? `Versão v${updated.currentVersion} aprovada e arquivada em Arquivos.`
      : `Aguardando demais aprovadores para liberação final da v${updated.currentVersion}.`,
    createdAt: nowIso,
    read: false,
    requiresAction: !result.fullyApproved,
    groupKey: `approvals-${updated.brandId}`,
    targetSection: 'approvals' as const,
    targetItemId: updated.id,
  };

  return {
    ok: true,
    state: {
      ...state,
      deliverables: nextDeliverables,
      calendar: nextCalendar,
      files: nextFiles,
      notifications: [notification, ...state.notifications],
    },
    toast: {
      tone: 'success',
      title: result.fullyApproved ? 'Material aprovado' : 'Sua aprovação foi registrada',
      description: result.fullyApproved
        ? `Versão v${updated.currentVersion} confirmada, calendário atualizado e arquivo salvo no acervo.`
        : 'Aguardando confirmação dos demais aprovadores responsáveis.',
    },
  };
}

export function coordinateRequestAdjustment(
  state: PortalState,
  params: {
    deliverableId: string;
    expectedVersion: number;
    feedback: string;
    slideIndex?: number;
    videoSeconds?: number;
    actor: ClientUser;
    activeBrandId: string;
    clock: PortalClock;
  },
): CoordinatedOutcome {
  const target = state.deliverables.find((d) => d.id === params.deliverableId);
  if (!target) {
    return { ok: false, state, error: 'Material não encontrado.' };
  }

  const nowIso = params.clock.nowIso();
  const result = requestAdjustmentRule({
    deliverable: target,
    actor: params.actor,
    activeBrandId: params.activeBrandId,
    expectedVersion: params.expectedVersion,
    feedbackText: params.feedback,
    timestamp: nowIso,
    slideIndex: params.slideIndex,
    videoSeconds: params.videoSeconds,
  });

  if (!result.ok || !result.updated) {
    return {
      ok: false,
      state,
      error: result.error,
      toast: { tone: 'error', title: 'Ajuste não enviado', description: result.error },
    };
  }

  const updated = result.updated;
  const nextDeliverables = state.deliverables.map((d) => (d.id === updated.id ? updated : d));
  const nextCalendar = state.calendar.map((pub) =>
    pub.deliverableId === updated.id
      ? syncPublicationStatusFromDeliverable(pub, 'adjustment_requested')
      : pub,
  );

  const notification = {
    id: `notif-${Date.now()}`,
    brandId: updated.brandId,
    category: 'approval' as const,
    title: `Ajuste solicitado na v${updated.currentVersion}`,
    description: `${updated.title} retornou para revisão da equipe EAGLE.`,
    createdAt: nowIso,
    read: false,
    requiresAction: false,
    groupKey: `approvals-${updated.brandId}`,
    targetSection: 'approvals' as const,
    targetItemId: updated.id,
  };

  return {
    ok: true,
    state: {
      ...state,
      deliverables: nextDeliverables,
      calendar: nextCalendar,
      notifications: [notification, ...state.notifications],
    },
    toast: {
      tone: 'warning',
      title: 'Solicitação de ajuste registrada',
      description: `O material retornou para a equipe EAGLE com seu feedback da v${updated.currentVersion}.`,
    },
  };
}

export function coordinateAddAnnotation(
  state: PortalState,
  params: {
    deliverableId: string;
    annotation: Omit<DeliverableAnnotation, 'id' | 'authorName' | 'authorOrg' | 'createdAt'>;
    actor: ClientUser;
    activeBrandId: string;
    clock: PortalClock;
  },
): CoordinatedOutcome {
  const target = state.deliverables.find((d) => d.id === params.deliverableId);
  if (!target) {
    return { ok: false, state, error: 'Material não encontrado.' };
  }

  const result = addDeliverableAnnotationRule({
    deliverable: target,
    actor: params.actor,
    activeBrandId: params.activeBrandId,
    annotation: params.annotation,
    timestamp: params.clock.nowIso(),
  });

  if (!result.ok || !result.updated) {
    return {
      ok: false,
      state,
      error: result.error,
      toast: { tone: 'error', title: 'Comentário bloqueado', description: result.error },
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      deliverables: state.deliverables.map((d) =>
        d.id === result.updated!.id ? result.updated! : d,
      ),
    },
    toast: {
      tone: 'info',
      title: 'Marcação registrada',
      description: 'Comentário salvo na versão selecionada.',
    },
  };
}

export function coordinatePublishAgencyRevision(
  state: PortalState,
  params: {
    deliverableId: string;
    summary: string;
    actor: ClientUser;
    activeBrandId: string;
    clock: PortalClock;
  },
): CoordinatedOutcome {
  const target = state.deliverables.find((d) => d.id === params.deliverableId);
  if (!target) {
    return { ok: false, state, error: 'Material não encontrado.' };
  }

  const access = assertRecordAccess(params.actor, params.activeBrandId, target.brandId);
  if (!access.allowed) {
    return {
      ok: false,
      state,
      error: access.reason,
      toast: { tone: 'error', title: 'Ação bloqueada', description: access.reason },
    };
  }

  const nowIso = params.clock.nowIso();
  const revised = createRevisedVersionRule(
    target,
    params.summary,
    'Camila Salles (EAGLE · Simulação)',
    nowIso,
  );

  const nextDeliverables = state.deliverables.map((d) => (d.id === revised.id ? revised : d));
  const nextCalendar = state.calendar.map((pub) =>
    pub.deliverableId === revised.id
      ? syncPublicationStatusFromDeliverable(pub, 'waiting_approval')
      : pub,
  );

  const notification = {
    id: `notif-${Date.now()}`,
    brandId: revised.brandId,
    category: 'new_version' as const,
    title: `Nova versão v${revised.currentVersion} disponível (simulação)`,
    description: `${revised.title} recebeu revisão simulada e aguarda nova aprovação.`,
    createdAt: nowIso,
    read: false,
    requiresAction: true,
    groupKey: `approvals-${revised.brandId}`,
    targetSection: 'approvals' as const,
    targetItemId: revised.id,
  };

  return {
    ok: true,
    state: {
      ...state,
      deliverables: nextDeliverables,
      calendar: nextCalendar,
      notifications: [notification, ...state.notifications],
    },
    toast: {
      tone: 'info',
      title: `Versão v${revised.currentVersion} gerada (simulação)`,
      description: 'Decisões anteriores foram preservadas no histórico e a nova versão aguarda avaliação.',
    },
  };
}

export function coordinateReschedulePublication(
  state: PortalState,
  params: {
    publicationId: string;
    date: string;
    time: string;
    reason: string;
    actor: ClientUser;
    activeBrandId: string;
    clock: PortalClock;
  },
): CoordinatedOutcome {
  const pub = state.calendar.find((c) => c.id === params.publicationId);
  if (!pub) {
    return { ok: false, state, error: 'Publicação não encontrada.' };
  }

  const result = requestRescheduleRule({
    publication: pub,
    actor: params.actor,
    activeBrandId: params.activeBrandId,
    requestedDate: params.date,
    requestedTime: params.time,
    reason: params.reason,
  });

  if (!result.ok || !result.updated) {
    return {
      ok: false,
      state,
      error: result.error,
      toast: { tone: 'error', title: 'Reagendamento não enviado', description: result.error },
    };
  }

  const notification = {
    id: `notif-${Date.now()}`,
    brandId: pub.brandId,
    category: 'deadline' as const,
    title: `Solicitação de reagendamento: ${pub.title}`,
    description: `Nova janela sugerida para ${params.date} às ${params.time}.`,
    createdAt: params.clock.nowIso(),
    read: false,
    requiresAction: false,
    groupKey: `calendar-${pub.brandId}`,
    targetSection: 'calendar' as const,
  };

  return {
    ok: true,
    state: {
      ...state,
      calendar: state.calendar.map((c) => (c.id === pub.id ? result.updated! : c)),
      notifications: [notification, ...state.notifications],
    },
    toast: {
      tone: 'success',
      title: 'Reagendamento solicitado',
      description: `A equipe EAGLE foi notificada sobre a nova sugestão (${params.date} às ${params.time}).`,
    },
  };
}

export function coordinateMarkRequirementSent(
  state: PortalState,
  params: {
    projectId: string;
    requirementId: string;
    actor: ClientUser;
    activeBrandId: string;
    clock: PortalClock;
  },
): CoordinatedOutcome {
  const project = state.projects.find((p) => p.id === params.projectId);
  if (!project) return { ok: false, state, error: 'Projeto não encontrado.' };

  const result = markRequirementSentRule({
    project,
    requirementId: params.requirementId,
    actor: params.actor,
    activeBrandId: params.activeBrandId,
    timestamp: params.clock.nowIso(),
  });

  if (!result.ok || !result.updated) {
    return {
      ok: false,
      state,
      error: result.error,
      toast: { tone: 'error', title: 'Ação não permitida', description: result.error },
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      projects: state.projects.map((p) => (p.id === project.id ? result.updated! : p)),
    },
    toast: {
      tone: 'success',
      title: 'Pendência marcada como enviada',
      description: 'A equipe EAGLE recebeu a confirmação no histórico do projeto.',
    },
  };
}

export function coordinateSendMessage(
  state: PortalState,
  params: {
    threadId: string;
    text: string;
    attachmentName?: string;
    attachment?: SendMessageAttachment;
    replyTo?: MessageReplyRef;
    actor: ClientUser;
    activeBrandId: string;
    clock: PortalClock;
  },
): CoordinatedOutcome {
  const thread = state.conversations.find((c) => c.id === params.threadId);
  if (!thread) return { ok: false, state, error: 'Conversa não encontrada.' };

  const nowIso = params.clock.nowIso();
  const result = sendMessageRule({
    thread,
    text: params.text,
    attachmentName: params.attachmentName,
    attachment: params.attachment,
    replyTo: params.replyTo,
    actor: params.actor,
    activeBrandId: params.activeBrandId,
    timestamp: nowIso,
  });

  if (!result.ok || !result.updated) {
    return {
      ok: false,
      state,
      error: result.error,
      toast: { tone: 'error', title: 'Mensagem não enviada', description: result.error },
    };
  }

  let nextFiles = state.files;
  const attName = params.attachment?.name ?? params.attachmentName;
  if (attName && params.attachment?.type !== 'audio') {
    const ext = attName.split('.').pop()?.toUpperCase();
    const mappedType: AssetFile['fileType'] =
      ext === 'PDF'
        ? 'PDF'
        : ext === 'PNG'
          ? 'PNG'
          : ext === 'SVG'
            ? 'SVG'
            : ext === 'MP4'
              ? 'MP4'
              : ext === 'DOCX' || ext === 'DOC'
                ? 'DOCX'
                : 'JPG';
    const linkedProject = thread.relatedProjectId
      ? state.projects.find((p) => p.id === thread.relatedProjectId)
      : undefined;

    const syncedFile: AssetFile = {
      id: `file-chat-${Date.now()}`,
      brandId: thread.brandId,
      projectId: linkedProject?.id ?? 'chat-attachments',
      projectName: linkedProject?.name ?? thread.title,
      name: attName,
      category: params.attachment?.type === 'image' ? 'Entregas finais' : 'Documentos',
      fileType: mappedType,
      sizeBytes: 420_000,
      version: 'v1',
      isCurrentValid: true,
      updatedAt: nowIso.slice(0, 10),
      approvedBy: params.actor.name,
      period: nowIso.slice(0, 7),
      previewUrl: params.attachment?.previewUrl,
    };
    nextFiles = [syncedFile, ...state.files];
  }

  return {
    ok: true,
    state: {
      ...state,
      files: nextFiles,
      conversations: state.conversations.map((c) => (c.id === thread.id ? result.updated! : c)),
    },
  };
}

export function coordinateDeleteMessage(
  state: PortalState,
  params: {
    threadId: string;
    messageId: string;
    actor: ClientUser;
    activeBrandId: string;
  },
): CoordinatedOutcome {
  const thread = state.conversations.find((c) => c.id === params.threadId);
  if (!thread) return { ok: false, state, error: 'Conversa não encontrada.' };

  const result = deleteMessageRule({
    thread,
    messageId: params.messageId,
    actor: params.actor,
    activeBrandId: params.activeBrandId,
  });
  if (!result.ok || !result.updated) {
    return {
      ok: false,
      state,
      error: result.error,
      toast: { tone: 'error', title: 'Exclusão bloqueada', description: result.error },
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      conversations: state.conversations.map((c) => (c.id === thread.id ? result.updated! : c)),
    },
    toast: { tone: 'info', title: 'Mensagem excluída' },
  };
}

export function coordinateToggleReaction(
  state: PortalState,
  params: {
    threadId: string;
    messageId: string;
    emoji: string;
    actor: ClientUser;
    activeBrandId: string;
  },
): CoordinatedOutcome {
  const thread = state.conversations.find((c) => c.id === params.threadId);
  if (!thread) return { ok: false, state };
  const result = toggleMessageReactionRule({
    thread,
    messageId: params.messageId,
    emoji: params.emoji,
    actor: params.actor,
    activeBrandId: params.activeBrandId,
  });
  if (!result.ok || !result.updated) return { ok: false, state, error: result.error };
  return {
    ok: true,
    state: {
      ...state,
      conversations: state.conversations.map((c) => (c.id === thread.id ? result.updated! : c)),
    },
  };
}

export function coordinateTogglePinMessage(
  state: PortalState,
  params: {
    threadId: string;
    messageId: string;
    actor: ClientUser;
    activeBrandId: string;
  },
): CoordinatedOutcome {
  const thread = state.conversations.find((c) => c.id === params.threadId);
  if (!thread) return { ok: false, state };
  const result = togglePinMessageRule({
    thread,
    messageId: params.messageId,
    actor: params.actor,
    activeBrandId: params.activeBrandId,
  });
  if (!result.ok || !result.updated) return { ok: false, state, error: result.error };
  return {
    ok: true,
    state: {
      ...state,
      conversations: state.conversations.map((c) => (c.id === thread.id ? result.updated! : c)),
    },
    toast: {
      tone: 'info',
      title: result.pinned ? 'Mensagem fixada na conversa' : 'Mensagem desafixada',
    },
  };
}

export function coordinateEditMessage(
  state: PortalState,
  params: {
    threadId: string;
    messageId: string;
    newText: string;
    actor: ClientUser;
    activeBrandId: string;
  },
): CoordinatedOutcome {
  const thread = state.conversations.find((c) => c.id === params.threadId);
  if (!thread) return { ok: false, state };
  const result = editMessageRule({
    thread,
    messageId: params.messageId,
    newText: params.newText,
    actor: params.actor,
    activeBrandId: params.activeBrandId,
  });
  if (!result.ok || !result.updated) {
    return {
      ok: false,
      state,
      error: result.error,
      toast: { tone: 'error', title: 'Edição não salva', description: result.error },
    };
  }
  return {
    ok: true,
    state: {
      ...state,
      conversations: state.conversations.map((c) => (c.id === thread.id ? result.updated! : c)),
    },
    toast: { tone: 'success', title: 'Mensagem atualizada' },
  };
}

export function coordinateTogglePinThread(
  state: PortalState,
  params: {
    threadId: string;
    actor: ClientUser;
    activeBrandId: string;
  },
): CoordinatedOutcome {
  const thread = state.conversations.find((c) => c.id === params.threadId);
  if (!thread) return { ok: false, state };
  const result = togglePinThreadRule({
    thread,
    actor: params.actor,
    activeBrandId: params.activeBrandId,
  });
  if (!result.ok || !result.updated) return { ok: false, state };
  return {
    ok: true,
    state: {
      ...state,
      conversations: state.conversations.map((c) => (c.id === thread.id ? result.updated! : c)),
    },
    toast: {
      tone: 'info',
      title: result.pinned ? 'Conversa fixada no topo' : 'Conversa desafixada',
    },
  };
}

export function coordinateToggleArchiveThread(
  state: PortalState,
  params: {
    threadId: string;
    actor: ClientUser;
    activeBrandId: string;
    clock: PortalClock;
  },
): CoordinatedOutcome {
  const thread = state.conversations.find((c) => c.id === params.threadId);
  if (!thread) return { ok: false, state };
  const result = toggleArchiveThreadRule({
    thread,
    actor: params.actor,
    activeBrandId: params.activeBrandId,
    timestamp: params.clock.nowIso(),
  });
  if (!result.ok || !result.updated) return { ok: false, state };
  return {
    ok: true,
    state: {
      ...state,
      conversations: state.conversations.map((c) => (c.id === thread.id ? result.updated! : c)),
    },
    toast: {
      tone: 'info',
      title: result.archived ? 'Conversa arquivada' : 'Conversa restaurada',
      description: result.archived
        ? 'Você pode reencontrá-la na aba Arquivadas.'
        : 'A conversa voltou para a caixa principal.',
    },
  };
}

export function coordinateDeleteThread(
  state: PortalState,
  params: {
    threadId: string;
    actor: ClientUser;
    activeBrandId: string;
  },
): CoordinatedOutcome {
  const thread = state.conversations.find((c) => c.id === params.threadId);
  if (!thread) return { ok: false, state, error: 'Conversa não encontrada.' };
  const result = deleteThreadRule({
    thread,
    actor: params.actor,
    activeBrandId: params.activeBrandId,
  });
  if (!result.ok) {
    return {
      ok: false,
      state,
      error: result.error,
      toast: { tone: 'error', title: 'Exclusão bloqueada', description: result.error },
    };
  }
  return {
    ok: true,
    state: {
      ...state,
      conversations: state.conversations.filter((c) => c.id !== thread.id),
    },
    toast: {
      tone: 'info',
      title: 'Conversa excluída',
      description: `"${thread.title}" foi removida permanentemente.`,
    },
  };
}

export function coordinateUpdateThreadStatus(
  state: PortalState,
  params: {
    threadId: string;
    status: ConversationThread['status'];
    actor: ClientUser;
    activeBrandId: string;
    clock: PortalClock;
  },
): CoordinatedOutcome {
  const thread = state.conversations.find((c) => c.id === params.threadId);
  if (!thread) return { ok: false, state };
  const result = updateThreadStatusRule({
    thread,
    status: params.status,
    actor: params.actor,
    activeBrandId: params.activeBrandId,
    timestamp: params.clock.nowIso(),
  });
  if (!result.ok || !result.updated) return { ok: false, state };
  return {
    ok: true,
    state: {
      ...state,
      conversations: state.conversations.map((c) => (c.id === thread.id ? result.updated! : c)),
    },
    toast: { tone: 'success', title: 'Status da conversa atualizado' },
  };
}

export function coordinateUpdateThreadDetails(
  state: PortalState,
  params: {
    threadId: string;
    patch: {
      title?: string;
      category?: ConversationThread['category'];
      ownerName?: string;
      status?: ConversationThread['status'];
      outOfScope?: boolean;
      relatedProjectId?: string | null;
      relatedDeliverableId?: string | null;
    };
    actor: ClientUser;
    activeBrandId: string;
    clock: PortalClock;
  },
): CoordinatedOutcome {
  const thread = state.conversations.find((c) => c.id === params.threadId);
  if (!thread) return { ok: false, state, error: 'Conversa não encontrada.' };

  const brandProjects = state.projects.filter((p) => p.brandId === params.activeBrandId);
  const brandDeliverables = state.deliverables.filter((d) => d.brandId === params.activeBrandId);

  let resolvedProjectId = params.patch.relatedProjectId;
  const resolvedDeliverableId = params.patch.relatedDeliverableId;
  const linkedDel =
    resolvedDeliverableId && resolvedDeliverableId !== null
      ? brandDeliverables.find((d) => d.id === resolvedDeliverableId)
      : resolvedDeliverableId === undefined && thread.relatedDeliverableId
        ? brandDeliverables.find((d) => d.id === thread.relatedDeliverableId)
        : undefined;

  if (linkedDel && !resolvedProjectId) {
    resolvedProjectId = linkedDel.projectId;
  }

  const linkedProj =
    resolvedProjectId && resolvedProjectId !== null
      ? brandProjects.find((p) => p.id === resolvedProjectId)
      : resolvedProjectId === undefined && thread.relatedProjectId
        ? brandProjects.find((p) => p.id === thread.relatedProjectId)
        : undefined;

  const resolvedLabel = linkedDel?.title ?? linkedProj?.name ?? null;

  const result = updateThreadDetailsRule({
    thread,
    patch: {
      ...params.patch,
      relatedProjectId: resolvedProjectId,
      relatedLabel: resolvedLabel,
    },
    validProjectIds: brandProjects.map((p) => p.id),
    validDeliverableIds: brandDeliverables.map((d) => d.id),
    actor: params.actor,
    activeBrandId: params.activeBrandId,
    timestamp: params.clock.nowIso(),
  });

  if (!result.ok || !result.updated) {
    return {
      ok: false,
      state,
      error: result.error,
      toast: { tone: 'error', title: 'Alteração não salva', description: result.error },
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      conversations: state.conversations.map((c) => (c.id === thread.id ? result.updated! : c)),
    },
    toast: { tone: 'success', title: 'Conversa atualizada' },
  };
}

export function coordinateLinkThreadEntities(
  state: PortalState,
  params: {
    threadId: string;
    relatedProjectId?: string | null;
    relatedDeliverableId?: string | null;
    actor: ClientUser;
    activeBrandId: string;
    clock: PortalClock;
  },
): CoordinatedOutcome {
  const thread = state.conversations.find((c) => c.id === params.threadId);
  if (!thread) return { ok: false, state, error: 'Conversa não encontrada.' };

  const brandProjects = state.projects.filter((p) => p.brandId === params.activeBrandId);
  const brandDeliverables = state.deliverables.filter((d) => d.brandId === params.activeBrandId);

  const effectiveDelId =
    params.relatedDeliverableId === undefined
      ? thread.relatedDeliverableId
      : params.relatedDeliverableId || undefined;
  const linkedDel = effectiveDelId
    ? brandDeliverables.find((d) => d.id === effectiveDelId)
    : undefined;

  let effectiveProjId =
    params.relatedProjectId === undefined
      ? thread.relatedProjectId
      : params.relatedProjectId || undefined;

  // Linking a deliverable automatically connects its parent project
  if (params.relatedDeliverableId && linkedDel) {
    effectiveProjId = linkedDel.projectId;
  }

  const linkedProj = effectiveProjId
    ? brandProjects.find((p) => p.id === effectiveProjId)
    : undefined;

  const resolvedLabel = linkedDel?.title ?? linkedProj?.name ?? null;

  const result = linkThreadEntitiesRule({
    thread,
    relatedProjectId: effectiveProjId ?? null,
    relatedDeliverableId: effectiveDelId ?? null,
    relatedLabel: resolvedLabel,
    validProjectIds: brandProjects.map((p) => p.id),
    validDeliverableIds: brandDeliverables.map((d) => d.id),
    actor: params.actor,
    activeBrandId: params.activeBrandId,
    timestamp: params.clock.nowIso(),
  });

  if (!result.ok || !result.updated) {
    return {
      ok: false,
      state,
      error: result.error,
      toast: { tone: 'error', title: 'Vínculo não atualizado', description: result.error },
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      conversations: state.conversations.map((c) => (c.id === thread.id ? result.updated! : c)),
    },
    toast: {
      tone: 'success',
      title: 'Vínculo atualizado',
      description: resolvedLabel
        ? `Conversa conectada a "${resolvedLabel}".`
        : 'Vínculos removidos desta conversa.',
    },
  };
}

export function coordinateAddThreadParticipant(
  state: PortalState,
  params: {
    threadId: string;
    participantId: string;
    actor: ClientUser;
    activeBrandId: string;
  },
): CoordinatedOutcome {
  const thread = state.conversations.find((c) => c.id === params.threadId);
  if (!thread) return { ok: false, state, error: 'Conversa não encontrada.' };

  const validIds = [
    ...DEMO_AGENCY_SPECIALISTS.map((a) => a.id),
    ...state.users.filter((u) => u.brandIds.includes(params.activeBrandId)).map((u) => u.id),
  ];

  const result = addThreadParticipantRule({
    thread,
    participantId: params.participantId,
    validParticipantIds: validIds,
    actor: params.actor,
    activeBrandId: params.activeBrandId,
  });

  if (!result.ok || !result.updated) {
    return {
      ok: false,
      state,
      error: result.error,
      toast: { tone: 'error', title: 'Não foi possível adicionar', description: result.error },
    };
  }

  const personName =
    DEMO_AGENCY_SPECIALISTS.find((a) => a.id === params.participantId)?.name ??
    state.users.find((u) => u.id === params.participantId)?.name;

  return {
    ok: true,
    state: {
      ...state,
      conversations: state.conversations.map((c) => (c.id === thread.id ? result.updated! : c)),
    },
    toast: {
      tone: 'success',
      title: 'Participante adicionado',
      description: personName ? `${personName} agora participa desta conversa.` : undefined,
    },
  };
}

export function coordinateRemoveThreadParticipant(
  state: PortalState,
  params: {
    threadId: string;
    participantId: string;
    actor: ClientUser;
    activeBrandId: string;
  },
): CoordinatedOutcome {
  const thread = state.conversations.find((c) => c.id === params.threadId);
  if (!thread) return { ok: false, state, error: 'Conversa não encontrada.' };

  const result = removeThreadParticipantRule({
    thread,
    participantId: params.participantId,
    actor: params.actor,
    activeBrandId: params.activeBrandId,
  });

  if (!result.ok || !result.updated) {
    return {
      ok: false,
      state,
      error: result.error,
      toast: { tone: 'error', title: 'Não foi possível remover', description: result.error },
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      conversations: state.conversations.map((c) => (c.id === thread.id ? result.updated! : c)),
    },
    toast: { tone: 'info', title: 'Participante removido da conversa' },
  };
}

export function coordinateMarkThreadRead(
  state: PortalState,
  params: {
    threadId: string;
    actor: ClientUser;
    activeBrandId: string;
  },
): CoordinatedOutcome {
  const thread = state.conversations.find((c) => c.id === params.threadId);
  if (!thread || thread.unreadCount === 0) return { ok: true, state };
  const result = markThreadReadRule({
    thread,
    actor: params.actor,
    activeBrandId: params.activeBrandId,
  });
  if (!result.ok || !result.updated) return { ok: false, state };
  return {
    ok: true,
    state: {
      ...state,
      conversations: state.conversations.map((c) => (c.id === thread.id ? result.updated! : c)),
    },
  };
}

export function coordinateCreateRequest(
  state: PortalState,
  params: {
    brandId: string;
    accountLeadName: string;
    ownerName?: string;
    title: string;
    category: ConversationThread['category'];
    description: string;
    outOfScope: boolean;
    relatedProjectId?: string;
    relatedDeliverableId?: string;
    participantIds?: string[];
    actor: ClientUser;
    activeBrandId: string;
    clock: PortalClock;
  },
): CoordinatedOutcome<ConversationThread> {
  const brandProjects = state.projects.filter((p) => p.brandId === params.activeBrandId);
  const brandDeliverables = state.deliverables.filter((d) => d.brandId === params.activeBrandId);

  const linkedDel = params.relatedDeliverableId
    ? brandDeliverables.find((d) => d.id === params.relatedDeliverableId)
    : undefined;
  const resolvedProjectId = params.relatedProjectId || linkedDel?.projectId;
  const linkedProj = resolvedProjectId
    ? brandProjects.find((p) => p.id === resolvedProjectId)
    : undefined;
  const relatedLabel = linkedDel?.title ?? linkedProj?.name;

  const ownerSpecialist = DEMO_AGENCY_SPECIALISTS.find(
    (s) => s.name === (params.ownerName || params.accountLeadName),
  );
  const defaultParticipants = Array.from(
    new Set([
      ...(ownerSpecialist ? [ownerSpecialist.id] : []),
      ...(params.participantIds ?? []),
      params.actor.id,
    ]),
  );

  const nowIso = params.clock.nowIso();
  const result = createRequestThreadRule({
    ...params,
    relatedProjectId: resolvedProjectId,
    relatedLabel,
    participantIds: defaultParticipants,
    validProjectIds: brandProjects.map((p) => p.id),
    validDeliverableIds: brandDeliverables.map((d) => d.id),
    timestamp: nowIso,
  });

  if (!result.ok || !result.thread) {
    return {
      ok: false,
      state,
      error: result.error,
      toast: { tone: 'error', title: 'Solicitação não criada', description: result.error },
    };
  }

  const notification = {
    id: `notif-conv-${Date.now()}`,
    brandId: params.brandId,
    category: 'comment' as const,
    title: `Nova conversa criada: ${result.thread.title}`,
    description: relatedLabel
      ? `Vinculada a ${relatedLabel} · Responsável: ${result.thread.ownerName}.`
      : `Responsável EAGLE: ${result.thread.ownerName}.`,
    createdAt: nowIso,
    read: false,
    requiresAction: false,
    groupKey: `conversations-${params.brandId}`,
    targetSection: 'conversations' as const,
    targetItemId: result.thread.id,
  };

  return {
    ok: true,
    data: result.thread,
    state: {
      ...state,
      conversations: [result.thread, ...state.conversations],
      notifications: [notification, ...state.notifications],
    },
    toast: {
      tone: 'success',
      title: 'Conversa criada',
      description: relatedLabel
        ? `Conectada a "${relatedLabel}" com ${defaultParticipants.length} participantes.`
        : params.outOfScope
          ? 'Marcada como fora do escopo mensal para alinhamento de prazo e investimento.'
          : 'Encaminhada para o responsável da conta.',
    },
  };
}

export function coordinateUploadReceipt(
  state: PortalState,
  params: {
    invoiceId: string;
    fileName: string;
    actor: ClientUser;
    activeBrandId: string;
    clock: PortalClock;
  },
): CoordinatedOutcome {
  const invoice = state.invoices.find((i) => i.id === params.invoiceId);
  if (!invoice) return { ok: false, state, error: 'Fatura não encontrada.' };

  const nowIso = params.clock.nowIso();
  const result = uploadReceiptRule({
    invoice,
    fileName: params.fileName,
    actor: params.actor,
    activeBrandId: params.activeBrandId,
    timestamp: nowIso,
  });

  if (!result.ok || !result.updated) {
    return {
      ok: false,
      state,
      error: result.error,
      toast: { tone: 'error', title: 'Envio bloqueado', description: result.error },
    };
  }

  const notification = {
    id: `notif-${Date.now()}`,
    brandId: invoice.brandId,
    category: 'financial' as const,
    title: `Comprovante registrado (${invoice.number})`,
    description: `Arquivo ${params.fileName} aguardando confirmação do financeiro EAGLE.`,
    createdAt: nowIso,
    read: false,
    requiresAction: false,
    groupKey: `financial-${invoice.brandId}`,
    targetSection: 'financial' as const,
  };

  return {
    ok: true,
    state: {
      ...state,
      invoices: state.invoices.map((i) => (i.id === invoice.id ? result.updated! : i)),
      notifications: [notification, ...state.notifications],
    },
    toast: {
      tone: 'success',
      title: 'Comprovante anexado',
      description: 'Status atualizado para Aguardando confirmação (conferência do financeiro).',
    },
  };
}

export function coordinateInviteTeamMember(
  state: PortalState,
  params: {
    name: string;
    email: string;
    phone: string;
    role: UserRole;
    roleLabel: string;
    actor: ClientUser;
    activeBrandId: string;
  },
): CoordinatedOutcome<ClientUser> {
  const perm = assertPermission(params.actor.role, 'manage_team', 'convidar membros da equipe');
  if (!perm.allowed) {
    return {
      ok: false,
      state,
      error: perm.reason,
      toast: { tone: 'error', title: 'Permissão necessária', description: perm.reason },
    };
  }

  const access = assertRecordAccess(params.actor, params.activeBrandId, params.activeBrandId);
  if (!access.allowed) {
    return {
      ok: false,
      state,
      error: access.reason,
      toast: { tone: 'error', title: 'Acesso negado', description: access.reason },
    };
  }

  const member: ClientUser = {
    id: `user-${Date.now()}`,
    name: params.name.trim(),
    email: params.email.trim(),
    phone: params.phone.trim(),
    role: params.role,
    roleLabel: params.roleLabel.trim() || 'Membro da equipe',
    brandIds: [params.activeBrandId],
    twoFactorEnabled: false,
    status: 'invited',
  };

  return {
    ok: true,
    data: member,
    state: {
      ...state,
      users: [...state.users, member],
    },
    toast: {
      tone: 'success',
      title: 'Convite registrado',
      description: `${member.name} adicionado com perfil ${member.roleLabel} (simulação local).`,
    },
  };
}
