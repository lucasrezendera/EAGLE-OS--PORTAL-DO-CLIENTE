import {
  getPaymentAdapter,
  isPaymentsExplicitlyDisabled,
  mapChargeStatusToInvoiceStatus,
} from './index.ts';
import {
  logPaymentEvent,
  type AdapterDeps,
  type EnvReader,
  type FetchLike,
  type PaymentProviderId,
  type PortalInvoiceStatus,
  type WebhookEventType,
} from './types.ts';

export interface InvoiceLookupRow {
  id: string;
  amount: number;
  status: string;
}

export interface WebhookDbClient {
  claimEvent(params: {
    provider: PaymentProviderId;
    eventId: string;
    eventType: string;
    externalId?: string;
    invoiceId?: string;
  }): Promise<'claimed' | 'already_processed' | 'in_progress'>;

  failEvent(params: {
    provider: PaymentProviderId;
    eventId: string;
    error: string;
  }): Promise<void>;

  findInvoice(
    invoiceId?: string,
    externalId?: string,
  ): Promise<InvoiceLookupRow | null>;

  applyEvent(params: {
    provider: PaymentProviderId;
    eventId: string;
    invoiceId?: string;
    externalId?: string;
    eventType: string;
    targetStatus: PortalInvoiceStatus | null;
    paidAt?: string;
    paidAmount?: number;
    paidCurrency?: string;
    rawStatus?: string;
    needsReview: boolean;
    reviewReason?: string;
    gatewayPatch?: Record<string, unknown>;
  }): Promise<{
    ok: boolean;
    found: boolean;
    invoiceId: string | null;
    invoiceStatus: string | null;
    needsReview: boolean;
  }>;
}

