export type LayoutMode = 'navbar' | 'floating_sidebar' | 'dock';

export const DEFAULT_LAYOUT_MODE: LayoutMode = 'navbar';
export const LAYOUT_MODE_STORAGE_KEY = 'eagle_portal_layout_mode_v1';

export interface LayoutModeOption {
  id: LayoutMode;
  label: string;
  shortLabel: string;
  description: string;
}

export const LAYOUT_MODE_OPTIONS: LayoutModeOption[] = [
  {
    id: 'navbar',
    label: 'Barra superior',
    shortLabel: 'Navbar',
    description: 'Navegação horizontal limpa no topo da tela.',
  },
  {
    id: 'floating_sidebar',
    label: 'Sidebar flutuante',
    shortLabel: 'Sidebar',
    description: 'Painel lateral suspenso e recolhível à esquerda.',
  },
  {
    id: 'dock',
    label: 'Dock moderno',
    shortLabel: 'Dock',
    description: 'Barra flutuante inferior com tela livre no topo.',
  },
];

export function isLayoutMode(value: unknown): value is LayoutMode {
  return value === 'navbar' || value === 'floating_sidebar' || value === 'dock';
}

export function parseLayoutMode(value: unknown): LayoutMode {
  return isLayoutMode(value) ? value : DEFAULT_LAYOUT_MODE;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export function loadLayoutMode(storage?: StorageLike | null): LayoutMode {
  try {
    const raw = storage?.getItem(LAYOUT_MODE_STORAGE_KEY);
    return parseLayoutMode(raw);
  } catch {
    return DEFAULT_LAYOUT_MODE;
  }
}

export function saveLayoutMode(mode: LayoutMode, storage?: StorageLike | null): boolean {
  try {
    storage?.setItem(LAYOUT_MODE_STORAGE_KEY, mode);
    return true;
  } catch {
    return false;
  }
}
