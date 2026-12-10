import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  backfillReachBreakdownsForBlocks,
  buildAccountRef,
  buildAuthorizeUrl,
  buildBackfillChunks,
  buildBrowserNonceClearCookie,
  buildBrowserNonceSetCookie,
  buildCredentialCorsHeaders,
  buildGoogleAdsHeaders,
  buildInstagramDailySyncPlan,
  buildPortalRedirectUrl,
  computePkceChallengeS256,
  computeSyncedBrandResultsTotals,
  createSignedState,
  fetchInstagramDailyTotalValues,
  fetchInstagramMediaItems,
  fetchProviderAccounts,
  fetchProviderAccountsWithMessage,
  fetchProviderSyncMetrics,
  fetchSyncTimelineDailyRows,
  getValidAccessToken,
  GOOGLE_ADS_API_VERSION,
  isAuthHttpFailure,
  isBrandAdminOrSystemAdmin,
  isProviderAvailable,
  isSyncableIntegrationStatus,
  isTwoYearLimitError,
  isVerifiedBrandAdminOrSystemAdmin,
  mapGoogleAdsErrorToFriendly,
  META_GRAPH_API_VERSION,
  META_UNIFIED_SCOPES,
  pickDeterministicLatestInstagramReach,
  PROVIDER_REGISTRY,
  ProviderFriendlyError,
  requireIntegrationAdmin,
  resolveCompanionMetaPlan,
  resolveInstagramPaidReachShare,
  sha256Hex,
  splitDateRangeIntoChunks,
  SYNCABLE_INTEGRATION_STATUSES,
  TokenExpiredError,
  validateAndConsumeOAuthCallbackState,
  verifyBrowserNonce,
  verifyMetaSignedRequest,
  verifySignedState,
  type IntegrationRoleDb,
  type IntegrationSecretBundle,
  type OAuthCallbackStateRecord,
  type TokenPersistenceAdapter,
} from '../../../supabase/functions/_shared/integrations/index.ts';
import {
  mapBrandResultsRow,
  normalizeAgencyAnalysis,
  normalizeBrandResultsKpis,
  normalizeBrandResultsTimeline,
} from '../../app/supabase/mappers';
import { buildBrandResultsUpsertPayload } from '../../app/supabase/repository/results';
import { PerformanceChart } from '../../shared/ui/PerformanceChart';
import { MetricSummary } from '../../shared/ui/MetricSummary';
import { TEST_RESULTS as DEMO_RESULTS } from '../../shared/testing/portalFixtures';
import { IntegrationMetricsSummary } from './components/IntegrationMetricsSummary';
import { IntegrationsStatusGrid } from './components/IntegrationsStatusGrid';
import {
  aggregateIntegrationHistory,
  createResultsIntegrationService,
  formatLastSyncRelative,
  getDefaultIntegrationStatuses,
  type IntegrationStatusSnapshot,
} from './integrations';
import {
  fetchAllBrandDailyRows,
  PORTAL_DAILY_METRICS_FILTER,
  type DailySupabaseClientLike,
} from './integrations/resultsSyncService';
import {
  buildReportPdfFileName,
  generateMonthlyReportPdf,
} from './services/reportPdfGenerator';

const TEST_STATE_SECRET = 'super-secret-hmac-key-for-tests-123456';

function makeJwtWithClaims(claims: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `${header}.${payload}.sig`;
}

test('generateMonthlyReportPdf produces a valid PDF binary with real byte size', () => {
  const sampleResults = Object.values(DEMO_RESULTS)[0];
  assert.ok(sampleResults, 'Expected at least one demo brand results record');
  const sampleReport = sampleResults.reports[0] ?? {
    periodLabel: 'Novembro 2026',
    closedAt: '2026-11-30',
    summary: 'Fechamento de ciclo com redução de CPL e crescimento orgânico.',
    highlights: ['Redução de 18% no CPL', 'Novo recorde de alcance'],
  };

  const pdfBytes = generateMonthlyReportPdf({
    brandName: 'Vértice Arquitetura',
    report: sampleReport,
    results: sampleResults,
    generatedAtLabel: '09/12/2026 10:00',
  });

  assert.ok(pdfBytes instanceof Uint8Array);
  assert.ok(pdfBytes.byteLength > 1500);
  const text = Buffer.from(pdfBytes).toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4\n'));
  assert.ok(text.trimEnd().endsWith('%%EOF'));
});

test('buildReportPdfFileName normalizes Portuguese accents and appends .pdf', () => {
  assert.equal(
    buildReportPdfFileName('vertice', 'Novembro / 2026 — Edição'),
    'Relatorio_vertice_Novembro_2026_Edicao.pdf',
  );
});

test('OAuth state signing, verification, tampering, expiration, and PKCE S256', async () => {
  const nowMs = 1_700_000_000_000;
  const { state, payload, stateHash } = await createSignedState(
    {
      brandId: 'vertice',
      userId: 'user-123',
      provider: 'google_ads',
      nonce: 'nonce-abc-32-bytes',
      nowMs,
    },
    TEST_STATE_SECRET,
  );

  assert.equal(stateHash.length, 64);
  const verified = await verifySignedState(state, TEST_STATE_SECRET, nowMs + 60_000);
  assert.deepEqual(verified, payload);

  // HMAC errado / adulteração
  assert.equal(await verifySignedState(state, 'wrong-secret', nowMs + 60_000), null);
  assert.equal(await verifySignedState(`${state}x`, TEST_STATE_SECRET, nowMs + 60_000), null);

  // Campos trocados no payload
  const [, sig] = state.split('.');
  const swapped = Buffer.from(JSON.stringify({ ...payload, b: 'other-brand' })).toString('base64url');
  assert.equal(await verifySignedState(`${swapped}.${sig}`, TEST_STATE_SECRET, nowMs + 60_000), null);

  // Expirado (> 10 min)
  assert.equal(await verifySignedState(state, TEST_STATE_SECRET, nowMs + 601_000), null);

  // PKCE S256
  const challenge = await computePkceChallengeS256('verifier-sample-123');
  assert.ok(challenge.length >= 43);
  assert.ok(!challenge.includes('='));

  const authUrl = await buildAuthorizeUrl('google_ads', state, 'verifier-sample-123', (k) =>
    ({
      GOOGLE_INTEGRATIONS_CLIENT_ID: 'cid-123',
      SUPABASE_PUBLIC_URL: 'https://api.example.com',
    })[k],
  );
  assert.ok(authUrl.includes('code_challenge_method=S256'));
  assert.ok(authUrl.includes(`code_challenge=${challenge}`));
  assert.ok(authUrl.includes('access_type=offline'));
});

test('buildPortalRedirectUrl redirects strictly to PORTAL_PUBLIC_URL origin', () => {
  const okUrl = buildPortalRedirectUrl('https://portal.eagledigitalhouse.com/', {
    integration: 'ok',
    provider: 'google_ads',
  });
  assert.equal(
    okUrl,
    'https://portal.eagledigitalhouse.com/resultados?integration=ok&provider=google_ads',
  );

  const errUrl = buildPortalRedirectUrl('https://portal.eagledigitalhouse.com', {
    integration: 'erro',
    provider: 'meta_ads',
    reason: 'access_denied',
  });
  assert.equal(
    errUrl,
    'https://portal.eagledigitalhouse.com/resultados?integration=erro&provider=meta_ads&reason=access_denied',
  );
});

test('role and MFA enforcement (with and without verified TOTP factor) and callback recheck', async () => {
  const makeDb = (opts: {
    role: string;
    hasTotp: boolean;
    sysAdmin?: boolean;
    emailConfirmedAt?: string | null;
  }): IntegrationRoleDb => ({
    async getUserFromJwt() {
      return {
        id: 'u1',
        email: 'admin@example.com',
        email_confirmed_at:
          opts.emailConfirmedAt === undefined ? '2026-12-01T00:00:00Z' : opts.emailConfirmedAt,
      };
    },
    async getUserById() {
      return {
        id: 'u1',
        email: 'admin@example.com',
        email_confirmed_at:
          opts.emailConfirmedAt === undefined ? '2026-12-01T00:00:00Z' : opts.emailConfirmedAt,
      };
    },
    async hasVerifiedTotpFactor() {
      return opts.hasTotp;
    },
    async isSystemAdmin() {
      return Boolean(opts.sysAdmin);
    },
    async getBrandMembership() {
      return { role: opts.role, status: 'active' };
    },
  });

  // Sem fator TOTP: aal1 é permitido para admin da marca
  const aal1Jwt = makeJwtWithClaims({ sub: 'u1', aal: 'aal1' });
  const okNoTotp = await requireIntegrationAdmin({
    req: new Request('https://x/fn', {
      method: 'POST',
      headers: { Authorization: `Bearer ${aal1Jwt}` },
    }),
    db: makeDb({ role: 'admin', hasTotp: false }),
    brandId: 'vertice',
  });
  assert.ok(!(okNoTotp instanceof Response));
  assert.equal(okNoTotp.userId, 'u1');

  // Com fator TOTP verificado: aal1 é bloqueado (403 mfa_required)
  const blockedMfa = await requireIntegrationAdmin({
    req: new Request('https://x/fn', {
      method: 'POST',
      headers: { Authorization: `Bearer ${aal1Jwt}` },
    }),
    db: makeDb({ role: 'admin', hasTotp: true }),
    brandId: 'vertice',
  });
  assert.ok(blockedMfa instanceof Response);
  assert.equal(blockedMfa.status, 403);

  // Com fator TOTP verificado e aal2: permitido
  const aal2Jwt = makeJwtWithClaims({ sub: 'u1', aal: 'aal2' });
  const okMfa = await requireIntegrationAdmin({
    req: new Request('https://x/fn', {
      method: 'POST',
      headers: { Authorization: `Bearer ${aal2Jwt}` },
    }),
    db: makeDb({ role: 'admin', hasTotp: true }),
    brandId: 'vertice',
  });
  assert.ok(!(okMfa instanceof Response));

  // Membro comum (viewer/approver) bloqueado (403 forbidden)
  const blockedMember = await requireIntegrationAdmin({
    req: new Request('https://x/fn', {
      method: 'POST',
      headers: { Authorization: `Bearer ${aal2Jwt}` },
    }),
    db: makeDb({ role: 'viewer', hasTotp: false }),
    brandId: 'vertice',
  });
  assert.ok(blockedMember instanceof Response);
  assert.equal(blockedMember.status, 403);

  // Recheck de papel no callback rejeita membro rebaixado
  assert.equal(
    await isBrandAdminOrSystemAdmin(makeDb({ role: 'viewer', hasTotp: false }), 'u1', 'vertice'),
    false,
  );
  assert.equal(
    await isBrandAdminOrSystemAdmin(makeDb({ role: 'admin', hasTotp: false }), 'u1', 'vertice'),
    true,
  );

  // Admin sem e-mail confirmado recusado no start e no callback
  const blockedUnconfirmed = await requireIntegrationAdmin({
    req: new Request('https://x/fn', {
      method: 'POST',
      headers: { Authorization: `Bearer ${aal2Jwt}` },
    }),
    db: makeDb({ role: 'admin', hasTotp: false, sysAdmin: true, emailConfirmedAt: null }),
    brandId: 'vertice',
  });
  assert.ok(blockedUnconfirmed instanceof Response);
  assert.equal(blockedUnconfirmed.status, 403);

  assert.equal(
    await isVerifiedBrandAdminOrSystemAdmin(
      makeDb({ role: 'admin', hasTotp: false, sysAdmin: true, emailConfirmedAt: null }),
      'u1',
      'vertice',
    ),
    false,
  );
  assert.equal(
    await isVerifiedBrandAdminOrSystemAdmin(
      makeDb({ role: 'admin', hasTotp: false, sysAdmin: true, emailConfirmedAt: '2026-12-01T00:00:00Z' }),
      'u1',
      'vertice',
    ),
    true,
  );
});

