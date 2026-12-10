import assert from 'node:assert/strict';
import test from 'node:test';
import {
  asaasAdapter,
  constantTimeEquals,
  hmacSha256Hex,
  isValidCnpj,
  isValidCpf,
  mapAsaasStatus,
  mapChargeStatusToInvoiceStatus,
  mapMercadoPagoStatus,
  mapPagarmeStatus,
  mapStripeSessionStatus,
  mercadoPagoAdapter,
  pagarmeAdapter,
  resolveConfiguredProviderId,
  stripeAdapter,
  toCents,
  type AdapterDeps,
  type CreateChargeInput,
  type FetchLike,
} from '../../../supabase/functions/_shared/payments/index.ts';

function makeEnv(vars: Record<string, string | undefined>) {
  return (key: string) => vars[key];
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const FIXED_NOW = new Date('2026-12-09T12:00:00.000Z');
const FIXED_UNIX = Math.floor(FIXED_NOW.getTime() / 1000);

const BASE_INPUT: CreateChargeInput = {
  invoiceId: 'inv-001',
  brandId: 'brand-acme',
  invoiceNumber: 'FAT-2026-001',
  amount: 249.9,
  dueDate: '2026-12-20',
  description: 'Gestão mensal Dezembro',
  customer: {
    name: 'Maria Silva',
    email: 'maria@acme.com',
    cpfCnpj: '12345678909',
  },
  method: 'pix',
  idempotencyKey: 'idem-inv-001',
};

test('helpers: constantTimeEquals, toCents e mapChargeStatusToInvoiceStatus', () => {
  assert.equal(constantTimeEquals('abc123', 'abc123'), true);
  assert.equal(constantTimeEquals('abc123', 'abc124'), false);
  assert.equal(constantTimeEquals('abc', 'abcd'), false);
  assert.equal(constantTimeEquals('', ''), false);

  assert.equal(toCents(249.9), 24990);
  assert.equal(toCents(19.99), 1999);

  assert.equal(mapChargeStatusToInvoiceStatus('paid'), 'paid');
  assert.equal(mapChargeStatusToInvoiceStatus('overdue'), 'overdue');
  assert.equal(mapChargeStatusToInvoiceStatus('awaiting_confirmation'), 'awaiting_confirmation');
  assert.equal(mapChargeStatusToInvoiceStatus('pending'), 'open');
  assert.equal(mapChargeStatusToInvoiceStatus('cancelled'), 'open');
  assert.equal(mapChargeStatusToInvoiceStatus('refunded'), 'refunded');
  assert.equal(mapChargeStatusToInvoiceStatus('disputed'), 'disputed');

  assert.equal(isValidCpf('12345678909'), true);
  assert.equal(isValidCpf('11111111111'), false);
  assert.equal(isValidCpf('12345678900'), false);
  assert.equal(isValidCnpj('11222333000181'), true);
  assert.equal(isValidCnpj('11222333000180'), false);

  assert.equal(
    resolveConfiguredProviderId(makeEnv({ PAYMENTS_PROVIDER: 'stripe', STRIPE_SECRET_KEY: 'sk_test_1' })),
    null,
  );
  assert.equal(
    resolveConfiguredProviderId(
      makeEnv({
        PAYMENTS_PROVIDER: 'stripe',
        STRIPE_SECRET_KEY: 'sk_test_1',
        STRIPE_WEBHOOK_SECRET: 'whsec_1',
      }),
    ),
    'stripe',
  );
});

test('Asaas: createCharge Pix + Card checkout + getChargeStatus', async () => {
  const calls: Array<{ url: string; method: string; body?: string }> = [];
  const fetchFn: FetchLike = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    calls.push({ url, method, body: typeof init?.body === 'string' ? init.body : undefined });

    if (url.includes('/customers?')) {
      return jsonResponse({ data: [{ id: 'cus_123' }] });
    }
    if (url.endsWith('/payments') && method === 'POST') {
      return jsonResponse({
        id: 'pay_asaas_1',
        status: 'PENDING',
        invoiceUrl: 'https://sandbox.asaas.com/i/pay_asaas_1',
        bankSlipUrl: 'https://sandbox.asaas.com/b/pay_asaas_1',
      });
    }
    if (url.endsWith('/payments/pay_asaas_1/pixQrCode')) {
      return jsonResponse({
        payload: '000201010212PIXASAAS',
        encodedImage: 'iVBORw0KGgoAAAANSUhEUg==',
        expirationDate: '2026-12-20 23:59:59',
      });
    }
    if (url.endsWith('/payments/pay_asaas_1') && method === 'GET') {
      return jsonResponse({
        id: 'pay_asaas_1',
        status: 'RECEIVED',
        value: 249.9,
        externalReference: 'inv-001',
        paymentDate: '2026-12-09',
      });
    }
    return jsonResponse({ error: 'unexpected' }, 404);
  };

  const deps: AdapterDeps = {
    env: makeEnv({ ASAAS_API_KEY: '$aact_hmlg_test123', ASAAS_ENV: 'sandbox' }),
    fetchFn,
    now: () => FIXED_NOW,
  };

  // ASAAS_ENV obrigatório (sem default)
  assert.equal(asaasAdapter.isConfigured(makeEnv({ ASAAS_API_KEY: '$aact_hmlg_test123' })), false);
  assert.equal(asaasAdapter.isConfigured(deps.env), true);

  // Busca cliente por externalReference antes de criar
  const pixCharge = await asaasAdapter.createCharge({ ...BASE_INPUT, dueDate: '2026-12-01', method: 'pix' }, deps);
  assert.equal(pixCharge.provider, 'asaas');
  assert.equal(pixCharge.externalId, 'pay_asaas_1');
  assert.equal(pixCharge.pixCode, '000201010212PIXASAAS');
  assert.equal(pixCharge.pixQrCodeBase64, 'iVBORw0KGgoAAAANSUhEUg==');
  assert.equal(pixCharge.checkoutUrl, 'https://sandbox.asaas.com/i/pay_asaas_1');
  assert.ok(calls[0]!.url.startsWith('https://api-sandbox.asaas.com/v3/customers?externalReference=brand-acme'));
  // Vencimento passado ajustado para hoje em America/Sao_Paulo
  const paymentBody = JSON.parse(calls[1]!.body!) as { dueDate: string };
  assert.equal(paymentBody.dueDate, '2026-12-09');

  // CPF/CNPJ inválido é rejeitado
  await assert.rejects(
    () =>
      asaasAdapter.createCharge(
        { ...BASE_INPUT, customer: { ...BASE_INPUT.customer, cpfCnpj: '12345678900' } },
        deps,
      ),
    /CPF\/CNPJ do cliente inválido/,
  );

  const cardCharge = await asaasAdapter.createCharge({ ...BASE_INPUT, method: 'card' }, deps);
  assert.equal(cardCharge.checkoutUrl, 'https://sandbox.asaas.com/i/pay_asaas_1');

  const status = await asaasAdapter.getChargeStatus('pay_asaas_1', deps);
  assert.equal(status.status, 'paid');
  assert.equal(status.invoiceStatus, 'paid');
  assert.equal(status.invoiceId, 'inv-001');

  assert.equal(mapAsaasStatus('OVERDUE'), 'overdue');
  assert.equal(mapAsaasStatus('REFUNDED'), 'refunded');
  assert.equal(mapAsaasStatus('CHARGEBACK_REQUESTED'), 'disputed');
});

