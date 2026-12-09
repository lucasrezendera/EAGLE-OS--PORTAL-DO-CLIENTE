export interface ProgressBarProps {
  value: number;
  label?: string;
  showValue?: boolean;
  tone?: 'accent' | 'success' | 'warning';
}

export function ProgressBar({
  value,
  label,
  showValue = false,
  tone = 'accent',
}: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, value));
  const fillClass =
    tone === 'success' ? 'bg-status-success' : tone === 'warning' ? 'bg-status-warning' : 'bg-accent';

  return (
    <div className="flex flex-col gap-1.5 w-full">
      {(label || showValue) && (
        <div className="flex items-center justify-between text-[12px]">
          <span className="text-ink-secondary">{label}</span>
          {showValue && <span className="font-semibold text-ink-strong tabular-nums">{clamped}%</span>}
        </div>
      )}
      <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${fillClass}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
