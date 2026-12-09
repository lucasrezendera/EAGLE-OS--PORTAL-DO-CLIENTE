import { Moon, Sun } from 'lucide-react';
import { useNavigation } from '../providers';

export interface ThemeToggleProps {
  compact?: boolean;
  className?: string;
}

export function ThemeToggle({ compact = false, className = '' }: ThemeToggleProps) {
  const { themeMode, toggleThemeMode } = useNavigation();
  const isLight = themeMode === 'light';

  if (compact) {
    return (
      <button
        type="button"
        onClick={toggleThemeMode}
        aria-label={isLight ? 'Mudar para modo escuro' : 'Mudar para modo claro'}
        title={isLight ? 'Mudar para modo escuro' : 'Mudar para modo claro'}
        className={`w-10 h-10 rounded-full border border-white/[0.08] bg-surface/80 hover:bg-elevated inline-flex items-center justify-center text-ink-secondary hover:text-ink-strong transition-colors cursor-pointer ${className}`}
      >
        {isLight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleThemeMode}
      aria-label={isLight ? 'Mudar para modo escuro' : 'Mudar para modo claro'}
      title={isLight ? 'Mudar para modo escuro' : 'Mudar para modo claro'}
      className={`inline-flex items-center gap-2 h-9 px-3.5 rounded-full border border-white/[0.08] bg-surface hover:bg-elevated text-[12.5px] font-medium text-ink-secondary hover:text-ink-strong transition-colors cursor-pointer ${className}`}
    >
      {isLight ? (
        <>
          <Moon className="w-3.5 h-3.5 text-accent" />
          <span>Escuro</span>
        </>
      ) : (
        <>
          <Sun className="w-3.5 h-3.5 text-accent" />
          <span>Claro</span>
        </>
      )}
    </button>
  );
}
