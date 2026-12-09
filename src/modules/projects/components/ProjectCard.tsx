import { AlertTriangle, ArrowUpRight } from 'lucide-react';
import type { Project } from '../../../shared/types/domain';
import { formatDateCompact } from '../../../shared/formatters';
import { Avatar, ProgressBar, StatusIndicator, Surface } from '../../../shared/ui';
import { getProjectStatusDescriptor } from '../status';

export interface ProjectCardProps {
  project: Project;
  deliverablesCount: number;
  waitingClientCount: number;
  onSelect: () => void;
}

export function ProjectCard({
  project,
  deliverablesCount,
  waitingClientCount,
  onSelect,
}: ProjectCardProps) {
  const pendingReqs = project.clientRequirements.filter((r) => r.status === 'pending').length;
  const totalClientPending = waitingClientCount + pendingReqs;
  const agencyFirstName = project.agencyOwner.name.split(' ')[0];

  return (
    <button type="button" onClick={onSelect} className="text-left group w-full cursor-pointer">
      <Surface
        padding="lg"
        className="h-full flex flex-col justify-between gap-6 hover:border-accent/40 transition-colors"
      >
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2 min-w-0">
              <StatusIndicator descriptor={getProjectStatusDescriptor(project.status)} />
              <h2 className="text-[18px] font-medium text-ink-strong group-hover:text-accent transition-colors leading-snug">
                {project.name}
              </h2>
            </div>
            <ArrowUpRight className="w-4 h-4 text-ink-secondary group-hover:text-accent transition-colors shrink-0 mt-1" />
          </div>

          <div className="space-y-2.5">
            <ProgressBar
              value={project.progress}
              label={project.nextMilestone.title}
              showValue
              tone={project.status === 'completed' ? 'success' : 'accent'}
            />

            {project.status === 'waiting_client' && (
              <p className="inline-flex items-center gap-1.5 text-[12px] text-status-warning">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Prazo ajustado · {formatDateCompact(project.dueDate)}</span>
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-white/[0.06] text-[12px] gap-3">
          <div className="flex items-center gap-2.5 text-ink-secondary min-w-0">
            <div className="flex items-center -space-x-2 shrink-0">
              <Avatar name={project.agencyOwner.name} tone="agency" size="xs" />
              <Avatar name={project.clientOwner.name} tone="client" size="xs" />
            </div>
            <span className="truncate">
              {agencyFirstName} · {deliverablesCount} entregas
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {totalClientPending > 0 && (
              <span className="text-accent font-medium tabular-nums">
                {totalClientPending} {totalClientPending === 1 ? 'pendência' : 'pendências'}
              </span>
            )}
            <span className="text-ink-secondary tabular-nums">
              {formatDateCompact(project.dueDate)}
            </span>
          </div>
        </div>
      </Surface>
    </button>
  );
}
