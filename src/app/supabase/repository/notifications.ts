import type { PortalNotification } from '../../../shared/types/domain';
import { supabase } from '../config';
import { mapNotificationRow, type DbRow } from '../mappers';
import { PAGE_LIMIT, generateSafeId, throwIfError } from './shared';

export async function createNotificationRecord(
  brandId: string,
  createdBy: string,
  input: Omit<PortalNotification, 'id' | 'brandId' | 'createdAt'>,
): Promise<void> {
  const actorId = createdBy || (await supabase.auth.getUser()).data.user?.id || null;
  const { error } = await supabase.from('portal_notifications').insert({
    id: generateSafeId('notif'),
    brand_id: brandId,
    category: input.category,
    title: input.title,
    description: input.description ?? '',
    requires_action: Boolean(input.requiresAction),
    group_key: input.groupKey ?? '',
    target_section: input.targetSection ?? 'overview',
    target_item_id: input.targetItemId ?? null,
    created_by: actorId,
  });
  throwIfError(error, 'Erro ao criar notificação');
}

export async function markNotificationReadRecord(
  _brandId: string,
  notificationId: string,
): Promise<void> {
  const { data: userData } = await supabase.auth.getUser();
  const uid = userData.user?.id;
  if (!uid) return;

  const { error } = await supabase
    .from('portal_notification_reads')
    .upsert(
      { notification_id: notificationId, user_id: uid },
      { onConflict: 'notification_id,user_id', ignoreDuplicates: true },
    );

  throwIfError(error, 'Erro ao marcar notificação como lida');
}

export async function markAllNotificationsReadBatch(
  _brandId: string,
  notificationIds: string[],
): Promise<void> {
  if (notificationIds.length === 0) return;
  const { data: userData } = await supabase.auth.getUser();
  const uid = userData.user?.id;
  if (!uid) return;

  const rows = notificationIds.map((id) => ({ notification_id: id, user_id: uid }));
  const { error } = await supabase
    .from('portal_notification_reads')
    .upsert(rows, { onConflict: 'notification_id,user_id', ignoreDuplicates: true });

  throwIfError(error, 'Erro ao marcar notificações como lidas');
}

export async function fetchMoreNotificationsPage(
  brandId: string,
  _canViewFinancial: boolean,
  lastCursor: unknown,
): Promise<{ items: PortalNotification[]; hasMore: boolean; lastCursor: number | null }> {
  const offset = typeof lastCursor === 'number' ? lastCursor : 0;
  const { data: userData } = await supabase.auth.getUser();
  const uid = userData.user?.id;
  const { data, error } = await supabase
    .from('portal_notifications')
    .select('*')
    .eq('brand_id', brandId)
    .order('created_at', { ascending: false })
    .range(offset, offset + PAGE_LIMIT);

  throwIfError(error, 'Erro ao paginar notificações');
  const rows = (data ?? []) as DbRow[];
  const hasMore = rows.length > PAGE_LIMIT;
  const sliced = hasMore ? rows.slice(0, PAGE_LIMIT) : rows;

  const ids = sliced.map((r) => String(r.id));
  const readSet = new Set<string>();
  if (uid && ids.length > 0) {
    const { data: reads } = await supabase
      .from('portal_notification_reads')
      .select('notification_id')
      .eq('user_id', uid)
      .in('notification_id', ids);
    for (const r of reads ?? []) {
      readSet.add(String((r as DbRow).notification_id));
    }
  }

  const nextOffset = offset + sliced.length;
  return {
    items: sliced.map((r) => mapNotificationRow(r, readSet.has(String(r.id)))),
    hasMore,
    lastCursor: hasMore ? nextOffset : null,
  };
}
