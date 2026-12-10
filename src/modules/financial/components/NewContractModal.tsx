import React, { useEffect, useState } from 'react';
import type { ContractDocument } from '../../../shared/types/domain';
import { Button, DateInput, Modal, Select, TextInput } from '../../../shared/ui';
import { FinancialFilePicker } from './FinancialFilePicker';

export interface NewContractModalProps {
  open: boolean;
  brandName: string;
  todayIso: string;
  onClose: () => void;
  onSubmit: (
    input: Omit<ContractDocument, 'id' | 'brandId'> & { file?: File },
  ) => Promise<{ ok: boolean; error?: string }>;
}

export function NewContractModal({
  open,
  brandName,
  todayIso,
  onClose,
  onSubmit,
}: NewContractModalProps) {
  const [title, setTitle] = useState('');
  const [type, setType] = useState<ContractDocument['type']>('Contrato');
  const [signedAt, setSignedAt] = useState(todayIso);
  const [validUntil, setValidUntil] = useState('');
  const [monthlyValueStr, setMonthlyValueStr] = useState('');
  const [contractFile, setContractFile] = useState<File | null>(null);
  const [error, setError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const oneYear = new Date(`${todayIso}T12:00:00`);
    oneYear.setFullYear(oneYear.getFullYear() + 1);
    setTitle('');
    setType('Contrato');
    setSignedAt(todayIso);
    setValidUntil(oneYear.toISOString().slice(0, 10));
    setMonthlyValueStr('');
    setContractFile(null);
    setError(undefined);
  }, [open, todayIso]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const normalized = Number(monthlyValueStr.replace(/\./g, '').replace(',', '.'));
    if (!Number.isFinite(normalized) || normalized <= 0) {
      setError('Informe um valor mensal válido.');
      return;
    }
    setError(undefined);
    setSubmitting(true);
    try {
      const res = await onSubmit({
        title: title.trim(),
        type,
        signedAt,
        validUntil,
        monthlyValue: normalized,
        fileSizeBytes: contractFile?.size ?? 0,
        ...(contractFile ? { file: contractFile } : {}),
      });
      if (!res.ok) {
        setError(res.error ?? 'Não foi possível salvar o contrato.');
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
      title="Registrar contrato"
      subtitle={`Documento comercial de ${brandName}`}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <TextInput
          label="Título do contrato"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ex.: Contrato de Gestão Criativa & Mídia 2026"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Select
            label="Tipo"
            value={type}
            onChange={(e) => setType(e.target.value as ContractDocument['type'])}
            options={[
              { value: 'Contrato', label: 'Contrato principal' },
              { value: 'Aditivo de escopo', label: 'Aditivo de escopo' },
              { value: 'Proposta aprovada', label: 'Proposta aprovada' },
            ]}
          />
          <TextInput
            label="Valor mensal (R$)"
            value={monthlyValueStr}
            onChange={(e) => setMonthlyValueStr(e.target.value)}
            placeholder="Ex.: 9500,00"
            error={error}
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <DateInput
            label="Assinado em"
            value={signedAt}
            onChange={(e) => setSignedAt(e.target.value)}
            required
          />
          <DateInput
            label="Vigência até"
            value={validUntil}
            onChange={(e) => setValidUntil(e.target.value)}
            required
          />
        </div>

        <div className="space-y-2">
          <FinancialFilePicker
            label="Arquivo do contrato (PDF, opcional)"
            allowedExtensions={['pdf']}
            maxSizeMb={25}
            onFileSelected={(file) => setContractFile(file)}
          />
          {contractFile && (
            <p className="text-[12px] text-ink-secondary">
              Selecionado: <span className="text-ink-strong font-medium">{contractFile.name}</span>
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" size="sm" loading={submitting}>
            Registrar contrato
          </Button>
        </div>
      </form>
    </Modal>
  );
}
