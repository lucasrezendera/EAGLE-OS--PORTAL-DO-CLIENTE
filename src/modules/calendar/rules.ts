import type {
  CalendarPublication,
  ClientUser,
  DeliverableStatus,
} from '../../shared/types/domain';
import { assertPermission, assertRecordAccess } from '../clients/permissions';

/**
 * Evaluates whether a publication is at risk of missing its publishing window.
 * Accepts an explicit `referenceDate` (defaults to real `new Date()` in production).
 */
export function isPublicationAtRisk(
  pub: CalendarPublication,
  referenceDate: Date = new Date(),
): boolean {
  if (pub.status === 'approved' || pub.status === 'scheduled' || pub.status === 'published') {
    return false;
  }
  const pubTime = new Date(`${pub.date}T12:00:00`).getTime();
  const refTime = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    12,
    0,
    0,
  ).getTime();
  const diffDays = (pubTime - refTime) / (1000 * 60 * 60 * 24);
  return diffDays <= 3;
}

/**
 * Synchronizes a linked calendar publication when its deliverable status changes.
 * Critical invariant: approving a deliverable MUST NOT downgrade an already
 * `scheduled` or `published` publication back to `approved`.
 */
export function syncPublicationStatusFromDeliverable(
  pub: CalendarPublication,
  nextDeliverableStatus: DeliverableStatus,
): CalendarPublication {
  if (
    nextDeliverableStatus === 'approved' &&
    (pub.status === 'scheduled' || pub.status === 'published')
  ) {
    return pub;
  }

  if (pub.status === 'published' && nextDeliverableStatus !== 'published') {
    return pub;
  }

  return {
    ...pub,
    status: nextDeliverableStatus,
  };
}

export interface RescheduleRequestInput {
  publication: CalendarPublication;
  actor: ClientUser;
  activeBrandId: string;
  requestedDate: string;
  requestedTime: string;
  reason: string;
}

export function requestRescheduleRule({
  publication,
  actor,
  activeBrandId,
  requestedDate,
  requestedTime,
  reason,
}: RescheduleRequestInput): {
  ok: boolean;
  error?: string;
  updated?: CalendarPublication;
} {
  const perm = assertPermission(
    actor.role,
    'reschedule_calendar',
    'solicitar reagendamento de publicações',
  );
  if (!perm.allowed) return { ok: false, error: perm.reason };

  const access = assertRecordAccess(actor, activeBrandId, publication.brandId);
  if (!access.allowed) return { ok: false, error: access.reason };

  if (publication.status === 'published') {
    return { ok: false, error: 'Não é possível reagendar uma publicação que já está no ar.' };
  }

  if (!requestedDate || !requestedTime) {
    return { ok: false, error: 'Informe a nova data e horário desejados.' };
  }

  if (reason.trim().length < 6) {
    return {
      ok: false,
      error: 'Informe uma breve justificativa (mínimo 6 caracteres) para alinhar com a equipe.',
    };
  }

  return {
    ok: true,
    updated: {
      ...publication,
      rescheduleRequest: {
        requestedDate,
        requestedTime,
        reason: reason.trim(),
        requestedBy: actor.name,
        status: 'pending',
      },
    },
  };
}

export interface CalendarMonthDescriptor {
  year: number;
  monthIndex: number;
  monthLabel: string;
  firstWeekdayOffset: number;
  daysInMonth: number;
  days: { day: number; iso: string }[];
}

export function buildCalendarMonth(referenceDate: Date): CalendarMonthDescriptor {
  const year = referenceDate.getFullYear();
  const monthIndex = referenceDate.getMonth();
  const firstOfMonth = new Date(year, monthIndex, 1);
  const firstWeekdayOffset = firstOfMonth.getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const monthLabel = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
  }).format(firstOfMonth);

  const monthStr = String(monthIndex + 1).padStart(2, '0');
  const days = Array.from({ length: daysInMonth }, (_, i) => {
    const day = i + 1;
    return {
      day,
      iso: `${year}-${monthStr}-${String(day).padStart(2, '0')}`,
    };
  });

  return {
    year,
    monthIndex,
    monthLabel: monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1),
    firstWeekdayOffset,
    daysInMonth,
    days,
  };
}

export function buildCurrentWeekDates(referenceDate: Date): string[] {
  const base = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    12,
    0,
    0,
  );
  // Start on Monday of the reference week (or Sunday if today is Sunday -> shift to upcoming Mon..Sun)
  const dayOfWeek = base.getDay();
  const offsetToMonday = dayOfWeek === 0 ? 1 : 1 - dayOfWeek;
  const monday = new Date(base);
  monday.setDate(base.getDate() + offsetToMonday);

  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  });
}
