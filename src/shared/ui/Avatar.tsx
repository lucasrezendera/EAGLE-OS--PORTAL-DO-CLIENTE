import { getInitials } from '../formatters';

export interface AvatarProps {
  name: string;
  tone?: 'agency' | 'client' | 'neutral';
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

export function Avatar({ name, tone = 'neutral', size = 'sm' }: AvatarProps) {
  const sizeClass =
    size === 'xs'
      ? 'w-6 h-6 text-[10px]'
      : size === 'sm'
        ? 'w-8 h-8 text-[11px]'
        : size === 'lg'
          ? 'w-11 h-11 text-[14px]'
          : 'w-9 h-9 text-[12px]';

  const toneClass =
    tone === 'agency'
      ? 'bg-accent/15 text-accent border border-accent/25'
      : tone === 'client'
        ? 'bg-contrast text-ink-on-accent border border-transparent'
        : 'bg-elevated text-ink-primary border border-white/[0.08]';

  return (
    <span
      title={name}
      className={`inline-flex items-center justify-center rounded-full font-semibold shrink-0 select-none ${sizeClass} ${toneClass}`}
    >
      {getInitials(name)}
    </span>
  );
}
