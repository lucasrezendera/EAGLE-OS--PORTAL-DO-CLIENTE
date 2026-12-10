import {
  formatCurrencyBRL,
  formatDateFull,
  formatNumberBR,
  formatPercent,
} from '../../../shared/formatters';
import type {
  BrandResults,
  MonthlyReportRecord,
  OperationResult,
} from '../../../shared/types/domain';
import { PdfDocumentBuilder, rgb } from './pdfBuilder';

const MARGIN_X = 40;
const CONTENT_WIDTH = 595.28 - MARGIN_X * 2;
const PAGE_BOTTOM_LIMIT = 785;

// Eagle OS palette adapted for crisp document export
const COLOR_CANVAS_DARK = rgb(15, 17, 21); // #0F1115
const COLOR_SURFACE_CARD = rgb(243, 245, 248); // #F3F5F8
const COLOR_SURFACE_ALT = rgb(248, 250, 252);
const COLOR_BORDER = rgb(218, 224, 232);
const COLOR_ACCENT_LIGHT = rgb(159, 220, 230); // #9FDCE6
const COLOR_ACCENT_TEAL = rgb(11, 127, 145); // #0B7F91
const COLOR_INK_STRONG = rgb(15, 20, 26); // #0F141A
const COLOR_INK_BODY = rgb(36, 46, 57); // #242E39
const COLOR_INK_MUTED = rgb(91, 104, 120); // #5B6878
const COLOR_INK_WHITE = rgb(242, 244, 247); // #F2F4F7
const COLOR_SUCCESS = rgb(15, 138, 108);
const COLOR_WARNING = rgb(180, 105, 14);
const COLOR_DANGER = rgb(201, 59, 59);

export interface MonthlyReportPdfInput {
  brandName: string;
  report: Pick<
    MonthlyReportRecord,
    'periodLabel' | 'closedAt' | 'summary' | 'highlights'
  >;
  results: BrandResults | null;
  generatedAtLabel?: string;
}

class ReportLayoutCursor {
  readonly doc = new PdfDocumentBuilder();
  y = 0;

  constructor(private readonly brandName: string, private readonly periodLabel: string) {}

  ensureSpace(neededHeight: number): void {
    if (this.y + neededHeight <= PAGE_BOTTOM_LIMIT) return;
    this.doc.addPage();
    this.drawContinuationHeader();
  }

  private drawContinuationHeader(): void {
    this.doc.drawRect(0, 0, this.doc.pageWidth, 36, { fill: COLOR_CANVAS_DARK });
    this.doc.drawRect(0, 36, this.doc.pageWidth, 2, { fill: COLOR_ACCENT_TEAL });
    this.doc.drawText('EAGLE OS · RELATÓRIO MENSAL', MARGIN_X, 23, {
      size: 9,
      bold: true,
      color: COLOR_ACCENT_LIGHT,
    });
    this.doc.drawText(`${this.brandName} · ${this.periodLabel}`, this.doc.pageWidth - MARGIN_X, 23, {
      size: 9,
      color: COLOR_INK_WHITE,
      align: 'right',
    });
    this.y = 58;
  }

  drawSectionTitle(title: string): void {
    this.ensureSpace(28);
    this.doc.drawRect(MARGIN_X, this.y, 3, 14, { fill: COLOR_ACCENT_TEAL });
    this.doc.drawText(title, MARGIN_X + 10, this.y + 11, {
      size: 12,
      bold: true,
      color: COLOR_INK_STRONG,
    });
    this.y += 22;
  }
}

function drawCoverHeader(cursor: ReportLayoutCursor, input: MonthlyReportPdfInput): void {
  const { doc } = cursor;
  doc.drawRect(0, 0, doc.pageWidth, 108, { fill: COLOR_CANVAS_DARK });
  doc.drawRect(0, 108, doc.pageWidth, 3, { fill: COLOR_ACCENT_LIGHT });

  doc.drawText('EAGLE OS · PORTAL DO CLIENTE', MARGIN_X, 30, {
    size: 9,
    bold: true,
    color: COLOR_ACCENT_LIGHT,
  });
  doc.drawText(`Relatório de Performance — ${input.report.periodLabel}`, MARGIN_X, 56, {
    size: 18,
    bold: true,
    color: COLOR_INK_WHITE,
  });
  doc.drawText(
    `Marca: ${input.brandName}   ·   Fechado em: ${formatDateFull(input.report.closedAt)}`,
    MARGIN_X,
    80,
    {
      size: 10,
      color: rgb(163, 174, 186),
    },
  );
  cursor.y = 128;
}

