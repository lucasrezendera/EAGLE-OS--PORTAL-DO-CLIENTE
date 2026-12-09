import React from 'react';
import { AlertTriangle, FlaskConical, ShieldAlert } from 'lucide-react';
import { Button } from './Button';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ icon, title, description, actionLabel, onAction }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6 rounded-[24px] bg-surface border border-white/[0.06]">
      {icon && (
        <div className="w-11 h-11 rounded-full bg-elevated flex items-center justify-center text-ink-secondary mb-3.5">
          {icon}
        </div>
      )}
      <h3 className="text-[16px] font-semibold text-ink-strong">{title}</h3>
      <p className="text-[14px] text-ink-secondary mt-1.5 max-w-md leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <div className="mt-5">
          <Button variant="secondary" size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
}

export function SkeletonBlock({ className = 'h-6 w-full' }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-xl bg-white/[0.06] ${className}`} />;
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
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-status-danger/10 border border-status-danger/25"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-4 h-4 text-status-danger shrink-0 mt-0.5" />
        <div>
          <p className="text-[14px] font-semibold text-ink-strong">{title}</p>
          <p className="text-[13px] text-ink-secondary mt-0.5">{description}</p>
        </div>
      </div>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Tentar novamente
        </Button>
      )}
    </div>
  );
}

export function RestrictedNotice({
  title = 'Acesso restrito ao perfil atual',
  description,
}: {
  title?: string;
  description: string;
}) {
  return (
    <div className="flex items-start gap-3 p-4 rounded-2xl bg-elevated border border-white/[0.08]">
      <ShieldAlert className="w-4 h-4 text-ink-secondary shrink-0 mt-0.5" />
      <div>
        <p className="text-[13px] font-semibold text-ink-strong">{title}</p>
        <p className="text-[13px] text-ink-secondary mt-0.5 leading-relaxed">{description}</p>
      </div>
    </div>
  );
}

export function DemoNoticeBadge({
  label = 'Modo demonstração',
  detail,
  className = '',
}: {
  label?: string;
  detail?: string;
  className?: string;
}) {
  return (
    <div
      className={`inline-flex items-start gap-2 text-[12px] text-ink-secondary leading-snug ${className}`}
      title={detail}
    >
      <FlaskConical className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
      <span>
        <strong className="font-medium text-ink-primary">{label}</strong>
        {detail && <span className="text-ink-secondary"> · {detail}</span>}
      </span>
    </div>
  );
}
