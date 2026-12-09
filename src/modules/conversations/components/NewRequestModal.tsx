import React, { useEffect, useMemo, useState } from 'react';
import { Check, Users } from 'lucide-react';
import type {
  ConversationLaunchDraft,
  ConversationParticipant,
  ConversationThread,
  Deliverable,
  Project,
} from '../../../shared/types/domain';
import { Avatar, Button, Modal, Select, TextInput, Textarea, ToggleSwitch } from '../../../shared/ui';

export interface NewRequestModalProps {
  open: boolean;
  brandName: string;
  defaultOwnerName: string;
  currentUserId: string;
  projects: Project[];
  deliverables: Deliverable[];
  availableParticipants: ConversationParticipant[];
  initialDraft?: ConversationLaunchDraft | null;
  onClose: () => void;
  onSubmit: (input: {
    title: string;
    category: ConversationThread['category'];
    ownerName: string;
    description: string;
    outOfScope: boolean;
    relatedProjectId?: string;
    relatedDeliverableId?: string;
    participantIds: string[];
  }) =>
    | Promise<{ ok: boolean; error?: string; threadId?: string }>
    | { ok: boolean; error?: string; threadId?: string };
}

export function NewRequestModal({
  open,
  brandName,
  defaultOwnerName,
  currentUserId,
  projects,
  deliverables,
  availableParticipants,
  initialDraft,
  onClose,
  onSubmit,
}: NewRequestModalProps) {
  const agencySpecialists = useMemo(() => {
    const agency = availableParticipants.filter((p) => p.organization === 'agency');
    return agency.length > 0 ? agency : availableParticipants;
  }, [availableParticipants]);

  const ownerOptions = useMemo(() => {
    const list = agencySpecialists.map((a) => ({
      value: a.name,
      label: `${a.name} (${a.roleLabel.replace(' · EAGLE', '')})`,
    }));
    if (defaultOwnerName && !list.some((o) => o.value === defaultOwnerName)) {
      list.unshift({ value: defaultOwnerName, label: defaultOwnerName });
    }
    return list;
  }, [agencySpecialists, defaultOwnerName]);

  const defaultOwnerId = useMemo(
    () =>
      agencySpecialists.find((a) => a.name === defaultOwnerName)?.id ??
      agencySpecialists[0]?.id ??
      '',
    [agencySpecialists, defaultOwnerName],
  );

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ConversationThread['category']>('general');
  const [ownerName, setOwnerName] = useState(defaultOwnerName);
  const [relatedProjectId, setRelatedProjectId] = useState('');
  const [relatedDeliverableId, setRelatedDeliverableId] = useState('');
  const [selectedParticipants, setSelectedParticipants] = useState<string[]>(() =>
    [defaultOwnerId, currentUserId].filter(Boolean),
  );
  const [description, setDescription] = useState('');
  const [outOfScope, setOutOfScope] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  // Hydrate when modal opens (including pre-filled context from Projects or Approvals)
  useEffect(() => {
    if (!open) return;
    setError(undefined);
    setOwnerName(defaultOwnerName);
    setSelectedParticipants(Array.from(new Set([defaultOwnerId, currentUserId].filter(Boolean))));
    if (initialDraft) {
      setCategory(initialDraft.category);
      setTitle(initialDraft.suggestedTitle ?? '');
      setRelatedProjectId(initialDraft.relatedProjectId ?? '');
      setRelatedDeliverableId(initialDraft.relatedDeliverableId ?? '');
    } else {
      setCategory('general');
      setTitle('');
      setRelatedProjectId('');
      setRelatedDeliverableId('');
    }
    setDescription('');
    setOutOfScope(false);
  }, [open, initialDraft, defaultOwnerName, defaultOwnerId, currentUserId]);

  const filteredDeliverables = useMemo(() => {
    if (!relatedProjectId) return deliverables;
    return deliverables.filter((d) => d.projectId === relatedProjectId);
  }, [deliverables, relatedProjectId]);

  const handleDeliverableChange = (delId: string) => {
    setRelatedDeliverableId(delId);
    if (delId) {
      const del = deliverables.find((d) => d.id === delId);
      if (del) {
        setRelatedProjectId(del.projectId);
        if (category === 'general') setCategory('deliverable');
      }
    }
  };

  const handleProjectChange = (projId: string) => {
    setRelatedProjectId(projId);
    if (relatedDeliverableId) {
      const currentDel = deliverables.find((d) => d.id === relatedDeliverableId);
      if (currentDel && projId && currentDel.projectId !== projId) {
        setRelatedDeliverableId('');
      }
    }
    if (projId && category === 'general') {
      setCategory('project');
    }
  };

  const handleOwnerChange = (nextOwner: string) => {
    setOwnerName(nextOwner);
    const specialist = agencySpecialists.find((a) => a.name === nextOwner);
    if (specialist && !selectedParticipants.includes(specialist.id)) {
      setSelectedParticipants((prev) => [...prev, specialist.id]);
    }
  };

  const toggleParticipant = (id: string) => {
    setSelectedParticipants((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((item) => item !== id)
          : prev
        : [...prev, id],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const outcome = await onSubmit({
        title,
        category,
        ownerName,
        description,
        outOfScope,
        relatedProjectId: relatedProjectId || undefined,
        relatedDeliverableId: relatedDeliverableId || undefined,
        participantIds: selectedParticipants,
      });
      if (!outcome.ok) {
        setError(outcome.error);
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
      title="Nova conversa ou demanda"
      subtitle={`Marca ativa: ${brandName}`}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <TextInput
          label="Assunto"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ex.: Desdobramento de criativos para evento presencial"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Select
            label="Categoria"
            value={category}
            onChange={(e) => setCategory(e.target.value as ConversationThread['category'])}
            options={[
              { value: 'general', label: 'Solicitação geral' },
              { value: 'project', label: 'Projeto em andamento' },
              { value: 'deliverable', label: 'Entrega específica' },
              { value: 'meeting', label: 'Alinhamento / Reunião' },
            ]}
          />

          <Select
            label="Responsável"
            value={ownerName}
            onChange={(e) => handleOwnerChange(e.target.value)}
            options={ownerOptions}
          />
        </div>

        {/* Linked Project & Deliverable */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Select
            label="Projeto vinculado (opcional)"
            value={relatedProjectId}
            onChange={(e) => handleProjectChange(e.target.value)}
            options={[
              { value: '', label: 'Nenhum projeto vinculado' },
              ...projects.map((p) => ({ value: p.id, label: p.name })),
            ]}
          />

          <Select
            label="Entrega vinculada (opcional)"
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

        {/* Real Participants Multi-Selector */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] font-medium text-ink-primary inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-accent" />
              <span>Participantes da conversa</span>
            </span>
            <span className="text-[11.5px] text-ink-secondary tabular-nums">
              {selectedParticipants.length} selecionado{selectedParticipants.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5 p-2.5 rounded-2xl bg-canvas border border-white/[0.08]">
            {availableParticipants.map((person) => {
              const selected = selectedParticipants.includes(person.id);
              return (
                <button
                  key={person.id}
                  type="button"
                  onClick={() => toggleParticipant(person.id)}
                  aria-pressed={selected}
                  className={`inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full text-[12px] border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-accent/15 border-accent/45 text-ink-strong font-medium'
                      : 'bg-surface border-white/[0.07] text-ink-secondary hover:text-ink-strong'
                  }`}
                >
                  <Avatar name={person.name} tone={person.organization} size="xs" />
                  <span>{person.name}</span>
                  {selected && <Check className="w-3 h-3 text-accent" />}
                </button>
              );
            })}
          </div>
        </div>

        <Textarea
          label="Mensagem inicial e contexto"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Detalhe objetivo, prazo desejado e referências..."
          error={error}
          rows={3}
          required
        />

        <ToggleSwitch
          checked={outOfScope}
          onChange={setOutOfScope}
          label="Marcar como demanda fora do escopo mensal"
          description="A agência retornará com estimativa de prazo e investimento adicional antes de iniciar."
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" size="sm" loading={submitting}>
            Criar conversa
          </Button>
        </div>
      </form>
    </Modal>
  );
}
