import type { AssetFile } from '../../../shared/types/domain';
import { supabase } from '../config';
import { mapFileRow, type DbRow } from '../mappers';
import { deleteStorageObject } from '../storageService';
import { fetchPaginatedTable, generateSafeId, throwIfError } from './shared';

export async function createFileRecord(
  brandId: string,
  createdBy: string,
  input: Omit<AssetFile, 'id' | 'brandId' | 'updatedAt'> & { updatedAt?: string },
): Promise<AssetFile> {
  const id = generateSafeId('file');
  const { data, error } = await supabase
    .from('portal_files')
    .insert({
      id,
      brand_id: brandId,
      project_id: input.projectId || null,
      project_name: input.projectName ?? '',
      name: input.name,
      category: input.category,
      file_type: input.fileType,
      size_bytes: input.sizeBytes ?? 0,
      version: input.version ?? 'v1',
      is_current_valid: input.isCurrentValid ?? true,
      approved_by: input.approvedBy ?? null,
      period: input.period ?? '',
      preview_url: input.previewUrl ?? null,
      download_url: input.downloadUrl ?? null,
      storage_path: input.storagePath ?? null,
      thumbnail_storage_path: input.thumbnailStoragePath ?? null,
      mime_type: input.mimeType ?? null,
      uploaded_by: createdBy || null,
      previous_versions: input.previousVersions ?? [],
    })
    .select('*')
    .single();

  throwIfError(error, 'Erro ao registrar arquivo');
  return mapFileRow(data as DbRow);
}

export async function deleteFileRecord(
  brandId: string,
  fileId: string,
  storagePath?: string,
  thumbnailStoragePath?: string,
): Promise<void> {
  const { error } = await supabase
    .from('portal_files')
    .delete()
    .eq('brand_id', brandId)
    .eq('id', fileId);
  throwIfError(error, 'Erro ao excluir arquivo');

  if (storagePath) {
    await deleteStorageObject(storagePath);
  }
  if (thumbnailStoragePath) {
    await deleteStorageObject(thumbnailStoragePath);
  }
}

export const fetchMoreFilesPage = (brandId: string, lastCursor: unknown) =>
  fetchPaginatedTable('portal_files', brandId, 'updated_at', false, lastCursor, mapFileRow);
