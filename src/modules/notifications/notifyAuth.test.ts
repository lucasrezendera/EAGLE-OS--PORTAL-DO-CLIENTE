import assert from 'node:assert/strict';
import test from 'node:test';
import {
  authorizeNotifyRequest,
  constantTimeEquals,
  runNotifyPrechecks,
} from '../../../supabase/functions/notify/auth.ts';

function makeEnv(vars: Record<string, string | undefined>) {
  return (key: string) => vars[key];
}

function makePostRequest(headers: Record<string, string> = {}): Request {
  return new Request('https://example.com/functions/v1/notify', {
    method: 'POST',
    headers,
  });
}

test('constantTimeEquals compara strings com tamanhos iguais e diferentes sem vazar', async () => {
  assert.equal(await constantTimeEquals('segredo-forte-123', 'segredo-forte-123'), true);
  assert.equal(await constantTimeEquals('segredo-forte-123', 'segredo-forte-124'), false);
  assert.equal(await constantTimeEquals('segredo', 'segredo-maior'), false);
  assert.equal(await constantTimeEquals('', 'segredo'), false);
  assert.equal(await constantTimeEquals('', ''), true);
});

test('notify recusa com 503 notify_not_configured quando NOTIFY_WEBHOOK_SECRET está vazio ou ausente (mesmo com NOTIFY_ENABLED=false)', async () => {
  for (const secret of [undefined, '', '   ']) {
    const res = await runNotifyPrechecks(
      makePostRequest({ 'x-webhook-secret': 'qualquer-coisa' }),
      makeEnv({ NOTIFY_WEBHOOK_SECRET: secret, NOTIFY_ENABLED: 'false' }),
    );
    assert.deepEqual(res, {
      proceed: false,
      status: 503,
      body: { error: 'notify_not_configured' },
    });
  }
});

test('notify recusa com 401 quando NOTIFY_WEBHOOK_SECRET está definido e header está ausente ou incorreto', async () => {
  const env = makeEnv({ NOTIFY_WEBHOOK_SECRET: 'super-secret-token', NOTIFY_ENABLED: 'false' });

  const missingHeader = await runNotifyPrechecks(makePostRequest(), env);
  assert.deepEqual(missingHeader, {
    proceed: false,
    status: 401,
    body: { error: 'Unauthorized' },
  });

  const wrongHeader = await runNotifyPrechecks(
    makePostRequest({ 'x-webhook-secret': 'wrong' }),
    env,
  );
  assert.deepEqual(wrongHeader, {
    proceed: false,
    status: 401,
    body: { error: 'Unauthorized' },
  });

  const wrongBearer = await runNotifyPrechecks(
    makePostRequest({ authorization: 'Bearer wrong-token-123456' }),
    env,
  );
  assert.deepEqual(wrongBearer, {
    proceed: false,
    status: 401,
    body: { error: 'Unauthorized' },
  });

  const nonBearerAuth = await runNotifyPrechecks(
    makePostRequest({ authorization: 'super-secret-token' }),
    env,
  );
  assert.deepEqual(nonBearerAuth, {
    proceed: false,
    status: 401,
    body: { error: 'Unauthorized' },
  });
});

test('notify aceita x-webhook-secret ou Authorization: Bearer válido e pula envio se NOTIFY_ENABLED=false', async () => {
  const envDisabled = makeEnv({ NOTIFY_WEBHOOK_SECRET: 'super-secret-token', NOTIFY_ENABLED: 'false' });

  const viaHeader = await runNotifyPrechecks(
    makePostRequest({ 'x-webhook-secret': 'super-secret-token' }),
    envDisabled,
  );
  assert.deepEqual(viaHeader, {
    proceed: false,
    status: 200,
    body: { ok: true, skipped: true, reason: 'NOTIFY_ENABLED is false' },
  });

  const viaBearer = await runNotifyPrechecks(
    makePostRequest({ authorization: 'Bearer super-secret-token' }),
    envDisabled,
  );
  assert.deepEqual(viaBearer, {
    proceed: false,
    status: 200,
    body: { ok: true, skipped: true, reason: 'NOTIFY_ENABLED is false' },
  });

  const envEnabled = makeEnv({ NOTIFY_WEBHOOK_SECRET: 'super-secret-token', NOTIFY_ENABLED: 'true' });
  const allowed = await runNotifyPrechecks(
    makePostRequest({ authorization: 'Bearer super-secret-token' }),
    envEnabled,
  );
  assert.deepEqual(allowed, { proceed: true });

  const authOnly = await authorizeNotifyRequest(
    makePostRequest({ 'x-webhook-secret': 'super-secret-token' }),
    envEnabled,
  );
  assert.deepEqual(authOnly, { ok: true });
});
