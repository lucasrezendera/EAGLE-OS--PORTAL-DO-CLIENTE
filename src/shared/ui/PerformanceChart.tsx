import { useState } from 'react';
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

export function PerformanceChart({
  data,
  metric,
  showComparison,
  compact = false,
}: PerformanceChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(
    data.length > 1 ? data.length - 2 : 0,
  );
  const [viewAsTable, setViewAsTable] = useState(false);

  const width = 620;
  const height = compact ? 185 : 225;
  const padX = 24;
  const padTop = 20;
  const padBottom = 34;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const currentSeries = data.map((d) =>
    metric === 'leads' ? d.currentLeads : d.organicReach + d.paidReach,
  );
  const prevSeries = data.map((d) =>
    metric === 'leads' ? d.previousLeads : d.organicReach,
  );

  const maxVal = Math.max(...currentSeries, ...prevSeries, 1) * 1.18;

  const getPoint = (idx: number, val: number) => {
    const x = padX + (data.length > 1 ? (idx / (data.length - 1)) * plotW : plotW / 2);
    const y = padTop + plotH - (val / maxVal) * plotH;
    return { x, y };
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
  const areaPath = `${currentPath} L ${padX + plotW} ${padTop + plotH} L ${padX} ${padTop + plotH} Z`;

  const activeIndex = Math.min(hoveredIdx ?? 0, Math.max(0, data.length - 1));
  const activeDatum = data[activeIndex];
  const activePt = getPoint(activeIndex, currentSeries[activeIndex] ?? 0);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        {activeDatum && !viewAsTable ? (
          <div className="flex flex-wrap items-center gap-2">
            {showComparison && (
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-elevated text-[12px] text-ink-secondary tabular-nums">
                {metric === 'leads'
                  ? `${formatNumberBR(activeDatum.previousLeads)} ant.`
                  : `${formatNumberBR(activeDatum.organicReach)} org.`}
              </span>
            )}
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-accent text-ink-on-accent text-[12px] font-semibold tabular-nums">
              {metric === 'leads'
                ? `${formatNumberBR(activeDatum.currentLeads)} leads`
                : `${formatNumberBR(activeDatum.organicReach + activeDatum.paidReach)} alcance`}
            </span>
            {!compact && (
              <span className="text-[12px] text-ink-secondary tabular-nums pl-1">
                Mídia {formatCurrencyBRL(activeDatum.investment)}
              </span>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-4 text-[12px] text-ink-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 bg-accent inline-block" />
              <span>Atual</span>
            </span>
            {showComparison && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-ink-secondary/50 inline-block" />
                <span>Anterior</span>
              </span>
            )}
          </div>
        )}

        {!compact && (
          <button
            type="button"
            onClick={() => setViewAsTable((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 h-7 rounded-full bg-elevated text-[12px] font-medium text-ink-primary hover:text-accent transition-colors shrink-0 whitespace-nowrap"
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
                <th className="py-2.5 pr-4 font-medium">Mês</th>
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
        <div className="relative">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto overflow-visible"
            role="img"
            aria-label="Evolução de performance mensal"
          >
            <defs>
              <linearGradient id="eagleCyanArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent-primary)" stopOpacity="0.16" />
                <stop offset="100%" stopColor="var(--accent-primary)" stopOpacity="0" />
              </linearGradient>
            </defs>

            <path d={areaPath} fill="url(#eagleCyanArea)" />

            {showComparison && (
              <path
                d={prevPath}
                fill="none"
                stroke="var(--ink-secondary)"
                strokeOpacity="0.38"
                strokeWidth="1.5"
                strokeDasharray="3 4"
              />
            )}

            <path d={currentPath} fill="none" stroke="var(--ink-primary)" strokeWidth="2.2" />

            <line
              x1={activePt.x}
              x2={activePt.x}
              y1={padTop}
              y2={padTop + plotH}
              stroke="var(--accent-primary)"
              strokeOpacity="0.4"
              strokeWidth="1"
            />

            {data.map((d, idx) => {
              const pt = getPoint(idx, currentSeries[idx]);
              const isSelected = idx === activeIndex;
              return (
                <g key={d.label}>
                  {isSelected && (
                    <>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={8}
                        fill="var(--accent-primary)"
                        fillOpacity="0.18"
                      />
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={4.5}
                        fill="var(--surface-primary)"
                        stroke="var(--accent-primary)"
                        strokeWidth={2.5}
                      />
                    </>
                  )}

                  {isSelected ? (
                    <g>
                      <rect
                        x={pt.x - 20}
                        y={height - 23}
                        width={40}
                        height={21}
                        rx={10.5}
                        fill="var(--surface-contrast)"
                      />
                      <text
                        x={pt.x}
                        y={height - 8.5}
                        textAnchor="middle"
                        fill="var(--ink-on-accent)"
                        fontSize="11.5"
                        fontWeight="600"
                      >
                        {d.label}
                      </text>
                    </g>
                  ) : (
                    <text
                      x={pt.x}
                      y={height - 9}
                      textAnchor="middle"
                      fill="var(--ink-secondary)"
                      fontSize="11.5"
                      fontWeight="400"
                    >
                      {d.label}
                    </text>
                  )}

                  <rect
                    x={pt.x - 32}
                    y={padTop}
                    width="64"
                    height={plotH + 30}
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
