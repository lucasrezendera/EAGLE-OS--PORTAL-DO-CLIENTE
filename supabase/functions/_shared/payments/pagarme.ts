import {
  fetchWithTimeout,
  logPaymentEvent,
  mapChargeStatusToInvoiceStatus,
  toCents,
  validateAmountAndCurrency,
  type AdapterDeps,
  type ChargeStatus,
  type ChargeStatusResult,
  type CreateChargeInput,
  type CreateChargeResult,
  type CustomerAddress,
  type EnvReader,
  type PaymentProviderAdapter,
  type WebhookEventType,
  type WebhookRequestInput,
  type WebhookVerifyResult,
} from './types.ts';

const PAGARME_BASE_URL = 'https://api.pagar.me/core/v5';

export function mapPagarmeStatus(rawStatus: string | undefined): ChargeStatus {
  switch ((rawStatus ?? '').toLowerCase()) {
    case 'paid':
    case 'overpaid':
      return 'paid';
    case 'pending':
    case 'processing':
    case 'waiting_payment':
      return 'pending';
    case 'underpaid':
      return 'awaiting_confirmation';
    case 'canceled':
    case 'cancelled':
    case 'failed':
      return 'cancelled';
    case 'refunded':
      return 'refunded';
    case 'chargedback':
      return 'disputed';
    default:
      return 'pending';
  }
}

interface PagarmeOrderResponse {
  id: string;
  code?: string;
  status?: string;
  amount?: number;
  currency?: string;
  charges?: Array<{
    id?: string;
    status?: string;
    paid_at?: string;
    amount?: number;
    last_transaction?: {
      qr_code?: string;
      qr_code_url?: string;
      expires_at?: string;
      line?: string;
      url?: string;
      pdf?: string;
      gateway_response?: {
        errors?: Array<{ message?: string }>;
      };
    };
  }>;
}

interface PagarmeOrdersListResponse {
  data?: PagarmeOrderResponse[];
}

interface PagarmePaymentLinkResponse {
  id: string;
  url?: string;
  status?: string;
  order_code?: string;
}

interface PagarmeWebhookPayload {
  id?: string;
  type?: string;
  data?: {
    id?: string;
    code?: string;
    status?: string;
    amount?: number;
    paid_at?: string;
    metadata?: Record<string, string>;
    order?: {
      id?: string;
      code?: string;
    };
  };
}

function buildBasicAuth(secretKey: string): string {
  return `Basic ${btoa(`${secretKey}:`)}`;
}

function buildPagarmeAddress(address?: CustomerAddress): Record<string, string> {
  const street = address?.street?.trim() || 'Av. Paulista';
  const number = address?.number?.trim() || '1000';
  const neighborhood = address?.neighborhood?.trim() || 'Bela Vista';
  const zip = (address?.zipCode ?? '01310100').replace(/\D/g, '') || '01310100';
  return {
    country: (address?.country?.trim() || 'BR').toUpperCase().slice(0, 2),
    state: (address?.state?.trim() || 'SP').toUpperCase().slice(0, 2),
    city: address?.city?.trim() || 'São Paulo',
    zip_code: zip,
    line_1: `${number}, ${street}, ${neighborhood}`,
    ...(address?.complement?.trim() ? { line_2: address.complement.trim() } : {}),
  };
}

