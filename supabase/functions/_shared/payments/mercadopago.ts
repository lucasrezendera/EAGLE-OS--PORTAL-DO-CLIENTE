import { constantTimeEquals, hmacSha256Hex, parseKeyValueHeader } from './crypto.ts';
import {
  fetchWithTimeout,
  getHeader,
  logPaymentEvent,
  mapChargeStatusToInvoiceStatus,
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

const MP_BASE_URL = 'https://api.mercadopago.com';

export function mapMercadoPagoStatus(rawStatus: string | undefined): ChargeStatus {
  switch ((rawStatus ?? '').toLowerCase()) {
    case 'approved':
      return 'paid';
    case 'authorized':
    case 'in_process':
    case 'in_mediation':
      return 'awaiting_confirmation';
    case 'pending':
      return 'pending';
    case 'rejected':
    case 'cancelled':
      return 'cancelled';
    case 'refunded':
      return 'refunded';
    case 'charged_back':
      return 'disputed';
    default:
      return 'pending';
  }
}

interface MercadoPagoPaymentResponse {
  id: number | string;
  status?: string;
  transaction_amount?: number;
  currency_id?: string;
  external_reference?: string;
  date_approved?: string;
  date_of_expiration?: string;
  point_of_interaction?: {
    transaction_data?: {
      qr_code?: string;
      qr_code_base64?: string;
      ticket_url?: string;
    };
  };
  transaction_details?: {
    external_resource_url?: string;
    digitable_line?: string;
  };
  barcode?: {
    content?: string;
  };
}

interface MercadoPagoPreferenceResponse {
  id: string;
  init_point?: string;
  sandbox_init_point?: string;
}

interface MercadoPagoWebhookPayload {
  id?: string | number;
  type?: string;
  action?: string;
  data?: {
    id?: string | number;
  };
}

function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: 'Cliente', lastName: 'Portal' };
  if (parts.length === 1) return { firstName: parts[0]!, lastName: 'Portal' };
  return { firstName: parts[0]!, lastName: parts.slice(1).join(' ') };
}

function buildMpBoletoAddress(address?: CustomerAddress): Record<string, string> {
  const zip = (address?.zipCode ?? '01310100').replace(/\D/g, '') || '01310100';
  return {
    zip_code: zip,
    street_name: address?.street?.trim() || 'Av. Paulista',
    street_number: address?.number?.trim() || '1000',
    neighborhood: address?.neighborhood?.trim() || 'Bela Vista',
    city: address?.city?.trim() || 'São Paulo',
    federal_unit: (address?.state?.trim() || 'SP').toUpperCase().slice(0, 2),
  };
}

function resolveNotificationUrl(inputUrl: string | undefined, env: EnvReader): string | undefined {
  if (inputUrl?.trim()) return inputUrl.trim();
  const baseUrl = (env('SUPABASE_PUBLIC_URL') ?? env('SUPABASE_URL') ?? '').trim().replace(/\/$/, '');
  if (!baseUrl) return undefined;
  return `${baseUrl}/functions/v1/payments-webhook-mercadopago`;
}

