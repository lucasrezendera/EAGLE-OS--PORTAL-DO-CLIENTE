export const EAGLE_TOKENS = {
  colors: {
    canvas: '#0F1115',
    surface: '#151922',
    elevated: '#1C2129',
    ice: '#E6E9ED',
    softWhite: '#F2F4F7',
    mist: '#A3AEBA',
    cyan: '#9FDCE6',
    cyanLight: '#C9EEF5',
    semantic: {
      success: '#4ADE80',
      warning: '#FBBF24',
      danger: '#F87171',
      info: '#9FDCE6',
      neutral: '#A3AEBA',
    },
  },
  typography: {
    fontFamily: '"Urbanist", sans-serif',
    monoFamily: '"JetBrains Mono", monospace',
    scale: {
      display: 'clamp(1.75rem, 2.4vw, 2.25rem)',
      title: '1.375rem',
      section: '1.0625rem',
      body: '0.9375rem',
      meta: '0.8125rem',
      micro: '0.75rem',
    },
  },
  radii: {
    sm: '10px',
    md: '14px',
    lg: '20px',
    xl: '24px',
    full: '9999px',
  },
  motion: {
    fast: 0.14,
    normal: 0.2,
    ease: [0.16, 1, 0.3, 1] as const,
  },
  layers: {
    base: 0,
    sticky: 20,
    drawer: 40,
    modal: 50,
    toast: 60,
  },
} as const;

export const MOTION_VARIANTS = {
  fadeIn: {
    initial: { opacity: 0, y: 6 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -4 },
    transition: { duration: EAGLE_TOKENS.motion.normal, ease: EAGLE_TOKENS.motion.ease },
  },
  drawerRight: {
    initial: { x: '100%', opacity: 0.9 },
    animate: { x: 0, opacity: 1 },
    exit: { x: '100%', opacity: 0.9 },
    transition: { duration: 0.22, ease: EAGLE_TOKENS.motion.ease },
  },
  modalScale: {
    initial: { opacity: 0, scale: 0.97, y: 8 },
    animate: { opacity: 1, scale: 1, y: 0 },
    exit: { opacity: 0, scale: 0.98, y: 4 },
    transition: { duration: EAGLE_TOKENS.motion.fast, ease: EAGLE_TOKENS.motion.ease },
  },
};
