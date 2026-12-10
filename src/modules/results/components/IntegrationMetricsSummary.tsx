import { useMemo, useState } from 'react';
import { BarChart3, ExternalLink, TrendingUp } from 'lucide-react';
import { formatCurrencyBRL, formatNumberBR, formatPercent } from '../../../shared/formatters';
import { PerformanceChart } from '../../../shared/ui/PerformanceChart';
import { SegmentedControl } from '../../../shared/ui/SegmentedControl';
import {
  aggregateIntegrationHistory,
  HISTORY_PERIOD_OPTIONS,
  type BrandIntegrationDailyRow,
  type BrandIntegrationMediaRow,
  type BrandIntegrationMetricsRow,
  type HistoryPeriodKey,
} from '../integrations';
import { AudienceProfileInfographic } from './AudienceProfileInfographic';

function formatMetricCount(value: unknown): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'Sem dados';
  return formatNumberBR(value);
}

function formatMetricCurrency(value: unknown): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'Sem dados';
  return formatCurrencyBRL(value);
}

function TelemetryKpiCard({
  label,
  value,
  delta,
  barPercent,
  caption,
  barTone = 'accent',
}: {
  label: string;
  value: string;
  delta?: number | null;
  barPercent: number;
  caption?: string;
  barTone?: 'accent' | 'success';
}) {
  const fillClass =
    barTone === 'success'
      ? 'bg-status-success shadow-[0_0_10px_rgba(94,234,212,0.45)]'
      : 'bg-accent shadow-[0_0_10px_rgba(159,220,230,0.45)]';
  const dotClass = barTone === 'success' ? 'bg-status-success' : 'bg-accent';

  return (
    <div className="rounded-[20px] bg-surface border border-white/[0.07] p-4 sm:p-5 flex flex-col justify-between gap-3">
      <div className="space-y-1.5">
        <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink-secondary inline-flex items-center gap-1.5">
          <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
          <span>{label}</span>
        </p>
        <div className="flex items-baseline gap-2 flex-wrap">
          <p className="text-[24px] font-bold text-ink-strong tracking-tight tabular-nums leading-none">
            {value}
          </p>
          {typeof delta === 'number' && Number.isFinite(delta) && (
            <span
              className={`text-[10.5px] font-semibold uppercase tracking-[0.06em] tabular-nums ${
                delta >= 0 ? 'text-status-success' : 'text-status-danger'
              }`}
            >
              {formatPercent(delta, true)}
            </span>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="h-[3px] rounded-full bg-canvas overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${fillClass}`}
            style={{ width: `${Math.max(8, Math.min(100, barPercent))}%` }}
          />
        </div>
        {caption && (
          <p className="text-[10px] text-ink-secondary/80 leading-snug line-clamp-2">{caption}</p>
        )}
      </div>
    </div>
  );
}

/** Geometric SVG Trapezoid Funnel (like executive marketing funnel infographic) */
function FunnelTrapezoidSvg({ ratios }: { ratios: number[] }) {
  const safe = ratios.map((r) => Math.max(0.24, Math.min(1, r)));
  const topW = 100;
  const w1 = topW;
  const w2 = topW * safe[1];
  const w3 = topW * safe[2];
  const w4 = Math.max(24, topW * safe[3]);

  const poly = (y1: number, y2: number, a: number, b: number) =>
    `${50 - a / 2},${y1} ${50 + a / 2},${y1} ${50 + b / 2},${y2} ${50 - b / 2},${y2}`;

  return (
    <svg viewBox="0 0 100 180" className="w-24 sm:w-28 h-44 shrink-0" aria-hidden="true">
      <polygon points={poly(4, 56, w1, w2)} fill="var(--accent-primary)" fillOpacity="0.95" />
      <polygon points={poly(60, 114, w2, w3)} fill="var(--accent-primary)" fillOpacity="0.65" />
      <polygon points={poly(118, 174, w3, w4)} fill="var(--status-success)" fillOpacity="0.5" />
    </svg>
  );
}

/** Thick Segmented Ring Donut SVG with centered MIX counter */
function SegmentedRingDonut({
  segments,
  centerCount,
}: {
  segments: Array<{ key: string; pct: number; colorClass: string }>;
  centerCount: number;
}) {
  const r = 42;
  const c = 2 * Math.PI * r;
  const active = segments.filter((s) => s.pct > 0);
  const gap = active.length > 1 ? 5 : 0;

  let offset = 0;
  return (
    <div className="relative w-32 h-32 shrink-0">
      <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90" aria-hidden="true">
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="12"
          className="text-white/[0.06]"
        />
        {active.map((seg) => {
          const arcLen = Math.max(4, (seg.pct / 100) * c - gap);
          const dashOffset = -offset;
          offset += (seg.pct / 100) * c;
          return (
            <circle
              key={seg.key}
              cx="60"
              cy="60"
              r={r}
              fill="none"
              stroke="currentColor"
              strokeWidth="12"
              strokeLinecap="butt"
              strokeDasharray={`${arcLen} ${c}`}
              strokeDashoffset={dashOffset}
              className={seg.colorClass}
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
        <span className="text-[9px] font-semibold uppercase tracking-[0.18em] text-ink-secondary">
          Mix
        </span>
        <span className="text-[22px] font-bold text-ink-strong tabular-nums leading-none mt-0.5">
          {centerCount}
        </span>
      </div>
    </div>
  );
}

export interface IntegrationMetricsSummaryProps {
  metrics: BrandIntegrationMetricsRow[];
  dailyRows?: BrandIntegrationDailyRow[];
  mediaItems?: BrandIntegrationMediaRow[];
  defaultPeriod?: HistoryPeriodKey;
  nowIso?: string;
}

export function IntegrationMetricsSummary({
  metrics,
  dailyRows = [],
  mediaItems = [],
  defaultPeriod = '30d',
  nowIso,
}: IntegrationMetricsSummaryProps) {
  const [period, setPeriod] = useState<HistoryPeriodKey>(defaultPeriod);
  const [chartMetric, setChartMetric] = useState<'reach' | 'leads'>('reach');

  const safeMetrics = Array.isArray(metrics) ? metrics : [];
  const safeDaily = Array.isArray(dailyRows) ? dailyRows : [];
  const safeMedia = Array.isArray(mediaItems) ? mediaItems : [];

  const summary = useMemo(
    () =>
      aggregateIntegrationHistory({
        dailyRows: safeDaily,
        metricsRows: safeMetrics,
        period,
        nowIso,
      }),
    [nowIso, period, safeDaily, safeMetrics],
  );

  if (!summary.instagram.hasData && !summary.metaAds.hasData && safeMedia.length === 0) {
    return null;
  }

  const ig = summary.instagram;
  const ads = summary.metaAds;

  const engagementRate =
    typeof ig.reach === 'number' &&
    ig.reach > 0 &&
    typeof ig.totalInteractions === 'number' &&
    ig.totalInteractions >= 0
      ? (ig.totalInteractions / ig.reach) * 100
      : null;

  const engagedSharePct =
    typeof ig.reach === 'number' &&
    ig.reach > 0 &&
    typeof ig.accountsEngaged === 'number' &&
    ig.accountsEngaged >= 0
      ? Math.min(100, Math.round((ig.accountsEngaged / ig.reach) * 100))
      : engagementRate !== null
        ? Math.min(100, Math.round(engagementRate))
        : 0;

  const gaugeRadius = 50;
  const gaugeCirc = 2 * Math.PI * gaugeRadius;
  const gaugeDash = (Math.min(100, Math.max(engagedSharePct, 6)) / 100) * gaugeCirc;

  const reachNote = [
    'inclui anúncios',
    ig.reachIsBlockSum
      ? 'Soma dos blocos mensais (pode repetir pessoas entre meses)'
      : null,
    typeof ig.paidReach === 'number'
      ? `dos quais via anúncios: ${formatNumberBR(ig.paidReach)}${
          ig.paidReachIsBlockSum ? ' (soma dos blocos)' : ''
        } · ${
          ig.paidReachSource === 'instagram'
            ? 'fonte: Instagram'
            : 'fonte: Meta Ads · Instagram'
        }`
      : null,
  ]
    .filter(Boolean)
    .join(' · ');

  // Funnel stages
  const funnelTop = Math.max(ig.views ?? 0, ig.reach ?? 0, 1);
  const funnelStages = [
    {
      label: 'Visualizações',
      value: ig.views,
      pct: typeof ig.views === 'number' ? Math.round((ig.views / funnelTop) * 100) : 0,
      dotClass: 'bg-accent',
    },
    {
      label: 'Alcance',
      value: ig.reach,
      pct: typeof ig.reach === 'number' ? Math.round((ig.reach / funnelTop) * 100) : 0,
      dotClass: 'bg-accent/70',
    },
    {
      label: 'Interações',
      value: ig.totalInteractions,
      pct:
        typeof ig.totalInteractions === 'number'
          ? Math.max(1, Math.round((ig.totalInteractions / funnelTop) * 100))
          : 0,
      dotClass: 'bg-status-success',
    },
  ];

  // Format mix
  const formatItems = ig.mediaProductType
    ? [
        { key: 'POST', label: 'Posts', value: ig.mediaProductType.POST ?? 0, barClass: 'bg-accent', strokeClass: 'text-accent' },
        { key: 'REEL', label: 'Reels', value: ig.mediaProductType.REEL ?? 0, barClass: 'bg-status-success', strokeClass: 'text-status-success' },
        { key: 'STORY', label: 'Stories', value: ig.mediaProductType.STORY ?? 0, barClass: 'bg-ink-strong/75', strokeClass: 'text-ink-strong/75' },
        { key: 'AD', label: 'Anúncios', value: ig.mediaProductType.AD ?? 0, barClass: 'bg-status-warning', strokeClass: 'text-status-warning' },
      ]
    : [];
  const formatTotal = formatItems.reduce((sum, item) => sum + item.value, 0);
  const formatSegments = formatItems.map((item) => ({
    key: item.key,
    pct: formatTotal > 0 ? Math.round((item.value / formatTotal) * 100) : 0,
    colorClass: item.strokeClass,
  }));

  // Follow type split
  const followTotal = ig.followType
    ? (ig.followType.FOLLOWER ?? 0) + (ig.followType.NON_FOLLOWER ?? 0)
    : 0;
  const followerPct =
    followTotal > 0 && ig.followType
      ? Math.round(((ig.followType.FOLLOWER ?? 0) / followTotal) * 100)
      : 0;
  const nonFollowerPct = followTotal > 0 ? 100 - followerPct : 0;

  // Action bars
  const actionRows = [
    { label: 'Curtidas', value: ig.likes },
    { label: 'Salvamentos', value: ig.saves },
    { label: 'Compartilhamentos', value: ig.shares },
    { label: 'Comentários', value: ig.comments },
    { label: 'Reposts', value: ig.reposts },
    { label: 'Cliques no site', value: ig.websiteClicks },
  ];
  const maxAction = Math.max(
    ...actionRows.map((a) => (typeof a.value === 'number' ? a.value : 0)),
    1,
  );

  const adsCtr =
    typeof ads.impressions === 'number' &&
    ads.impressions > 0 &&
    typeof ads.clicks === 'number' &&
    ads.clicks >= 0
      ? (ads.clicks / ads.impressions) * 100
      : null;

  const adsCpl =
    typeof ads.leads === 'number' &&
    ads.leads > 0 &&
    typeof ads.spend === 'number' &&
    ads.spend >= 0
      ? ads.spend / ads.leads
      : null;

  return (
    <div className="space-y-4">
      {/* Period Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-accent">
            Telemetria em tempo real · {summary.startIso} a {summary.endIso}
          </p>
        </div>

        <SegmentedControl
          ariaLabel="Período do histórico"
          value={period}
          onChange={(v) => setPeriod(v as HistoryPeriodKey)}
          options={HISTORY_PERIOD_OPTIONS.map((opt) => ({
            value: opt.value,
            label: opt.label,
          }))}
        />
      </div>

      {/* ROW 1: 4-Card Telemetry Strip */}
      {ig.hasData && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <TelemetryKpiCard
            label="Alcance total"
            value={formatMetricCount(ig.reach)}
            delta={ig.reachDelta}
            barPercent={78}
            barTone="success"
            caption={reachNote}
          />
          <TelemetryKpiCard
            label="Visualizações"
            value={formatMetricCount(ig.views)}
            delta={ig.viewsDelta}
            barPercent={86}
            barTone="accent"
            caption="Exibições totais no período selecionado"
          />
          <TelemetryKpiCard
            label="Interações"
            value={formatMetricCount(ig.totalInteractions)}
            delta={ig.interactionsDelta}
            barPercent={Math.min(100, Math.max(18, Math.round((engagementRate ?? 10) * 4)))}
            barTone="success"
            caption={
              engagementRate !== null
                ? `Eficiência: ${formatPercent(engagementRate)} sobre alcance`
                : 'Soma de curtidas, comentários, salvamentos e shares'
            }
          />
          <TelemetryKpiCard
            label="Seguidores"
            value={formatMetricCount(ig.followersCount)}
            barPercent={64}
            barTone="accent"
            caption={`Visitas ao perfil: ${formatMetricCount(ig.profileViews)}`}
          />
        </div>
      )}

      {/* ROW 2: Evolution Chart (8 cols) + Large Circular Engagement Gauge (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 rounded-[24px] bg-surface border border-white/[0.07] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink-secondary inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                <span>Fluxo diário / mensal</span>
              </p>
              <h3 className="text-[17px] uppercase tracking-[0.04em] mt-1 leading-none">
                <span className="font-bold text-ink-strong">Evolução</span>{' '}
                <span className="font-light text-ink-secondary">Temporal</span>
              </h3>
            </div>

            <div className="flex items-center gap-3">
              <SegmentedControl
                ariaLabel="Métrica do gráfico"
                value={chartMetric}
                onChange={(v) => setChartMetric(v as 'reach' | 'leads')}
                options={[
                  { value: 'reach', label: 'Alcance' },
                  { value: 'leads', label: 'Resultados' },
                ]}
              />
            </div>
          </div>

          {summary.chartPoints.length > 0 ? (
            <PerformanceChart
              data={summary.chartPoints}
              metric={chartMetric}
              showComparison={false}
            />
          ) : (
            <div className="flex-1 min-h-[190px] flex flex-col items-center justify-center text-center gap-2.5">
              <span className="w-10 h-10 rounded-xl bg-elevated border border-white/[0.07] inline-flex items-center justify-center text-ink-secondary">
                <TrendingUp className="w-4 h-4" />
              </span>
              <p className="text-[10.5px] uppercase tracking-[0.14em] text-ink-secondary">
                Aguardando pontos diários no período
              </p>
            </div>
          )}
        </div>

        {/* Thick Circular Gauge Card (like OCUPAÇÃO REAL 86%) */}
        <div className="lg:col-span-4 rounded-[24px] bg-surface border border-white/[0.07] p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink-secondary inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-status-success" />
                <span>Taxa de resposta</span>
              </p>
              <h3 className="text-[17px] uppercase tracking-[0.04em] mt-1 leading-none">
                <span className="font-bold text-ink-strong">Engajamento</span>{' '}
                <span className="font-light text-ink-secondary">Real</span>
              </h3>
            </div>
            <div className="text-right">
              <p className="text-[20px] font-bold text-ink-strong tabular-nums leading-none">
                {engagementRate !== null ? formatPercent(engagementRate) : `${engagedSharePct}%`}
              </p>
              <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-status-success mt-1">
                Sobre alcance
              </p>
            </div>
          </div>

          {/* Center Thick Ring */}
          <div className="flex items-center justify-center py-1">
            <div className="relative w-36 h-36">
              <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle
                  cx="60"
                  cy="60"
                  r={gaugeRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="9"
                  className="text-white/[0.06]"
                />
                <circle
                  cx="60"
                  cy="60"
                  r={gaugeRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={`${gaugeDash} ${gaugeCirc}`}
                  className="text-status-success drop-shadow-[0_0_8px_rgba(94,234,212,0.45)]"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[28px] font-bold text-ink-strong tabular-nums leading-none">
                  {engagementRate !== null
                    ? `${engagementRate.toFixed(1).replace('.', ',')}%`
                    : `${engagedSharePct}%`}
                </span>
                <span className="mt-1.5 px-2.5 py-0.5 rounded-full bg-status-success/15 text-status-success text-[9px] font-semibold uppercase tracking-[0.12em]">
                  {engagementRate !== null && engagementRate >= 3 ? 'Saudável' : 'Ativo'}
                </span>
              </div>
            </div>
          </div>

          {/* 2 Bottom Stat Tiles */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl bg-canvas/80 border border-white/[0.06] px-3.5 py-2.5">
              <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-ink-secondary">
                Contas engajadas
              </p>
              <p className="text-[16px] font-bold text-ink-strong tabular-nums mt-1">
                {formatMetricCount(ig.accountsEngaged)}
              </p>
            </div>
            <div className="rounded-xl bg-accent/10 border border-accent/25 px-3.5 py-2.5">
              <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-accent">
                Visitas perfil
              </p>
              <p className="text-[16px] font-bold text-ink-strong tabular-nums mt-1">
                {formatMetricCount(ig.profileViews)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ROW 3: 3-Column Infographic Bento (Funnel | Format Mix Donut | Audience Split & Actions) */}
      {ig.hasData && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Card A: FUNIL DE CONTEÚDO (Trapezoid SVG) */}
          <div className="rounded-[24px] bg-surface border border-white/[0.07] p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink-secondary inline-flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                  <span>Performance de conteúdo</span>
                </p>
                <h3 className="text-[16px] uppercase tracking-[0.04em] mt-1 leading-none">
                  <span className="font-bold text-ink-strong">Funil</span>{' '}
                  <span className="font-light text-ink-secondary">Marketing</span>
                </h3>
              </div>
              <div className="text-right">
                <p className="text-[20px] font-bold text-accent tabular-nums leading-none">
                  {engagementRate !== null ? formatPercent(engagementRate) : '—'}
                </p>
                <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-ink-secondary mt-1">
                  Eficiência
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <FunnelTrapezoidSvg
                ratios={[
                  1,
                  Math.max(0.38, funnelStages[1].pct / 100),
                  Math.max(0.28, funnelStages[2].pct / 100 + 0.2),
                  0.24,
                ]}
              />
              <div className="flex-1 space-y-3.5 min-w-0">
                {funnelStages.map((stage) => (
                  <div key={stage.label} className="space-y-1">
                    <div className="flex items-center justify-between gap-1.5 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-[0.08em] text-ink-primary truncate">
                        <span className={`w-1.5 h-1.5 rounded-full ${stage.dotClass}`} />
                        <span>{stage.label}</span>
                      </span>
                      <span className="font-bold text-ink-strong tabular-nums shrink-0">
                        {formatMetricCount(stage.value)}
                      </span>
                    </div>
                    <div className="h-1 rounded-full bg-canvas overflow-hidden">
                      <div
                        className={`h-full rounded-full ${stage.dotClass}`}
                        style={{ width: `${Math.max(6, stage.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between">
              <span className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-ink-secondary">
                Taxa de engajamento final
              </span>
              <span className="text-[16px] font-bold text-accent tabular-nums">
                {engagementRate !== null ? formatPercent(engagementRate) : '—'}
              </span>
            </div>
          </div>

          {/* Card B: MIX DE FORMATOS (Segmented Thick Donut) */}
          <div className="rounded-[24px] bg-surface border border-white/[0.07] p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink-secondary inline-flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                  <span>Segmentação por formato</span>
                </p>
                <h3 className="text-[16px] uppercase tracking-[0.04em] mt-1 leading-none">
                  <span className="font-bold text-ink-strong">Mix de</span>{' '}
                  <span className="font-light text-ink-secondary">Formatos</span>
                </h3>
              </div>
              <div className="text-right">
                <p className="text-[20px] font-bold text-ink-strong tabular-nums leading-none">
                  {formatTotal > 0 ? formatNumberBR(formatTotal) : '—'}
                </p>
                <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-accent mt-1">
                  Volume total
                </p>
              </div>
            </div>

            {ig.mediaProductType ? (
              <div className="flex items-center gap-4">
                <SegmentedRingDonut
                  segments={formatSegments}
                  centerCount={formatItems.filter((f) => f.value > 0).length}
                />
                <div className="flex-1 space-y-2.5 min-w-0">
                  {formatItems.map((item) => {
                    const pct = formatTotal > 0 ? Math.round((item.value / formatTotal) * 100) : 0;
                    return (
                      <div key={item.key} className="space-y-1">
                        <div className="flex items-center justify-between gap-1.5 text-[11px] tabular-nums">
                          <span className="inline-flex items-center gap-1.5 uppercase tracking-[0.08em] text-ink-secondary truncate">
                            <span className={`w-1.5 h-1.5 rounded-full ${item.barClass}`} />
                            <span>{item.label}</span>
                          </span>
                          <span className="font-bold text-ink-strong shrink-0">
                            {pct}%
                            <span className="text-[10px] font-normal text-ink-secondary ml-1">
                              ({formatMetricCount(item.value)})
                            </span>
                          </span>
                        </div>
                        <div className="h-1 rounded-full bg-canvas overflow-hidden">
                          <div
                            className={`h-full rounded-full ${item.barClass}`}
                            style={{ width: `${Math.max(item.value > 0 ? 6 : 0, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center py-6 gap-2">
                <span className="w-9 h-9 rounded-xl bg-elevated border border-white/[0.06] inline-flex items-center justify-center text-ink-secondary">
                  <BarChart3 className="w-4 h-4" />
                </span>
                <p className="text-[10.5px] uppercase tracking-[0.14em] text-ink-secondary">
                  Sem dados
                </p>
              </div>
            )}

            <div className="pt-3 border-t border-white/[0.06] text-[9.5px] uppercase tracking-[0.14em] text-ink-secondary/60">
              Posts · Reels · Stories · Anúncios
            </div>
          </div>

          {/* Card C: SEGUIDORES X NÃO SEGUIDORES + AÇÕES DO PÚBLICO */}
          <div className="rounded-[24px] bg-surface border border-white/[0.07] p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink-secondary inline-flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-status-success" />
                  <span>Base vs descoberta</span>
                </p>
                <h3 className="text-[16px] uppercase tracking-[0.04em] mt-1 leading-none">
                  <span className="font-bold text-ink-strong">Seguidores x Não seguidores</span>
                </h3>
              </div>
              {followTotal > 0 && (
                <div className="text-right shrink-0">
                  <p className="text-[20px] font-bold text-status-success tabular-nums leading-none">
                    {nonFollowerPct}%
                  </p>
                  <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-ink-secondary mt-1">
                    Descoberta
                  </p>
                </div>
              )}
            </div>

            {ig.followType && followTotal > 0 ? (
              <div className="space-y-2.5">
                <div className="h-2 rounded-full bg-canvas overflow-hidden flex gap-0.5">
                  <div
                    className="h-full rounded-l-full bg-accent"
                    style={{ width: `${Math.max(4, followerPct)}%` }}
                  />
                  <div
                    className="h-full rounded-r-full bg-status-success"
                    style={{ width: `${Math.max(4, nonFollowerPct)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                  <span className="text-ink-primary">
                    Seguidores:{' '}
                    <strong className="text-ink-strong">
                      {formatMetricCount(ig.followType.FOLLOWER)}
                    </strong>
                  </span>
                  <span className="text-ink-primary">
                    Não seguidores:{' '}
                    <strong className="text-status-success">
                      {formatMetricCount(ig.followType.NON_FOLLOWER)}
                    </strong>
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-[10.5px] uppercase tracking-[0.14em] text-ink-secondary/70">
                Sem dados
              </p>
            )}

            {/* Compact Action Bars */}
            <div className="space-y-2 pt-2 border-t border-white/[0.06]">
              {actionRows.map((row) => {
                const n = typeof row.value === 'number' ? row.value : 0;
                const w = typeof row.value === 'number' && n > 0 ? Math.max(6, Math.round((n / maxAction) * 100)) : 0;
                return (
                  <div key={row.label} className="grid grid-cols-[108px_1fr_54px] items-center gap-2 text-[10.5px]">
                    <span className="uppercase tracking-[0.06em] text-ink-secondary truncate">
                      {row.label}
                    </span>
                    <div className="h-1.5 rounded-full bg-canvas overflow-hidden">
                      <div className="h-full rounded-full bg-accent/80" style={{ width: `${w}%` }} />
                    </div>
                    <span className="text-right font-semibold text-ink-strong tabular-nums">
                      {formatMetricCount(row.value)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ROW 4: Audience Demographics (PÚBLICO + GEOGRAFIA Podium) */}
      <AudienceProfileInfographic audience={ig.audience} />

      {/* ROW 5: Meta Ads Telemetry Strip */}
      {ads.hasData && (
        <div className="rounded-[24px] bg-surface border border-white/[0.07] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink-secondary inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                <span>Mídia paga sincronizada</span>
              </p>
              <h3 className="text-[17px] uppercase tracking-[0.04em] mt-1 leading-none">
                <span className="font-bold text-ink-strong">Meta Ads</span>{' '}
                <span className="font-light text-ink-secondary">Performance</span>
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em]">
              {adsCtr !== null && (
                <span className="px-2.5 py-1 rounded-lg bg-canvas border border-white/[0.07] text-accent tabular-nums">
                  CTR {formatPercent(adsCtr)}
                </span>
              )}
              {adsCpl !== null && (
                <span className="px-2.5 py-1 rounded-lg bg-canvas border border-white/[0.07] text-status-success tabular-nums">
                  CPL {formatCurrencyBRL(adsCpl)}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { label: 'Investimento', value: formatMetricCurrency(ads.spend), delta: ads.spendDelta },
              { label: 'Resultados', value: formatMetricCount(ads.leads), delta: ads.leadsDelta },
              { label: 'Alcance', value: formatMetricCount(ads.reach) },
              { label: 'Impressões', value: formatMetricCount(ads.impressions) },
              { label: 'Cliques', value: formatMetricCount(ads.clicks) },
            ].map((tile) => (
              <div
                key={tile.label}
                className="rounded-xl bg-canvas/75 border border-white/[0.06] px-3.5 py-3 space-y-1"
              >
                <p className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-ink-secondary">
                  {tile.label}
                </p>
                <div className="flex items-baseline gap-1.5 flex-wrap">
                  <p className="text-[18px] font-bold text-ink-strong tabular-nums">{tile.value}</p>
                  {typeof tile.delta === 'number' && Number.isFinite(tile.delta) && (
                    <span
                      className={`text-[10px] font-semibold tabular-nums ${
                        tile.delta >= 0 ? 'text-status-success' : 'text-status-danger'
                      }`}
                    >
                      {formatPercent(tile.delta, true)}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ROW 6: Recent Media Telemetry List (like FORMULÁRIOS ATIVOS) */}
      {safeMedia.length > 0 && (
        <div className="rounded-[24px] bg-surface border border-white/[0.07] p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink-secondary inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-status-success" />
                <span>Conteúdo publicado</span>
              </p>
              <h3 className="text-[17px] uppercase tracking-[0.04em] mt-1 leading-none">
                <span className="font-bold text-ink-strong">Publicações</span>{' '}
                <span className="font-light text-ink-secondary">Recentes</span>
              </h3>
            </div>
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-secondary tabular-nums">
              {safeMedia.slice(0, 6).length} peças
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {safeMedia.slice(0, 6).map((item) => {
              const m = (item.metrics ?? {}) as Record<string, unknown>;
              return (
                <div
                  key={item.media_id}
                  className="rounded-2xl bg-canvas/75 border border-white/[0.06] p-3.5 flex items-center gap-3.5 hover:border-accent/30 transition-colors"
                >
                  {item.thumbnail_url ? (
                    <img
                      src={item.thumbnail_url}
                      alt={item.caption?.slice(0, 40) || item.media_type}
                      className="w-14 h-14 rounded-xl object-cover shrink-0 border border-white/[0.08]"
                    />
                  ) : (
                    <span className="w-14 h-14 rounded-xl bg-elevated border border-white/[0.06] shrink-0 inline-flex items-center justify-center text-[10px] font-bold uppercase text-accent">
                      {item.media_type.slice(0, 4)}
                    </span>
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-accent">
                        <span className="w-1.5 h-1.5 rounded-full bg-status-success" />
                        <span>{item.media_type}</span>
                      </span>
                      <div className="flex items-center gap-2 text-[10px] text-ink-secondary tabular-nums">
                        {item.published_at && <span>{item.published_at.slice(0, 10)}</span>}
                        {item.permalink && (
                          <a
                            href={item.permalink}
                            target="_blank"
                            rel="noreferrer"
                            aria-label="Abrir publicação"
                            className="text-ink-secondary hover:text-accent transition-colors"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                    {item.caption && (
                      <p className="text-[12px] text-ink-primary line-clamp-1">{item.caption}</p>
                    )}
                    <div className="flex items-center gap-3 text-[10.5px] text-ink-secondary tabular-nums pt-0.5">
                      <span>
                        Alcance <strong className="text-ink-strong">{formatMetricCount(m.reach)}</strong>
                      </span>
                      <span>
                        Views <strong className="text-ink-strong">{formatMetricCount(m.views)}</strong>
                      </span>
                      <span>
                        Curtidas <strong className="text-ink-strong">{formatMetricCount(m.likes)}</strong>
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
