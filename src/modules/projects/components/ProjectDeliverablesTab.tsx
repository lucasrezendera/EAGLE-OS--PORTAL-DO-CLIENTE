import {
  ArrowUpRight,
  CheckSquare,
  FileText,
  Film,
  Image,
  Images,
} from 'lucide-react';
import type { Deliverable, DeliverableFormat } from '../../../shared/types/domain';
import { formatDateCompact } from '../../../shared/formatters';
import { EmptyState, StatusIndicator } from '../../../shared/ui';
import { getDeliverableStatusDescriptor } from '../../approvals/status';

export interface ProjectDeliverablesTabProps {
  deliverables: Deliverable[];
  onOpenDeliverable: (deliverableId: string) => void;
}

function getFormatBadge(format: DeliverableFormat, slidesCount: number) {
  if (format === 'video') {
    return { icon: <Film className="w-3.5 h-3.5" />, label: 'Vídeo' };
  }
  if (format === 'carousel') {
    return {
      icon: <Images className="w-3.5 h-3.5" />,
      label: `${slidesCount} ${slidesCount === 1 ? 'tela' : 'telas'}`,
    };
  }
  if (format === 'document' || format === 'copy') {
    return { icon: <FileText className="w-3.5 h-3.5" />, label: 'Editorial' };
  }
  return { icon: <Image className="w-3.5 h-3.5" />, label: 'Imagem' };
}

export function ProjectDeliverablesTab({
  deliverables,
  onOpenDeliverable,
}: ProjectDeliverablesTabProps) {
  if (deliverables.length === 0) {
    return (
      <EmptyState
        icon={<CheckSquare className="w-5 h-5" />}
        title="Nenhuma entrega vinculada"
        description="As peças deste projeto aparecerão aqui assim que entrarem em revisão."
      />
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
      {deliverables.map((item) => {
        const latestVersion = item.versions[item.versions.length - 1];
        const thumb = latestVersion?.slides[0]?.imageUrl;
        const badge = getFormatBadge(item.format, latestVersion?.slides.length ?? 1);
        const approvedCount = item.approvers.filter((a) => a.status === 'approved').length;
        const baseStatus = getDeliverableStatusDescriptor(item.status);
        const shortLabel =
          item.status === 'waiting_approval'
            ? 'Aprovar'
            : item.status === 'adjustment_requested'
              ? 'Em ajuste'
              : baseStatus.label;

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onOpenDeliverable(item.id)}
            className="media-dark-surface group relative aspect-[4/3] rounded-[28px] overflow-hidden bg-surface border border-white/[0.08] hover:border-accent/45 text-left transition-all flex flex-col justify-between p-5 cursor-pointer"
          >
            {thumb ? (
              <img
                src={thumb}
                alt={item.title}
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-elevated via-surface to-canvas" />
            )}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-b from-canvas/45 via-canvas/20 to-canvas/95"
            />

            <div className="relative z-10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-canvas/70 backdrop-blur-md border border-white/[0.1] text-[12px] text-ink-strong">
                  {badge.icon}
                  <span>{badge.label}</span>
                </span>
                <span className="px-2.5 py-1 rounded-full bg-canvas/70 backdrop-blur-md border border-white/[0.1] text-[12px] font-medium text-ink-strong tabular-nums">
                  v{item.currentVersion}
                </span>
              </div>

              <span className="w-10 h-10 rounded-full bg-contrast text-ink-on-accent group-hover:opacity-90 inline-flex items-center justify-center transition-opacity shrink-0">
                <ArrowUpRight className="w-4 h-4" />
              </span>
            </div>

            <div className="relative z-10 space-y-2">
              <div className="flex items-center justify-between text-[12px] text-ink-primary/85">
                <span className="tabular-nums">
                  {item.channel} · {formatDateCompact(item.reviewDeadline)}
                </span>
                {item.approvers.length > 0 && (
                  <span className="tabular-nums text-ink-secondary">
                    {approvedCount}/{item.approvers.length}
                  </span>
                )}
              </div>
              <h3 className="text-[17px] font-medium text-ink-strong leading-snug line-clamp-2">
                {item.title}
              </h3>
              <StatusIndicator descriptor={{ ...baseStatus, label: shortLabel }} />
            </div>
          </button>
        );
      })}
    </div>
  );
}
