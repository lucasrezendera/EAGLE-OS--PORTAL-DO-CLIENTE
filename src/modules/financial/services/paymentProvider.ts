import type { InvoiceRecord } from '../../../shared/types/domain';

export type PaymentMethodType = 'pix' | 'boleto' | 'pix_and_boleto';

export type ChargeStatus =
  | 'pending'
  | 'awaiting_confirmation'
  | 'paid'
  | 'overdue'
  | 'cancelled';

export interface CreateChargeInput {
  invoiceId?: string;
  brandId: string;
  invoiceNumber: string;
  amount: number;
  dueDate: string;
  description: string;
  customerName: string;
  method: PaymentMethodType;
  manualPixCode?: string;
  manualBoletoLine?: string;
  bankInstructions?: string;
}

export interface CreateChargeResult {
  provider: string;
  externalId?: string;
  status: ChargeStatus;
  pixCode: string;
  boletoLine: string;
  bankInstructions: string;
  boletoUrl?: string;
  pixQrCode?: string;
  createdAt: string;
}

export interface ChargeStatusResult {
  provider: string;
  externalId?: string;
  status: ChargeStatus;
  paidAt?: string;
  rawStatus?: string;
}

export interface PaymentWebhookEvent {
  provider: string;
  eventType: 'charge.paid' | 'charge.overdue' | 'charge.cancelled' | 'charge.updated';
  externalId: string;
  invoiceId?: string;
  paidAt?: string;
  amount?: number;
  rawPayload?: unknown;
}

export interface WebhookVerifyResult {
  valid: boolean;
  reason?: string;
  event?: PaymentWebhookEvent;
}

export interface PaymentProvider {
  readonly id: string;
  readonly label: string;
  readonly isAutomated: boolean;
  createCharge(input: CreateChargeInput): Promise<CreateChargeResult>;
  getStatus(params: { invoice: InvoiceRecord }): Promise<ChargeStatusResult>;
  parseWebhook?(headers: Record<string, string>, rawBody: string): Promise<WebhookVerifyResult>;
}

const DEFAULT_BANK_INSTRUCTIONS =
  'Transferência ou Pix conforme dados bancários cadastrados no contrato.';

function mapInvoiceStatusToChargeStatus(status: InvoiceRecord['status']): ChargeStatus {
  switch (status) {
    case 'paid':
      return 'paid';
    case 'awaiting_confirmation':
      return 'awaiting_confirmation';
    case 'overdue':
      return 'overdue';
    case 'open':
    case 'upcoming':
    default:
      return 'pending';
  }
}

export class ManualPaymentProvider implements PaymentProvider {
  readonly id = 'manual';
  readonly label = 'Manual (Pix / Boleto inseridos pela agência)';
  readonly isAutomated = false;

  async createCharge(input: CreateChargeInput): Promise<CreateChargeResult> {
    return {
      provider: this.id,
      status: 'pending',
      pixCode: input.manualPixCode?.trim() ?? '',
      boletoLine: input.manualBoletoLine?.trim() ?? '',
      bankInstructions: input.bankInstructions?.trim() || DEFAULT_BANK_INSTRUCTIONS,
      createdAt: new Date().toISOString(),
    };
  }

  async getStatus(params: { invoice: InvoiceRecord }): Promise<ChargeStatusResult> {
    return {
      provider: this.id,
      externalId: params.invoice.paymentGateway?.externalId,
      status: mapInvoiceStatusToChargeStatus(params.invoice.status),
      paidAt: params.invoice.paidAt,
      rawStatus: params.invoice.status,
    };
  }
}

export const manualPaymentProvider = new ManualPaymentProvider();

const PROVIDER_REGISTRY: Record<string, PaymentProvider> = {
  manual: manualPaymentProvider,
};

export interface GatewayCatalogEntry {
  id: string;
  label: string;
  configured: boolean;
  supportsPix: boolean;
  supportsBoleto: boolean;
}

export function listPaymentGateways(): GatewayCatalogEntry[] {
  return [
    {
      id: 'manual',
      label: 'Manual (Pix / Boleto)',
      configured: true,
      supportsPix: true,
      supportsBoleto: true,
    },
    {
      id: 'asaas',
      label: 'Asaas (não configurado)',
      configured: false,
      supportsPix: true,
      supportsBoleto: true,
    },
    {
      id: 'mercadopago',
      label: 'Mercado Pago (não configurado)',
      configured: false,
      supportsPix: true,
      supportsBoleto: true,
    },
    {
      id: 'pagarme',
      label: 'Pagar.me (não configurado)',
      configured: false,
      supportsPix: true,
      supportsBoleto: true,
    },
    {
      id: 'efi',
      label: 'Efí Bank (não configurado)',
      configured: false,
      supportsPix: true,
      supportsBoleto: true,
    },
    {
      id: 'stripe',
      label: 'Stripe (não configurado)',
      configured: false,
      supportsPix: false,
      supportsBoleto: true,
    },
  ];
}

export function getPaymentProvider(providerId = 'manual'): PaymentProvider {
  const normalized = providerId.trim().toLowerCase() || 'manual';
  const provider = PROVIDER_REGISTRY[normalized];
  if (!provider) {
    throw new Error(
      `Gateway de pagamento "${providerId}" não está configurado. Escolha e configure o adaptador antes de usar.`,
    );
  }
  return provider;
}
