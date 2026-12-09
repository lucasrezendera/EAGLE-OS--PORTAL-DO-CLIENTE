import { Menu, Search } from 'lucide-react';
import { MOBILE_DOCK_SECTIONS, PRIMARY_NAV_ITEMS } from '../navigation/navConfig';
import { useApprovalsModule, useNavigation } from '../providers';

export interface FloatingDockProps {
  onOpenSearch: () => void;
  onOpenMobileDrawer: () => void;
}

export function FloatingDock({ onOpenSearch, onOpenMobileDrawer }: FloatingDockProps) {
  const { activeSection, navigateTo } = useNavigation();
  const { counts } = useApprovalsModule();

  const mobileItems = MOBILE_DOCK_SECTIONS.map(
    (id) => PRIMARY_NAV_ITEMS.find((item) => item.id === id)!,
  );

  return (
    <>
      {/* Desktop & Tablet Modern Studio Glass Dock */}
      <nav
        aria-label="Dock de navegação principal"
        className="hidden md:flex fixed bottom-5 left-1/2 -translate-x-1/2 z-40 items-center gap-1 px-2.5 py-2 rounded-full bg-[var(--surface-dock)] backdrop-blur-2xl border border-white/[0.12] shadow-[var(--shadow-dock)] max-w-[calc(100vw-32px)]"
      >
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
              onClick={() => navigateTo(item.id)}
              className={`group relative h-11 rounded-full inline-flex items-center justify-center gap-2 transition-all duration-200 cursor-pointer ${
                active
                  ? 'bg-contrast text-ink-on-accent px-4 font-medium shadow-md'
                  : 'w-11 text-ink-secondary hover:text-ink-strong hover:bg-white/[0.08] hover:-translate-y-0.5'
              }`}
            >
              <Icon className="w-[18px] h-[18px] shrink-0" />
              {active && (
                <span className="text-[13px] whitespace-nowrap">{item.label}</span>
              )}

              {badgeCount > 0 && !active && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-accent text-ink-on-accent text-[10px] font-bold tabular-nums inline-flex items-center justify-center">
                  {badgeCount}
                </span>
              )}

              {badgeCount > 0 && active && (
                <span className="text-[11px] font-semibold text-ink-on-accent/70 tabular-nums">
                  {badgeCount}
                </span>
              )}

              {/* Hover Tooltip for Inactive Dock Items */}
              {!active && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150 absolute -top-10 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-full bg-surface border border-white/[0.12] text-[11.5px] font-medium text-ink-strong whitespace-nowrap shadow-xl"
                >
                  {item.label}
                </span>
              )}
            </button>
          );
        })}

        <span className="h-6 w-px bg-white/[0.1] mx-1 shrink-0" aria-hidden="true" />

        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Buscar no portal pelo dock"
          className="group relative w-11 h-11 rounded-full inline-flex items-center justify-center text-ink-secondary hover:text-ink-strong hover:bg-white/[0.08] hover:-translate-y-0.5 transition-all duration-200 cursor-pointer"
        >
          <Search className="w-[18px] h-[18px]" />
          <span
            aria-hidden="true"
            className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute -top-10 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-full bg-surface border border-white/[0.12] text-[11.5px] font-medium text-ink-strong whitespace-nowrap shadow-xl"
          >
            Buscar
          </span>
        </button>
      </nav>

      {/* Mobile Adapted Studio Glass Dock */}
      <nav
        aria-label="Dock mobile"
        className="md:hidden fixed bottom-3 inset-x-3 z-40 h-[60px] px-2 rounded-[26px] bg-[var(--surface-dock)] backdrop-blur-2xl border border-white/[0.12] shadow-[var(--shadow-dock)] flex items-center justify-between gap-1"
      >
        {mobileItems.map((item) => {
          const active = activeSection === item.id;
          const badgeCount = item.id === 'approvals' ? counts.waitingApproval : 0;
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              aria-label={item.label}
              onClick={() => navigateTo(item.id)}
              className={`relative h-11 rounded-full inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                active
                  ? 'bg-contrast text-ink-on-accent px-3.5 font-medium'
                  : 'flex-1 text-ink-secondary hover:text-ink-strong'
              }`}
            >
              <Icon className="w-[18px] h-[18px] shrink-0" />
              {active && (
                <span className="text-[12px] whitespace-nowrap">{item.shortLabel}</span>
              )}
              {badgeCount > 0 && !active && (
                <span className="absolute top-2 right-3 w-1.5 h-1.5 rounded-full bg-accent" />
              )}
            </button>
          );
        })}

        <button
          type="button"
          onClick={onOpenMobileDrawer}
          aria-label="Mais seções"
          className="h-11 w-11 rounded-full inline-flex items-center justify-center text-ink-secondary hover:text-ink-strong shrink-0 cursor-pointer"
        >
          <Menu className="w-[18px] h-[18px]" />
        </button>
      </nav>
    </>
  );
}
