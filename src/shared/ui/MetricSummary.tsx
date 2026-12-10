import React from 'react';

export interface MetricSummaryProps {
  label: string;
  value: string;
  delta?: string;
  deltaPositive?: boolean;
  caption?: string;
  subline?: React.ReactNode;
  accent?: boolean;
  icon?: React.ReactNode;
}

export function MetricSummary({
  label,
  value,
  delta,
  deltaPositive = true,
  caption,
  subline,
  accent = false,
  icon,
}: MetricSummaryProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-[13px] font-medium ${
            accent ? 'text-ink-on-accent/70' : 'text-ink-secondary'
          }`}
        >
          {label}
        </span>
        {icon && (
          <span
            className={`w-8 h-8 rounded-full inline-flex items-center justify-center shrink-0 ${
              accent
                ? 'bg-ink-on-accent/10 text-ink-on-accent'
                : 'bg-elevated text-accent'
            }`}
          >
            {icon}
          </span>
        )}
      </div>
      <div className="flex items-baseline gap-2.5 flex-wrap">
        <span
          className={`text-[28px] sm:text-[32px] font-semibold tracking-tight leading-none tabular-nums ${
            accent ? 'text-ink-on-accent' : 'text-ink-strong'
          }`}
        >
          {value}
        </span>
        {delta && (
          <span
            className={`text-[12px] font-semibold tabular-nums ${
              accent
                ? 'text-ink-on-accent/80'
                : deltaPositive
                  ? 'text-status-success'
                  : 'text-status-danger'
            }`}
          >
            {delta}
          </span>
        )}
      </div>
      {caption && (
        <span
          className={`text-[12px] ${accent ? 'text-ink-on-accent/65' : 'text-ink-secondary'}`}
        >
          {caption}
        </span>
      )}
      {subline && (
        <div
          className={`text-[11px] leading-snug ${
            accent ? 'text-ink-on-accent/70' : 'text-ink-secondary/90'
          }`}
        >
          {subline}
        </div>
      )}
    </div>
  );
}
