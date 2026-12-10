import { constantTimeEquals, hmacSha256Hex, parseKeyValueHeader } from './crypto.ts';
import {
  fetchWithTimeout,
  getHeader,
  logPaymentEvent,
  mapChargeStatusToInvoiceStatus,
  toCents,
  validateAmountAndCurrency,
  type AdapterDeps,
  type ChargeStatus,
  type ChargeStatusResult,
  type CreateChargeInput,
  type CreateChargeResult,
  type EnvReader,
  type PaymentMethod,
  type PaymentProviderAdapter,
  type WebhookEventType,
  type WebhookRequestInput,
  type WebhookVerifyResult,
} from './types.ts';

const STRIPE_BASE_URL = 'https://api.stripe.com/v1';
const DEFAULT_TOLERANCE_SECONDS = 300;

function resolveStripePaymentMethods(method: PaymentMethod, env: EnvReader): string[] {
  const override = (env('STRIPE_PAYMENT_METHODS') ?? '').trim();
  if (override) {
    return override
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
  }
  switch (method) {
    case 'card':
      return ['card'];
    case 'boleto':
      return ['boleto'];
    case 'pix':
      return ['pix'];
    case 'pix_and_boleto':
      return ['boleto', 'pix'];
    case 'all':
    default:
      return ['card', 'boleto', 'pix'];
  }
}

export function mapStripeSessionStatus(
  status: string | undefined,
  paymentStatus: string | undefined,
): ChargeStatus {
  const ps = (paymentStatus ?? '').toLowerCase();
  const st = (status ?? '').toLowerCase();
  if (ps === 'paid' || ps === 'no_payment_required') return 'paid';
  if (st === 'expired') return 'cancelled';
  if (st === 'complete' && ps === 'unpaid') return 'awaiting_confirmation';
  return 'pending';
}

interface StripeCheckoutSessionResponse {
  id: string;
  url?: string;
  status?: string;
  payment_status?: string;
  amount_total?: number;
  currency?: string;
  client_reference_id?: string;
  metadata?: Record<string, string>;
  expires_at?: number;
}

interface StripeWebhookPayload {
  id?: string;
  type?: string;
  data?: {
    object?: {
      id?: string;
      status?: string;
      payment_status?: string;
      amount_total?: number;
      amount?: number;
      currency?: string;
      client_reference_id?: string;
      metadata?: Record<string, string>;
    };
  };
}

