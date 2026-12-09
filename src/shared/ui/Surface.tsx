import React from 'react';

export interface SurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'elevated' | 'accent' | 'contrast';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

export function Surface({
  variant = 'default',
  padding = 'md',
  className = '',
  children,
  ...props
}: SurfaceProps) {
  const variantClasses =
    variant === 'accent'
      ? 'bg-accent text-ink-on-accent border border-transparent'
      : variant === 'contrast'
        ? 'bg-contrast text-ink-on-accent border border-transparent'
        : variant === 'elevated'
          ? 'bg-elevated border border-white/[0.07]'
          : 'bg-surface border border-white/[0.06] shadow-[var(--shadow-card)]';

  const padClasses =
    padding === 'none'
      ? ''
      : padding === 'sm'
        ? 'p-4'
        : padding === 'lg'
          ? 'p-6 sm:p-7'
          : 'p-5 sm:p-6';

  return (
    <div className={`rounded-[26px] ${variantClasses} ${padClasses} ${className}`} {...props}>
      {children}
    </div>
  );
}
