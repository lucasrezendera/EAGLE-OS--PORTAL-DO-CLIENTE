import { PRIMARY_NAV_ITEMS } from '../navigation/navConfig';
import { useApprovalsModule, useNavigation } from '../providers';

export function PrimaryNav() {
  const { activeSection, navigateTo } = useNavigation();
  const { counts } = useApprovalsModule();

  return (
    <nav
      aria-label="Navegação principal"
      className="hidden @[1160px]:flex items-center gap-1"
    >
      {PRIMARY_NAV_ITEMS.map((item) => {
        const active = activeSection === item.id;
        // Count strictly reflects items waiting on client decision, NOT agency-side adjustments
        const badgeCount = item.id === 'approvals' ? counts.waitingApproval : 0;

        return (
          <button
            key={item.id}
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => navigateTo(item.id)}
            className={`inline-flex items-center gap-1.5 h-10 px-4 rounded-full text-[13.5px] transition-colors whitespace-nowrap ${
              active
                ? 'bg-contrast text-ink-on-accent font-medium'
                : 'text-ink-secondary hover:text-ink-strong font-normal'
            }`}
          >
            <span>{item.label}</span>
            {badgeCount > 0 && (
              <span
                title="Materiais aguardando sua aprovação"
                className={`text-[11px] font-semibold tabular-nums ${
                  active ? 'text-ink-on-accent/75' : 'text-accent'
                }`}
              >
                {badgeCount}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
