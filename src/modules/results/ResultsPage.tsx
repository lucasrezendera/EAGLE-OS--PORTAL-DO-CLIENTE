import { useState } from 'react';
import {
  Activity,
  BarChart3,
  CircleDollarSign,
  Compass,
  Download,
  Eye,
  FileBarChart2,
  Flag,
  Info,
  Pencil,
  Plus,
  Target,
  TrendingUp,
} from 'lucide-react';
import type { ChannelResult, MonthlyReportRecord } from '../../shared/types/domain';
import {
  formatCurrencyBRL,
  formatDateFull,
  formatFileSize,
  formatNumberBR,
  formatPercent,
} from '../../shared/formatters';
import {
  Button,
  DataTable,
  EmptyState,
  MetricSummary,
  PerformanceChart,
  ProgressBar,
  SegmentedControl,
  Surface,
  type TableColumn,
} from '../../shared/ui';
import { usePortalServices, useResultsModule, useSession } from '../../app/providers';
import { ResultsEditorModal } from './components/ResultsEditorModal';
import { NewReportModal } from './components/NewReportModal';

export function ResultsPage() {
  const { activeBrand } = useSession();
  const { results, saveResults, addMonthlyReport } = useResultsModule();
  const { clock, exportDocument } = usePortalServices();

  const [metric, setMetric] = useState<'leads' | 'reach'>('leads');
  const [originFilter, setOriginFilter] = useState<'all' | 'paid' | 'organic'>('all');
  const [editorOpen, setEditorOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const channels = (results?.channels ?? []).filter((ch) =>
    originFilter === 'all' ? true : ch.origin === originFilter,
  );

  const columns: TableColumn<ChannelResult>[] = [
    {
      key: 'channel',
      label: 'Canal',
      sortable: true,
      sortValue: (row) => row.channel,
      render: (row) => (
        <div>
          <p className="font-semibold text-ink-strong">{row.channel}</p>
          <p className="text-[12px] text-ink-secondary">
            {row.origin === 'paid' ? 'Mídia paga' : 'Orgânico'}
          </p>
        </div>
      ),
    },
    {
      key: 'impressions',
      label: 'Alcance / Imp.',
      align: 'right',
      sortable: true,
      sortValue: (row) => row.impressions,
      render: (row) => <span className="tabular-nums">{formatNumberBR(row.impressions)}</span>,
    },
    {
      key: 'leads',
      label: 'Leads',
      align: 'right',
      sortable: true,
      sortValue: (row) => row.leads,
      render: (row) => (
        <span className="font-semibold text-accent tabular-nums">{formatNumberBR(row.leads)}</span>
      ),
    },
    {
      key: 'conversion',
      label: 'Conversão',
      align: 'right',
      sortable: true,
      sortValue: (row) => row.conversionRate,
      render: (row) => <span className="tabular-nums">{formatPercent(row.conversionRate)}</span>,
    },
    {
      key: 'investment',
      label: 'Investimento',
      align: 'right',
      sortable: true,
      sortValue: (row) => row.investment ?? 0,
      render: (row) => (
        <span className="tabular-nums">
          {row.investment ? formatCurrencyBRL(row.investment) : '—'}
        </span>
      ),
    },
    {
      key: 'delta',
      label: 'Variação',
      align: 'right',
      sortable: true,
      sortValue: (row) => row.deltaPercent,
      render: (row) => (
        <span
          className={`font-semibold tabular-nums ${
            row.deltaPercent >= 0 ? 'text-status-success' : 'text-status-danger'
          }`}
        >
          {formatPercent(row.deltaPercent, true)}
        </span>
      ),
    },
  ];

  const handleDownloadReport = (report: MonthlyReportRecord) => {
    exportDocument(
      `Relatorio_${activeBrand.id}_${report.id}.txt`,
      [
        `Marca: ${activeBrand.name}`,
        `Período: ${report.periodLabel}`,
        `Fechado em: ${formatDateFull(report.closedAt)}`,
        `Resumo: ${report.summary}`,
        `Destaques: ${report.highlights.join(' | ')}`,
      ].join('\n'),
      'Relatório mensal',
    );
  };

  if (!results) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-[32px] sm:text-[38px] font-light text-ink-strong tracking-tight leading-none">
            Resultados e relatórios
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setReportOpen(true)}
              leftIcon={<Plus className="w-4 h-4" />}
            >
              Novo relatório
            </Button>
            <Button
              size="sm"
              onClick={() => setEditorOpen(true)}
              leftIcon={<Pencil className="w-3.5 h-3.5" />}
            >
              Configurar indicadores
            </Button>
          </div>
        </div>

        <Surface padding="lg">
          <EmptyState
            icon={<BarChart3 className="w-5 h-5" />}
            title="Nenhum indicador registrado ainda"
            description={`Configure os primeiros KPIs, metas do ciclo e relatórios mensais de ${activeBrand.name} para acompanhar a evolução em tempo real.`}
            actionLabel="Configurar indicadores"
            onAction={() => setEditorOpen(true)}
          />
        </Surface>

        <ResultsEditorModal
          open={editorOpen}
          brandName={activeBrand.name}
          initialResults={null}
          onClose={() => setEditorOpen(false)}
          onSave={saveResults}
        />

        <NewReportModal
          open={reportOpen}
          brandName={activeBrand.name}
          todayIso={clock.todayIso()}
          onClose={() => setReportOpen(false)}
          onSubmit={addMonthlyReport}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[32px] sm:text-[38px] font-light text-ink-strong tracking-tight leading-none">
          Resultados e relatórios
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setReportOpen(true)}
            leftIcon={<Plus className="w-4 h-4" />}
          >
            Novo relatório
          </Button>
          <Button
            size="sm"
            onClick={() => setEditorOpen(true)}
            leftIcon={<Pencil className="w-3.5 h-3.5" />}
          >
            Editar indicadores
          </Button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <Surface variant="accent" padding="lg">
          <MetricSummary
            accent
            icon={<Target className="w-4 h-4" />}
            label="Leads qualificados"
            value={formatNumberBR(results.kpis.qualifiedLeads.value)}
            delta={formatPercent(results.kpis.qualifiedLeads.delta, true)}
            caption={`Meta mensal: ${formatNumberBR(results.kpis.qualifiedLeads.target)}`}
          />
        </Surface>
        <Surface padding="lg">
          <MetricSummary
            icon={<Eye className="w-4 h-4" />}
            label="Alcance orgânico"
            value={formatNumberBR(results.kpis.organicReach.value)}
            delta={formatPercent(results.kpis.organicReach.delta, true)}
            caption="Contas alcançadas sem mídia"
          />
        </Surface>
        <Surface padding="lg">
          <MetricSummary
            icon={<TrendingUp className="w-4 h-4" />}
            label="Investimento em mídia"
            value={formatCurrencyBRL(results.kpis.paidInvestment.value)}
            delta={`ROAS ${results.kpis.paidInvestment.roas.toFixed(1).replace('.', ',')}x`}
            caption="Meta Ads + Google"
          />
        </Surface>
        <Surface padding="lg">
          <MetricSummary
            icon={<CircleDollarSign className="w-4 h-4" />}
            label="CPL médio"
            value={formatCurrencyBRL(results.kpis.avgCpl.value)}
            delta={formatPercent(results.kpis.avgCpl.delta, true)}
            deltaPositive={results.kpis.avgCpl.delta <= 0}
            caption="Custo por lead qualificado"
          />
        </Surface>
      </div>

      {/* Chart + Agency Analysis */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Surface padding="lg" className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[17px] font-semibold text-ink-strong inline-flex items-center gap-2">
              <Activity className="w-4 h-4 text-accent" />
              <span>Evolução mensal</span>
            </h2>
            <SegmentedControl
              ariaLabel="Métrica do gráfico"
              value={metric}
              onChange={setMetric}
              options={[
                { value: 'leads', label: 'Leads', icon: <Target className="w-3.5 h-3.5" /> },
                { value: 'reach', label: 'Alcance total', icon: <Eye className="w-3.5 h-3.5" /> },
              ]}
            />
          </div>
          {results.timeline.length > 0 ? (
            <PerformanceChart data={results.timeline} metric={metric} showComparison />
          ) : (
            <p className="text-[13px] text-ink-secondary py-10 text-center">
              Adicione pontos mensais em "Editar indicadores" para visualizar o gráfico evolutivo.
            </p>
          )}
        </Surface>

        <Surface padding="lg" className="lg:col-span-4 space-y-4">
          <h2 className="text-[17px] font-semibold text-ink-strong inline-flex items-center gap-2">
            <Compass className="w-4 h-4 text-accent" />
            <span>Leitura da equipe EAGLE</span>
          </h2>
          <p className="text-[13px] text-ink-primary leading-relaxed">
            {results.agencyAnalysis.summary}
          </p>
          {results.agencyAnalysis.nextActions.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-white/[0.06]">
              <p className="text-[12px] font-semibold text-accent">Próximos passos</p>
              <ul className="space-y-1.5 text-[13px] text-ink-secondary">
                {results.agencyAnalysis.nextActions.map((act) => (
                  <li key={act}>• {act}</li>
                ))}
              </ul>
            </div>
          )}
        </Surface>
      </div>

      {/* Channel Breakdown Table */}
      <Surface padding="none" className="overflow-hidden">
        <div className="p-5 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[17px] font-semibold text-ink-strong inline-flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-accent" />
            <span>Desempenho por canal</span>
          </h2>
          <SegmentedControl
            ariaLabel="Filtrar origem dos canais"
            value={originFilter}
            onChange={setOriginFilter}
            options={[
              { value: 'all', label: 'Todos' },
              { value: 'paid', label: 'Mídia paga' },
              { value: 'organic', label: 'Orgânico' },
            ]}
          />
        </div>
        <DataTable
          rows={channels}
          columns={columns}
          rowKey={(row) => row.id}
          caption="Desempenho por canal"
          emptyState={
            <div className="p-6 text-center text-[13px] text-ink-secondary">
              Nenhum canal cadastrado neste filtro.
            </div>
          }
        />
      </Surface>

      {/* Goals & Monthly Closed Reports */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Surface padding="lg" className="space-y-4">
          <h2 className="text-[17px] font-semibold text-ink-strong inline-flex items-center gap-2">
            <Flag className="w-4 h-4 text-accent" />
            <span>Metas do ciclo</span>
          </h2>
          {results.goals.length === 0 ? (
            <p className="text-[13px] text-ink-secondary">
              Nenhuma meta configurada. Clique em "Editar indicadores" para definir metas do ciclo.
            </p>
          ) : (
            <div className="space-y-4">
              {results.goals.map((goal) => {
                const pct = Math.min(
                  100,
                  Math.round((goal.current / Math.max(goal.target, 1)) * 100),
                );
                return (
                  <ProgressBar
                    key={goal.id}
                    label={`${goal.label} (${formatNumberBR(goal.current)} / ${formatNumberBR(goal.target)} ${goal.unit})`}
                    value={pct}
                    showValue
                    tone={
                      goal.status === 'achieved'
                        ? 'success'
                        : goal.status === 'attention'
                          ? 'warning'
                          : 'accent'
                    }
                  />
                );
              })}
            </div>
          )}

          {results.unavailableMetrics.length > 0 && (
            <div className="pt-3 border-t border-white/[0.06] space-y-2">
              {results.unavailableMetrics.map((item) => (
                <div
                  key={item.name}
                  className="flex items-start gap-2 text-[12px] text-ink-secondary"
                >
                  <Info className="w-3.5 h-3.5 text-ink-secondary shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-ink-primary">{item.name}:</strong> {item.reason}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Surface>

        <Surface padding="lg" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[17px] font-semibold text-ink-strong inline-flex items-center gap-2">
              <FileBarChart2 className="w-4 h-4 text-accent" />
              <span>Relatórios fechados</span>
            </h2>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setReportOpen(true)}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              Adicionar
            </Button>
          </div>
          {results.reports.length === 0 ? (
            <p className="text-[13px] text-ink-secondary">
              Nenhum relatório mensal fechado publicado ainda.
            </p>
          ) : (
            <div className="space-y-3">
              {results.reports.map((rep) => (
                <div
                  key={rep.id}
                  className="p-4 rounded-2xl bg-elevated/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-ink-strong">{rep.periodLabel}</p>
                    <p className="text-[13px] text-ink-secondary mt-0.5">{rep.summary}</p>
                    <p className="text-[11px] text-ink-secondary/80 mt-1">
                      Fechado em {formatDateFull(rep.closedAt)} ·{' '}
                      {formatFileSize(rep.fileSizeBytes)}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleDownloadReport(rep)}
                    leftIcon={<Download className="w-3.5 h-3.5" />}
                  >
                    Baixar resumo
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Surface>
      </div>

      <ResultsEditorModal
        open={editorOpen}
        brandName={activeBrand.name}
        initialResults={results}
        onClose={() => setEditorOpen(false)}
        onSave={saveResults}
      />

      <NewReportModal
        open={reportOpen}
        brandName={activeBrand.name}
        todayIso={clock.todayIso()}
        onClose={() => setReportOpen(false)}
        onSubmit={addMonthlyReport}
      />
    </div>
  );
}