test('Asaas webhook: válido, inválido, sem segredo e evento ignorado', async () => {
  const payload = JSON.stringify({
    id: 'evt_asaas_1',
    event: 'PAYMENT_RECEIVED',
    payment: {
      id: 'pay_asaas_1',
      status: 'RECEIVED',
      externalReference: 'inv-001',
      paymentDate: '2026-12-09',
    },
  });

  const missingSecret = await asaasAdapter.verifyAndParseWebhook(
    { headers: { 'asaas-access-token': 'tok' }, rawBody: payload },
    { env: makeEnv({}), fetchFn: fetch },
  );
  assert.equal(missingSecret.valid, false);
  assert.equal(missingSecret.statusCode, 503);
  assert.equal(missingSecret.reason, 'payments_disabled');

  const invalidSig = await asaasAdapter.verifyAndParseWebhook(
    { headers: { 'asaas-access-token': 'wrong' }, rawBody: payload },
    { env: makeEnv({ ASAAS_WEBHOOK_TOKEN: 'secret-asaas' }), fetchFn: fetch },
  );
  assert.equal(invalidSig.valid, false);
  assert.equal(invalidSig.statusCode, 401);

  const validSig = await asaasAdapter.verifyAndParseWebhook(
    { headers: { 'asaas-access-token': 'secret-asaas' }, rawBody: payload },
    { env: makeEnv({ ASAAS_WEBHOOK_TOKEN: 'secret-asaas' }), fetchFn: fetch },
  );
  assert.equal(validSig.valid, true);
  assert.equal(validSig.event?.eventType, 'charge.paid');
  assert.equal(validSig.event?.needsRequery, true);

  const ignoredEvt = await asaasAdapter.verifyAndParseWebhook(
    {
      headers: { 'asaas-access-token': 'secret-asaas' },
      rawBody: JSON.stringify({ id: 'evt_2', event: 'PAYMENT_VIEWED' }),
    },
    { env: makeEnv({ ASAAS_WEBHOOK_TOKEN: 'secret-asaas' }), fetchFn: fetch },
  );
  assert.equal(ignoredEvt.valid, true);
  assert.equal(ignoredEvt.event?.eventType, 'ignored');
});

