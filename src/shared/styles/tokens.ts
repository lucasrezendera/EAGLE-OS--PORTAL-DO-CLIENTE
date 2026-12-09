/**
 * EAGLE OS Semantic Visual Tokens
 * Every token references the CSS custom properties defined in `tokens.css`
 * so updating a global CSS variable propagates across all components.
 */

export interface TokenSwatch {
  name: string;
  cssVar: string;
  hexReference: string;
  usage: string;
}

export const EAGLE_TOKEN_SWATCHES: TokenSwatch[] = [
  {
    name: 'Surface Canvas',
    cssVar: '--surface-canvas',
    hexReference: '#0F1115',
    usage: 'Fundo principal da aplicação',
  },
  {
    name: 'Surface Primary',
    cssVar: '--surface-primary',
    hexReference: '#151922',
    usage: 'Cartões, painéis e cabeçalho',
  },
  {
    name: 'Surface Elevated',
    cssVar: '--surface-elevated',
    hexReference: '#1C2129',
    usage: 'Campos, seletores e superfícies elevadas',
  },
  {
    name: 'Ink Strong',
    cssVar: '--ink-strong',
    hexReference: '#F2F4F7',
    usage: 'Títulos e valores numéricos de destaque',
  },
  {
    name: 'Ink Primary',
    cssVar: '--ink-primary',
    hexReference: '#E6E9ED',
    usage: 'Texto principal e ícones ativos',
  },
  {
    name: 'Ink Secondary',
    cssVar: '--ink-secondary',
    hexReference: '#A3AEBA',
    usage: 'Rótulos, metadados e legendas',
  },
  {
    name: 'Accent Primary',
    cssVar: '--accent-primary',
    hexReference: '#9FDCE6',
    usage: 'Ações principais, foco e destaques de marca',
  },
  {
    name: 'Accent Hover',
    cssVar: '--accent-hover',
    hexReference: '#C9EEF5',
    usage: 'Hover em ações primárias',
  },
];

export const EAGLE_LAYERS = {
  sticky: 'var(--layer-sticky)',
  dropdown: 'var(--layer-dropdown)',
  drawer: 'var(--layer-drawer)',
  modal: 'var(--layer-modal)',
  toast: 'var(--layer-toast)',
} as const;

export const EAGLE_RADII = {
  control: 'var(--radius-control)',
  card: 'var(--radius-card)',
  hero: 'var(--radius-hero)',
  pill: 'var(--radius-pill)',
} as const;
