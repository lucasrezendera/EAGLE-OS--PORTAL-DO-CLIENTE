/**
 * Edge Function: payments-webhook (roteador legado / desativado por padrão)
 *
 * Prefira os endpoints dedicados por provedor:
 * - /functions/v1/payments-webhook-asaas
 * - /functions/v1/payments-webhook-mercadopago
 * - /functions/v1/payments-webhook-stripe
 * - /functions/v1/payments-webhook-pagarme
 *
 * Este endpoint também aceita `?provider=<id>` ou `PAYMENTS_PROVIDER` quando
 * habilitado, e responde 503 `payments_disabled` quando sem chaves.
 */
import { isPaymentProviderId } from '../_shared/payments/index.ts';
import { handleProviderWebhook } from '../_shared/payments/webhook-handler.ts';

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const url = new URL(req.url);
  const candidate = (
    url.searchParams.get('provider') ??
    Deno.env.get('PAYMENTS_PROVIDER') ??
    Deno.env.get('PAYMENT_GATEWAY_PROVIDER') ??
    ''
  )
    .trim()
    .toLowerCase();

  if (!isPaymentProviderId(candidate)) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: 'payments_disabled',
        disabled: true,
        message:
          'Pagamentos online desativados. Configure um provedor e use /payments-webhook-<provedor>.',
      }),
      {
        status: 503,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      },
    );
  }

  return handleProviderWebhook(candidate, req);
});