function drawExecutiveSummary(cursor: ReportLayoutCursor, input: MonthlyReportPdfInput): void {
  const { doc } = cursor;
  cursor.drawSectionTitle('Resumo executivo');

  const summaryLines = doc.wrapText(input.report.summary, CONTENT_WIDTH - 24, 9.5);
  const highlights = input.report.highlights.filter((h) => h.trim().length > 0);
  const boxHeight =
    20 +
    summaryLines.length * 14 +
    (highlights.length > 0 ? 16 + highlights.length * 14 : 0);

  cursor.ensureSpace(boxHeight + 8);
  doc.drawRect(MARGIN_X, cursor.y, CONTENT_WIDTH, boxHeight, {
    fill: COLOR_SURFACE_CARD,
    stroke: COLOR_BORDER,
  });

  let textY = cursor.y + 18;
  for (const line of summaryLines) {
    doc.drawText(line, MARGIN_X + 12, textY, { size: 9.5, color: COLOR_INK_BODY });
    textY += 14;
  }

  if (highlights.length > 0) {
    textY += 6;
    doc.drawText('Destaques do período:', MARGIN_X + 12, textY, {
      size: 9,
      bold: true,
      color: COLOR_ACCENT_TEAL,
    });
    textY += 14;
    for (const item of highlights) {
      doc.drawText(`• ${item}`, MARGIN_X + 16, textY, { size: 9, color: COLOR_INK_BODY });
      textY += 14;
    }
  }

  cursor.y += boxHeight + 18;
}

function drawKpiGrid(cursor: ReportLayoutCursor, results: BrandResults): void {
  const { doc } = cursor;
  cursor.drawSectionTitle(`Indicadores principais (${results.periodLabel})`);
  cursor.ensureSpace(136);

  const gap = 12;
  const cardW = (CONTENT_WIDTH - gap) / 2;
  const cardH = 58;

  const cards = [
    {
      label: 'Leads qualificados',
      value: formatNumberBR(results.kpis.qualifiedLeads.value),
      meta: `${formatPercent(results.kpis.qualifiedLeads.delta, true)} · Meta: ${formatNumberBR(results.kpis.qualifiedLeads.target)}`,
      accent: true,
    },
    {
      label: 'Alcance total',
      value: formatNumberBR(results.kpis.organicReach.value),
      meta: `${formatPercent(results.kpis.organicReach.delta, true)} vs. período anterior`,
      accent: false,
    },
    {
      label: 'Investimento em mídia',
      value: formatCurrencyBRL(results.kpis.paidInvestment.value),
      meta: `ROAS ${results.kpis.paidInvestment.roas.toFixed(1).replace('.', ',')}x`,
      accent: false,
    },
    {
      label: 'CPL médio',
      value: formatCurrencyBRL(results.kpis.avgCpl.value),
      meta: `${formatPercent(results.kpis.avgCpl.delta, true)} · Custo por lead`,
      accent: false,
    },
  ];

  cards.forEach((card, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = MARGIN_X + col * (cardW + gap);
    const y = cursor.y + row * (cardH + gap);

    doc.drawRect(x, y, cardW, cardH, {
      fill: card.accent ? COLOR_CANVAS_DARK : COLOR_SURFACE_CARD,
      stroke: card.accent ? COLOR_ACCENT_TEAL : COLOR_BORDER,
    });
    doc.drawText(card.label.toUpperCase(), x + 12, y + 16, {
      size: 7.5,
      bold: true,
      color: card.accent ? COLOR_ACCENT_LIGHT : COLOR_INK_MUTED,
    });
    doc.drawText(card.value, x + 12, y + 36, {
      size: 16,
      bold: true,
      color: card.accent ? COLOR_INK_WHITE : COLOR_INK_STRONG,
    });
    doc.drawText(card.meta, x + 12, y + 50, {
      size: 8,
      color: card.accent ? rgb(190, 200, 212) : COLOR_INK_MUTED,
    });
  });

  cursor.y += cardH * 2 + gap + 18;
}

