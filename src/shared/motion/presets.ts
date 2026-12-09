import type { Transition, Variants } from 'motion/react';

export const EAGLE_EASE = [0.22, 1, 0.36, 1] as const;

export const FAST_TRANSITION: Transition = {
  duration: 0.16,
  ease: EAGLE_EASE,
};

export const NORMAL_TRANSITION: Transition = {
  duration: 0.22,
  ease: EAGLE_EASE,
};

export const pageTransitionVariants: Variants = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: NORMAL_TRANSITION },
  exit: { opacity: 0, y: -4, transition: FAST_TRANSITION },
};

export const backdropVariants: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: FAST_TRANSITION },
  exit: { opacity: 0, transition: FAST_TRANSITION },
};

export const modalVariants: Variants = {
  initial: { opacity: 0, scale: 0.97, y: 8 },
  animate: { opacity: 1, scale: 1, y: 0, transition: NORMAL_TRANSITION },
  exit: { opacity: 0, scale: 0.98, y: 4, transition: FAST_TRANSITION },
};

export const drawerRightVariants: Variants = {
  initial: { opacity: 0.6, x: 36 },
  animate: { opacity: 1, x: 0, transition: NORMAL_TRANSITION },
  exit: { opacity: 0.4, x: 36, transition: FAST_TRANSITION },
};

export const toastVariants: Variants = {
  initial: { opacity: 0, y: 12, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1, transition: FAST_TRANSITION },
  exit: { opacity: 0, y: 8, scale: 0.98, transition: FAST_TRANSITION },
};
