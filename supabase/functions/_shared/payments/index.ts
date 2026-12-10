import { asaasAdapter } from './asaas.ts';
import { mercadoPagoAdapter } from './mercadopago.ts';
import { pagarmeAdapter } from './pagarme.ts';
import { stripeAdapter } from './stripe.ts';
import type { EnvReader, PaymentProviderAdapter, PaymentProviderId } from './types.ts';

export * from './types.ts';
export * from './crypto.ts';
export { asaasAdapter, mapAsaasStatus } from './asaas.ts';
export { mercadoPagoAdapter, mapMercadoPagoStatus } from './mercadopago.ts';
export { stripeAdapter, mapStripeSessionStatus } from './stripe.ts';
export { pagarmeAdapter, mapPagarmeStatus } from './pagarme.ts';

const ADAPTERS: Record<PaymentProviderId, PaymentProviderAdapter> = {
  asaas: asaasAdapter,
  mercadopago: mercadoPagoAdapter,
  stripe: stripeAdapter,
  pagarme: pagarmeAdapter,
};

export function isPaymentProviderId(value: string): value is PaymentProviderId {
  return value === 'asaas' || value === 'mercadopago' || value === 'stripe' || value === 'pagarme';
}

export function getPaymentAdapter(providerId: string): PaymentProviderAdapter | null {
  const normalized = providerId.trim().toLowerCase();
  if (!isPaymentProviderId(normalized)) return null;
  return ADAPTERS[normalized];
}

export function isPaymentsExplicitlyDisabled(env: EnvReader): boolean {
  return (env('PAYMENTS_ENABLED') ?? '').trim().toLowerCase() === 'false';
}

export function isProviderFullyConfigured(
  adapter: PaymentProviderAdapter,
  env: EnvReader,
): boolean {
  return adapter.isConfigured(env) && adapter.isWebhookConfigured(env);
}

export function resolveConfiguredProviderId(
  env: EnvReader,
  brandProvider?: string | null,
): PaymentProviderId | null {
  if (isPaymentsExplicitlyDisabled(env)) return null;
  const candidate = (brandProvider || env('PAYMENTS_PROVIDER') || '').trim().toLowerCase();
  if (!isPaymentProviderId(candidate)) return null;
  const adapter = ADAPTERS[candidate];
  return isProviderFullyConfigured(adapter, env) ? candidate : null;
}