function drawTimelineChart(cursor: ReportLayoutCursor, results: BrandResults): void {
  if (results.timeline.length === 0) return;
  const { doc } = cursor;
  cursor.drawSectionTitle('Evolução mensal de leads');

  const chartH = 148;
  cursor.ensureSpace(chartH + 12);

  doc.drawRect(MARGIN_X, cursor.y, CONTENT_WIDTH, chartH, {
    fill: COLOR_SURFACE_ALT,
    stroke: COLOR_BORDER,
  });

  // Legend
  doc.drawRect(MARGIN_X + 14, cursor.y + 12, 8, 8, { fill: COLOR_ACCENT_TEAL });
  doc.drawText('Leads atuais', MARGIN_X + 26, cursor.y + 19, { size: 8, color: COLOR_INK_BODY });
  doc.drawRect(MARGIN_X + 95, cursor.y + 12, 8, 8, { fill: rgb(186, 198, 212) });
  doc.drawText('Período anterior', MARGIN_X + 107, cursor.y + 19, {
    size: 8,
    color: COLOR_INK_MUTED,
  });

  const plotX = MARGIN_X + 20;
  const plotY = cursor.y + 32;
  const plotW = CONTENT_WIDTH - 40;
  const plotH = 86;
  const baselineY = plotY + plotH;

  doc.drawLine(plotX, baselineY, plotX + plotW, baselineY, COLOR_BORDER, 0.8);

  const maxLeads = Math.max(
    1,
    ...results.timeline.flatMap((pt) => [pt.currentLeads, pt.previousLeads]),
  );

  const points = results.timeline.slice(-8);
  const slotW = plotW / points.length;
  const barW = Math.min(18, Math.max(7, (slotW - 14) / 2));

  points.forEach((pt, idx) => {
    const centerX = plotX + slotW * idx + slotW / 2;
    const prevH = Math.max(2, (pt.previousLeads / maxLeads) * (plotH - 12));
    const currH = Math.max(2, (pt.currentLeads / maxLeads) * (plotH - 12));

    doc.drawRect(centerX - barW - 1.5, baselineY - prevH, barW, prevH, {
      fill: rgb(186, 198, 212),
    });
    doc.drawRect(centerX + 1.5, baselineY - currH, barW, currH, {
      fill: COLOR_ACCENT_TEAL,
    });

    doc.drawText(String(pt.currentLeads), centerX + 1.5 + barW / 2, baselineY - currH - 4, {
      size: 7,
      bold: true,
      color: COLOR_INK_STRONG,
      align: 'center',
    });
    doc.drawText(pt.label, centerX, baselineY + 13, {
      size: 7.5,
      color: COLOR_INK_MUTED,
      align: 'center',
    });
  });

  cursor.y += chartH + 18;
}

