export type ThemeMode = 'dark' | 'light';

export const THEME_MODE_STORAGE_KEY = 'eagle_os_theme_mode';
export const DEFAULT_THEME_MODE: ThemeMode = 'dark';

export interface ThemeModeOption {
  id: ThemeMode;
  label: string;
  shortLabel: string;
  description: string;
}

export const THEME_MODE_OPTIONS: ThemeModeOption[] = [
  {
    id: 'dark',
    label: 'Modo escuro',
    shortLabel: 'Escuro',
    description: 'Superfícies grafite profundo com realce ciano EAGLE para foco criativo.',
  },
  {
    id: 'light',
    label: 'Modo claro',
    shortLabel: 'Claro',
    description: 'Galeria branca de alto contraste com detalhes em obsidiana e teal EAGLE.',
  },
];

export interface ThemeStorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'dark' || value === 'light';
}

export function parseThemeMode(raw: string | null | undefined): ThemeMode {
  return isThemeMode(raw) ? raw : DEFAULT_THEME_MODE;
}

export function loadThemeMode(storage?: ThemeStorageAdapter | null): ThemeMode {
  if (!storage) return DEFAULT_THEME_MODE;
  try {
    return parseThemeMode(storage.getItem(THEME_MODE_STORAGE_KEY));
  } catch {
    return DEFAULT_THEME_MODE;
  }
}

export function saveThemeMode(mode: ThemeMode, storage?: ThemeStorageAdapter | null): void {
  if (!storage) return;
  try {
    storage.setItem(THEME_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

export function applyThemeToDocument(mode: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = mode;
  root.classList.toggle('dark', mode === 'dark');
  root.classList.toggle('light', mode === 'light');
}
