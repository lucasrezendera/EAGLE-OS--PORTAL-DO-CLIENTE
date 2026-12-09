import {
  CheckCircle2,
  Clock,
  Layers,
  PauseCircle,
} from 'lucide-react';
import type { ProjectStatus } from '../../shared/types/domain';
import type { StatusDescriptor } from '../../shared/ui';

export function getProjectStatusDescriptor(status: ProjectStatus): StatusDescriptor {
  switch (status) {
    case 'in_production':
      return {
        label: 'Em produção',
        tone: 'neutral',
        icon: <Layers className="w-3.5 h-3.5" />,
      };
    case 'in_review':
      return {
        label: 'Em revisão',
        tone: 'accent',
        icon: <Clock className="w-3.5 h-3.5" />,
      };
    case 'waiting_client':
      return {
        label: 'Aguardando cliente',
        tone: 'accent',
        icon: <Clock className="w-3.5 h-3.5" />,
      };
    case 'completed':
      return {
        label: 'Concluído',
        tone: 'success',
        icon: <CheckCircle2 className="w-3.5 h-3.5" />,
      };
    case 'paused':
    default:
      return {
        label: 'Pausado',
        tone: 'neutral',
        icon: <PauseCircle className="w-3.5 h-3.5" />,
      };
  }
}
