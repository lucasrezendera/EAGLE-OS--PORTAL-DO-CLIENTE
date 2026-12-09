import type { LucideIcon } from 'lucide-react';
import {
  BarChart3,
  Briefcase,
  CalendarDays,
  CheckSquare,
  FolderOpen,
  LayoutGrid,
  MessageSquare,
  Receipt,
} from 'lucide-react';
import type { NavSection } from '../../shared/types/domain';

export interface PrimaryNavItem {
  id: NavSection;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
}

export const PRIMARY_NAV_ITEMS: PrimaryNavItem[] = [
  { id: 'overview', label: 'Visão geral', shortLabel: 'Início', icon: LayoutGrid },
  { id: 'projects', label: 'Projetos', shortLabel: 'Projetos', icon: Briefcase },
  { id: 'approvals', label: 'Aprovações', shortLabel: 'Aprovações', icon: CheckSquare },
  { id: 'calendar', label: 'Calendário', shortLabel: 'Agenda', icon: CalendarDays },
  { id: 'results', label: 'Resultados', shortLabel: 'Dados', icon: BarChart3 },
  { id: 'conversations', label: 'Conversas', shortLabel: 'Conversas', icon: MessageSquare },
  { id: 'financial', label: 'Financeiro', shortLabel: 'Faturas', icon: Receipt },
  { id: 'files', label: 'Arquivos', shortLabel: 'Acervo', icon: FolderOpen },
];

export const MOBILE_DOCK_SECTIONS: NavSection[] = [
  'overview',
  'approvals',
  'projects',
  'financial',
];
