import {
  Activity,
  CheckCircle2,
  Clock,
  MessageSquare,
} from 'lucide-react';
import type { ConversationThread } from '../../shared/types/domain';
import type { StatusDescriptor } from '../../shared/ui';

export function getConversationStatusDescriptor(
  status: ConversationThread['status'],
): StatusDescriptor {
  switch (status) {
    case 'received':
      return {
        label: 'Recebida',
        tone: 'neutral',
        icon: <MessageSquare className="w-3.5 h-3.5" />,
      };
    case 'in_progress':
      return {
        label: 'Em andamento',
        tone: 'accent',
        icon: <Activity className="w-3.5 h-3.5" />,
      };
    case 'waiting_alignment':
      return {
        label: 'Em alinhamento',
        tone: 'warning',
        icon: <Clock className="w-3.5 h-3.5" />,
      };
    case 'resolved':
    default:
      return {
        label: 'Resolvida',
        tone: 'success',
        icon: <CheckCircle2 className="w-3.5 h-3.5" />,
      };
  }
}
