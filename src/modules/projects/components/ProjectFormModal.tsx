import React, { useEffect, useState } from 'react';
import type { Project, ProjectStatus } from '../../../shared/types/domain';
import { Button, Modal, Select, Textarea, TextInput } from '../../../shared/ui';
import { usePortalServices, useProjectsModule, useSession } from '../../../app/providers';

export interface ProjectFormModalProps {
  open: boolean;
  onClose: () => void;
  editingProject?: Project | null;
}

const STATUS_OPTIONS: { value: ProjectStatus; label: string }[] = [
  { value: 'in_production', label: 'Em produção' },
  { value: 'in_review', label: 'Em revisão' },
  { value: 'waiting_client', label: 'Aguardando cliente' },
  { value: 'completed', label: 'Concluído' },
  { value: 'paused', label: 'Pausado' },
];

export function ProjectFormModal({ open, onClose, editingProject }: ProjectFormModalProps) {
  const { activeBrand, currentUser } = useSession();
  const { clock } = usePortalServices();
  const { createProject, updateProject } = useProjectsModule();

  const today = clock.todayIso();
  const defaultDue = new Date(clock.now().getTime() + 30 * 86400000).toISOString().slice(0, 10);

  const [name, setName] = useState('');
  const [objective, setObjective] = useState('');
  const [scopeText, setScopeText] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [dueDate, setDueDate] = useState(defaultDue);
  const [status, setStatus] = useState<ProjectStatus>('in_production');
  const [agencyOwnerName, setAgencyOwnerName] = useState(activeBrand.accountLead.name || '');
  const [clientOwnerName, setClientOwnerName] = useState(currentUser.name || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    if (!open) return;
    if (editingProject) {
      setName(editingProject.name);
      setObjective(editingProject.objective);
      setScopeText(editingProject.scope.join(', '));
      setStartDate(editingProject.startDate);
      setDueDate(editingProject.dueDate);
      setStatus(editingProject.status);
      setAgencyOwnerName(editingProject.agencyOwner.name);
      setClientOwnerName(editingProject.clientOwner.name);
    } else {
      setName('');
      setObjective('');
      setScopeText('');
      setStartDate(today);
      setDueDate(defaultDue);
      setStatus('in_production');
      setAgencyOwnerName(activeBrand.accountLead.name || currentUser.name);
      setClientOwnerName(currentUser.name);
    }
    setError(undefined);
  }, [open, editingProject, today, defaultDue, activeBrand.accountLead.name, currentUser.name]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Informe o nome do projeto.');
      return;
    }
    setSubmitting(true);
    setError(undefined);
    const scope = scopeText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (editingProject) {
      const res = await updateProject(editingProject.id, {
        name: name.trim(),
        objective: objective.trim(),
        scope: scope.length > 0 ? scope : editingProject.scope,
        startDate,
        dueDate,
        status,
      });
      setSubmitting(false);
      if (res.ok) onClose();
    } else {
      const res = await createProject({
        name: name.trim(),
        objective: objective.trim(),
        scope,
        startDate,
        dueDate,
        agencyOwnerName,
        clientOwnerName,
      });
      setSubmitting(false);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onClose();
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingProject ? 'Editar projeto' : 'Novo projeto'}
      subtitle={
        editingProject
          ? 'Atualize escopo, datas e status do projeto.'
          : 'Cadastre um projeto real no workspace para vincular entregas, agenda, arquivos e conversas.'
      }
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <TextInput
          label="Nome do projeto"
          placeholder="Ex.: Lançamento Coleção Verão 2027"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />

        <Textarea
          label="Objetivo principal"
          placeholder="Descreva o foco estratégico, metas e entregáveis esperados..."
          rows={3}
          value={objective}
          onChange={(e) => setObjective(e.target.value)}
        />

        <TextInput
          label="Itens de escopo (separados por vírgula)"
          placeholder="Identidade visual, Campanha paga, 12 peças sociais"
          value={scopeText}
          onChange={(e) => setScopeText(e.target.value)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <TextInput
            label="Data de início"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            required
          />
          <TextInput
            label="Previsão de conclusão"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            required
          />
        </div>

        {editingProject ? (
          <Select
            label="Status do projeto"
            value={status}
            onChange={(e) => setStatus(e.target.value as ProjectStatus)}
            options={STATUS_OPTIONS}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <TextInput
              label="Responsável agência"
              value={agencyOwnerName}
              onChange={(e) => setAgencyOwnerName(e.target.value)}
            />
            <TextInput
              label="Responsável cliente"
              value={clientOwnerName}
              onChange={(e) => setClientOwnerName(e.target.value)}
            />
          </div>
        )}

        {error && <p className="text-[12.5px] text-status-danger">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting
              ? 'Salvando...'
              : editingProject
                ? 'Salvar alterações'
                : 'Criar projeto'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
