import React, { useEffect, useState } from 'react';
import type { MonthlyReportRecord } from '../../../shared/types/domain';
import { Button, DateInput, Modal, TextInput, Textarea } from '../../../shared/ui';

export interface NewReportModalProps {
  open: boolean;
  brandName: string;
  todayIso: string;
  onClose: () => void;
  onSubmit: (
    report: Omit<MonthlyReportRecord, 'id' | 'brandId'>,
  ) => Promise<{ ok: boolean; error?: string }>;
}

export function NewReportModal({
  open,
  brandName,
  todayIso,
  onClose,
  onSubmit,
}: NewReportModalProps) {
  const [periodLabel, setPeriodLabel] = useState('');
  const [closedAt, setClosedAt] = useState(todayIso);
  const [summary, setSummary] = useState('');
  const [highlightsText, setHighlightsText] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPeriodLabel('');
    setClosedAt(todayIso);
    setSummary('');
    setHighlightsText('');
    setError(undefined);
  }, [open, todayIso]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!periodLabel.trim() || !summary.trim()) {
      setError('Preencha o período e o resumo executivo.');
      return;
    }
    setSubmitting(true);
    try {
      const highlights = highlightsText
        .split('\n')
        .map((h) => h.trim())
        .filter(Boolean);
      const res = await onSubmit({
        periodLabel: periodLabel.trim(),
        closedAt,
        status: 'closed',
        summary: summary.trim(),
        highlights,
        fileSizeBytes: 185_000,
      });
      if (!res.ok) {
        setError(res.error ?? 'Erro ao publicar relatório.');
        return;
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Publicar relatório mensal"
      subtitle={`Fechamento de ciclo · ${brandName}`}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <TextInput
            label="Período"
            value={periodLabel}
            onChange={(e) => setPeriodLabel(e.target.value)}
            placeholder="Ex.: Novembro 2026"
            required
          />
          <DateInput
            label="Data de fechamento"
            value={closedAt}
            onChange={(e) => setClosedAt(e.target.value)}
            required
          />
        </div>

        <Textarea
          label="Resumo executivo"
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="Principais entregas, resultados de mídia e conclusões do período..."
          error={error}
          rows={3}
          required
        />

        <Textarea
          label="Destaques (um por linha)"
          value={highlightsText}
          onChange={(e) => setHighlightsText(e.target.value)}
          placeholder="Redução de 18% no CPL&#10;Novo recorde de alcance orgânico"
          rows={3}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" size="sm" loading={submitting}>
            Publicar relatório
          </Button>
        </div>
      </form>
    </Modal>
  );
}
