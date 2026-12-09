import React from 'react';

export type StatusTone = 'accent' | 'success' | 'warning' | 'danger' | 'neutral';

export interface StatusDescriptor {
  label: string;
  tone: StatusTone;
  icon?: React.ReactNode;
}

const TONE_CLASSES: Record<StatusTone, string> = {
  accent: 'text-accent',
  success: 'text-status-success',
  warning: 'text-status-warning',
  danger: 'text-status-danger',
  neutral: 'text-ink-secondary',
};

const DOT_CLASSES: Record<StatusTone, string> = {
  accent: 'bg-accent',
  success: 'bg-status-success',
  warning: 'bg-status-warning',
  danger: 'bg-status-danger',
  neutral: 'bg-ink-secondary',
};

export interface StatusIndicatorProps {
  descriptor: StatusDescriptor;
  size?: 'sm' | 'md';
  showDot?: boolean;
  className?: string;
}

/**
 * Pure generic status indicator. Domain-specific status dictionaries live inside
 * their own feature modules and pass a normalized `StatusDescriptor` here.
 */
export function StatusIndicator({
  descriptor,
  size = 'sm',
  showDot = false,
  className = '',
}: StatusIndicatorProps) {
  const textSize = size === 'sm' ? 'text-[12px]' : 'text-[13px]';

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap ${textSize} ${TONE_CLASSES[descriptor.tone]} ${className}`}
    >
      {descriptor.icon ? (
        <span className="shrink-0 inline-flex">{descriptor.icon}</span>
      ) : showDot ? (
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${DOT_CLASSES[descriptor.tone]}`} />
      ) : null}
      <span>{descriptor.label}</span>
    </span>
  );
}
