import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Globe,
  Layers,
  RotateCcw,
} from 'lucide-react';
import type { ApproverDecision, DeliverableStatus } from '../../shared/types/domain';
import type { StatusDescriptor } from '../../shared/ui';

export function getDeliverableStatusDescriptor(status: DeliverableStatus): StatusDescriptor {
  switch (status) {
    case 'waiting_approval':
      return {
        label: 'Aguardando aprovação',
        tone: 'accent',
        icon: <Clock className="w-3.5 h-3.5" />,
      };
    case 'adjustment_requested':
      return {
        label: 'Em ajuste pela agência',
        tone: 'warning',
        icon: <RotateCcw className="w-3.5 h-3.5" />,
      };
    case 'approved':
      return {
        label: 'Aprovado',
        tone: 'success',
        icon: <CheckCircle2 className="w-3.5 h-3.5" />,
      };
    case 'scheduled':
      return {
        label: 'Agendado',
        tone: 'accent',
        icon: <CalendarClock className="w-3.5 h-3.5" />,
      };
    case 'published':
      return {
        label: 'Publicado',
        tone: 'success',
        icon: <Globe className="w-3.5 h-3.5" />,
      };
    case 'in_production':
    default:
      return {
        label: 'Em produção',
        tone: 'neutral',
        icon: <Layers className="w-3.5 h-3.5" />,
      };
  }
}

export function getApproverDecisionDescriptor(
  status: ApproverDecision['status'],
): StatusDescriptor {
  switch (status) {
    case 'approved':
      return {
        label: 'Aprovado',
        tone: 'success',
        icon: <CheckCircle2 className="w-3.5 h-3.5" />,
      };
    case 'adjustment_requested':
      return {
        label: 'Solicitou ajuste',
        tone: 'warning',
        icon: <RotateCcw className="w-3.5 h-3.5" />,
      };
    case 'pending':
    default:
      return {
        label: 'Pendente',
        tone: 'neutral',
        icon: <Clock className="w-3.5 h-3.5" />,
      };
  }
}
