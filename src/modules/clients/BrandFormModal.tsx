import React, { useState } from 'react';
import { Building2 } from 'lucide-react';
import { Button, Modal, TextInput } from '../../shared/ui';
import { useSession } from '../../app/providers';

export interface BrandFormModalProps {
  open: boolean;
  onClose: () => void;
}

export function BrandFormModal({ open, onClose }: BrandFormModalProps) {
  const { createBrand, currentUser } = useSession();
  const [name, setName] = useState('');
  const [segment, setSegment] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [planName, setPlanName] = useState('EAGLE OS Full Operation');
  const [accountLeadName, setAccountLeadName] = useState(currentUser.name || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Informe o nome da marca ou empresa.');
      return;
    }
    setSubmitting(true);
    setError(undefined);
    const res = await createBrand({
      name,
      segment: segment || 'Marca & Performance',
      cnpj,
      planName,
      accountLeadName: accountLeadName || currentUser.name,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setName('');
    setSegment('');
    setCnpj('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nova marca / workspace"
      subtitle="Crie uma operação dedicada com projetos, aprovações, calendário, conversas e financeiro isolados."
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <TextInput
          label="Nome da marca ou empresa"
          placeholder="Ex.: Vértice Arquitetura"
          value={name}
          onChange={(e) => setName(e.target.value)}
          leftSlot={<Building2 className="w-4 h-4" />}
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <TextInput
            label="Segmento"
            placeholder="Ex.: Arquitetura & Incorporação"
            value={segment}
            onChange={(e) => setSegment(e.target.value)}
          />
          <TextInput
            label="CNPJ (opcional)"
            placeholder="00.000.000/0001-00"
            value={cnpj}
            onChange={(e) => setCnpj(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <TextInput
            label="Plano / escopo"
            placeholder="EAGLE OS Full Operation"
            value={planName}
            onChange={(e) => setPlanName(e.target.value)}
          />
          <TextInput
            label="Líder de conta"
            placeholder="Nome do responsável"
            value={accountLeadName}
            onChange={(e) => setAccountLeadName(e.target.value)}
          />
        </div>

        {error && <p className="text-[12.5px] text-status-danger">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Criando workspace...' : 'Criar workspace'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
