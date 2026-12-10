import type {
  ApproverDecision,
  Deliverable,
  DeliverableStatus,
  DeliverableVersion,
} from '../../../shared/types/domain';
import { supabase } from '../config';
import {
  mapDeliverableDecisionRow,
  mapDeliverableRow,
  mapDeliverableVersionRow,
  type DbRow,
} from '../mappers';
import { deleteStorageObject } from '../storageService';
import { clampStr, fetchPaginatedTable, generateSafeId, throwIfError } from './shared';

export async function fetchDeliverableVersions(
  brandId: string,
  deliverableId: string,
): Promise<DeliverableVersion[]> {
  const { data, error } = await supabase
    .from('portal_deliverable_versions')
    .select('*')
    .eq('brand_id', brandId)
    .eq('deliverable_id', deliverableId)
    .order('version_number', { ascending: true });

  throwIfError(error, 'Erro ao carregar versões do entregável');
  return (data ?? []).map((row) => mapDeliverableVersionRow(row as DbRow));
}

export async function fetchDeliverableDecisions(
  brandId: string,
  deliverableId: string,
): Promise<ApproverDecision[]> {
  const { data, error } = await supabase
    .from('portal_deliverable_decisions')
    .select('*')
    .eq('brand_id', brandId)
    .eq('deliverable_id', deliverableId)
    .order('decided_at', { ascending: true });

  throwIfError(error, 'Erro ao carregar histórico de decisões');
  return (data ?? []).map((row) => mapDeliverableDecisionRow(row as DbRow));
}

export async function createDeliverableRecord(
  brandId: string,
  createdBy: string,
  input: Omit<Deliverable, 'id' | 'brandId'>,
): Promise<Deliverable> {
  const id = generateSafeId('del');
  const { data: delRow, error: delErr } = await supabase
    .from('portal_deliverables')
    .insert({
      id,
      brand_id: brandId,
      project_id: input.projectId,
      project_name: input.projectName ?? '',
      title: clampStr(input.title, 200),
      objective: input.objective ?? '',
      format: input.format,
      channel: input.channel,
      campaign: input.campaign ?? '',
      status: input.status,
      review_deadline: input.reviewDeadline ?? '',
      current_version: input.currentVersion ?? 1,
      annotations: input.annotations ?? [],
      approvers: input.approvers ?? [],
      published_url: input.publishedUrl ?? null,
      scheduled_date: input.scheduledDate ?? null,
      scheduled_time: input.scheduledTime ?? null,
      created_by: createdBy || null,
    })
    .select('*')
    .single();

  throwIfError(delErr, 'Erro ao criar entregável');

  const versions = input.versions ?? [];
  if (versions.length > 0) {
    const versionRows = versions.map((v) => ({
      id: generateSafeId(`ver${v.versionNumber}`),
      deliverable_id: id,
      brand_id: brandId,
      version_number: v.versionNumber,
      created_by: v.createdBy,
      change_summary: v.changeSummary,
      slides: v.slides ?? [],
      video_duration_sec: v.videoDurationSec ?? null,
      copy_text: v.copyText ?? null,
      document_outline: v.documentOutline ?? null,
    }));

    const { error: verErr } = await supabase
      .from('portal_deliverable_versions')
      .insert(versionRows);
    throwIfError(verErr, 'Erro ao salvar versões do entregável');
  }

  return mapDeliverableRow(delRow as DbRow, versions, []);
}

