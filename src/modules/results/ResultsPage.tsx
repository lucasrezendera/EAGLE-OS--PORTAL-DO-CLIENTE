import React, { useState } from 'react';
import {
  Download,
  Info,
  CheckCircle2,
  Clock,
  Lightbulb,
  ArrowUpRight,
  FileSpreadsheet,
} from 'lucide-react';
import { usePortal } from '../../context/PortalContext';
import {
  MediaFrame,
  MetricSummary,
  ProgressBar,
  Surface,
} from '../../components/ui/DataDisplay';
import { Button } from '../../components/ui/Button';
import { SegmentedControl } from '../../components/ui/Input';
import { PerformanceChart } from '../../components/ui/Charts';
import { DataTable } from '../../components/ui/DataTable';
import {
  formatCurrencyBRL,
  formatDateFull,
  formatDateTime,
  formatFileSize,
  formatNumberBR,
  formatPercent,
} from '../../utils/formatters';
import { downloadTextArtifact } from '../../utils/collections';
import { ChannelResult, MonthlyReportRecord } from '../../types/portal';

export function ResultsPage() {
  const { activeBrand, results, pushToast } = usePortal();
  const [chartMetric, setChartMetric] = useState<'leads' | 'reach'>('leads');
  const [originFilter, setOriginFilter] = useState<'all' | 'organic' | 'paid'>('all');
  const [comparePrevious, setComparePrevious] = useState(true);

  const filteredChannels = results.channels.filter((ch) =>
    originFilter === 'all' ? true : ch.origin === originFilter,
  );

  const handleDownloadReport = (report: MonthlyReportRecord) => {
    const content = [
      `EAGLE DIGITAL HOUSE — RELATÓRIO MENSAL FECHADO`,
      `Cliente: ${activeBrand.name}`,
      `Período: ${report.periodLabel}`,
      `Fechamento oficial: ${formatDateFull(report.closedAt)}`,
      ``,
      `RESUMO EXECUTIVO`,
      report.summary,
      ``,
      `DESTAQUES`,
      ...report.highlights.map((h) => `- ${h}`),
      ``,
      `ANÁLISE DA AGÊNCIA`,
      results.agencyAnalysis.summary,
    ].join('\n');

    downloadTextArtifact(
      `EAGLE_Relatorio_${activeBrand.monogram}_${report.periodLabel.replace(/\s+/g, '_')}.txt`,
      content,
    );
    pushToast({
      tone: 'success',
      title: `Relatório ${report.periodLabel} baixado`,
      description: 'Arquivo fechado salvo no seu dispositivo.',
    });
  };

  return (
    <div className="space-y-8">
      {/* Header with Clear Data Freshness */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-semibold text-[#F2F4F7]">Resultados e relatórios</h1>
          <p className="text-[14px] text-[#A3AEBA] mt-1">
            Indicadores conectados aos objetivos comerciais de {activeBrand.name}.
          </p>
        </div>
        <div className="text-[12px] text-[#A3AEBA] flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
          <span className="inline-flex items-center gap-1.5 text-[#E6E9ED]">
            <Clock className="w-3.5 h-3.5 text-[#9FDCE6]" />
            <span>Atualização contínua: {formatDateTime(results.lastUpdatedAt)}</span>
          </span>
          <span aria-hidden="true">·</span>
          <span>Relatórios fechados disponíveis abaixo</span>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricSummary
          featured
          label="Leads qualificados (Nov fechado)"
          value={formatNumberBR(results.kpis.qualifiedLeads.value)}
          delta={{ text: formatPercent(results.kpis.qualifiedLeads.delta, true), positive: true }}
          helper={`Meta do mês: ${formatNumberBR(results.kpis.qualifiedLeads.target)} leads`}
        />
        <MetricSummary
          label="Alcance orgânico qualificado"
          value={formatNumberBR(results.kpis.organicReach.value)}
          delta={{ text: formatPercent(results.kpis.organicReach.delta, true), positive: true }}
          helper="Sem investimento de mídia · Instagram e LinkedIn"
        />
        <MetricSummary
          label="Investimento em mídia paga"
          value={formatCurrencyBRL(results.kpis.paidInvestment.value)}
          delta={{ text: `ROAS ${results.kpis.paidInvestment.roas.toFixed(1).replace('.', ',')}x`, positive: true }}
          helper="Meta Ads + Google Search"
        />
        <MetricSummary
          label="Custo médio por lead (CPL)"
          value={formatCurrencyBRL(results.kpis.avgCpl.value)}
          delta={{ text: formatPercent(results.kpis.avgCpl.delta, true), positive: true }}
          helper="Redução frente ao mês anterior"
        />
      </div>

      {/* Main Chart + Agreed Goals */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <Surface className="xl:col-span-8 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[18px] font-semibold text-[#F2F4F7]">
                Evolução de performance (*Dez parcial)
              </h2>
              <p className="text-[13px] text-[#A3AEBA]">
                Comparação de períodos e visualização alternativa em tabela
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <SegmentedControl
                ariaLabel="Selecionar métrica do gráfico"
                value={chartMetric}
                onChange={setChartMetric}
                options={[
                  { value: 'leads', label: 'Leads' },
                  { value: 'reach', label: 'Alcance' },
                ]}
              />
              <Button
                variant={comparePrevious ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => setComparePrevious((p) => !p)}
              >
                {comparePrevious ? 'Comparativo ativo' : 'Comparar'}
              </Button>
            </div>
          </div>

          <PerformanceChart
            data={results.timeline}
            metric={chartMetric}
            showComparison={comparePrevious}
          />
        </Surface>

        {/* Agreed Goals Progress */}
        <Surface className="xl:col-span-4 p-6 space-y-4">
          <h2 className="text-[18px] font-semibold text-[#F2F4F7]">Evolução das metas</h2>
          <div className="space-y-4">
            {results.goals.map((g) => (
              <div key={g.id} className="space-y-1.5">
                <div className="flex items-start justify-between gap-2 text-[13px]">
                  <span className="text-[#E6E9ED] font-medium leading-snug">{g.label}</span>
                  <span
                    className={`text-[12px] shrink-0 font-medium ${
                      g.status === 'achieved'
                        ? 'text-emerald-300'
                        : g.status === 'attention'
                          ? 'text-amber-300'
                          : 'text-[#9FDCE6]'
                    }`}
                  >
                    {g.status === 'achieved'
                      ? 'Atingida'
                      : g.status === 'attention'
                        ? 'Atenção'
                        : 'No ritmo'}
                  </span>
                </div>
                <ProgressBar
                  value={g.unit === 'R$' ? Math.min(100, (g.target / Math.max(g.current, 1)) * 100) : (g.current / g.target) * 100}
                  tone={g.status === 'achieved' ? 'success' : g.status === 'attention' ? 'warning' : 'cyan'}
                />
                <p className="text-[12px] text-[#A3AEBA] tabular-nums">
                  {g.unit === 'R$'
                    ? `Atual: R$ ${formatNumberBR(g.current)} · Meta: R$ ${formatNumberBR(g.target)}`
                    : `Atual: ${formatNumberBR(g.current)} · Meta: ${formatNumberBR(g.target)} ${g.unit}`}
                </p>
              </div>
            ))}
          </div>
        </Surface>
      </div>

      {/* Organic vs Paid Media Table */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-[19px] font-semibold text-[#F2F4F7]">
              Resultados por canal (Orgânico vs. Mídia paga)
            </h2>
            <p className="text-[13px] text-[#A3AEBA]">
              Separação transparente de investimento, alcance e custo por resultado
            </p>
          </div>
          <SegmentedControl
            ariaLabel="Filtrar canais por origem"
            value={originFilter}
            onChange={setOriginFilter}
            options={[
              { value: 'all', label: 'Todos' },
              { value: 'paid', label: 'Mídia paga' },
              { value: 'organic', label: 'Orgânico' },
            ]}
          />
        </div>

        <DataTable<ChannelResult>
          rows={filteredChannels}
          getRowKey={(r) => r.id}
          columns={[
            {
              key: 'channel',
              header: 'Canal / Frente',
              render: (r) => (
                <div>
                  <p className="font-semibold text-[#F2F4F7]">{r.channel}</p>
                  <p className="text-[12px] text-[#A3AEBA]">
                    {r.origin === 'paid' ? 'Mídia paga' : 'Orgânico (sem verba de anúncio)'}
                  </p>
                </div>
              ),
            },
            {
              key: 'impressions',
              header: 'Alcance / Impressões',
              align: 'right',
              render: (r) => formatNumberBR(r.impressions),
            },
            {
              key: 'leads',
              header: 'Leads',
              align: 'right',
              render: (r) => <span className="font-semibold text-[#F2F4F7]">{formatNumberBR(r.leads)}</span>,
            },
            {
              key: 'investment',
              header: 'Investimento',
              align: 'right',
              render: (r) =>
                r.investment !== undefined ? (
                  formatCurrencyBRL(r.investment)
                ) : (
                  <span className="text-[#A3AEBA]">Orgânico</span>
                ),
            },
            {
              key: 'cpl',
              header: 'CPL',
              align: 'right',
              render: (r) =>
                r.cpl !== undefined ? formatCurrencyBRL(r.cpl) : <span className="text-[#A3AEBA]">—</span>,
            },
            {
              key: 'delta',
              header: 'Vs. mês anterior',
              align: 'right',
              render: (r) => (
                <span className={r.deltaPercent >= 0 ? 'text-emerald-300 font-medium' : 'text-amber-300'}>
                  {formatPercent(r.deltaPercent, true)}
                </span>
              ),
            },
          ]}
        />
      </section>

      {/* Agency Analysis + Top Content + Unavailable Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Surface className="lg:col-span-7 p-6 space-y-5">
          <div className="flex items-center gap-2 text-[#9FDCE6]">
            <Lightbulb className="w-4 h-4" />
            <h2 className="text-[18px] font-semibold text-[#F2F4F7]">
              Análise da agência, aprendizados e próximas ações
            </h2>
          </div>
          <p className="text-[14px] text-[#E6E9ED] leading-relaxed">
            {results.agencyAnalysis.summary}
          </p>

          <div className="grid sm:grid-cols-2 gap-5 pt-2 border-t border-white/[0.06]">
            <div>
              <h3 className="text-[13px] font-semibold text-[#F2F4F7] mb-2">
                Principais aprendizados
              </h3>
              <ul className="space-y-2 text-[13px] text-[#A3AEBA] leading-relaxed">
                {results.agencyAnalysis.learnings.map((l) => (
                  <li key={l} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#9FDCE6] shrink-0 mt-1" />
                    <span>{l}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-[13px] font-semibold text-[#F2F4F7] mb-2">
                Próximas ações acordadas
              </h3>
              <ul className="space-y-2 text-[13px] text-[#A3AEBA] leading-relaxed">
                {results.agencyAnalysis.nextActions.map((a) => (
                  <li key={a} className="flex items-start gap-2">
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#9FDCE6] shrink-0 mt-1" />
                    <span>{a}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Transparent Unavailable Data Block */}
          <div className="p-4 rounded-[14px] bg-[#1C2129] border border-white/[0.06] space-y-2">
            <p className="text-[13px] font-semibold text-[#E6E9ED] flex items-center gap-2">
              <Info className="w-4 h-4 text-[#A3AEBA]" />
              <span>Indicadores atualmente indisponíveis</span>
            </p>
            {results.unavailableMetrics.map((m) => (
              <div key={m.name} className="text-[12px] text-[#A3AEBA]">
                <strong className="text-[#E6E9ED] font-medium">{m.name}:</strong> {m.reason}
              </div>
            ))}
          </div>
        </Surface>

        <div className="lg:col-span-5 space-y-6">
          {/* Top Performing Content */}
          <Surface className="p-6 space-y-4">
            <h2 className="text-[17px] font-semibold text-[#F2F4F7]">
              Destaques de conteúdo e campanha
            </h2>
            <div className="space-y-3">
              {results.topContent.map((tc) => (
                <div
                  key={tc.id}
                  className="flex items-center gap-3.5 p-3 rounded-[14px] bg-[#1C2129] border border-white/[0.05]"
                >
                  <div className="w-16 h-14 rounded-[10px] overflow-hidden shrink-0">
                    <MediaFrame
                      src={tc.imageUrl}
                      alt={tc.title}
                      fallbackTitle={tc.channel}
                      className="w-full h-full"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[12px] text-[#A3AEBA]">
                      {tc.channel} · {tc.origin === 'paid' ? 'Mídia paga' : 'Orgânico'}
                    </p>
                    <p className="text-[14px] font-semibold text-[#F2F4F7] truncate">{tc.title}</p>
                    <p className="text-[12px] text-[#9FDCE6] tabular-nums mt-0.5">
                      {tc.metricLabel}: {tc.metricValue}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </Surface>

          {/* Closed Monthly Reports Download */}
          <Surface className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-semibold text-[#F2F4F7]">
                Relatórios mensais fechados
              </h2>
              <FileSpreadsheet className="w-4 h-4 text-[#9FDCE6]" aria-hidden="true" />
            </div>
            <div className="space-y-3">
              {results.reports.map((rep) => (
                <div
                  key={rep.id}
                  className="p-4 rounded-[14px] bg-[#1C2129] border border-white/[0.06] space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[14px] font-semibold text-[#F2F4F7]">
                        Relatório {rep.periodLabel}
                      </p>
                      <p className="text-[12px] text-[#A3AEBA] tabular-nums">
                        Fechado em {formatDateFull(rep.closedAt)} · {formatFileSize(rep.fileSizeBytes)}
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<Download className="w-3.5 h-3.5" />}
                      onClick={() => handleDownloadReport(rep)}
                    >
                      Baixar
                    </Button>
                  </div>
                  <p className="text-[13px] text-[#A3AEBA] leading-relaxed">{rep.summary}</p>
                </div>
              ))}
            </div>
          </Surface>
        </div>
      </div>
    </div>
  );
}
