import { CalendarClock, CheckCircle2, FileCheck2, Wallet } from 'lucide-react';
import type { FinancialSummaryMetrics } from '../rules';
import { formatCurrencyBRL } from '../../../shared/formatters';
import { Surface } from '../../../shared/ui';

export interface FinancialSummaryProps {
  metrics: FinancialSummaryMetrics;
  openCount: number;
  upcomingAmount: number;
  nfseCount: number;
}

export function FinancialSummary({
  metrics,
  openCount,
  upcomingAmount,
  nfseCount,
}: FinancialSummaryProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <Surface variant="contrast" padding="lg" className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] text-ink-on-accent/65">Em aberto</p>
          <span className="w-8 h-8 rounded-full bg-ink-on-accent/12 text-ink-on-accent flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4" />
          </span>
        </div>
        <p className="text-[30px] font-normal text-ink-on-accent tracking-tight tabular-nums leading-tight">
          {formatCurrencyBRL(metrics.openTotal - upcomingAmount > 0 ? metrics.openTotal - upcomingAmount : metrics.openTotal)}
        </p>
        <p className="text-[12px] text-ink-on-accent/60">
          {openCount} {openCount === 1 ? 'pendente' : 'pendentes'}
        </p>
      </Surface>

      <Surface padding="lg" className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] text-ink-secondary">Próximos vencimentos</p>
          <span className="w-8 h-8 rounded-full bg-elevated text-ink-secondary flex items-center justify-center shrink-0">
            <CalendarClock className="w-4 h-4" />
          </span>
        </div>
        <p className="text-[30px] font-normal text-ink-strong tracking-tight tabular-nums leading-tight">
          {formatCurrencyBRL(upcomingAmount)}
        </p>
        <p className="text-[12px] text-ink-secondary">Programadas</p>
      </Surface>

      <Surface padding="lg" className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] text-ink-secondary">Pagamentos realizados</p>
          <span className="w-8 h-8 rounded-full bg-elevated text-status-success flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </span>
        </div>
        <p className="text-[30px] font-normal text-ink-strong tracking-tight tabular-nums leading-tight">
          {formatCurrencyBRL(metrics.paidTotal)}
        </p>
        <p className="text-[12px] text-ink-secondary">Trimestre</p>
      </Surface>

      <Surface padding="lg" className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] text-ink-secondary">Notas fiscais</p>
          <span className="w-8 h-8 rounded-full bg-elevated text-accent flex items-center justify-center shrink-0">
            <FileCheck2 className="w-4 h-4" />
          </span>
        </div>
        <p className="text-[30px] font-normal text-ink-strong tracking-tight tabular-nums leading-tight">
          {nfseCount}
        </p>
        <p className="text-[12px] text-ink-secondary">NFS-e emitidas</p>
      </Surface>
    </div>
  );
}