test('token refresh Google (ok e invalid_grant -> expired) e renovação Meta/IG', async () => {
  const env = (k: string) =>
    ({
      GOOGLE_INTEGRATIONS_CLIENT_ID: 'gid',
      GOOGLE_INTEGRATIONS_CLIENT_SECRET: 'gsec',
      META_APP_ID: 'mid',
      META_APP_SECRET: 'msec',
    })[k];

  const nowMs = Date.parse('2026-12-09T12:00:00Z');
  let storedBundle: IntegrationSecretBundle | null = null;
  let expiredMarked = false;

  const persistence: TokenPersistenceAdapter = {
    async storeSecret(_id, b) {
      storedBundle = b;
    },
    async markExpired() {
      expiredMarked = true;
    },
    async updateExpiresAt() {},
  };

  // Google refresh OK
  const refreshedGoogle = await getValidAccessToken({
    integrationId: 'int-1',
    provider: 'google_ads',
    bundle: {
      access_token: 'old-tok',
      refresh_token: 'ref-tok',
      expires_at: new Date(nowMs + 60_000).toISOString(),
    },
    env,
    persistence,
    nowMs,
    fetchFn: async () =>
      new Response(JSON.stringify({ access_token: 'new-google-tok', expires_in: 3600 }), {
        status: 200,
      }),
  });
  assert.equal(refreshedGoogle, 'new-google-tok');
  assert.equal((storedBundle as IntegrationSecretBundle | null)?.access_token, 'new-google-tok');

  // Google invalid_grant -> TokenExpiredError + markExpired
  expiredMarked = false;
  await assert.rejects(
    () =>
      getValidAccessToken({
        integrationId: 'int-1',
        provider: 'ga4',
        bundle: {
          access_token: 'old-tok',
          refresh_token: 'bad-ref',
          expires_at: new Date(nowMs + 60_000).toISOString(),
        },
        env,
        persistence,
        nowMs,
        fetchFn: async () =>
          new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 }),
      }),
    TokenExpiredError,
  );
  assert.equal(expiredMarked, true);

  // Meta renovação quando faltar < 7 dias
  storedBundle = null;
  const renewedMeta = await getValidAccessToken({
    integrationId: 'int-2',
    provider: 'meta_ads',
    bundle: {
      access_token: 'meta-old',
      expires_at: new Date(nowMs + 3 * 24 * 60 * 60 * 1000).toISOString(),
    },
    env,
    persistence,
    nowMs,
    fetchFn: async () =>
      new Response(JSON.stringify({ access_token: 'meta-new', expires_in: 5184000 }), {
        status: 200,
      }),
  });
  assert.equal(renewedMeta, 'meta-new');

  // Instagram renovação via fb_exchange_token quando faltar < 7 dias
  const renewedIg = await getValidAccessToken({
    integrationId: 'int-3',
    provider: 'instagram',
    bundle: {
      access_token: 'ig-old',
      expires_at: new Date(nowMs + 2 * 24 * 60 * 60 * 1000).toISOString(),
    },
    env,
    persistence,
    nowMs,
    fetchFn: async (url) => {
      assert.ok(String(url).includes('graph.facebook.com'));
      assert.ok(String(url).includes('fb_exchange_token'));
      return new Response(JSON.stringify({ access_token: 'ig-new', expires_in: 5184000 }), {
        status: 200,
      });
    },
  });
  assert.equal(renewedIg, 'ig-new');
});

test('isProviderAvailable and Google Ads DEVELOPER_TOKEN_NOT_APPROVED friendly message', () => {
  const empty = () => undefined;
  assert.equal(isProviderAvailable('google_ads', empty), false);
  assert.equal(isProviderAvailable('ga4', empty), false);
  assert.equal(isProviderAvailable('meta_ads', empty), false);
  assert.equal(isProviderAvailable('instagram', empty), false);

  const err = mapGoogleAdsErrorToFriendly(
    JSON.stringify({ error: { details: [{ errors: [{ errorCode: { authorizationError: 'DEVELOPER_TOKEN_NOT_APPROVED' } }] }] } }),
    403,
  );
  assert.equal(err.code, 'developer_token_not_approved');
  assert.equal(
    err.message,
    'A Eagle ainda está liberando o acesso ao Google Ads. Tente novamente em breve.',
  );
});

test('verifyMetaSignedRequest validates valid and rejects invalid signed_request', async () => {
  const appSecret = 'meta-app-secret-test';
  const payloadJson = JSON.stringify({ user_id: 'meta-u-42', issued_at: 1700000000 });
  const payloadB64 = Buffer.from(payloadJson).toString('base64url');
  const crypto = await import('node:crypto');
  const validSig = crypto
    .createHmac('sha256', appSecret)
    .update(payloadB64)
    .digest('base64url');

  const ok = await verifyMetaSignedRequest(`${validSig}.${payloadB64}`, appSecret);
  assert.equal(ok?.user_id, 'meta-u-42');

  assert.equal(await verifyMetaSignedRequest(`bad.${payloadB64}`, appSecret), null);
  assert.equal(await verifyMetaSignedRequest(`${validSig}.${payloadB64}`, 'other'), null);
});

test('IntegrationsStatusGrid renders "Em breve" without technical text and shows actions only for admin', () => {
  const providers = getDefaultIntegrationStatuses(true);
  const html = renderToStaticMarkup(
    React.createElement(IntegrationsStatusGrid, { providers }),
  );

  assert.ok(html.includes('Em breve'));
  const forbidden = ['VITE_', '.env', 'oauth', 'escopo', 'token', 'client'];
  const lower = html.toLowerCase();
  for (const term of forbidden) {
    assert.equal(lower.includes(term.toLowerCase()), false);
  }

  const connectedItems: IntegrationStatusSnapshot[] = [
    {
      id: 'google_ads',
      name: 'Google Ads',
      category: 'paid_media',
      authType: 'oauth',
      description: 'Veja investimento, cliques e leads das suas campanhas.',
      available: true,
      status: 'connected',
      statusLabel: 'Conectado',
      accountName: 'Vértice Principal',
      externalAccountId: '123456',
      canManage: true,
      lastSyncedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
      lastError: null,
    },
  ];
  const connectedHtml = renderToStaticMarkup(
    React.createElement(IntegrationsStatusGrid, { providers: connectedItems }),
  );
  assert.ok(connectedHtml.includes('Vértice Principal'));
  assert.ok(connectedHtml.includes('Sincronizar agora'));
  assert.ok(connectedHtml.includes('Trocar conta'));
  assert.ok(connectedHtml.includes('Desconectar'));
  assert.ok(connectedHtml.includes('Última sincronização há'));

  // Membro comum vê apenas o status
  const memberHtml = renderToStaticMarkup(
    React.createElement(IntegrationsStatusGrid, {
      providers: [{ ...connectedItems[0]!, canManage: false }],
    }),
  );
  assert.ok(memberHtml.includes('Vértice Principal'));
  assert.equal(memberHtml.includes('Desconectar'), false);
  assert.equal(memberHtml.includes('Sincronizar agora'), false);
});

test('formatLastSyncRelative and resultsIntegrationService work cleanly', async () => {
  const now = Date.parse('2026-12-09T12:00:00Z');
  assert.equal(formatLastSyncRelative('2026-12-09T11:55:00Z', now), 'Última sincronização há 5 min');

  const service = createResultsIntegrationService(
    async (fnName) => {
      if (fnName === 'integrations-providers') {
        return {
          error: null,
          data: { ok: true, providers: [{ provider: 'google_ads', available: true }] },
        };
      }
      if (fnName === 'integrations-sync') {
        return {
          error: null,
          data: { ok: true, synced: ['google_ads'], skipped: [] },
        };
      }
      return { error: null, data: { ok: true } };
    },
    async () => [
      {
        id: 'int-1',
        brand_id: 'vertice',
        provider: 'google_ads',
        status: 'connected',
        account_ref: { customer_id: '123', display_name: 'Conta Vértice' },
        token_expires_at: null,
        last_synced_at: '2026-12-09T11:55:00Z',
        last_error: null,
      },
    ],
  );

  const statuses = await service.listProviderStatuses('vertice', true);
  assert.equal(statuses.length, 4);
  assert.equal(statuses[0]?.id, 'google_ads');
  assert.equal(statuses[0]?.status, 'connected');
  assert.equal(statuses[0]?.accountName, 'Conta Vértice');
  assert.equal(statuses[1]?.statusLabel, 'Em breve');

  const syncRes = await service.syncBrand('vertice');
  assert.equal(syncRes.ok, true);
  assert.deepEqual(syncRes.data?.synced, ['google_ads']);
});

test('sync includes connected and error statuses (excluding expired, pending_account, revoked)', () => {
  assert.deepEqual(SYNCABLE_INTEGRATION_STATUSES, ['connected', 'error']);
  assert.equal(isSyncableIntegrationStatus('connected'), true);
  assert.equal(isSyncableIntegrationStatus('error'), true);
  assert.equal(isSyncableIntegrationStatus('expired'), false);
  assert.equal(isSyncableIntegrationStatus('pending_account'), false);
  assert.equal(isSyncableIntegrationStatus('revoked'), false);
});

test('browser nonce cookie verification rejects missing, wrong, or null hash and accepts valid', async () => {
  const nonce = 'random-browser-nonce-32-bytes';
  const hash = await sha256Hex(nonce);

  assert.equal(await verifyBrowserNonce(null, hash), false);
  assert.equal(await verifyBrowserNonce('portal_int_nonce=wrong', hash), false);
  assert.equal(await verifyBrowserNonce(`portal_int_nonce=${nonce}`, null), false);
  assert.equal(await verifyBrowserNonce(`other=1; portal_int_nonce=${nonce}`, hash), true);

  const setCookie = buildBrowserNonceSetCookie(nonce, 600);
  assert.ok(setCookie.includes('HttpOnly'));
  assert.ok(setCookie.includes('Secure'));
  assert.ok(setCookie.includes('SameSite=Lax'));
  assert.ok(setCookie.includes('Path=/functions/v1'));
  assert.equal(setCookie.toLowerCase().includes('domain='), false);

  const clearCookie = buildBrowserNonceClearCookie();
  assert.ok(clearCookie.includes('Max-Age=0'));
  assert.ok(clearCookie.includes('Path=/functions/v1'));
});