export async function updateDeliverableRecord(
  brandId: string,
  deliverableId: string,
  patch: Partial<Deliverable>,
): Promise<void> {
  if (patch.versions && patch.versions.length > 0) {
    const latest = patch.versions[patch.versions.length - 1];
    const { error: verErr } = await supabase
      .from('portal_deliverable_versions')
      .upsert(
        {
          id: generateSafeId(`ver${latest.versionNumber}`),
          deliverable_id: deliverableId,
          brand_id: brandId,
          version_number: latest.versionNumber,
          created_by: latest.createdBy,
          change_summary: latest.changeSummary,
          slides: latest.slides ?? [],
          video_duration_sec: latest.videoDurationSec ?? null,
          copy_text: latest.copyText ?? null,
          document_outline: latest.documentOutline ?? null,
        },
        { onConflict: 'deliverable_id,version_number' },
      );
    throwIfError(verErr, 'Erro ao registrar nova versão');
  }

  const payload: Record<string, unknown> = {};
  if (patch.projectName !== undefined) payload.project_name = patch.projectName;
  if (patch.title !== undefined) payload.title = clampStr(patch.title, 200);
  if (patch.objective !== undefined) payload.objective = patch.objective;
  if (patch.format !== undefined) payload.format = patch.format;
  if (patch.channel !== undefined) payload.channel = patch.channel;
  if (patch.campaign !== undefined) payload.campaign = patch.campaign;
  if (patch.status !== undefined) payload.status = patch.status;
  if (patch.reviewDeadline !== undefined) payload.review_deadline = patch.reviewDeadline;
  if (patch.currentVersion !== undefined) payload.current_version = patch.currentVersion;
  if (patch.annotations !== undefined) payload.annotations = patch.annotations;
  if (patch.approvers !== undefined) payload.approvers = patch.approvers;
  if (patch.publishedUrl !== undefined) payload.published_url = patch.publishedUrl;
  if (patch.scheduledDate !== undefined) payload.scheduled_date = patch.scheduledDate;
  if (patch.scheduledTime !== undefined) payload.scheduled_time = patch.scheduledTime;

  if (Object.keys(payload).length > 0) {
    const { error } = await supabase
      .from('portal_deliverables')
      .update(payload)
      .eq('brand_id', brandId)
      .eq('id', deliverableId);
    throwIfError(error, 'Erro ao atualizar entregável');
  }
}

export interface DecideDeliverableResult {
  decision: ApproverDecision;
  deliverable: Deliverable;
  fullyApproved: boolean;
  nextStatus: DeliverableStatus;
}

export async function decideDeliverableRecord(
  brandId: string,
  deliverableId: string,
  params: {
    decision: 'approved' | 'adjustment_requested';
    expectedVersion: number;
    note?: string;
    slideIndex?: number;
    videoSeconds?: number;
  },
): Promise<DecideDeliverableResult> {
  const { data, error } = await supabase.rpc('portal_decide_deliverable', {
    p_brand_id: brandId,
    p_deliverable_id: deliverableId,
    p_decision: params.decision,
    p_expected_version: params.expectedVersion,
    p_note: params.note ?? null,
    p_slide_index: params.slideIndex ?? null,
    p_video_seconds: params.videoSeconds ?? null,
  });

  throwIfError(error, 'Erro ao registrar decisão no entregável');

  const payload = (data ?? {}) as {
    decision?: DbRow;
    deliverable?: DbRow;
    fullyApproved?: boolean;
    nextStatus?: DeliverableStatus;
  };

  if (!payload.decision || !payload.deliverable) {
    throw new Error('Resposta inválida ao registrar decisão no entregável.');
  }

  const decision = mapDeliverableDecisionRow(payload.decision);
  const deliverable = mapDeliverableRow(payload.deliverable, [], [decision]);

  return {
    decision,
    deliverable,
    fullyApproved: Boolean(payload.fullyApproved),
    nextStatus: payload.nextStatus ?? deliverable.status,
  };
}

export async function deleteDeliverableRecord(
  brandId: string,
  deliverableId: string,
  versions: DeliverableVersion[] = [],
): Promise<void> {
  const { error } = await supabase
    .from('portal_deliverables')
    .delete()
    .eq('brand_id', brandId)
    .eq('id', deliverableId);
  throwIfError(error, 'Erro ao excluir entregável');

  for (const ver of versions) {
    for (const slide of ver.slides ?? []) {
      if (slide.storagePath) {
        await deleteStorageObject(slide.storagePath);
      }
      if (slide.thumbnailStoragePath) {
        await deleteStorageObject(slide.thumbnailStoragePath);
      }
    }
  }
}

export const fetchMoreDeliverablesPage = (brandId: string, lastCursor: unknown) =>
  fetchPaginatedTable('portal_deliverables', brandId, 'updated_at', false, lastCursor, (r) =>
    mapDeliverableRow(r, [], []),
  );

export function subscribeToDeliverableVersions(
  brandId: string,
  deliverableId: string,
  onVersions: (versions: DeliverableVersion[]) => void,
): () => void {
  let disposed = false;

  const load = async () => {
    try {
      const versions = await fetchDeliverableVersions(brandId, deliverableId);
      if (!disposed) onVersions(versions);
    } catch {
      // Ignore transient errors
    }
  };

  void load();

  const channel = supabase
    .channel(`portal_del_versions_${deliverableId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'portal_deliverable_versions',
        filter: `deliverable_id=eq.${deliverableId}`,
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
