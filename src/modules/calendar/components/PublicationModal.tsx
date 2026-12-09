import React, { useEffect, useState } from 'react';
import { ArrowUpRight, CalendarClock, CheckCircle2, Trash2 } from 'lucide-react';
import type { CalendarPublication } from '../../../shared/types/domain';
import { formatDateFull } from '../../../shared/formatters';
import {
  Button,
  DateInput,
  MediaFrame,
  Modal,
  RestrictedNotice,
  StatusIndicator,
  Textarea,
} from '../../../shared/ui';
import { getDeliverableStatusDescriptor } from '../../approvals/status';

export interface PublicationModalProps {
  publication: CalendarPublication | null;
  onClose: () => void;
  canReschedule: boolean;
  onOpenDeliverable: (deliverableId: string) => void;
  onRequestReschedule: (
    publicationId: string,
    date: string,
    time: string,
    reason: string,
  ) => Promise<{ ok: boolean; error?: string }> | { ok: boolean; error?: string };
  onMarkPublished?: (publicationId: string) => Promise<void>;
  onDelete?: (publicationId: string) => Promise<void>;
}

export function PublicationModal({
  publication,
  onClose,
  canReschedule,
  onOpenDeliverable,
  onRequestReschedule,
  onMarkPublished,
  onDelete,
}: PublicationModalProps) {
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [newDate, setNewDate] = useState('');
  const [newTime, setNewTime] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | undefined>();

  useEffect(() => {
    if (publication) {
      setNewDate(publication.date);
      setNewTime(publication.time);
      setReason('');
      setFormError(undefined);
      setRescheduleOpen(false);
    }
  }, [publication]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!publication) return;
    setSubmitting(true);
    const outcome = await onRequestReschedule(publication.id, newDate, newTime, reason);
    setSubmitting(false);
    if (!outcome.ok) {
      setFormError(outcome.error);
      return;
    }
    setRescheduleOpen(false);
    onClose();
  };

  return (
    <Modal
      open={Boolean(publication)}
      onClose={onClose}
      title={publication?.title ?? 'Publicação'}
      subtitle={
        publication
          ? `${publication.channel} · ${formatDateFull(publication.date)} às ${publication.time}`
          : undefined
      }
      size="md"
    >
      {publication && (
        <div className="space-y-5">
          {publication.previewImageUrl && (
            <MediaFrame src={publication.previewImageUrl} alt={publication.title} aspect="16:9" />
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <StatusIndicator descriptor={getDeliverableStatusDescriptor(publication.status)} size="md" />
            <span className="text-[12px] text-ink-secondary">{publication.campaign}</span>
          </div>

          {publication.caption && (
            <div className="p-4 rounded-2xl bg-elevated/70">
              <p className="text-[12px] text-ink-secondary mb-1">Resumo da legenda</p>
              <p className="text-[14px] text-ink-primary leading-relaxed">{publication.caption}</p>
            </div>
          )}

          {publication.rescheduleRequest && (
            <div className="p-4 rounded-2xl bg-status-warning/10 border border-status-warning/30 text-[13px]">
              <p className="font-semibold text-status-warning">
                Reagendada para {formatDateFull(publication.rescheduleRequest.requestedDate)} às{' '}
                {publication.rescheduleRequest.requestedTime}
              </p>
              <p className="text-ink-primary mt-1">{publication.rescheduleRequest.reason}</p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            {publication.deliverableId && (
              <Button
                size="sm"
                onClick={() => {
                  onClose();
                  onOpenDeliverable(publication.deliverableId!);
                }}
                rightIcon={<ArrowUpRight className="w-4 h-4" />}
              >
                Abrir no Estúdio
              </Button>
            )}

            {publication.status !== 'published' && canReschedule && !rescheduleOpen && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setRescheduleOpen(true)}
                leftIcon={<CalendarClock className="w-4 h-4" />}
              >
                Reagendar
              </Button>
            )}

            {publication.status !== 'published' && onMarkPublished && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void onMarkPublished(publication.id)}
                leftIcon={<CheckCircle2 className="w-4 h-4" />}
              >
                Marcar publicada
              </Button>
            )}

            {onDelete && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void onDelete(publication.id)}
                leftIcon={<Trash2 className="w-4 h-4 text-status-danger" />}
              >
                Excluir
              </Button>
            )}
          </div>

          {publication.status !== 'published' && !canReschedule && (
            <RestrictedNotice description="Seu perfil não possui permissão para alterar agendamentos no calendário editorial." />
          )}

          {rescheduleOpen && (
            <form onSubmit={handleSubmit} className="p-4 rounded-2xl bg-elevated space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <DateInput
                  label="Nova data"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  required
                />
                <DateInput
                  label="Novo horário"
                  mode="time"
                  value={newTime}
                  onChange={(e) => setNewTime(e.target.value)}
                  required
                />
              </div>

              <Textarea
                label="Motivo do reagendamento"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Explique brevemente o ajuste de janela para a equipe..."
                error={formError}
                required
              />

              <div className="flex justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={() => setRescheduleOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" size="sm" disabled={submitting}>
                  {submitting ? 'Salvando...' : 'Salvar reagendamento'}
                </Button>
              </div>
            </form>
          )}
        </div>
      )}
    </Modal>
  );
}
