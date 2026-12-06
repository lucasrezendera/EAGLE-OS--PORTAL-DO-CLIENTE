import React, { useState } from 'react';
import { PerformancePoint } from '../../types/portal';
import { formatCurrencyBRL, formatNumberBR } from '../../utils/formatters';
import { BarChart3, Table2 } from 'lucide-react';

interface PerformanceChartProps {
  data: PerformancePoint[];
  metric: 'leads' | 'reach';
  showComparison: boolean;
}

export function PerformanceChart({ data, metric, showComparison }: PerformanceChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(data.length > 1 ? data.length - 2 : 0);
  const [viewAsTable, setViewAsTable] = useState(false);

  const width = 680;
  const height = 220;
  const padX = 28;
  const padTop = 26;
  const padBottom = 30;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const currentSeries = data.map((d) =>
    metric === 'leads' ? d.currentLeads : d.organicReach + d.paidReach,
  );
  const prevSeries = data.map((d) =>
    metric === 'leads' ? d.previousLeads : d.organicReach,
  );

  const maxVal = Math.max(...currentSeries, ...prevSeries, 1) * 1.15;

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

  const activeIndex = hoveredIdx ?? 0;
  const activeDatum = data[activeIndex];
  const activePt = getPoint(activeIndex, currentSeries[activeIndex] ?? 0);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-5 text-[12px] text-[#A3AEBA]">
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-0.5 bg-[#9FDCE6] inline-block" />
            <span>{metric === 'leads' ? 'Período atual (leads)' : 'Alcance total (orgânico + pago)'}</span>
          </span>
          {showComparison && (
            <span className="inline-flex items-center gap-2">
              <span className="w-3 h-0.5 bg-[#A3AEBA]/50 inline-block" />
              <span>{metric === 'leads' ? 'Período anterior' : 'Parcela orgânica'}</span>
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setViewAsTable((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#A3AEBA] hover:text-[#F2F4F7] transition-colors"
        >
          {viewAsTable ? (
            <>
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Ver gráfico</span>
            </>
          ) : (
            <>
              <Table2 className="w-3.5 h-3.5" />
              <span>Ver em tabela</span>
            </>
          )}
        </button>
      </div>

      {viewAsTable ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-white/[0.08] text-[#A3AEBA]">
                <th className="py-2.5 pr-4 font-medium">Mês</th>
                <th className="py-2.5 px-3 font-medium text-right">Leads atual</th>
                <th className="py-2.5 px-3 font-medium text-right">Leads anterior</th>
                <th className="py-2.5 px-3 font-medium text-right">Alcance orgânico</th>
                <th className="py-2.5 px-3 font-medium text-right">Alcance pago</th>
                <th className="py-2.5 pl-3 font-medium text-right">Investimento</th>
              </tr>
            </thead>
            <tbody>
              {data.map((row) => (
                <tr key={row.label} className="border-b border-white/[0.04] hover:bg-white/[0.02]">
                  <td className="py-2.5 pr-4 font-medium text-[#F2F4F7]">{row.label}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-[#9FDCE6] font-medium">
                    {formatNumberBR(row.currentLeads)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-[#A3AEBA]">
                    {formatNumberBR(row.previousLeads)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-[#E6E9ED]">
                    {formatNumberBR(row.organicReach)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-[#E6E9ED]">
                    {formatNumberBR(row.paidReach)}
                  </td>
                  <td className="py-2.5 pl-3 text-right tabular-nums text-[#E6E9ED]">
                    {formatCurrencyBRL(row.investment)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          {activeDatum && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] mb-3 px-3.5 py-2 rounded-[12px] bg-[#1C2129] border border-white/[0.06]">
              <span className="font-semibold text-[#F2F4F7]">{activeDatum.label}</span>
              <span className="text-[#9FDCE6] tabular-nums font-medium">
                {metric === 'leads'
                  ? `${formatNumberBR(activeDatum.currentLeads)} leads`
                  : `${formatNumberBR(activeDatum.organicReach + activeDatum.paidReach)} alcance total`}
              </span>
              {showComparison && (
                <span className="text-[#A3AEBA] tabular-nums">
                  {metric === 'leads'
                    ? `Anterior: ${formatNumberBR(activeDatum.previousLeads)}`
                    : `Orgânico: ${formatNumberBR(activeDatum.organicReach)}`}
                </span>
              )}
              <span className="text-[#A3AEBA] tabular-nums ml-auto">
                Mídia paga: {formatCurrencyBRL(activeDatum.investment)}
              </span>
            </div>
          )}

          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto overflow-visible"
            role="img"
            aria-label="Evolução de performance mensal"
          >
            <defs>
              <linearGradient id="eagleCyanArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#9FDCE6" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#9FDCE6" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Horizontal grid hairlines */}
            {[0, 0.33, 0.66, 1].map((ratio) => {
              const y = padTop + plotH * ratio;
              return (
                <line
                  key={ratio}
                  x1={padX}
                  x2={width - padX}
                  y1={y}
                  y2={y}
                  stroke="rgba(255,255,255,0.06)"
                  strokeWidth="1"
                />
              );
            })}

            <path d={areaPath} fill="url(#eagleCyanArea)" />

            {showComparison && (
              <path
                d={prevPath}
                fill="none"
                stroke="rgba(163, 174, 186, 0.45)"
                strokeWidth="1.75"
                strokeDasharray="4 4"
              />
            )}

            <path d={currentPath} fill="none" stroke="#9FDCE6" strokeWidth="2.5" />

            {/* Vertical guide on active point */}
            <line
              x1={activePt.x}
              x2={activePt.x}
              y1={padTop}
              y2={padTop + plotH}
              stroke="rgba(159, 220, 230, 0.25)"
              strokeDasharray="3 3"
            />

            {data.map((d, idx) => {
              const pt = getPoint(idx, currentSeries[idx]);
              const isSelected = idx === activeIndex;
              return (
                <g key={d.label}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isSelected ? 5.5 : 3.5}
                    fill={isSelected ? '#0F1115' : '#9FDCE6'}
                    stroke="#9FDCE6"
                    strokeWidth={isSelected ? 2.5 : 1}
                  />
                  <text
                    x={pt.x}
                    y={height - 8}
                    textAnchor="middle"
                    fill={isSelected ? '#F2F4F7' : '#A3AEBA'}
                    fontSize="12"
                    fontWeight={isSelected ? '600' : '400'}
                  >
                    {d.label}
                  </text>
                  {/* Wide hit target for keyboard & mouse inspection */}
                  <rect
                    x={pt.x - 28}
                    y={padTop}
                    width="56"
                    height={plotH + 24}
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
