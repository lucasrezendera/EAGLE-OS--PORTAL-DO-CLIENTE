import type { NavSection } from '../../shared/types/domain';

export const SECTION_TO_PATH: Record<NavSection, string> = {
  overview: '/',
  projects: '/projetos',
  approvals: '/aprovacoes',
  calendar: '/calendario',
  results: '/resultados',
  conversations: '/conversas',
  financial: '/financeiro',
  files: '/arquivos',
  settings: '/configuracoes',
};

const SEGMENT_TO_SECTION: Record<string, NavSection> = {
  'visao-geral': 'overview',
  overview: 'overview',
  projetos: 'projects',
  projects: 'projects',
  aprovacoes: 'approvals',
  approvals: 'approvals',
  calendario: 'calendar',
  calendar: 'calendar',
  resultados: 'results',
  results: 'results',
  conversas: 'conversations',
  conversations: 'conversations',
  financeiro: 'financial',
  financial: 'financial',
  arquivos: 'files',
  files: 'files',
  configuracoes: 'settings',
  settings: 'settings',
};

export function buildRoutePath(section: NavSection, itemId?: string | null): string {
  const base = SECTION_TO_PATH[section] ?? '/';
  if (!itemId || section === 'overview' || section === 'results' || section === 'settings') {
    return base;
  }
  return `${base}/${encodeURIComponent(itemId)}`;
}

export function parseRoutePath(pathname: string): {
  section: NavSection;
  itemId: string | null;
} {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/') {
    return { section: 'overview', itemId: null };
  }

  const parts = clean.split('/').filter(Boolean);
  const first = parts[0]?.toLowerCase() ?? '';
  const section = SEGMENT_TO_SECTION[first];
  if (!section) {
    return { section: 'overview', itemId: null };
  }

  const rawId = parts[1];
  let itemId: string | null = null;
  if (rawId) {
    try {
      itemId = decodeURIComponent(rawId);
    } catch {
      itemId = rawId;
    }
  }

  return { section, itemId };
}

const SECTIONS_WITH_ITEM_ID = new Set<NavSection>([
  'projects',
  'approvals',
  'calendar',
  'conversations',
  'financial',
  'files',
]);

export const PUBLIC_LEGAL_PATHS = ['/privacidade', '/termos'] as const;

export const APP_ROUTE_PATTERNS: readonly string[] = [
  '/',
  '/login',
  ...PUBLIC_LEGAL_PATHS,
  ...Object.keys(SEGMENT_TO_SECTION).flatMap((segment) => {
    const section = SEGMENT_TO_SECTION[segment];
    if (SECTIONS_WITH_ITEM_ID.has(section)) {
      return [`/${segment}`, `/${segment}/:itemId`];
    }
    return [`/${segment}`];
  }),
];

export function isKnownRoutePath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/' || clean === '/login' || clean === '/privacidade' || clean === '/termos') {
    return true;
  }

  const parts = clean.split('/').filter(Boolean);
  if (parts.length === 0 || parts.length > 2) {
    return false;
  }

  const first = parts[0]?.toLowerCase() ?? '';
  const section = SEGMENT_TO_SECTION[first];
  if (!section) {
    return false;
  }

  if (parts.length === 2 && !SECTIONS_WITH_ITEM_ID.has(section)) {
    return false;
  }

  return true;
}
