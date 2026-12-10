import React, { useEffect, useState } from 'react';
import type { BrandResults, MonthlyReportRecord } from '../../../shared/types/domain';
import { Button, DateInput, Modal, TextInput, Textarea } from '../../../shared/ui';
import { generateMonthlyReportPdf } from '../services/reportPdfGenerator';

export interface NewReportModalProps {
  open: boolean;
  brandName: string;
  todayIso: string;
  results?: BrandResults | null;
  onClose: () => void;
  onSubmit: (
    report: Omit<MonthlyReportRecord, 'id' | 'brandId'>,
  ) => Promise<{ ok: boolean; error?: string }>;
}

export function NewReportModal({
  open,
  brandName,
  todayIso,
  results = null,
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
      const trimmedPeriod = periodLabel.trim();
      const trimmedSummary = summary.trim();
      const pdfBytes = generateMonthlyReportPdf({
        brandName,
        report: {
          periodLabel: trimmedPeriod,
          closedAt,
          summary: trimmedSummary,
          highlights,
        },
        results,
      });
      const res = await onSubmit({
        periodLabel: trimmedPeriod,
        closedAt,
        status: 'closed',
        summary: trimmedSummary,
        highlights,
        fileSizeBytes: pdfBytes.byteLength,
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
          placeholder="Redução de 18% no CPL&#10;Novo recorde de alcance"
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
