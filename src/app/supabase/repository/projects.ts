import type { Project } from '../../../shared/types/domain';
import { supabase } from '../config';
import { mapProjectRow, type DbRow } from '../mappers';
import { clampStr, fetchPaginatedTable, generateSafeId, throwIfError } from './shared';

export async function createProjectRecord(
  brandId: string,
  createdBy: string,
  input: Omit<Project, 'id' | 'brandId'>,
): Promise<Project> {
  const id = generateSafeId('proj');
  const { data, error } = await supabase
    .from('portal_projects')
    .insert({
      id,
      brand_id: brandId,
      name: clampStr(input.name, 200),
      objective: input.objective ?? '',
      scope: input.scope ?? [],
      status: input.status,
      progress: input.progress ?? 0,
      start_date: input.startDate ?? '',
      due_date: input.dueDate ?? '',
      agency_owner: input.agencyOwner ?? {},
      client_owner: input.clientOwner ?? {},
      stages: input.stages ?? [],
      next_milestone: input.nextMilestone ?? { title: '', date: '' },
      deadline_changes: input.deadlineChanges ?? [],
      client_requirements: input.clientRequirements ?? [],
      decisions: input.decisions ?? [],
      history: input.history ?? [],
      archived: Boolean(input.archived),
      created_by: createdBy || null,
    })
    .select('*')
    .single();

  throwIfError(error, 'Erro ao criar projeto');
  return mapProjectRow(data as DbRow);
}

export async function updateProjectRecord(
  brandId: string,
  projectId: string,
  patch: Partial<Project>,
): Promise<void> {
  const payload: Record<string, unknown> = {};
  if (patch.name !== undefined) payload.name = clampStr(patch.name, 200);
  if (patch.objective !== undefined) payload.objective = patch.objective;
  if (patch.scope !== undefined) payload.scope = patch.scope;
  if (patch.status !== undefined) payload.status = patch.status;
  if (patch.progress !== undefined) payload.progress = patch.progress;
  if (patch.startDate !== undefined) payload.start_date = patch.startDate;
  if (patch.dueDate !== undefined) payload.due_date = patch.dueDate;
  if (patch.agencyOwner !== undefined) payload.agency_owner = patch.agencyOwner;
  if (patch.clientOwner !== undefined) payload.client_owner = patch.clientOwner;
  if (patch.stages !== undefined) payload.stages = patch.stages;
  if (patch.nextMilestone !== undefined) payload.next_milestone = patch.nextMilestone;
  if (patch.deadlineChanges !== undefined) payload.deadline_changes = patch.deadlineChanges;
  if (patch.clientRequirements !== undefined) payload.client_requirements = patch.clientRequirements;
  if (patch.decisions !== undefined) payload.decisions = patch.decisions;
  if (patch.history !== undefined) payload.history = patch.history;
  if (patch.archived !== undefined) payload.archived = patch.archived;

  const { error } = await supabase
    .from('portal_projects')
    .update(payload)
    .eq('brand_id', brandId)
    .eq('id', projectId);

  throwIfError(error, 'Erro ao atualizar projeto');
}

export async function deleteProjectRecord(brandId: string, projectId: string): Promise<void> {
  const { error } = await supabase
    .from('portal_projects')
    .delete()
    .eq('brand_id', brandId)
    .eq('id', projectId);

  throwIfError(error, 'Erro ao excluir projeto');
}

export const fetchMoreProjectsPage = (brandId: string, lastCursor: unknown) =>
  fetchPaginatedTable('portal_projects', brandId, 'updated_at', false, lastCursor, mapProjectRow);
