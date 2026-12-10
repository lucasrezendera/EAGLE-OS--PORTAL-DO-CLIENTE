import { useCallback, useMemo } from 'react';
import type { CalendarPublication } from '../../../shared/types/domain';
import {
  createPublicationRecord,
  deletePublicationRecord,
  updatePublicationRecord,
} from '../../supabase/portalRepository';
import { useToast } from '../ToastProvider';
import { useInternalStore } from './PortalStoreContext';

export function useCalendarModule() {
  const {
    calendar,
    calendarPeriod,
    setCalendarPeriod,
    currentUser,
    activeBrand,
    services,
  } = useInternalStore();
  const { pushToast } = useToast();

  const publications = useMemo(
    () =>
      [...calendar].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)),
    [calendar],
  );

  const createPublication = useCallback(
    async (input: {
      projectId: string;
      deliverableId?: string;
      title: string;
      campaign: string;
      channel: CalendarPublication['channel'];
      format: CalendarPublication['format'];
      date: string;
      time: string;
      status: CalendarPublication['status'];
      caption?: string;
      previewImageUrl?: string;
    }) => {
      if (!activeBrand.id) return { ok: false, error: 'Marca não selecionada.' };
      if (!input.projectId) return { ok: false, error: 'Selecione um projeto vinculado.' };
      if (!input.title.trim()) return { ok: false, error: 'Informe o título da publicação.' };
      try {
        const created = await createPublicationRecord(activeBrand.id, currentUser.id, input);
        pushToast({ tone: 'success', title: `Publicação "${created.title}" agendada` });
        return { ok: true, publication: created };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao agendar publicação.';
        pushToast({ tone: 'error', title: 'Erro ao criar publicação', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand.id, currentUser.id, pushToast],
  );

  const updatePublication = useCallback(
    async (
      publicationId: string,
      patch: Partial<Pick<CalendarPublication, 'date' | 'time' | 'status' | 'caption' | 'publishedUrl'>>,
    ) => {
      if (!activeBrand.id) return { ok: false };
      try {
        await updatePublicationRecord(activeBrand.id, publicationId, patch);
        pushToast({ tone: 'success', title: 'Publicação atualizada' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Erro ao atualizar publicação',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, pushToast],
  );

  const requestReschedule = useCallback(
    async (publicationId: string, date: string, time: string, reason: string) => {
      if (!activeBrand.id) return { ok: false, error: 'Marca não selecionada.' };
      if (!date || !reason.trim()) {
        return { ok: false, error: 'Informe a nova data e o motivo do reagendamento.' };
      }
      try {
        await updatePublicationRecord(activeBrand.id, publicationId, {
          date,
          time: time || '10:00',
          rescheduleRequest: {
            requestedDate: date,
            requestedTime: time || '10:00',
            reason: reason.trim(),
            requestedBy: currentUser.name,
            status: 'confirmed',
          },
        });
        pushToast({ tone: 'success', title: 'Reagendamento salvo no calendário' });
        return { ok: true };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao reagendar.';
        pushToast({ tone: 'error', title: 'Erro ao reagendar', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand.id, currentUser.name, pushToast],
  );

  const deletePublication = useCallback(
    async (publicationId: string) => {
      if (!activeBrand.id) return { ok: false };
      try {
        await deletePublicationRecord(activeBrand.id, publicationId);
        pushToast({ tone: 'info', title: 'Publicação removida do calendário' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Erro ao remover publicação',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, pushToast],
  );

  return {
    publications,
    referenceDate: services.clock.now(),
    todayIso: services.clock.todayIso(),
    calendarPeriod,
    setCalendarPeriod,
    createPublication,
    updatePublication,
    requestReschedule,
    deletePublication,
  };
}
