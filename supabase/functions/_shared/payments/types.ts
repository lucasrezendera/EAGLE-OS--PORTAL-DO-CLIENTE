export type PaymentProviderId = 'asaas' | 'mercadopago' | 'stripe' | 'pagarme';

export type PaymentMethod = 'pix' | 'boleto' | 'card' | 'pix_and_boleto' | 'all';

export type PortalInvoiceStatus =
  | 'open'
  | 'upcoming'
  | 'overdue'
  | 'awaiting_confirmation'
  | 'paid'
  | 'refunded'
  | 'disputed';

export type ChargeStatus =
  | 'pending'
  | 'awaiting_confirmation'
  | 'paid'
  | 'overdue'
  | 'cancelled'
  | 'refunded'
  | 'disputed';

export type EnvReader = (key: string) => string | undefined;

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export interface AdapterDeps {
  env: EnvReader;
  fetchFn: FetchLike;
  now?: () => Date;
}

export interface CustomerAddress {
  zipCode?: string;
  street?: string;
  number?: string;
  complement?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  country?: string;
}

export interface CustomerInfo {
  name: string;
  email?: string;
  cpfCnpj?: string;
  phone?: string;
  address?: CustomerAddress;
}

export interface CreateChargeInput {
  invoiceId: string;
  brandId: string;
  invoiceNumber: string;
  amount: number;
  currency?: string;
  dueDate: string;
  description: string;
  customer: CustomerInfo;
  method: PaymentMethod;
  idempotencyKey: string;
  environment?: 'sandbox' | 'production';
  successUrl?: string;
  cancelUrl?: string;
  notificationUrl?: string;
}

export interface CreateChargeResult {
  provider: PaymentProviderId;
  externalId: string;
  method: PaymentMethod;
  amount: number;
  currency: string;
  status: ChargeStatus;
  invoiceStatus: PortalInvoiceStatus;
  pixCode?: string;
  pixQrCodeBase64?: string;
  pixQrCodeUrl?: string;
  boletoLine?: string;
  boletoUrl?: string;
  checkoutUrl?: string;
  expiresAt?: string;
  rawStatus?: string;
  createdAt: string;
}

export interface ChargeStatusResult {
  provider: PaymentProviderId;
  externalId: string;
  status: ChargeStatus;
  invoiceStatus: PortalInvoiceStatus;
  paidAt?: string;
  invoiceId?: string;
  rawStatus?: string;
  amount?: number;
  currency?: string;
}

export interface WebhookRequestInput {
  headers: Headers | Record<string, string | undefined>;
  rawBody: string;
  queryParams?: Record<string, string | undefined>;
}

export type WebhookEventType =
  | 'charge.paid'
  | 'charge.overdue'
  | 'charge.cancelled'
  | 'charge.refunded'
  | 'charge.disputed'
  | 'charge.updated'
  | 'ignored';

export interface VerifiedWebhookEvent {
  provider: PaymentProviderId;
  eventId: string;
  eventType: WebhookEventType;
  externalId?: string;
  invoiceId?: string;
  paidAt?: string;
  amount?: number;
  currency?: string;
  rawStatus?: string;
  needsRequery?: boolean;
}

export interface WebhookVerifyResult {
  valid: boolean;
  reason?: string;
  statusCode?: 400 | 401 | 503;
  event?: VerifiedWebhookEvent;
}

export interface PaymentProviderAdapter {
  readonly id: PaymentProviderId;
  isConfigured(env: EnvReader): boolean;
  isWebhookConfigured(env: EnvReader): boolean;
  createCharge(input: CreateChargeInput, deps: AdapterDeps): Promise<CreateChargeResult>;
  getChargeStatus(
    externalId: string,
    deps: AdapterDeps,
    context?: { invoiceId?: string },
  ): Promise<ChargeStatusResult>;
  verifyAndParseWebhook(
    req: WebhookRequestInput,
    deps: AdapterDeps,
  ): Promise<WebhookVerifyResult>;
}

export function mapChargeStatusToInvoiceStatus(status: ChargeStatus): PortalInvoiceStatus {
  switch (status) {
    case 'paid':
      return 'paid';
    case 'overdue':
      return 'overdue';
    case 'awaiting_confirmation':
      return 'awaiting_confirmation';
    case 'refunded':
      return 'refunded';
    case 'disputed':
      return 'disputed';
    case 'pending':
    case 'cancelled':
    default:
      return 'open';
  }
}

export function toCents(amountBrl: number): number {
  return Math.round(Number(amountBrl) * 100);
}

export function validateAmountAndCurrency(
  amount: number,
  currency = 'BRL',
): { amount: number; currency: string } {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    throw new Error(`Valor de cobrança inválido: ${amount}. Deve ser maior que zero.`);
  }
  const normalizedCurrency = (currency || 'BRL').trim().toUpperCase();
  if (normalizedCurrency !== 'BRL') {
    throw new Error(`Moeda não suportada: ${normalizedCurrency}. Apenas BRL é suportado.`);
  }
  return {
    amount: Number(numericAmount.toFixed(2)),
    currency: normalizedCurrency,
  };
}

export async function fetchWithTimeout(
  fetchFn: FetchLike,
  input: string | URL | Request,
  init: RequestInit = {},
  timeoutMs = 10_000,
): Promise<Response> {
  const signal =
    init.signal ??
    (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(timeoutMs)
      : undefined);

  return await fetchFn(input, {
    ...init,
    ...(signal ? { signal } : {}),
  });
}

export function logPaymentEvent(
  level: 'info' | 'warn' | 'error',
  payload: Record<string, unknown>,
): void {
  const entry = JSON.stringify({
    scope: 'payments',
    ts: new Date().toISOString(),
    ...payload,
  });
  if (level === 'error') {
    console.error(entry);
  } else if (level === 'warn') {
    console.warn(entry);
  } else {
    console.info(entry);
  }
}

export function isValidCpf(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(digits)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(digits[i]) * (10 - i);
  }
  let check1 = (sum * 10) % 11;
  if (check1 === 10) check1 = 0;
  if (check1 !== Number(digits[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(digits[i]) * (11 - i);
  }
  let check2 = (sum * 10) % 11;
  if (check2 === 10) check2 = 0;
  return check2 === Number(digits[10]);
}

export function isValidCnpj(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(digits)) return false;

  const weights1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const weights2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(digits[i]) * weights1[i]!;
  }
  let rem = sum % 11;
  const check1 = rem < 2 ? 0 : 11 - rem;
  if (check1 !== Number(digits[12])) return false;

  sum = 0;
  for (let i = 0; i < 13; i++) {
    sum += Number(digits[i]) * weights2[i]!;
  }
  rem = sum % 11;
  const check2 = rem < 2 ? 0 : 11 - rem;
  return check2 === Number(digits[13]);
}

export function validateCpfCnpj(raw: string | undefined): string | undefined {
  const digits = (raw ?? '').replace(/\D/g, '');
  if (!digits) return undefined;
  if (digits.length === 11 && isValidCpf(digits)) return digits;
  if (digits.length === 14 && isValidCnpj(digits)) return digits;
  throw new Error('CPF/CNPJ do cliente inválido (dígitos verificadores não conferem).');
}

export function todayInSaoPaulo(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function getHeader(
  headers: Headers | Record<string, string | undefined>,
  name: string,
): string {
  if (typeof (headers as Headers).get === 'function') {
    return (headers as Headers).get(name) ?? '';
  }
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers as Record<string, string | undefined>)) {
    if (k.toLowerCase() === target && typeof v === 'string') {
      return v;
    }
  }
  return '';
}
