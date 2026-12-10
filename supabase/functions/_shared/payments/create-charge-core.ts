import {
  getPaymentAdapter,
  isPaymentsExplicitlyDisabled,
  isProviderFullyConfigured,
  resolveConfiguredProviderId,
} from './index.ts';
import {
  logPaymentEvent,
  type CustomerAddress,
  type EnvReader,
  type FetchLike,
  type PaymentMethod,
  type PaymentProviderId,
} from './types.ts';

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const VALID_METHODS = new Set<PaymentMethod>(['pix', 'boleto', 'card', 'pix_and_boleto', 'all']);
const INACTIVE_GATEWAY_STATUSES = new Set([
  'cancelled',
  'canceled',
  'expired',
  'failed',
  'refunded',
  'chargedback',
  'disputed',
]);

export interface CreateChargeRequestBody {
  invoiceId?: string;
  method?: PaymentMethod;
  idempotencyKey?: string;
  successUrl?: string;
  cancelUrl?: string;
  customer?: {
    name?: string;
    email?: string;
    cpfCnpj?: string;
    phone?: string;
    address?: CustomerAddress;
  };
}

export interface CreateChargeInvoiceData {
  id: string;
  brandId: string;
  number: string;
  description: string;
  amount: number;
  dueDate: string;
  status: string;
  paymentMethods: Record<string, unknown>;
  paymentGateway: Record<string, unknown> | null;
}

export interface CreateChargeBrandData {
  name: string;
  cnpj?: string;
}

export interface CreateChargeConfigData {
  provider: string;
  enabled: boolean;
  environment: 'sandbox' | 'production';
  allowedMethods: string[];
}

export interface CreateChargeDbClient {
  getUserFromJwt(jwt: string): Promise<{ id: string; email?: string } | null>;
  getInvoice(invoiceId: string): Promise<CreateChargeInvoiceData | null>;
  canUserManageBilling(userId: string, brandId: string): Promise<boolean>;
  getBrand(brandId: string): Promise<CreateChargeBrandData | null>;
  getPaymentConfig(brandId: string): Promise<CreateChargeConfigData | null>;
  attachCharge(params: {
    invoiceId: string;
    paymentMethods: Record<string, unknown>;
    paymentGateway: Record<string, unknown>;
  }): Promise<void>;
}

export interface CreateChargeDeps {
  env: EnvReader;
  fetchFn: FetchLike;
  db: CreateChargeDbClient;
  now?: () => Date;
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function anyProviderConfigured(env: EnvReader): boolean {
  const candidates: PaymentProviderId[] = ['asaas', 'mercadopago', 'stripe', 'pagarme'];
  return candidates.some((id) => {
    const adapter = getPaymentAdapter(id);
    return adapter ? isProviderFullyConfigured(adapter, env) : false;
  });
}

export function isAllowedRedirectUrl(rawUrl: string, env: EnvReader): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  if (parsed.origin === 'https://portal.eagledigitalhouse.com') {
    return true;
  }

  const isDev =
    (env('ENVIRONMENT') ?? '').trim().toLowerCase() === 'development' ||
    (env('NODE_ENV') ?? '').trim().toLowerCase() === 'development' ||
    (env('PORTAL_ALLOW_LOCALHOST_REDIRECT') ?? '').trim().toLowerCase() === 'true';

  if (isDev && parsed.origin === 'http://localhost:3000') {
    return true;
  }

  return false;
}

