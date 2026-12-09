import { AlertTriangle, ArrowRight } from 'lucide-react';
import type { CalendarPublication } from '../../../shared/types/domain';
import { formatDateFull } from '../../../shared/formatters';
import { StatusIndicator, Surface } from '../../../shared/ui';
import { getDeliverableStatusDescriptor } from '../../approvals/status';
import { isPublicationAtRisk } from '../rules';

export interface CalendarListViewProps {
  publications: CalendarPublication[];
  referenceDate: Date;
  onSelectPublication: (pub: CalendarPublication) => void;
}

export function CalendarListView({
  publications,
  referenceDate,
  onSelectPublication,
}: CalendarListViewProps) {
  return (
    <Surface padding="none" className="divide-y divide-white/[0.06] overflow-hidden">
      {publications.map((pub) => {
        const atRisk = isPublicationAtRisk(pub, referenceDate);
        return (
          <button
            key={pub.id}
            type="button"
            onClick={() => onSelectPublication(pub)}
            className="w-full text-left p-4 sm:p-5 hover:bg-white/[0.03] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-3.5 min-w-0">
              {pub.previewImageUrl && (
                <img
                  src={pub.previewImageUrl}
                  alt={pub.title}
                  className="w-14 h-12 rounded-xl object-cover shrink-0 bg-canvas"
                />
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[12px] font-semibold text-accent tabular-nums">
                    {formatDateFull(pub.date)} · {pub.time}
                  </span>
                  <span className="text-[12px] text-ink-secondary">{pub.channel}</span>
                  {atRisk && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-status-warning">
                      <AlertTriangle className="w-3 h-3" />
                      <span>Em risco de janela</span>
                    </span>
                  )}
                </div>
                <p className="text-[15px] font-semibold text-ink-strong mt-1 truncate">
                  {pub.title}
                </p>
                <p className="text-[12px] text-ink-secondary truncate">{pub.campaign}</p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <StatusIndicator descriptor={getDeliverableStatusDescriptor(pub.status)} />
              <ArrowRight className="w-4 h-4 text-ink-secondary" />
            </div>
          </button>
        );
      })}
    </Surface>
  );
}
