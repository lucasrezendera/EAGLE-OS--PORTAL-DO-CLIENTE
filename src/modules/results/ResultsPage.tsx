import { useState } from 'react';
import {
  Activity,
  BarChart3,
  Compass,
  Download,
  Eye,
  FileBarChart2,
  Flag,
  Info,
  Link2,
  Pencil,
  Plus,
  Target,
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
  PerformanceChart,
  ProgressBar,
  SegmentedControl,
  Surface,
  type TableColumn,
} from '../../shared/ui';
import { usePortalServices, useResultsModule, useSession, useToast } from '../../app/providers';
import { IntegrationsStatusPanel } from './components/IntegrationsStatusPanel';
import { NewReportModal } from './components/NewReportModal';
import { ResultsEditorModal } from './components/ResultsEditorModal';
import { downloadMonthlyReportPdf } from './services/reportPdfGenerator';

export function ResultsPage() {
  const { activeBrand } = useSession();
  const { results, saveResults, addMonthlyReport } = useResultsModule();
  const { clock } = usePortalServices();
  const { pushToast } = useToast();

  const [activeView, setActiveView] = useState<'insights' | 'strategy' | 'reports'>('insights');
  const [metric, setMetric] = useState<'leads' | 'reach'>('leads');
  const [originFilter, setOriginFilter] = useState<'all' | 'paid' | 'organic'>('all');
  const [editorOpen, setEditorOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [connectionsOpen, setConnectionsOpen] = useState(false);
  const [connectedCount, setConnectedCount] = useState(0);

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
    const res = downloadMonthlyReportPdf({
      brandId: activeBrand.id,
      brandName: activeBrand.name,
      report,
      results,
    });
    if (!res.ok) {
      pushToast({
        tone: 'error',
        title: 'Erro ao gerar PDF',
        description: res.message ?? 'Não foi possível exportar o relatório em PDF.',
      });
      return;
    }
    pushToast({
      tone: 'success',
      title: 'Relatório PDF baixado',
      description: `${res.data?.fileName} (${formatFileSize(res.data?.byteLength ?? report.fileSizeBytes)})`,
    });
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
              onClick={() => setConnectionsOpen(true)}
              leftIcon={<Link2 className="w-3.5 h-3.5 text-accent" />}
            >
              Contas conectadas{connectedCount > 0 ? ` (${connectedCount})` : ''}
            </Button>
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

        <IntegrationsStatusPanel
          connectionsModalOpen={connectionsOpen}
          onCloseConnectionsModal={() => setConnectionsOpen(false)}
          onConnectedCountChange={(count) => setConnectedCount(count)}
        />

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
          results={null}
          onClose={() => setReportOpen(false)}
          onSubmit={addMonthlyReport}
        />
      </div>
    );
  }

  const leadsProgressPct = Math.min(
    100,
    Math.round(
      (results.kpis.qualifiedLeads.value / Math.max(results.kpis.qualifiedLeads.target, 1)) * 100,
    ),
  );
  const reachPaidPct =
    typeof results.kpis.organicReach.paidReach === 'number' && results.kpis.organicReach.value > 0
      ? Math.min(
          100,
          Math.round((results.kpis.organicReach.paidReach / results.kpis.organicReach.value) * 100),
        )
      : null;

  return (
    <div className="space-y-6">
      {/* Editorial Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-accent">
            Inteligência de performance · {activeBrand.name}
          </p>
          <h1 className="text-[32px] sm:text-[38px] font-light text-ink-strong tracking-tight leading-none">
            Resultados e insights
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setConnectionsOpen(true)}
            leftIcon={
              <span className="relative inline-flex items-center">
                <Link2 className="w-3.5 h-3.5 text-accent" />
                {connectedCount > 0 && (
                  <span className="w-1.5 h-1.5 rounded-full bg-status-success absolute -top-0.5 -right-0.5" />
                )}
              </span>
            }
          >
            Contas conectadas{connectedCount > 0 ? ` (${connectedCount})` : ''}
          </Button>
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

      {/* Clean Chapter Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          ariaLabel="Seções de resultados"
          value={activeView}
          onChange={setActiveView}
          options={[
            { value: 'insights', label: 'Painel & Insights', icon: <Activity className="w-3.5 h-3.5" /> },
            { value: 'strategy', label: 'Estratégia & Canais', icon: <Compass className="w-3.5 h-3.5" /> },
            {
              value: 'reports',
              label: 'Relatórios PDF',
              count: results.reports.length,
              icon: <FileBarChart2 className="w-3.5 h-3.5" />,
            },
          ]}
        />
      </div>

      {/* Executive Telemetry KPI Bar (matches dark high-contrast telemetry style) */}
      {activeView === 'insights' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {/* 1. Leads qualificados */}
          <div className="rounded-[20px] bg-surface border border-white/[0.07] p-4 sm:p-5 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink-secondary inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-status-success" />
                <span>Leads qualificados</span>
              </p>
              <div className="flex items-baseline gap-2 flex-wrap">
                <p className="text-[24px] font-bold text-ink-strong tracking-tight tabular-nums leading-none">
                  {formatNumberBR(results.kpis.qualifiedLeads.value)}
                </p>
                <span
                  className={`text-[10.5px] font-semibold uppercase tabular-nums ${
                    results.kpis.qualifiedLeads.delta >= 0
                      ? 'text-status-success'
                      : 'text-status-danger'
                  }`}
                >
                  {formatPercent(results.kpis.qualifiedLeads.delta, true)}
                </span>
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="h-[3px] rounded-full bg-canvas overflow-hidden">
                <div
                  className="h-full rounded-full bg-status-success shadow-[0_0_10px_rgba(94,234,212,0.45)]"
                  style={{ width: `${Math.max(8, leadsProgressPct)}%` }}
                />
              </div>
              <p className="text-[10px] uppercase tracking-[0.1em] text-ink-secondary/75 tabular-nums">
                Meta mensal: {formatNumberBR(results.kpis.qualifiedLeads.target)} ({leadsProgressPct}%)
              </p>
            </div>
          </div>

          {/* 2. Alcance total */}
          <div className="rounded-[20px] bg-surface border border-white/[0.07] p-4 sm:p-5 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink-secondary inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                <span>Alcance total</span>
              </p>
              <div className="flex items-baseline gap-2 flex-wrap">
                <p className="text-[24px] font-bold text-ink-strong tracking-tight tabular-nums leading-none">
                  {formatNumberBR(results.kpis.organicReach.value)}
                </p>
                <span
                  className={`text-[10.5px] font-semibold uppercase tabular-nums ${
                    results.kpis.organicReach.delta >= 0
                      ? 'text-status-success'
                      : 'text-status-danger'
                  }`}
                >
                  {formatPercent(results.kpis.organicReach.delta, true)}
                </span>
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="h-[3px] rounded-full bg-canvas overflow-hidden flex">
                <div
                  className="h-full bg-accent shadow-[0_0_10px_rgba(159,220,230,0.45)]"
                  style={{ width: `${reachPaidPct !== null ? Math.max(8, 100 - reachPaidPct) : 76}%` }}
                />
                {reachPaidPct !== null && (
                  <div className="h-full bg-status-success" style={{ width: `${reachPaidPct}%` }} />
                )}
              </div>
              <p className="text-[10px] text-ink-secondary/80 leading-snug">
                Inclui anúncios
                {typeof results.kpis.organicReach.paidReach === 'number' && (
                  <>
                    {' · dos quais via anúncios: '}
                    <strong className="font-semibold text-ink-strong tabular-nums">
                      {formatNumberBR(results.kpis.organicReach.paidReach)}
                    </strong>
                  </>
                )}
              </p>
            </div>
          </div>

          {/* 3. Investimento em mídia */}
          <div className="rounded-[20px] bg-surface border border-white/[0.07] p-4 sm:p-5 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink-secondary inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                <span>Investimento em mídia</span>
              </p>
              <div className="flex items-baseline gap-2 flex-wrap">
                <p className="text-[24px] font-bold text-ink-strong tracking-tight tabular-nums leading-none">
                  {formatCurrencyBRL(results.kpis.paidInvestment.value)}
                </p>
                <span className="text-[10.5px] font-semibold uppercase text-accent tabular-nums">
                  ROAS {results.kpis.paidInvestment.roas.toFixed(1).replace('.', ',')}x
                </span>
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="h-[3px] rounded-full bg-canvas overflow-hidden">
                <div
                  className="h-full rounded-full bg-accent shadow-[0_0_10px_rgba(159,220,230,0.45)]"
                  style={{
                    width: `${Math.min(100, Math.max(12, Math.round(results.kpis.paidInvestment.roas * 20)))}%`,
                  }}
                />
              </div>
              <p className="text-[10px] uppercase tracking-[0.1em] text-ink-secondary/75">
                Meta Ads + Google Ads
              </p>
            </div>
          </div>

          {/* 4. CPL médio */}
          <div className="rounded-[20px] bg-surface border border-white/[0.07] p-4 sm:p-5 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink-secondary inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-status-success" />
                <span>CPL médio</span>
              </p>
              <div className="flex items-baseline gap-2 flex-wrap">
                <p className="text-[24px] font-bold text-ink-strong tracking-tight tabular-nums leading-none">
                  {formatCurrencyBRL(results.kpis.avgCpl.value)}
                </p>
                <span
                  className={`text-[10.5px] font-semibold uppercase tabular-nums ${
                    results.kpis.avgCpl.delta <= 0 ? 'text-status-success' : 'text-status-danger'
                  }`}
                >
                  {formatPercent(results.kpis.avgCpl.delta, true)}
                </span>
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="h-[3px] rounded-full bg-canvas overflow-hidden">
                <div
                  className="h-full rounded-full bg-status-success shadow-[0_0_10px_rgba(94,234,212,0.45)]"
                  style={{ width: results.kpis.avgCpl.value > 0 ? '68%' : '12%' }}
                />
              </div>
              <p className="text-[10px] uppercase tracking-[0.1em] text-ink-secondary/75">
                Custo por lead qualificado
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Live Connected Insights Infographic + Header Connections Modal */}
      <IntegrationsStatusPanel
        showSummary={activeView === 'insights'}
        connectionsModalOpen={connectionsOpen}
        onCloseConnectionsModal={() => setConnectionsOpen(false)}
        onConnectedCountChange={(count) => setConnectedCount(count)}
      />

      {/* Strategy & Channels Chapter */}
      {activeView === 'strategy' && (
        <div className="space-y-6">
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
                <div className="space-y-2.5 pt-3 border-t border-white/[0.06]">
                  <p className="text-[12px] font-semibold text-accent">Próximos passos</p>
                  <ul className="space-y-2 text-[13px] text-ink-secondary">
                    {results.agencyAnalysis.nextActions.map((act, idx) => (
                      <li key={act} className="flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-accent/15 text-accent text-[11px] font-semibold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                          {idx + 1}
                        </span>
                        <span className="leading-relaxed text-ink-primary">{act}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Surface>
          </div>

          {/* Channel Breakdown Table */}
          <Surface padding="none" className="overflow-hidden">
            <div className="p-5 border-b border-white/[0.06] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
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
              {channels.length > 0 && (() => {
                const totalImp = channels.reduce((s, c) => s + Math.max(0, c.impressions), 0);
                if (totalImp <= 0) return null;
                return (
                  <div className="space-y-2">
                    <div className="h-2.5 rounded-full bg-canvas overflow-hidden flex p-0.5 gap-0.5">
                      {channels
                        .filter((c) => c.impressions > 0)
                        .map((ch, idx) => (
                          <div
                            key={ch.id}
                            className={`h-full rounded-full ${
                              ch.origin === 'paid'
                                ? idx === 0
                                  ? 'bg-accent'
                                  : 'bg-accent/60'
                                : 'bg-status-success/80'
                            }`}
                            style={{
                              width: `${Math.max(4, Math.round((ch.impressions / totalImp) * 100))}%`,
                            }}
                            title={`${ch.channel}: ${formatNumberBR(ch.impressions)}`}
                          />
                        ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-ink-secondary tabular-nums">
                      {channels
                        .filter((c) => c.impressions > 0)
                        .map((ch, idx) => (
                          <span key={ch.id} className="inline-flex items-center gap-1.5">
                            <span
                              className={`w-2 h-2 rounded-full ${
                                ch.origin === 'paid'
                                  ? idx === 0
                                    ? 'bg-accent'
                                    : 'bg-accent/60'
                                  : 'bg-status-success/80'
                              }`}
                            />
                            <span className="text-ink-primary">{ch.channel}</span>
                            <span>({Math.round((ch.impressions / totalImp) * 100)}%)</span>
                          </span>
                        ))}
                    </div>
                  </div>
                );
              })()}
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

          {/* Goals */}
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
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {results.goals.map((goal) => {
                  const pct = Math.min(
                    100,
                    Math.round((goal.current / Math.max(goal.target, 1)) * 100),
                  );
                  return (
                    <div key={goal.id} className="p-4 rounded-2xl bg-elevated/50 border border-white/[0.06]">
                      <ProgressBar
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
                    </div>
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
        </div>
      )}

      {/* Closed Reports Chapter */}
      {activeView === 'reports' && (
        <Surface padding="lg" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[17px] font-semibold text-ink-strong inline-flex items-center gap-2">
              <FileBarChart2 className="w-4 h-4 text-accent" />
              <span>Relatórios fechados</span>
            </h2>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setReportOpen(true)}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              Novo relatório
            </Button>
          </div>
          {results.reports.length === 0 ? (
            <p className="text-[13px] text-ink-secondary py-6 text-center">
              Nenhum relatório mensal fechado publicado ainda.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {results.reports.map((rep) => (
                <div
                  key={rep.id}
                  className="p-5 rounded-2xl bg-elevated/60 border border-white/[0.06] flex flex-col justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <p className="text-[15px] font-semibold text-ink-strong">{rep.periodLabel}</p>
                    <p className="text-[13px] text-ink-secondary leading-relaxed">{rep.summary}</p>
                    <p className="text-[11.5px] text-ink-secondary/80 pt-1">
                      Fechado em {formatDateFull(rep.closedAt)} ·{' '}
                      {formatFileSize(rep.fileSizeBytes)}
                    </p>
                  </div>
                  <div className="flex justify-end">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleDownloadReport(rep)}
                      leftIcon={<Download className="w-3.5 h-3.5" />}
                    >
                      Baixar PDF
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Surface>
      )}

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
        results={results}
        onClose={() => setReportOpen(false)}
        onSubmit={addMonthlyReport}
      />
    </div>
  );
}
