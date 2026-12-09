import { AlertTriangle } from 'lucide-react';
import type { CalendarPublication } from '../../../shared/types/domain';
import { Surface } from '../../../shared/ui';
import { buildCalendarMonth, isPublicationAtRisk } from '../rules';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export interface CalendarMonthGridProps {
  publications: CalendarPublication[];
  referenceDate: Date;
  todayIso: string;
  onSelectPublication: (pub: CalendarPublication) => void;
}

export function CalendarMonthGrid({
  publications,
  referenceDate,
  todayIso,
  onSelectPublication,
}: CalendarMonthGridProps) {
  const month = buildCalendarMonth(referenceDate);

  return (
    <Surface padding="md" className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-[16px] font-semibold text-ink-strong">{month.monthLabel}</h2>
        <span className="text-[12px] text-ink-secondary">
          Clique em uma publicação para revisar ou reagendar
        </span>
      </div>

      <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-medium text-ink-secondary">
        {WEEKDAYS.map((day) => (
          <div key={day} className="py-1">
            {day}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: month.firstWeekdayOffset }).map((_, idx) => (
          <div key={`pad-${idx}`} className="min-h-[96px] rounded-2xl bg-canvas/30" />
        ))}

        {month.days.map(({ day, iso }) => {
          const dayItems = publications.filter((p) => p.date === iso);
          const isToday = iso === todayIso;

          return (
            <div
              key={iso}
              className={`min-h-[96px] p-2 rounded-2xl border flex flex-col gap-1.5 ${
                isToday
                  ? 'bg-elevated border-accent/45'
                  : 'bg-canvas/60 border-white/[0.05]'
              }`}
            >
              <span
                className={`text-[11px] font-semibold tabular-nums ${
                  isToday ? 'text-accent' : 'text-ink-secondary'
                }`}
              >
                {day}
              </span>

              <div className="space-y-1">
                {dayItems.map((pub) => {
                  const atRisk = isPublicationAtRisk(pub, referenceDate);
                  return (
                    <button
                      key={pub.id}
                      type="button"
                      onClick={() => onSelectPublication(pub)}
                      className={`w-full text-left px-2 py-1 rounded-xl text-[11px] leading-tight transition-colors ${
                        atRisk
                          ? 'bg-status-warning/15 text-status-warning border border-status-warning/30 hover:bg-status-warning/25'
                          : pub.status === 'published' || pub.status === 'scheduled'
                            ? 'bg-status-success/15 text-status-success hover:bg-status-success/25'
                            : 'bg-elevated text-ink-strong hover:bg-elevated/80'
                      }`}
                    >
                      <div className="flex items-center gap-1">
                        {atRisk && <AlertTriangle className="w-3 h-3 shrink-0" />}
                        <span className="font-semibold truncate">{pub.channel}</span>
                      </div>
                      <p className="truncate opacity-85 mt-0.5">{pub.title}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </Surface>
  );
}
