import React, { useState } from 'react';
import { ToastHost } from '../../shared/ui';
import { useNavigation, useToast } from '../providers';
import { AppHeader } from './AppHeader';
import { FloatingDock } from './FloatingDock';
import { FloatingSidebar } from './FloatingSidebar';
import { MobileNav } from './MobileNav';
import { GlobalSearchModal } from './GlobalSearchModal';
import { NotificationsPanel } from './NotificationsPanel';
import { HelpModal } from './HelpModal';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { toasts, dismissToast } = useToast();
  const { activeSection, layoutMode, themeMode } = useNavigation();

  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const isSidebarMode = layoutMode === 'floating_sidebar';
  const isDockMode = layoutMode === 'dock';
  const isFullBleed = activeSection === 'conversations';

  return (
    <div
      data-layout-mode={layoutMode}
      data-theme-mode={themeMode}
      data-notifications-open={notifOpen ? 'true' : 'false'}
      className={`${isFullBleed ? 'h-dvh overflow-hidden' : 'min-h-screen'} bg-canvas text-ink-primary flex`}
    >
      {isSidebarMode && (
        <FloatingSidebar
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
          onOpenHelp={() => setHelpOpen(true)}
        />
      )}

      <div className={`@container flex-1 min-w-0 flex flex-col ${isFullBleed ? 'min-h-0 overflow-hidden' : ''}`}>
        <AppHeader
          notificationsOpen={notifOpen}
          onOpenSearch={() => setSearchOpen(true)}
          onToggleNotifications={() => setNotifOpen((prev) => !prev)}
          onOpenHelp={() => setHelpOpen(true)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main
          className={
            isFullBleed
              ? 'flex-1 min-h-0 w-full overflow-hidden flex flex-col'
              : `flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-7 ${
                  isDockMode ? 'pb-28' : 'pb-24 lg:pb-12'
                }`
          }
        >
          {children}
        </main>
      </div>

      {/* Right Docked Push-Shell Notifications Rail */}
      <NotificationsPanel open={notifOpen} onClose={() => setNotifOpen(false)} />

      {isDockMode && (
        <FloatingDock
          onOpenSearch={() => setSearchOpen(true)}
          onOpenMobileDrawer={() => setMobileMenuOpen(true)}
        />
      )}

      <MobileNav
        drawerOpen={mobileMenuOpen}
        showBottomBar={!isDockMode}
        onOpenDrawer={() => setMobileMenuOpen(true)}
        onCloseDrawer={() => setMobileMenuOpen(false)}
      />

      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      <ToastHost toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
