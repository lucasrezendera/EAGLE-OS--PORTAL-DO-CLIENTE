import { AlertTriangle } from 'lucide-react';
import type { CalendarPublication } from '../../../shared/types/domain';
import { formatDateShort } from '../../../shared/formatters';
import { StatusIndicator, Surface } from '../../../shared/ui';
import { getDeliverableStatusDescriptor } from '../../approvals/status';
import { buildCurrentWeekDates, isPublicationAtRisk } from '../rules';

export interface CalendarWeekGridProps {
  publications: CalendarPublication[];
  referenceDate: Date;
  onSelectPublication: (pub: CalendarPublication) => void;
}

export function CalendarWeekGrid({
  publications,
  referenceDate,
  onSelectPublication,
}: CalendarWeekGridProps) {
  const weekDates = buildCurrentWeekDates(referenceDate);

  return (
    <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
      {weekDates.map((iso) => {
        const items = publications.filter((p) => p.date === iso);
        return (
          <Surface key={iso} padding="sm" className="flex flex-col gap-2.5 min-h-[180px]">
            <div className="text-[12px] font-semibold text-ink-strong pb-2 border-b border-white/[0.06]">
              {formatDateShort(iso)}
            </div>
            {items.length === 0 ? (
              <span className="text-[12px] text-ink-secondary/60">Sem postagens</span>
            ) : (
              items.map((pub) => {
                const atRisk = isPublicationAtRisk(pub, referenceDate);
                return (
                  <button
                    key={pub.id}
                    type="button"
                    onClick={() => onSelectPublication(pub)}
                    className="text-left p-2.5 rounded-xl bg-elevated hover:border-accent/40 border border-white/[0.06] space-y-1.5 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-1 text-[11px] text-ink-secondary">
                      <span>{pub.time}</span>
                      {atRisk && <AlertTriangle className="w-3 h-3 text-status-warning" />}
                    </div>
                    <p className="text-[12px] font-semibold text-ink-strong leading-snug line-clamp-2">
                      {pub.title}
                    </p>
                    <StatusIndicator descriptor={getDeliverableStatusDescriptor(pub.status)} />
                  </button>
                );
              })
            )}
          </Surface>
        );
      })}
    </div>
  );
}