test('oauth-start CORS headers use exact PORTAL_PUBLIC_URL origin and Allow-Credentials', () => {
  const cors = buildCredentialCorsHeaders('https://portal.eagledigitalhouse.com/');
  assert.equal(cors['Access-Control-Allow-Origin'], 'https://portal.eagledigitalhouse.com');
  assert.equal(cors['Access-Control-Allow-Credentials'], 'true');
  assert.equal(cors['Vary'], 'Origin');
});

test('google_ads is available without developer token and omits developer-token header when empty', () => {
  const envWithoutDevToken = (k: string) =>
    ({
      GOOGLE_INTEGRATIONS_CLIENT_ID: 'cid',
      GOOGLE_INTEGRATIONS_CLIENT_SECRET: 'csec',
    })[k];
  assert.equal(isProviderAvailable('google_ads', envWithoutDevToken), true);

  const headersNoDev = buildGoogleAdsHeaders('tok-123', envWithoutDevToken);
  assert.equal('developer-token' in headersNoDev, false);
  assert.equal(headersNoDev['Authorization'], 'Bearer tok-123');

  const envWithDevToken = (k: string) =>
    ({
      GOOGLE_ADS_DEVELOPER_TOKEN: 'dev-tok-999',
      GOOGLE_ADS_LOGIN_CUSTOMER_ID: '123-456-7890',
    })[k];
  const headersWithDev = buildGoogleAdsHeaders('tok-123', envWithDevToken);
  assert.equal(headersWithDev['developer-token'], 'dev-tok-999');
  assert.equal(headersWithDev['login-customer-id'], '1234567890');
});

test('meta_ads and instagram share unified Facebook Login scopes with META_APP_ID', async () => {
  assert.deepEqual(META_UNIFIED_SCOPES, [
    'instagram_basic',
    'instagram_manage_insights',
    'pages_show_list',
    'pages_read_engagement',
    'ads_read',
    'business_management',
  ]);
  assert.deepEqual(PROVIDER_REGISTRY.meta_ads.scopes, META_UNIFIED_SCOPES);
  assert.deepEqual(PROVIDER_REGISTRY.instagram.scopes, META_UNIFIED_SCOPES);

  const metaEnv = (k: string) =>
    ({
      META_APP_ID: 'meta-id-123',
      META_APP_SECRET: 'meta-sec-123',
      SUPABASE_PUBLIC_URL: 'https://api.example.com',
    })[k];

  assert.equal(isProviderAvailable('meta_ads', metaEnv), true);
  assert.equal(isProviderAvailable('instagram', metaEnv), true);

  assert.deepEqual(PROVIDER_REGISTRY.instagram.scopes, META_UNIFIED_SCOPES);

  const authUrl = await buildAuthorizeUrl('instagram', 'state-123', 'verifier-123', metaEnv);
  assert.ok(authUrl.startsWith(`https://www.facebook.com/${META_GRAPH_API_VERSION}/dialog/oauth?`));
  assert.ok(authUrl.includes('client_id=meta-id-123'));
  assert.ok(authUrl.includes('instagram_basic'));
  assert.ok(authUrl.includes('instagram_manage_insights'));
  assert.ok(authUrl.includes('pages_show_list'));
  assert.ok(authUrl.includes('pages_read_engagement'));
  assert.ok(authUrl.includes('code_challenge_method=S256'));
});

test('fetchProviderAccounts for instagram lists pages with instagram_business_account via /me/accounts', async () => {
  const accounts = await fetchProviderAccounts({
    provider: 'instagram',
    accessToken: 'fb-tok',
    env: () => undefined,
    fetchFn: async (url) => {
      assert.ok(String(url).includes('/me/accounts?fields=id,name,instagram_business_account'));
      return new Response(
        JSON.stringify({
          data: [
            { id: 'page-1', name: 'Página Sem IG' },
            {
              id: 'page-2',
              name: 'Vértice Oficial',
              instagram_business_account: { id: 'ig-1784', username: 'vertice.arq' },
            },
          ],
        }),
        { status: 200 },
      );
    },
  });

  assert.equal(accounts.length, 1);
  assert.deepEqual(accounts[0], {
    id: 'ig-1784',
    name: '@vertice.arq',
    username: 'vertice.arq',
    pageId: 'page-2',
  });

  const ref = buildAccountRef('instagram', accounts[0]!, () => undefined, {
    meta_user_id: 'fb-user-99',
  });
  assert.deepEqual(ref, {
    meta_user_id: 'fb-user-99',
    display_name: '@vertice.arq',
    ig_user_id: 'ig-1784',
    username: 'vertice.arq',
    page_id: 'page-2',
  });
});

test('callback without cookie does not consume state and second valid callback succeeds once', async () => {
  const nowMs = 1_700_000_000_000;
  const browserNonce = 'browser-nonce-secret-32-bytes';
  const browserNonceHash = await sha256Hex(browserNonce);
  const { state, stateHash } = await createSignedState(
    {
      brandId: 'vertice',
      userId: 'user-1',
      provider: 'instagram',
      nonce: 'state-nonce-1',
      nowMs,
    },
    TEST_STATE_SECRET,
  );

  const row: OAuthCallbackStateRecord = {
    brand_id: 'vertice',
    user_id: 'user-1',
    provider: 'instagram',
    code_verifier: 'pkce-ver-1',
    browser_nonce_hash: browserNonceHash,
    expires_at: new Date(nowMs + 600_000).toISOString(),
    used_at: null,
  };

  const store = {
    async findByHash(h: string) {
      return h === stateHash ? row : null;
    },
    async consumeAtomically(h: string) {
      if (h !== stateHash || row.used_at !== null) return null;
      row.used_at = new Date(nowMs).toISOString();
      return { code_verifier: row.code_verifier };
    },
  };

  // 1. Sem cookie -> session_mismatch, MAS used_at continua null
  const missingCookie = await validateAndConsumeOAuthCallbackState({
    stateParam: state,
    cookieHeader: null,
    stateSecret: TEST_STATE_SECRET,
    store,
    nowMs: nowMs + 10_000,
  });
  assert.equal(missingCookie.ok, false);
  if (!missingCookie.ok) assert.equal(missingCookie.reason, 'session_mismatch');
  assert.equal(row.used_at, null);

  // 2. Com cookie correto -> sucesso e state consumido
  const validCall = await validateAndConsumeOAuthCallbackState({
    stateParam: state,
    cookieHeader: `portal_int_nonce=${browserNonce}`,
    stateSecret: TEST_STATE_SECRET,
    store,
    nowMs: nowMs + 20_000,
  });
  assert.equal(validCall.ok, true);
  assert.notEqual(row.used_at, null);

  // 3. Reuso bloqueado
  const replayCall = await validateAndConsumeOAuthCallbackState({
    stateParam: state,
    cookieHeader: `portal_int_nonce=${browserNonce}`,
    stateSecret: TEST_STATE_SECRET,
    store,
    nowMs: nowMs + 30_000,
  });
  assert.equal(replayCall.ok, false);
  if (!replayCall.ok) assert.equal(replayCall.reason, 'state_reused_or_expired');
});

test('Google Ads and Meta API versions use centralized v26 and v27.0 constants with no legacy versions', async () => {
  assert.equal(GOOGLE_ADS_API_VERSION, 'v26');
  assert.equal(META_GRAPH_API_VERSION, 'v27.0');

  const fs = await import('node:fs');
  const path = await import('node:path');
  const functionsRoot = path.resolve(process.cwd(), 'supabase/functions');

  const collectTsFiles = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (
          entry.name === '_shared' ||
          entry.name === 'integrations' ||
          entry.name.startsWith('integrations-')
        ) {
          out.push(...collectTsFiles(full));
        }
      } else if (
        entry.isFile() &&
        entry.name.endsWith('.ts') &&
        (full.includes(`${path.sep}_shared${path.sep}integrations${path.sep}`) ||
          full.includes(`${path.sep}integrations-`))
      ) {
        out.push(full);
      }
    }
    return out;
  };

  const files = collectTsFiles(functionsRoot);
  assert.ok(files.length >= 10, 'Expected integration TypeScript files to scan');

  const forbiddenPatterns = [
    /googleads\.googleapis\.com\/v1\d/i,
    /googleads\.googleapis\.com\/v2[0-5]\b/i,
    /graph\.facebook\.com\/v2[0-6]\.0/i,
    /facebook\.com\/v2[0-6]\.0\/dialog/i,
  ];

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    for (const pattern of forbiddenPatterns) {
      assert.equal(
        pattern.test(content),
        false,
        `Legacy API version matching ${pattern} found in ${file}`,
      );
    }
  }
});

