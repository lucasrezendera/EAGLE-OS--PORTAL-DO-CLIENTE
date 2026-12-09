import React, { useId, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { Button, IconButton } from './Button';
import { useFocusTrap } from '../utils/focusTrap';
import { backdropVariants, drawerRightVariants, modalVariants } from '../motion/presets';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  children: React.ReactNode;
  footer?: React.ReactNode;
}

const MODAL_SIZES = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  size = 'md',
  children,
  footer,
}: ModalProps) {
  const titleId = useId();
  const containerRef = useRef<HTMLDivElement>(null);

  useFocusTrap(open, containerRef, onClose);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          variants={backdropVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[var(--surface-backdrop)] backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            ref={containerRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            variants={modalVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className={`w-full ${MODAL_SIZES[size]} max-h-[92vh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-surface border border-white/[0.1] shadow-[var(--shadow-floating)] focus:outline-none overflow-hidden`}
          >
            <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-white/[0.06] shrink-0">
              <div>
                <h2 id={titleId} className="text-[18px] font-semibold text-ink-strong leading-snug">
                  {title}
                </h2>
                {subtitle && <p className="text-[13px] text-ink-secondary mt-1">{subtitle}</p>}
              </div>
              <IconButton label="Fechar janela" variant="ghost" size="sm" onClick={onClose}>
                <X className="w-4 h-4" />
              </IconButton>
            </div>

            <div className="p-6 overflow-y-auto flex-1">{children}</div>

            {footer && (
              <div className="px-6 py-4 border-t border-white/[0.06] bg-canvas/50 flex flex-wrap items-center justify-end gap-2.5 shrink-0">
                {footer}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export interface SideDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  widthClass?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function SideDrawer({
  open,
  onClose,
  title,
  subtitle,
  widthClass = 'max-w-xl',
  children,
  footer,
}: SideDrawerProps) {
  const titleId = useId();
  const containerRef = useRef<HTMLDivElement>(null);

  useFocusTrap(open, containerRef, onClose);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          variants={backdropVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          className="fixed inset-0 z-[60] flex justify-end bg-[var(--surface-backdrop)] backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            ref={containerRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            variants={drawerRightVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className={`w-full ${widthClass} h-full bg-surface border-l border-white/[0.08] flex flex-col shadow-[var(--shadow-floating)] focus:outline-none`}
          >
            <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-white/[0.06] shrink-0">
              <div className="min-w-0">
                <h2 id={titleId} className="text-[18px] font-semibold text-ink-strong truncate">
                  {title}
                </h2>
                {subtitle && <p className="text-[13px] text-ink-secondary mt-0.5 truncate">{subtitle}</p>}
              </div>
              <IconButton label="Fechar painel" variant="ghost" size="sm" onClick={onClose}>
                <X className="w-4 h-4" />
              </IconButton>
            </div>

            <div className="p-6 overflow-y-auto flex-1">{children}</div>

            {footer && (
              <div className="px-6 py-4 border-t border-white/[0.06] bg-canvas/60 flex flex-wrap items-center justify-end gap-2.5 shrink-0">
                {footer}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  loading?: boolean;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  tone = 'primary',
  loading = false,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            size="sm"
            onClick={onConfirm}
            loading={loading}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-[14px] text-ink-primary leading-relaxed">{description}</p>
    </Modal>
  );
}
