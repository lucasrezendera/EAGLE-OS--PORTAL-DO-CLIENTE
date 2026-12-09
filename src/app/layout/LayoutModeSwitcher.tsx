import { Check, PanelBottom, PanelLeft, PanelTop } from 'lucide-react';
import { DropdownMenu } from '../../shared/ui';
import { LAYOUT_MODE_OPTIONS, type LayoutMode } from '../navigation/layoutMode';
import { useNavigation } from '../providers';

export function LayoutModeIcon({
  mode,
  className = 'w-4 h-4',
}: {
  mode: LayoutMode;
  className?: string;
}) {
  if (mode === 'floating_sidebar') return <PanelLeft className={className} />;
  if (mode === 'dock') return <PanelBottom className={className} />;
  return <PanelTop className={className} />;
}

export function LayoutWireframe({
  mode,
  active,
}: {
  mode: LayoutMode;
  active: boolean;
}) {
  const accentBar = active ? 'bg-accent' : 'bg-white/25';
  const mutedBlock = active ? 'bg-white/[0.12]' : 'bg-white/[0.06]';

  if (mode === 'floating_sidebar') {
    return (
      <div className="w-12 h-8 rounded-lg bg-canvas border border-white/[0.1] p-1 flex gap-1 shrink-0">
        <div className={`w-2.5 h-full rounded-[4px] ${accentBar}`} />
        <div className="flex-1 flex flex-col gap-1">
          <div className={`h-1.5 w-2/3 rounded-full ${mutedBlock}`} />
          <div className={`flex-1 rounded-[4px] ${mutedBlock}`} />
        </div>
      </div>
    );
  }

  if (mode === 'dock') {
    return (
      <div className="w-12 h-8 rounded-lg bg-canvas border border-white/[0.1] p-1 flex flex-col justify-between items-center shrink-0">
        <div className={`w-full flex-1 rounded-[4px] ${mutedBlock}`} />
        <div className={`mt-1 h-1.5 w-7 rounded-full ${accentBar}`} />
      </div>
    );
  }

  return (
    <div className="w-12 h-8 rounded-lg bg-canvas border border-white/[0.1] p-1 flex flex-col gap-1 shrink-0">
      <div className={`h-1.5 w-full rounded-full ${accentBar}`} />
      <div className={`flex-1 rounded-[4px] ${mutedBlock}`} />
    </div>
  );
}

export function LayoutModeSwitcher() {
  const { layoutMode, setLayoutMode } = useNavigation();

  return (
    <DropdownMenu
      align="right"
      widthClass="w-72"
      trigger={({ toggle, ariaProps }) => (
        <button
          type="button"
          onClick={toggle}
          aria-label="Alterar layout"
          title="Modo de layout"
          {...ariaProps}
          className="w-10 h-10 rounded-full border border-white/[0.08] bg-surface/60 hover:bg-elevated inline-flex items-center justify-center text-ink-secondary hover:text-ink-strong transition-colors cursor-pointer"
        >
          <LayoutModeIcon mode={layoutMode} className="w-4 h-4" />
        </button>
      )}
    >
      {({ close }) => (
        <div className="space-y-1.5">
          <div className="px-2.5 pt-1 pb-2 border-b border-white/[0.06]">
            <p className="text-[12px] font-medium text-ink-strong">Layout de navegação</p>
            <p className="text-[11px] text-ink-secondary mt-0.5">
              Escolha como prefere navegar pelo portal.
            </p>
          </div>

          <div className="space-y-1 pt-0.5">
            {LAYOUT_MODE_OPTIONS.map((option) => {
              const active = layoutMode === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => {
                    setLayoutMode(option.id);
                    close();
                  }}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-accent/14 border border-accent/35'
                      : 'border border-transparent hover:bg-white/[0.04]'
                  }`}
                >
                  <LayoutWireframe mode={option.id} active={active} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <p
                        className={`text-[13px] font-medium truncate ${
                          active ? 'text-accent' : 'text-ink-strong'
                        }`}
                      >
                        {option.label}
                      </p>
                      {active && <Check className="w-3.5 h-3.5 text-accent shrink-0" />}
                    </div>
                    <p className="text-[11px] text-ink-secondary leading-snug line-clamp-1 mt-0.5">
                      {option.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </DropdownMenu>
  );
}