function drawChannelsTable(cursor: ReportLayoutCursor, results: BrandResults): void {
  if (results.channels.length === 0) return;
  const { doc } = cursor;
  cursor.drawSectionTitle('Desempenho por canal');

  const rowH = 22;
  const headerH = 24;
  cursor.ensureSpace(headerH + Math.min(results.channels.length, 3) * rowH + 12);

  const colPositions = {
    channel: MARGIN_X + 8,
    origin: MARGIN_X + 150,
    impressions: MARGIN_X + 275,
    leads: MARGIN_X + 335,
    conv: MARGIN_X + 395,
    invest: MARGIN_X + 465,
    delta: MARGIN_X + CONTENT_WIDTH - 8,
  };

  const drawTableHeader = () => {
    doc.drawRect(MARGIN_X, cursor.y, CONTENT_WIDTH, headerH, { fill: COLOR_CANVAS_DARK });
    const ty = cursor.y + 15;
    doc.drawText('Canal', colPositions.channel, ty, {
      size: 8,
      bold: true,
      color: COLOR_INK_WHITE,
    });
    doc.drawText('Origem', colPositions.origin, ty, {
      size: 8,
      bold: true,
      color: COLOR_INK_WHITE,
    });
    doc.drawText('Alcance/Imp.', colPositions.impressions, ty, {
      size: 8,
      bold: true,
      color: COLOR_INK_WHITE,
      align: 'right',
    });
    doc.drawText('Leads', colPositions.leads, ty, {
      size: 8,
      bold: true,
      color: COLOR_INK_WHITE,
      align: 'right',
    });
    doc.drawText('Conv.', colPositions.conv, ty, {
      size: 8,
      bold: true,
      color: COLOR_INK_WHITE,
      align: 'right',
    });
    doc.drawText('Invest.', colPositions.invest, ty, {
      size: 8,
      bold: true,
      color: COLOR_INK_WHITE,
      align: 'right',
    });
    doc.drawText('Var.', colPositions.delta, ty, {
      size: 8,
      bold: true,
      color: COLOR_INK_WHITE,
      align: 'right',
    });
    cursor.y += headerH;
  };

  drawTableHeader();

  results.channels.forEach((ch, idx) => {
    if (cursor.y + rowH > PAGE_BOTTOM_LIMIT) {
      doc.addPage();
      cursor.y = 58;
      drawTableHeader();
    }

    doc.drawRect(MARGIN_X, cursor.y, CONTENT_WIDTH, rowH, {
      fill: idx % 2 === 0 ? COLOR_SURFACE_ALT : rgb(255, 255, 255),
      stroke: COLOR_BORDER,
      lineWidth: 0.4,
    });

    const ty = cursor.y + 14;
    doc.drawText(ch.channel, colPositions.channel, ty, {
      size: 8.5,
      bold: true,
      color: COLOR_INK_STRONG,
    });
    doc.drawText(ch.origin === 'paid' ? 'Mídia paga' : 'Orgânico', colPositions.origin, ty, {
      size: 8,
      color: COLOR_INK_MUTED,
    });
    doc.drawText(formatNumberBR(ch.impressions), colPositions.impressions, ty, {
      size: 8.5,
      color: COLOR_INK_BODY,
      align: 'right',
    });
    doc.drawText(formatNumberBR(ch.leads), colPositions.leads, ty, {
      size: 8.5,
      bold: true,
      color: COLOR_ACCENT_TEAL,
      align: 'right',
    });
    doc.drawText(formatPercent(ch.conversionRate), colPositions.conv, ty, {
      size: 8.5,
      color: COLOR_INK_BODY,
      align: 'right',
    });
    doc.drawText(ch.investment ? formatCurrencyBRL(ch.investment) : '—', colPositions.invest, ty, {
      size: 8.5,
      color: COLOR_INK_BODY,
      align: 'right',
    });
    doc.drawText(formatPercent(ch.deltaPercent, true), colPositions.delta, ty, {
      size: 8.5,
      bold: true,
      color: ch.deltaPercent >= 0 ? COLOR_SUCCESS : COLOR_DANGER,
      align: 'right',
    });

    cursor.y += rowH;
  });

  cursor.y += 18;
}

