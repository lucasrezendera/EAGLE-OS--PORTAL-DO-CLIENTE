import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-ink-on-accent hover:bg-accent-hover active:opacity-90 font-semibold border border-transparent',
  secondary:
    'bg-elevated text-ink-strong hover:bg-elevated/80 border border-white/[0.08] font-medium',
  outline:
    'bg-transparent text-ink-primary hover:bg-white/[0.05] border border-white/[0.12] font-medium',
  ghost:
    'bg-transparent text-ink-secondary hover:text-ink-strong hover:bg-white/[0.05] border border-transparent font-medium',
  danger:
    'bg-status-danger/15 text-status-danger hover:bg-status-danger/25 border border-status-danger/30 font-semibold',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-9 px-4 text-[13px] gap-1.5 rounded-full',
  md: 'h-10 px-5 text-[14px] gap-2 rounded-full',
  lg: 'h-12 px-6 text-[15px] gap-2.5 rounded-full',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  leftIcon,
  rightIcon,
  fullWidth = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-40 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : leftIcon}
      <span>{children}</span>
      {!loading && rightIcon}
    </button>
  );
}

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: 'ghost' | 'secondary' | 'primary';
  size?: 'sm' | 'md';
  active?: boolean;
}

export function IconButton({
  label,
  variant = 'secondary',
  size = 'md',
  active = false,
  className = '',
  children,
  type = 'button',
  ...props
}: IconButtonProps) {
  const sizeClass = size === 'sm' ? 'w-9 h-9' : 'w-10 h-10';
  const variantClass = active
    ? 'bg-contrast text-ink-on-accent border border-transparent'
    : variant === 'primary'
      ? 'bg-accent text-ink-on-accent hover:bg-accent-hover border border-transparent'
      : variant === 'secondary'
        ? 'bg-elevated text-ink-primary hover:bg-elevated/80 hover:text-ink-strong border border-white/[0.08]'
        : 'bg-transparent text-ink-secondary hover:text-ink-strong hover:bg-white/[0.06] border border-transparent';

  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`inline-flex items-center justify-center rounded-full shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-40 disabled:cursor-not-allowed ${sizeClass} ${variantClass} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