test('google_ads account listing filters out manager and disabled/not-enabled accounts', async () => {
  const onlyMccAndDisabled = await fetchProviderAccountsWithMessage({
    provider: 'google_ads',
    accessToken: 'tok',
    env: () => undefined,
    fetchFn: async (url) => {
      const u = String(url);
      if (u.includes('listAccessibleCustomers')) {
        return new Response(
          JSON.stringify({ resourceNames: ['customers/6553303047', 'customers/4154209433'] }),
          { status: 200 },
        );
      }
      if (u.includes('customers/6553303047/googleAds:search')) {
        return new Response(
          JSON.stringify({
            results: [
              {
                customer: {
                  id: '6553303047',
                  descriptiveName: 'EAGLE DIGITAL HOUSE',
                  manager: true,
                  status: 'ENABLED',
                },
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ error: { message: 'CUSTOMER_NOT_ENABLED' } }), {
        status: 403,
      });
    },
  });

  assert.equal(onlyMccAndDisabled.accounts.length, 0);
  assert.ok(onlyMccAndDisabled.emptyMessage?.includes('EAGLE DIGITAL HOUSE'));
  assert.ok(onlyMccAndDisabled.emptyMessage?.includes('MCC'));

  // Expande customer_client ativa sob a MCC e ignora suspensa/manager
  const withClient = await fetchProviderAccountsWithMessage({
    provider: 'google_ads',
    accessToken: 'tok',
    env: () => undefined,
    fetchFn: async (url, init) => {
      const u = String(url);
      const bodyStr = String(init?.body ?? '');
      if (u.includes('listAccessibleCustomers')) {
        return new Response(JSON.stringify({ resourceNames: ['customers/6553303047'] }), {
          status: 200,
        });
      }
      if (bodyStr.includes('FROM customer ')) {
        return new Response(
          JSON.stringify({
            results: [
              {
                customer: {
                  id: '6553303047',
                  descriptiveName: 'EAGLE DIGITAL HOUSE',
                  manager: true,
                  status: 'ENABLED',
                },
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          results: [
            {
              customerClient: {
                id: '6553303047',
                descriptiveName: 'EAGLE DIGITAL HOUSE',
                manager: true,
                status: 'ENABLED',
              },
            },
            {
              customerClient: {
                id: '9998887776',
                descriptiveName: 'Cliente Suspenso',
                manager: false,
                status: 'SUSPENDED',
              },
            },
            {
              customerClient: {
                id: '1112223334',
                descriptiveName: 'Cliente Ativo',
                manager: false,
                status: 'ENABLED',
              },
            },
          ],
        }),
        { status: 200 },
      );
    },
  });

  assert.deepEqual(withClient.accounts, [{ id: '1112223334', name: 'Cliente Ativo' }]);
});

test('Google Ads REQUESTED_METRICS_FOR_MANAGER and CUSTOMER_NOT_ENABLED map to error (not expired)', () => {
  const mccErr = mapGoogleAdsErrorToFriendly(
    JSON.stringify({ error: { status: 'INVALID_ARGUMENT', message: 'REQUESTED_METRICS_FOR_MANAGER' } }),
    400,
  );
  assert.equal(mccErr.code, 'requested_metrics_for_manager');
  assert.equal(mccErr.isAuthError, false);
  assert.ok(mccErr.message.includes('MCC'));
  assert.ok(mccErr.message.includes('Trocar conta'));

  const disabledErr = mapGoogleAdsErrorToFriendly('CUSTOMER_NOT_ENABLED', 403);
  assert.equal(disabledErr.code, 'customer_not_enabled');
  assert.equal(disabledErr.isAuthError, false);
  assert.equal(disabledErr.message, 'Esta conta do Google Ads não está ativa.');

  const authErr = mapGoogleAdsErrorToFriendly('UNAUTHENTICATED', 401);
  assert.equal(authErr.isAuthError, true);
});

test('IntegrationsStatusGrid shows Reconectar only for expired/revoked and keeps Trocar conta on error', () => {
  const base: IntegrationStatusSnapshot = {
    id: 'google_ads',
    name: 'Google Ads',
    category: 'paid_media',
    authType: 'oauth',
    description: 'Veja investimento, cliques e leads das suas campanhas.',
    available: true,
    status: 'error',
    statusLabel: 'Atenção',
    accountName: 'EAGLE DIGITAL HOUSE',
    externalAccountId: '6553303047',
    canManage: true,
    lastSyncedAt: null,
    lastError: 'Esta é uma conta de administrador (MCC) e não tem métricas próprias.',
  };

  const errorHtml = renderToStaticMarkup(
    React.createElement(IntegrationsStatusGrid, { providers: [base] }),
  );
  assert.ok(errorHtml.includes('EAGLE DIGITAL HOUSE'));
  assert.ok(errorHtml.includes('Trocar conta'));
  assert.ok(errorHtml.includes('Sincronizar agora'));
  assert.ok(errorHtml.includes('Desconectar'));
  assert.equal(errorHtml.includes('>Reconectar<'), false);

  const expiredHtml = renderToStaticMarkup(
    React.createElement(IntegrationsStatusGrid, {
      providers: [{ ...base, status: 'expired', statusLabel: 'Reconectar' }],
    }),
  );
  assert.ok(expiredHtml.includes('Reconectar'));
  assert.equal(expiredHtml.includes('Sincronizar agora'), false);
});

test('mapBrandResultsRow normalizes agency_analysis ({}, null, partial, complete) and kpis ({})', () => {
  const emptyAnalysis = mapBrandResultsRow({
    brand_id: 'congesa',
    agency_analysis: {},
    kpis: {},
  });
  assert.deepEqual(emptyAnalysis.agencyAnalysis, {
    summary: '',
    learnings: [],
    nextActions: [],
  });
  assert.deepEqual(emptyAnalysis.kpis, {
    qualifiedLeads: { value: 0, delta: 0, target: 0 },
    organicReach: { value: 0, delta: 0 },
    paidInvestment: { value: 0, delta: 0, roas: 0 },
    avgCpl: { value: 0, delta: 0 },
  });

  const nullAnalysis = mapBrandResultsRow({
    brand_id: 'congesa',
    agency_analysis: null,
    kpis: null,
  });
  assert.deepEqual(nullAnalysis.agencyAnalysis, {
    summary: '',
    learnings: [],
    nextActions: [],
  });

  const partialAnalysis = mapBrandResultsRow({
    brand_id: 'congesa',
    agency_analysis: { summary: 'x' },
  });
  assert.deepEqual(partialAnalysis.agencyAnalysis, {
    summary: 'x',
    learnings: [],
    nextActions: [],
  });

  const completeAnalysis = mapBrandResultsRow({
    brand_id: 'congesa',
    agency_analysis: {
      summary: 'Resumo',
      learnings: ['L1'],
      nextActions: ['A1'],
    },
  });
  assert.deepEqual(completeAnalysis.agencyAnalysis, {
    summary: 'Resumo',
    learnings: ['L1'],
    nextActions: ['A1'],
  });
});

test('buildBrandResultsUpsertPayload never writes {} for agency_analysis or kpis', () => {
  const payload = buildBrandResultsUpsertPayload(
    'congesa',
    {
      periodLabel: 'Dezembro 2026',
      kpis: normalizeBrandResultsKpis({}),
      timeline: [],
      channels: [],
      goals: [],
      topContent: [],
      agencyAnalysis: normalizeAgencyAnalysis({ summary: 'Ok' }),
      unavailableMetrics: [],
      reports: [],
    },
    '2026-12-09T12:00:00Z',
  );

  assert.deepEqual(payload.agency_analysis, {
    summary: 'Ok',
    learnings: [],
    nextActions: [],
  });
  assert.deepEqual(payload.kpis, {
    qualifiedLeads: { value: 0, delta: 0, target: 0 },
    organicReach: { value: 0, delta: 0 },
    paidInvestment: { value: 0, delta: 0, roas: 0 },
    avgCpl: { value: 0, delta: 0 },
  });
});

test('splitDateRangeIntoChunks splits ranges > 30 days into <= 29-day chunks', () => {
  const chunks = splitDateRangeIntoChunks('2026-10-25', '2026-12-09', 29);
  assert.equal(chunks.length, 2);
  assert.deepEqual(chunks[0], { startIso: '2026-10-25', endIso: '2026-11-22' });
  assert.deepEqual(chunks[1], { startIso: '2026-11-23', endIso: '2026-12-09' });
});

test('instagram sync throws ProviderFriendlyError on non-ok response instead of returning zeros', async () => {
  await assert.rejects(
    () =>
      fetchProviderSyncMetrics({
        provider: 'instagram',
        accountRef: { ig_user_id: '17841440324218298' },
        accessToken: 'tok',
        startIso: '2026-11-10',
        endIso: '2026-12-09',
        env: () => undefined,
        fetchFn: async (url) => {
          const u = String(url);
          if (u.includes('fields=followers_count')) {
            return new Response(JSON.stringify({ followers_count: 366, media_count: 19 }), {
              status: 200,
            });
          }
          return new Response(
            JSON.stringify({ error: { message: 'There cannot be more than 30 days', code: 100 } }),
            { status: 400 },
          );
        },
      }),
    (err: unknown) => err instanceof ProviderFriendlyError && err.isAuthError === false,
  );
});

test('instagram empty data array maps to null ("Sem dados") and renders "Sem dados" in summary', async () => {
  const output = await fetchProviderSyncMetrics({
    provider: 'instagram',
    accountRef: { ig_user_id: '17841440324218298' },
    accessToken: 'tok',
    startIso: '2026-11-12',
    endIso: '2026-12-09',
    env: () => undefined,
    fetchFn: async (url) => {
      const u = String(url);
      if (u.includes('fields=followers_count')) {
        return new Response(JSON.stringify({ followers_count: 366, media_count: 19 }), {
          status: 200,
        });
      }
      return new Response(JSON.stringify({ data: [] }), { status: 200 });
    },
  });

  assert.equal(output.detail?.followers_count, 366);
  assert.equal(output.detail?.reach, null);
  assert.equal(output.detail?.views, null);
  assert.equal(output.detail?.follows_and_unfollows, null);
  assert.equal(output.hasChannelData, false);

  const html = renderToStaticMarkup(
    React.createElement(IntegrationMetricsSummary, {
      metrics: [
        {
          id: 'm1',
          brand_id: 'oasis',
          provider: 'instagram',
          period_start: '2026-11-10',
          period_end: '2026-12-09',
          payload: output.detail ?? {},
          synced_at: '2026-12-09T12:00:00Z',
        },
      ],
    }),
  );
  assert.ok(html.includes('366'));
  assert.ok(html.includes('Sem dados'));
});

test('instagram breakdowns parse follow_type & media_product_type, keep daily reach out of period reach, and handle param errors gracefully', async () => {
  const output = await fetchProviderSyncMetrics({
    provider: 'instagram',
    accountRef: { ig_user_id: '17841440324218298' },
    accessToken: 'tok',
    startIso: '2026-11-12',
    endIso: '2026-12-09',
    env: () => undefined,
    fetchFn: async (url) => {
      const u = String(url);
      if (u.includes('fields=followers_count')) {
        return new Response(JSON.stringify({ followers_count: 366, media_count: 19 }), { status: 200 });
      }
      if (u.includes('metric=reach&period=day')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                name: 'reach',
                values: [
                  { value: 100, end_time: '2026-12-08T08:00:00+0000' },
                  { value: 200, end_time: '2026-12-09T08:00:00+0000' },
                ],
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (u.includes('breakdown=follow_type')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                name: 'views',
                total_value: {
                  breakdowns: [
                    {
                      results: [
                        { dimension_values: ['FOLLOWER'], value: 7605 },
                        { dimension_values: ['NON_FOLLOWER'], value: 4213 },
                      ],
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (u.includes('breakdown=media_product_type')) {
        // Simula erro de parâmetro -> vira null ("Sem dados"), sem quebrar sync
        return new Response(JSON.stringify({ error: { code: 100, message: 'Invalid param' } }), {
          status: 400,
        });
      }
      if (u.includes('metric=follows_and_unfollows')) {
        return new Response(JSON.stringify({ data: [] }), { status: 200 });
      }
      // total_value sem reach -> period reach deve continuar null (não soma daily reach!)
      return new Response(
        JSON.stringify({
          data: [{ name: 'views', total_value: { value: 11818 } }],
        }),
        { status: 200 },
      );
    },
  });

  assert.equal(output.timeline.length, 2);
  assert.equal(output.detail?.reach, null);
  assert.equal(output.detail?.views, 11818);
  assert.equal(output.hasChannelData, true);
  assert.deepEqual(output.detail?.breakdowns, {
    follow_type: { FOLLOWER: 7605, NON_FOLLOWER: 4213 },
    media_product_type: null,
  });

  const html = renderToStaticMarkup(
    React.createElement(IntegrationMetricsSummary, {
      nowIso: '2026-12-09T12:00:00Z',
      metrics: [
        {
          id: 'm2',
          brand_id: 'oasis',
          provider: 'instagram',
          period_start: '2026-11-10',
          period_end: '2026-12-09',
          payload: output.detail ?? {},
          synced_at: '2026-12-09T12:00:00Z',
        },
      ],
    }),
  );
  assert.ok(html.includes('Seguidores x Não seguidores'));
  assert.ok(html.includes('7.605'));
  assert.ok(html.includes('4.213'));
  assert.ok(html.includes('Sem dados'));
});

test('resolveCompanionMetaPlan preserves existing connected account and skips overwrite on discovery failure', () => {
  const env = () => undefined;
  const baseRef = { meta_user_id: 'fb-1' };

  // 1. Conta existente ainda presente na lista -> mantém connected e a conta escolhida
  const preserved = resolveCompanionMetaPlan({
    isPrimary: false,
    provider: 'meta_ads',
    existing: {
      status: 'connected',
      account_ref: { ad_account_id: 'act_2', display_name: 'Conta B' },
    },
    accounts: [
      { id: 'act_1', name: 'Conta A' },
      { id: 'act_2', name: 'Conta B' },
    ],
    discoveryError: null,
    baseRef,
    env,
  });
  assert.equal(preserved.shouldPersist, true);
  assert.equal(preserved.status, 'connected');
  assert.equal(preserved.accountRef?.ad_account_id, 'act_2');

  // 2. Descoberta falhou ou veio vazia -> NÃO sobrescreve conexão existente connected/expired
  const skipOnErr = resolveCompanionMetaPlan({
    isPrimary: false,
    provider: 'meta_ads',
    existing: {
      status: 'connected',
      account_ref: { ad_account_id: 'act_2', display_name: 'Conta B' },
    },
    accounts: [],
    discoveryError: 'Erro temporário',
    baseRef,
    env,
  });
  assert.equal(skipOnErr.shouldPersist, false);

  const skipOnExpired = resolveCompanionMetaPlan({
    isPrimary: false,
    provider: 'meta_ads',
    existing: {
      status: 'expired',
      account_ref: { ad_account_id: 'act_2', display_name: 'Conta B' },
    },
    accounts: [],
    discoveryError: null,
    baseRef,
    env,
  });
  assert.equal(skipOnExpired.shouldPersist, false);

  // 3. Conta antiga sumiu e há múltiplas novas -> pending_account
  const missingOld = resolveCompanionMetaPlan({
    isPrimary: false,
    provider: 'meta_ads',
    existing: {
      status: 'connected',
      account_ref: { ad_account_id: 'act_old', display_name: 'Antiga' },
    },
    accounts: [
      { id: 'act_1', name: 'Conta A' },
      { id: 'act_2', name: 'Conta B' },
    ],
    discoveryError: null,
    baseRef,
    env,
  });
  assert.equal(missingOld.shouldPersist, true);
  assert.equal(missingOld.status, 'pending_account');
});

test('buildBackfillChunks batches newest-first <= 29d blocks and resumes from oldestSyncedDate', () => {
  const firstBatch = buildBackfillChunks({
    endIso: '2026-12-09',
    maxBlocksPerBatch: 3,
    chunkDays: 29,
  });
  assert.equal(firstBatch.length, 3);
  assert.deepEqual(firstBatch[0], { startIso: '2026-11-11', endIso: '2026-12-09' });
  assert.deepEqual(firstBatch[1], { startIso: '2026-10-13', endIso: '2026-11-10' });
  assert.deepEqual(firstBatch[2], { startIso: '2026-09-14', endIso: '2026-10-12' });

  const resumed = buildBackfillChunks({
    endIso: '2026-12-09',
    oldestSyncedDate: '2026-09-14',
    maxBlocksPerBatch: 2,
    chunkDays: 29,
  });
  assert.equal(resumed.length, 2);
  assert.deepEqual(resumed[0], { startIso: '2026-08-16', endIso: '2026-09-13' });
  assert.equal(isTwoYearLimitError('since param is not valid. Metrics data is available for the last 2 years'), true);
});

test('instagram isolates follower_count from reach and skips follower_count on old chunks', async () => {
  const calledUrls: string[] = [];
  const output = await fetchProviderSyncMetrics({
    provider: 'instagram',
    accountRef: { ig_user_id: '17841440324218298' },
    accessToken: 'tok',
    startIso: '2026-05-01',
    endIso: '2026-05-20',
    env: () => undefined,
    fetchFn: async (url) => {
      const u = String(url);
      calledUrls.push(u);
      if (u.includes('fields=followers_count')) {
        return new Response(JSON.stringify({ followers_count: 366, media_count: 19 }), { status: 200 });
      }
      if (u.includes('metric=reach&period=day')) {
        return new Response(
          JSON.stringify({
            data: [{ name: 'reach', values: [{ value: 42, end_time: '2026-05-20T08:00:00+0000' }] }],
          }),
          { status: 200 },
        );
      }
      if (u.includes('metric=follower_count')) {
        return new Response(JSON.stringify({ error: { code: 100 } }), { status: 400 });
      }
      return new Response(JSON.stringify({ data: [] }), { status: 200 });
    },
  });

  assert.equal(calledUrls.some((u) => u.includes('metric=reach,follower_count')), false);
  assert.equal(calledUrls.some((u) => u.includes('metric=follower_count')), false);
  assert.equal(output.dailyEntries?.[0]?.metric, 'reach');
  assert.equal(output.dailyEntries?.[0]?.value, 42);
});

test('aggregateIntegrationHistory handles 30d/90d/6m/12m periods, null vs 0, deltas, and block-sum flag', () => {
  const res90 = aggregateIntegrationHistory({
    period: '90d',
    nowIso: '2026-12-09',
    dailyRows: [
      { id: 'd0', brand_id: 'b', provider: 'meta_ads', metric: 'spend', date: '2026-06-01', value: 20, breakdown_key: null },
      { id: 'd1', brand_id: 'b', provider: 'meta_ads', metric: 'spend', date: '2026-12-01', value: 100, breakdown_key: null },
      { id: 'd2', brand_id: 'b', provider: 'meta_ads', metric: 'spend', date: '2026-08-15', value: 50, breakdown_key: null },
      { id: 'd3', brand_id: 'b', provider: 'instagram', metric: 'reach', date: '2026-12-01', value: 500, breakdown_key: null },
    ],
    metricsRows: [
      {
        id: 'm1',
        brand_id: 'b',
        provider: 'instagram',
        period_start: '2026-11-11',
        period_end: '2026-12-09',
        payload: { reach: 1900, views: 11818, total_interactions: 0, followers_count: 366 },
        synced_at: '2026-12-09T12:00:00Z',
      },
      {
        id: 'm2',
        brand_id: 'b',
        provider: 'instagram',
        period_start: '2026-10-13',
        period_end: '2026-11-10',
        payload: { reach: 542, views: null },
        synced_at: '2026-12-09T12:00:00Z',
      },
    ],
  });

  assert.equal(res90.instagram.reach, 2442);
  assert.equal(res90.instagram.reachIsBlockSum, true);
  assert.equal(res90.instagram.totalInteractions, 0);
  assert.equal(res90.instagram.likes, null);
  assert.equal(res90.metaAds.spend, 100);
  assert.equal(res90.metaAds.spendDelta, 100);
  assert.equal(res90.chartPoints.length, 1);

  const html = renderToStaticMarkup(
    React.createElement(IntegrationMetricsSummary, {
      metrics: [
        {
          id: 'm1',
          brand_id: 'b',
          provider: 'instagram',
          period_start: '2026-11-11',
          period_end: '2026-12-09',
          payload: { reach: 1900, views: 11818 },
          synced_at: '2026-12-09T12:00:00Z',
        },
      ],
      defaultPeriod: '90d',
    }),
  );
  assert.ok(html.includes('30 dias'));
  assert.ok(html.includes('90 dias'));
  assert.ok(html.includes('6 meses'));
  assert.ok(html.includes('12 meses'));
  assert.ok(html.includes('Soma dos blocos mensais'));
});

test('Instagram mapping: reach->organicReach, views!=reach, interactions!=leads, and 30 calendar days fit in 1 chunk', async () => {
  const chunks = splitDateRangeIntoChunks('2026-11-10', '2026-12-09', 30);
  assert.equal(chunks.length, 1);
  assert.deepEqual(chunks[0], { startIso: '2026-11-10', endIso: '2026-12-09' });

  const igOut = await fetchProviderSyncMetrics({
    provider: 'instagram',
    accountRef: { ig_user_id: '17841440324218298' },
    accessToken: 'tok',
    startIso: '2026-11-10',
    endIso: '2026-12-09',
    env: () => undefined,
    fetchFn: async (url) => {
      const u = String(url);
      if (u.includes('fields=followers_count')) {
        return new Response(JSON.stringify({ followers_count: 366, media_count: 19 }), { status: 200 });
      }
      if (u.includes('metric=reach,views')) {
        return new Response(
          JSON.stringify({
            data: [
              { name: 'reach', total_value: { value: 1912 } },
              { name: 'views', total_value: { value: 11829 } },
              { name: 'total_interactions', total_value: { value: 394 } },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ data: [] }), { status: 200 });
    },
  });

  assert.equal(igOut.leads, 0);
  assert.equal(igOut.reach, 1912);
  assert.equal(igOut.impressions, 1912);
  assert.equal(igOut.detail?.views, 11829);
  assert.equal(igOut.detail?.total_interactions, 394);

  const totals = computeSyncedBrandResultsTotals(
    [
      igOut,
      {
        provider: 'meta_ads',
        channelName: 'Meta Ads',
        origin: 'paid',
        impressions: 1235,
        clicks: 80,
        leads: 12,
        investment: 31.3,
        reach: 906,
        conversionRate: 15,
        timeline: [],
        hasChannelData: true,
      },
    ],
    [],
  );

  assert.equal(totals.organicReach, 1912);
  assert.equal(totals.qualifiedLeads, 12);
  assert.equal(totals.paidInvestment, 31.3);
});

test('Graph pagination follows paging.next for /me/adaccounts, /me/accounts, and /media', async () => {
  const adAccounts = await fetchProviderAccounts({
    provider: 'meta_ads',
    accessToken: 'tok',
    env: () => undefined,
    fetchFn: async (url) => {
      const u = String(url);
      if (u.includes('cursor=p2')) {
        return new Response(JSON.stringify({ data: [{ id: 'act_2', name: 'Conta 2' }] }), {
          status: 200,
        });
      }
      return new Response(
        JSON.stringify({
          data: [{ id: 'act_1', name: 'Conta 1' }],
          paging: { next: 'https://graph.facebook.com/v27.0/me/adaccounts?cursor=p2' },
        }),
        { status: 200 },
      );
    },
  });
  assert.deepEqual(adAccounts, [
    { id: 'act_1', name: 'Conta 1' },
    { id: 'act_2', name: 'Conta 2' },
  ]);

  const mediaItems = await fetchInstagramMediaItems({
    accountId: 'ig-1',
    accessToken: 'tok',
    fetchFn: async (url) => {
      const u = String(url);
      if (u.includes('/media?') && u.includes('cursor=m2')) {
        return new Response(JSON.stringify({ data: [{ id: 'media-2', media_type: 'REELS' }] }), {
          status: 200,
        });
      }
      if (u.includes('/media?')) {
        return new Response(
          JSON.stringify({
            data: [{ id: 'media-1', media_type: 'IMAGE' }],
            paging: { next: 'https://graph.facebook.com/v27.0/ig-1/media?cursor=m2' },
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({ data: [{ name: 'reach', values: [{ value: 55 }] }] }),
        { status: 200 },
      );
    },
  });
  assert.equal(mediaItems.length, 2);
  assert.equal(mediaItems[0]?.metrics.reach, 55);
});

test('aggregateIntegrationHistory deduplicates overlapping blocks without double counting', () => {
  const res = aggregateIntegrationHistory({
    period: '30d',
    nowIso: '2026-12-09',
    metricsRows: [
      {
        id: 'full-30',
        brand_id: 'b',
        provider: 'instagram',
        period_start: '2026-11-10',
        period_end: '2026-12-09',
        payload: { reach: 1912, views: 11829 },
        synced_at: '2026-12-09T12:00:00Z',
      },
      {
        id: 'overlap-29',
        brand_id: 'b',
        provider: 'instagram',
        period_start: '2026-11-11',
        period_end: '2026-12-09',
        payload: { reach: 1900, views: 11587 },
        synced_at: '2026-12-09T11:00:00Z',
      },
    ],
  });

  assert.equal(res.instagram.reach, 1912);
  assert.equal(res.instagram.views, 11829);
});

test('isAuthHttpFailure rejects code 100 / 2-year limit and detects 401/190/session subcodes', () => {
  const twoYearErr = JSON.stringify({
    error: {
      message: 'since param is not valid. Metrics data is available for the last 2 years',
      type: 'OAuthException',
      code: 100,
    },
  });
  assert.equal(isAuthHttpFailure(400, twoYearErr), false);
  assert.equal(isAuthHttpFailure(401, '{}'), true);
  assert.equal(isAuthHttpFailure(400, JSON.stringify({ error: { code: 190 } })), true);
  assert.equal(isAuthHttpFailure(400, JSON.stringify({ error: { error_subcode: 463 } })), true);
});

test('computeSyncedBrandResultsTotals ignores preserved Instagram impressions and uses fallback reach', () => {
  const totals = computeSyncedBrandResultsTotals(
    [],
    [
      { channel: 'Instagram Insights', origin: 'organic', impressions: 11829, leads: 384 },
      { channel: 'Blog', origin: 'organic', impressions: 500, leads: 10 },
    ],
    1912,
  );
  assert.equal(totals.organicReach, 2412);
  assert.equal(totals.qualifiedLeads, 10);
});

test('normalizeBrandResultsTimeline prevents NaN on legacy {leads, reach} timeline points', () => {
  const normalized = normalizeBrandResultsTimeline([
    { label: '08/12', leads: 4, reach: 300, investment: 25 },
  ]);
  assert.deepEqual(normalized, [
    {
      label: '08/12',
      currentLeads: 4,
      previousLeads: 0,
      organicReach: 300,
      paidReach: 0,
      investment: 25,
    },
  ]);
});

test('fetchInstagramDailyTotalValues queries 1-day metric_type=total_value and keeps missing as null', async () => {
  const entries = await fetchInstagramDailyTotalValues({
    accountId: 'ig-1',
    accessToken: 'tok',
    dateIso: '2026-12-06',
    fetchFn: async (url) => {
      const u = String(url);
      assert.ok(u.includes('metric_type=total_value'));
      return new Response(
        JSON.stringify({
          data: [
            { name: 'views', total_value: { value: 1522 } },
            { name: 'likes', total_value: { value: 34 } },
          ],
        }),
        { status: 200 },
      );
    },
  });
  const byMetric = new Map(entries.map((e) => [e.metric, e.value]));
  assert.equal(byMetric.get('views'), 1522);
  assert.equal(byMetric.get('likes'), 34);
  assert.equal(byMetric.get('reposts'), null);
});

test('aggregateIntegrationHistory suppresses delta when previous < 10 and aggregates breakdowns across blocks', () => {
  const res = aggregateIntegrationHistory({
    period: '90d',
    nowIso: '2026-12-09',
    dailyRows: [
      { id: '1', brand_id: 'b', provider: 'meta_ads', metric: 'spend', date: '2026-12-01', value: 100, breakdown_key: null },
      { id: '2', brand_id: 'b', provider: 'meta_ads', metric: 'spend', date: '2026-08-01', value: 2, breakdown_key: null },
      { id: '3', brand_id: 'b', provider: 'meta_ads', metric: 'reach', date: '2026-12-01', value: 1043, breakdown_key: null },
    ],
    metricsRows: [
      {
        id: 'ads-1',
        brand_id: 'b',
        provider: 'meta_ads',
        period_start: '2026-11-10',
        period_end: '2026-12-09',
        payload: { reach: 906, spend: 31.3 },
        synced_at: '2026-12-09T12:00:00Z',
      },
      {
        id: 'ig-1',
        brand_id: 'b',
        provider: 'instagram',
        period_start: '2026-11-10',
        period_end: '2026-12-09',
        payload: {
          reach: 1912,
          breakdowns: {
            follow_type: { FOLLOWER: 7000, NON_FOLLOWER: 4000 },
            media_product_type: { POST: 1500, REEL: 200, STORY: 7000, AD: 1000 },
          },
        },
        synced_at: '2026-12-09T12:00:00Z',
      },
      {
        id: 'ig-2',
        brand_id: 'b',
        provider: 'instagram',
        period_start: '2026-10-11',
        period_end: '2026-11-09',
        payload: {
          reach: 542,
          breakdowns: {
            follow_type: { FOLLOWER: 605, NON_FOLLOWER: 213 },
            media_product_type: { POST: 413, REEL: 0, STORY: 611, AD: 277 },
          },
        },
        synced_at: '2026-12-09T12:00:00Z',
      },
    ],
  });

  // previous spend = 2 (< 10) -> delta null (sem +4900%)
  assert.equal(res.metaAds.spendDelta, null);
  // Meta Ads period reach usa 906 (do bloco), não 1043 (soma diária)
  assert.equal(res.metaAds.reach, 906);
  // Breakdowns agregados entre os dois blocos do período de 90 dias
  assert.deepEqual(res.instagram.followType, { FOLLOWER: 7605, NON_FOLLOWER: 4213 });
  assert.deepEqual(res.instagram.mediaProductType, {
    POST: 1913,
    REEL: 200,
    STORY: 7611,
    AD: 1277,
  });
});

test('deltas suppress <5% previous, incomplete coverage, and 0 while keeping real 30d/90d growth', () => {
  // 6m: views 68.080 vs 59 (< 5%) -> null
  const res6m = aggregateIntegrationHistory({
    period: '6m',
    nowIso: '2026-12-09',
    dailyRows: [
      { id: 'ig-jul', brand_id: 'b', provider: 'instagram', metric: 'reach', date: '2026-07-15', value: 3976, breakdown_key: null },
      { id: 'ig-dec', brand_id: 'b', provider: 'instagram', metric: 'reach', date: '2026-12-05', value: 1987, breakdown_key: null },
    ],
    metricsRows: [
      {
        id: 'curr',
        brand_id: 'b',
        provider: 'instagram',
        period_start: '2026-06-13',
        period_end: '2026-12-09',
        payload: { reach: 6000, views: 68080, total_interactions: 1200 },
        synced_at: '2026-12-09T12:00:00Z',
      },
      {
        id: 'prev',
        brand_id: 'b',
        provider: 'instagram',
        period_start: '2025-12-15',
        period_end: '2026-06-12',
        payload: { reach: 6, views: 59, total_interactions: 2 },
        synced_at: '2026-12-09T12:00:00Z',
      },
    ],
  });
  assert.equal(res6m.instagram.viewsDelta, null);
  assert.equal(res6m.instagram.reachDelta, null);
  assert.equal(res6m.chartLabelMode, 'monthly');
  assert.deepEqual(
    res6m.chartPoints.map((p) => p.label),
    ['jul/26', 'dez/26'],
  );

  // 30d: 1.912 vs 530 (+260.8%) com cobertura completa
  const res30d = aggregateIntegrationHistory({
    period: '30d',
    nowIso: '2026-12-09',
    dailyRows: [
      { id: 'd-old', brand_id: 'b', provider: 'instagram', metric: 'reach', date: '2026-10-01', value: 20, breakdown_key: null },
    ],
    metricsRows: [
      {
        id: 'c30',
        brand_id: 'b',
        provider: 'instagram',
        period_start: '2026-11-10',
        period_end: '2026-12-09',
        payload: { reach: 1912, views: 11829, total_interactions: 394 },
        synced_at: '2026-12-09T12:00:00Z',
      },
      {
        id: 'p30',
        brand_id: 'b',
        provider: 'instagram',
        period_start: '2026-10-11',
        period_end: '2026-11-09',
        payload: { reach: 530, views: 2420, total_interactions: 133 },
        synced_at: '2026-12-09T12:00:00Z',
      },
    ],
  });
  assert.equal(res30d.instagram.reachDelta, 260.8);
  assert.equal(res30d.instagram.viewsDelta, 388.8);
});

test('PerformanceChart never emits NaN in SVG attributes even with undefined legacy fields', () => {
  const html = renderToStaticMarkup(
    React.createElement(PerformanceChart, {
      data: [
        { label: '12-03', currentLeads: undefined as unknown as number, previousLeads: undefined as unknown as number, organicReach: 100, paidReach: 0, investment: 0 },
        { label: '12-04', currentLeads: 2, previousLeads: 0, organicReach: 200, paidReach: 50, investment: 10 },
      ],
      metric: 'leads',
      showComparison: true,
    }),
  );
  assert.equal(html.includes('NaN'), false);
});

test('buildInstagramDailySyncPlan advances backwards even when block backfill is complete and pickDeterministicLatestInstagramReach picks 1912', () => {
  const plan = buildInstagramDailySyncPlan({
    endIso: '2026-12-09',
    dailyOldestSynced: '2026-12-09',
    maxHistoryDays: 90,
  });
  assert.deepEqual(plan.recentDates, ['2026-12-09', '2026-12-08', '2026-12-07']);
  assert.equal(plan.backfillDates[0], '2026-12-08');
  assert.equal(plan.backfillDates[plan.backfillDates.length - 1], '2026-09-11');
  assert.equal(plan.earliestDailyIso, '2026-09-11');

  const picked = pickDeterministicLatestInstagramReach([
    {
      period_start: '2026-11-11',
      period_end: '2026-12-09',
      synced_at: '2026-12-09T12:48:00Z',
      payload: { reach: 1900 },
    },
    {
      period_start: '2026-11-10',
      period_end: '2026-12-09',
      synced_at: '2026-12-09T13:15:50Z',
      payload: { reach: 1912 },
    },
  ]);
  assert.equal(picked, 1912);
});

interface MockDailyRow {
  id: string;
  brand_id: string;
  provider: string;
  metric: string;
  date: string;
  value: number | null;
  breakdown_key: string | null;
}

function matchesOrFilter(row: MockDailyRow, orFilter: string): boolean {
  const clauses = orFilter.split(/,(?=and\()/);
  return clauses.some((clause) => {
    const providerMatch = clause.match(/provider\.eq\.([a-z0-9_]+)/);
    if (!providerMatch || row.provider !== providerMatch[1]) return false;
    const eqMetric = clause.match(/metric\.eq\.([a-z0-9_]+)/);
    if (eqMetric) return row.metric === eqMetric[1];
    const inMetric = clause.match(/metric\.in\.\(([^)]+)\)/);
    if (inMetric) {
      const allowed = inMetric[1].split(',');
      return allowed.includes(row.metric);
    }
    return false;
  });
}

function createMockDailySupabase(rows: MockDailyRow[]) {
  const calls: Array<{ filter: string; orders: Array<{ col: string; ascending: boolean }>; from: number; to: number }> = [];

  const client: DailySupabaseClientLike = {
    from() {
      return {
        select() {
          return {
            eq(_col, brandId) {
              return {
                or(filter) {
                  const orders: Array<{ col: string; ascending: boolean }> = [];
                  const builder = {
                    order(col: string, opts: { ascending: boolean }) {
                      orders.push({ col, ascending: opts.ascending });
                      return builder;
                    },
                    async range(from: number, to: number) {
                      calls.push({ filter, orders: [...orders], from, to });
                      const filtered = rows
                        .filter((r) => r.brand_id === brandId && matchesOrFilter(r, filter))
                        .slice()
                        .sort((a, b) => {
                          for (const o of orders) {
                            const va = String((a as unknown as Record<string, unknown>)[o.col] ?? '');
                            const vb = String((b as unknown as Record<string, unknown>)[o.col] ?? '');
                            const cmp = o.ascending ? va.localeCompare(vb) : vb.localeCompare(va);
                            if (cmp !== 0) return cmp;
                          }
                          return 0;
                        });
                      // Simula o teto PostgREST PGRST_DB_MAX_ROWS=1000 por chamada
                      const cappedEnd = Math.min(to, from + 999);
                      return {
                        data: filtered.slice(from, cappedEnd + 1),
                        error: null,
                      };
                    },
                  };
                  return builder;
                },
              };
            },
          };
        },
      };
    },
  };

  return { client, calls };
}

test('fetchAllBrandDailyRows paginates past PostgREST 1000-row cap, covers 37+ months, and excludes follower_count', async () => {
  const brandId = 'brand-1';
  const dataset: MockDailyRow[] = [];
  const startMs = Date.parse('2024-03-01T00:00:00Z');

  // 1000 dias (~33 meses até dez/2026) x 2 métricas + follower_count (não usado) = 3000 linhas
  for (let d = 0; d < 1015; d += 1) {
    const date = new Date(startMs + d * 86400000).toISOString().slice(0, 10);
    dataset.push({
      id: `id-ig-reach-${String(d).padStart(4, '0')}`,
      brand_id: brandId,
      provider: 'instagram',
      metric: 'reach',
      date,
      value: 100 + d,
      breakdown_key: null,
    });
    dataset.push({
      id: `id-meta-leads-${String(d).padStart(4, '0')}`,
      brand_id: brandId,
      provider: 'meta_ads',
      metric: 'leads',
      date,
      value: 2,
      breakdown_key: null,
    });
    dataset.push({
      id: `id-ig-followers-${String(d).padStart(4, '0')}`,
      brand_id: brandId,
      provider: 'instagram',
      metric: 'follower_count',
      date,
      value: 5000 + d,
      breakdown_key: null,
    });
  }

  const { client, calls } = createMockDailySupabase(dataset);
  const result = await fetchAllBrandDailyRows(client, brandId);

  assert.equal(result.length, 2030);
  assert.equal(result.some((r) => r.metric === 'follower_count'), false);
  assert.equal(result[0]?.date, '2024-03-01');
  assert.equal(result[result.length - 1]?.date, '2026-12-10');
  assert.equal(calls.length, 3);
  assert.equal(calls[0]?.from, 0);
  assert.equal(calls[0]?.to, 999);
  assert.equal(calls[1]?.from, 1000);
  assert.equal(calls[1]?.to, 1999);
  assert.equal(calls[2]?.from, 2000);
  assert.equal(calls[2]?.to, 2999);
  assert.equal(calls[0]?.filter, PORTAL_DAILY_METRICS_FILTER);
  assert.deepEqual(calls[0]?.orders, [
    { col: 'date', ascending: true },
    { col: 'id', ascending: true },
  ]);
});

test('fetchSyncTimelineDailyRows (integrations-sync) paginates past 1000 rows and keeps only timeline metrics', async () => {
  const brandId = 'brand-sync';
  const dataset: MockDailyRow[] = [];
  const startMs = Date.parse('2024-03-01T00:00:00Z');

  for (let d = 0; d < 950; d += 1) {
    const date = new Date(startMs + d * 86400000).toISOString().slice(0, 10);
    dataset.push({
      id: `s-ig-reach-${String(d).padStart(4, '0')}`,
      brand_id: brandId,
      provider: 'instagram',
      metric: 'reach',
      date,
      value: 50,
      breakdown_key: null,
    });
    dataset.push({
      id: `s-meta-spend-${String(d).padStart(4, '0')}`,
      brand_id: brandId,
      provider: 'meta_ads',
      metric: 'spend',
      date,
      value: 10,
      breakdown_key: null,
    });
    // Métricas que não entram no timeline mensal do portal_brand_results:
    dataset.push({
      id: `s-ig-views-${String(d).padStart(4, '0')}`,
      brand_id: brandId,
      provider: 'instagram',
      metric: 'views',
      date,
      value: 999,
      breakdown_key: null,
    });
    dataset.push({
      id: `s-ig-followers-${String(d).padStart(4, '0')}`,
      brand_id: brandId,
      provider: 'instagram',
      metric: 'follower_count',
      date,
      value: 3000,
      breakdown_key: null,
    });
  }

  const { client, calls } = createMockDailySupabase(dataset);
  const result = await fetchSyncTimelineDailyRows(client, brandId);

  assert.equal(result.length, 1900);
  assert.equal(result.some((r) => r.metric === 'views' || r.metric === 'follower_count'), false);
  assert.equal(result[0]?.date, '2024-03-01');
  assert.equal(result[result.length - 1]?.date, '2026-10-06');
  assert.equal(calls.length, 2);
  assert.equal(calls[0]?.from, 0);
  assert.equal(calls[0]?.to, 999);
  assert.equal(calls[1]?.from, 1000);
  assert.equal(calls[1]?.to, 1999);
});

test('resolveInstagramPaidReachShare uses Instagram reach breakdown AD, falls back to Meta Ads instagram_reach, and never uses views AD', () => {
  // 1) Usa reach_breakdowns.media_product_type.AD do Instagram, ignorando views AD (1277)
  const fromIg = resolveInstagramPaidReachShare({
    igDetail: {
      reach: 1912,
      breakdowns: { media_product_type: { AD: 1277, POST: 1915 } }, // views!
      reach_breakdowns: { media_product_type: { AD: 640, POST: 1300 } }, // reach!
    },
    metaAdsDetail: { reach: 906, instagram_reach: 510 },
  });
  assert.deepEqual(fromIg, { value: 640, source: 'instagram' });

  // 2) Se reach_breakdowns não existir, cai para Meta Ads instagram_reach (nunca views AD 1277 nem Meta Ads total 906)
  const fromMeta = resolveInstagramPaidReachShare({
    igDetail: {
      reach: 1912,
      breakdowns: { media_product_type: { AD: 1277 } },
      reach_breakdowns: { media_product_type: null },
    },
    metaAdsDetail: { reach: 906, instagram_reach: 510 },
  });
  assert.deepEqual(fromMeta, { value: 510, source: 'meta_ads_instagram' });

  // 3) Sem nenhuma fonte válida: retorna null (nunca 0 inventado e nunca usa views AD)
  const none = resolveInstagramPaidReachShare({
    igDetail: { reach: 1912, breakdowns: { media_product_type: { AD: 1277 } } },
    metaAdsDetail: { reach: 906, instagram_reach: null },
  });
  assert.equal(none, null);
});

test('aggregateIntegrationHistory and IntegrationMetricsSummary render Alcance total, inclui anúncios, and dos quais via anúncios without altering total', () => {
  const aggregated = aggregateIntegrationHistory({
    period: '30d',
    nowIso: '2026-12-09',
    metricsRows: [
      {
        id: 'ig-1',
        brand_id: 'b1',
        provider: 'instagram',
        period_start: '2026-11-10',
        period_end: '2026-12-09',
        synced_at: '2026-12-09T13:15:50Z',
        payload: {
          reach: 1912,
          views: 11830,
          breakdowns: { media_product_type: { AD: 1277, POST: 1915 } },
          reach_breakdowns: { media_product_type: { AD: 640 } },
        },
      },
      {
        id: 'meta-1',
        brand_id: 'b1',
        provider: 'meta_ads',
        period_start: '2026-11-10',
        period_end: '2026-12-09',
        synced_at: '2026-12-09T13:15:50Z',
        payload: {
          reach: 906,
          instagram_reach: 510,
          spend: 1500,
          leads: 20,
        },
      },
    ],
  });

  // Total permanece exatamente 1912 (nunca somado com Meta Ads 906 nem com AD 640)
  assert.equal(aggregated.instagram.reach, 1912);
  assert.equal(aggregated.instagram.paidReach, 640);
  assert.equal(aggregated.instagram.paidReachSource, 'instagram');
  assert.equal(aggregated.instagram.paidReachIsBlockSum, false);

  const html = renderToStaticMarkup(
    React.createElement(IntegrationMetricsSummary, {
      nowIso: '2026-12-09T12:00:00Z',
      metrics: [
        {
          id: 'ig-1',
          brand_id: 'b1',
          provider: 'instagram',
          period_start: '2026-11-10',
          period_end: '2026-12-09',
          synced_at: '2026-12-09T13:15:50Z',
          payload: {
            reach: 1912,
            breakdowns: { media_product_type: { AD: 1277 } },
            reach_breakdowns: { media_product_type: { AD: 640 } },
          },
        },
      ],
    }),
  );
  assert.ok(html.includes('Alcance total'));
  assert.ok(html.includes('inclui anúncios'));
  assert.ok(html.includes('dos quais via anúncios: 640'));
  assert.ok(!html.includes('dos quais via anúncios: 1.277'));

  const kpiHtml = renderToStaticMarkup(
    React.createElement(MetricSummary, {
      label: 'Alcance total',
      value: '1.912',
      caption: 'Inclui anúncios',
      subline: 'dos quais via anúncios: 510 · fonte: Meta Ads · Instagram',
    }),
  );
  assert.ok(kpiHtml.includes('Alcance total'));
  assert.ok(kpiHtml.includes('Inclui anúncios'));
  assert.ok(kpiHtml.includes('dos quais via anúncios: 510'));

  const normalized = normalizeBrandResultsKpis({
    organicReach: { value: 1912, delta: 4, paidReach: 640, paidReachSource: 'instagram' },
  });
  assert.equal(normalized.organicReach.value, 1912);
  assert.equal(normalized.organicReach.paidReach, 640);
  assert.equal(normalized.organicReach.paidReachSource, 'instagram');
});

test('aggregateIntegrationHistory hides paidReach on 90d/6m/12m when only recent 30d block has reach_breakdowns, and never repeats 749', () => {
  const metricsRows = [
    {
      id: 'ig-recent',
      brand_id: 'b1',
      provider: 'instagram' as const,
      period_start: '2026-11-10',
      period_end: '2026-12-09',
      synced_at: '2026-12-09T13:54:56Z',
      payload: {
        reach: 1912,
        reach_breakdowns: { media_product_type: { AD: 749, POST: 493 } },
      },
    },
    {
      id: 'ig-prev-1',
      brand_id: 'b1',
      provider: 'instagram' as const,
      period_start: '2026-10-11',
      period_end: '2026-11-09',
      synced_at: '2026-12-09T13:00:00Z',
      payload: {
        reach: 1500, // ativo, mas sem reach_breakdowns!
      },
    },
    {
      id: 'meta-recent',
      brand_id: 'b1',
      provider: 'meta_ads' as const,
      period_start: '2026-11-10',
      period_end: '2026-12-09',
      synced_at: '2026-12-09T13:54:56Z',
      payload: {
        reach: 906,
        instagram_reach: 733, // só 30d, não cobre 90d/6m/12m!
      },
    },
  ];

  // Em 30d funciona normalmente (749)
  const r30 = aggregateIntegrationHistory({ period: '30d', nowIso: '2026-12-09', metricsRows });
  assert.equal(r30.instagram.paidReach, 749);
  assert.equal(r30.instagram.paidReachSource, 'instagram');

  // Em 90d, 6m e 12m NÃO pode repetir 749 nem cair para 733 de 30d
  for (const period of ['90d', '6m', '12m'] as const) {
    const r = aggregateIntegrationHistory({ period, nowIso: '2026-12-09', metricsRows });
    assert.equal(r.instagram.paidReach, null, `expected null paidReach for ${period}`);
    assert.equal(r.instagram.paidReachSource, null);
  }

  const html90 = renderToStaticMarkup(
    React.createElement(IntegrationMetricsSummary, {
      metrics: metricsRows,
      defaultPeriod: '90d',
    }),
  );
  assert.ok(!html90.includes('dos quais via anúncios'));
});

test('aggregateIntegrationHistory sums AD across fully covered non-overlapping blocks, treats reach=0 blocks as AD=0, and marks block sum', () => {
  const metricsRows = [
    {
      id: 'ig-1',
      brand_id: 'b1',
      provider: 'instagram' as const,
      period_start: '2026-11-10',
      period_end: '2026-12-09',
      synced_at: '2026-12-09T13:54:56Z',
      payload: { reach: 1912, reach_breakdowns: { media_product_type: { AD: 749 } } },
    },
    {
      id: 'ig-2',
      brand_id: 'b1',
      provider: 'instagram' as const,
      period_start: '2026-10-11',
      period_end: '2026-11-09',
      synced_at: '2026-12-09T13:54:56Z',
      payload: { reach: 1200, reach_breakdowns: { media_product_type: { AD: 310 } } },
    },
    {
      id: 'ig-3-zero',
      brand_id: 'b1',
      provider: 'instagram' as const,
      period_start: '2026-09-11',
      period_end: '2026-10-10',
      synced_at: '2026-12-09T13:54:56Z',
      payload: { reach: 0 }, // sem atividade e sem reach_breakdowns -> conta como AD 0
    },
  ];

  const r90 = aggregateIntegrationHistory({ period: '90d', nowIso: '2026-12-09', metricsRows });
  assert.equal(r90.instagram.paidReach, 1059);
  assert.equal(r90.instagram.paidReachSource, 'instagram');
  assert.equal(r90.instagram.paidReachIsBlockSum, true);

  const html = renderToStaticMarkup(
    React.createElement(IntegrationMetricsSummary, {
      metrics: metricsRows,
      defaultPeriod: '90d',
    }),
  );
  assert.ok(html.includes('dos quais via anúncios: 1.059 (soma dos blocos)'));
});

test('aggregateIntegrationHistory uses Meta Ads instagram_reach fallback only when covering full period', () => {
  const fullMetaRows = [
    {
      id: 'ig-1',
      brand_id: 'b1',
      provider: 'instagram' as const,
      period_start: '2026-11-10',
      period_end: '2026-12-09',
      synced_at: '2026-12-09T13:54:56Z',
      payload: { reach: 1912 }, // sem reach_breakdowns
    },
    {
      id: 'ig-2',
      brand_id: 'b1',
      provider: 'instagram' as const,
      period_start: '2026-10-11',
      period_end: '2026-11-09',
      synced_at: '2026-12-09T13:54:56Z',
      payload: { reach: 1200 },
    },
    {
      id: 'meta-full-90',
      brand_id: 'b1',
      provider: 'meta_ads' as const,
      period_start: '2026-09-11',
      period_end: '2026-12-09',
      synced_at: '2026-12-09T13:54:56Z',
      payload: { reach: 2400, instagram_reach: 1120 },
    },
  ];

  const r90 = aggregateIntegrationHistory({ period: '90d', nowIso: '2026-12-09', metricsRows: fullMetaRows });
  assert.equal(r90.instagram.paidReach, 1120);
  assert.equal(r90.instagram.paidReachSource, 'meta_ads_instagram');
});

test('backfillReachBreakdownsForBlocks advances even when block backfill status is complete and preserves existing payload', async () => {
  const updates: Array<{ id: string; nextPayload: Record<string, unknown> }> = [];
  const fetchedIds: string[] = [];

  const blocks = [
    {
      id: 'old-active',
      period_start: '2026-09-11',
      period_end: '2026-10-10',
      payload: { reach: 900, views: 5000, breakdowns: { media_product_type: { AD: 200 } } },
    },
    {
      id: 'recent-active',
      period_start: '2026-10-11',
      period_end: '2026-11-09',
      payload: { reach: 1500, views: 8000, breakdowns: { media_product_type: { AD: 999 } } },
    },
    {
      id: 'already-done',
      period_start: '2026-11-10',
      period_end: '2026-12-09',
      payload: { reach: 1912, reach_breakdowns: { media_product_type: { AD: 749 } } },
    },
    {
      id: 'zero-reach',
      period_start: '2025-01-01',
      period_end: '2025-01-30',
      payload: { reach: 0 },
    },
  ];

  const res = await backfillReachBreakdownsForBlocks({
    provider: 'instagram',
    blocks,
    prevBackfillState: { status: 'complete', daily_status: 'in_progress' },
    endIso: '2026-12-09',
    fetchBlockValue: async (b) => {
      fetchedIds.push(b.id);
      return b.id === 'recent-active' ? { AD: 410, POST: 800 } : { AD: 210, POST: 500 };
    },
    updateBlockPayload: async (id, nextPayload) => {
      updates.push({ id, nextPayload });
    },
  });

  // Prioriza mais recentes primeiro e ignora already-done / zero-reach
  assert.deepEqual(fetchedIds, ['recent-active', 'old-active']);
  assert.equal(res.updatedCount, 2);
  assert.equal(res.nextBackfillPatch.reach_breakdown_status, 'complete');
  assert.equal(res.nextBackfillPatch.reach_breakdown_oldest_done, '2026-09-11');

  // Preserva payload existente (reach, views, breakdowns de views intactos)
  assert.equal(updates[0]?.id, 'recent-active');
  assert.equal(updates[0]?.nextPayload.reach, 1500);
  assert.equal(updates[0]?.nextPayload.views, 8000);
  assert.deepEqual(updates[0]?.nextPayload.breakdowns, { media_product_type: { AD: 999 } });
  assert.deepEqual(updates[0]?.nextPayload.reach_breakdowns, {
    media_product_type: { AD: 410, POST: 800 },
  });
});

test('instagram sync fetches follower_demographics (gender, age, city, country) and renders audience infographic', async () => {
  const output = await fetchProviderSyncMetrics({
    provider: 'instagram',
    accountRef: { ig_user_id: '17841440324218298' },
    accessToken: 'tok',
    startIso: '2026-11-12',
    endIso: '2026-12-09',
    env: () => undefined,
    fetchFn: async (url) => {
      const u = String(url);
      if (u.includes('fields=followers_count')) {
        return new Response(JSON.stringify({ followers_count: 1500, media_count: 42 }), { status: 200 });
      }
      if (u.includes('metric=follower_demographics') && u.includes('breakdown=gender')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                name: 'follower_demographics',
                total_value: {
                  breakdowns: [
                    {
                      results: [
                        { dimension_values: ['F'], value: 900 },
                        { dimension_values: ['M'], value: 550 },
                        { dimension_values: ['U'], value: 50 },
                      ],
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (u.includes('metric=follower_demographics') && u.includes('breakdown=age')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                name: 'follower_demographics',
                total_value: {
                  breakdowns: [
                    {
                      results: [
                        { dimension_values: ['25-34'], value: 650 },
                        { dimension_values: ['18-24'], value: 350 },
                        { dimension_values: ['35-44'], value: 300 },
                      ],
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (u.includes('metric=follower_demographics') && u.includes('breakdown=city')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                name: 'follower_demographics',
                total_value: {
                  breakdowns: [
                    {
                      results: [
                        { dimension_values: ['São Paulo, Brazil'], value: 600 },
                        { dimension_values: ['Rio de Janeiro, Brazil'], value: 240 },
                      ],
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (u.includes('metric=follower_demographics') && u.includes('breakdown=country')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                name: 'follower_demographics',
                total_value: {
                  breakdowns: [
                    {
                      results: [
                        { dimension_values: ['BR'], value: 1420 },
                        { dimension_values: ['PT'], value: 80 },
                      ],
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (u.includes('metric=reach&period=day')) {
        return new Response(JSON.stringify({ data: [] }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          data: [{ name: 'reach', total_value: { value: 4200 } }],
        }),
        { status: 200 },
      );
    },
  });

  const audience = output.detail?.audience as {
    source: string;
    gender: { female: number; male: number; unknown: number; total: number };
    ageGroups: Array<{ key: string; value: number; percent: number }>;
    topCities: Array<{ key: string; value: number }>;
    topCountries: Array<{ key: string; value: number }>;
  };

  assert.equal(audience.source, 'instagram_followers');
  assert.deepEqual(audience.gender, { female: 900, male: 550, unknown: 50, total: 1500 });
  assert.equal(audience.ageGroups[0]?.key, '18-24');
  assert.equal(audience.ageGroups[1]?.key, '25-34');
  assert.equal(audience.topCities[0]?.key, 'São Paulo, Brazil');
  assert.equal(audience.topCountries[0]?.key, 'BR');

  const html = renderToStaticMarkup(
    React.createElement(IntegrationMetricsSummary, {
      nowIso: '2026-12-09T12:00:00Z',
      metrics: [
        {
          id: 'ig-aud-1',
          brand_id: 'b1',
          provider: 'instagram',
          period_start: '2026-11-10',
          period_end: '2026-12-09',
          synced_at: '2026-12-09T13:15:50Z',
          payload: output.detail ?? {},
        },
      ],
    }),
  );

  assert.ok(html.includes('Perfil do público'));
  assert.ok(html.includes('Mulheres'));
  assert.ok(html.includes('Homens'));
  assert.ok(html.includes('Predominante: 25-34'));
  assert.ok(html.includes('São Paulo, Brazil'));
  assert.ok(html.includes('BR'));
});
