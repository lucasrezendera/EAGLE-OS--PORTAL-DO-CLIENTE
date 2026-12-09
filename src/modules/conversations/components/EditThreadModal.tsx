import React, { useEffect, useMemo, useState } from 'react';
import { Archive, RotateCcw, Trash2 } from 'lucide-react';
import type {
  ConversationParticipant,
  ConversationThread,
  Deliverable,
  Project,
} from '../../../shared/types/domain';
import { Button, Modal, Select, TextInput, ToggleSwitch } from '../../../shared/ui';

export interface EditThreadModalProps {
  open: boolean;
  thread: ConversationThread;
  projects: Project[];
  deliverables: Deliverable[];
  availableParticipants: ConversationParticipant[];
  canDelete: boolean;
  onClose: () => void;
  onSave: (patch: {
    title: string;
    category: ConversationThread['category'];
    ownerName: string;
    status: ConversationThread['status'];
    outOfScope: boolean;
    relatedProjectId: string | null;
    relatedDeliverableId: string | null;
  }) => Promise<{ ok: boolean; error?: string }> | { ok: boolean; error?: string };
  onToggleArchive: () => Promise<void> | void;
  onDelete: () => Promise<void> | void;
}

export function EditThreadModal({
  open,
  thread,
  projects,
  deliverables,
  availableParticipants,
  canDelete,
  onClose,
  onSave,
  onToggleArchive,
  onDelete,
}: EditThreadModalProps) {
  const ownerOptions = useMemo(() => {
    const agency = availableParticipants.filter((p) => p.organization === 'agency');
    const source = agency.length > 0 ? agency : availableParticipants;
    const opts = source.map((a) => ({ value: a.name, label: a.name }));
    if (thread.ownerName && !opts.some((o) => o.value === thread.ownerName)) {
      opts.unshift({ value: thread.ownerName, label: thread.ownerName });
    }
    return opts;
  }, [availableParticipants, thread.ownerName]);

  const [title, setTitle] = useState(thread.title);
  const [category, setCategory] = useState<ConversationThread['category']>(thread.category);
  const [ownerName, setOwnerName] = useState(thread.ownerName);
  const [status, setStatus] = useState<ConversationThread['status']>(thread.status);
  const [relatedProjectId, setRelatedProjectId] = useState(thread.relatedProjectId ?? '');
  const [relatedDeliverableId, setRelatedDeliverableId] = useState(
    thread.relatedDeliverableId ?? '',
  );
  const [outOfScope, setOutOfScope] = useState(Boolean(thread.outOfScope));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(thread.title);
    setCategory(thread.category);
    setOwnerName(thread.ownerName);
    setStatus(thread.status);
    setRelatedProjectId(thread.relatedProjectId ?? '');
    setRelatedDeliverableId(thread.relatedDeliverableId ?? '');
    setOutOfScope(Boolean(thread.outOfScope));
    setConfirmDelete(false);
    setError(undefined);
  }, [open, thread]);

  const filteredDeliverables = useMemo(() => {
    if (!relatedProjectId) return deliverables;
    return deliverables.filter((d) => d.projectId === relatedProjectId);
  }, [deliverables, relatedProjectId]);

  const handleDeliverableChange = (delId: string) => {
    setRelatedDeliverableId(delId);
    if (delId) {
      const del = deliverables.find((d) => d.id === delId);
      if (del) setRelatedProjectId(del.projectId);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const res = await onSave({
        title,
        category,
        ownerName,
        status,
        outOfScope,
        relatedProjectId: relatedProjectId || null,
        relatedDeliverableId: relatedDeliverableId || null,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Editar conversa"
      subtitle="Atualize assunto, vínculos operacionais, responsável e ciclo de vida."
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <TextInput
          label="Assunto da conversa"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          error={error}
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <Select
            label="Categoria"
            value={category}
            onChange={(e) => setCategory(e.target.value as ConversationThread['category'])}
            options={[
              { value: 'deliverable', label: 'Entrega específica' },
              { value: 'project', label: 'Projeto em andamento' },
              { value: 'meeting', label: 'Alinhamento / Reunião' },
              { value: 'general', label: 'Solicitação geral' },
            ]}
          />

          <Select
            label="Situação"
            value={status}
            onChange={(e) => setStatus(e.target.value as ConversationThread['status'])}
            options={[
              { value: 'in_progress', label: 'Em andamento' },
              { value: 'waiting_alignment', label: 'Em alinhamento' },
              { value: 'received', label: 'Recebida' },
              { value: 'resolved', label: 'Resolvida' },
            ]}
          />

          <Select
            label="Responsável"
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            options={ownerOptions}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Select
            label="Projeto vinculado"
            value={relatedProjectId}
            onChange={(e) => {
              const nextProj = e.target.value;
              setRelatedProjectId(nextProj);
              if (relatedDeliverableId) {
                const del = deliverables.find((d) => d.id === relatedDeliverableId);
                if (del && nextProj && del.projectId !== nextProj) {
                  setRelatedDeliverableId('');
                }
              }
            }}
            options={[
              { value: '', label: 'Nenhum projeto vinculado' },
              ...projects.map((p) => ({ value: p.id, label: p.name })),
            ]}
          />

          <Select
            label="Entrega vinculada"
            value={relatedDeliverableId}
            onChange={(e) => handleDeliverableChange(e.target.value)}
            options={[
              { value: '', label: 'Nenhuma entrega vinculada' },
              ...filteredDeliverables.map((d) => ({
                value: d.id,
                label: `${d.title} (v${d.currentVersion})`,
              })),
            ]}
          />
        </div>

        <ToggleSwitch
          checked={outOfScope}
          onChange={setOutOfScope}
          label="Demanda fora do escopo mensal"
          description="Sinaliza necessidade de orçamento ou prazo adicional antes da execução."
        />

        {/* Lifecycle Footer: Archive & Delete + Save */}
        <div className="pt-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              leftIcon={
                thread.archived ? (
                  <RotateCcw className="w-3.5 h-3.5" />
                ) : (
                  <Archive className="w-3.5 h-3.5" />
                )
              }
              onClick={() => {
                onToggleArchive();
                onClose();
              }}
            >
              {thread.archived ? 'Restaurar' : 'Arquivar'}
            </Button>

            {canDelete &&
              (!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="h-9 px-3 rounded-full text-[12.5px] font-medium text-status-danger hover:bg-status-danger/10 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Excluir</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onDelete();
                    onClose();
                  }}
                  className="h-9 px-3.5 rounded-full text-[12.5px] font-semibold bg-status-danger text-white hover:opacity-90 inline-flex items-center gap-1.5 transition-opacity cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Confirmar exclusão</span>
                </button>
              ))}
          </div>

          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              Salvar alterações
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
