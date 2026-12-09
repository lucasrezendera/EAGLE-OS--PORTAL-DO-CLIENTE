import React, { useEffect, useState } from 'react';
import { ArrowUp, MessageSquare, RotateCcw, Upload } from 'lucide-react';
import type { Deliverable } from '../../../shared/types/domain';
import { formatDurationSeconds } from '../../../shared/formatters';
import { buildScopedDraftKey, clearDraft, loadDraft, saveDraft } from '../../../shared/utils/drafts';
import { Button, RestrictedNotice } from '../../../shared/ui';

export interface FeedbackDockProps {
  deliverable: Deliverable;
  selectedVersion: number;
  userId: string;
  brandId: string;
  slideIndex: number;
  videoTime: number;
  canComment: boolean;
  canRequestAdjustment: boolean;
  onAddComment: (text: string) => Promise<{ ok: boolean }> | { ok: boolean };
  onRequestAdjustment: (text: string) => Promise<{ ok: boolean }> | { ok: boolean };
  onOpenNewVersion?: () => void;
}

export function FeedbackDock({
  deliverable,
  selectedVersion,
  userId,
  brandId,
  slideIndex,
  videoTime,
  canComment,
  canRequestAdjustment,
  onAddComment,
  onRequestAdjustment,
  onOpenNewVersion,
}: FeedbackDockProps) {
  const [mode, setMode] = useState<'comment' | 'adjustment'>('comment');
  const [submitting, setSubmitting] = useState(false);
  const draftKey = buildScopedDraftKey({
    userId,
    brandId,
    scope: 'approval_feedback',
    entityId: deliverable.id,
    version: selectedVersion,
  });

  const [text, setText] = useState(() => loadDraft(draftKey));

  useEffect(() => {
    setText(loadDraft(draftKey));
  }, [draftKey]);

  const handleChange = (val: string) => {
    setText(val);
    if (val.trim()) saveDraft(draftKey, val);
    else clearDraft(draftKey);
  };

  const isViewingLatest = selectedVersion === deliverable.currentVersion;
  const approvedCount = deliverable.approvers.filter((a) => a.status === 'approved').length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || submitting) return;

    setSubmitting(true);
    const outcome = await (mode === 'adjustment'
      ? onRequestAdjustment(text)
      : onAddComment(text));
    setSubmitting(false);

    if (outcome.ok) {
      clearDraft(draftKey);
      setText('');
    }
  };

  if (!canComment && !canRequestAdjustment) {
    return (
      <RestrictedNotice description="Seu perfil atual não possui permissão para registrar comentários ou solicitações de ajuste neste material." />
    );
  }

  const submitDisabled =
    submitting ||
    !text.trim() ||
    (mode === 'adjustment' && (!isViewingLatest || deliverable.status === 'published'));

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-[26px] bg-surface border border-white/[0.08] p-4 sm:p-5 space-y-4"
    >
      <div className="flex items-center gap-3">
        <input
          type="text"
          value={text}
          onChange={(e) => handleChange(e.target.value)}
          placeholder={
            mode === 'adjustment'
              ? 'Descreva o ajuste necessário para a equipe EAGLE...'
              : 'Escreva um comentário ou observação...'
          }
          aria-label={mode === 'adjustment' ? 'Descrever ajuste' : 'Adicionar comentário'}
          className="flex-1 bg-transparent text-[14.5px] text-ink-strong placeholder:text-ink-secondary/65 focus:outline-none"
        />

        <button
          type="submit"
          aria-label={mode === 'adjustment' ? 'Enviar ajuste' : 'Enviar comentário'}
          disabled={submitDisabled}
          className={`w-10 h-10 rounded-full inline-flex items-center justify-center shrink-0 transition-colors ${
            submitDisabled
              ? 'bg-elevated text-ink-secondary/50 cursor-not-allowed'
              : 'bg-contrast text-ink-on-accent hover:opacity-90 cursor-pointer'
          }`}
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      </div>

      {mode === 'adjustment' && !isViewingLatest && (
        <p className="text-[12px] text-status-warning">
          Você está visualizando a versão histórica v{selectedVersion}. Alterne para a v
          {deliverable.currentVersion} para enviar uma solicitação de ajuste.
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-full bg-canvas border border-white/[0.06]">
          {canComment && (
            <button
              type="button"
              onClick={() => setMode('comment')}
              className={`h-7 px-3.5 rounded-full text-[12px] inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'comment'
                  ? 'bg-elevated text-ink-strong font-medium'
                  : 'text-ink-secondary hover:text-ink-strong'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Comentário</span>
            </button>
          )}
          {canRequestAdjustment && (
            <button
              type="button"
              onClick={() => setMode('adjustment')}
              className={`h-7 px-3.5 rounded-full text-[12px] inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'adjustment'
                  ? 'bg-elevated text-ink-strong font-medium'
                  : 'text-ink-secondary hover:text-ink-strong'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Solicitar ajuste</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-3 text-[12px] text-ink-secondary">
          {deliverable.format === 'video' && (
            <span className="tabular-nums">{formatDurationSeconds(videoTime)}</span>
          )}
          {deliverable.format === 'carousel' && (
            <span className="tabular-nums">Lâmina {slideIndex + 1}</span>
          )}
          {onOpenNewVersion && deliverable.status !== 'published' && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenNewVersion}
              leftIcon={<Upload className="w-3.5 h-3.5 text-accent" />}
            >
              Enviar v{deliverable.currentVersion + 1}
            </Button>
          )}
          <span className="tabular-nums">
            {approvedCount}/{deliverable.approvers.length} aprovadores
          </span>
        </div>
      </div>
    </form>
  );
}
