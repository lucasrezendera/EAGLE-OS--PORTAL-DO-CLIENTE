import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Surface } from '../../../shared/ui';

export interface CollapsibleSectionProps {
  title: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  defaultOpen?: boolean;
  tone?: 'default' | 'warning';
  children: React.ReactNode;
}

export function CollapsibleSection({
  title,
  icon,
  badge,
  defaultOpen = false,
  tone = 'default',
  children,
}: CollapsibleSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <Surface
      padding="none"
      className={
        tone === 'warning'
          ? 'bg-status-warning/[0.05] border-status-warning/25 overflow-hidden'
          : 'overflow-hidden'
      }
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {icon && <span className="shrink-0">{icon}</span>}
          <span className="text-[15px] font-medium text-ink-strong truncate">{title}</span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {badge}
          <ChevronDown
            className={`w-4 h-4 text-ink-secondary transition-transform duration-200 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </div>
      </button>

      {open && <div className="px-5 pb-5 pt-1 border-t border-white/[0.05]">{children}</div>}
    </Surface>
  );
}
