import {
  HelpCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
} from 'lucide-react';
import { EagleMark } from '../../shared/ui';
import { PRIMARY_NAV_ITEMS } from '../navigation/navConfig';
import { useApprovalsModule, useNavigation } from '../providers';
import { BrandSwitcher } from './BrandSwitcher';

export interface FloatingSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenHelp: () => void;
}

export function FloatingSidebar({
  collapsed,
  onToggleCollapse,
  onOpenHelp,
}: FloatingSidebarProps) {
  const { activeSection, navigateTo } = useNavigation();
  const { counts } = useApprovalsModule();

  return (
    <aside
      aria-label="Navegação lateral flutuante"
      className={`hidden lg:flex flex-col justify-between sticky top-4 self-start h-[calc(100vh-32px)] ml-4 my-4 rounded-[28px] bg-surface/95 backdrop-blur-2xl border border-white/[0.08] shadow-[var(--shadow-floating)] transition-[width] duration-200 shrink-0 z-30 ${
        collapsed ? 'w-[76px] px-3 py-4' : 'w-[248px] px-4 py-5'
      }`}
    >
      {/* Top: Brand & Collapse Toggle */}
      <div className="space-y-4">
        <div
          className={`flex items-center ${
            collapsed ? 'flex-col gap-3' : 'justify-between gap-2 px-1'
          }`}
        >
          <button
            type="button"
            onClick={() => navigateTo('overview')}
            aria-label="Ir para Visão geral"
            className="inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-accent rounded-lg cursor-pointer"
          >
            <EagleMark size={22} />
            {!collapsed && (
              <span className="text-[17px] font-semibold tracking-tight text-ink-strong lowercase">
                eagle
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
            title={collapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
            className="w-8 h-8 rounded-full bg-elevated/70 hover:bg-elevated border border-white/[0.06] inline-flex items-center justify-center text-ink-secondary hover:text-ink-strong transition-colors cursor-pointer"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        {!collapsed && (
          <div className="px-1 pb-2 border-b border-white/[0.06]">
            <BrandSwitcher />
          </div>
        )}

        {/* Primary Links */}
        <nav aria-label="Navegação principal" className="space-y-1">
          {PRIMARY_NAV_ITEMS.map((item) => {
            const active = activeSection === item.id;
            const badgeCount = item.id === 'approvals' ? counts.waitingApproval : 0;
            const Icon = item.icon;

            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                aria-label={item.label}
                title={collapsed ? item.label : undefined}
                onClick={() => navigateTo(item.id)}
                className={`relative w-full flex items-center transition-colors cursor-pointer ${
                  collapsed
                    ? 'justify-center h-11 rounded-2xl'
                    : 'justify-between h-10 px-3.5 rounded-full'
                } ${
                  active
                    ? 'bg-contrast text-ink-on-accent font-medium shadow-sm'
                    : 'text-ink-secondary hover:text-ink-strong hover:bg-white/[0.04]'
                }`}
              >
                <span className="inline-flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  {!collapsed && <span className="text-[13.5px] truncate">{item.label}</span>}
                </span>

                {badgeCount > 0 && !collapsed && (
                  <span
                    className={`text-[11px] font-semibold tabular-nums ${
                      active ? 'text-ink-on-accent/75' : 'text-accent'
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}

                {badgeCount > 0 && collapsed && (
                  <span className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-accent" />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Utility Actions */}
      <div className="pt-3 border-t border-white/[0.06] space-y-1">
        <button
          type="button"
          onClick={() => navigateTo('settings')}
          aria-label="Configurações"
          title={collapsed ? 'Configurações' : undefined}
          className={`w-full flex items-center transition-colors cursor-pointer ${
            collapsed
              ? 'justify-center h-10 rounded-2xl'
              : 'gap-3 h-10 px-3.5 rounded-full text-[13px]'
          } ${
            activeSection === 'settings'
              ? 'bg-elevated text-accent font-medium'
              : 'text-ink-secondary hover:text-ink-strong hover:bg-white/[0.04]'
          }`}
        >
          <Settings className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Configurações</span>}
        </button>

        <button
          type="button"
          onClick={onOpenHelp}
          aria-label="Ajuda e suporte"
          title={collapsed ? 'Ajuda e suporte' : undefined}
          className={`w-full flex items-center transition-colors cursor-pointer ${
            collapsed
              ? 'justify-center h-10 rounded-2xl'
              : 'gap-3 h-10 px-3.5 rounded-full text-[13px]'
          } text-ink-secondary hover:text-ink-strong hover:bg-white/[0.04]`}
        >
          <HelpCircle className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Ajuda</span>}
        </button>
      </div>
    </aside>
  );
}
