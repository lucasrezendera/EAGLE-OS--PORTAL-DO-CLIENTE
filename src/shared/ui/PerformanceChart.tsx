import { useId, useState } from 'react';
import { BarChart3, Table2 } from 'lucide-react';
import { formatCurrencyBRL, formatNumberBR } from '../formatters';

export interface PerformanceChartPoint {
  label: string;
  currentLeads: number;
  previousLeads: number;
  organicReach: number;
  paidReach: number;
  investment: number;
}

export interface PerformanceChartProps {
  data: PerformanceChartPoint[];
  metric: 'leads' | 'reach';
  showComparison: boolean;
  compact?: boolean;
}

function formatCompactAxis(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0';
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace('.0', '')}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace('.0', '')}k`;
  return String(Math.round(value));
}

export function PerformanceChart({
  data,
  metric,
  showComparison,
  compact = false,
}: PerformanceChartProps) {
  const uid = useId().replace(/:/g, '');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(
    data.length > 0 ? data.length - 1 : 0,
  );
  const [viewAsTable, setViewAsTable] = useState(false);

  const width = 680;
  const height = compact ? 196 : 244;
  const padLeft = 44;
  const padRight = 18;
  const padTop = 22;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const safeNum = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };

  const currentSeries = data.map((d) =>
    metric === 'leads'
      ? safeNum(d.currentLeads)
      : safeNum(d.organicReach) + safeNum(d.paidReach),
  );
  const prevSeries = data.map((d) =>
    metric === 'leads' ? safeNum(d.previousLeads) : safeNum(d.organicReach),
  );

  const rawMax = Math.max(...currentSeries, ...(showComparison ? prevSeries : [0]), 1);
  const safeMax = Number.isFinite(rawMax) && rawMax > 0 ? rawMax * 1.15 : 1;

  const getPoint = (idx: number, val: number) => {
    const safeVal = Number.isFinite(val) ? val : 0;
    const x = padLeft + (data.length > 1 ? (idx / (data.length - 1)) * plotW : plotW / 2);
    const y = padTop + plotH - (safeVal / safeMax) * plotH;
    return {
      x: Number.isFinite(x) ? x : padLeft,
      y: Number.isFinite(y) ? y : padTop + plotH,
    };
  };

  const buildSmoothPath = (series: number[]) => {
    if (series.length === 0) return '';
    const pts = series.map((v, i) => getPoint(i, v));
    return pts.reduce((acc, pt, i) => {
      if (i === 0) return `M ${pt.x} ${pt.y}`;
      const prev = pts[i - 1];
      const cx = (prev.x + pt.x) / 2;
      return `${acc} C ${cx} ${prev.y}, ${cx} ${pt.y}, ${pt.x} ${pt.y}`;
    }, '');
  };

  const currentPath = buildSmoothPath(currentSeries);
  const prevPath = buildSmoothPath(prevSeries);
  const firstPt = getPoint(0, currentSeries[0] ?? 0);
  const lastPt = getPoint(Math.max(0, data.length - 1), currentSeries[data.length - 1] ?? 0);
  const areaPath =
    currentSeries.length > 0
      ? `${currentPath} L ${lastPt.x} ${padTop + plotH} L ${firstPt.x} ${padTop + plotH} Z`
      : '';

  const activeIndex = Math.min(hoveredIdx ?? 0, Math.max(0, data.length - 1));
  const activeDatum = data[activeIndex];
  const activePt = getPoint(activeIndex, currentSeries[activeIndex] ?? 0);

  // Gridlines at 0%, 33%, 66%, 100%
  const gridTicks = [0, 0.33, 0.66, 1].map((ratio) => ({
    y: padTop + plotH * (1 - ratio),
    label: formatCompactAxis(safeMax * ratio),
  }));

  // Thin out X-axis labels cleanly when there are many daily points
  const maxVisibleLabels = compact ? 6 : 8;
  const labelStep =
    data.length <= maxVisibleLabels ? 1 : Math.ceil(data.length / maxVisibleLabels);

  const hitWidth = data.length > 1 ? Math.max(14, plotW / data.length) : plotW;
  const areaGradId = `eagleArea-${uid}`;
  const lineGradId = `eagleLine-${uid}`;
  const glowFilterId = `eagleGlow-${uid}`;
  const tooltipLeftPct = Math.max(14, Math.min(86, (activePt.x / width) * 100));

  return (
    <div className="space-y-3">
      {/* Top Pill Summary + Table Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {activeDatum && !viewAsTable ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent text-ink-on-accent text-[12px] font-semibold tabular-nums shadow-sm">
              {activeDatum.label ? <span>{activeDatum.label} ·</span> : null}
              <span>
                {metric === 'leads'
                  ? `${formatNumberBR(safeNum(activeDatum.currentLeads))} leads`
                  : `${formatNumberBR(safeNum(activeDatum.organicReach) + safeNum(activeDatum.paidReach))} alcance`}
              </span>
            </span>
            {showComparison && (
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-elevated border border-white/[0.06] text-[12px] text-ink-secondary tabular-nums">
                {metric === 'leads'
                  ? `${formatNumberBR(safeNum(activeDatum.previousLeads))} ant.`
                  : `${formatNumberBR(safeNum(activeDatum.organicReach))} org.`}
              </span>
            )}
            {!compact && safeNum(activeDatum.investment) > 0 && (
              <span className="text-[12px] text-ink-secondary tabular-nums pl-1">
                Mídia {formatCurrencyBRL(safeNum(activeDatum.investment))}
              </span>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-4 text-[12px] text-ink-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 bg-accent inline-block rounded-full" />
              <span>Atual</span>
            </span>
            {showComparison && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-ink-secondary/50 inline-block rounded-full" />
                <span>Anterior</span>
              </span>
            )}
          </div>
        )}

        {!compact && (
          <button
            type="button"
            onClick={() => setViewAsTable((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 h-7 rounded-full bg-elevated border border-white/[0.06] text-[12px] font-medium text-ink-primary hover:text-accent transition-colors shrink-0 whitespace-nowrap cursor-pointer"
          >
            {viewAsTable ? (
              <>
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Gráfico</span>
              </>
            ) : (
              <>
                <Table2 className="w-3.5 h-3.5" />
                <span>Tabela</span>
              </>
            )}
          </button>
        )}
      </div>

      {viewAsTable && !compact ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-white/[0.08] text-ink-secondary">
                <th className="py-2.5 pr-4 font-medium">Período</th>
                <th className="py-2.5 px-3 font-medium text-right">Leads</th>
                <th className="py-2.5 px-3 font-medium text-right">Anterior</th>
                <th className="py-2.5 px-3 font-medium text-right">Orgânico</th>
                <th className="py-2.5 px-3 font-medium text-right">Pago</th>
                <th className="py-2.5 pl-3 font-medium text-right">Mídia</th>
              </tr>
            </thead>
            <tbody>
              {data.map((row) => (
                <tr key={row.label} className="border-b border-white/[0.04] hover:bg-white/[0.02]">
                  <td className="py-2.5 pr-4 font-medium text-ink-strong">{row.label}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-accent font-medium">
                    {formatNumberBR(row.currentLeads)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-ink-secondary">
                    {formatNumberBR(row.previousLeads)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-ink-primary">
                    {formatNumberBR(row.organicReach)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-ink-primary">
                    {formatNumberBR(row.paidReach)}
                  </td>
                  <td className="py-2.5 pl-3 text-right tabular-nums text-ink-primary">
                    {formatCurrencyBRL(row.investment)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative pt-2">
          {/* Floating Glass Tooltip above active point */}
          {activeDatum && !compact && (
            <div
              className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 px-3 py-1.5 rounded-xl bg-surface/95 backdrop-blur-md border border-accent/30 shadow-lg transition-all duration-150"
              style={{ left: `${tooltipLeftPct}%` }}
            >
              <div className="flex items-center gap-2 text-[11.5px] whitespace-nowrap">
                <span className="font-semibold text-ink-strong">{activeDatum.label}</span>
                <span className="text-accent font-semibold tabular-nums">
                  {metric === 'leads'
                    ? `${formatNumberBR(safeNum(activeDatum.currentLeads))} leads`
                    : `${formatNumberBR(safeNum(activeDatum.organicReach) + safeNum(activeDatum.paidReach))} alcance`}
                </span>
              </div>
            </div>
          )}

          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto overflow-visible"
            role="img"
            aria-label="Evolução de performance"
          >
            <defs>
              <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent-primary)" stopOpacity="0.32" />
                <stop offset="60%" stopColor="var(--accent-primary)" stopOpacity="0.07" />
                <stop offset="100%" stopColor="var(--accent-primary)" stopOpacity="0" />
              </linearGradient>
              <linearGradient id={lineGradId} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="var(--accent-primary)" stopOpacity="0.8" />
                <stop offset="50%" stopColor="var(--accent-primary)" stopOpacity="1" />
                <stop offset="100%" stopColor="var(--accent-hover)" stopOpacity="1" />
              </linearGradient>
              <filter id={glowFilterId} x="-10%" y="-20%" width="120%" height="140%">
                <feGaussianBlur stdDeviation="2.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Horizontal Gridlines & Y-Axis Labels */}
            {gridTicks.map((tick, i) => (
              <g key={i}>
                <line
                  x1={padLeft}
                  x2={padLeft + plotW}
                  y1={tick.y}
                  y2={tick.y}
                  stroke="var(--ink-secondary)"
                  strokeOpacity={i === 0 ? 0.16 : 0.08}
                  strokeDasharray={i === 0 ? undefined : '4 4'}
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={tick.y + 3.5}
                  textAnchor="end"
                  fill="var(--ink-secondary)"
                  fillOpacity="0.7"
                  fontSize="10.5"
                >
                  {tick.label}
                </text>
              </g>
            ))}

            {/* Area Fill */}
            {areaPath && <path d={areaPath} fill={`url(#${areaGradId})`} />}

            {/* Comparison Dashed Line */}
            {showComparison && prevPath && (
              <path
                d={prevPath}
                fill="none"
                stroke="var(--ink-secondary)"
                strokeOpacity="0.42"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
            )}

            {/* Main Gradient Stroke with Subtle Glow */}
            {currentPath && (
              <path
                d={currentPath}
                fill="none"
                stroke={`url(#${lineGradId})`}
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                filter={`url(#${glowFilterId})`}
              />
            )}

            {/* Active Vertical Guide Line */}
            <line
              x1={activePt.x}
              x2={activePt.x}
              y1={padTop}
              y2={padTop + plotH}
              stroke="var(--accent-primary)"
              strokeOpacity="0.35"
              strokeWidth="1"
              strokeDasharray="3 3"
            />

            {/* Data Points, X-axis Labels & Hover Targets */}
            {data.map((d, idx) => {
              const pt = getPoint(idx, currentSeries[idx] ?? 0);
              const isSelected = idx === activeIndex;
              const showXLabel =
                isSelected || idx === 0 || idx === data.length - 1 || idx % labelStep === 0;

              return (
                <g key={`${d.label}-${idx}`}>
                  {/* Subtle dot on every point when compact/sparse */}
                  {!isSelected && data.length <= 14 && (
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={2.5}
                      fill="var(--surface-primary)"
                      stroke="var(--accent-primary)"
                      strokeOpacity="0.65"
                      strokeWidth={1.5}
                    />
                  )}

                  {isSelected && (
                    <>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={10}
                        fill="var(--accent-primary)"
                        fillOpacity="0.16"
                      />
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={4.8}
                        fill="var(--surface-primary)"
                        stroke="var(--accent-primary)"
                        strokeWidth={2.5}
                      />
                    </>
                  )}

                  {showXLabel && (
                    <text
                      x={pt.x}
                      y={height - 10}
                      textAnchor="middle"
                      fill={isSelected ? 'var(--accent-primary)' : 'var(--ink-secondary)'}
                      fontSize="11"
                      fontWeight={isSelected ? '600' : '400'}
                    >
                      {d.label}
                    </text>
                  )}

                  <rect
                    x={pt.x - hitWidth / 2}
                    y={padTop}
                    width={hitWidth}
                    height={plotH + 28}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onClick={() => setHoveredIdx(idx)}
                  />
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
}