export const pagarmeAdapter: PaymentProviderAdapter = {
  id: 'pagarme',

  isConfigured(env: EnvReader): boolean {
    return Boolean((env('PAGARME_SECRET_KEY') ?? '').trim());
  },

  isWebhookConfigured(env: EnvReader): boolean {
    return Boolean((env('PAGARME_WEBHOOK_SECRET') ?? '').trim());
  },

  async createCharge(input: CreateChargeInput, deps: AdapterDeps): Promise<CreateChargeResult> {
    const secretKey = (deps.env('PAGARME_SECRET_KEY') ?? '').trim();
    if (!secretKey) {
      throw new Error('PAGARME_SECRET_KEY não configurada.');
    }

    const { amount, currency } = validateAmountAndCurrency(input.amount, input.currency);
    const now = (deps.now ?? (() => new Date()))();
    const amountCents = toCents(amount);

    try {
      // Cartão ou multi-método usa Payment Link hospedado com order_code = id da fatura
      if (input.method === 'card' || input.method === 'pix_and_boleto' || input.method === 'all') {
        const acceptedMethods =
          input.method === 'card'
            ? ['credit_card']
            : input.method === 'pix_and_boleto'
              ? ['pix', 'boleto']
              : ['credit_card', 'pix', 'boleto'];

        const linkRes = await fetchWithTimeout(deps.fetchFn, `${PAGARME_BASE_URL}/paymentlinks`, {
          method: 'POST',
          headers: {
            Authorization: buildBasicAuth(secretKey),
            'Content-Type': 'application/json',
            'Idempotency-Key': input.idempotencyKey,
          },
          body: JSON.stringify({
            is_building: false,
            type: 'order',
            order_code: input.invoiceId,
            name: input.description || `Fatura ${input.invoiceNumber}`,
            payment_settings: {
              accepted_payment_methods: acceptedMethods,
              ...(acceptedMethods.includes('credit_card')
                ? {
                    credit_card_settings: {
                      operation_type: 'auth_and_capture',
                      installments_setup: {
                        interest_type: 'simple',
                        max_installments: 1,
                        amount: amountCents,
                      },
                    },
                  }
                : {}),
            },
            cart_settings: {
              items: [
                {
                  amount: amountCents,
                  name: input.description || `Fatura ${input.invoiceNumber}`,
                  default_quantity: 1,
                },
              ],
            },
          }),
        });

        if (!linkRes.ok) {
          const errText = await linkRes.text();
          throw new Error(`Pagar.me payment link failed (${linkRes.status}): ${errText}`);
        }

        const link = (await linkRes.json()) as PagarmePaymentLinkResponse;
        if ((link.status ?? '').toLowerCase() === 'failed') {
          throw new Error(`Pagar.me payment link returned failed status (${link.id}).`);
        }

        const status = mapPagarmeStatus(link.status);
        logPaymentEvent('info', {
          provider: 'pagarme',
          action: 'create_payment_link_ok',
          invoiceId: input.invoiceId,
          externalId: link.id,
          method: input.method,
        });

        return {
          provider: 'pagarme',
          externalId: link.id,
          method: input.method,
          amount,
          currency,
          status,
          invoiceStatus: mapChargeStatusToInvoiceStatus(status),
          checkoutUrl: link.url,
          rawStatus: link.status,
          createdAt: now.toISOString(),
        };
      }

      const cleanDoc = (input.customer.cpfCnpj ?? '').replace(/\D/g, '');
      const customerType = cleanDoc.length === 14 ? 'company' : 'individual';
      const documentType = cleanDoc.length === 14 ? 'CNPJ' : 'CPF';

      const paymentBlock =
        input.method === 'pix'
          ? {
              payment_method: 'pix',
              pix: {
                expires_in: 86400,
              },
            }
          : {
              payment_method: 'boleto',
              boleto: {
                instructions: input.description || `Fatura ${input.invoiceNumber}`,
                due_at: `${input.dueDate}T23:59:59Z`,
              },
            };

      const orderRes = await fetchWithTimeout(deps.fetchFn, `${PAGARME_BASE_URL}/orders`, {
        method: 'POST',
        headers: {
          Authorization: buildBasicAuth(secretKey),
          'Content-Type': 'application/json',
          'Idempotency-Key': input.idempotencyKey,
        },
        body: JSON.stringify({
          code: input.invoiceId,
          items: [
            {
              amount: amountCents,
              description: input.description || `Fatura ${input.invoiceNumber}`,
              quantity: 1,
              code: input.invoiceId,
            },
          ],
          customer: {
            name: input.customer.name,
            email: input.customer.email || 'financeiro@eagledigitalhouse.com.br',
            type: customerType,
            address: buildPagarmeAddress(input.customer.address),
            ...(cleanDoc ? { document: cleanDoc, document_type: documentType } : {}),
          },
          payments: [paymentBlock],
        }),
      });

      if (!orderRes.ok) {
        const errText = await orderRes.text();
        throw new Error(`Pagar.me order failed (${orderRes.status}): ${errText}`);
      }

      const order = (await orderRes.json()) as PagarmeOrderResponse;
      const chargeStatus = (order.charges?.[0]?.status ?? '').toLowerCase();
      if ((order.status ?? '').toLowerCase() === 'failed' || chargeStatus === 'failed') {
        const gwErrors = order.charges?.[0]?.last_transaction?.gateway_response?.errors
          ?.map((e) => e.message)
          .filter(Boolean)
          .join('; ');
        throw new Error(
          `Pagar.me order returned failed status (${order.id})${gwErrors ? `: ${gwErrors}` : ''}.`,
        );
      }

      const status = mapPagarmeStatus(order.status);
      const lastTx = order.charges?.[0]?.last_transaction;

      logPaymentEvent('info', {
        provider: 'pagarme',
        action: 'create_order_ok',
        invoiceId: input.invoiceId,
        externalId: order.id,
        method: input.method,
        status,
      });

      return {
        provider: 'pagarme',
        externalId: order.id,
        method: input.method,
        amount,
        currency,
        status,
        invoiceStatus: mapChargeStatusToInvoiceStatus(status),
        pixCode: lastTx?.qr_code,
        pixQrCodeUrl: lastTx?.qr_code_url,
        boletoLine: lastTx?.line,
        boletoUrl: lastTx?.pdf ?? lastTx?.url,
        expiresAt: lastTx?.expires_at,
        rawStatus: order.status,
        createdAt: now.toISOString(),
      };
    } catch (err) {
      logPaymentEvent('error', {
        provider: 'pagarme',
        action: 'create_charge_error',
        invoiceId: input.invoiceId,
        error: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  },

  async getChargeStatus(
    externalId: string,
    deps: AdapterDeps,
    context?: { invoiceId?: string },
  ): Promise<ChargeStatusResult> {
    const secretKey = (deps.env('PAGARME_SECRET_KEY') ?? '').trim();
    if (!secretKey) {
      throw new Error('PAGARME_SECRET_KEY não configurada.');
    }

    try {
      // Sempre consultar /orders (por code quando for payment link pl_ ou invoiceId conhecido, ou /orders/{id})
      const useCodeLookup = externalId.startsWith('pl_') || (!externalId.startsWith('or_') && Boolean(context?.invoiceId));
      const codeTarget = context?.invoiceId ?? externalId;
      const endpoint = useCodeLookup
        ? `${PAGARME_BASE_URL}/orders?code=${encodeURIComponent(codeTarget)}`
        : `${PAGARME_BASE_URL}/orders/${encodeURIComponent(externalId)}`;

      const res = await fetchWithTimeout(deps.fetchFn, endpoint, {
        method: 'GET',
        headers: {
          Authorization: buildBasicAuth(secretKey),
          Accept: 'application/json',
        },
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Pagar.me get order failed (${res.status}): ${errText}`);
      }

      const body = (await res.json()) as PagarmeOrderResponse | PagarmeOrdersListResponse;
      let order: PagarmeOrderResponse | undefined;
      if (Array.isArray((body as PagarmeOrdersListResponse).data)) {
        const list = (body as PagarmeOrdersListResponse).data!;
        order = list.find((o) => (o.status ?? '').toLowerCase() === 'paid') ?? list[0];
      } else {
        order = body as PagarmeOrderResponse;
      }

      if (!order || !order.id) {
        throw new Error(`Pagar.me order não encontrado para ${externalId}.`);
      }

      const status = mapPagarmeStatus(order.status);
      return {
        provider: 'pagarme',
        externalId: order.id,
        status,
        invoiceStatus: mapChargeStatusToInvoiceStatus(status),
        paidAt: order.charges?.[0]?.paid_at,
        invoiceId: order.code ?? context?.invoiceId,
        rawStatus: order.status,
        amount: typeof order.amount === 'number' ? order.amount / 100 : undefined,
        currency: order.currency?.toUpperCase() ?? 'BRL',
      };
    } catch (err) {
      logPaymentEvent('error', {
        provider: 'pagarme',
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
    const secret = (deps.env('PAGARME_WEBHOOK_SECRET') ?? '').trim();
    if (!secret) {
      return { valid: false, statusCode: 503, reason: 'payments_disabled' };
    }

    // Pagar.me v5: não confiar em x-hub-signature não verificado; aceitar o webhook e confirmar via GET /orders antes de aplicar.
    let payload: PagarmeWebhookPayload;
    try {
      payload = JSON.parse(req.rawBody) as PagarmeWebhookPayload;
    } catch {
      return { valid: false, statusCode: 400, reason: 'JSON inválido.' };
    }

    const rawType = (payload.type ?? '').toLowerCase();
    const externalId = payload.data?.order?.id ?? payload.data?.id;
    const invoiceId =
      payload.data?.order?.code ??
      payload.data?.code ??
      payload.data?.metadata?.invoice_id;

    let eventType: WebhookEventType = 'ignored';
    switch (rawType) {
      case 'order.paid':
      case 'charge.paid':
        eventType = 'charge.paid';
        break;
      case 'order.payment_failed':
      case 'charge.payment_failed':
      case 'order.canceled':
      case 'charge.canceled':
        eventType = 'charge.cancelled';
        break;
      case 'charge.refunded':
        eventType = 'charge.refunded';
        break;
      case 'charge.chargedback':
        eventType = 'charge.disputed';
        break;
      case 'charge.pending':
      case 'order.created':
        eventType = 'charge.updated';
        break;
      default:
        eventType = 'ignored';
        break;
    }

    return {
      valid: true,
      event: {
        provider: 'pagarme',
        eventId: payload.id ?? `${rawType}:${externalId ?? 'unknown'}`,
        eventType,
        externalId,
        invoiceId,
        paidAt: payload.data?.paid_at,
        amount: typeof payload.data?.amount === 'number' ? payload.data.amount / 100 : undefined,
        currency: 'BRL',
        rawStatus: payload.data?.status ?? rawType,
        needsRequery: Boolean((externalId || invoiceId) && eventType !== 'ignored'),
      },
    };
  },
};
