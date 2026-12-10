import type { ConversationMessage, ConversationThread } from '../../../shared/types/domain';
import { supabase } from '../config';
import { mapConversationRow, mapMessageRow, type DbRow } from '../mappers';
import {
  MESSAGES_PAGE_SIZE,
  clampStr,
  fetchPaginatedTable,
  generateSafeId,
  throwIfError,
  type CollectionCursorMeta,
} from './shared';

export async function createConversationAtomic(params: {
  brandId: string;
  createdBy: string;
  authorName: string;
  authorOrg: 'client' | 'agency';
  thread: Omit<ConversationThread, 'id' | 'brandId' | 'messages' | 'updatedAt'>;
  firstMessageText: string;
  firstMessageMentions?: string[];
}): Promise<string> {
  const threadId = generateSafeId('conv');
  const msgId = generateSafeId('msg');

  const { error: threadErr } = await supabase
    .from('portal_conversations')
    .insert({
      id: threadId,
      brand_id: params.brandId,
      category: params.thread.category,
      related_id: params.thread.relatedId ?? null,
      related_label: params.thread.relatedLabel ?? null,
      related_project_id: params.thread.relatedProjectId || null,
      related_deliverable_id: params.thread.relatedDeliverableId || null,
      title: clampStr(params.thread.title, 200),
      owner_name: params.thread.ownerName ?? '',
      participant_ids: params.thread.participantIds ?? [],
      status: params.thread.status ?? 'received',
      out_of_scope: Boolean(params.thread.outOfScope),
      pinned: Boolean(params.thread.pinned),
      archived: Boolean(params.thread.archived),
      unread_count: params.thread.unreadCount ?? 0,
      created_by: params.createdBy || null,
    });

  throwIfError(threadErr, 'Erro ao criar conversa');

  const { error: msgErr } = await supabase
    .from('portal_messages')
    .insert({
      id: msgId,
      conversation_id: threadId,
      brand_id: params.brandId,
      author_id: params.createdBy,
      author_name: params.authorName,
      author_org: params.authorOrg,
      text: params.firstMessageText ?? '',
      mentions: params.firstMessageMentions ?? [],
      reactions: [],
      pinned: false,
      edited: false,
    });

  throwIfError(msgErr, 'Erro ao enviar mensagem inicial');
  return threadId;
}

export async function updateConversationRecord(
  brandId: string,
  threadId: string,
  patch: Partial<Omit<ConversationThread, 'messages'>>,
): Promise<void> {
  const payload: Record<string, unknown> = {};
  if (patch.title !== undefined) payload.title = clampStr(patch.title, 200);
  if (patch.category !== undefined) payload.category = patch.category;
  if (patch.relatedId !== undefined) payload.related_id = patch.relatedId || null;
  if (patch.relatedLabel !== undefined) payload.related_label = patch.relatedLabel || null;
  if (patch.relatedProjectId !== undefined)
    payload.related_project_id = patch.relatedProjectId || null;
  if (patch.relatedDeliverableId !== undefined)
    payload.related_deliverable_id = patch.relatedDeliverableId || null;
  if (patch.ownerName !== undefined) payload.owner_name = patch.ownerName;
  if (patch.participantIds !== undefined) payload.participant_ids = patch.participantIds;
  if (patch.status !== undefined) payload.status = patch.status;
  if (patch.outOfScope !== undefined) payload.out_of_scope = patch.outOfScope;
  if (patch.pinned !== undefined) payload.pinned = patch.pinned;
  if (patch.archived !== undefined) payload.archived = patch.archived;
  if (patch.unreadCount !== undefined) payload.unread_count = patch.unreadCount;

  const { error } = await supabase
    .from('portal_conversations')
    .update(payload)
    .eq('brand_id', brandId)
    .eq('id', threadId);

  throwIfError(error, 'Erro ao atualizar conversa');
}

export async function deleteConversationRecord(brandId: string, threadId: string): Promise<void> {
  const { error } = await supabase
    .from('portal_conversations')
    .delete()
    .eq('brand_id', brandId)
    .eq('id', threadId);
  throwIfError(error, 'Erro ao excluir conversa');
}

export async function createMessageRecord(
  params: {
    brandId: string;
    threadId: string;
    authorId: string;
    attachmentStoragePath?: string;
  } & Omit<ConversationMessage, 'id' | 'createdAt'>,
): Promise<ConversationMessage> {
  const msgId = generateSafeId('msg');
  const { data, error } = await supabase
    .from('portal_messages')
    .insert({
      id: msgId,
      conversation_id: params.threadId,
      brand_id: params.brandId,
      author_id: params.authorId,
      author_name: params.authorName,
      author_org: params.authorOrg,
      text: params.text ?? '',
      mentions: params.mentions ?? [],
      attachment_name: params.attachmentName ?? null,
      attachment_type: params.attachmentType ?? null,
      attachment_size: params.attachmentSize ?? null,
      attachment_preview_url: params.attachmentPreviewUrl ?? null,
      attachment_storage_path: params.attachmentStoragePath ?? null,
      audio_duration_sec: params.audioDurationSec ?? null,
      reply_to: params.replyTo ?? null,
      reactions: params.reactions ?? [],
      pinned: Boolean(params.pinned),
      edited: Boolean(params.edited),
    })
    .select('*')
    .single();

  throwIfError(error, 'Erro ao enviar mensagem');

  await supabase
    .from('portal_conversations')
    .update({ updated_at: new Date().toISOString() })
    .eq('brand_id', params.brandId)
    .eq('id', params.threadId);

  return mapMessageRow(data as DbRow);
}

