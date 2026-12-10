import type { ContractDocument, InvoiceRecord } from '../../../shared/types/domain';
import { supabase } from '../config';
import { mapContractRow, mapInvoiceRow, type DbRow } from '../mappers';
import { fetchPaginatedTable, generateSafeId, throwIfError } from './shared';

export async function createInvoiceRecord(
  brandId: string,
  _createdBy: string,
  input: Omit<InvoiceRecord, 'id' | 'brandId'>,
): Promise<InvoiceRecord> {
  const id = generateSafeId('inv');
  const { data, error } = await supabase
    .from('portal_invoices')
    .insert({
      id,
      brand_id: brandId,
      number: input.number,
      project_name: input.projectName ?? '',
      period: input.period ?? '',
      period_label: input.periodLabel ?? '',
      description: input.description ?? '',
      installment_label: input.installmentLabel ?? '',
      amount: input.amount,
      due_date: input.dueDate,
      paid_at: input.paidAt ?? null,
      status: input.status,
      payment_methods: input.paymentMethods ?? {},
      receipt: input.receipt ?? null,
      fiscal_note: input.fiscalNote ?? null,
      payment_gateway: input.paymentGateway ?? null,
    })
    .select('*')
    .single();

  throwIfError(error, 'Erro ao criar fatura');
  return mapInvoiceRow(data as DbRow);
}

export async function updateInvoiceRecord(
  brandId: string,
  invoiceId: string,
  patch: Partial<InvoiceRecord>,
): Promise<void> {
  const payload: Record<string, unknown> = {};
  if (patch.status !== undefined) payload.status = patch.status;
  if (patch.paidAt !== undefined) payload.paid_at = patch.paidAt;
  if (patch.receipt !== undefined) payload.receipt = patch.receipt;
  if (patch.fiscalNote !== undefined) payload.fiscal_note = patch.fiscalNote;
  if (patch.paymentGateway !== undefined) payload.payment_gateway = patch.paymentGateway;
  if (patch.amount !== undefined) payload.amount = patch.amount;
  if (patch.dueDate !== undefined) payload.due_date = patch.dueDate;
  if (patch.description !== undefined) payload.description = patch.description;

  const { error } = await supabase
    .from('portal_invoices')
    .update(payload)
    .eq('brand_id', brandId)
    .eq('id', invoiceId);

  throwIfError(error, 'Erro ao atualizar fatura');
}

export async function deleteInvoiceRecord(brandId: string, invoiceId: string): Promise<void> {
  const { error } = await supabase
    .from('portal_invoices')
    .delete()
    .eq('brand_id', brandId)
    .eq('id', invoiceId);
  throwIfError(error, 'Erro ao excluir fatura');
}

export async function createContractRecord(
  brandId: string,
  _createdBy: string,
  input: Omit<ContractDocument, 'id' | 'brandId'>,
): Promise<ContractDocument> {
  const id = generateSafeId('ctr');
  const { data, error } = await supabase
    .from('portal_contracts')
    .insert({
      id,
      brand_id: brandId,
      title: input.title,
      type: input.type,
      signed_at: input.signedAt,
      valid_until: input.validUntil ?? '',
      monthly_value: input.monthlyValue ?? 0,
      file_size_bytes: input.fileSizeBytes ?? 0,
      file_name: input.fileName ?? null,
      mime_type: input.mimeType ?? null,
      storage_path: input.storagePath ?? null,
    })
    .select('*')
    .single();

  throwIfError(error, 'Erro ao criar contrato');
  return mapContractRow(data as DbRow);
}

export async function deleteContractRecord(brandId: string, contractId: string): Promise<void> {
  const { error } = await supabase
    .from('portal_contracts')
    .delete()
    .eq('brand_id', brandId)
    .eq('id', contractId);
  throwIfError(error, 'Erro ao excluir contrato');
}

export const fetchMoreInvoicesPage = (brandId: string, lastCursor: unknown) =>
  fetchPaginatedTable('portal_invoices', brandId, 'due_date', false, lastCursor, mapInvoiceRow);

export interface BrandPaymentConfig {
  brandId: string;
  provider: string;
  enabled: boolean;
  environment: 'sandbox' | 'production';
  allowedMethods: string[];
}

export async function fetchBrandPaymentConfig(
  brandId: string,
): Promise<BrandPaymentConfig | null> {
  const { data, error } = await supabase
    .from('portal_payment_configs')
    .select('brand_id, provider, enabled, environment, allowed_methods')
    .eq('brand_id', brandId)
    .maybeSingle();

  if (error || !data) return null;
  return {
    brandId: String(data.brand_id),
    provider: String(data.provider ?? 'manual'),
    enabled: Boolean(data.enabled),
    environment: data.environment === 'production' ? 'production' : 'sandbox',
    allowedMethods: Array.isArray(data.allowed_methods)
      ? data.allowed_methods.map((m) => String(m))
      : [],
  };
}

export async function createOnlineCharge(input: {
  invoiceId: string;
  method: string;
}): Promise<{ ok: boolean; reused?: boolean; error?: string; message?: string }> {
  const { data, error } = await supabase.functions.invoke('payments-create-charge', {
    body: {
      invoiceId: input.invoiceId,
      method: input.method,
    },
  });

  if (error) {
    return {
      ok: false,
      error: 'invoke_failed',
      message: error.message || 'Falha ao gerar cobrança online.',
    };
  }

  const payload = (data ?? {}) as { ok?: boolean; reused?: boolean; error?: string; message?: string };
  if (!payload.ok) {
    return {
      ok: false,
      error: payload.error ?? 'charge_failed',
      message: payload.message ?? 'Não foi possível gerar a cobrança.',
    };
  }

  return { ok: true, reused: Boolean(payload.reused) };
}
