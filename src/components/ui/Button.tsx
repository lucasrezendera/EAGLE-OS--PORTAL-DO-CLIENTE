import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'ice';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#9FDCE6] text-[#0F1115] font-semibold hover:bg-[#C9EEF5] active:scale-[0.99] disabled:opacity-45 disabled:hover:bg-[#9FDCE6]',
  ice: 'bg-[#F2F4F7] text-[#0F1115] font-semibold hover:bg-white active:scale-[0.99] disabled:opacity-45',
  secondary:
    'bg-[#1C2129] text-[#E6E9ED] border border-white/[0.08] hover:bg-[#232934] hover:border-white/[0.14] active:scale-[0.99] disabled:opacity-45',
  ghost:
    'bg-transparent text-[#A3AEBA] hover:text-[#F2F4F7] hover:bg-white/[0.05] active:scale-[0.99] disabled:opacity-40',
  danger:
    'bg-red-500/12 text-red-300 border border-red-400/25 hover:bg-red-500/20 hover:text-red-200 active:scale-[0.99] disabled:opacity-45',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-[13px] rounded-[11px] gap-1.5',
  md: 'h-10 px-4 text-[14px] rounded-[12px] gap-2',
  lg: 'h-11 px-5 text-[15px] rounded-[14px] gap-2',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  leftIcon,
  rightIcon,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center whitespace-nowrap shrink-0 transition-all duration-150 select-none ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
      ) : (
        leftIcon && <span className="shrink-0 flex items-center">{leftIcon}</span>
      )}
      <span>{children}</span>
      {!loading && rightIcon && <span className="shrink-0 flex items-center">{rightIcon}</span>}
    </button>
  );
}

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  active?: boolean;
  variant?: 'default' | 'subtle' | 'solid';
  size?: 'sm' | 'md';
}

export function IconButton({
  label,
  active = false,
  variant = 'default',
  size = 'md',
  className = '',
  children,
  type = 'button',
  ...rest
}: IconButtonProps) {
  const sizeClass = size === 'sm' ? 'w-9 h-9' : 'w-10 h-10';
  const styleClass = active
    ? 'bg-[#F2F4F7] text-[#0F1115]'
    : variant === 'solid'
      ? 'bg-[#1C2129] text-[#E6E9ED] border border-white/[0.08] hover:bg-[#242B36]'
      : variant === 'subtle'
        ? 'bg-transparent text-[#A3AEBA] hover:text-[#F2F4F7] hover:bg-white/[0.06]'
        : 'bg-[#151922] text-[#A3AEBA] border border-white/[0.07] hover:text-[#F2F4F7] hover:border-white/[0.14]';

  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`inline-flex items-center justify-center rounded-full shrink-0 transition-all duration-150 disabled:opacity-40 ${sizeClass} ${styleClass} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