export async function processCreateCharge(
  req: Request,
  deps: CreateChargeDeps,
): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
  }

  if (isPaymentsExplicitlyDisabled(deps.env) || !anyProviderConfigured(deps.env)) {
    return jsonResponse(
      {
        ok: false,
        error: 'payments_disabled',
        message: 'Pagamentos online desativados. Configure as chaves de API e webhook do provedor para ativar.',
      },
      503,
    );
  }

  const authHeader = req.headers.get('authorization') ?? '';
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
  }

  let body: CreateChargeRequestBody;
  try {
    body = (await req.json()) as CreateChargeRequestBody;
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
  }

  const invoiceId = (body.invoiceId ?? '').trim();
  const method: PaymentMethod = VALID_METHODS.has(body.method as PaymentMethod)
    ? (body.method as PaymentMethod)
    : 'pix';

  if (!invoiceId) {
    return jsonResponse({ ok: false, error: 'invoiceId é obrigatório.' }, 400);
  }

  if (body.successUrl && !isAllowedRedirectUrl(body.successUrl, deps.env)) {
    return jsonResponse(
      { ok: false, error: 'invalid_redirect_url', message: 'successUrl fora dos domínios permitidos.' },
      400,
    );
  }
  if (body.cancelUrl && !isAllowedRedirectUrl(body.cancelUrl, deps.env)) {
    return jsonResponse(
      { ok: false, error: 'invalid_redirect_url', message: 'cancelUrl fora dos domínios permitidos.' },
      400,
    );
  }

  const jwt = authHeader.slice(7).trim();
  let user: { id: string; email?: string } | null;
  try {
    user = await deps.db.getUserFromJwt(jwt);
  } catch (err) {
    logPaymentEvent('error', {
      action: 'create_charge_auth_error',
      error: err instanceof Error ? err.message : String(err),
    });
    return jsonResponse({ ok: false, error: 'auth_check_failed' }, 500);
  }
  if (!user) {
    return jsonResponse({ ok: false, error: 'Invalid user token' }, 401);
  }

  let invoice: CreateChargeInvoiceData | null;
  try {
    invoice = await deps.db.getInvoice(invoiceId);
  } catch (err) {
    logPaymentEvent('error', {
      action: 'create_charge_invoice_lookup_error',
      invoiceId,
      error: err instanceof Error ? err.message : String(err),
    });
    return jsonResponse({ ok: false, error: 'invoice_lookup_failed' }, 500);
  }

  if (!invoice) {
    return jsonResponse({ ok: false, error: 'Fatura não encontrada.' }, 404);
  }

  let canManage: boolean;
  let brandRow: CreateChargeBrandData | null;
  let brandConfig: CreateChargeConfigData | null;
  try {
    [canManage, brandRow, brandConfig] = await Promise.all([
      deps.db.canUserManageBilling(user.id, invoice.brandId),
      deps.db.getBrand(invoice.brandId),
      deps.db.getPaymentConfig(invoice.brandId),
    ]);
  } catch (err) {
    logPaymentEvent('error', {
      action: 'create_charge_context_error',
      invoiceId,
      error: err instanceof Error ? err.message : String(err),
    });
    return jsonResponse({ ok: false, error: 'context_lookup_failed' }, 500);
  }

  if (!canManage) {
    return jsonResponse({ ok: false, error: 'Forbidden' }, 403);
  }

  if (invoice.status === 'paid' || invoice.status === 'refunded' || invoice.status === 'disputed') {
    return jsonResponse({ ok: false, error: 'invoice_already_settled' }, 409);
  }

  if (brandConfig && brandConfig.enabled === false) {
    return jsonResponse(
      { ok: false, error: 'payments_disabled', message: 'Pagamentos online desativados para esta marca.' },
      503,
    );
  }

  if (
    brandConfig &&
    Array.isArray(brandConfig.allowedMethods) &&
    brandConfig.allowedMethods.length > 0 &&
    !brandConfig.allowedMethods.includes(method)
  ) {
    return jsonResponse(
      {
        ok: false,
        error: 'method_not_allowed',
        message: `Método "${method}" não permitido para esta marca.`,
      },
      400,
    );
  }

  const providerId = resolveConfiguredProviderId(deps.env, brandConfig?.provider ?? null);
  if (!providerId) {
    return jsonResponse(
      { ok: false, error: 'payments_disabled', message: 'Nenhum provedor de pagamento ativo.' },
      503,
    );
  }

  const adapter = getPaymentAdapter(providerId);
  if (!adapter || !isProviderFullyConfigured(adapter, deps.env)) {
    return jsonResponse(
      {
        ok: false,
        error: 'payments_disabled',
        message: `Provedor ${providerId} sem chaves de API e webhook configuradas.`,
      },
      503,
    );
  }

  // Reusar cobrança ativa se já existir para o mesmo provedor e método
  const existingGw = invoice.paymentGateway;
  if (
    existingGw &&
    typeof existingGw.externalId === 'string' &&
    existingGw.externalId.trim().length > 0 &&
    existingGw.provider === providerId &&
    (!existingGw.method || existingGw.method === method) &&
    !INACTIVE_GATEWAY_STATUSES.has(String(existingGw.status ?? '').toLowerCase())
  ) {
    logPaymentEvent('info', {
      provider: providerId,
      action: 'reuse_active_charge',
      invoiceId: invoice.id,
      externalId: existingGw.externalId,
      method,
    });
    return jsonResponse(
      {
        ok: true,
        reused: true,
        charge: {
          provider: providerId,
          externalId: existingGw.externalId,
          method,
          amount: Number(invoice.amount),
          currency: 'BRL',
          status: existingGw.status ?? 'pending',
          checkoutUrl: existingGw.checkoutUrl,
          boletoUrl: existingGw.boletoUrl,
          pixQrCodeBase64: existingGw.pixQrCode,
          pixCode: invoice.paymentMethods?.pixCode,
          boletoLine: invoice.paymentMethods?.boletoLine,
          createdAt: existingGw.updatedAt ?? new Date().toISOString(),
        },
      },
      200,
    );
  }

  // Ignora idempotencyKey do cliente e deriva exclusivamente no servidor
  const derivedIdempotencyKey = `portal-${invoice.id}-${providerId}-${method}`;

  let charge;
  try {
    charge = await adapter.createCharge(
      {
        invoiceId: invoice.id,
        brandId: invoice.brandId,
        invoiceNumber: invoice.number,
        amount: Number(invoice.amount),
        currency: 'BRL',
        dueDate: invoice.dueDate,
        description: invoice.description || `Fatura ${invoice.number}`,
        customer: {
          name: body.customer?.name?.trim() || brandRow?.name || 'Cliente Portal',
          email: body.customer?.email?.trim() || user.email || undefined,
          cpfCnpj: body.customer?.cpfCnpj?.trim() || brandRow?.cnpj?.trim() || undefined,
          phone: body.customer?.phone?.trim(),
          address: body.customer?.address,
        },
        method,
        idempotencyKey: derivedIdempotencyKey,
        environment: brandConfig?.environment,
        successUrl: body.successUrl,
        cancelUrl: body.cancelUrl,
      },
      { env: deps.env, fetchFn: deps.fetchFn, now: deps.now },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logPaymentEvent('error', {
      provider: providerId,
      action: 'create_charge_provider_failed',
      invoiceId: invoice.id,
      error: message,
    });
    return jsonResponse(
      { ok: false, error: 'provider_error', message },
      502,
    );
  }

  const nextMethods = {
    ...(charge.pixCode ? { pixCode: charge.pixCode } : {}),
    ...(charge.boletoLine ? { boletoLine: charge.boletoLine } : {}),
  };

  const nextGateway = {
    provider: charge.provider,
    externalId: charge.externalId,
    method: charge.method,
    status: charge.rawStatus ?? charge.status,
    amount: charge.amount,
    currency: charge.currency,
    idempotencyKey: derivedIdempotencyKey,
    ...(charge.boletoUrl ? { boletoUrl: charge.boletoUrl } : {}),
    ...(charge.pixQrCodeBase64 ? { pixQrCode: charge.pixQrCodeBase64 } : {}),
    ...(charge.pixQrCodeUrl && !charge.pixQrCodeBase64 ? { pixQrCode: charge.pixQrCodeUrl } : {}),
    ...(charge.checkoutUrl ? { checkoutUrl: charge.checkoutUrl } : {}),
    updatedAt: charge.createdAt,
  };

  try {
    await deps.db.attachCharge({
      invoiceId: invoice.id,
      paymentMethods: nextMethods,
      paymentGateway: nextGateway,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logPaymentEvent('error', {
      provider: providerId,
      action: 'attach_charge_failed',
      invoiceId: invoice.id,
      externalId: charge.externalId,
      error: message,
    });
    return jsonResponse(
      { ok: false, error: 'invoice_update_failed', message },
      500,
    );
  }

  return jsonResponse({ ok: true, reused: false, charge }, 200);
}
