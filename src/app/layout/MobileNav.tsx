import { Menu, Moon, Sun } from 'lucide-react';
import { SideDrawer } from '../../shared/ui';
import { LAYOUT_MODE_OPTIONS } from '../navigation/layoutMode';
import { THEME_MODE_OPTIONS } from '../navigation/themeMode';
import { MOBILE_DOCK_SECTIONS, PRIMARY_NAV_ITEMS } from '../navigation/navConfig';
import { useApprovalsModule, useNavigation, useSession } from '../providers';
import { LayoutModeIcon } from './LayoutModeSwitcher';

export interface MobileNavProps {
  drawerOpen: boolean;
  showBottomBar?: boolean;
  onCloseDrawer: () => void;
  onOpenDrawer: () => void;
}

export function MobileNav({
  drawerOpen,
  showBottomBar = true,
  onCloseDrawer,
  onOpenDrawer,
}: MobileNavProps) {
  const { activeSection, layoutMode, setLayoutMode, themeMode, setThemeMode, navigateTo } =
    useNavigation();
  const { counts } = useApprovalsModule();
  const { activeBrand, accessibleBrands, switchBrand } = useSession();

  const dockItems = MOBILE_DOCK_SECTIONS.map((id) =>
    PRIMARY_NAV_ITEMS.find((item) => item.id === id)!,
  );

  return (
    <>
      {showBottomBar && (
        <nav
          aria-label="Atalhos mobile"
          className="lg:hidden fixed bottom-3 inset-x-3 z-30 h-14 px-2 rounded-full bg-surface/95 backdrop-blur-xl border border-white/[0.1] shadow-2xl flex items-center justify-around"
        >
          {dockItems.map((item) => {
            const active = activeSection === item.id;
            const badgeCount = item.id === 'approvals' ? counts.waitingApproval : 0;
            const Icon = item.icon;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-full transition-colors cursor-pointer ${
                  active ? 'bg-contrast text-ink-on-accent' : 'text-ink-secondary'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[10px] font-semibold">{item.shortLabel}</span>
                {badgeCount > 0 && !active && (
                  <span className="absolute top-1 right-2 w-1.5 h-1.5 rounded-full bg-accent" />
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={onOpenDrawer}
            className="flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-full text-ink-secondary cursor-pointer"
          >
            <Menu className="w-4 h-4" />
            <span className="text-[10px] font-semibold">Mais</span>
          </button>
        </nav>
      )}

      <SideDrawer
        open={drawerOpen}
        onClose={onCloseDrawer}
        title="Navegação"
        subtitle={activeBrand.name}
        widthClass="max-w-xs"
      >
        <div className="space-y-6">
          <div className="space-y-1">
            {PRIMARY_NAV_ITEMS.map((item) => {
              const active = activeSection === item.id;
              const badgeCount = item.id === 'approvals' ? counts.waitingApproval : 0;
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    navigateTo(item.id);
                    onCloseDrawer();
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[14px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-contrast text-ink-on-accent font-semibold'
                      : 'text-ink-primary hover:bg-white/[0.04]'
                  }`}
                >
                  <span className="inline-flex items-center gap-3">
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </span>
                  {badgeCount > 0 && (
                    <span className="text-[11px] font-semibold tabular-nums">{badgeCount}</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Theme Selector inside Mobile/Tablet Drawer */}
          <div className="pt-4 border-t border-white/[0.08]">
            <p className="text-[12px] text-ink-secondary mb-2">Aparência</p>
            <div className="grid grid-cols-2 gap-1.5">
              {THEME_MODE_OPTIONS.map((option) => {
                const active = themeMode === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setThemeMode(option.id)}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-[12px] font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'bg-accent/15 border-accent/40 text-accent'
                        : 'bg-elevated/50 border-white/[0.06] text-ink-secondary hover:text-ink-strong'
                    }`}
                  >
                    {option.id === 'dark' ? (
                      <Moon className="w-3.5 h-3.5" />
                    ) : (
                      <Sun className="w-3.5 h-3.5" />
                    )}
                    <span>{option.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Layout Mode Selector inside Mobile/Tablet Drawer */}
          <div className="pt-4 border-t border-white/[0.08]">
            <p className="text-[12px] text-ink-secondary mb-2">Layout de navegação</p>
            <div className="grid grid-cols-3 gap-1.5">
              {LAYOUT_MODE_OPTIONS.map((option) => {
                const active = layoutMode === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setLayoutMode(option.id)}
                    className={`flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-xl text-[11.5px] font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'bg-accent/15 border-accent/40 text-accent'
                        : 'bg-elevated/50 border-white/[0.06] text-ink-secondary hover:text-ink-strong'
                    }`}
                  >
                    <LayoutModeIcon mode={option.id} className="w-4 h-4" />
                    <span>{option.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-white/[0.08]">
            <p className="text-[12px] text-ink-secondary mb-2">Marca ativa</p>
            <div className="space-y-1">
              {accessibleBrands.map((brand) => (
                <button
                  key={brand.id}
                  type="button"
                  onClick={() => {
                    switchBrand(brand.id);
                    onCloseDrawer();
                  }}
                  className={`w-full text-left px-3 py-2 rounded-xl text-[13px] cursor-pointer ${
                    brand.id === activeBrand.id
                      ? 'bg-elevated text-accent font-semibold'
                      : 'text-ink-primary hover:bg-white/[0.04]'
                  }`}
                >
                  {brand.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      </SideDrawer>
    </>
  );
}
