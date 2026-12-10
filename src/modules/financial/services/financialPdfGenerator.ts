import type { InvoiceRecord } from '../../../shared/types/domain';
import { formatCurrencyBRL, formatDateFull, formatDateTime } from '../../../shared/formatters';
import { PdfDocumentBuilder, rgb } from '../../results/services/pdfBuilder';

const MARGIN_X = 44;
const CONTENT_WIDTH = 595.28 - MARGIN_X * 2;
const PAGE_BOTTOM_LIMIT = 778;

const COLOR_INK_STRONG = rgb(18, 24, 34);
const COLOR_INK_SECONDARY = rgb(95, 108, 128);
const COLOR_ACCENT = rgb(198, 146, 58);
const COLOR_DARK_HEADER = rgb(20, 26, 36);
const COLOR_SURFACE = rgb(246, 247, 250);
const COLOR_BORDER = rgb(224, 228, 236);
const COLOR_SUCCESS = rgb(22, 138, 78);
const COLOR_WARNING = rgb(186, 118, 24);
const COLOR_DANGER = rgb(196, 56, 56);
const COLOR_WHITE = rgb(255, 255, 255);

export interface FinancialPdfInput {
  invoice: InvoiceRecord;
  brandName: string;
  generatedAtLabel?: string;
}

export interface PdfDownloadResult {
  ok: boolean;
  fileName?: string;
  message?: string;
}

