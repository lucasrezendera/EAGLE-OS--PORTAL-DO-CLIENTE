import assert from 'node:assert/strict';
import test from 'node:test';
import { hmacSha256Hex } from '../../../supabase/functions/_shared/payments/index.ts';
import {
  processCreateCharge,
  type CreateChargeDbClient,
  type CreateChargeInvoiceData,
} from '../../../supabase/functions/_shared/payments/create-charge-core.ts';
import {
  processProviderWebhook,
  type WebhookDbClient,
} from '../../../supabase/functions/_shared/payments/webhook-core.ts';

function makeEnv(vars: Record<string, string | undefined>) {
  return (key: string) => vars[key];
}

const FIXED_NOW = new Date('2026-12-09T12:00:00.000Z');
const FIXED_UNIX = Math.floor(FIXED_NOW.getTime() / 1000);

function createInMemoryWebhookDb(initialInvoices: Array<{ id: string; amount: number; status: string; externalId?: string }>) {
  const invoices = new Map(
    initialInvoices.map((inv) => [
      inv.id,
      { ...inv, needsReview: false, reviewReason: undefined as string | undefined },
    ]),
  );
  const events = new Map<string, { status: 'processing' | 'processed' | 'failed'; lastError?: string }>();

  const db: WebhookDbClient = {
    async claimEvent({ provider, eventId }) {
      const key = `${provider}:${eventId}`;
      const existing = events.get(key);
      if (existing?.status === 'processed') return 'already_processed';
      if (existing?.status === 'processing') return 'in_progress';
      events.set(key, { status: 'processing' });
      return 'claimed';
    },
    async failEvent({ provider, eventId, error }) {
      const key = `${provider}:${eventId}`;
      events.set(key, { status: 'failed', lastError: error });
    },
    async findInvoice(invoiceId, externalId) {
      if (invoiceId && invoices.has(invoiceId)) {
        const inv = invoices.get(invoiceId)!;
        return { id: inv.id, amount: inv.amount, status: inv.status };
      }
      if (externalId) {
        for (const inv of invoices.values()) {
          if (inv.externalId === externalId) {
            return { id: inv.id, amount: inv.amount, status: inv.status };
          }
        }
      }
      return null;
    },
    async applyEvent({ provider, eventId, invoiceId, externalId, targetStatus, needsReview, reviewReason }) {
      const found = await this.findInvoice(invoiceId, externalId);
      let finalStatus: string | null = null;
      if (found) {
        const inv = invoices.get(found.id)!;
        if (needsReview) {
          inv.needsReview = true;
          inv.reviewReason = reviewReason;
        } else if (targetStatus === 'refunded' || targetStatus === 'disputed') {
          inv.status = targetStatus;
        } else if (!['paid', 'refunded', 'disputed'].includes(inv.status)) {
          if (targetStatus === 'paid') {
            inv.status = 'paid';
          } else if (targetStatus === 'overdue' && ['open', 'upcoming'].includes(inv.status)) {
            inv.status = 'overdue';
          }
        }
        finalStatus = inv.status;
      }
      events.set(`${provider}:${eventId}`, { status: 'processed' });
      return {
        ok: true,
        found: Boolean(found),
        invoiceId: found?.id ?? null,
        invoiceStatus: finalStatus,
        needsReview,
      };
    },
  };

  return { db, invoices, events };
}

