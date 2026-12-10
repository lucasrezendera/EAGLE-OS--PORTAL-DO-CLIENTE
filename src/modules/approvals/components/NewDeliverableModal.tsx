import React, { useEffect, useRef, useState } from 'react';
import { FileText, ImagePlus } from 'lucide-react';
import type { Deliverable, DeliverableFormat } from '../../../shared/types/domain';
import { Button, Modal, ProgressBar, Select, Textarea, TextInput } from '../../../shared/ui';
import {
  useApprovalsModule,
  useNavigation,
  usePortalServices,
  useProjectsModule,
  useSession,
} from '../../../app/providers';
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

export interface NewDeliverableModalProps {
  open: boolean;
  onClose: () => void;
}

const FORMAT_OPTIONS: { value: DeliverableFormat; label: string }[] = [
  { value: 'image', label: 'Imagem / Criativo estático' },
  { value: 'carousel', label: 'Carrossel' },
  { value: 'video', label: 'Vídeo / Reels' },
  { value: 'copy', label: 'Copy / Texto editorial' },
  { value: 'document', label: 'Documento / Apresentação' },
];

const CHANNEL_OPTIONS: Deliverable['channel'][] = [
  'Instagram',
  'LinkedIn',
  'YouTube',
  'Meta Ads',
  'Site / Landing',
  'E-mail',
];

export function NewDeliverableModal({ open, onClose }: NewDeliverableModalProps) {
  const { projects } = useProjectsModule();
  const { createDeliverable } = useApprovalsModule();
  const { clock } = usePortalServices();
  const { navigateTo } = useNavigation();
  const { activeBrand, currentUser } = useSession();
  const abortControllerRef = useRef<AbortController | null>(null);

  const defaultDeadline = new Date(clock.now().getTime() + 5 * 86400000).toISOString().slice(0, 10);

  const [projectId, setProjectId] = useState(projects[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [objective, setObjective] = useState('');
  const [format, setFormat] = useState<DeliverableFormat>('image');
  const [channel, setChannel] = useState<Deliverable['channel']>('Instagram');
  const [campaign, setCampaign] = useState('');
  const [reviewDeadline, setReviewDeadline] = useState(defaultDeadline);
  const [caption, setCaption] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedKind, setSelectedKind] = useState<MediaKind | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | undefined>();
  const [previewFileName, setPreviewFileName] = useState('');
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const effectiveProjectId = projectId || projects[0]?.id || '';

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
    setPreviewFileName(file.name);
    if (validation.kind === 'image' || validation.kind === 'video') {
      setPreviewImageUrl(URL.createObjectURL(file));
    } else {
      setPreviewImageUrl(undefined);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveProjectId) {
      setError('Crie um projeto antes de enviar entregas.');
      return;
    }
    if (!title.trim()) {
      setError('Informe o título da entrega.');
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

      const res = await createDeliverable({
        projectId: effectiveProjectId,
        title,
        objective,
        format,
        channel,
        campaign,
        reviewDeadline,
        caption,
        previewImageUrl: uploadedUrl,
        mimeType: uploadedMimeType,
        storagePath: uploadedStoragePath,
        thumbnailStoragePath: uploadedThumbStoragePath,
        videoDurationSec: uploadedDurationSec,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setTitle('');
      setObjective('');
      setCampaign('');
      setCaption('');
      setSelectedFile(null);
      setSelectedKind(null);
      setPreviewImageUrl(undefined);
      setPreviewFileName('');
      setUploadProgress(null);
      onClose();
    } catch (err) {
      if (isUploadCancelledError(err)) {
        setError('Envio cancelado.');
      } else {
        setError(err instanceof Error ? err.message : 'Erro ao enviar arquivo da entrega.');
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
      title="Nova entrega para aprovação"
      subtitle="Envie uma peça real vinculada a um projeto para revisão, marcação visual e histórico de versões."
      size="md"
    >
      {projects.length === 0 ? (
        <div className="space-y-4 py-2">
          <p className="text-[13.5px] text-ink-secondary leading-relaxed">
            Para manter tudo organizado, toda entrega precisa estar vinculada a um projeto ativo. Crie seu primeiro projeto agora.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              Fechar
            </Button>
            <Button
              onClick={() => {
                onClose();
                navigateTo('projects');
              }}
            >
              Ir para Projetos
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <Select
            label="Projeto vinculado"
            value={effectiveProjectId}
            onChange={(e) => setProjectId(e.target.value)}
            options={projects.map((p) => ({ value: p.id, label: p.name }))}
            required
          />

          <TextInput
            label="Título da peça"
            placeholder="Ex.: Carrossel — Manifesto da Coleção"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Formato"
              value={format}
              onChange={(e) => setFormat(e.target.value as DeliverableFormat)}
              options={FORMAT_OPTIONS}
            />

            <Select
              label="Canal"
              value={channel}
              onChange={(e) => setChannel(e.target.value as Deliverable['channel'])}
              options={CHANNEL_OPTIONS.map((ch) => ({ value: ch, label: ch }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <TextInput
              label="Campanha"
              placeholder="Ex.: Lançamento Q1"
              value={campaign}
              onChange={(e) => setCampaign(e.target.value)}
            />
            <TextInput
              label="Prazo de aprovação"
              type="date"
              value={reviewDeadline}
              onChange={(e) => setReviewDeadline(e.target.value)}
              required
            />
          </div>

          <label className="block space-y-1.5">
            <span className="text-[12.5px] font-medium text-ink-secondary">
              Mídia ou documento da peça
            </span>
            <p className="text-[11.5px] text-ink-secondary/80">{formatMediaLimitsHint()}</p>
            <div className="flex items-center gap-3 p-3 rounded-2xl bg-canvas border border-dashed border-white/[0.12]">
              <ImagePlus className="w-5 h-5 text-accent shrink-0" />
              <div className="min-w-0 flex-1">
                <input
                  type="file"
                  accept={ALL_ALLOWED_MEDIA_ACCEPT}
                  onChange={handleFileSelect}
                  className="text-[12.5px] text-ink-primary file:mr-3 file:py-1 file:px-3 file:rounded-full file:border-0 file:text-[12px] file:bg-elevated file:text-ink-strong cursor-pointer w-full"
                />
                {previewFileName && (
                  <p className="text-[11.5px] text-accent mt-1 truncate">{previewFileName}</p>
                )}
              </div>
              {previewImageUrl && selectedKind === 'image' ? (
                <img
                  src={previewImageUrl}
                  alt="Prévia"
                  className="w-12 h-12 rounded-xl object-cover shrink-0 border border-white/[0.1]"
                />
              ) : selectedFile && selectedKind !== 'image' ? (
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
            label="Legenda / copy (opcional)"
            placeholder="Texto que acompanha a publicação ou diretrizes da entrega..."
            rows={3}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
          />

          <TextInput
            label="Objetivo da entrega (opcional)"
            placeholder="Ex.: Aumentar retenção e cliques qualificados"
            value={objective}
            onChange={(e) => setObjective(e.target.value)}
          />

          {error && <p className="text-[12.5px] text-status-danger">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={handleCancelOrClose}>
              {submitting ? 'Cancelar envio' : 'Cancelar'}
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Enviando...' : 'Publicar v1 para aprovação'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