function drawGoalsAndAnalysis(cursor: ReportLayoutCursor, results: BrandResults): void {
  const { doc } = cursor;

  if (results.goals.length > 0) {
    cursor.drawSectionTitle('Metas do ciclo');
    for (const goal of results.goals) {
      cursor.ensureSpace(34);
      const pct = Math.min(100, Math.round((goal.current / Math.max(goal.target, 1)) * 100));
      doc.drawText(
        `${goal.label} (${formatNumberBR(goal.current)} / ${formatNumberBR(goal.target)} ${goal.unit})`,
        MARGIN_X,
        cursor.y + 10,
        { size: 9, color: COLOR_INK_BODY },
      );
      doc.drawText(`${pct}%`, MARGIN_X + CONTENT_WIDTH, cursor.y + 10, {
        size: 9,
        bold: true,
        color: COLOR_INK_STRONG,
        align: 'right',
      });
      doc.drawRect(MARGIN_X, cursor.y + 15, CONTENT_WIDTH, 7, { fill: COLOR_SURFACE_CARD });
      const tone =
        goal.status === 'achieved'
          ? COLOR_SUCCESS
          : goal.status === 'attention'
            ? COLOR_WARNING
            : COLOR_ACCENT_TEAL;
      doc.drawRect(MARGIN_X, cursor.y + 15, Math.max(4, (CONTENT_WIDTH * pct) / 100), 7, {
        fill: tone,
      });
      cursor.y += 30;
    }
    cursor.y += 10;
  }

  if (results.agencyAnalysis.summary || results.agencyAnalysis.nextActions.length > 0) {
    cursor.drawSectionTitle('Leitura da equipe EAGLE');
    const lines = doc.wrapText(results.agencyAnalysis.summary, CONTENT_WIDTH - 24, 9);
    const actions = results.agencyAnalysis.nextActions;
    const h = 20 + lines.length * 13 + (actions.length > 0 ? 16 + actions.length * 13 : 0);
    cursor.ensureSpace(h + 8);
    doc.drawRect(MARGIN_X, cursor.y, CONTENT_WIDTH, h, {
      fill: COLOR_SURFACE_CARD,
      stroke: COLOR_BORDER,
    });

    let ty = cursor.y + 16;
    for (const line of lines) {
      doc.drawText(line, MARGIN_X + 12, ty, { size: 9, color: COLOR_INK_BODY });
      ty += 13;
    }
    if (actions.length > 0) {
      ty += 5;
      doc.drawText('Próximos passos:', MARGIN_X + 12, ty, {
        size: 8.5,
        bold: true,
        color: COLOR_ACCENT_TEAL,
      });
      ty += 13;
      for (const act of actions) {
        doc.drawText(`• ${act}`, MARGIN_X + 16, ty, { size: 8.5, color: COLOR_INK_BODY });
        ty += 13;
      }
    }
    cursor.y += h + 16;
  }
}

function drawFooters(doc: PdfDocumentBuilder, generatedAtLabel: string): void {
  const total = doc.pageCount;
  for (let i = 0; i < total; i++) {
    doc.setPage(i);
    doc.drawLine(MARGIN_X, 804, doc.pageWidth - MARGIN_X, 804, COLOR_BORDER, 0.6);
    doc.drawText(
      `Eagle Digital House · Eagle OS · Gerado em ${generatedAtLabel}`,
      MARGIN_X,
      820,
      { size: 8, color: COLOR_INK_MUTED },
    );
    doc.drawText(`Página ${i + 1} de ${total}`, doc.pageWidth - MARGIN_X, 820, {
      size: 8,
      color: COLOR_INK_MUTED,
      align: 'right',
    });
  }
}

/**
 * Generates a real binary PDF (Uint8Array) for a monthly performance report.
 */
export function generateMonthlyReportPdf(input: MonthlyReportPdfInput): Uint8Array {
  const cursor = new ReportLayoutCursor(input.brandName, input.report.periodLabel);
  drawCoverHeader(cursor, input);
  drawExecutiveSummary(cursor, input);

  if (input.results) {
    drawKpiGrid(cursor, input.results);
    drawTimelineChart(cursor, input.results);
    drawChannelsTable(cursor, input.results);
    drawGoalsAndAnalysis(cursor, input.results);
  }

  const generatedAt = input.generatedAtLabel ?? new Date().toLocaleString('pt-BR');
  drawFooters(cursor.doc, generatedAt);
  return cursor.doc.build();
}

export function buildReportPdfFileName(brandId: string, periodLabel: string): string {
  const safePeriod = periodLabel
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `Relatorio_${brandId}_${safePeriod || 'mensal'}.pdf`;
}

export function downloadMonthlyReportPdf(
  input: MonthlyReportPdfInput & { brandId: string },
): OperationResult<{ byteLength: number; fileName: string }> {
  try {
    if (typeof document === 'undefined' || typeof URL === 'undefined') {
      return {
        ok: false,
        message: 'Ambiente sem suporte a download de PDF no navegador.',
      };
    }
    const bytes = generateMonthlyReportPdf(input);
    const fileName = buildReportPdfFileName(input.brandId, input.report.periodLabel);
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);

    return {
      ok: true,
      data: { byteLength: bytes.byteLength, fileName },
    };
  } catch {
    return {
      ok: false,
      message: 'Não foi possível gerar o arquivo PDF neste navegador.',
    };
  }
}
