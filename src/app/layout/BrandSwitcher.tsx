import { useState } from 'react';
import { Check, ChevronDown, Plus } from 'lucide-react';
import { DropdownMenu } from '../../shared/ui';
import { BrandFormModal } from '../../modules/clients/BrandFormModal';
import { useSession } from '../providers';

export function BrandSwitcher() {
  const { activeBrand, accessibleBrands, switchBrand } = useSession();
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <>
      <DropdownMenu
        align="left"
        widthClass="w-72"
        trigger={({ toggle, ariaProps }) => (
          <button
            type="button"
            onClick={toggle}
            {...ariaProps}
            className="hidden sm:inline-flex items-center gap-1.5 h-9 px-2 rounded-full text-[13.5px] font-normal text-ink-primary hover:text-ink-strong transition-colors"
          >
            <span className="max-w-[160px] truncate">{activeBrand.name}</span>
            <ChevronDown className="w-3.5 h-3.5 text-ink-secondary shrink-0" />
          </button>
        )}
      >
        {({ close }) => (
          <>
            <p className="text-[11px] font-medium text-ink-secondary px-3 py-1.5">
              Alternar conta / marca
            </p>
            {accessibleBrands.map((brand) => {
              const active = brand.id === activeBrand.id;
              return (
                <button
                  key={brand.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    switchBrand(brand.id);
                    close();
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                    active ? 'bg-elevated' : 'hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-ink-strong truncate">
                      {brand.name}
                    </div>
                    <div className="text-[11px] text-ink-secondary truncate">{brand.planName}</div>
                  </div>
                  {active && <Check className="w-4 h-4 text-accent shrink-0" />}
                </button>
              );
            })}
            <div className="mt-1.5 pt-1.5 border-t border-white/[0.06]">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  close();
                  setModalOpen(true);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-[13px] font-medium text-accent hover:bg-accent/10 transition-colors"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Nova marca / workspace</span>
              </button>
            </div>
          </>
        )}
      </DropdownMenu>

      <BrandFormModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </>
  );
}
