import { constantTimeEquals } from './crypto.ts';
import {
  fetchWithTimeout,
  getHeader,
  logPaymentEvent,
  mapChargeStatusToInvoiceStatus,
  todayInSaoPaulo,
  validateAmountAndCurrency,
  validateCpfCnpj,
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

function resolveAsaasEnv(env: EnvReader): 'sandbox' | 'production' | null {
  const explicitEnv = (env('ASAAS_ENV') ?? '').trim().toLowerCase();
  if (explicitEnv === 'production' || explicitEnv === 'sandbox') {
    return explicitEnv;
  }
  return null;
}

function resolveAsaasBaseUrl(env: EnvReader, requestedEnv?: 'sandbox' | 'production'): string {
  const configuredEnv = resolveAsaasEnv(env);
  if (!configuredEnv) {
    throw new Error('ASAAS_ENV é obrigatório e deve ser "sandbox" ou "production".');
  }
  if (requestedEnv && requestedEnv !== configuredEnv) {
    throw new Error(
      `Ambiente Asaas divergente: config da marca pede "${requestedEnv}", mas ASAAS_ENV está "${configuredEnv}".`,
    );
  }
  return configuredEnv === 'production'
    ? 'https://api.asaas.com/v3'
    : 'https://api-sandbox.asaas.com/v3';
}

function mapBillingType(method: PaymentMethod): 'PIX' | 'BOLETO' | 'CREDIT_CARD' | 'UNDEFINED' {
  switch (method) {
    case 'pix':
      return 'PIX';
    case 'boleto':
      return 'BOLETO';
    case 'card':
      return 'CREDIT_CARD';
    case 'pix_and_boleto':
    case 'all':
    default:
      return 'UNDEFINED';
  }
}

export function mapAsaasStatus(rawStatus: string | undefined): ChargeStatus {
  switch ((rawStatus ?? '').toUpperCase()) {
    case 'RECEIVED':
    case 'CONFIRMED':
    case 'RECEIVED_IN_CASH':
      return 'paid';
    case 'OVERDUE':
      return 'overdue';
    case 'REFUNDED':
    case 'REFUND_REQUESTED':
      return 'refunded';
    case 'CHARGEBACK_REQUESTED':
    case 'CHARGEBACK_DISPUTE':
      return 'disputed';
    case 'DELETED':
    case 'CANCELED':
      return 'cancelled';
    case 'AWAITING_RISK_ANALYSIS':
      return 'awaiting_confirmation';
    case 'PENDING':
    default:
      return 'pending';
  }
}

interface AsaasCustomerList {
  data?: Array<{ id: string }>;
}

interface AsaasPaymentResponse {
  id: string;
  status?: string;
  value?: number;
  invoiceUrl?: string;
  bankSlipUrl?: string;
  externalReference?: string;
  confirmedDate?: string;
  paymentDate?: string;
  clientPaymentDate?: string;
  errors?: Array<{ description?: string }>;
}

interface AsaasPixQrCodeResponse {
  encodedImage?: string;
  payload?: string;
  expirationDate?: string;
}

interface AsaasIdentificationFieldResponse {
  identificationField?: string;
}

interface AsaasWebhookPayload {
  id?: string;
  event?: string;
  payment?: {
    id?: string;
    status?: string;
    value?: number;
    externalReference?: string;
    confirmedDate?: string;
    paymentDate?: string;
    clientPaymentDate?: string;
  };
}

async function ensureAsaasCustomer(
  baseUrl: string,
  apiKey: string,
  input: CreateChargeInput,
  fetchFn: AdapterDeps['fetchFn'],
): Promise<string> {
  const validCpfCnpj = validateCpfCnpj(input.customer.cpfCnpj);

  // Busca cliente existente por marca (externalReference) antes de criar
  const searchRes = await fetchWithTimeout(
    fetchFn,
    `${baseUrl}/customers?externalReference=${encodeURIComponent(input.brandId)}&limit=1`,
    {
      method: 'GET',
      headers: {
        accept: 'application/json',
        access_token: apiKey,
      },
    },
  );

  if (searchRes.ok) {
    const list = (await searchRes.json()) as AsaasCustomerList;
    const existingId = list.data?.[0]?.id;
    if (existingId) return existingId;
  }

  const createRes = await fetchWithTimeout(fetchFn, `${baseUrl}/customers`, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      access_token: apiKey,
    },
    body: JSON.stringify({
      name: input.customer.name,
      email: input.customer.email,
      ...(validCpfCnpj ? { cpfCnpj: validCpfCnpj } : {}),
      mobilePhone: input.customer.phone,
      externalReference: input.brandId,
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Asaas customer creation failed (${createRes.status}): ${errText}`);
  }

  const created = (await createRes.json()) as { id?: string };
  if (!created.id) {
    throw new Error('Asaas customer creation returned empty id.');
  }
  return created.id;
}

export const asaasAdapter: PaymentProviderAdapter = {
  id: 'asaas',

  isConfigured(env: EnvReader): boolean {
    return Boolean((env('ASAAS_API_KEY') ?? '').trim()) && resolveAsaasEnv(env) !== null;
  },

  isWebhookConfigured(env: EnvReader): boolean {
    return Boolean((env('ASAAS_WEBHOOK_TOKEN') ?? '').trim());
  },

  async createCharge(input: CreateChargeInput, deps: AdapterDeps): Promise<CreateChargeResult> {
    const apiKey = (deps.env('ASAAS_API_KEY') ?? '').trim();
    if (!apiKey) {
      throw new Error('ASAAS_API_KEY não configurada.');
    }

    const { amount, currency } = validateAmountAndCurrency(input.amount, input.currency);
    const baseUrl = resolveAsaasBaseUrl(deps.env, input.environment);
    const now = (deps.now ?? (() => new Date()))();
    const todaySp = todayInSaoPaulo(now);
    const effectiveDueDate =
      input.dueDate && input.dueDate >= todaySp ? input.dueDate : todaySp;

    if (effectiveDueDate !== input.dueDate) {
      logPaymentEvent('info', {
        provider: 'asaas',
        action: 'adjust_past_due_date',
        invoiceId: input.invoiceId,
        originalDueDate: input.dueDate,
        effectiveDueDate,
      });
    }

    try {
      const customerId = await ensureAsaasCustomer(baseUrl, apiKey, input, deps.fetchFn);
      const billingType = mapBillingType(input.method);

      const paymentRes = await fetchWithTimeout(deps.fetchFn, `${baseUrl}/payments`, {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          access_token: apiKey,
        },
        body: JSON.stringify({
          customer: customerId,
          billingType,
          value: amount,
          dueDate: effectiveDueDate,
          description: input.description,
          externalReference: input.invoiceId,
        }),
      });

      if (!paymentRes.ok) {
        const errText = await paymentRes.text();
        throw new Error(`Asaas create payment failed (${paymentRes.status}): ${errText}`);
      }

      const payment = (await paymentRes.json()) as AsaasPaymentResponse;
      let pixCode: string | undefined;
      let pixQrCodeBase64: string | undefined;
      let expiresAt: string | undefined;
      let boletoLine: string | undefined;

      if (billingType === 'PIX' || billingType === 'UNDEFINED') {
        const pixRes = await fetchWithTimeout(
          deps.fetchFn,
          `${baseUrl}/payments/${payment.id}/pixQrCode`,
          {
            method: 'GET',
            headers: { accept: 'application/json', access_token: apiKey },
          },
        );
        if (pixRes.ok) {
          const pixData = (await pixRes.json()) as AsaasPixQrCodeResponse;
          pixCode = pixData.payload;
          pixQrCodeBase64 = pixData.encodedImage;
          expiresAt = pixData.expirationDate;
        }
      }

      if (billingType === 'BOLETO' || billingType === 'UNDEFINED') {
        const boletoRes = await fetchWithTimeout(
          deps.fetchFn,
          `${baseUrl}/payments/${payment.id}/identificationField`,
          {
            method: 'GET',
            headers: { accept: 'application/json', access_token: apiKey },
          },
        );
        if (boletoRes.ok) {
          const boletoData = (await boletoRes.json()) as AsaasIdentificationFieldResponse;
          boletoLine = boletoData.identificationField;
        }
      }

      const status = mapAsaasStatus(payment.status);
      logPaymentEvent('info', {
        provider: 'asaas',
        action: 'create_charge_ok',
        invoiceId: input.invoiceId,
        externalId: payment.id,
        method: input.method,
        status,
      });

      return {
        provider: 'asaas',
        externalId: payment.id,
        method: input.method,
        amount,
        currency,
        status,
        invoiceStatus: mapChargeStatusToInvoiceStatus(status),
        pixCode,
        pixQrCodeBase64,
        boletoLine,
        boletoUrl: payment.bankSlipUrl,
        checkoutUrl: payment.invoiceUrl,
        expiresAt,
        rawStatus: payment.status,
        createdAt: now.toISOString(),
      };
    } catch (err) {
      logPaymentEvent('error', {
        provider: 'asaas',
        action: 'create_charge_error',
        invoiceId: input.invoiceId,
        error: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  },

  async getChargeStatus(externalId: string, deps: AdapterDeps): Promise<ChargeStatusResult> {
    const apiKey = (deps.env('ASAAS_API_KEY') ?? '').trim();
    if (!apiKey) {
      throw new Error('ASAAS_API_KEY não configurada.');
    }

    const baseUrl = resolveAsaasBaseUrl(deps.env);
    try {
      const res = await fetchWithTimeout(
        deps.fetchFn,
        `${baseUrl}/payments/${encodeURIComponent(externalId)}`,
        {
          method: 'GET',
          headers: {
            accept: 'application/json',
            access_token: apiKey,
          },
        },
      );

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Asaas get payment failed (${res.status}): ${errText}`);
      }

      const payment = (await res.json()) as AsaasPaymentResponse;
      const status = mapAsaasStatus(payment.status);
      return {
        provider: 'asaas',
        externalId: payment.id,
        status,
        invoiceStatus: mapChargeStatusToInvoiceStatus(status),
        paidAt: payment.paymentDate ?? payment.confirmedDate ?? payment.clientPaymentDate,
        invoiceId: payment.externalReference,
        rawStatus: payment.status,
        amount: payment.value,
        currency: 'BRL',
      };
    } catch (err) {
      logPaymentEvent('error', {
        provider: 'asaas',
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
    const webhookToken = (deps.env('ASAAS_WEBHOOK_TOKEN') ?? '').trim();
    if (!webhookToken) {
      return { valid: false, statusCode: 503, reason: 'payments_disabled' };
    }

    const providedToken = getHeader(req.headers, 'asaas-access-token').trim();
    if (!providedToken || !constantTimeEquals(providedToken, webhookToken)) {
      return { valid: false, statusCode: 401, reason: 'Assinatura Asaas inválida.' };
    }

    let payload: AsaasWebhookPayload;
    try {
      payload = JSON.parse(req.rawBody) as AsaasWebhookPayload;
    } catch {
      return { valid: false, statusCode: 400, reason: 'JSON inválido.' };
    }

    const rawEvent = (payload.event ?? '').toUpperCase();
    const eventId = (payload.id ?? `${rawEvent}:${payload.payment?.id ?? 'unknown'}`).trim();
    const externalId = payload.payment?.id;
    const invoiceId = payload.payment?.externalReference;

    let eventType: WebhookEventType = 'ignored';
    switch (rawEvent) {
      case 'PAYMENT_RECEIVED':
      case 'PAYMENT_CONFIRMED':
        eventType = 'charge.paid';
        break;
      case 'PAYMENT_OVERDUE':
        eventType = 'charge.overdue';
        break;
      case 'PAYMENT_DELETED':
        eventType = 'charge.cancelled';
        break;
      case 'PAYMENT_REFUNDED':
        eventType = 'charge.refunded';
        break;
      case 'PAYMENT_CHARGEBACK_REQUESTED':
      case 'PAYMENT_CHARGEBACK_DISPUTE':
        eventType = 'charge.disputed';
        break;
      case 'PAYMENT_UPDATED':
      case 'PAYMENT_CREATED':
      case 'PAYMENT_RESTORED':
        eventType = 'charge.updated';
        break;
      default:
        eventType = 'ignored';
        break;
    }

    return {
      valid: true,
      event: {
        provider: 'asaas',
        eventId,
        eventType,
        externalId,
        invoiceId,
        paidAt:
          payload.payment?.paymentDate ??
          payload.payment?.confirmedDate ??
          payload.payment?.clientPaymentDate,
        amount: typeof payload.payment?.value === 'number' ? payload.payment.value : undefined,
        currency: 'BRL',
        rawStatus: payload.payment?.status ?? rawEvent,
        needsRequery: Boolean(externalId && eventType !== 'ignored'),
      },
    };
  },
};
