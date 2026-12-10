import type { CalendarPublication } from '../../../shared/types/domain';
import { supabase } from '../config';
import { mapCalendarRow, type DbRow } from '../mappers';
import { clampStr, generateSafeId, throwIfError } from './shared';

export async function createPublicationRecord(
  brandId: string,
  createdBy: string,
  input: Omit<CalendarPublication, 'id' | 'brandId'>,
): Promise<CalendarPublication> {
  const id = generateSafeId('pub');
  const { data, error } = await supabase
    .from('portal_calendar_publications')
    .insert({
      id,
      brand_id: brandId,
      deliverable_id: input.deliverableId ?? null,
      project_id: input.projectId || null,
      title: clampStr(input.title, 200),
      campaign: input.campaign ?? '',
      channel: input.channel,
      format: input.format,
      date: input.date,
      time: input.time ?? '10:00',
      status: input.status,
      caption: input.caption ?? null,
      preview_image_url: input.previewImageUrl ?? null,
      published_url: input.publishedUrl ?? null,
      reschedule_request: input.rescheduleRequest ?? null,
      created_by: createdBy || null,
    })
    .select('*')
    .single();

  throwIfError(error, 'Erro ao criar publicação no calendário');
  return mapCalendarRow(data as DbRow);
}

export async function updatePublicationRecord(
  brandId: string,
  pubId: string,
  patch: Partial<CalendarPublication>,
  _isSystemAdmin?: boolean,
): Promise<void> {
  const payload: Record<string, unknown> = {};
  if (patch.title !== undefined) payload.title = clampStr(patch.title, 200);
  if (patch.campaign !== undefined) payload.campaign = patch.campaign;
  if (patch.channel !== undefined) payload.channel = patch.channel;
  if (patch.format !== undefined) payload.format = patch.format;
  if (patch.date !== undefined) payload.date = patch.date;
  if (patch.time !== undefined) payload.time = patch.time;
  if (patch.status !== undefined) payload.status = patch.status;
  if (patch.caption !== undefined) payload.caption = patch.caption;
  if (patch.previewImageUrl !== undefined) payload.preview_image_url = patch.previewImageUrl;
  if (patch.publishedUrl !== undefined) payload.published_url = patch.publishedUrl;
  if (patch.rescheduleRequest !== undefined) payload.reschedule_request = patch.rescheduleRequest;

  const { error } = await supabase
    .from('portal_calendar_publications')
    .update(payload)
    .eq('brand_id', brandId)
    .eq('id', pubId);

  throwIfError(error, 'Erro ao atualizar publicação');
}

export async function deletePublicationRecord(brandId: string, pubId: string): Promise<void> {
  const { error } = await supabase
    .from('portal_calendar_publications')
    .delete()
    .eq('brand_id', brandId)
    .eq('id', pubId);
  throwIfError(error, 'Erro ao excluir publicação');
}

export function subscribeToCalendarPeriod(
  brandId: string,
  startIso: string,
  endIso: string,
  onCalendar: (items: CalendarPublication[]) => void,
): () => void {
  let disposed = false;

  const load = async () => {
    const { data, error } = await supabase
      .from('portal_calendar_publications')
      .select('*')
      .eq('brand_id', brandId)
      .gte('date', startIso)
      .lte('date', endIso)
      .order('date', { ascending: true });

    if (!disposed && !error && data) {
      onCalendar(data.map((r) => mapCalendarRow(r as DbRow)));
    }
  };

  void load();

  const channel = supabase
    .channel(`portal_calendar_${brandId}_${startIso}_${endIso}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'portal_calendar_publications',
        filter: `brand_id=eq.${brandId}`,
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
