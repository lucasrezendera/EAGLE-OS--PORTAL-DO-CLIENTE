import React, { useState } from 'react';
import type {
  CalendarPublication,
  Deliverable,
  DeliverableFormat,
} from '../../../shared/types/domain';
import { Button, Modal, Select, Textarea, TextInput } from '../../../shared/ui';
import {
  useApprovalsModule,
  useCalendarModule,
  useNavigation,
  usePortalServices,
  useProjectsModule,
} from '../../../app/providers';

export interface NewPublicationModalProps {
  open: boolean;
  onClose: () => void;
}

const CHANNEL_OPTIONS: Deliverable['channel'][] = [
  'Instagram',
  'LinkedIn',
  'YouTube',
  'Meta Ads',
  'Site / Landing',
  'E-mail',
];

const FORMAT_OPTIONS: { value: DeliverableFormat; label: string }[] = [
  { value: 'image', label: 'Imagem' },
  { value: 'carousel', label: 'Carrossel' },
  { value: 'video', label: 'Vídeo / Reels' },
  { value: 'copy', label: 'Copy / Editorial' },
  { value: 'document', label: 'Documento' },
];

export function NewPublicationModal({ open, onClose }: NewPublicationModalProps) {
  const { projects } = useProjectsModule();
  const { deliverables } = useApprovalsModule();
  const { createPublication } = useCalendarModule();
  const { clock } = usePortalServices();
  const { navigateTo } = useNavigation();

  const [projectId, setProjectId] = useState(projects[0]?.id ?? '');
  const [deliverableId, setDeliverableId] = useState('');
  const [title, setTitle] = useState('');
  const [campaign, setCampaign] = useState('');
  const [channel, setChannel] = useState<Deliverable['channel']>('Instagram');
  const [format, setFormat] = useState<DeliverableFormat>('image');
  const [date, setDate] = useState(clock.todayIso());
  const [time, setTime] = useState('10:00');
  const [status, setStatus] = useState<CalendarPublication['status']>('scheduled');
  const [caption, setCaption] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const effectiveProjectId = projectId || projects[0]?.id || '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveProjectId) {
      setError('Crie um projeto antes de agendar uma publicação.');
      return;
    }
    if (!title.trim()) {
      setError('Informe o título da publicação.');
      return;
    }
    const linkedDel = deliverables.find((d) => d.id === deliverableId);
    const previewImageUrl = linkedDel?.versions[linkedDel.versions.length - 1]?.slides[0]?.imageUrl;

    setSubmitting(true);
    setError(undefined);
    const res = await createPublication({
      projectId: effectiveProjectId,
      deliverableId: deliverableId || undefined,
      title: title.trim(),
      campaign: campaign.trim() || projects.find((p) => p.id === effectiveProjectId)?.name || '',
      channel,
      format,
      date,
      time,
      status,
      caption: caption.trim() || undefined,
      previewImageUrl,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setTitle('');
    setCampaign('');
    setCaption('');
    setDeliverableId('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nova publicação no calendário"
      subtitle="Agende um conteúdo vinculado ao projeto e, se desejar, à entrega de aprovação."
      size="md"
    >
      {projects.length === 0 ? (
        <div className="space-y-4 py-2">
          <p className="text-[13.5px] text-ink-secondary">
            Crie seu primeiro projeto para vincular as publicações do calendário editorial.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              Fechar
            </Button>
            <Button
              onClick={() => {
                onClose();
                navigateTo('projects');
              }}
            >
              Ir para Projetos
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Projeto"
              value={effectiveProjectId}
              onChange={(e) => setProjectId(e.target.value)}
              options={projects.map((p) => ({ value: p.id, label: p.name }))}
              required
            />

            <Select
              label="Entrega vinculada (opcional)"
              value={deliverableId}
              onChange={(e) => {
                const id = e.target.value;
                setDeliverableId(id);
                const found = deliverables.find((d) => d.id === id);
                if (found && !title) {
                  setTitle(found.title);
                  setChannel(found.channel);
                  setFormat(found.format);
                  setCampaign(found.campaign);
                }
              }}
              options={[
                { value: '', label: 'Sem vínculo direto' },
                ...deliverables.map((d) => ({
                  value: d.id,
                  label: `${d.title} (v${d.currentVersion})`,
                })),
              ]}
            />
          </div>

          <TextInput
            label="Título da publicação"
            placeholder="Ex.: Post de lançamento — Vídeo manifesto"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Canal"
              value={channel}
              onChange={(e) => setChannel(e.target.value as Deliverable['channel'])}
              options={CHANNEL_OPTIONS.map((ch) => ({ value: ch, label: ch }))}
            />

            <Select
              label="Formato"
              value={format}
              onChange={(e) => setFormat(e.target.value as DeliverableFormat)}
              options={FORMAT_OPTIONS}
            />

            <Select
              label="Status"
              value={status}
              onChange={(e) => setStatus(e.target.value as CalendarPublication['status'])}
              options={[
                { value: 'waiting_approval', label: 'Aguardando aprovação' },
                { value: 'scheduled', label: 'Agendada' },
                { value: 'published', label: 'Publicada' },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <TextInput
              label="Data"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
            <TextInput
              label="Horário"
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              required
            />
            <TextInput
              label="Campanha"
              placeholder="Ex.: Institucional"
              value={campaign}
              onChange={(e) => setCampaign(e.target.value)}
            />
          </div>

          <Textarea
            label="Legenda / observação (opcional)"
            rows={2}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
          />

          {error && <p className="text-[12.5px] text-status-danger">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Agendando...' : 'Agendar publicação'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
