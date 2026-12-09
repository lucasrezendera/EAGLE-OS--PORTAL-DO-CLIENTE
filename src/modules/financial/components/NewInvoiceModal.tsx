import React, { useEffect, useState } from 'react';
import { Button, DateInput, Modal, Select, TextInput, Textarea } from '../../../shared/ui';
import type { Project } from '../../../shared/types/domain';

export interface NewInvoiceModalProps {
  open: boolean;
  brandName: string;
  projects: Project[];
  defaultPeriod: string;
  defaultDueDate: string;
  onClose: () => void;
  onSubmit: (input: {
    number: string;
    projectName: string;
    period: string;
    periodLabel: string;
    description: string;
    installmentLabel: string;
    amount: number;
    dueDate: string;
    pixCode?: string;
    boletoBarcode?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

const MONTH_LABELS = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

function formatPeriodLabel(yyyyMm: string): string {
  const [y, m] = yyyyMm.split('-');
  const idx = Number(m) - 1;
  if (!y || Number.isNaN(idx) || idx < 0 || idx > 11) return yyyyMm;
  return `${MONTH_LABELS[idx]} ${y}`;
}

export function NewInvoiceModal({
  open,
  brandName,
  projects,
  defaultPeriod,
  defaultDueDate,
  onClose,
  onSubmit,
}: NewInvoiceModalProps) {
  const [number, setNumber] = useState('');
  const [projectName, setProjectName] = useState(brandName);
  const [period, setPeriod] = useState(defaultPeriod);
  const [installmentLabel, setInstallmentLabel] = useState('Mensalidade');
  const [amountStr, setAmountStr] = useState('');
  const [dueDate, setDueDate] = useState(defaultDueDate);
  const [description, setDescription] = useState('');
  const [pixCode, setPixCode] = useState('');
  const [boletoBarcode, setBoletoBarcode] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const seq = String(Math.floor(100 + Math.random() * 899));
    setNumber(`FAT-${defaultPeriod.replace('-', '')}-${seq}`);
    setProjectName(projects[0]?.name ?? brandName);
    setPeriod(defaultPeriod);
    setInstallmentLabel('Mensalidade');
    setAmountStr('');
    setDueDate(defaultDueDate);
    setDescription('');
    setPixCode('');
    setBoletoBarcode('');
    setError(undefined);
  }, [open, brandName, projects, defaultPeriod, defaultDueDate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const normalized = Number(amountStr.replace(/\./g, '').replace(',', '.'));
    if (!Number.isFinite(normalized) || normalized <= 0) {
      setError('Informe um valor maior que zero.');
      return;
    }
    setError(undefined);
    setSubmitting(true);
    try {
      const res = await onSubmit({
        number,
        projectName,
        period,
        periodLabel: formatPeriodLabel(period),
        description,
        installmentLabel,
        amount: normalized,
        dueDate,
        pixCode: pixCode.trim() || undefined,
        boletoBarcode: boletoBarcode.trim() || undefined,
      });
      if (!res.ok) {
        setError(res.error ?? 'Não foi possível lançar a cobrança.');
        return;
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const projectOptions = [
    { value: brandName, label: `Fee mensal · ${brandName}` },
    ...projects.map((p) => ({ value: p.name, label: p.name })),
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nova cobrança"
      subtitle={`Lançamento financeiro para ${brandName}`}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <TextInput
            label="Número da fatura"
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            placeholder="Ex.: FAT-202612-001"
            required
          />
          <Select
            label="Projeto / Escopo"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            options={projectOptions}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <TextInput
            label="Valor (R$)"
            value={amountStr}
            onChange={(e) => setAmountStr(e.target.value)}
            placeholder="Ex.: 8500,00"
            error={error}
            required
          />
          <DateInput
            label="Vencimento"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            required
          />
          <TextInput
            label="Competência (AAAA-MM)"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            placeholder="2026-12"
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <TextInput
            label="Parcela / Referência"
            value={installmentLabel}
            onChange={(e) => setInstallmentLabel(e.target.value)}
            placeholder="Ex.: Parcela 1/3 ou Fee mensal"
          />
          <TextInput
            label="Pix Copia e Cola (opcional)"
            value={pixCode}
            onChange={(e) => setPixCode(e.target.value)}
            placeholder="Chave ou payload Pix"
          />
        </div>

        <TextInput
          label="Linha digitável do boleto (opcional)"
          value={boletoBarcode}
          onChange={(e) => setBoletoBarcode(e.target.value)}
          placeholder="Código de barras do boleto"
        />

        <Textarea
          label="Descrição dos serviços"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Detalhe o escopo faturado neste lançamento..."
          rows={2}
          required
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" size="sm" loading={submitting}>
            Lançar fatura
          </Button>
        </div>
      </form>
    </Modal>
  );
}
