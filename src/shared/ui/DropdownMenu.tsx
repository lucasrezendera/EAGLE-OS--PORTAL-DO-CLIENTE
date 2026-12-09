import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { FAST_TRANSITION } from '../motion/presets';
import {
  computeFloatingPosition,
  estimateWidthFromClass,
  type FloatingPositionResult,
} from '../utils/floatingPosition';

export interface DropdownMenuProps {
  trigger: (props: {
    open: boolean;
    toggle: () => void;
    ariaProps: { 'aria-expanded': boolean; 'aria-haspopup': 'menu' };
  }) => React.ReactNode;
  children: (helpers: { close: () => void }) => React.ReactNode;
  align?: 'left' | 'right';
  widthClass?: string;
}

export function DropdownMenu({
  trigger,
  children,
  align = 'right',
  widthClass = 'w-64',
}: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<FloatingPositionResult | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const updatePosition = useCallback(() => {
    const anchor = rootRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const measuredWidth = menuRef.current?.offsetWidth || estimateWidthFromClass(widthClass, 256);
    const measuredHeight = menuRef.current?.offsetHeight || 280;

    setPosition(
      computeFloatingPosition({
        trigger: rect,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        menuWidth: measuredWidth,
        preferredHeight: Math.min(420, Math.max(160, measuredHeight)),
        align,
        offset: 8,
        viewportPadding: 10,
      }),
    );
  }, [align, widthClass]);

  const close = useCallback(() => {
    setOpen(false);
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const rafId = window.requestAnimationFrame(updatePosition);
    return () => window.cancelAnimationFrame(rafId);
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      }
    };

    const handleReposition = (event?: Event) => {
      if (event?.type === 'scroll' && menuRef.current?.contains(event.target as Node)) {
        return;
      }
      updatePosition();
    };

    document.addEventListener('mousedown', handleClickOutside, true);
    document.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, updatePosition]);

  const portalMenu =
    typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {open && position && (
              <motion.div
                ref={menuRef}
                role="menu"
                data-portal-floating="true"
                initial={{
                  opacity: 0,
                  y: position.placement === 'bottom' ? -5 : 5,
                  scale: 0.98,
                }}
                animate={{ opacity: 1, y: 0, scale: 1, transition: FAST_TRANSITION }}
                exit={{
                  opacity: 0,
                  y: position.placement === 'bottom' ? -4 : 4,
                  scale: 0.98,
                  transition: FAST_TRANSITION,
                }}
                style={{
                  position: 'fixed',
                  left: position.left,
                  top: position.top,
                  bottom: position.bottom,
                  maxHeight: position.maxHeight,
                  zIndex: 120,
                }}
                className={`${widthClass} max-w-[calc(100vw-20px)] overflow-y-auto rounded-2xl bg-surface/98 backdrop-blur-xl border border-white/[0.12] shadow-[var(--shadow-floating)] p-2`}
              >
                {children({ close })}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )
      : null;

  return (
    <div ref={rootRef} className="relative">
      {trigger({
        open,
        toggle: () => setOpen((prev) => !prev),
        ariaProps: {
          'aria-expanded': open,
          'aria-haspopup': 'menu',
        },
      })}
      {portalMenu}
    </div>
  );
}
