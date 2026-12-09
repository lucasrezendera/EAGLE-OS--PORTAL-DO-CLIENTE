import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { toastVariants } from '../motion/presets';

export interface ToastItem {
  id: string;
  tone: 'success' | 'info' | 'warning' | 'error';
  title: string;
  description?: string;
}

export function ToastHost({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="fixed top-20 right-4 sm:right-6 z-[140] flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
    >
      <AnimatePresence>
        {toasts.map((toast) => {
          const borderColor =
            toast.tone === 'success'
              ? 'border-status-success/35'
              : toast.tone === 'error'
                ? 'border-status-danger/40'
                : toast.tone === 'warning'
                  ? 'border-status-warning/35'
                  : 'border-accent/35';

          const Icon =
            toast.tone === 'success'
              ? CheckCircle2
              : toast.tone === 'error' || toast.tone === 'warning'
                ? AlertTriangle
                : Info;

          const iconColor =
            toast.tone === 'success'
              ? 'text-status-success'
              : toast.tone === 'error'
                ? 'text-status-danger'
                : toast.tone === 'warning'
                  ? 'text-status-warning'
                  : 'text-accent';

          return (
            <motion.div
              key={toast.id}
              variants={toastVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              className={`pointer-events-auto flex items-start gap-3 p-4 rounded-2xl bg-surface/95 backdrop-blur-md border ${borderColor} shadow-2xl`}
            >
              <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-semibold text-ink-strong leading-snug">{toast.title}</p>
                {toast.description && (
                  <p className="text-[12px] text-ink-secondary mt-0.5 leading-relaxed">
                    {toast.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="Dispensar aviso"
                onClick={() => onDismiss(toast.id)}
                className="text-ink-secondary hover:text-ink-strong p-0.5 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
