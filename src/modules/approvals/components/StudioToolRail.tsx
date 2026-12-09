import React from 'react';
import { AlignLeft, Eye, History, MapPin, MessageSquare, Users } from 'lucide-react';
import { IconButton } from '../../../shared/ui';

export type StudioInspectorTab = 'copy' | 'approvers' | 'comments' | 'history';

export interface StudioToolRailProps {
  activeTab: StudioInspectorTab | null;
  onSelectTab: (tab: StudioInspectorTab | null) => void;
  pinMode: boolean;
  onTogglePinMode: () => void;
  canPin: boolean;
  commentsCount: number;
}

const INSPECTOR_ITEMS: { id: StudioInspectorTab; label: string; icon: React.ReactNode }[] = [
  { id: 'copy', label: 'Legenda e objetivo', icon: <AlignLeft className="w-4 h-4" /> },
  { id: 'approvers', label: 'Aprovadores e histórico', icon: <Users className="w-4 h-4" /> },
  { id: 'comments', label: 'Marcações e comentários', icon: <MessageSquare className="w-4 h-4" /> },
  { id: 'history', label: 'Histórico de versões', icon: <History className="w-4 h-4" /> },
];

export function StudioToolRail({
  activeTab,
  onSelectTab,
  pinMode,
  onTogglePinMode,
  canPin,
  commentsCount,
}: StudioToolRailProps) {
  return (
    <aside
      aria-label="Ferramentas do estúdio"
      className="flex lg:flex-col items-center gap-2 py-1 overflow-x-auto"
    >
      <IconButton
        label="Visualização limpa"
        variant="secondary"
        active={activeTab === null && !pinMode}
        onClick={() => onSelectTab(null)}
      >
        <Eye className="w-4 h-4" />
      </IconButton>

      {canPin && (
        <IconButton
          label={pinMode ? 'Cancelar marcação de ponto' : 'Marcar ponto na imagem'}
          variant="secondary"
          active={pinMode}
          onClick={onTogglePinMode}
        >
          <MapPin className="w-4 h-4" />
        </IconButton>
      )}

      {INSPECTOR_ITEMS.map((item) => {
        const isActive = activeTab === item.id;
        return (
          <div key={item.id} className="relative">
            <IconButton
              label={item.label}
              variant="secondary"
              active={isActive}
              onClick={() => onSelectTab(isActive ? null : item.id)}
            >
              {item.icon}
            </IconButton>
            {item.id === 'comments' && commentsCount > 0 && !isActive && (
              <span className="pointer-events-none absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-accent text-ink-on-accent text-[10px] font-semibold tabular-nums flex items-center justify-center">
                {commentsCount}
              </span>
            )}
          </div>
        );
      })}
    </aside>
  );
}
