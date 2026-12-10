import React, { useEffect, useRef, useState } from 'react';
import { FileText, ImagePlus } from 'lucide-react';
import type { Deliverable } from '../../../shared/types/domain';
import { Button, Modal, ProgressBar, Textarea } from '../../../shared/ui';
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

export interface NewVersionModalProps {
  open: boolean;
  onClose: () => void;
  deliverable: Deliverable;
  onPublish: (input: {
    summary: string;
    previewImageUrl?: string;
    mimeType?: string;
    storagePath?: string;
    thumbnailStoragePath?: string;
    videoDurationSec?: number;
    caption?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

export function NewVersionModal({ open, onClose, deliverable, onPublish }: NewVersionModalProps) {
  const { activeBrand, currentUser } = useSession();
  const abortControllerRef = useRef<AbortController | null>(null);
  const latest = deliverable.versions[deliverable.versions.length - 1];
  const [summary, setSummary] = useState('');
  const [caption, setCaption] = useState(latest?.copyText ?? '');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedKind, setSelectedKind] = useState<MediaKind | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | undefined>();
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      if (previewImageUrl && previewImageUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewImageUrl);
      }
    };
  }, [previewImageUrl]);

  const handleCancelOrClose = () => {
    if (submitting) {
      abortControllerRef.current?.abort();
      return;
    }
    onClose();
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const validation = validateStorageFile(file);
    if (!validation.valid) {
      setError(validation.message);
      return;
    }
    if (previewImageUrl && previewImageUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewImageUrl);
    }
    setError(undefined);
    setSelectedFile(file);
    setSelectedKind(validation.kind);
    if (validation.kind === 'image' || validation.kind === 'video') {
      setPreviewImageUrl(URL.createObjectURL(file));
    } else {
      setPreviewImageUrl(undefined);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary.trim()) {
      setError('Descreva o que foi ajustado nesta nova versão.');
      return;
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setSubmitting(true);
    setError(undefined);

    let uploadedUrl: string | undefined;
    let uploadedMimeType: string | undefined;
    let uploadedStoragePath: string | undefined;
    let uploadedThumbStoragePath: string | undefined;
    let uploadedDurationSec: number | undefined;

    try {
      if (selectedFile) {
        setUploadProgress(0);
        const uploaded = await uploadBrandFile({
          brandId: activeBrand.id,
          file: selectedFile,
          scope: 'deliverables',
          uploadedBy: currentUser.id,
          signal: controller.signal,
          onProgress: setUploadProgress,
        });
        uploadedUrl = uploaded.downloadUrl;
        uploadedMimeType = uploaded.contentType;
        uploadedStoragePath = uploaded.storagePath;
        uploadedThumbStoragePath = uploaded.thumbnailStoragePath;
        uploadedDurationSec = uploaded.durationSec;
      }

      const res = await onPublish({
        summary,
        previewImageUrl: uploadedUrl,
        mimeType: uploadedMimeType,
        storagePath: uploadedStoragePath,
        thumbnailStoragePath: uploadedThumbStoragePath,
        videoDurationSec: uploadedDurationSec,
        caption,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSummary('');
      setSelectedFile(null);
      setSelectedKind(null);
      setPreviewImageUrl(undefined);
      setUploadProgress(null);
      onClose();
    } catch (err) {
      if (isUploadCancelledError(err)) {
        setError('Envio cancelado.');
      } else {
        setError(err instanceof Error ? err.message : 'Erro ao enviar arquivo da nova versão.');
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
      title={`Enviar nova versão (v${deliverable.currentVersion + 1})`}
      subtitle={`Publique a revisão de "${deliverable.title}" preservando o histórico completo das versões anteriores.`}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Textarea
          label="Resumo das alterações"
          placeholder="Ex.: Ajustada tipografia do título e contraste do CTA conforme solicitado na v1."
          rows={3}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          required
        />

        <label className="block space-y-1.5">
          <span className="text-[12.5px] font-medium text-ink-secondary">
            Nova mídia ou documento (opcional — se vazio, mantém a peça atual)
          </span>
          <p className="text-[11.5px] text-ink-secondary/80">{formatMediaLimitsHint()}</p>
          <div className="flex items-center gap-3 p-3 rounded-2xl bg-canvas border border-dashed border-white/[0.12]">
            <ImagePlus className="w-5 h-5 text-accent shrink-0" />
            <input
              type="file"
              accept={ALL_ALLOWED_MEDIA_ACCEPT}
              onChange={handleFileSelect}
              className="text-[12.5px] text-ink-primary file:mr-3 file:py-1 file:px-3 file:rounded-full file:border-0 file:text-[12px] file:bg-elevated file:text-ink-strong cursor-pointer flex-1"
            />
            {previewImageUrl && selectedKind === 'image' ? (
              <img
                src={previewImageUrl}
                alt="Nova versão"
                className="w-12 h-12 rounded-xl object-cover shrink-0 border border-white/[0.1]"
              />
            ) : selectedFile ? (
              <span className="w-12 h-12 rounded-xl bg-elevated text-accent inline-flex items-center justify-center shrink-0 border border-white/[0.1]">
                <FileText className="w-5 h-5" />
              </span>
            ) : null}
          </div>
        </label>

        {uploadProgress !== null && submitting && (
          <ProgressBar value={uploadProgress} label="Enviando mídia..." showValue />
        )}

        <Textarea
          label="Legenda / copy atualizada (opcional)"
          rows={3}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
        />

        {error && <p className="text-[12.5px] text-status-danger">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={handleCancelOrClose}>
            {submitting ? 'Cancelar envio' : 'Cancelar'}
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Publicando...' : `Publicar v${deliverable.currentVersion + 1}`}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
