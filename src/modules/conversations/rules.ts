import type {
  ClientUser,
  ConversationMessage,
  ConversationThread,
  MessageReplyRef,
} from '../../shared/types/domain';
import { assertPermission, assertRecordAccess } from '../clients/permissions';

export type ThreadFilterTab = 'all' | 'unread' | 'pinned' | 'deliverable' | 'project' | 'archived';

export interface SendMessageAttachment {
  name: string;
  type?: 'pdf' | 'image' | 'audio' | 'file';
  size?: string;
  previewUrl?: string;
  audioDurationSec?: number;
}

export function extractMentions(text: string): string[] {
  const matches = text.match(/@([A-ZÀ-Ý][a-zà-ÿ]+(?:\s[A-ZÀ-Ý][a-zà-ÿ]+)?)/g);
  if (!matches) return [];
  return Array.from(new Set(matches.map((m) => m.slice(1).trim())));
}

export function sendMessageRule({
  thread,
  text,
  attachmentName,
  attachment,
  replyTo,
  actor,
  activeBrandId,
  timestamp,
}: {
  thread: ConversationThread;
  text: string;
  attachmentName?: string;
  attachment?: SendMessageAttachment;
  replyTo?: MessageReplyRef;
  actor: ClientUser;
  activeBrandId: string;
  timestamp: string;
}): { ok: boolean; error?: string; updated?: ConversationThread; createdMessage?: ConversationMessage } {
  const access = assertRecordAccess(actor, activeBrandId, thread.brandId);
  if (!access.allowed) return { ok: false, error: access.reason };

  const trimmed = text.trim();
  const resolvedAttachmentName = attachment?.name ?? attachmentName;
  if (!trimmed && !resolvedAttachmentName) {
    return { ok: false, error: 'Escreva uma mensagem ou anexe um arquivo antes de enviar.' };
  }

  const mentions = extractMentions(trimmed);

  const newMessage: ConversationMessage = {
    id: `msg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    authorName: actor.name,
    authorOrg: 'client',
    createdAt: timestamp,
    text:
      trimmed ||
      (attachment?.type === 'audio' ? 'Mensagem de voz' : `Enviou ${resolvedAttachmentName}`),
    mentions: mentions.length > 0 ? mentions : undefined,
    attachmentName: resolvedAttachmentName,
    attachmentType: attachment?.type,
    attachmentSize: attachment?.size,
    attachmentPreviewUrl: attachment?.previewUrl,
    audioDurationSec: attachment?.audioDurationSec,
    replyTo,
  };

  return {
    ok: true,
    createdMessage: newMessage,
    updated: {
      ...thread,
      archived: false,
      updatedAt: timestamp,
      unreadCount: 0,
      messages: [...thread.messages, newMessage],
    },
  };
}

export function deleteMessageRule({
  thread,
  messageId,
  actor,
  activeBrandId,
}: {
  thread: ConversationThread;
  messageId: string;
  actor: ClientUser;
  activeBrandId: string;
}): { ok: boolean; error?: string; updated?: ConversationThread } {
  const access = assertRecordAccess(actor, activeBrandId, thread.brandId);
  if (!access.allowed) return { ok: false, error: access.reason };

  const target = thread.messages.find((m) => m.id === messageId);
  if (!target) return { ok: false, error: 'Mensagem não encontrada.' };
  if (target.authorOrg !== 'client' || target.authorName !== actor.name) {
    return { ok: false, error: 'Apenas o autor pode excluir sua própria mensagem.' };
  }

  return {
    ok: true,
    updated: {
      ...thread,
      messages: thread.messages.filter((m) => m.id !== messageId),
    },
  };
}

export function toggleMessageReactionRule({
  thread,
  messageId,
  emoji,
  actor,
  activeBrandId,
}: {
  thread: ConversationThread;
  messageId: string;
  emoji: string;
  actor: ClientUser;
  activeBrandId: string;
}): { ok: boolean; error?: string; updated?: ConversationThread } {
  const access = assertRecordAccess(actor, activeBrandId, thread.brandId);
  if (!access.allowed) return { ok: false, error: access.reason };

  const target = thread.messages.find((m) => m.id === messageId);
  if (!target) return { ok: false, error: 'Mensagem não encontrada.' };

  const currentReactions = target.reactions ?? [];
  const existing = currentReactions.find((r) => r.emoji === emoji);
  let nextReactions = currentReactions;

  if (existing) {
    const hasUser = existing.users.includes(actor.name);
    const updatedUsers = hasUser
      ? existing.users.filter((u) => u !== actor.name)
      : [...existing.users, actor.name];
    nextReactions =
      updatedUsers.length === 0
        ? currentReactions.filter((r) => r.emoji !== emoji)
        : currentReactions.map((r) => (r.emoji === emoji ? { ...r, users: updatedUsers } : r));
  } else {
    nextReactions = [...currentReactions, { emoji, users: [actor.name] }];
  }

  return {
    ok: true,
    updated: {
      ...thread,
      messages: thread.messages.map((m) =>
        m.id === messageId ? { ...m, reactions: nextReactions } : m,
      ),
    },
  };
}

export function togglePinMessageRule({
  thread,
  messageId,
  actor,
  activeBrandId,
}: {
  thread: ConversationThread;
  messageId: string;
  actor: ClientUser;
  activeBrandId: string;
}): { ok: boolean; error?: string; updated?: ConversationThread; pinned?: boolean } {
  const access = assertRecordAccess(actor, activeBrandId, thread.brandId);
  if (!access.allowed) return { ok: false, error: access.reason };

  const target = thread.messages.find((m) => m.id === messageId);
  if (!target) return { ok: false, error: 'Mensagem não encontrada.' };

  const nextPinned = !target.pinned;
  return {
    ok: true,
    pinned: nextPinned,
    updated: {
      ...thread,
      messages: thread.messages.map((m) =>
        m.id === messageId ? { ...m, pinned: nextPinned } : m,
      ),
    },
  };
}

export function editMessageRule({
  thread,
  messageId,
  newText,
  actor,
  activeBrandId,
}: {
  thread: ConversationThread;
  messageId: string;
  newText: string;
  actor: ClientUser;
  activeBrandId: string;
}): { ok: boolean; error?: string; updated?: ConversationThread } {
  const access = assertRecordAccess(actor, activeBrandId, thread.brandId);
  if (!access.allowed) return { ok: false, error: access.reason };

  const target = thread.messages.find((m) => m.id === messageId);
  if (!target) return { ok: false, error: 'Mensagem não encontrada.' };
  if (target.authorOrg !== 'client' || target.authorName !== actor.name) {
    return { ok: false, error: 'Apenas o autor pode editar sua própria mensagem.' };
  }

  const trimmed = newText.trim();
  if (!trimmed) return { ok: false, error: 'A mensagem não pode ficar vazia.' };

  const mentions = extractMentions(trimmed);
  return {
    ok: true,
    updated: {
      ...thread,
      messages: thread.messages.map((m) =>
        m.id === messageId
          ? {
              ...m,
              text: trimmed,
              mentions: mentions.length > 0 ? mentions : undefined,
              edited: true,
            }
          : m,
      ),
    },
  };
}

export function togglePinThreadRule({
  thread,
  actor,
  activeBrandId,
}: {
  thread: ConversationThread;
  actor: ClientUser;
  activeBrandId: string;
}): { ok: boolean; error?: string; updated?: ConversationThread; pinned?: boolean } {
  const access = assertRecordAccess(actor, activeBrandId, thread.brandId);
  if (!access.allowed) return { ok: false, error: access.reason };

  const nextPinned = !thread.pinned;
  return {
    ok: true,
    pinned: nextPinned,
    updated: { ...thread, pinned: nextPinned },
  };
}

export function toggleArchiveThreadRule({
  thread,
  actor,
  activeBrandId,
  timestamp,
}: {
  thread: ConversationThread;
  actor: ClientUser;
  activeBrandId: string;
  timestamp: string;
}): { ok: boolean; error?: string; updated?: ConversationThread; archived?: boolean } {
  const access = assertRecordAccess(actor, activeBrandId, thread.brandId);
  if (!access.allowed) return { ok: false, error: access.reason };

  const nextArchived = !thread.archived;
  return {
    ok: true,
    archived: nextArchived,
    updated: {
      ...thread,
      archived: nextArchived,
      pinned: nextArchived ? false : thread.pinned,
      updatedAt: timestamp,
    },
  };
}

export function deleteThreadRule({
  thread,
  actor,
  activeBrandId,
}: {
  thread: ConversationThread;
  actor: ClientUser;
  activeBrandId: string;
}): { ok: boolean; error?: string } {
  const perm = assertPermission(actor.role, 'create_request', 'excluir conversas');
  if (!perm.allowed) return { ok: false, error: perm.reason };

  const access = assertRecordAccess(actor, activeBrandId, thread.brandId);
  if (!access.allowed) return { ok: false, error: access.reason };

  return { ok: true };
}

export function updateThreadStatusRule({
  thread,
  status,
  actor,
  activeBrandId,
  timestamp,
}: {
  thread: ConversationThread;
  status: ConversationThread['status'];
  actor: ClientUser;
  activeBrandId: string;
  timestamp: string;
}): { ok: boolean; error?: string; updated?: ConversationThread } {
  const access = assertRecordAccess(actor, activeBrandId, thread.brandId);
  if (!access.allowed) return { ok: false, error: access.reason };

  return {
    ok: true,
    updated: {
      ...thread,
      status,
      updatedAt: timestamp,
    },
  };
}

export function updateThreadDetailsRule({
  thread,
  patch,
  actor,
  activeBrandId,
  timestamp,
  validProjectIds,
  validDeliverableIds,
}: {
  thread: ConversationThread;
  patch: {
    title?: string;
    category?: ConversationThread['category'];
    ownerName?: string;
    status?: ConversationThread['status'];
    outOfScope?: boolean;
    relatedProjectId?: string | null;
    relatedDeliverableId?: string | null;
    relatedLabel?: string | null;
  };
  actor: ClientUser;
  activeBrandId: string;
  timestamp: string;
  validProjectIds?: string[];
  validDeliverableIds?: string[];
}): { ok: boolean; error?: string; updated?: ConversationThread } {
  const access = assertRecordAccess(actor, activeBrandId, thread.brandId);
  if (!access.allowed) return { ok: false, error: access.reason };

  const nextTitle = patch.title !== undefined ? patch.title.trim() : thread.title;
  if (nextTitle.length < 4) {
    return { ok: false, error: 'Informe um assunto descritivo (mínimo 4 caracteres).' };
  }

  const nextProjectId =
    patch.relatedProjectId === null
      ? undefined
      : patch.relatedProjectId !== undefined
        ? patch.relatedProjectId || undefined
        : thread.relatedProjectId;

  const nextDeliverableId =
    patch.relatedDeliverableId === null
      ? undefined
      : patch.relatedDeliverableId !== undefined
        ? patch.relatedDeliverableId || undefined
        : thread.relatedDeliverableId;

  if (nextProjectId && validProjectIds && !validProjectIds.includes(nextProjectId)) {
    return { ok: false, error: 'O projeto selecionado não pertence à marca ativa.' };
  }
  if (
    nextDeliverableId &&
    validDeliverableIds &&
    !validDeliverableIds.includes(nextDeliverableId)
  ) {
    return { ok: false, error: 'A entrega selecionada não pertence à marca ativa.' };
  }

  const nextRelatedLabel =
    patch.relatedLabel === null
      ? undefined
      : patch.relatedLabel !== undefined
        ? patch.relatedLabel || undefined
        : thread.relatedLabel;

  return {
    ok: true,
    updated: {
      ...thread,
      title: nextTitle,
      category: patch.category ?? thread.category,
      ownerName: patch.ownerName?.trim() || thread.ownerName,
      status: patch.status ?? thread.status,
      outOfScope: patch.outOfScope ?? thread.outOfScope,
      relatedProjectId: nextProjectId,
      relatedDeliverableId: nextDeliverableId,
      relatedId: nextDeliverableId ?? nextProjectId,
      relatedLabel: nextRelatedLabel,
      updatedAt: timestamp,
    },
  };
}

export function linkThreadEntitiesRule({
  thread,
  relatedProjectId,
  relatedDeliverableId,
  relatedLabel,
  actor,
  activeBrandId,
  timestamp,
  validProjectIds,
  validDeliverableIds,
}: {
  thread: ConversationThread;
  relatedProjectId?: string | null;
  relatedDeliverableId?: string | null;
  relatedLabel?: string | null;
  actor: ClientUser;
  activeBrandId: string;
  timestamp: string;
  validProjectIds?: string[];
  validDeliverableIds?: string[];
}): { ok: boolean; error?: string; updated?: ConversationThread } {
  const nextCategory: ConversationThread['category'] =
    relatedDeliverableId
      ? 'deliverable'
      : relatedProjectId && thread.category === 'general'
        ? 'project'
        : thread.category;

  return updateThreadDetailsRule({
    thread,
    patch: {
      category: nextCategory,
      relatedProjectId,
      relatedDeliverableId,
      relatedLabel,
    },
    actor,
    activeBrandId,
    timestamp,
    validProjectIds,
    validDeliverableIds,
  });
}

export function addThreadParticipantRule({
  thread,
  participantId,
  actor,
  activeBrandId,
  validParticipantIds,
}: {
  thread: ConversationThread;
  participantId: string;
  actor: ClientUser;
  activeBrandId: string;
  validParticipantIds?: string[];
}): { ok: boolean; error?: string; updated?: ConversationThread } {
  const access = assertRecordAccess(actor, activeBrandId, thread.brandId);
  if (!access.allowed) return { ok: false, error: access.reason };

  if (!participantId.trim()) {
    return { ok: false, error: 'Selecione um participante válido.' };
  }
  if (validParticipantIds && !validParticipantIds.includes(participantId)) {
    return { ok: false, error: 'Participante não autorizado para esta marca.' };
  }

  const current = thread.participantIds ?? [];
  if (current.includes(participantId)) {
    return { ok: true, updated: thread };
  }

  return {
    ok: true,
    updated: {
      ...thread,
      participantIds: [...current, participantId],
    },
  };
}

export function removeThreadParticipantRule({
  thread,
  participantId,
  actor,
  activeBrandId,
}: {
  thread: ConversationThread;
  participantId: string;
  actor: ClientUser;
  activeBrandId: string;
}): { ok: boolean; error?: string; updated?: ConversationThread } {
  const access = assertRecordAccess(actor, activeBrandId, thread.brandId);
  if (!access.allowed) return { ok: false, error: access.reason };

  const current = thread.participantIds ?? [];
  if (!current.includes(participantId)) {
    return { ok: true, updated: thread };
  }
  if (current.length <= 1) {
    return { ok: false, error: 'A conversa precisa manter ao menos um participante ativo.' };
  }

  return {
    ok: true,
    updated: {
      ...thread,
      participantIds: current.filter((id) => id !== participantId),
    },
  };
}

export function markThreadReadRule({
  thread,
  actor,
  activeBrandId,
}: {
  thread: ConversationThread;
  actor: ClientUser;
  activeBrandId: string;
}): { ok: boolean; updated?: ConversationThread } {
  const access = assertRecordAccess(actor, activeBrandId, thread.brandId);
  if (!access.allowed) return { ok: false };
  if (thread.unreadCount === 0) return { ok: true, updated: thread };
  return {
    ok: true,
    updated: { ...thread, unreadCount: 0 },
  };
}

export function createRequestThreadRule({
  brandId,
  accountLeadName,
  ownerName,
  title,
  category,
  description,
  outOfScope,
  relatedProjectId,
  relatedDeliverableId,
  relatedLabel,
  participantIds,
  validProjectIds,
  validDeliverableIds,
  actor,
  activeBrandId,
  timestamp,
}: {
  brandId: string;
  accountLeadName: string;
  ownerName?: string;
  title: string;
  category: ConversationThread['category'];
  description: string;
  outOfScope: boolean;
  relatedProjectId?: string;
  relatedDeliverableId?: string;
  relatedLabel?: string;
  participantIds?: string[];
  validProjectIds?: string[];
  validDeliverableIds?: string[];
  actor: ClientUser;
  activeBrandId: string;
  timestamp: string;
}): { ok: boolean; error?: string; thread?: ConversationThread } {
  const perm = assertPermission(actor.role, 'create_request', 'abrir novas solicitações');
  if (!perm.allowed) return { ok: false, error: perm.reason };

  const access = assertRecordAccess(actor, activeBrandId, brandId);
  if (!access.allowed) return { ok: false, error: access.reason };

  if (title.trim().length < 4) {
    return { ok: false, error: 'Informe um título descritivo (mínimo 4 caracteres).' };
  }
  if (description.trim().length < 10) {
    return { ok: false, error: 'Detalhe sua solicitação (mínimo 10 caracteres).' };
  }

  if (relatedProjectId && validProjectIds && !validProjectIds.includes(relatedProjectId)) {
    return { ok: false, error: 'O projeto vinculado não pertence à marca ativa.' };
  }
  if (
    relatedDeliverableId &&
    validDeliverableIds &&
    !validDeliverableIds.includes(relatedDeliverableId)
  ) {
    return { ok: false, error: 'A entrega vinculada não pertence à marca ativa.' };
  }

  const dedupedParticipants = Array.from(
    new Set([...(participantIds ?? []), actor.id].filter(Boolean)),
  );
  const mentions = extractMentions(description.trim());

  const thread: ConversationThread = {
    id: `conv-${Date.now()}`,
    brandId,
    category,
    relatedId: relatedDeliverableId ?? relatedProjectId,
    relatedProjectId: relatedProjectId || undefined,
    relatedDeliverableId: relatedDeliverableId || undefined,
    relatedLabel: relatedLabel || undefined,
    title: title.trim(),
    ownerName: ownerName?.trim() || accountLeadName,
    participantIds: dedupedParticipants,
    status: outOfScope ? 'waiting_alignment' : 'received',
    outOfScope,
    unreadCount: 0,
    updatedAt: timestamp,
    messages: [
      {
        id: `msg-${Date.now()}`,
        authorName: actor.name,
        authorOrg: 'client',
        createdAt: timestamp,
        text: description.trim(),
        mentions: mentions.length > 0 ? mentions : undefined,
      },
    ],
  };

  return { ok: true, thread };
}

export function filterAndSortThreads(
  threads: ConversationThread[],
  filter: ThreadFilterTab,
  query: string,
): ConversationThread[] {
  const normalizedQuery = query.trim().toLowerCase();

  const filtered = threads.filter((thread) => {
    if (filter === 'archived') {
      if (!thread.archived) return false;
    } else {
      if (thread.archived) return false;
      if (filter === 'unread' && thread.unreadCount === 0) return false;
      if (filter === 'pinned' && !thread.pinned) return false;
      if (filter === 'deliverable' && thread.category !== 'deliverable' && !thread.relatedDeliverableId)
        return false;
      if (filter === 'project' && thread.category !== 'project' && !thread.relatedProjectId)
        return false;
    }

    if (!normalizedQuery) return true;
    const inMeta = [thread.title, thread.ownerName, thread.relatedLabel ?? '']
      .join(' ')
      .toLowerCase()
      .includes(normalizedQuery);
    if (inMeta) return true;

    return thread.messages.some(
      (msg) =>
        msg.text.toLowerCase().includes(normalizedQuery) ||
        msg.authorName.toLowerCase().includes(normalizedQuery) ||
        (msg.attachmentName?.toLowerCase().includes(normalizedQuery) ?? false),
    );
  });

  return [...filtered].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) {
      return a.pinned ? -1 : 1;
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export interface MessageDayGroup {
  dayKey: string;
  messages: ConversationMessage[];
}

export function groupMessagesByDay(messages: ConversationMessage[]): MessageDayGroup[] {
  const groups: MessageDayGroup[] = [];
  for (const msg of messages) {
    const dayKey = msg.createdAt.slice(0, 10);
    const last = groups[groups.length - 1];
    if (last && last.dayKey === dayKey) {
      last.messages.push(msg);
    } else {
      groups.push({ dayKey, messages: [msg] });
    }
  }
  return groups;
}
