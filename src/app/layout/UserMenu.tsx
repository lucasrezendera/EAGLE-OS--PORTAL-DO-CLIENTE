import { LogOut, Palette, Settings } from 'lucide-react';
import { Avatar, DropdownMenu } from '../../shared/ui';
import { getRoleDisplayName } from '../../modules/clients/permissions';
import { useNavigation, useSession } from '../providers';

export function UserMenu() {
  const { currentUser, logout } = useSession();
  const { navigateTo } = useNavigation();

  return (
    <DropdownMenu
      align="right"
      widthClass="w-72"
      trigger={({ toggle, ariaProps }) => (
        <button
          type="button"
          onClick={toggle}
          aria-label="Menu da conta"
          {...ariaProps}
          className="inline-flex items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-accent"
        >
          <Avatar name={currentUser.name || currentUser.email} tone="agency" size="md" />
        </button>
      )}
    >
      {({ close }) => (
        <>
          <div className="px-3 py-2.5 border-b border-white/[0.06] mb-1.5">
            <p className="text-[14px] font-semibold text-ink-strong truncate">{currentUser.name}</p>
            <p className="text-[12px] text-ink-secondary truncate">{currentUser.email}</p>
            <p className="text-[11px] text-accent mt-1">{getRoleDisplayName(currentUser.role)}</p>
          </div>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              navigateTo('settings');
              close();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] text-ink-primary hover:bg-white/[0.05]"
          >
            <Settings className="w-4 h-4 text-ink-secondary" />
            <span>Conta, equipe e preferências</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              navigateTo('catalog');
              close();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] text-ink-primary hover:bg-white/[0.05]"
          >
            <Palette className="w-4 h-4 text-ink-secondary" />
            <span>Sistema de design EAGLE</span>
          </button>

          <div className="mt-1.5 pt-1.5 border-t border-white/[0.06]">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                close();
                void logout();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] text-status-danger hover:bg-status-danger/10"
            >
              <LogOut className="w-4 h-4" />
              <span>Encerrar sessão</span>
            </button>
          </div>
        </>
      )}
    </DropdownMenu>
  );
}
