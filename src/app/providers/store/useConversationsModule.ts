import { useCallback, useMemo } from 'react';
import type {
  ConversationParticipant,
  ConversationThread,
  MessageReplyRef,
} from '../../../shared/types/domain';
import type { SendMessageAttachment } from '../../../modules/conversations/rules';
import { inferAssetFileType } from '../../supabase/mediaUtils';
import {
  createConversationAtomic,
  createFileRecord,
  createMessageRecord,
  deleteConversationRecord,
  deleteMessageRecord,
  markConversationReadRecord,
  updateConversationRecord,
  updateMessageRecord,
} from '../../supabase/portalRepository';
import { useToast } from '../ToastProvider';
import { extractMentions, useInternalStore } from './PortalStoreContext';

export function useConversationsModule() {
  const {
    conversations,
    brandMembers,
    projects,
    deliverables,
    activeConversationId,
    setActiveConversationId,
    hasOlderMessages,
    loadingOlderMessages,
    loadOlderMessages,
    hasMoreCollection,
    loadingMoreCollection,
    loadMoreCollection,
    markConversationReadLocal,
    currentUser,
    activeBrand,
    services,
  } = useInternalStore();
  const { pushToast } = useToast();

  const availableParticipants = useMemo<ConversationParticipant[]>(() => {
    const list: ConversationParticipant[] = brandMembers.map((m) => ({
      id: m.userId,
      name: m.name,
      roleLabel: m.roleLabel,
      organization: m.organization,
    }));
    if (!list.some((p) => p.id === currentUser.id) && currentUser.id) {
      list.unshift({
        id: currentUser.id,
        name: currentUser.name,
        roleLabel: currentUser.roleLabel,
        organization: 'client',
        email: currentUser.email,
      });
    }
    return list;
  }, [brandMembers, currentUser]);

  const sendMessage = useCallback(
    async (
      threadId: string,
      text: string,
      options?: {
        attachmentName?: string;
        attachment?: SendMessageAttachment;
        replyTo?: MessageReplyRef;
      },
    ) => {
      if (!activeBrand.id) return { ok: false, error: 'Marca não selecionada.' };
      const att = options?.attachment;
      const attName = att?.name ?? options?.attachmentName;
      if (!text.trim() && !attName) {
        return { ok: false, error: 'Escreva uma mensagem ou anexe um arquivo.' };
      }

      const mentions = extractMentions(text);
      try {
        await createMessageRecord({
          brandId: activeBrand.id,
          threadId,
          authorId: currentUser.id,
          authorName: currentUser.name,
          authorOrg: 'client',
          text: text.trim() || (attName ? `Anexo enviado: ${attName}` : ''),
          mentions,
          attachmentName: attName,
          attachmentType: att?.type,
          attachmentSize: att?.size,
          attachmentPreviewUrl: att?.previewUrl,
          audioDurationSec: att?.audioDurationSec,
          replyTo: options?.replyTo,
        });

        if (attName && att?.type !== 'audio') {
          const thread = conversations.find((t) => t.id === threadId);
          const linkedProject = projects.find((p) => p.id === thread?.relatedProjectId);
          await createFileRecord(activeBrand.id, currentUser.id, {
            projectId: linkedProject?.id ?? '',
            projectName: linkedProject?.name ?? thread?.title ?? 'Conversas',
            name: attName,
            category: 'Documentos',
            fileType: inferAssetFileType(attName),
            sizeBytes: att?.previewUrl ? att.previewUrl.length : 10240,
            version: 'v1',
            isCurrentValid: true,
            period: services.clock.todayIso().slice(0, 7),
            previewUrl: att?.previewUrl,
          }).catch(() => {});
        }

        markConversationReadLocal(threadId);
        void markConversationReadRecord(activeBrand.id, threadId).catch(() => {});

        return { ok: true };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao enviar mensagem.';
        pushToast({ tone: 'error', title: 'Erro ao enviar mensagem', description: error });
        return { ok: false, error };
      }
    },
    [
      activeBrand.id,
      currentUser,
      conversations,
      projects,
      services.clock,
      markConversationReadLocal,
      pushToast,
    ],
  );

  const deleteMessage = useCallback(
    async (threadId: string, messageId: string) => {
      if (!activeBrand.id) return { ok: false };
      try {
        await deleteMessageRecord(activeBrand.id, threadId, messageId);
        pushToast({ tone: 'info', title: 'Mensagem excluída' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Não foi possível excluir a mensagem',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, pushToast],
  );

  const toggleReaction = useCallback(
    async (threadId: string, messageId: string, emoji: string) => {
      if (!activeBrand.id) return;
      const thread = conversations.find((t) => t.id === threadId);
      const msg = thread?.messages.find((m) => m.id === messageId);
      if (!msg) return;

      const existing = msg.reactions ?? [];
      const found = existing.find((r) => r.emoji === emoji);
      let nextReactions;
      if (found) {
        const hasMine = found.users.includes(currentUser.name);
        const nextUsers = hasMine
          ? found.users.filter((u) => u !== currentUser.name)
          : [...found.users, currentUser.name];
        nextReactions =
          nextUsers.length === 0
            ? existing.filter((r) => r.emoji !== emoji)
            : existing.map((r) => (r.emoji === emoji ? { ...r, users: nextUsers } : r));
      } else {
        nextReactions = [...existing, { emoji, users: [currentUser.name] }];
      }

      await updateMessageRecord(activeBrand.id, threadId, messageId, { reactions: nextReactions });
    },
    [activeBrand.id, conversations, currentUser.name],
  );

  const togglePinMessage = useCallback(
    async (threadId: string, messageId: string) => {
      if (!activeBrand.id) return;
      const thread = conversations.find((t) => t.id === threadId);
      const msg = thread?.messages.find((m) => m.id === messageId);
      if (!msg) return;
      await updateMessageRecord(activeBrand.id, threadId, messageId, { pinned: !msg.pinned });
      pushToast({
        tone: 'info',
        title: msg.pinned ? 'Mensagem desafixada' : 'Mensagem fixada na conversa',
      });
    },
    [activeBrand.id, conversations, pushToast],
  );

  const editMessage = useCallback(
    async (threadId: string, messageId: string, newText: string) => {
      if (!activeBrand.id || !newText.trim()) return { ok: false };
      try {
        await updateMessageRecord(activeBrand.id, threadId, messageId, {
          text: newText.trim(),
          mentions: extractMentions(newText),
          edited: true,
        });
        pushToast({ tone: 'success', title: 'Mensagem editada' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Erro ao editar mensagem',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, pushToast],
  );

  const togglePinThread = useCallback(
    async (threadId: string) => {
      const thread = conversations.find((t) => t.id === threadId);
      if (!thread || !activeBrand.id) return;
      await updateConversationRecord(activeBrand.id, threadId, { pinned: !thread.pinned });
      pushToast({ tone: 'info', title: thread.pinned ? 'Conversa desafixada' : 'Conversa fixada' });
    },
    [conversations, activeBrand.id, pushToast],
  );

  const toggleArchiveThread = useCallback(
    async (threadId: string) => {
      const thread = conversations.find((t) => t.id === threadId);
      if (!thread || !activeBrand.id) return;
      await updateConversationRecord(activeBrand.id, threadId, { archived: !thread.archived });
      pushToast({
        tone: 'info',
        title: thread.archived ? 'Conversa restaurada' : 'Conversa arquivada',
      });
    },
    [conversations, activeBrand.id, pushToast],
  );

  const deleteThread = useCallback(
    async (threadId: string) => {
      if (!activeBrand.id) return { ok: false };
      try {
        await deleteConversationRecord(activeBrand.id, threadId);
        if (activeConversationId === threadId) setActiveConversationId(null);
        pushToast({ tone: 'info', title: 'Conversa excluída' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Erro ao excluir conversa',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, activeConversationId, setActiveConversationId, pushToast],
  );

  const updateThreadStatus = useCallback(
    async (threadId: string, status: ConversationThread['status']) => {
      if (!activeBrand.id) return;
      await updateConversationRecord(activeBrand.id, threadId, { status });
      pushToast({ tone: 'success', title: 'Status da conversa atualizado' });
    },
    [activeBrand.id, pushToast],
  );

  const updateThreadDetails = useCallback(
    async (
      threadId: string,
      patch: {
        title?: string;
        category?: ConversationThread['category'];
        ownerName?: string;
        status?: ConversationThread['status'];
        outOfScope?: boolean;
        relatedProjectId?: string | null;
        relatedDeliverableId?: string | null;
      },
    ) => {
      if (!activeBrand.id) return { ok: false, error: 'Marca não selecionada.' };
      if (patch.title !== undefined && !patch.title.trim()) {
        return { ok: false, error: 'O título da conversa não pode ficar vazio.' };
      }
      const proj = patch.relatedProjectId
        ? projects.find((p) => p.id === patch.relatedProjectId)
        : undefined;
      const del = patch.relatedDeliverableId
        ? deliverables.find((d) => d.id === patch.relatedDeliverableId)
        : undefined;

      try {
        await updateConversationRecord(activeBrand.id, threadId, {
          title: patch.title,
          category: patch.category,
          ownerName: patch.ownerName,
          status: patch.status,
          outOfScope: patch.outOfScope,
          relatedProjectId:
            patch.relatedProjectId === null ? '' : patch.relatedProjectId ?? undefined,
          relatedDeliverableId:
            patch.relatedDeliverableId === null ? '' : patch.relatedDeliverableId ?? undefined,
          relatedLabel: del?.title ?? proj?.name ?? undefined,
          relatedId: del?.id ?? proj?.id ?? undefined,
        });
        pushToast({ tone: 'success', title: 'Detalhes da conversa salvos' });
        return { ok: true };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao salvar detalhes.';
        pushToast({ tone: 'error', title: 'Erro ao atualizar conversa', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand.id, projects, deliverables, pushToast],
  );

  const linkThreadEntities = useCallback(
    async (
      threadId: string,
      links: { relatedProjectId?: string | null; relatedDeliverableId?: string | null },
    ) => {
      if (!activeBrand.id) return { ok: false };
      const proj = links.relatedProjectId
        ? projects.find((p) => p.id === links.relatedProjectId)
        : undefined;
      const del = links.relatedDeliverableId
        ? deliverables.find((d) => d.id === links.relatedDeliverableId)
        : undefined;

      await updateConversationRecord(activeBrand.id, threadId, {
        relatedProjectId: links.relatedProjectId === null ? '' : links.relatedProjectId ?? undefined,
        relatedDeliverableId:
          links.relatedDeliverableId === null ? '' : links.relatedDeliverableId ?? undefined,
        relatedLabel: del?.title ?? proj?.name ?? '',
        relatedId: del?.id ?? proj?.id ?? '',
      });
      pushToast({ tone: 'success', title: 'Vínculo atualizado' });
      return { ok: true };
    },
    [activeBrand.id, projects, deliverables, pushToast],
  );

  const addParticipant = useCallback(
    async (threadId: string, participantId: string) => {
      const thread = conversations.find((t) => t.id === threadId);
      if (!thread || !activeBrand.id) return { ok: false };
      const existing = thread.participantIds ?? [];
      if (existing.includes(participantId)) return { ok: true };
      await updateConversationRecord(activeBrand.id, threadId, {
        participantIds: [...existing, participantId],
      });
      pushToast({ tone: 'success', title: 'Participante adicionado à conversa' });
      return { ok: true };
    },
    [conversations, activeBrand.id, pushToast],
  );

  const removeParticipant = useCallback(
    async (threadId: string, participantId: string) => {
      const thread = conversations.find((t) => t.id === threadId);
      if (!thread || !activeBrand.id) return { ok: false };
      const existing = thread.participantIds ?? [];
      await updateConversationRecord(activeBrand.id, threadId, {
        participantIds: existing.filter((id) => id !== participantId),
      });
      pushToast({ tone: 'info', title: 'Participante removido da conversa' });
      return { ok: true };
    },
    [conversations, activeBrand.id, pushToast],
  );

  const markThreadRead = useCallback(
    async (threadId: string) => {
      const thread = conversations.find((t) => t.id === threadId);
      if (!thread || !activeBrand.id || thread.unreadCount === 0) return;
      markConversationReadLocal(threadId);
      await markConversationReadRecord(activeBrand.id, threadId).catch(() => {});
    },
    [conversations, activeBrand.id, markConversationReadLocal],
  );

  const createRequest = useCallback(
    async (input: {
      title: string;
      category: ConversationThread['category'];
      description: string;
      outOfScope: boolean;
      ownerName?: string;
      relatedProjectId?: string;
      relatedDeliverableId?: string;
      participantIds?: string[];
    }) => {
      if (!activeBrand.id) return { ok: false, error: 'Marca não selecionada.' };
      if (!input.title.trim()) return { ok: false, error: 'Informe um título para a conversa.' };
      if (!input.description.trim()) {
        return { ok: false, error: 'Escreva a mensagem inicial da conversa.' };
      }

      const proj = input.relatedProjectId
        ? projects.find((p) => p.id === input.relatedProjectId)
        : undefined;
      const del = input.relatedDeliverableId
        ? deliverables.find((d) => d.id === input.relatedDeliverableId)
        : undefined;

      const participants = Array.from(
        new Set([currentUser.id, ...(input.participantIds ?? [])]),
      );

      try {
        const threadId = await createConversationAtomic({
          brandId: activeBrand.id,
          createdBy: currentUser.id,
          authorName: currentUser.name,
          authorOrg: 'client',
          thread: {
            category: input.category,
            relatedId: del?.id ?? proj?.id,
            relatedLabel: del?.title ?? proj?.name,
            relatedProjectId: proj?.id,
            relatedDeliverableId: del?.id,
            title: input.title.trim(),
            ownerName: input.ownerName?.trim() || activeBrand.accountLead.name || currentUser.name,
            participantIds: participants,
            status: 'received',
            outOfScope: input.outOfScope,
            pinned: false,
            archived: false,
            unreadCount: 0,
          },
          firstMessageText: input.description.trim(),
          firstMessageMentions: extractMentions(input.description),
        });

        setActiveConversationId(threadId);
        pushToast({ tone: 'success', title: 'Conversa criada com sucesso' });
        return { ok: true, threadId };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao criar conversa.';
        pushToast({ tone: 'error', title: 'Erro ao abrir conversa', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand, currentUser, projects, deliverables, setActiveConversationId, pushToast],
  );

  return {
    conversations,
    availableParticipants,
    activeConversationId,
    setActiveConversationId,
    hasOlderMessages,
    loadingOlderMessages,
    loadOlderMessages,
    hasMore: hasMoreCollection('conversations'),
    loadingMore: loadingMoreCollection('conversations'),
    loadMore: () => loadMoreCollection('conversations'),
    sendMessage,
    deleteMessage,
    createRequest,
    updateThreadDetails,
    linkThreadEntities,
    addParticipant,
    removeParticipant,
    toggleReaction,
    togglePinMessage,
    editMessage,
    togglePinThread,
    toggleArchiveThread,
    deleteThread,
    updateThreadStatus,
    markThreadRead,
  };
}