export interface WebhookHandlerDeps {
  env: EnvReader;
  fetchFn: FetchLike;
  db: WebhookDbClient;
  now?: () => Date;
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function resolveInvoiceStatusFromEvent(eventType: WebhookEventType): PortalInvoiceStatus | null {
  switch (eventType) {
    case 'charge.paid':
      return 'paid';
    case 'charge.overdue':
      return 'overdue';
    case 'charge.refunded':
      return 'refunded';
    case 'charge.disputed':
      return 'disputed';
    case 'charge.cancelled':
    case 'charge.updated':
      return 'open';
    default:
      return null;
  }
}

export async function processProviderWebhook(
  providerId: PaymentProviderId,
  req: Request,
  deps: WebhookHandlerDeps,
): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
  }

  const adapter = getPaymentAdapter(providerId);
  if (!adapter) {
    return jsonResponse({ ok: false, error: 'unknown_provider' }, 400);
  }

  if (isPaymentsExplicitlyDisabled(deps.env) || !adapter.isWebhookConfigured(deps.env)) {
    return jsonResponse(
      {
        ok: false,
        error: 'payments_disabled',
        message: `Pagamentos online (${providerId}) desativados.`,
      },
      503,
    );
  }

  const rawBody = await req.text();
  const url = new URL(req.url);
  const queryParams: Record<string, string | undefined> = {};
  url.searchParams.forEach((value, key) => {
    queryParams[key] = value;
  });

  const adapterDeps: AdapterDeps = {
    env: deps.env,
    fetchFn: deps.fetchFn,
    now: deps.now,
  };

  const verified = await adapter.verifyAndParseWebhook(
    { headers: req.headers, rawBody, queryParams },
    adapterDeps,
  );

  if (!verified.valid || !verified.event) {
    const status = verified.statusCode ?? 401;
    return jsonResponse(
      {
        ok: false,
        error: verified.reason === 'payments_disabled' ? 'payments_disabled' : 'invalid_signature',
        message: verified.reason ?? 'Assinatura inválida.',
      },
      status,
    );
  }

  const event = verified.event;
  if (event.eventType === 'ignored') {
    return jsonResponse({ ok: true, ignored: true, eventId: event.eventId }, 200);
  }

  // Idempotência atômica: registra o evento PRIMEIRO antes de qualquer efeito colateral
  let claimResult: 'claimed' | 'already_processed' | 'in_progress';
  try {
    claimResult = await deps.db.claimEvent({
      provider: providerId,
      eventId: event.eventId,
      eventType: event.eventType,
      externalId: event.externalId,
      invoiceId: event.invoiceId,
    });
  } catch (claimErr) {
    logPaymentEvent('error', {
      provider: providerId,
      action: 'webhook_claim_error',
      eventId: event.eventId,
      error: claimErr instanceof Error ? claimErr.message : String(claimErr),
    });
    return jsonResponse(
      { ok: false, error: 'webhook_claim_failed', message: 'Falha ao registrar evento.' },
      500,
    );
  }

  if (claimResult === 'already_processed') {
    return jsonResponse({ ok: true, deduplicated: true, eventId: event.eventId }, 200);
  }
  if (claimResult === 'in_progress') {
    return jsonResponse(
      { ok: false, error: 'event_in_progress', eventId: event.eventId },
      503,
    );
  }

  try {
    let resolvedStatus: PortalInvoiceStatus | null = resolveInvoiceStatusFromEvent(event.eventType);
    let resolvedPaidAt = event.paidAt;
    let resolvedRawStatus = event.rawStatus;
    let resolvedInvoiceId = event.invoiceId;
    let resolvedExternalId = event.externalId;
    let resolvedAmount = event.amount;
    let resolvedCurrency = event.currency ?? 'BRL';

    if (event.needsRequery && (resolvedExternalId || resolvedInvoiceId)) {
      if (!adapter.isConfigured(deps.env)) {
        throw new Error(`Provedor ${providerId} sem API key configurada para reconsulta.`);
      }
      const fresh = await adapter.getChargeStatus(
        resolvedExternalId ?? resolvedInvoiceId!,
        adapterDeps,
        { invoiceId: resolvedInvoiceId },
      );
      resolvedStatus = mapChargeStatusToInvoiceStatus(fresh.status);
      resolvedPaidAt = fresh.paidAt ?? resolvedPaidAt;
      resolvedRawStatus = fresh.rawStatus ?? resolvedRawStatus;
      resolvedInvoiceId = fresh.invoiceId ?? resolvedInvoiceId;
      resolvedExternalId = fresh.externalId ?? resolvedExternalId;
      resolvedAmount = fresh.amount ?? resolvedAmount;
      resolvedCurrency = fresh.currency ?? resolvedCurrency;
    }

    const invoice = await deps.db.findInvoice(resolvedInvoiceId, resolvedExternalId);
    let needsReview = false;
    let reviewReason: string | undefined;

    if (invoice) {
      const normalizedCurrency = (resolvedCurrency || 'BRL').trim().toUpperCase();
      if (normalizedCurrency !== 'BRL') {
        needsReview = true;
        reviewReason = `Divergência de moeda: esperado BRL, recebido ${normalizedCurrency}.`;
      } else if (
        resolvedStatus === 'paid' &&
        typeof resolvedAmount === 'number' &&
        Number.isFinite(resolvedAmount) &&
        Math.abs(resolvedAmount - Number(invoice.amount)) > 0.01
      ) {
        needsReview = true;
        reviewReason = `Divergência de valor: fatura BRL ${Number(invoice.amount).toFixed(2)}, pago BRL ${resolvedAmount.toFixed(2)}.`;
      }
    }

    const applied = await deps.db.applyEvent({
      provider: providerId,
      eventId: event.eventId,
      invoiceId: invoice?.id ?? resolvedInvoiceId,
      externalId: resolvedExternalId,
      eventType: event.eventType,
      targetStatus: resolvedStatus,
      paidAt: resolvedPaidAt,
      paidAmount: resolvedAmount,
      paidCurrency: resolvedCurrency,
      rawStatus: resolvedRawStatus,
      needsReview,
      reviewReason,
    });

    logPaymentEvent('info', {
      provider: providerId,
      action: 'webhook_processed',
      eventId: event.eventId,
      eventType: event.eventType,
      invoiceId: applied.invoiceId ?? resolvedInvoiceId ?? null,
      invoiceStatus: applied.invoiceStatus,
      needsReview: applied.needsReview,
    });

    return jsonResponse(
      {
        ok: true,
        provider: providerId,
        eventId: event.eventId,
        eventType: event.eventType,
        invoiceId: applied.invoiceId ?? resolvedInvoiceId ?? null,
        invoiceStatus: applied.invoiceStatus,
        needsReview: applied.needsReview,
      },
      200,
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logPaymentEvent('error', {
      provider: providerId,
      action: 'webhook_processing_error',
      eventId: event.eventId,
      error: message,
    });

    try {
      await deps.db.failEvent({
        provider: providerId,
        eventId: event.eventId,
        error: message,
      });
    } catch (failErr) {
      logPaymentEvent('error', {
        provider: providerId,
        action: 'webhook_fail_event_error',
        eventId: event.eventId,
        error: failErr instanceof Error ? failErr.message : String(failErr),
      });
    }

    return jsonResponse(
      {
        ok: false,
        error: 'webhook_processing_failed',
        message: 'Falha ao processar webhook; reenvio habilitado.',
      },
      500,
    );
  }
}
