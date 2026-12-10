import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import type { PaymentProviderId, PortalInvoiceStatus } from './types.ts';
import { processProviderWebhook, type InvoiceLookupRow, type WebhookDbClient } from './webhook-core.ts';

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export async function handleProviderWebhook(
  providerId: PaymentProviderId,
  req: Request,
): Promise<Response> {
  const env = (key: string) => Deno.env.get(key);
  const supabaseUrl = env('SUPABASE_URL') ?? '';
  const serviceRoleKey = env('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse(
      { ok: false, error: 'server_misconfigured', message: 'Supabase env ausente.' },
      500,
    );
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const db: WebhookDbClient = {
    async claimEvent(params) {
      const { data, error } = await supabaseAdmin.rpc('portal_payment_claim_event', {
        p_provider: params.provider,
        p_event_id: params.eventId,
        p_event_type: params.eventType,
        p_external_id: params.externalId ?? null,
        p_invoice_id: params.invoiceId ?? null,
      });
      if (error) {
        throw new Error(`portal_payment_claim_event failed: ${error.message}`);
      }
      return data as 'claimed' | 'already_processed' | 'in_progress';
    },

    async failEvent(params) {
      const { error } = await supabaseAdmin.rpc('portal_payment_fail_event', {
        p_provider: params.provider,
        p_event_id: params.eventId,
        p_error: params.error,
      });
      if (error) {
        throw new Error(`portal_payment_fail_event failed: ${error.message}`);
      }
    },

    async findInvoice(invoiceId?: string, externalId?: string): Promise<InvoiceLookupRow | null> {
      if (invoiceId) {
        const { data, error } = await supabaseAdmin
          .from('portal_invoices')
          .select('id, amount, status')
          .eq('id', invoiceId)
          .maybeSingle();
        if (error) {
          throw new Error(`findInvoice by id failed: ${error.message}`);
        }
        if (data) {
          return { id: data.id, amount: Number(data.amount), status: data.status };
        }
      }

      if (externalId) {
        const { data, error } = await supabaseAdmin
          .from('portal_invoices')
          .select('id, amount, status')
          .filter('payment_gateway->>externalId', 'eq', externalId)
          .maybeSingle();
        if (error) {
          throw new Error(`findInvoice by externalId failed: ${error.message}`);
        }
        if (data) {
          return { id: data.id, amount: Number(data.amount), status: data.status };
        }
      }

      return null;
    },

    async applyEvent(params) {
      const { data, error } = await supabaseAdmin.rpc('portal_payment_apply_event', {
        p_provider: params.provider,
        p_event_id: params.eventId,
        p_invoice_id: params.invoiceId ?? null,
        p_external_id: params.externalId ?? null,
        p_event_type: params.eventType,
        p_target_status: params.targetStatus as PortalInvoiceStatus | null,
        p_paid_at: params.paidAt ?? null,
        p_paid_amount: params.paidAmount ?? null,
        p_paid_currency: params.paidCurrency ?? null,
        p_raw_status: params.rawStatus ?? null,
        p_needs_review: params.needsReview,
        p_review_reason: params.reviewReason ?? null,
        p_gateway_patch: params.gatewayPatch ?? {},
      });
      if (error) {
        throw new Error(`portal_payment_apply_event failed: ${error.message}`);
      }
      const res = (data ?? {}) as Record<string, unknown>;
      return {
        ok: Boolean(res.ok),
        found: Boolean(res.found),
        invoiceId: (res.invoice_id as string | null) ?? null,
        invoiceStatus: (res.invoice_status as string | null) ?? null,
        needsReview: Boolean(res.needs_review),
      };
    },
  };

  return processProviderWebhook(providerId, req, {
    env,
    fetchFn: fetch,
    db,
  });
}