export const mercadoPagoAdapter: PaymentProviderAdapter = {
  id: 'mercadopago',

  isConfigured(env: EnvReader): boolean {
    return Boolean((env('MERCADOPAGO_ACCESS_TOKEN') ?? '').trim());
  },

  isWebhookConfigured(env: EnvReader): boolean {
    return Boolean((env('MERCADOPAGO_WEBHOOK_SECRET') ?? '').trim());
  },

  async createCharge(input: CreateChargeInput, deps: AdapterDeps): Promise<CreateChargeResult> {
    const accessToken = (deps.env('MERCADOPAGO_ACCESS_TOKEN') ?? '').trim();
    if (!accessToken) {
      throw new Error('MERCADOPAGO_ACCESS_TOKEN não configurado.');
    }

    const { amount, currency } = validateAmountAndCurrency(input.amount, input.currency);
    const now = (deps.now ?? (() => new Date()))();
    const { firstName, lastName } = splitName(input.customer.name);
    const payerEmail = input.customer.email?.trim() || 'financeiro@eagledigitalhouse.com.br';
    const cleanCpfCnpj = (input.customer.cpfCnpj ?? '').replace(/\D/g, '');
    const identification =
      cleanCpfCnpj.length === 11
        ? { type: 'CPF', number: cleanCpfCnpj }
        : cleanCpfCnpj.length === 14
          ? { type: 'CNPJ', number: cleanCpfCnpj }
          : undefined;

    const notificationUrl = resolveNotificationUrl(input.notificationUrl, deps.env);

    try {
      // Cartão ou multi-método usa Checkout Pro (hospedado pelo Mercado Pago)
      if (input.method === 'card' || input.method === 'pix_and_boleto' || input.method === 'all') {
        const prefRes = await fetchWithTimeout(deps.fetchFn, `${MP_BASE_URL}/checkout/preferences`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            items: [
              {
                id: input.invoiceId,
                title: input.description || `Fatura ${input.invoiceNumber}`,
                quantity: 1,
                currency_id: currency,
                unit_price: amount,
              },
            ],
            payer: {
              email: payerEmail,
              name: firstName,
              surname: lastName,
              ...(identification ? { identification } : {}),
            },
            external_reference: input.invoiceId,
            ...(input.successUrl || input.cancelUrl
              ? {
                  back_urls: {
                    success: input.successUrl ?? input.cancelUrl ?? '',
                    failure: input.cancelUrl ?? input.successUrl ?? '',
                    pending: input.successUrl ?? input.cancelUrl ?? '',
                  },
                  auto_return: 'approved',
                }
              : {}),
            ...(notificationUrl ? { notification_url: notificationUrl } : {}),
          }),
        });

        if (!prefRes.ok) {
          const errText = await prefRes.text();
          throw new Error(`Mercado Pago preference failed (${prefRes.status}): ${errText}`);
        }

        const pref = (await prefRes.json()) as MercadoPagoPreferenceResponse;
        const isSandbox =
          input.environment === 'sandbox' ||
          (deps.env('MERCADOPAGO_ENV') ?? '').trim().toLowerCase() === 'sandbox' ||
          accessToken.startsWith('TEST-');

        logPaymentEvent('info', {
          provider: 'mercadopago',
          action: 'create_preference_ok',
          invoiceId: input.invoiceId,
          externalId: pref.id,
          method: input.method,
        });

        return {
          provider: 'mercadopago',
          externalId: pref.id,
          method: input.method,
          amount,
          currency,
          status: 'pending',
          invoiceStatus: 'open',
          checkoutUrl: isSandbox ? (pref.sandbox_init_point ?? pref.init_point) : pref.init_point,
          createdAt: now.toISOString(),
        };
      }

      const paymentMethodId = input.method === 'pix' ? 'pix' : 'bolbradesco';
      const payerPayload: Record<string, unknown> = {
        email: payerEmail,
        first_name: firstName,
        last_name: lastName,
        ...(identification ? { identification } : {}),
      };

      if (paymentMethodId === 'bolbradesco') {
        payerPayload.address = buildMpBoletoAddress(input.customer.address);
      }

      const paymentRes = await fetchWithTimeout(deps.fetchFn, `${MP_BASE_URL}/v1/payments`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'X-Idempotency-Key': input.idempotencyKey,
        },
        body: JSON.stringify({
          transaction_amount: amount,
          description: input.description || `Fatura ${input.invoiceNumber}`,
          payment_method_id: paymentMethodId,
          external_reference: input.invoiceId,
          ...(notificationUrl ? { notification_url: notificationUrl } : {}),
          payer: payerPayload,
        }),
      });

      if (!paymentRes.ok) {
        const errText = await paymentRes.text();
        throw new Error(`Mercado Pago create payment failed (${paymentRes.status}): ${errText}`);
      }

      const payment = (await paymentRes.json()) as MercadoPagoPaymentResponse;
      const status = mapMercadoPagoStatus(payment.status);

      logPaymentEvent('info', {
        provider: 'mercadopago',
        action: 'create_payment_ok',
        invoiceId: input.invoiceId,
        externalId: String(payment.id),
        method: input.method,
        status,
      });

      return {
        provider: 'mercadopago',
        externalId: String(payment.id),
        method: input.method,
        amount,
        currency,
        status,
        invoiceStatus: mapChargeStatusToInvoiceStatus(status),
        pixCode: payment.point_of_interaction?.transaction_data?.qr_code,
        pixQrCodeBase64: payment.point_of_interaction?.transaction_data?.qr_code_base64,
        checkoutUrl: payment.point_of_interaction?.transaction_data?.ticket_url,
        boletoUrl: payment.transaction_details?.external_resource_url,
        boletoLine:
          payment.transaction_details?.digitable_line ?? payment.barcode?.content,
        expiresAt: payment.date_of_expiration,
        rawStatus: payment.status,
        createdAt: now.toISOString(),
      };
    } catch (err) {
      logPaymentEvent('error', {
        provider: 'mercadopago',
        action: 'create_charge_error',
        invoiceId: input.invoiceId,
        error: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  },

  async getChargeStatus(externalId: string, deps: AdapterDeps): Promise<ChargeStatusResult> {
    const accessToken = (deps.env('MERCADOPAGO_ACCESS_TOKEN') ?? '').trim();
    if (!accessToken) {
      throw new Error('MERCADOPAGO_ACCESS_TOKEN não configurado.');
    }

    try {
      const res = await fetchWithTimeout(
        deps.fetchFn,
        `${MP_BASE_URL}/v1/payments/${encodeURIComponent(externalId)}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/json',
          },
        },
      );

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Mercado Pago get payment failed (${res.status}): ${errText}`);
      }

      const payment = (await res.json()) as MercadoPagoPaymentResponse;
      const status = mapMercadoPagoStatus(payment.status);
      return {
        provider: 'mercadopago',
        externalId: String(payment.id),
        status,
        invoiceStatus: mapChargeStatusToInvoiceStatus(status),
        paidAt: payment.date_approved,
        invoiceId: payment.external_reference,
        rawStatus: payment.status,
        amount: payment.transaction_amount,
        currency: payment.currency_id ?? 'BRL',
      };
    } catch (err) {
      logPaymentEvent('error', {
        provider: 'mercadopago',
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
    const secret = (deps.env('MERCADOPAGO_WEBHOOK_SECRET') ?? '').trim();
    if (!secret) {
      return { valid: false, statusCode: 503, reason: 'payments_disabled' };
    }

    const xSignature = getHeader(req.headers, 'x-signature').trim();
    const xRequestId = getHeader(req.headers, 'x-request-id').trim();
    if (!xSignature || !xRequestId) {
      return {
        valid: false,
        statusCode: 401,
        reason: 'Headers x-signature e x-request-id são obrigatórios.',
      };
    }

    const sigParts = parseKeyValueHeader(xSignature);
    const tsRaw = sigParts.get('ts')?.[0] ?? '';
    const v1 = sigParts.get('v1')?.[0] ?? '';
    if (!tsRaw || !v1) {
      return { valid: false, statusCode: 401, reason: 'Formato de x-signature inválido.' };
    }

    const tsNum = Number(tsRaw);
    if (!Number.isFinite(tsNum) || tsNum <= 0) {
      return { valid: false, statusCode: 401, reason: 'Timestamp de assinatura inválido.' };
    }

    let payload: MercadoPagoWebhookPayload = {};
    try {
      if (req.rawBody.trim()) {
        payload = JSON.parse(req.rawBody) as MercadoPagoWebhookPayload;
      }
    } catch {
      return { valid: false, statusCode: 400, reason: 'JSON inválido.' };
    }

    const rawDataId =
      req.queryParams?.['data.id'] ??
      (payload.data?.id !== undefined ? String(payload.data.id) : '');
    if (!rawDataId) {
      return { valid: false, statusCode: 400, reason: 'data.id ausente no webhook.' };
    }

    // Documentação oficial MP: converter data.id para minúsculas antes do manifest
    // Sem janela de tolerância de 300s: a veracidade e estado atual são confirmados via GET /v1/payments/{id}
    const normalizedDataId = String(rawDataId).toLowerCase();
    const manifest = `id:${normalizedDataId};request-id:${xRequestId};ts:${tsRaw};`;
    const expectedHex = await hmacSha256Hex(secret, manifest);

    if (!constantTimeEquals(expectedHex, v1.toLowerCase())) {
      return { valid: false, statusCode: 401, reason: 'Assinatura Mercado Pago inválida.' };
    }

    const topic = (payload.type ?? '').toLowerCase();
    const action = (payload.action ?? '').toLowerCase();
    const isPaymentEvent = topic === 'payment' || action.startsWith('payment.');
    const eventId = String(payload.id ?? `${xRequestId}:${normalizedDataId}`);
    const eventType: WebhookEventType = isPaymentEvent ? 'charge.updated' : 'ignored';

    return {
      valid: true,
      event: {
        provider: 'mercadopago',
        eventId,
        eventType,
        externalId: String(rawDataId),
        needsRequery: isPaymentEvent,
      },
    };
  },
};