test('Mercado Pago: createCharge Pix, Checkout Pro e getChargeStatus', async () => {
  let lastIdempotency = '';
  const fetchFn: FetchLike = async (input, init) => {
    const url = String(input);
    const headers = init?.headers as Record<string, string>;
    if (headers?.['X-Idempotency-Key']) lastIdempotency = headers['X-Idempotency-Key'];

    if (url.endsWith('/v1/payments')) {
      return jsonResponse({
        id: 998877,
        status: 'pending',
        point_of_interaction: {
          transaction_data: {
            qr_code: '000201PIXMP',
            qr_code_base64: 'BASE64MP',
            ticket_url: 'https://mp.com/ticket/998877',
          },
        },
      });
    }
    if (url.endsWith('/checkout/preferences')) {
      return jsonResponse({
        id: 'pref_123',
        init_point: 'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=pref_123',
        sandbox_init_point: 'https://sandbox.mercadopago.com.br/checkout/v1/redirect?pref_id=pref_123',
      });
    }
    if (url.endsWith('/v1/payments/998877')) {
      return jsonResponse({
        id: 998877,
        status: 'approved',
        transaction_amount: 249.9,
        external_reference: 'inv-001',
        date_approved: '2026-12-09T12:00:00Z',
      });
    }
    return jsonResponse({}, 404);
  };

  const deps: AdapterDeps = {
    env: makeEnv({ MERCADOPAGO_ACCESS_TOKEN: 'TEST-123' }),
    fetchFn,
    now: () => FIXED_NOW,
  };

  const pix = await mercadoPagoAdapter.createCharge({ ...BASE_INPUT, method: 'pix' }, deps);
  assert.equal(pix.externalId, '998877');
  assert.equal(pix.pixCode, '000201PIXMP');
  assert.equal(lastIdempotency, 'idem-inv-001');

  const card = await mercadoPagoAdapter.createCharge({ ...BASE_INPUT, method: 'card' }, deps);
  assert.ok(card.checkoutUrl?.includes('sandbox.mercadopago.com.br'));

  // Boleto envia payer.address e notification_url
  let lastBoletoPayload: Record<string, unknown> | null = null;
  const boletoFetch: FetchLike = async (input, init) => {
    const res = await fetchFn(input, init);
    if (String(input).endsWith('/v1/payments') && init?.body) {
      lastBoletoPayload = JSON.parse(String(init.body)) as Record<string, unknown>;
    }
    return res;
  };
  await mercadoPagoAdapter.createCharge(
    { ...BASE_INPUT, method: 'boleto', notificationUrl: 'https://portal.example/wh' },
    { ...deps, fetchFn: boletoFetch },
  );
  assert.equal(lastBoletoPayload?.['notification_url'], 'https://portal.example/wh');
  assert.ok((lastBoletoPayload?.['payer'] as Record<string, unknown>)?.['address']);

  const status = await mercadoPagoAdapter.getChargeStatus('998877', deps);
  assert.equal(status.status, 'paid');
  assert.equal(status.invoiceStatus, 'paid');
  assert.equal(mapMercadoPagoStatus('rejected'), 'cancelled');
  assert.equal(mapMercadoPagoStatus('refunded'), 'refunded');
  assert.equal(mapMercadoPagoStatus('charged_back'), 'disputed');
});