function sanitizeFileSegment(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function getStatusDisplay(status: InvoiceRecord['status']): {
  label: string;
  color: ReturnType<typeof rgb>;
} {
  switch (status) {
    case 'paid':
      return { label: 'PAGA / QUITADA', color: COLOR_SUCCESS };
    case 'awaiting_confirmation':
      return { label: 'AGUARDANDO CONFIRMACAO', color: COLOR_WARNING };
    case 'overdue':
      return { label: 'VENCIDA', color: COLOR_DANGER };
    case 'upcoming':
      return { label: 'A VENCER', color: COLOR_INK_SECONDARY };
    case 'open':
    default:
      return { label: 'EM ABERTO', color: COLOR_ACCENT };
  }
}

function drawHeaderBanner(
  doc: PdfDocumentBuilder,
  title: string,
  subtitle: string,
  badgeText: string,
  badgeColor: ReturnType<typeof rgb>,
): number {
  doc.drawRect(0, 0, doc.pageWidth, 96, { fill: COLOR_DARK_HEADER });
  doc.drawRect(0, 96, doc.pageWidth, 3, { fill: COLOR_ACCENT });

  doc.drawText('EAGLE DIGITAL HOUSE · PORTAL DO CLIENTE', MARGIN_X, 28, {
    size: 8.5,
    bold: true,
    color: COLOR_ACCENT,
  });
  doc.drawText(title, MARGIN_X, 52, {
    size: 18,
    bold: true,
    color: COLOR_WHITE,
  });
  doc.drawText(subtitle, MARGIN_X, 72, {
    size: 10,
    color: rgb(198, 206, 220),
  });

  const badgeWidth = Math.max(120, doc.estimateTextWidth(badgeText, 8.5, true) + 22);
  const badgeX = doc.pageWidth - MARGIN_X - badgeWidth;
  doc.drawRect(badgeX, 36, badgeWidth, 24, { fill: badgeColor });
  doc.drawText(badgeText, badgeX + badgeWidth / 2, 51, {
    size: 8.5,
    bold: true,
    color: COLOR_WHITE,
    align: 'center',
  });

  return 122;
}

function drawKeyValueRow(
  doc: PdfDocumentBuilder,
  y: number,
  label: string,
  value: string,
  options: { boldValue?: boolean; valueColor?: ReturnType<typeof rgb> } = {},
): number {
  doc.drawText(label, MARGIN_X + 14, y, {
    size: 9.5,
    color: COLOR_INK_SECONDARY,
  });
  doc.drawText(value, doc.pageWidth - MARGIN_X - 14, y, {
    size: 10,
    bold: options.boldValue,
    color: options.valueColor ?? COLOR_INK_STRONG,
    align: 'right',
  });
  return y + 20;
}

function drawWrappedBlock(
  doc: PdfDocumentBuilder,
  startY: number,
  heading: string,
  body: string,
  mono = false,
): number {
  let y = startY;
  if (y > PAGE_BOTTOM_LIMIT - 60) {
    doc.addPage();
    y = 48;
  }

  doc.drawText(heading, MARGIN_X, y, {
    size: 10.5,
    bold: true,
    color: COLOR_INK_STRONG,
  });
  y += 14;

  const lines = doc.wrapText(body, CONTENT_WIDTH - 28, mono ? 8.5 : 9.5, false);
  const boxHeight = Math.max(36, lines.length * 13 + 18);

  if (y + boxHeight > PAGE_BOTTOM_LIMIT) {
    doc.addPage();
    y = 48;
  }

  doc.drawRect(MARGIN_X, y, CONTENT_WIDTH, boxHeight, {
    fill: COLOR_SURFACE,
    stroke: COLOR_BORDER,
  });

  let lineY = y + 16;
  for (const line of lines) {
    doc.drawText(line, MARGIN_X + 14, lineY, {
      size: mono ? 8.5 : 9.5,
      color: COLOR_INK_STRONG,
    });
    lineY += 13;
  }

  return y + boxHeight + 16;
}

function drawFooter(doc: PdfDocumentBuilder, generatedAtLabel: string): void {
  const total = doc.pageCount;
  for (let i = 0; i < total; i++) {
    doc.setPage(i);
    doc.drawLine(MARGIN_X, 796, doc.pageWidth - MARGIN_X, 796, COLOR_BORDER, 0.75);
    doc.drawText(
      `Documento emitido pelo Portal do Cliente Eagle Digital House · ${generatedAtLabel}`,
      MARGIN_X,
      812,
      { size: 8, color: COLOR_INK_SECONDARY },
    );
    doc.drawText(`Pagina ${i + 1} de ${total}`, doc.pageWidth - MARGIN_X, 812, {
      size: 8,
      color: COLOR_INK_SECONDARY,
      align: 'right',
    });
  }
}

export function buildInvoicePdfFileName(invoiceNumber: string): string {
  const safe = sanitizeFileSegment(invoiceNumber || 'fatura');
  return `Fatura_${safe || 'documento'}.pdf`;
}

export function buildReceiptPdfFileName(invoiceNumber: string): string {
  const safe = sanitizeFileSegment(invoiceNumber || 'recibo');
  return `Recibo_${safe || 'pagamento'}.pdf`;
}

export function generateInvoicePdf(input: FinancialPdfInput): Uint8Array {
  const { invoice, brandName } = input;
  const generatedAtLabel =
    input.generatedAtLabel ?? new Date().toLocaleDateString('pt-BR');
  const statusInfo = getStatusDisplay(invoice.status);

  const doc = new PdfDocumentBuilder();
  let y = drawHeaderBanner(
    doc,
    `Fatura ${invoice.number}`,
    `${brandName} · ${invoice.projectName || 'Serviços digitais'}`,
    statusInfo.label,
    statusInfo.color,
  );

  // Summary card
  const cardHeight = 148;
  doc.drawRect(MARGIN_X, y, CONTENT_WIDTH, cardHeight, {
    fill: COLOR_SURFACE,
    stroke: COLOR_BORDER,
  });

  let rowY = y + 22;
  rowY = drawKeyValueRow(doc, rowY, 'Cliente / Marca', brandName, { boldValue: true });
  rowY = drawKeyValueRow(
    doc,
    rowY,
    'Competência',
    invoice.periodLabel || invoice.period || '-',
  );
  rowY = drawKeyValueRow(
    doc,
    rowY,
    'Parcela / Referência',
    invoice.installmentLabel || 'Parcela única',
  );
  rowY = drawKeyValueRow(
    doc,
    rowY,
    'Vencimento',
    invoice.dueDate ? formatDateFull(invoice.dueDate) : '-',
    { boldValue: true },
  );
  if (invoice.paidAt) {
    rowY = drawKeyValueRow(doc, rowY, 'Data de liquidação', formatDateFull(invoice.paidAt), {
      boldValue: true,
      valueColor: COLOR_SUCCESS,
    });
  }
  drawKeyValueRow(doc, rowY, 'Valor total', formatCurrencyBRL(invoice.amount), {
    boldValue: true,
    valueColor: COLOR_INK_STRONG,
  });

  y += cardHeight + 18;

  y = drawWrappedBlock(
    doc,
    y,
    'Descrição dos serviços',
    invoice.description || 'Serviços prestados conforme escopo contratado.',
  );

  if (invoice.paymentMethods.pixCode) {
    y = drawWrappedBlock(doc, y, 'Pix Copia e Cola', invoice.paymentMethods.pixCode, true);
  }

  if (invoice.paymentMethods.boletoLine) {
    y = drawWrappedBlock(
      doc,
      y,
      'Linha digitável (Boleto)',
      invoice.paymentMethods.boletoLine,
      true,
    );
  }

  if (invoice.paymentMethods.bankInstructions) {
    y = drawWrappedBlock(
      doc,
      y,
      'Instruções de pagamento',
      invoice.paymentMethods.bankInstructions,
    );
  }

  if (invoice.fiscalNote) {
    const nfText =
      invoice.fiscalNote.status === 'issued'
        ? `NFS-e ${invoice.fiscalNote.number} · Emitida em ${invoice.fiscalNote.issuedAt ? formatDateFull(invoice.fiscalNote.issuedAt) : '-'}${invoice.fiscalNote.accessKey ? ` · Chave: ${invoice.fiscalNote.accessKey}` : ''}`
        : `NFS-e prevista para emissão após liquidação da fatura.`;
    drawWrappedBlock(doc, y, 'Nota Fiscal de Serviços Eletrônica (NFS-e)', nfText);
  }

  drawFooter(doc, generatedAtLabel);
  return doc.build();
}

export function generateReceiptPdf(input: FinancialPdfInput): Uint8Array {
  const { invoice, brandName } = input;
  const generatedAtLabel =
    input.generatedAtLabel ?? new Date().toLocaleDateString('pt-BR');
  const isPaid = invoice.status === 'paid';

  const doc = new PdfDocumentBuilder();
  let y = drawHeaderBanner(
    doc,
    `Recibo de Pagamento`,
    `Fatura ${invoice.number} · ${brandName}`,
    isPaid ? 'QUITADO' : 'EM CONFERENCIA',
    isPaid ? COLOR_SUCCESS : COLOR_WARNING,
  );

  const declaration = isPaid
    ? `Declaramos que recebemos de ${brandName} a importância de ${formatCurrencyBRL(invoice.amount)}, referente à fatura ${invoice.number} (${invoice.periodLabel || invoice.period}), dando plena quitação para o referido lançamento.`
    : `Registramos o envio de comprovante por ${brandName} no valor de ${formatCurrencyBRL(invoice.amount)}, referente à fatura ${invoice.number} (${invoice.periodLabel || invoice.period}), atualmente em conferência financeira pela agência.`;

  y = drawWrappedBlock(doc, y, 'Declaração', declaration);

  const cardHeight = 148;
  doc.drawRect(MARGIN_X, y, CONTENT_WIDTH, cardHeight, {
    fill: COLOR_SURFACE,
    stroke: COLOR_BORDER,
  });

  let rowY = y + 22;
  rowY = drawKeyValueRow(doc, rowY, 'Fatura', invoice.number, { boldValue: true });
  rowY = drawKeyValueRow(doc, rowY, 'Projeto / Escopo', invoice.projectName || brandName);
  rowY = drawKeyValueRow(
    doc,
    rowY,
    'Valor',
    formatCurrencyBRL(invoice.amount),
    { boldValue: true },
  );
  rowY = drawKeyValueRow(
    doc,
    rowY,
    'Situação',
    isPaid
      ? `Quitada em ${invoice.paidAt ? formatDateFull(invoice.paidAt) : '-'}`
      : 'Aguardando confirmação da agência',
    { boldValue: true, valueColor: isPaid ? COLOR_SUCCESS : COLOR_WARNING },
  );
  rowY = drawKeyValueRow(
    doc,
    rowY,
    'Comprovante anexado',
    invoice.receipt?.fileName ?? 'Não anexado',
  );
  drawKeyValueRow(
    doc,
    rowY,
    'Data do envio',
    invoice.receipt?.uploadedAt ? formatDateTime(invoice.receipt.uploadedAt) : '-',
  );

  y += cardHeight + 18;

  if (invoice.fiscalNote?.status === 'issued') {
    drawWrappedBlock(
      doc,
      y,
      'NFS-e vinculada',
      `Número: ${invoice.fiscalNote.number}${invoice.fiscalNote.issuedAt ? ` · Emissão: ${formatDateFull(invoice.fiscalNote.issuedAt)}` : ''}${invoice.fiscalNote.accessKey ? ` · Chave: ${invoice.fiscalNote.accessKey}` : ''}`,
    );
  }

  drawFooter(doc, generatedAtLabel);
  return doc.build();
}

function triggerPdfDownload(bytes: Uint8Array, fileName: string): PdfDownloadResult {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return {
      ok: false,
      message: 'Ambiente sem suporte a download de PDF no navegador.',
    };
  }

  try {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.rel = 'noopener';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    return { ok: true, fileName };
  } catch {
    return {
      ok: false,
      message: 'Não foi possível gerar o arquivo PDF neste navegador.',
    };
  }
}

export function downloadInvoicePdf(input: FinancialPdfInput): PdfDownloadResult {
  const bytes = generateInvoicePdf(input);
  const fileName = buildInvoicePdfFileName(input.invoice.number);
  return triggerPdfDownload(bytes, fileName);
}

export function downloadReceiptPdf(input: FinancialPdfInput): PdfDownloadResult {
  const bytes = generateReceiptPdf(input);
  const fileName = buildReceiptPdfFileName(input.invoice.number);
  return triggerPdfDownload(bytes, fileName);
}
