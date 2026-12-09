import React, { useState } from 'react';
import { ImagePlus } from 'lucide-react';
import type { Deliverable } from '../../../shared/types/domain';
import { Button, Modal, Textarea } from '../../../shared/ui';
import { compressImageToDataUrl } from '../../../app/firebase/mediaUtils';

export interface NewVersionModalProps {
  open: boolean;
  onClose: () => void;
  deliverable: Deliverable;
  onPublish: (input: {
    summary: string;
    previewImageUrl?: string;
    caption?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

export function NewVersionModal({ open, onClose, deliverable, onPublish }: NewVersionModalProps) {
  const latest = deliverable.versions[deliverable.versions.length - 1];
  const [summary, setSummary] = useState('');
  const [caption, setCaption] = useState(latest?.copyText ?? '');
  const [previewImageUrl, setPreviewImageUrl] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await compressImageToDataUrl(file);
    setPreviewImageUrl(dataUrl);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary.trim()) {
      setError('Descreva o que foi ajustado nesta nova versão.');
      return;
    }
    setSubmitting(true);
    setError(undefined);
    const res = await onPublish({ summary, previewImageUrl, caption });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setSummary('');
    setPreviewImageUrl(undefined);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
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
            Nova arte / imagem (opcional — se vazio, mantém a arte atual)
          </span>
          <div className="flex items-center gap-3 p-3 rounded-2xl bg-canvas border border-dashed border-white/[0.12]">
            <ImagePlus className="w-5 h-5 text-accent shrink-0" />
            <input
              type="file"
              accept="image/*"
              onChange={(e) => void handleImageSelect(e)}
              className="text-[12.5px] text-ink-primary file:mr-3 file:py-1 file:px-3 file:rounded-full file:border-0 file:text-[12px] file:bg-elevated file:text-ink-strong cursor-pointer flex-1"
            />
            {previewImageUrl && (
              <img
                src={previewImageUrl}
                alt="Nova versão"
                className="w-12 h-12 rounded-xl object-cover shrink-0 border border-white/[0.1]"
              />
            )}
          </div>
        </label>

        <Textarea
          label="Legenda / copy atualizada (opcional)"
          rows={3}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
        />

        {error && <p className="text-[12.5px] text-status-danger">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Publicando...' : `Publicar v${deliverable.currentVersion + 1}`}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