export async function updateMessageRecord(
  brandId: string,
  threadId: string,
  messageId: string,
  patch: Partial<ConversationMessage>,
): Promise<void> {
  const payload: Record<string, unknown> = {};
  if (patch.text !== undefined) payload.text = patch.text;
  if (patch.reactions !== undefined) payload.reactions = patch.reactions;
  if (patch.pinned !== undefined) payload.pinned = patch.pinned;
  if (patch.edited !== undefined) payload.edited = patch.edited;

  const { error } = await supabase
    .from('portal_messages')
    .update(payload)
    .eq('brand_id', brandId)
    .eq('conversation_id', threadId)
    .eq('id', messageId);

  throwIfError(error, 'Erro ao atualizar mensagem');
}

export async function deleteMessageRecord(
  brandId: string,
  threadId: string,
  messageId: string,
): Promise<void> {
  const { error } = await supabase
    .from('portal_messages')
    .delete()
    .eq('brand_id', brandId)
    .eq('conversation_id', threadId)
    .eq('id', messageId);

  throwIfError(error, 'Erro ao excluir mensagem');
}

export async function markConversationReadRecord(
  _brandId: string,
  conversationId: string,
): Promise<void> {
  const { data: userData } = await supabase.auth.getUser();
  const uid = userData.user?.id;
  if (!uid) return;

  const { error } = await supabase
    .from('portal_conversation_reads')
    .upsert(
      { conversation_id: conversationId, user_id: uid, last_read_at: new Date().toISOString() },
      { onConflict: 'conversation_id,user_id' },
    );

  throwIfError(error, 'Erro ao marcar conversa como lida');
}

async function fetchConversationUnreadMap(brandId: string): Promise<Map<string, number> | null> {
  const { data, error } = await supabase.rpc('portal_get_conversation_unread_counts', {
    p_brand_id: brandId,
  });
  if (error || !Array.isArray(data)) return null;
  const map = new Map<string, number>();
  for (const row of data as { conversation_id?: unknown; unread_count?: unknown }[]) {
    if (typeof row.conversation_id === 'string') {
      map.set(row.conversation_id, Math.max(0, Number(row.unread_count ?? 0)));
    }
  }
  return map;
}

export async function fetchMoreConversationsPage(
  brandId: string,
  lastCursor: unknown,
): Promise<{ items: ConversationThread[]; hasMore: boolean; lastCursor: number | null }> {
  const [page, unreadMap] = await Promise.all([
    fetchPaginatedTable(
      'portal_conversations',
      brandId,
      'updated_at',
      false,
      lastCursor,
      mapConversationRow,
    ),
    fetchConversationUnreadMap(brandId),
  ]);
  if (!unreadMap) return page;
  return {
    ...page,
    items: page.items.map((item) => ({
      ...item,
      unreadCount: unreadMap.get(item.id) ?? 0,
    })),
  };
}

export async function fetchOlderThreadMessages(
  brandId: string,
  threadId: string,
  lastCursor: unknown,
): Promise<{ items: ConversationMessage[]; hasMore: boolean; lastCursor: string | null }> {
  const oldestCreatedAt = typeof lastCursor === 'string' ? lastCursor : new Date().toISOString();
  const { data, error } = await supabase
    .from('portal_messages')
    .select('*')
    .eq('brand_id', brandId)
    .eq('conversation_id', threadId)
    .lt('created_at', oldestCreatedAt)
    .order('created_at', { ascending: false })
    .limit(MESSAGES_PAGE_SIZE + 1);

  throwIfError(error, 'Erro ao carregar mensagens anteriores');
  const rows = (data ?? []) as DbRow[];
  const hasMore = rows.length > MESSAGES_PAGE_SIZE;
  const sliced = hasMore ? rows.slice(0, MESSAGES_PAGE_SIZE) : rows;
  const items = sliced.reverse().map(mapMessageRow);
  return {
    items,
    hasMore,
    lastCursor: hasMore && items.length > 0 ? items[0].createdAt : null,
  };
}

export function subscribeToThreadMessages(
  brandId: string,
  threadId: string,
  onMessages: (messages: ConversationMessage[]) => void,
  options?: { onMeta?: (meta: CollectionCursorMeta) => void },
): () => void {
  let disposed = false;

  const load = async () => {
    const { data, error } = await supabase
      .from('portal_messages')
      .select('*')
      .eq('brand_id', brandId)
      .eq('conversation_id', threadId)
      .order('created_at', { ascending: false })
      .limit(MESSAGES_PAGE_SIZE + 1);

    if (!disposed && !error && data) {
      const hasMore = data.length > MESSAGES_PAGE_SIZE;
      const sliced = hasMore ? data.slice(0, MESSAGES_PAGE_SIZE) : data;
      const messages = sliced.reverse().map((r) => mapMessageRow(r as DbRow));
      onMessages(messages);
      options?.onMeta?.({
        hasMore,
        lastCursor: hasMore && messages.length > 0 ? messages[0].createdAt : null,
      });
    }
  };

  void load();

  const channel = supabase
    .channel(`portal_messages_${threadId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'portal_messages',
        filter: `conversation_id=eq.${threadId}`,
      },
      () => {
        void load();
      },
    )
    .subscribe();

  return () => {
    disposed = true;
    void supabase.removeChannel(channel);
  };
}
