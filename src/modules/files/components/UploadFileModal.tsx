import React, { useEffect, useRef, useState } from 'react';
import { FileText, Film, UploadCloud, X } from 'lucide-react';
import type { AssetFile, Project } from '../../../shared/types/domain';
import { formatFileSize } from '../../../shared/formatters';
import { Button, Modal, ProgressBar, Select, TextInput } from '../../../shared/ui';
import {
  ALL_ALLOWED_MEDIA_ACCEPT,
  formatMediaLimitsHint,
  validateStorageFile,
  type MediaKind,
} from '../../../app/supabase/mediaUtils';
import {
  isUploadCancelledError,
  uploadBrandFile,
} from '../../../app/supabase/storageService';
import { useSession } from '../../../app/providers';

export interface UploadFileModalProps {
  open: boolean;
  brandName: string;
  projects: Project[];
  onClose: () => void;
  onSubmit: (input: {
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
  }) => Promise<{ ok: boolean; error?: string }>;
}

export function UploadFileModal({
  open,
  brandName,
  projects,
  onClose,
  onSubmit,
}: UploadFileModalProps) {
  const { activeBrand, currentUser } = useSession();
  const inputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<AssetFile['category']>('Marca');
  const [projectId, setProjectId] = useState('');
  const [version, setVersion] = useState('v1');
  const [sizeBytes, setSizeBytes] = useState(0);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedKind, setSelectedKind] = useState<MediaKind | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | undefined>();
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName('');
    setCategory('Marca');
    setProjectId(projects[0]?.id ?? '');
    setVersion('v1');
    setSizeBytes(0);
    setSelectedFile(null);
    setSelectedKind(null);
    setLocalPreviewUrl(undefined);
    setUploadProgress(null);
    setError(undefined);
  }, [open, projects]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      if (localPreviewUrl && localPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(localPreviewUrl);
      }
    };
  }, [localPreviewUrl]);

  const handleCancelOrClose = () => {
    if (submitting) {
      abortControllerRef.current?.abort();
      return;
    }
    onClose();
  };

  const clearSelectedFile = () => {
    if (localPreviewUrl && localPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(localPreviewUrl);
    }
    setSelectedFile(null);
    setSelectedKind(null);
    setLocalPreviewUrl(undefined);
    setSizeBytes(0);
    setUploadProgress(null);
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const validation = validateStorageFile(file);
    if (!validation.valid) {
      setError(validation.message);
      return;
    }

    if (localPreviewUrl && localPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(localPreviewUrl);
    }

    setError(undefined);
    setSelectedFile(file);
    setSelectedKind(validation.kind);
    setName(file.name);
    setSizeBytes(file.size);

    if (validation.kind === 'image' || validation.kind === 'video') {
      setLocalPreviewUrl(URL.createObjectURL(file));
    } else {
      setLocalPreviewUrl(undefined);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!selectedFile) {
      setError('Selecione um arquivo válido para enviar.');
      return;
    }
    if (!name.trim()) {
      setError('Informe o nome do documento.');
      return;
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setSubmitting(true);
    setError(undefined);
    setUploadProgress(0);

    try {
      const uploaded = await uploadBrandFile({
        brandId: activeBrand.id,
        file: selectedFile,
        scope: 'files',
        uploadedBy: currentUser.id,
        signal: controller.signal,
        onProgress: setUploadProgress,
      });

      const res = await onSubmit({
        name: name.trim(),
        category,
        projectId: projectId || undefined,
        sizeBytes: uploaded.sizeBytes,
        version: version.trim() || 'v1',
        // Keep base64/data URL only for offline demo mode (no storagePath)
        previewUrl: uploaded.storagePath
          ? undefined
          : uploaded.kind === 'image'
            ? uploaded.downloadUrl
            : undefined,
        downloadUrl: uploaded.storagePath ? undefined : uploaded.downloadUrl,
        storagePath: uploaded.storagePath,
        thumbnailStoragePath: uploaded.thumbnailStoragePath,
        mimeType: uploaded.contentType,
      });
      if (!res.ok) {
        setError(res.error ?? 'Erro ao salvar arquivo.');
        return;
      }
      onClose();
    } catch (err) {
      if (isUploadCancelledError(err)) {
        setError('Envio cancelado.');
      } else {
        setError(err instanceof Error ? err.message : 'Erro ao enviar arquivo.');
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleCancelOrClose}
      title="Enviar arquivo ao acervo"
      subtitle={`Repositório oficial de ${brandName}`}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <input
          ref={inputRef}
          type="file"
          accept={ALL_ALLOWED_MEDIA_ACCEPT}
          onChange={handleFilePick}
          className="hidden"
          aria-hidden="true"
        />

        {selectedFile ? (
          <div className="relative rounded-2xl overflow-hidden border border-white/[0.1] bg-canvas">
            {selectedKind === 'image' && localPreviewUrl ? (
              <img src={localPreviewUrl} alt={name} className="w-full h-44 object-cover" />
            ) : selectedKind === 'video' && localPreviewUrl ? (
              <video src={localPreviewUrl} controls muted className="w-full h-44 object-cover bg-black" />
            ) : (
              <div className="p-5 flex items-center gap-3">
                <span className="w-10 h-10 rounded-full bg-accent/14 text-accent inline-flex items-center justify-center shrink-0">
                  {selectedKind === 'video' ? (
                    <Film className="w-5 h-5" />
                  ) : (
                    <FileText className="w-5 h-5" />
                  )}
                </span>
                <div className="min-w-0 flex-1 pr-8">
                  <p className="text-[13.5px] font-medium text-ink-strong truncate">{selectedFile.name}</p>
                  <p className="text-[12px] text-ink-secondary">{formatFileSize(sizeBytes)}</p>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={clearSelectedFile}
              disabled={submitting}
              aria-label="Remover arquivo selecionado"
              className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-black/70 text-white inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="w-full py-7 px-4 rounded-2xl border border-dashed border-white/[0.14] hover:border-accent/55 bg-canvas/60 hover:bg-canvas transition-colors flex flex-col items-center gap-2 text-center cursor-pointer"
          >
            <span className="w-10 h-10 rounded-full bg-accent/14 text-accent inline-flex items-center justify-center">
              <UploadCloud className="w-5 h-5" />
            </span>
            <span className="text-[13.5px] font-medium text-ink-strong">
              Selecionar arquivo do computador
            </span>
            <span className="text-[12px] text-ink-secondary">
              {formatMediaLimitsHint()}
            </span>
          </button>
        )}

        {uploadProgress !== null && submitting && (
          <ProgressBar
            value={uploadProgress}
            label="Enviando arquivo..."
            showValue
          />
        )}

        <TextInput
          label="Nome do arquivo"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex.: Manual_de_Marca_2026.pdf"
          error={error}
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <Select
            label="Categoria"
            value={category}
            onChange={(e) => setCategory(e.target.value as AssetFile['category'])}
            options={[
              { value: 'Marca', label: 'Marca' },
              { value: 'Entregas finais', label: 'Entregas finais' },
              { value: 'Relatórios', label: 'Relatórios' },
              { value: 'Documentos', label: 'Documentos' },
              { value: 'Contratos', label: 'Contratos' },
            ]}
          />
          <Select
            label="Projeto"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            options={[
              { value: '', label: 'Acervo Geral' },
              ...projects.map((p) => ({ value: p.id, label: p.name })),
            ]}
          />
          <TextInput
            label="Versão"
            value={version}
            onChange={(e) => setVersion(e.target.value)}
            placeholder="v1"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" size="sm" onClick={handleCancelOrClose}>
            {submitting ? 'Cancelar envio' : 'Cancelar'}
          </Button>
          <Button type="submit" size="sm" loading={submitting}>
            Enviar e salvar
          </Button>
        </div>
      </form>
    </Modal>
  );
}
