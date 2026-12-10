import type { ClientUser, InvoiceRecord } from '../../shared/types/domain';
import { assertPermission, assertRecordAccess } from '../clients/permissions';

export interface FinancialSummaryMetrics {
  openTotal: number;
  overdueCount: number;
  paidCount: number;
  paidTotal: number;
  awaitingConfirmationCount: number;
}

export function computeFinancialSummary(invoices: InvoiceRecord[]): FinancialSummaryMetrics {
  let openTotal = 0;
  let overdueCount = 0;
  let paidCount = 0;
  let paidTotal = 0;
  let awaitingConfirmationCount = 0;

  for (const inv of invoices) {
    if (inv.status === 'paid') {
      paidCount += 1;
      paidTotal += inv.amount;
    } else if (inv.status !== 'refunded' && inv.status !== 'disputed') {
      openTotal += inv.amount;
      if (inv.status === 'overdue') overdueCount += 1;
      if (inv.status === 'awaiting_confirmation') awaitingConfirmationCount += 1;
    }
  }

  return {
    openTotal,
    overdueCount,
    paidCount,
    paidTotal,
    awaitingConfirmationCount,
  };
}

export function uploadReceiptRule({
  invoice,
  fileName,
  actor,
  activeBrandId,
  timestamp,
  storagePath,
  mimeType,
  sizeBytes,
  notes,
}: {
  invoice: InvoiceRecord;
  fileName: string;
  actor: ClientUser;
  activeBrandId: string;
  timestamp: string;
  storagePath?: string;
  mimeType?: string;
  sizeBytes?: number;
  notes?: string;
}): { ok: boolean; error?: string; updated?: InvoiceRecord } {
  const perm = assertPermission(
    actor.role,
    'upload_receipt',
    'enviar comprovantes de pagamento',
  );
  if (!perm.allowed) return { ok: false, error: perm.reason };

  const access = assertRecordAccess(actor, activeBrandId, invoice.brandId);
  if (!access.allowed) return { ok: false, error: access.reason };

  if (invoice.status === 'paid') {
    return { ok: false, error: 'Esta fatura já consta como paga.' };
  }

  return {
    ok: true,
    updated: {
      ...invoice,
      status: 'awaiting_confirmation',
      receipt: {
        fileName,
        uploadedAt: timestamp,
        verified: false,
        ...(storagePath ? { storagePath } : {}),
        ...(mimeType ? { mimeType } : {}),
        ...(sizeBytes !== undefined ? { sizeBytes } : {}),
        ...(notes?.trim() ? { notes: notes.trim() } : {}),
      },
    },
  };
}
