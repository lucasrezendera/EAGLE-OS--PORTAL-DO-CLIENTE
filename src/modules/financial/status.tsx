import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileCheck,
} from 'lucide-react';
import type { InvoiceStatus } from '../../shared/types/domain';
import type { StatusDescriptor } from '../../shared/ui';

export function getInvoiceStatusDescriptor(status: InvoiceStatus): StatusDescriptor {
  switch (status) {
    case 'open':
      return {
        label: 'Em aberto',
        tone: 'accent',
        icon: <Clock className="w-3.5 h-3.5" />,
      };
    case 'upcoming':
      return {
        label: 'A vencer',
        tone: 'neutral',
        icon: <CalendarClock className="w-3.5 h-3.5" />,
      };
    case 'overdue':
      return {
        label: 'Vencida',
        tone: 'danger',
        icon: <AlertTriangle className="w-3.5 h-3.5" />,
      };
    case 'awaiting_confirmation':
      return {
        label: 'Aguardando confirmação',
        tone: 'warning',
        icon: <FileCheck className="w-3.5 h-3.5" />,
      };
    case 'refunded':
      return {
        label: 'Estornada',
        tone: 'neutral',
        icon: <AlertTriangle className="w-3.5 h-3.5" />,
      };
    case 'disputed':
      return {
        label: 'Em disputa',
        tone: 'danger',
        icon: <AlertTriangle className="w-3.5 h-3.5" />,
      };
    case 'paid':
    default:
      return {
        label: 'Paga',
        tone: 'success',
        icon: <CheckCircle2 className="w-3.5 h-3.5" />,
      };
  }
}
