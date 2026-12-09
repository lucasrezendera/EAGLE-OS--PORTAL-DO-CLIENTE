export interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}

export function ToggleSwitch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}: ToggleSwitchProps) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div>
        <div className="text-[14px] font-medium text-ink-strong">{label}</div>
        {description && (
          <p className="text-[13px] text-ink-secondary mt-0.5 leading-relaxed">{description}</p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-40 ${
          checked ? 'bg-accent border-accent' : 'bg-elevated border-white/[0.14]'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full transition-transform mt-[3px] ${
            checked ? 'translate-x-[22px] bg-ink-on-accent' : 'translate-x-[3px] bg-ink-secondary'
          }`}
        />
      </button>
    </div>
  );
}