export const stripeAdapter: PaymentProviderAdapter = {
  id: 'stripe',

  isConfigured(env: EnvReader): boolean {
    return Boolean((env('STRIPE_SECRET_KEY') ?? '').trim());
  },

  isWebhookConfigured(env: EnvReader): boolean {
    return Boolean((env('STRIPE_WEBHOOK_SECRET') ?? '').trim());
  },

  async createCharge(input: CreateChargeInput, deps: AdapterDeps): Promise<CreateChargeResult> {
    const secretKey = (deps.env('STRIPE_SECRET_KEY') ?? '').trim();
    if (!secretKey) {
      throw new Error('STRIPE_SECRET_KEY não configurada.');
    }

    const { amount, currency } = validateAmountAndCurrency(input.amount, input.currency);
    const portalUrl = (deps.env('PORTAL_PUBLIC_URL') ?? 'https://portal.eagledigitalhouse.com').replace(/\/$/, '');
    const successUrl =
      input.successUrl || `${portalUrl}/financeiro?checkout=success&invoice=${encodeURIComponent(input.invoiceId)}`;
    const cancelUrl =
      input.cancelUrl || `${portalUrl}/financeiro?checkout=cancelled&invoice=${encodeURIComponent(input.invoiceId)}`;

    const params = new URLSearchParams();
    params.set('mode', 'payment');
    params.set('success_url', successUrl);
    params.set('cancel_url', cancelUrl);
    params.set('client_reference_id', input.invoiceId);
    params.set('metadata[invoice_id]', input.invoiceId);
    params.set('metadata[brand_id]', input.brandId);
    params.set('metadata[invoice_number]', input.invoiceNumber);
    params.set('payment_intent_data[metadata][invoice_id]', input.invoiceId);
    params.set('payment_intent_data[metadata][brand_id]', input.brandId);
    params.set('payment_intent_data[metadata][invoice_number]', input.invoiceNumber);
    params.set('line_items[0][price_data][currency]', currency.toLowerCase());
    params.set('line_items[0][price_data][unit_amount]', String(toCents(amount)));
    params.set(
      'line_items[0][price_data][product_data][name]',
      input.description || `Fatura ${input.invoiceNumber}`,
    );
    params.set('line_items[0][quantity]', '1');
    if (input.customer.email) {
      params.set('customer_email', input.customer.email);
    }

    const methods = resolveStripePaymentMethods(input.method, deps.env);
    methods.forEach((m, idx) => {
      params.set(`payment_method_types[${idx}]`, m);
    });

    try {
      const res = await fetchWithTimeout(deps.fetchFn, `${STRIPE_BASE_URL}/checkout/sessions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'Idempotency-Key': input.idempotencyKey,
        },
        body: params.toString(),
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Stripe checkout session failed (${res.status}): ${errText}`);
      }

      const session = (await res.json()) as StripeCheckoutSessionResponse;
      const status = mapStripeSessionStatus(session.status, session.payment_status);

      logPaymentEvent('info', {
        provider: 'stripe',
        action: 'create_session_ok',
        invoiceId: input.invoiceId,
        externalId: session.id,
        method: input.method,
        status,
      });

      return {
        provider: 'stripe',
        externalId: session.id,
        method: input.method,
        amount,
        currency,
        status,
        invoiceStatus: mapChargeStatusToInvoiceStatus(status),
        checkoutUrl: session.url,
        expiresAt: session.expires_at
          ? new Date(session.expires_at * 1000).toISOString()
          : undefined,
        rawStatus: session.payment_status ?? session.status,
        createdAt: (deps.now ?? (() => new Date()))().toISOString(),
      };
    } catch (err) {
      logPaymentEvent('error', {
        provider: 'stripe',
        action: 'create_charge_error',
        invoiceId: input.invoiceId,
        error: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  },

  async getChargeStatus(externalId: string, deps: AdapterDeps): Promise<ChargeStatusResult> {
    const secretKey = (deps.env('STRIPE_SECRET_KEY') ?? '').trim();
    if (!secretKey) {
      throw new Error('STRIPE_SECRET_KEY não configurada.');
    }

    try {
      const res = await fetchWithTimeout(
        deps.fetchFn,
        `${STRIPE_BASE_URL}/checkout/sessions/${encodeURIComponent(externalId)}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${secretKey}`,
          },
        },
      );

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Stripe get session failed (${res.status}): ${errText}`);
      }

      const session = (await res.json()) as StripeCheckoutSessionResponse;
      const status = mapStripeSessionStatus(session.status, session.payment_status);
      return {
        provider: 'stripe',
        externalId: session.id,
        status,
        invoiceStatus: mapChargeStatusToInvoiceStatus(status),
        paidAt: status === 'paid' ? (deps.now ?? (() => new Date()))().toISOString() : undefined,
        invoiceId: session.metadata?.invoice_id ?? session.client_reference_id,
        rawStatus: session.payment_status ?? session.status,
        amount: typeof session.amount_total === 'number' ? session.amount_total / 100 : undefined,
        currency: session.currency?.toUpperCase() ?? 'BRL',
      };
    } catch (err) {
      logPaymentEvent('error', {
        provider: 'stripe',
        action: 'get_charge_status_error',
        externalId,
        error: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  },

  async verifyAndParseWebhook(
    req: WebhookRequestInput,
    deps: AdapterDeps,
  ): Promise<WebhookVerifyResult> {
    const secret = (deps.env('STRIPE_WEBHOOK_SECRET') ?? '').trim();
    if (!secret) {
      return { valid: false, statusCode: 503, reason: 'payments_disabled' };
    }

    const sigHeader = getHeader(req.headers, 'stripe-signature').trim();
    if (!sigHeader) {
      return { valid: false, statusCode: 401, reason: 'Header Stripe-Signature ausente.' };
    }

    const parts = parseKeyValueHeader(sigHeader);
    const tsRaw = parts.get('t')?.[0] ?? '';
    const v1List = parts.get('v1') ?? [];
    if (!tsRaw || v1List.length === 0) {
      return { valid: false, statusCode: 401, reason: 'Formato de Stripe-Signature inválido.' };
    }

    const tsNum = Number(tsRaw);
    if (!Number.isFinite(tsNum) || tsNum <= 0) {
      return { valid: false, statusCode: 401, reason: 'Timestamp Stripe inválido.' };
    }

    const tolerance =
      Number(deps.env('STRIPE_WEBHOOK_TOLERANCE_SECONDS') ?? '') || DEFAULT_TOLERANCE_SECONDS;
    const nowSeconds = Math.floor((deps.now ?? (() => new Date()))().getTime() / 1000);
    if (Math.abs(nowSeconds - tsNum) > tolerance) {
      return { valid: false, statusCode: 401, reason: 'Timestamp Stripe fora da janela de tolerância.' };
    }

    const signedPayload = `${tsRaw}.${req.rawBody}`;
    const expectedHex = await hmacSha256Hex(secret, signedPayload);
    const hasMatch = v1List.some((sig) => constantTimeEquals(expectedHex, sig.toLowerCase()));
    if (!hasMatch) {
      return { valid: false, statusCode: 401, reason: 'Assinatura Stripe inválida.' };
    }

    let payload: StripeWebhookPayload;
    try {
      payload = JSON.parse(req.rawBody) as StripeWebhookPayload;
    } catch {
      return { valid: false, statusCode: 400, reason: 'JSON inválido.' };
    }

    const rawType = payload.type ?? '';
    const obj = payload.data?.object;
    const externalId = obj?.id;
    const invoiceId = obj?.metadata?.invoice_id ?? obj?.client_reference_id;
    const rawAmountCents = obj?.amount_total ?? obj?.amount;
    const amount = typeof rawAmountCents === 'number' ? rawAmountCents / 100 : undefined;
    const currency = obj?.currency ? obj.currency.toUpperCase() : undefined;

    let eventType: WebhookEventType = 'ignored';
    switch (rawType) {
      case 'checkout.session.completed':
        eventType = obj?.payment_status === 'paid' ? 'charge.paid' : 'charge.updated';
        break;
      case 'checkout.session.async_payment_succeeded':
        eventType = 'charge.paid';
        break;
      case 'checkout.session.async_payment_failed':
      case 'checkout.session.expired':
        eventType = 'charge.cancelled';
        break;
      case 'charge.refunded':
        eventType = 'charge.refunded';
        break;
      case 'charge.dispute.created':
        eventType = 'charge.disputed';
        break;
      default:
        eventType = 'ignored';
        break;
    }

    return {
      valid: true,
      event: {
        provider: 'stripe',
        eventId: payload.id ?? `${rawType}:${externalId ?? tsRaw}`,
        eventType,
        externalId,
        invoiceId,
        paidAt:
          eventType === 'charge.paid'
            ? (deps.now ?? (() => new Date()))().toISOString()
            : undefined,
        amount,
        currency,
        rawStatus: obj?.payment_status ?? obj?.status ?? rawType,
        needsRequery: false,
      },
    };
  },
};