test('processProviderWebhook: pago, divergência needs_review, replay idempotente, falha 5xx + retry, refund e session.expired', async () => {
  const whSecret = 'whsec_test_handler';
  const env = makeEnv({
    STRIPE_SECRET_KEY: 'sk_test_1',
    STRIPE_WEBHOOK_SECRET: whSecret,
    MERCADOPAGO_ACCESS_TOKEN: 'TEST-123',
    MERCADOPAGO_WEBHOOK_SECRET: 'mp_wh_secret',
  });

  const { db, invoices, events } = createInMemoryWebhookDb([
    { id: 'inv-1', amount: 250, status: 'open', externalId: 'cs_1' },
    { id: 'inv-2', amount: 300, status: 'open', externalId: 'cs_2' },
    { id: 'inv-3', amount: 400, status: 'overdue', externalId: 'cs_3' },
  ]);

  const sendStripe = async (payloadObj: unknown) => {
    const rawBody = JSON.stringify(payloadObj);
    const sig = await hmacSha256Hex(whSecret, `${FIXED_UNIX}.${rawBody}`);
    const req = new Request('https://portal.test/functions/v1/payments-webhook-stripe', {
      method: 'POST',
      headers: { 'Stripe-Signature': `t=${FIXED_UNIX},v1=${sig}` },
      body: rawBody,
    });
    return processProviderWebhook('stripe', req, { env, fetchFn: fetch, db, now: () => FIXED_NOW });
  };

  // 1. Fatura vira paga
  const resPaid = await sendStripe({
    id: 'evt_paid_1',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_1',
        payment_status: 'paid',
        amount_total: 25000,
        currency: 'brl',
        metadata: { invoice_id: 'inv-1' },
      },
    },
  });
  assert.equal(resPaid.status, 200);
  assert.equal(invoices.get('inv-1')?.status, 'paid');

  // 2. Replay idempotente
  const resReplay = await sendStripe({
    id: 'evt_paid_1',
    type: 'checkout.session.completed',
    data: { object: { id: 'cs_1', payment_status: 'paid', metadata: { invoice_id: 'inv-1' } } },
  });
  assert.equal(resReplay.status, 200);
  const replayBody = (await resReplay.json()) as { deduplicated?: boolean };
  assert.equal(replayBody.deduplicated, true);

  // 3. Divergência de valor -> needs_review=true e NÃO marca paga
  const resDiv = await sendStripe({
    id: 'evt_div_1',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_2',
        payment_status: 'paid',
        amount_total: 15000,
        currency: 'brl',
        metadata: { invoice_id: 'inv-2' },
      },
    },
  });
  assert.equal(resDiv.status, 200);
  assert.equal(invoices.get('inv-2')?.status, 'open');
  assert.equal(invoices.get('inv-2')?.needsReview, true);

  // 4. Refund vira refunded
  const resRefund = await sendStripe({
    id: 'evt_ref_1',
    type: 'charge.refunded',
    data: {
      object: {
        id: 'ch_1',
        amount: 25000,
        currency: 'brl',
        metadata: { invoice_id: 'inv-1' },
      },
    },
  });
  assert.equal(resRefund.status, 200);
  assert.equal(invoices.get('inv-1')?.status, 'refunded');

  // 5. session.expired não rebaixa overdue
  const resExp = await sendStripe({
    id: 'evt_exp_1',
    type: 'checkout.session.expired',
    data: {
      object: {
        id: 'cs_3',
        status: 'expired',
        metadata: { invoice_id: 'inv-3' },
      },
    },
  });
  assert.equal(resExp.status, 200);
  assert.equal(invoices.get('inv-3')?.status, 'overdue');

  // 6. Falha na reconsulta devolve 500 e deixa evento reprocessável
  const mpBody = JSON.stringify({ id: 555, type: 'payment', action: 'payment.updated', data: { id: '999' } });
  const mpSig = await hmacSha256Hex('mp_wh_secret', `id:999;request-id:req-1;ts:${FIXED_UNIX};`);
  const makeMpReq = () =>
    new Request('https://portal.test/functions/v1/payments-webhook-mercadopago', {
      method: 'POST',
      headers: { 'x-signature': `ts=${FIXED_UNIX},v1=${mpSig}`, 'x-request-id': 'req-1' },
      body: mpBody,
    });

  const failRes = await processProviderWebhook('mercadopago', makeMpReq(), {
    env,
    db,
    now: () => FIXED_NOW,
    fetchFn: async () => new Response('upstream error', { status: 500 }),
  });
  assert.equal(failRes.status, 500);
  assert.equal(events.get('mercadopago:555')?.status, 'failed');

  const retryRes = await processProviderWebhook('mercadopago', makeMpReq(), {
    env,
    db,
    now: () => FIXED_NOW,
    fetchFn: async () =>
      new Response(
        JSON.stringify({
          id: 999,
          status: 'approved',
          transaction_amount: 400,
          currency_id: 'BRL',
          external_reference: 'inv-3',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
  });
  assert.equal(retryRes.status, 200);
  assert.equal(invoices.get('inv-3')?.status, 'paid');
  assert.equal(events.get('mercadopago:555')?.status, 'processed');
});

test('processCreateCharge: reusa cobrança ativa, recusa método não permitido, recusa URL fora da lista e ignora idempotencyKey do cliente', async () => {
  let providerCalls = 0;
  let capturedIdempotency = '';
  const invoiceState: CreateChargeInvoiceData = {
    id: 'inv-cc-1',
    brandId: 'brand-1',
    number: 'FAT-100',
    description: 'Mensalidade',
    amount: 500,
    dueDate: '2026-12-20',
    status: 'open',
    paymentMethods: {},
    paymentGateway: null,
  };

  const db: CreateChargeDbClient = {
    async getUserFromJwt(jwt) {
      return jwt === 'valid-jwt' ? { id: 'user-1', email: 'fin@acme.com' } : null;
    },
    async getInvoice(id) {
      return id === invoiceState.id ? { ...invoiceState } : null;
    },
    async canUserManageBilling() {
      return true;
    },
    async getBrand() {
      return { name: 'Acme', cnpj: '11222333000181' };
    },
    async getPaymentConfig() {
      return {
        provider: 'stripe',
        enabled: true,
        environment: 'sandbox',
        allowedMethods: ['pix', 'card'],
      };
    },
    async attachCharge({ paymentMethods, paymentGateway }) {
      invoiceState.paymentMethods = { ...invoiceState.paymentMethods, ...paymentMethods };
      invoiceState.paymentGateway = paymentGateway;
    },
  };

  const env = makeEnv({
    PAYMENTS_PROVIDER: 'stripe',
    STRIPE_SECRET_KEY: 'sk_test_1',
    STRIPE_WEBHOOK_SECRET: 'whsec_1',
  });

  const fetchFn: typeof fetch = async (_input, init) => {
    providerCalls += 1;
    const headers = init?.headers as Record<string, string>;
    capturedIdempotency = headers['Idempotency-Key'] ?? '';
    return new Response(
      JSON.stringify({
        id: 'cs_created_1',
        url: 'https://checkout.stripe.com/pay/cs_created_1',
        status: 'open',
        payment_status: 'unpaid',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  const callCreate = (payload: Record<string, unknown>) =>
    processCreateCharge(
      new Request('https://portal.test/functions/v1/payments-create-charge', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer valid-jwt',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      }),
      { env, fetchFn, db, now: () => FIXED_NOW },
    );

  // 1. Recusa método não permitido
  const badMethod = await callCreate({ invoiceId: 'inv-cc-1', method: 'boleto' });
  assert.equal(badMethod.status, 400);

  // 2. Recusa successUrl fora da allowlist
  const badUrl = await callCreate({
    invoiceId: 'inv-cc-1',
    method: 'pix',
    successUrl: 'https://evil.example.com/steal',
  });
  assert.equal(badUrl.status, 400);

  // 3. Cria cobrança ignorando idempotencyKey do cliente
  const created = await callCreate({
    invoiceId: 'inv-cc-1',
    method: 'pix',
    idempotencyKey: 'client-forged-key',
    successUrl: 'https://portal.eagledigitalhouse.com/financeiro',
  });
  assert.equal(created.status, 200);
  assert.equal(providerCalls, 1);
  assert.equal(capturedIdempotency, 'portal-inv-cc-1-stripe-pix');
  assert.equal(invoiceState.paymentGateway?.externalId, 'cs_created_1');

  // 4. Segunda chamada reutiliza cobrança ativa sem chamar provedor
  const reused = await callCreate({ invoiceId: 'inv-cc-1', method: 'pix' });
  assert.equal(reused.status, 200);
  const reusedJson = (await reused.json()) as { reused?: boolean };
  assert.equal(reusedJson.reused, true);
  assert.equal(providerCalls, 1);
});
