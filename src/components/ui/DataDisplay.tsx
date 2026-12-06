import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  PauseCircle,
  RefreshCw,
  CalendarClock,
  Globe,
  FileText,
  X,
} from 'lucide-react';
import { Button } from './Button';
import { ToastMessage } from '../../types/portal';

export function Avatar({
  initials,
  name,
  size = 'md',
  tone = 'default',
}: {
  initials: string;
  name?: string;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'default' | 'cyan' | 'ice';
}) {
  const sizeClass =
    size === 'sm'
      ? 'w-7 h-7 text-[11px]'
      : size === 'lg'
        ? 'w-11 h-11 text-[14px]'
        : 'w-9 h-9 text-[12px]';
  const toneClass =
    tone === 'cyan'
      ? 'bg-[#9FDCE6]/18 text-[#C9EEF5] border border-[#9FDCE6]/30'
      : tone === 'ice'
        ? 'bg-[#F2F4F7] text-[#0F1115]'
        : 'bg-[#1C2129] text-[#E6E9ED] border border-white/[0.08]';

  return (
    <span
      title={name}
      aria-label={name}
      className={`inline-flex items-center justify-center rounded-full font-semibold shrink-0 select-none ${sizeClass} ${toneClass}`}
    >
      {initials}
    </span>
  );
}

export type SemanticStatusKind =
  | 'waiting_approval'
  | 'waiting_client'
  | 'adjustment_requested'
  | 'in_production'
  | 'in_review'
  | 'approved'
  | 'scheduled'
  | 'published'
  | 'completed'
  | 'paused'
  | 'open'
  | 'upcoming'
  | 'overdue'
  | 'awaiting_confirmation'
  | 'paid'
  | 'received'
  | 'in_progress'
  | 'waiting_alignment'
  | 'resolved';

const STATUS_META: Record<
  SemanticStatusKind,
  { label: string; colorClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  waiting_approval: { label: 'Aguardando aprovação', colorClass: 'text-[#9FDCE6]', Icon: Clock },
  waiting_client: { label: 'Aguardando cliente', colorClass: 'text-[#9FDCE6]', Icon: Clock },
  adjustment_requested: { label: 'Ajuste solicitado', colorClass: 'text-amber-300', Icon: AlertTriangle },
  in_production: { label: 'Em produção', colorClass: 'text-[#A3AEBA]', Icon: FileText },
  in_review: { label: 'Em revisão interna', colorClass: 'text-[#C9EEF5]', Icon: Clock },
  approved: { label: 'Aprovada (aguardando agenda)', colorClass: 'text-emerald-300', Icon: CheckCircle2 },
  scheduled: { label: 'Agendada', colorClass: 'text-[#9FDCE6]', Icon: CalendarClock },
  published: { label: 'Publicada', colorClass: 'text-emerald-300', Icon: Globe },
  completed: { label: 'Concluído', colorClass: 'text-emerald-300', Icon: CheckCircle2 },
  paused: { label: 'Pausado', colorClass: 'text-[#A3AEBA]', Icon: PauseCircle },
  open: { label: 'Em aberto', colorClass: 'text-[#9FDCE6]', Icon: Clock },
  upcoming: { label: 'Próxima', colorClass: 'text-[#A3AEBA]', Icon: CalendarClock },
  overdue: { label: 'Vencida', colorClass: 'text-red-300', Icon: AlertCircle },
  awaiting_confirmation: { label: 'Aguardando confirmação', colorClass: 'text-amber-300', Icon: Clock },
  paid: { label: 'Paga', colorClass: 'text-emerald-300', Icon: CheckCircle2 },
  received: { label: 'Recebida', colorClass: 'text-[#9FDCE6]', Icon: CheckCircle2 },
  in_progress: { label: 'Em andamento', colorClass: 'text-[#C9EEF5]', Icon: Clock },
  waiting_alignment: { label: 'Alinhamento de escopo', colorClass: 'text-amber-300', Icon: AlertTriangle },
  resolved: { label: 'Registrado', colorClass: 'text-emerald-300', Icon: CheckCircle2 },
};

/**
 * Clean zero-pill semantic status text with icon + explicit text (never color alone, never candy pill).
 */
