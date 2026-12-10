import { useCallback, useMemo } from 'react';
import type { AssetFile } from '../../../shared/types/domain';
import { hasPermission } from '../../../modules/clients/permissions';
import { inferAssetFileType } from '../../supabase/mediaUtils';
import { createFileRecord, deleteFileRecord } from '../../supabase/portalRepository';
import { useToast } from '../ToastProvider';
import { useInternalStore } from './PortalStoreContext';

export function useFilesModule() {
  const {
    files,
    projects,
    currentUser,
    isSystemAdmin,
    activeBrand,
    services,
    hasMoreCollection,
    loadingMoreCollection,
    loadMoreCollection,
  } = useInternalStore();
  const { pushToast } = useToast();
  const canViewFinancial = hasPermission(currentUser.role, 'view_financial');
  const canUpload = isSystemAdmin || currentUser.role !== 'viewer';
  const canDelete = isSystemAdmin || currentUser.role === 'admin';

  const visibleFiles = useMemo(
    () =>
      files.filter((f) => {
        if (f.category === 'Contratos' && !canViewFinancial) return false;
        return true;
      }),
    [files, canViewFinancial],
  );

  const uploadFile = useCallback(
    async (input: {
      name: string;
      category: AssetFile['category'];
      projectId?: string;
      sizeBytes: number;
      version?: string;
      previewUrl?: string;
      downloadUrl?: string;
      storagePath?: string;
      thumbnailStoragePath?: string;
      mimeType?: string;
    }) => {
      if (!activeBrand.id) return { ok: false, error: 'Marca não selecionada.' };
      if (!canUpload) return { ok: false, error: 'Seu perfil não tem permissão para enviar arquivos.' };
      if (!input.name.trim()) return { ok: false, error: 'Informe o nome do arquivo.' };
      const proj = input.projectId ? projects.find((p) => p.id === input.projectId) : undefined;
      try {
        const created = await createFileRecord(activeBrand.id, currentUser.id, {
          projectId: proj?.id ?? '',
          projectName: proj?.name ?? 'Acervo Geral',
          name: input.name.trim(),
          category: input.category,
          fileType: inferAssetFileType(input.name),
          sizeBytes: input.sizeBytes,
          version: input.version?.trim() || 'v1',
          isCurrentValid: true,
          period: services.clock.todayIso().slice(0, 7),
          previewUrl: input.previewUrl,
          downloadUrl: input.downloadUrl,
          storagePath: input.storagePath,
          thumbnailStoragePath: input.thumbnailStoragePath,
          mimeType: input.mimeType,
          uploadedBy: currentUser.name,
        });
        pushToast({ tone: 'success', title: `Arquivo "${created.name}" salvo no acervo` });
        return { ok: true, file: created };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao enviar arquivo.';
        pushToast({ tone: 'error', title: 'Erro ao salvar arquivo', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand.id, canUpload, projects, currentUser.id, currentUser.name, services.clock, pushToast],
  );

  const deleteFile = useCallback(
    async (fileId: string) => {
      if (!activeBrand.id) return { ok: false };
      if (!canDelete) {
        pushToast({
          tone: 'error',
          title: 'Sem permissão para excluir',
          description: 'Apenas administradores da marca podem excluir arquivos.',
        });
        return { ok: false };
      }
      const target = files.find((f) => f.id === fileId);
      try {
        await deleteFileRecord(
          activeBrand.id,
          fileId,
          target?.storagePath,
          target?.thumbnailStoragePath,
        );
        pushToast({ tone: 'info', title: 'Arquivo removido do acervo' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Erro ao excluir arquivo',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, canDelete, files, pushToast],
  );

  return {
    files: visibleFiles,
    hasMore: hasMoreCollection('files'),
    loadingMore: loadingMoreCollection('files'),
    loadMore: () => loadMoreCollection('files'),
    canUpload,
    canDelete,
    uploadFile,
    deleteFile,
  };
}