test('Mercado Pago webhook: assinatura oficial, data.id lowercase, replay e segredo ausente', async () => {
  const secret = 'mp-webhook-secret';
  const requestId = 'req-abc-123';
  const dataId = 'ORD01ABC';
  const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${FIXED_UNIX};`;
  const v1 = await hmacSha256Hex(secret, manifest);
  const body = JSON.stringify({ id: 1001, type: 'payment', action: 'payment.updated', data: { id: dataId } });

  const missingSecret = await mercadoPagoAdapter.verifyAndParseWebhook(
    { headers: {}, rawBody: body },
    { env: makeEnv({}), fetchFn: fetch, now: () => FIXED_NOW },
  );
  assert.equal(missingSecret.valid, false);
  assert.equal(missingSecret.statusCode, 503);

  const valid = await mercadoPagoAdapter.verifyAndParseWebhook(
    {
      headers: {
        'x-signature': `ts=${FIXED_UNIX},v1=${v1}`,
        'x-request-id': requestId,
      },
      rawBody: body,
      queryParams: { 'data.id': dataId },
    },
    { env: makeEnv({ MERCADOPAGO_WEBHOOK_SECRET: secret }), fetchFn: fetch, now: () => FIXED_NOW },
  );
  assert.equal(valid.valid, true);
  assert.equal(valid.event?.needsRequery, true);

  // Sem tolerância de 300s: ts mais antigo com assinatura HMAC válida é aceito e marcado needsRequery=true
  const olderValid = await mercadoPagoAdapter.verifyAndParseWebhook(
    {
      headers: {
        'x-signature': `ts=${FIXED_UNIX - 600},v1=${await hmacSha256Hex(secret, `id:${dataId.toLowerCase()};request-id:${requestId};ts:${FIXED_UNIX - 600};`)}`,
        'x-request-id': requestId,
      },
      rawBody: body,
    },
    { env: makeEnv({ MERCADOPAGO_WEBHOOK_SECRET: secret }), fetchFn: fetch, now: () => FIXED_NOW },
  );
  assert.equal(olderValid.valid, true);
  assert.equal(olderValid.event?.needsRequery, true);

  const badSig = await mercadoPagoAdapter.verifyAndParseWebhook(
    {
      headers: {
        'x-signature': `ts=${FIXED_UNIX},v1=deadbeef`,
        'x-request-id': requestId,
      },
      rawBody: body,
    },
    { env: makeEnv({ MERCADOPAGO_WEBHOOK_SECRET: secret }), fetchFn: fetch, now: () => FIXED_NOW },
  );
  assert.equal(badSig.valid, false);
  assert.equal(badSig.statusCode, 401);
});

test('Stripe: createCharge Checkout Session (centavos) + getChargeStatus + webhook', async () => {
  let capturedBody = '';
  const fetchFn: FetchLike = async (input, init) => {
    const url = String(input);
    if (url.endsWith('/v1/checkout/sessions') && init?.method === 'POST') {
      capturedBody = String(init.body ?? '');
      return jsonResponse({
        id: 'cs_test_123',
        url: 'https://checkout.stripe.com/c/pay/cs_test_123',
        status: 'open',
        payment_status: 'unpaid',
      });
    }
    if (url.endsWith('/v1/checkout/sessions/cs_test_123')) {
      return jsonResponse({
        id: 'cs_test_123',
        status: 'complete',
        payment_status: 'paid',
        amount_total: 24990,
        client_reference_id: 'inv-001',
      });
    }
    return jsonResponse({}, 404);
  };

  const deps: AdapterDeps = {
    env: makeEnv({ STRIPE_SECRET_KEY: 'sk_test_123' }),
    fetchFn,
    now: () => FIXED_NOW,
  };

  const charge = await stripeAdapter.createCharge({ ...BASE_INPUT, method: 'all' }, deps);
  assert.equal(charge.externalId, 'cs_test_123');
  assert.equal(charge.checkoutUrl, 'https://checkout.stripe.com/c/pay/cs_test_123');
  const parsedParams = new URLSearchParams(capturedBody);
  assert.equal(parsedParams.get('line_items[0][price_data][unit_amount]'), '24990');
  assert.equal(parsedParams.get('line_items[0][price_data][currency]'), 'brl');
  assert.equal(parsedParams.get('payment_intent_data[metadata][invoice_id]'), 'inv-001');
  assert.equal(parsedParams.get('payment_method_types[0]'), 'card');
  assert.equal(parsedParams.get('payment_method_types[1]'), 'boleto');
  assert.equal(parsedParams.get('payment_method_types[2]'), 'pix');

  const status = await stripeAdapter.getChargeStatus('cs_test_123', deps);
  assert.equal(status.status, 'paid');
  assert.equal(status.amount, 249.9);
  assert.equal(mapStripeSessionStatus('expired', 'unpaid'), 'cancelled');

  const whSecret = 'whsec_test_stripe';
  const rawBody = JSON.stringify({
    id: 'evt_stripe_1',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_test_123',
        payment_status: 'paid',
        client_reference_id: 'inv-001',
      },
    },
  });
  const sigHex = await hmacSha256Hex(whSecret, `${FIXED_UNIX}.${rawBody}`);

  const valid = await stripeAdapter.verifyAndParseWebhook(
    { headers: { 'Stripe-Signature': `t=${FIXED_UNIX},v1=${sigHex}` }, rawBody },
    { env: makeEnv({ STRIPE_WEBHOOK_SECRET: whSecret }), fetchFn: fetch, now: () => FIXED_NOW },
  );
  assert.equal(valid.valid, true);
  assert.equal(valid.event?.eventType, 'charge.paid');
  assert.equal(valid.event?.invoiceId, 'inv-001');

  const oldTs = await stripeAdapter.verifyAndParseWebhook(
    { headers: { 'Stripe-Signature': `t=${FIXED_UNIX - 500},v1=${sigHex}` }, rawBody },
    { env: makeEnv({ STRIPE_WEBHOOK_SECRET: whSecret }), fetchFn: fetch, now: () => FIXED_NOW },
  );
  assert.equal(oldTs.valid, false);
  assert.equal(oldTs.statusCode, 401);

  const noSecret = await stripeAdapter.verifyAndParseWebhook(
    { headers: { 'Stripe-Signature': `t=${FIXED_UNIX},v1=${sigHex}` }, rawBody },
    { env: makeEnv({}), fetchFn: fetch, now: () => FIXED_NOW },
  );
  assert.equal(noSecret.valid, false);
  assert.equal(noSecret.statusCode, 503);
});

test('Pagar.me v5: createCharge Pix, PaymentLink Cartão, failed status, GET /orders e webhook com requery', async () => {
  let capturedAuth = '';
  let lastOrderBody: Record<string, unknown> | undefined;
  let lastLinkBody: Record<string, unknown> | undefined;
  let returnFailedOrder = false;

  const fetchFn: FetchLike = async (input, init) => {
    const url = String(input);
    const headers = init?.headers as Record<string, string>;
    if (headers?.Authorization) capturedAuth = headers.Authorization;

    if (url.endsWith('/core/v5/orders')) {
      lastOrderBody = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
      return jsonResponse({
        id: 'or_pagarme_1',
        code: 'inv-001',
        status: returnFailedOrder ? 'failed' : 'pending',
        charges: [
          {
            id: 'ch_1',
            status: returnFailedOrder ? 'failed' : 'pending',
            last_transaction: {
              qr_code: '000201PIXPAGARME',
              qr_code_url: 'https://api.pagar.me/qr/1.png',
            },
          },
        ],
      });
    }
    if (url.endsWith('/core/v5/paymentlinks')) {
      lastLinkBody = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
      return jsonResponse({
        id: 'pl_pagarme_1',
        url: 'https://payment-link.pagar.me/pl_pagarme_1',
        status: 'active',
      });
    }
    if (url.includes('/core/v5/orders?code=inv-001')) {
      return jsonResponse({
        data: [
          {
            id: 'or_pagarme_1',
            code: 'inv-001',
            status: 'paid',
            amount: 24990,
          },
        ],
      });
    }
    if (url.endsWith('/core/v5/orders/or_pagarme_1')) {
      return jsonResponse({
        id: 'or_pagarme_1',
        code: 'inv-001',
        status: 'paid',
        amount: 24990,
      });
    }
    return jsonResponse({}, 404);
  };

  const deps: AdapterDeps = {
    env: makeEnv({ PAGARME_SECRET_KEY: 'sk_test_pagarme' }),
    fetchFn,
    now: () => FIXED_NOW,
  };

  const pix = await pagarmeAdapter.createCharge({ ...BASE_INPUT, method: 'pix' }, deps);
  assert.equal(pix.externalId, 'or_pagarme_1');
  assert.equal(pix.pixCode, '000201PIXPAGARME');
  assert.ok(capturedAuth.startsWith('Basic '));
  const customerSent = (lastOrderBody as Record<string, unknown> | undefined)?.['customer'] as
    | Record<string, unknown>
    | undefined;
  assert.equal(customerSent?.['document_type'], 'CPF');
  assert.ok(customerSent?.['address']);

  returnFailedOrder = true;
  await assert.rejects(
    () => pagarmeAdapter.createCharge({ ...BASE_INPUT, method: 'pix' }, deps),
    /failed status/,
  );
  returnFailedOrder = false;

  const card = await pagarmeAdapter.createCharge({ ...BASE_INPUT, method: 'card' }, deps);
  assert.equal(card.externalId, 'pl_pagarme_1');
  assert.equal(card.checkoutUrl, 'https://payment-link.pagar.me/pl_pagarme_1');
  assert.equal((lastLinkBody as Record<string, unknown> | undefined)?.['order_code'], 'inv-001');

  const statusByLink = await pagarmeAdapter.getChargeStatus('pl_pagarme_1', deps, { invoiceId: 'inv-001' });
  assert.equal(statusByLink.status, 'paid');
  assert.equal(statusByLink.externalId, 'or_pagarme_1');

  const status = await pagarmeAdapter.getChargeStatus('or_pagarme_1', deps);
  assert.equal(status.status, 'paid');
  assert.equal(mapPagarmeStatus('failed'), 'cancelled');

  const whSecret = 'pagarme-wh-secret';
  const rawBody = JSON.stringify({
    id: 'hook_1',
    type: 'order.paid',
    data: {
      id: 'or_pagarme_1',
      code: 'inv-001',
      status: 'paid',
      paid_at: '2026-12-09T12:00:00Z',
    },
  });

  // Na v5 aceita webhook mesmo sem x-hub-signature confiável, mas exige needsRequery=true
  const valid = await pagarmeAdapter.verifyAndParseWebhook(
    { headers: {}, rawBody },
    { env: makeEnv({ PAGARME_WEBHOOK_SECRET: whSecret }), fetchFn: fetch },
  );
  assert.equal(valid.valid, true);
  assert.equal(valid.event?.eventType, 'charge.paid');
  assert.equal(valid.event?.invoiceId, 'inv-001');
  assert.equal(valid.event?.needsRequery, true);

  const missing = await pagarmeAdapter.verifyAndParseWebhook(
    { headers: {}, rawBody },
    { env: makeEnv({}), fetchFn: fetch },
  );
  assert.equal(missing.valid, false);
  assert.equal(missing.statusCode, 503);
});