export function StatusLabel({
  status,
  short = false,
  className = '',
}: {
  status: SemanticStatusKind;
  short?: boolean;
  className?: string;
}) {
  const meta = STATUS_META[status];
  const Icon = meta.Icon;
  const label = short && status === 'approved' ? 'Aprovada' : meta.label;
  return (
    <span className={`inline-flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap ${meta.colorClass} ${className}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function ProgressBar({
  value,
  max = 100,
  label,
  tone = 'cyan',
}: {
  value: number;
  max?: number;
  label?: string;
  tone?: 'cyan' | 'success' | 'warning';
}) {
  const percent = Math.max(0, Math.min(100, (value / max) * 100));
  const fillClass =
    tone === 'success' ? 'bg-emerald-300' : tone === 'warning' ? 'bg-amber-300' : 'bg-[#9FDCE6]';

  return (
    <div className="w-full">
      {label && (
        <div className="flex items-center justify-between text-[12px] text-[#A3AEBA] mb-1.5">
          <span>{label}</span>
          <span className="tabular-nums font-medium text-[#E6E9ED]">{Math.round(percent)}%</span>
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={Math.round(percent)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? 'Progresso'}
        className="w-full h-1.5 rounded-full bg-white/[0.08] overflow-hidden"
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${fillClass}`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

export function Surface({
  children,
  className = '',
  elevated = false,
}: {
  children: React.ReactNode;
  className?: string;
  elevated?: boolean;
}) {
  return (
    <div
      className={`rounded-[20px] border border-white/[0.06] ${
        elevated ? 'bg-[#1C2129]' : 'bg-[#151922]'
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function MetricSummary({
  label,
  value,
  helper,
  delta,
  featured = false,
}: {
  label: string;
  value: string;
  helper?: string;
  delta?: { text: string; positive?: boolean };
  featured?: boolean;
}) {
  return (
    <div
      className={`p-5 rounded-[20px] flex flex-col justify-between gap-3 ${
        featured
          ? 'bg-[#E6E9ED] text-[#0F1115]'
          : 'bg-[#151922] border border-white/[0.06] text-[#F2F4F7]'
      }`}
    >
      <span className={`text-[13px] font-medium ${featured ? 'text-[#0F1115]/70' : 'text-[#A3AEBA]'}`}>
        {label}
      </span>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[28px] font-semibold tracking-tight tabular-nums leading-none">
          {value}
        </span>
        {delta && (
          <span
            className={`text-[13px] font-semibold tabular-nums ${
              featured
                ? 'text-[#0F1115]/80'
                : delta.positive
                  ? 'text-emerald-300'
                  : 'text-amber-300'
            }`}
          >
            {delta.text}
          </span>
        )}
      </div>
      {helper && (
        <span className={`text-[12px] ${featured ? 'text-[#0F1115]/65' : 'text-[#A3AEBA]'}`}>
          {helper}
        </span>
      )}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="py-14 px-6 rounded-[20px] bg-[#151922] border border-white/[0.06] flex flex-col items-center text-center max-w-xl mx-auto">
      <div className="w-12 h-12 rounded-2xl bg-[#1C2129] border border-white/[0.08] flex items-center justify-center text-[#9FDCE6] mb-4">
        {icon}
      </div>
      <h3 className="text-[17px] font-semibold text-[#F2F4F7]">{title}</h3>
      <p className="text-[14px] text-[#A3AEBA] mt-1.5 max-w-md leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <Button variant="primary" size="md" className="mt-5" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function SkeletonBlock({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Carregando conteúdo" className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-16 rounded-[16px] bg-[#151922] border border-white/[0.05] p-4 flex items-center justify-between gap-4 animate-pulse"
        >
          <div className="space-y-2 flex-1">
            <div className="h-3.5 w-1/3 rounded bg-white/[0.08]" />
            <div className="h-2.5 w-1/2 rounded bg-white/[0.05]" />
          </div>
          <div className="h-6 w-24 rounded bg-white/[0.06]" />
        </div>
      ))}
    </div>
  );
}

export function ErrorBanner({
  title,
  description,
  onRetry,
}: {
  title: string;
  description: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="p-5 rounded-[18px] bg-red-500/8 border border-red-400/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-red-300 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <h4 className="text-[15px] font-semibold text-red-100">{title}</h4>
          <p className="text-[13px] text-red-200/80 mt-0.5 leading-relaxed">{description}</p>
        </div>
      </div>
      {onRetry && (
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          onClick={onRetry}
        >
          Tentar novamente
        </Button>
      )}
    </div>
  );
}

export function RestrictedNotice({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="p-8 rounded-[20px] bg-[#151922] border border-white/[0.08] flex flex-col items-center text-center max-w-xl mx-auto">
      <div className="w-12 h-12 rounded-2xl bg-[#1C2129] border border-white/[0.08] flex items-center justify-center text-[#A3AEBA] mb-4">
        <Lock className="w-5 h-5" aria-hidden="true" />
      </div>
      <h3 className="text-[17px] font-semibold text-[#F2F4F7]">{title}</h3>
      <p className="text-[14px] text-[#A3AEBA] mt-1.5 leading-relaxed max-w-md">{description}</p>
      {actionLabel && onAction && (
        <Button variant="secondary" size="sm" className="mt-5" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function MediaFrame({
  src,
  alt,
  fallbackTitle,
  className = '',
}: {
  src?: string;
  alt: string;
  fallbackTitle: string;
  className?: string;
}) {
  const [failed, setFailed] = React.useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#1C2129] to-[#151922] text-[#A3AEBA] ${className}`}
      >
        <FileText className="w-7 h-7 text-[#9FDCE6]/70 mb-2" aria-hidden="true" />
        <span className="text-[13px] font-medium text-[#E6E9ED]">{fallbackTitle}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div
      aria-live="polite"
      className="fixed top-20 right-5 z-60 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2.5rem)]"
    >
      {toasts.map((toast) => {
        const iconColor =
          toast.tone === 'success'
            ? 'text-emerald-300'
            : toast.tone === 'error'
              ? 'text-red-300'
              : toast.tone === 'warning'
                ? 'text-amber-300'
                : 'text-[#9FDCE6]';
        return (
          <div
            key={toast.id}
            role="status"
            className="eagle-glass rounded-[16px] border border-white/[0.1] p-4 shadow-2xl flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              {toast.tone === 'error' ? (
                <AlertCircle className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
              ) : toast.tone === 'warning' ? (
                <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
              ) : (
                <CheckCircle2 className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
              )}
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-[#F2F4F7] leading-snug">{toast.title}</p>
                {toast.description && (
                  <p className="text-[13px] text-[#A3AEBA] mt-0.5 leading-snug">{toast.description}</p>
                )}
              </div>
            </div>
            <button
              type="button"
              aria-label="Fechar aviso"
              onClick={() => onDismiss(toast.id)}
              className="text-[#A3AEBA] hover:text-[#F2F4F7] p-1 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
