import { Bell, HelpCircle, Menu, Search } from 'lucide-react';
import { EagleMark } from '../../shared/ui';
import { PRIMARY_NAV_ITEMS } from '../navigation/navConfig';
import { useNavigation, useNotificationsModule } from '../providers';
import { BrandSwitcher } from './BrandSwitcher';
import { LayoutModeSwitcher } from './LayoutModeSwitcher';
import { PrimaryNav } from './PrimaryNav';
import { ThemeToggle } from './ThemeToggle';
import { UserMenu } from './UserMenu';

export interface AppHeaderProps {
  notificationsOpen: boolean;
  onOpenSearch: () => void;
  onToggleNotifications: () => void;
  onOpenHelp: () => void;
  onOpenMobileMenu: () => void;
}

export function AppHeader({
  notificationsOpen,
  onOpenSearch,
  onToggleNotifications,
  onOpenHelp,
  onOpenMobileMenu,
}: AppHeaderProps) {
  const { activeSection, layoutMode, navigateTo } = useNavigation();
  const { unreadCount } = useNotificationsModule();

  const currentNavItem = PRIMARY_NAV_ITEMS.find((item) => item.id === activeSection);
  const CurrentIcon = currentNavItem?.icon;
  const isSidebarMode = layoutMode === 'floating_sidebar';
  const isDockMode = layoutMode === 'dock';

  return (
    <header className="sticky top-0 z-30 h-[72px] bg-canvas/90 backdrop-blur-xl border-b border-white/[0.04]">
      <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          {/* Hamburger button adapts by layout mode & breakpoint */}
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Menu de navegação"
            className={`${
              isDockMode ? 'md:hidden' : isSidebarMode ? 'lg:hidden' : '@[1160px]:hidden'
            } w-10 h-10 rounded-full border border-white/[0.08] bg-surface/60 hover:bg-elevated inline-flex items-center justify-center text-ink-primary transition-colors cursor-pointer`}
          >
            <Menu className="w-4 h-4" />
          </button>

          {/* Brand & Logo: hidden on lg+ in floating_sidebar mode because sidebar hosts them */}
          <div className={`flex items-center gap-3.5 min-w-0 ${isSidebarMode ? 'lg:hidden' : ''}`}>
            <button
              type="button"
              onClick={() => navigateTo('overview')}
              className="inline-flex items-center gap-2 shrink-0 focus-visible:outline-2 focus-visible:outline-accent rounded-lg cursor-pointer"
            >
              <EagleMark size={22} />
              <span className="text-[17px] font-semibold tracking-tight text-ink-strong lowercase">
                eagle
              </span>
            </button>

            <span className="hidden sm:block h-4 w-px bg-white/[0.12]" aria-hidden="true" />
            <BrandSwitcher />
          </div>

          {/* Active Section Indicator shown on lg+ when Floating Sidebar owns the brand */}
          {isSidebarMode && (
            <div className="hidden lg:flex items-center gap-2.5 text-[13.5px] text-ink-secondary min-w-0">
              {CurrentIcon && <CurrentIcon className="w-4 h-4 text-accent shrink-0" />}
              <span className="text-ink-strong font-medium truncate">
                {currentNavItem?.label ??
                  (activeSection === 'settings' ? 'Configurações' : 'Portal EAGLE')}
              </span>
            </div>
          )}
        </div>

        {/* Classic horizontal navigation only in navbar mode */}
        {layoutMode === 'navbar' && <PrimaryNav />}

        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle compact />
          <LayoutModeSwitcher />

          <button
            type="button"
            aria-label="Buscar no portal"
            onClick={onOpenSearch}
            className="w-10 h-10 rounded-full border border-white/[0.08] bg-surface/60 hover:bg-elevated inline-flex items-center justify-center text-ink-secondary hover:text-ink-strong transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>

          <div className="relative">
            <button
              type="button"
              aria-label={notificationsOpen ? 'Recolher notificações' : 'Abrir notificações'}
              aria-pressed={notificationsOpen}
              onClick={onToggleNotifications}
              className={`w-10 h-10 rounded-full border inline-flex items-center justify-center transition-colors cursor-pointer ${
                notificationsOpen
                  ? 'bg-contrast text-ink-on-accent border-transparent shadow-sm'
                  : 'border-white/[0.08] bg-surface/60 hover:bg-elevated text-ink-secondary hover:text-ink-strong'
              }`}
            >
              <Bell className="w-4 h-4" />
            </button>
            {unreadCount > 0 && (
              <span className="pointer-events-none absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-accent text-ink-on-accent text-[10px] font-bold tabular-nums inline-flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </div>

          <button
            type="button"
            aria-label="Ajuda e suporte"
            onClick={onOpenHelp}
            className="hidden sm:inline-flex w-10 h-10 rounded-full border border-white/[0.08] bg-surface/60 hover:bg-elevated items-center justify-center text-ink-secondary hover:text-ink-strong transition-colors cursor-pointer"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          <UserMenu />
        </div>
      </div>
    </header>
  );
}
