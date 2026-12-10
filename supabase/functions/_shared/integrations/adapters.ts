import {
  GOOGLE_ADS_API_VERSION,
  META_GRAPH_API_VERSION,
  PROVIDER_REGISTRY,
  buildOAuthRedirectUri,
} from './providers.ts';
import type {
  DailyMetricEntry,
  EnvReader,
  FetchLike,
  IntegrationAccountRef,
  IntegrationAccountSummary,
  IntegrationProviderId,
  IntegrationSecretBundle,
  MediaItemEntry,
  SyncAdapterOutput,
} from './types.ts';

const SIXTY_DAYS_SECONDS = 60 * 24 * 60 * 60;

export class ProviderFriendlyError extends Error {
  readonly code: string;
  readonly isAuthError: boolean;

  constructor(message: string, code = 'provider_error', isAuthError = false) {
    super(message);
    this.name = 'ProviderFriendlyError';
    this.code = code;
    this.isAuthError = isAuthError;
  }
}

export function mapGoogleAdsErrorToFriendly(rawBodyText: string, status: number): ProviderFriendlyError {
  const upper = rawBodyText.toUpperCase();
  if (upper.includes('REQUESTED_METRICS_FOR_MANAGER')) {
    return new ProviderFriendlyError(
      'Esta é uma conta de administrador (MCC) e não tem métricas próprias. Use Trocar conta para escolher uma conta de cliente.',
      'requested_metrics_for_manager',
      false,
    );
  }
  if (upper.includes('CUSTOMER_NOT_ENABLED')) {
    return new ProviderFriendlyError(
      'Esta conta do Google Ads não está ativa.',
      'customer_not_enabled',
      false,
    );
  }
  if (
    upper.includes('DEVELOPER_TOKEN_NOT_APPROVED') ||
    upper.includes('DEVELOPER_TOKEN_PROHIBITED') ||
    upper.includes('ACCESS_LEVEL') ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('QUOTA')
  ) {
    return new ProviderFriendlyError(
      'A Eagle ainda está liberando o acesso ao Google Ads. Tente novamente em breve.',
      'developer_token_not_approved',
      false,
    );
  }
  if (upper.includes('USER_PERMISSION_DENIED')) {
    return new ProviderFriendlyError(
      'Esta conta do Google Ads não está habilitada para leitura. Verifique as permissões da conta.',
      'permission_denied',
      false,
    );
  }
  if (status === 401 || upper.includes('AUTHENTICATION_ERROR') || upper.includes('UNAUTHENTICATED')) {
    return new ProviderFriendlyError(
      'Reconecte sua conta do Google Ads para continuar atualizando os dados.',
      'auth_expired',
      true,
    );
  }
  return new ProviderFriendlyError(
    'Não foi possível atualizar os dados do Google Ads agora. Tente novamente em alguns minutos.',
    'google_ads_error',
    false,
  );
}

export function isAuthHttpFailure(status: number, rawText: string): boolean {
  if (status === 401) return true;
  if (/"code"\s*:\s*190\b/.test(rawText)) return true;
  if (/"error_subcode"\s*:\s*(458|459|460|463|467)\b/.test(rawText)) return true;
  return false;
}

function mapGenericProviderError(
  provider: IntegrationProviderId,
  status: number,
  rawText: string,
): ProviderFriendlyError {
  if (provider === 'google_ads') {
    return mapGoogleAdsErrorToFriendly(rawText, status);
  }
  if (isTwoYearLimitError(rawText)) {
    return new ProviderFriendlyError(
      'Histórico máximo de 2 anos atingido.',
      'two_year_limit',
      false,
    );
  }
  if (isAuthHttpFailure(status, rawText)) {
    return new ProviderFriendlyError(
      'Reconecte sua conta para continuar atualizando os dados.',
      'auth_expired',
      true,
    );
  }
  return new ProviderFriendlyError(
    'Não foi possível atualizar os dados desta conta agora. Tente novamente mais tarde.',
    'sync_failed',
    false,
  );
}

function computeExpiresAtIso(expiresIn?: number): string {
  const sec = expiresIn && Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : SIXTY_DAYS_SECONDS;
  return new Date(Date.now() + sec * 1000).toISOString();
}

export async function exchangeOAuthCode(params: {
  provider: IntegrationProviderId;
  code: string;
  codeVerifier: string;
  env: EnvReader;
  fetchFn?: FetchLike;
}): Promise<{ bundle: IntegrationSecretBundle; scopes: string[]; metaUserId?: string }> {
  const { provider, code, codeVerifier, env } = params;
  const fetchFn = params.fetchFn ?? fetch;
  const def = PROVIDER_REGISTRY[provider];
  const clientId = (env(def.clientIdEnvVar) ?? '').trim();
  const clientSecret = (env(def.clientSecretEnvVar) ?? '').trim();
  const redirectUri = buildOAuthRedirectUri(env);

  if (provider === 'google_ads' || provider === 'ga4') {
    const body = new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
      code_verifier: codeVerifier,
    });
    const res = await fetchFn(def.tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || typeof data.access_token !== 'string') {
      throw new ProviderFriendlyError('Não foi possível concluir a conexão com o Google.', 'oauth_exchange_failed');
    }

    const scopes =
      typeof data.scope === 'string'
        ? data.scope.split(/\s+/).filter(Boolean)
        : [...def.scopes];

    return {
      scopes,
      bundle: {
        access_token: data.access_token,
        refresh_token: typeof data.refresh_token === 'string' ? data.refresh_token : undefined,
        token_type: typeof data.token_type === 'string' ? data.token_type : 'Bearer',
        expires_at: computeExpiresAtIso(
          typeof data.expires_in === 'number' ? data.expires_in : 3600,
        ),
      },
    };
  }

  // Meta Ads e Instagram (Facebook Login unificado)
  const shortQs = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    code,
    code_verifier: codeVerifier,
  });
  const shortRes = await fetchFn(`${def.tokenUrl}?${shortQs.toString()}`);
  const shortData = (await shortRes.json().catch(() => ({}))) as Record<string, unknown>;
  if (!shortRes.ok || typeof shortData.access_token !== 'string') {
    throw new ProviderFriendlyError('Não foi possível concluir a conexão com a Meta.', 'oauth_exchange_failed');
  }

  const longQs = new URLSearchParams({
    grant_type: 'fb_exchange_token',
    client_id: clientId,
    client_secret: clientSecret,
    fb_exchange_token: shortData.access_token,
  });
  const longRes = await fetchFn(
    `https://graph.facebook.com/${META_GRAPH_API_VERSION}/oauth/access_token?${longQs.toString()}`,
  );
  const longData = (await longRes.json().catch(() => ({}))) as Record<string, unknown>;
  const accessToken =
    longRes.ok && typeof longData.access_token === 'string'
      ? longData.access_token
      : shortData.access_token;
  const expiresIn =
    typeof longData.expires_in === 'number'
      ? longData.expires_in
      : typeof shortData.expires_in === 'number'
        ? shortData.expires_in
        : SIXTY_DAYS_SECONDS;

  let metaUserId: string | undefined;
  try {
    const meRes = await fetchFn(
      `https://graph.facebook.com/${META_GRAPH_API_VERSION}/me?fields=id&access_token=${encodeURIComponent(accessToken)}`,
    );
    const meData = (await meRes.json().catch(() => ({}))) as { id?: string };
    if (typeof meData.id === 'string') metaUserId = meData.id;
  } catch {
    // opcional
  }

  return {
    scopes: [...def.scopes],
    metaUserId,
    bundle: {
      access_token: accessToken,
      token_type: 'bearer',
      expires_at: computeExpiresAtIso(expiresIn),
    },
  };
}

export function buildGoogleAdsHeaders(
  accessToken: string,
  env: EnvReader,
  includeLoginCustomerId = true,
): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };
  const developerToken = (env('GOOGLE_ADS_DEVELOPER_TOKEN') ?? '').trim();
  if (developerToken) {
    headers['developer-token'] = developerToken;
  }
  if (includeLoginCustomerId) {
    const loginCustomerId = (env('GOOGLE_ADS_LOGIN_CUSTOMER_ID') ?? '').trim().replace(/-/g, '');
    if (loginCustomerId) {
      headers['login-customer-id'] = loginCustomerId;
    }
  }
  return headers;
}

async function fetchGoogleAdsWithMccFallback(params: {
  url: string;
  method?: 'GET' | 'POST';
  body?: string;
  accessToken: string;
  env: EnvReader;
  fetchFn: FetchLike;
}): Promise<{ res: Response; rawText: string }> {
  const headersWithMcc = buildGoogleAdsHeaders(params.accessToken, params.env, true);
  let res = await params.fetchFn(params.url, {
    method: params.method ?? 'GET',
    headers: headersWithMcc,
    ...(params.body !== undefined ? { body: params.body } : {}),
  });
  let rawText = await res.text();

  const hasMccHeader = Boolean(headersWithMcc['login-customer-id']);
  const upper = rawText.toUpperCase();
  const isPermissionFailure =
    res.status === 403 ||
    upper.includes('USER_PERMISSION_DENIED') ||
    upper.includes('PERMISSION_DENIED');

  if (!res.ok && hasMccHeader && isPermissionFailure) {
    const headersWithoutMcc = buildGoogleAdsHeaders(params.accessToken, params.env, false);
    res = await params.fetchFn(params.url, {
      method: params.method ?? 'GET',
      headers: headersWithoutMcc,
      ...(params.body !== undefined ? { body: params.body } : {}),
    });
    rawText = await res.text();
  }

  return { res, rawText };
}

export interface ProviderAccountsResult {
  accounts: IntegrationAccountSummary[];
  emptyMessage?: string;
}

export async function fetchProviderAccounts(params: {
  provider: IntegrationProviderId;
  accessToken: string;
  env: EnvReader;
  fetchFn?: FetchLike;
}): Promise<IntegrationAccountSummary[]> {
  const res = await fetchProviderAccountsWithMessage(params);
  return res.accounts;
}

export async function fetchProviderAccountsWithMessage(params: {
  provider: IntegrationProviderId;
  accessToken: string;
  env: EnvReader;
  fetchFn?: FetchLike;
}): Promise<ProviderAccountsResult> {
  const { provider, accessToken, env } = params;
  const fetchFn = params.fetchFn ?? fetch;

  if (provider === 'google_ads') {
    const { res: listRes, rawText } = await fetchGoogleAdsWithMccFallback({
      url: `https://googleads.googleapis.com/${GOOGLE_ADS_API_VERSION}/customers:listAccessibleCustomers`,
      accessToken,
      env,
      fetchFn,
    });
    if (!listRes.ok) {
      throw mapGoogleAdsErrorToFriendly(rawText, listRes.status);
    }
    const listData = JSON.parse(rawText) as { resourceNames?: string[] };
    const accountsById = new Map<string, IntegrationAccountSummary>();
    let managerName: string | null = null;
    const managerIdsToExpand = new Set<string>();

    const configuredMcc = (env('GOOGLE_ADS_LOGIN_CUSTOMER_ID') ?? '').trim().replace(/-/g, '');
    if (configuredMcc) {
      managerIdsToExpand.add(configuredMcc);
    }

    for (const resourceName of (listData.resourceNames ?? []).slice(0, 20)) {
      const customerId = resourceName.replace(/^customers\//, '').trim();
      if (!customerId) continue;

      try {
        const { res: searchRes, rawText: searchText } = await fetchGoogleAdsWithMccFallback({
          url: `https://googleads.googleapis.com/${GOOGLE_ADS_API_VERSION}/customers/${customerId}/googleAds:search`,
          method: 'POST',
          body: JSON.stringify({
            query:
              'SELECT customer.id, customer.descriptive_name, customer.manager, customer.status FROM customer LIMIT 1',
          }),
          accessToken,
          env,
          fetchFn,
        });

        if (!searchRes.ok) {
          // Contas com CUSTOMER_NOT_ENABLED ou sem acesso são ignoradas no seletor
          continue;
        }

        const searchData = JSON.parse(searchText) as {
          results?: Array<{
            customer?: {
              id?: string | number;
              descriptiveName?: string;
              descriptive_name?: string;
              manager?: boolean;
              status?: string;
            };
          }>;
        };

        const cust = searchData.results?.[0]?.customer;
        if (!cust) continue;

        const name = (cust.descriptiveName ?? cust.descriptive_name)?.trim() || `Conta ${customerId}`;
        const custStatus = String(cust.status ?? 'ENABLED').toUpperCase();

        if (cust.manager === true) {
          if (!managerName) managerName = name;
          managerIdsToExpand.add(customerId);
          continue;
        }

        if (custStatus === 'ENABLED') {
          accountsById.set(customerId, { id: customerId, name });
        }
      } catch {
        // Ignora conta inacessível
      }
    }

    // Expande contas clientes sob a(s) MCC(s) encontrada(s)
    for (const mccId of managerIdsToExpand) {
      try {
        const { res: ccRes, rawText: ccText } = await fetchGoogleAdsWithMccFallback({
          url: `https://googleads.googleapis.com/${GOOGLE_ADS_API_VERSION}/customers/${mccId}/googleAds:search`,
          method: 'POST',
          body: JSON.stringify({
            query:
              'SELECT customer_client.id, customer_client.descriptive_name, customer_client.manager, customer_client.status, customer_client.level FROM customer_client',
          }),
          accessToken,
          env,
          fetchFn,
        });
        if (!ccRes.ok) continue;

        const ccData = JSON.parse(ccText) as {
          results?: Array<{
            customerClient?: {
              id?: string | number;
              descriptiveName?: string;
              descriptive_name?: string;
              manager?: boolean;
              status?: string;
            };
            customer_client?: {
              id?: string | number;
              descriptiveName?: string;
              descriptive_name?: string;
              manager?: boolean;
              status?: string;
            };
          }>;
        };

        for (const row of ccData.results ?? []) {
          const cc = row.customerClient ?? row.customer_client;
          if (!cc || cc.id === undefined || cc.id === null) continue;
          const ccId = String(cc.id).trim();
          const ccStatus = String(cc.status ?? '').toUpperCase();
          if (!ccId || cc.manager === true || ccStatus !== 'ENABLED') continue;
          const ccName =
            (cc.descriptiveName ?? cc.descriptive_name)?.trim() || `Conta ${ccId}`;
          if (!accountsById.has(ccId)) {
            accountsById.set(ccId, { id: ccId, name: ccName });
          }
        }
      } catch {
        // Ignora falha ao expandir MCC
      }
    }

    const accounts = Array.from(accountsById.values());
    if (accounts.length === 0) {
      const emptyMessage = managerName
        ? `Nenhuma conta de anúncios ativa encontrada. A conta ${managerName} é uma conta de administrador (MCC); escolha ou vincule uma conta de cliente ativa.`
        : 'Nenhuma conta de anúncios ativa encontrada. Escolha ou vincule uma conta de cliente ativa.';
      return { accounts: [], emptyMessage };
    }
    return { accounts };
  }

  if (provider === 'ga4') {
    const res = await fetchFn(
      'https://analyticsadmin.googleapis.com/v1beta/accountSummaries',
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    const data = (await res.json().catch(() => ({}))) as {
      accountSummaries?: Array<{
        displayName?: string;
        propertySummaries?: Array<{ property?: string; displayName?: string }>;
      }>;
    };
    if (!res.ok) {
      throw mapGenericProviderError('ga4', res.status, JSON.stringify(data));
    }
    const accounts: IntegrationAccountSummary[] = [];
    for (const acc of data.accountSummaries ?? []) {
      for (const prop of acc.propertySummaries ?? []) {
        const propId = (prop.property ?? '').replace(/^properties\//, '').trim();
        if (!propId) continue;
        const propName = prop.displayName?.trim() || `Propriedade ${propId}`;
        const accName = acc.displayName?.trim();
        accounts.push({
          id: propId,
          name: accName ? `${accName} — ${propName}` : propName,
        });
      }
    }
    return { accounts };
  }

  if (provider === 'meta_ads') {
    const rawAccounts = await fetchGraphPaginated<{ id?: string; name?: string }>(
      `https://graph.facebook.com/${META_GRAPH_API_VERSION}/me/adaccounts?fields=id,name,account_status&limit=50&access_token=${encodeURIComponent(accessToken)}`,
      fetchFn,
      'meta_ads',
    );
    return {
      accounts: rawAccounts
        .filter((item): item is { id: string; name?: string } => typeof item.id === 'string')
        .map((item) => ({
          id: item.id,
          name: item.name?.trim() || item.id,
        })),
    };
  }

  // instagram via Facebook Login (/me/accounts -> instagram_business_account) com paginação
  const rawPages = await fetchGraphPaginated<{
    id?: string;
    name?: string;
    instagram_business_account?: { id?: string; username?: string };
  }>(
    `https://graph.facebook.com/${META_GRAPH_API_VERSION}/me/accounts?fields=id,name,instagram_business_account{id,username}&limit=50&access_token=${encodeURIComponent(accessToken)}`,
    fetchFn,
    'instagram',
  );

  const accounts: IntegrationAccountSummary[] = [];
  for (const page of rawPages) {
    const ig = page.instagram_business_account;
    if (!ig?.id) continue;
    const label = ig.username
      ? `@${ig.username}`
      : page.name?.trim() || `Instagram ${ig.id}`;
    accounts.push({
      id: String(ig.id),
      name: label,
      ...(ig.username ? { username: ig.username } : {}),
      ...(page.id ? { pageId: String(page.id) } : {}),
    });
  }
  return { accounts };
}

export function buildAccountRef(
  provider: IntegrationProviderId,
  account: IntegrationAccountSummary,
  env: EnvReader,
  existingRef?: IntegrationAccountRef,
): IntegrationAccountRef {
  const base: IntegrationAccountRef = {
    ...(existingRef?.meta_user_id ? { meta_user_id: existingRef.meta_user_id } : {}),
    display_name: account.name,
  };
  if (provider === 'google_ads') {
    const loginCustomerId = (env('GOOGLE_ADS_LOGIN_CUSTOMER_ID') ?? '').trim().replace(/-/g, '');
    return {
      ...base,
      customer_id: account.id,
      ...(loginCustomerId ? { login_customer_id: loginCustomerId } : {}),
    };
  }
  if (provider === 'ga4') {
    return { ...base, property_id: account.id };
  }
  if (provider === 'meta_ads') {
    return { ...base, ad_account_id: account.id };
  }
  return {
    ...base,
    ig_user_id: account.id,
    ...(account.username ? { username: account.username } : {}),
    ...(account.pageId ? { page_id: account.pageId } : {}),
  };
}

export interface CompanionIntegrationPlan {
  shouldPersist: boolean;
  status?: 'connected' | 'pending_account';
  accountRef?: IntegrationAccountRef;
  lastError?: string | null;
}

/**
 * Decide como atualizar o provedor irmão no Meta unificado sem estragar uma conexão existente.
 */
export function resolveCompanionMetaPlan(params: {
  isPrimary: boolean;
  provider: IntegrationProviderId;
  existing: { status: string; account_ref: IntegrationAccountRef } | null;
  accounts: IntegrationAccountSummary[];
  discoveryError: string | null;
  baseRef: IntegrationAccountRef;
  env: EnvReader;
}): CompanionIntegrationPlan {
  const { isPrimary, provider, existing, accounts, discoveryError, baseRef, env } = params;

  if (!isPrimary && (discoveryError !== null || accounts.length === 0)) {
    if (existing && (existing.status === 'connected' || existing.status === 'expired')) {
      return { shouldPersist: false };
    }
    return {
      shouldPersist: true,
      status: 'pending_account',
      accountRef: baseRef,
      lastError: discoveryError,
    };
  }

  if (!isPrimary && existing?.status === 'connected') {
    const existingId = extractAccountIdFromRef(provider, existing.account_ref);
    const stillExists = existingId ? accounts.find((a) => a.id === existingId) : undefined;
    if (stillExists) {
      return {
        shouldPersist: true,
        status: 'connected',
        accountRef: buildAccountRef(provider, stillExists, env, {
          ...existing.account_ref,
          ...baseRef,
        }),
        lastError: null,
      };
    }
  }

  const single = accounts.length === 1 ? accounts[0]! : null;
  return {
    shouldPersist: true,
    status: single ? 'connected' : 'pending_account',
    accountRef: single ? buildAccountRef(provider, single, env, baseRef) : baseRef,
    lastError: discoveryError,
  };
}

export function extractAccountIdFromRef(
  provider: IntegrationProviderId,
  ref: IntegrationAccountRef,
): string | null {
  if (provider === 'google_ads') return ref.customer_id ?? null;
  if (provider === 'ga4') return ref.property_id ?? null;
  if (provider === 'meta_ads') return ref.ad_account_id ?? null;
  return ref.ig_user_id ?? null;
}

export async function revokeProviderAccess(
  provider: IntegrationProviderId,
  bundle: IntegrationSecretBundle,
  fetchFn: FetchLike = fetch,
): Promise<void> {
  try {
    if (provider === 'google_ads' || provider === 'ga4') {
      const tok = bundle.refresh_token || bundle.access_token;
      if (!tok) return;
      await fetchFn(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(tok)}`, {
        method: 'POST',
      });
      return;
    }
    if ((provider === 'meta_ads' || provider === 'instagram') && bundle.access_token) {
      await fetchFn(
        `https://graph.facebook.com/${META_GRAPH_API_VERSION}/me/permissions?access_token=${encodeURIComponent(bundle.access_token)}`,
        { method: 'DELETE' },
      );
    }
  } catch {
    // Falha de revogação remota nunca impede remoção local.
  }
}

function toNum(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Divide um intervalo ISO (YYYY-MM-DD) em blocos de no máximo `maxDays` dias
 * (padrão 29 dias para respeitar o limite de 30 dias / 2.592.000s da Meta Graph API).
 */
export function splitDateRangeIntoChunks(
  startIso: string,
  endIso: string,
  maxDays = 29,
): Array<{ startIso: string; endIso: string }> {
  const startMs = Date.parse(`${startIso}T00:00:00Z`);
  const endMs = Date.parse(`${endIso}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs > endMs) {
    return [{ startIso, endIso }];
  }

  const spanStepMs = Math.max(1, maxDays - 1) * DAY_MS;
  const chunks: Array<{ startIso: string; endIso: string }> = [];
  let cursor = startMs;

  while (cursor <= endMs) {
    const chunkEnd = Math.min(cursor + spanStepMs, endMs);
    chunks.push({
      startIso: new Date(cursor).toISOString().slice(0, 10),
      endIso: new Date(chunkEnd).toISOString().slice(0, 10),
    });
    cursor = chunkEnd + DAY_MS;
  }

  return chunks;
}

export function isChunkWithinLastDays(
  chunkStartIso: string,
  days = 30,
  nowMs = Date.now(),
): boolean {
  const startMs = Date.parse(`${chunkStartIso}T00:00:00Z`);
  if (!Number.isFinite(startMs)) return false;
  return nowMs - startMs <= days * DAY_MS;
}

export function isTwoYearLimitError(rawText: string): boolean {
  const lower = rawText.toLowerCase();
  return lower.includes('since param is not valid') || lower.includes('last 2 years');
}

/**
 * Constrói blocos de backfill de até 29 dias do mais recente para trás (até 2 anos),
 * retomando a partir de `oldestSyncedDate` quando em andamento.
 */
export function buildBackfillChunks(params: {
  endIso: string;
  oldestSyncedDate?: string | null;
  maxBlocksPerBatch?: number;
  maxHistoryDays?: number;
  chunkDays?: number;
}): Array<{ startIso: string; endIso: string }> {
  const maxBlocks = params.maxBlocksPerBatch ?? 4;
  const maxHistoryDays = params.maxHistoryDays ?? 730;
  const chunkDays = params.chunkDays ?? 29;

  const endMs = Date.parse(`${params.endIso}T00:00:00Z`);
  if (!Number.isFinite(endMs)) return [];

  const earliestAllowedMs = endMs - maxHistoryDays * DAY_MS;
  let cursorEndMs = endMs;

  if (params.oldestSyncedDate) {
    const oldestMs = Date.parse(`${params.oldestSyncedDate}T00:00:00Z`);
    if (Number.isFinite(oldestMs)) {
      cursorEndMs = oldestMs - DAY_MS;
    }
  }

  const out: Array<{ startIso: string; endIso: string }> = [];
  const stepBackMs = (chunkDays - 1) * DAY_MS;

  while (out.length < maxBlocks && cursorEndMs >= earliestAllowedMs) {
    const chunkStartMs = Math.max(cursorEndMs - stepBackMs, earliestAllowedMs);
    out.push({
      startIso: new Date(chunkStartMs).toISOString().slice(0, 10),
      endIso: new Date(cursorEndMs).toISOString().slice(0, 10),
    });
    cursorEndMs = chunkStartMs - DAY_MS;
  }

  return out;
}

async function fetchGraphPaginated<T>(
  initialUrl: string,
  fetchFn: FetchLike,
  provider: IntegrationProviderId,
  maxPages = 10,
): Promise<T[]> {
  const items: T[] = [];
  let nextUrl: string | undefined = initialUrl;
  let page = 0;

  while (nextUrl && page < maxPages) {
    page += 1;
    const res = await fetchFn(nextUrl);
    const rawText = await res.text();
    if (!res.ok) {
      throw mapGenericProviderError(provider, res.status, rawText);
    }
    const json = JSON.parse(rawText) as {
      data?: T[];
      paging?: { next?: string };
    };
    if (Array.isArray(json.data)) {
      items.push(...json.data);
    }
    nextUrl = typeof json.paging?.next === 'string' && json.paging.next.length > 0
      ? json.paging.next
      : undefined;
  }

  return items;
}

export async function fetchInstagramMediaItems(params: {
  accountId: string;
  accessToken: string;
  fetchFn?: FetchLike;
  limit?: number;
  maxPages?: number;
}): Promise<MediaItemEntry[]> {
  const fetchFn = params.fetchFn ?? fetch;
  const limit = params.limit ?? 25;
  const maxPages = params.maxPages ?? 10;

  const rawMedia = await fetchGraphPaginated<{
    id?: string;
    media_type?: string;
    media_product_type?: string;
    timestamp?: string;
    caption?: string;
    permalink?: string;
    thumbnail_url?: string;
    media_url?: string;
  }>(
    `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${encodeURIComponent(params.accountId)}/media?fields=id,media_type,media_product_type,timestamp,caption,permalink,thumbnail_url,media_url&limit=${limit}&access_token=${encodeURIComponent(params.accessToken)}`,
    fetchFn,
    'instagram',
    maxPages,
  );

  const items: MediaItemEntry[] = [];
  for (const m of rawMedia) {
    if (!m.id) continue;
    const metrics: Record<string, number | null> = {
      reach: null,
      views: null,
      likes: null,
      comments: null,
      shares: null,
      saved: null,
      total_interactions: null,
    };

    try {
      const insRes = await fetchFn(
        `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${encodeURIComponent(m.id)}/insights?metric=reach,views,likes,comments,shares,saved,total_interactions&access_token=${encodeURIComponent(params.accessToken)}`,
      );
      const insText = await insRes.text();
      if (!insRes.ok) {
        if (isAuthHttpFailure(insRes.status, insText)) {
          throw mapGenericProviderError('instagram', insRes.status, insText);
        }
        console.warn('[integrations][instagram] media insights unavailable for', m.id, insRes.status);
      } else {
        const insJson = JSON.parse(insText) as {
          data?: Array<{ name?: string; values?: Array<{ value?: number }> }>;
        };
        for (const row of insJson.data ?? []) {
          const val = row.values?.[0]?.value;
          if (row.name && typeof val === 'number') {
            metrics[row.name] = Math.round(val);
          }
        }
      }
    } catch (err) {
      if (err instanceof ProviderFriendlyError && err.isAuthError) {
        throw err;
      }
      console.warn('[integrations][instagram] media insights error for', m.id, err);
    }

    items.push({
      media_id: m.id,
      media_type: m.media_product_type ?? m.media_type ?? 'POST',
      published_at: m.timestamp ?? null,
      caption: m.caption ? m.caption.slice(0, 240) : null,
      permalink: m.permalink ?? null,
      thumbnail_url: m.thumbnail_url ?? m.media_url ?? null,
      metrics,
    });
  }

  return items;
}

export interface SyncedBrandTotals {
  qualifiedLeads: number;
  paidInvestment: number;
  organicReach: number;
  avgCpl: number;
}

/**
 * Calcula os totais consolidados de portal_brand_results:
 * - organicReach usa reach dos canais orgânicos sincronizados (Instagram: detail.reach total_value; GA4: totalUsers), nunca views.
 * - qualifiedLeads soma apenas fontes geradoras de leads (exclui Instagram orgânico).
 */
export const INSTAGRAM_DAILY_TOTAL_METRICS: readonly string[] = [
  'views',
  'accounts_engaged',
  'total_interactions',
  'likes',
  'comments',
  'shares',
  'saves',
  'replies',
  'profile_views',
  'website_clicks',
  'reposts',
];

/**
 * Busca os totais de um único dia no Instagram usando metric_type=total_value
 * (since = 00:00:00Z do dia, until = 00:00:00Z do dia seguinte).
 */
export async function fetchInstagramDailyTotalValues(params: {
  accountId: string;
  accessToken: string;
  dateIso: string;
  fetchFn?: FetchLike;
}): Promise<DailyMetricEntry[]> {
  const fetchFn = params.fetchFn ?? fetch;
  const sinceTs = Math.floor(Date.parse(`${params.dateIso}T00:00:00Z`) / 1000);
  const untilTs = sinceTs + 86400;

  const url =
    `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${encodeURIComponent(params.accountId)}/insights` +
    `?metric=${INSTAGRAM_DAILY_TOTAL_METRICS.join(',')}&metric_type=total_value&period=day` +
    `&since=${sinceTs}&until=${untilTs}&access_token=${encodeURIComponent(params.accessToken)}`;

  const res = await fetchFn(url);
  const rawText = await res.text();
  if (!res.ok) {
    throw mapGenericProviderError('instagram', res.status, rawText);
  }

  const parsed = JSON.parse(rawText) as {
    data?: Array<{ name?: string; total_value?: { value?: number } }>;
  };

  const byMetric = new Map<string, number>();
  for (const row of parsed.data ?? []) {
    if (row.name && typeof row.total_value?.value === 'number') {
      byMetric.set(row.name, Math.round(row.total_value.value));
    }
  }

  return INSTAGRAM_DAILY_TOTAL_METRICS.map((metric) => ({
    metric,
    date: params.dateIso,
    value: byMetric.has(metric) ? byMetric.get(metric)! : null,
  }));
}

/**
 * Gera a lista de datas para o sync diário do Instagram:
 * - sempre os últimos 3 dias (endIso, endIso-1, endIso-2)
 * - e datas para trás a partir de dailyOldestSynced até endIso - 89 dias (independente do status dos blocos).
 */
export function buildInstagramDailySyncPlan(params: {
  endIso: string;
  dailyOldestSynced?: string | null;
  maxHistoryDays?: number;
}): {
  recentDates: string[];
  backfillDates: string[];
  earliestDailyIso: string;
} {
  const endMs = Date.parse(`${params.endIso}T00:00:00Z`);
  const maxDays = params.maxHistoryDays ?? 90;
  const earliestMs = endMs - (maxDays - 1) * DAY_MS;
  const earliestDailyIso = new Date(earliestMs).toISOString().slice(0, 10);

  const recentDates = [0, 1, 2].map((d) =>
    new Date(endMs - d * DAY_MS).toISOString().slice(0, 10),
  );

  const anchorIso =
    params.dailyOldestSynced && /^\d{4}-\d{2}-\d{2}$/.test(params.dailyOldestSynced)
      ? params.dailyOldestSynced
      : params.endIso;
  let cursorMs = Date.parse(`${anchorIso}T00:00:00Z`) - DAY_MS;
  const backfillDates: string[] = [];

  while (cursorMs >= earliestMs) {
    backfillDates.push(new Date(cursorMs).toISOString().slice(0, 10));
    cursorMs -= DAY_MS;
  }

  return { recentDates, backfillDates, earliestDailyIso };
}

/**
 * Escolhe o reach do bloco mais recente do Instagram com desempate determinístico:
 * period_end DESC, period_start ASC (bloco mais longo), synced_at DESC.
 */
export function pickDeterministicLatestInstagramReach(
  rows: ReadonlyArray<{
    period_start?: string | null;
    period_end?: string | null;
    synced_at?: string | null;
    payload?: Record<string, unknown> | null;
  }>,
): number | null {
  const sorted = rows
    .filter((r) => typeof r.payload?.reach === 'number')
    .slice()
    .sort((a, b) => {
      const endCmp = String(b.period_end ?? '').localeCompare(String(a.period_end ?? ''));
      if (endCmp !== 0) return endCmp;
      // period_start ASC -> bloco mais longo (ex.: 11-10..12-09 antes de 11-11..12-09)
      const startCmp = String(a.period_start ?? '').localeCompare(String(b.period_start ?? ''));
      if (startCmp !== 0) return startCmp;
      return String(b.synced_at ?? '').localeCompare(String(a.synced_at ?? ''));
    });

  const top = sorted[0]?.payload?.reach;
  return typeof top === 'number' ? top : null;
}

export function computeSyncedBrandResultsTotals(
  syncedOutputs: readonly SyncAdapterOutput[],
  preservedManualChannels: readonly Record<string, unknown>[],
  fallbackInstagramReach: number | null = null,
): SyncedBrandTotals {
  const syncedLeadTotal = syncedOutputs
    .filter((o) => o.provider !== 'instagram' && o.hasChannelData !== false)
    .reduce((sum, o) => sum + o.leads, 0);

  const manualLeadTotal = preservedManualChannels
    .filter((ch) => ch.channel !== 'Instagram Insights')
    .reduce((sum, ch) => sum + Number(ch.leads ?? 0), 0);

  const qualifiedLeads = syncedLeadTotal + manualLeadTotal;

  const syncedPaid = syncedOutputs
    .filter((o) => o.origin === 'paid' && o.hasChannelData !== false)
    .reduce((sum, o) => sum + o.investment, 0);
  const manualPaid = preservedManualChannels
    .filter((ch) => ch.origin === 'paid')
    .reduce((sum, ch) => sum + Number(ch.investment ?? 0), 0);
  const paidInvestment = Number((syncedPaid + manualPaid).toFixed(2));

  const syncedInstagram = syncedOutputs.find(
    (o) => o.provider === 'instagram' && o.hasChannelData !== false,
  );
  const syncedOtherOrganicReach = syncedOutputs
    .filter((o) => o.origin === 'organic' && o.provider !== 'instagram' && o.hasChannelData !== false)
    .reduce((sum, o) => {
      const detailReach = o.detail && typeof o.detail.reach === 'number' ? o.detail.reach : null;
      return sum + (detailReach ?? o.reach);
    }, 0);

  const instagramReach = syncedInstagram
    ? (syncedInstagram.detail && typeof syncedInstagram.detail.reach === 'number'
        ? syncedInstagram.detail.reach
        : syncedInstagram.reach)
    : (fallbackInstagramReach ?? 0);

  const manualOtherOrganicReach = preservedManualChannels
    .filter((ch) => ch.origin === 'organic' && ch.channel !== 'Instagram Insights')
    .reduce((sum, ch) => sum + Number(ch.impressions ?? 0), 0);

  const organicReach = instagramReach + syncedOtherOrganicReach + manualOtherOrganicReach;

  const avgCpl = qualifiedLeads > 0 ? Number((paidInvestment / qualifiedLeads).toFixed(2)) : 0;
  return { qualifiedLeads, paidInvestment, organicReach, avgCpl };
}

export async function fetchProviderSyncMetrics(params: {
  provider: IntegrationProviderId;
  accountRef: IntegrationAccountRef;
  accessToken: string;
  startIso: string;
  endIso: string;
  env: EnvReader;
  fetchFn?: FetchLike;
}): Promise<SyncAdapterOutput> {
  const { provider, accountRef, accessToken, startIso, endIso, env } = params;
  const fetchFn = params.fetchFn ?? fetch;
  const accountId = extractAccountIdFromRef(provider, accountRef);
  if (!accountId) {
    throw new ProviderFriendlyError('Selecione uma conta antes de sincronizar.', 'missing_account');
  }

  if (provider === 'google_ads') {
    const query = [
      'SELECT segments.date, metrics.cost_micros, metrics.impressions,',
      'metrics.clicks, metrics.conversions, metrics.cost_per_conversion',
      'FROM customer',
      `WHERE segments.date BETWEEN '${startIso}' AND '${endIso}'`,
      'ORDER BY segments.date ASC',
    ].join(' ');

    const { res, rawText } = await fetchGoogleAdsWithMccFallback({
      url: `https://googleads.googleapis.com/${GOOGLE_ADS_API_VERSION}/customers/${accountId}/googleAds:searchStream`,
      method: 'POST',
      body: JSON.stringify({ query }),
      accessToken,
      env,
      fetchFn,
    });
    if (!res.ok) {
      throw mapGoogleAdsErrorToFriendly(rawText, res.status);
    }

    const chunks = JSON.parse(rawText) as Array<{
      results?: Array<{
        segments?: { date?: string };
        metrics?: Record<string, unknown>;
      }>;
    }>;

    let impressions = 0;
    let clicks = 0;
    let costMicros = 0;
    let conversions = 0;
    const timeline: SyncAdapterOutput['timeline'] = [];

    for (const chunk of Array.isArray(chunks) ? chunks : [chunks]) {
      for (const row of chunk?.results ?? []) {
        const m = row.metrics ?? {};
        const rowImp = toNum(m.impressions);
        const rowClicks = toNum(m.clicks);
        const rowCost = toNum(m.costMicros ?? m.cost_micros);
        const rowConv = toNum(m.conversions);
        impressions += rowImp;
        clicks += rowClicks;
        costMicros += rowCost;
        conversions += rowConv;
        if (row.segments?.date) {
          timeline.push({
            label: row.segments.date.slice(5),
            leads: Math.round(rowConv),
            reach: rowImp,
            investment: Number((rowCost / 1_000_000).toFixed(2)),
          });
        }
      }
    }

    const investment = Number((costMicros / 1_000_000).toFixed(2));
    const leads = Math.round(conversions);
    const conversionRate = clicks > 0 ? Number(((leads / clicks) * 100).toFixed(2)) : 0;
    const cpl = leads > 0 ? Number((investment / leads).toFixed(2)) : undefined;

    return {
      provider,
      channelName: 'Google Ads',
      origin: 'paid',
      impressions,
      clicks,
      leads,
      investment,
      reach: impressions,
      conversionRate,
      cpl,
      timeline,
    };
  }

  if (provider === 'ga4') {
    const res = await fetchFn(
      `https://analyticsdata.googleapis.com/v1beta/properties/${accountId}:runReport`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          dateRanges: [{ startDate: startIso, endDate: endIso }],
          dimensions: [{ name: 'date' }],
          metrics: [{ name: 'sessions' }, { name: 'totalUsers' }, { name: 'keyEvents' }],
        }),
      },
    );
    const rawText = await res.text();
    if (!res.ok) {
      throw mapGenericProviderError('ga4', res.status, rawText);
    }
    const data = JSON.parse(rawText) as {
      rows?: Array<{
        dimensionValues?: Array<{ value?: string }>;
        metricValues?: Array<{ value?: string }>;
      }>;
    };

    let sessions = 0;
    let totalUsers = 0;
    let keyEvents = 0;
    const timeline: SyncAdapterOutput['timeline'] = [];

    for (const row of data.rows ?? []) {
      const dateRaw = row.dimensionValues?.[0]?.value ?? '';
      const s = Math.round(toNum(row.metricValues?.[0]?.value));
      const u = Math.round(toNum(row.metricValues?.[1]?.value));
      const k = Math.round(toNum(row.metricValues?.[2]?.value));
      sessions += s;
      totalUsers += u;
      keyEvents += k;
      if (dateRaw.length === 8) {
        timeline.push({
          label: `${dateRaw.slice(4, 6)}-${dateRaw.slice(6, 8)}`,
          leads: k,
          reach: u,
        });
      }
    }

    const conversionRate = sessions > 0 ? Number(((keyEvents / sessions) * 100).toFixed(2)) : 0;
    return {
      provider,
      channelName: 'Google Analytics 4',
      origin: 'organic',
      impressions: sessions,
      clicks: sessions,
      leads: keyEvents,
      investment: 0,
      reach: totalUsers,
      conversionRate,
      timeline,
    };
  }

  if (provider === 'meta_ads') {
    const cleanId = accountId.startsWith('act_') ? accountId : `act_${accountId}`;
    const timeRange = JSON.stringify({ since: startIso, until: endIso });
    const dailyUrl =
      `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${encodeURIComponent(cleanId)}/insights` +
      `?fields=spend,impressions,clicks,reach,actions` +
      `&time_increment=1&time_range=${encodeURIComponent(timeRange)}` +
      `&access_token=${encodeURIComponent(accessToken)}`;
    const periodUrl =
      `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${encodeURIComponent(cleanId)}/insights` +
      `?fields=spend,impressions,clicks,reach,actions` +
      `&time_range=${encodeURIComponent(timeRange)}` +
      `&access_token=${encodeURIComponent(accessToken)}`;
    const platformUrl =
      `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${encodeURIComponent(cleanId)}/insights` +
      `?fields=reach&breakdowns=publisher_platform` +
      `&time_range=${encodeURIComponent(timeRange)}` +
      `&access_token=${encodeURIComponent(accessToken)}`;

    const [res, periodRes, platformRes] = await Promise.all([
      fetchFn(dailyUrl),
      fetchFn(periodUrl),
      fetchFn(platformUrl).catch(() => null),
    ]);
    const rawText = await res.text();
    if (!res.ok) {
      throw mapGenericProviderError('meta_ads', res.status, rawText);
    }
    const data = JSON.parse(rawText) as { data?: Array<Record<string, unknown>> };

    let periodUniqueReach: number | null = null;
    if (periodRes.ok) {
      const periodJson = (await periodRes.json().catch(() => ({}))) as {
        data?: Array<Record<string, unknown>>;
      };
      const periodRow = periodJson.data?.[0];
      if (periodRow && periodRow.reach !== undefined) {
        periodUniqueReach = Math.round(toNum(periodRow.reach));
      }
    }

    let instagramPlatformReach: number | null = null;
    if (platformRes && platformRes.ok) {
      const platformJson = (await platformRes.json().catch(() => ({}))) as {
        data?: Array<{ publisher_platform?: string; reach?: string | number }>;
      };
      const igRow = (platformJson.data ?? []).find(
        (r) => String(r.publisher_platform ?? '').toLowerCase() === 'instagram',
      );
      if (igRow && igRow.reach !== undefined) {
        instagramPlatformReach = Math.round(toNum(igRow.reach));
      }
    } else if (platformRes && !platformRes.ok) {
      const platformErrText = await platformRes.text().catch(() => '');
      if (isAuthHttpFailure(platformRes.status, platformErrText)) {
        throw mapGenericProviderError('meta_ads', platformRes.status, platformErrText);
      }
      console.warn('[integrations][meta_ads] publisher_platform reach unavailable:', platformRes.status);
    }

    let impressions = 0;
    let clicks = 0;
    let reach = 0;
    let investment = 0;
    let leads = 0;
    const timeline: SyncAdapterOutput['timeline'] = [];
    const dailyEntries: DailyMetricEntry[] = [];

    for (const row of data.data ?? []) {
      const imp = Math.round(toNum(row.impressions));
      const clk = Math.round(toNum(row.clicks));
      const rch = Math.round(toNum(row.reach));
      const sp = Number(toNum(row.spend).toFixed(2));
      const actions = Array.isArray(row.actions)
        ? (row.actions as Array<{ action_type?: string; value?: string }>)
        : [];
      const leadAct = actions.find(
        (a) =>
          a.action_type === 'lead' ||
          a.action_type === 'onsite_conversion.lead_grouped' ||
          a.action_type === 'offsite_conversion.fb_pixel_lead',
      );
      const rowLeads = leadAct ? Math.round(toNum(leadAct.value)) : 0;

      impressions += imp;
      clicks += clk;
      reach += rch;
      investment += sp;
      leads += rowLeads;

      if (typeof row.date_start === 'string') {
        timeline.push({
          label: row.date_start.slice(5),
          leads: rowLeads,
          reach: rch || imp,
          investment: sp,
        });
        dailyEntries.push(
          { metric: 'spend', date: row.date_start, value: sp },
          { metric: 'impressions', date: row.date_start, value: imp },
          { metric: 'reach', date: row.date_start, value: rch },
          { metric: 'clicks', date: row.date_start, value: clk },
          { metric: 'leads', date: row.date_start, value: rowLeads },
        );
      }
    }

    const hasRows = Array.isArray(data.data) && data.data.length > 0;
    const effectiveReach = periodUniqueReach ?? reach;
    investment = Number(investment.toFixed(2));
    const conversionRate = clicks > 0 ? Number(((leads / clicks) * 100).toFixed(2)) : 0;
    const cpl = leads > 0 ? Number((investment / leads).toFixed(2)) : undefined;

    return {
      provider,
      channelName: 'Meta Ads',
      origin: 'paid',
      impressions,
      clicks,
      leads,
      investment,
      reach: effectiveReach,
      conversionRate,
      cpl,
      timeline,
      hasChannelData: hasRows || periodUniqueReach !== null,
      dailyEntries,
      detail: {
        spend: hasRows ? investment : null,
        impressions: hasRows ? impressions : null,
        clicks: hasRows ? clicks : null,
        reach: periodUniqueReach !== null ? periodUniqueReach : hasRows ? reach : null,
        instagram_reach: instagramPlatformReach,
        leads: hasRows ? leads : null,
        cpl: hasRows && cpl !== undefined ? cpl : null,
      },
    };
  }

  // instagram via graph.facebook.com (blocos <= 29 dias; nunca engole erro como zero)
  const profileRes = await fetchFn(
    `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${encodeURIComponent(accountId)}?fields=followers_count,media_count&access_token=${encodeURIComponent(accessToken)}`,
  );
  const profileText = await profileRes.text();
  if (!profileRes.ok) {
    console.error('[integrations][instagram] profile error:', profileRes.status, profileText.slice(0, 200));
    throw mapGenericProviderError('instagram', profileRes.status, profileText);
  }
  const profileData = JSON.parse(profileText) as {
    followers_count?: number;
    media_count?: number;
  };
  const followersCount =
    typeof profileData.followers_count === 'number' ? profileData.followers_count : null;
  const mediaCount =
    typeof profileData.media_count === 'number' ? profileData.media_count : null;

  const parseBreakdownResults = (
    rawJson: {
      data?: Array<{
        total_value?: {
          breakdowns?: Array<{
            results?: Array<{ dimension_values?: string[]; value?: number }>;
          }>;
        };
      }>;
    },
    target: Record<string, number>,
  ): boolean => {
    let found = false;
    for (const metric of rawJson.data ?? []) {
      for (const bd of metric.total_value?.breakdowns ?? []) {
        for (const resItem of bd.results ?? []) {
          const key = resItem.dimension_values?.[0];
          if (key && typeof resItem.value === 'number') {
            target[key] = (target[key] ?? 0) + Math.round(resItem.value);
            found = true;
          }
        }
      }
    }
    return found;
  };

  const fetchAudienceMetric = async (
    metricName: 'follower_demographics' | 'reached_audience_demographics',
  ) => {
    const extra = metricName === 'reached_audience_demographics' ? '&timeframe=last_30_days' : '';
    const [gRes, aRes, cRes, coRes] = await Promise.all([
      fetchFn(
        `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${encodeURIComponent(accountId)}/insights?metric=${metricName}&period=lifetime&metric_type=total_value&breakdown=gender${extra}&access_token=${encodeURIComponent(accessToken)}`,
      ).catch(() => null),
      fetchFn(
        `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${encodeURIComponent(accountId)}/insights?metric=${metricName}&period=lifetime&metric_type=total_value&breakdown=age${extra}&access_token=${encodeURIComponent(accessToken)}`,
      ).catch(() => null),
      fetchFn(
        `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${encodeURIComponent(accountId)}/insights?metric=${metricName}&period=lifetime&metric_type=total_value&breakdown=city${extra}&access_token=${encodeURIComponent(accessToken)}`,
      ).catch(() => null),
      fetchFn(
        `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${encodeURIComponent(accountId)}/insights?metric=${metricName}&period=lifetime&metric_type=total_value&breakdown=country${extra}&access_token=${encodeURIComponent(accessToken)}`,
      ).catch(() => null),
    ]);

    const readMap = async (res: Response | null): Promise<Record<string, number>> => {
      if (!res || !res.ok) return {};
      try {
        const json = await res.json();
        const out: Record<string, number> = {};
        parseBreakdownResults(json, out);
        return out;
      } catch {
        return {};
      }
    };

    const [genderMap, ageMap, cityMap, countryMap] = await Promise.all([
      readMap(gRes),
      readMap(aRes),
      readMap(cRes),
      readMap(coRes),
    ]);

    const hasAny =
      Object.keys(genderMap).length > 0 ||
      Object.keys(ageMap).length > 0 ||
      Object.keys(cityMap).length > 0 ||
      Object.keys(countryMap).length > 0;

    if (!hasAny) return null;

    const female = genderMap.F ?? 0;
    const male = genderMap.M ?? 0;
    const unknown = genderMap.U ?? 0;
    const genderTotal = female + male + unknown;

    const AGE_ORDER = ['13-17', '18-24', '25-34', '35-44', '45-54', '55-64', '65+'];
    const ageTotal = Object.values(ageMap).reduce((sum, v) => sum + v, 0);
    const ageGroups = Object.entries(ageMap)
      .sort(([a], [b]) => {
        const ia = AGE_ORDER.indexOf(a);
        const ib = AGE_ORDER.indexOf(b);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      })
      .map(([key, value]) => ({
        key,
        label: key === '65+' ? '65+ anos' : `${key} anos`,
        value,
        percent: ageTotal > 0 ? Number(((value / ageTotal) * 100).toFixed(1)) : 0,
      }));

    const toTopList = (map: Record<string, number>, limit: number) => {
      const total = Object.values(map).reduce((sum, v) => sum + v, 0);
      return Object.entries(map)
        .sort(([, a], [, b]) => b - a)
        .slice(0, limit)
        .map(([key, value]) => ({
          key,
          label: key,
          value,
          percent: total > 0 ? Number(((value / total) * 100).toFixed(1)) : 0,
        }));
    };

    return {
      source:
        metricName === 'follower_demographics' ? 'instagram_followers' : 'instagram_reached',
      gender:
        genderTotal > 0
          ? {
              female,
              male,
              unknown,
              total: genderTotal,
            }
          : null,
      ageGroups,
      topCities: toTopList(cityMap, 8),
      topCountries: toTopList(countryMap, 6),
    };
  };

  let audienceDemographics = await fetchAudienceMetric('follower_demographics');
  if (!audienceDemographics) {
    audienceDemographics = await fetchAudienceMetric('reached_audience_demographics');
  }

  const chunks = splitDateRangeIntoChunks(startIso, endIso, 30);
  const totalMetrics = [
    'reach',
    'views',
    'accounts_engaged',
    'total_interactions',
    'likes',
    'comments',
    'shares',
    'saves',
    'replies',
    'profile_views',
    'website_clicks',
    'profile_links_taps',
    'reposts',
  ];

  const totals = new Map<string, number>();
  const timeline: SyncAdapterOutput['timeline'] = [];
  const dailyEntries: DailyMetricEntry[] = [];
  const dailyFollowerCount: Array<{ date: string; value: number }> = [];
  let followsAndUnfollows: number | null = null;
  const followTypeTotals: Record<string, number> = {};
  let hasFollowType = false;
  const mediaProductTypeTotals: Record<string, number> = {};
  let hasMediaProductType = false;
  const reachMediaProductTypeTotals: Record<string, number> = {};
  let hasReachMediaProductType = false;

  for (const chunk of chunks) {
    const sinceTs = Math.floor(Date.parse(`${chunk.startIso}T00:00:00Z`) / 1000);
    const untilTs = Math.floor(Date.parse(`${chunk.endIso}T23:59:59Z`) / 1000);

    const followerPromise = isChunkWithinLastDays(chunk.startIso, 30)
      ? fetchFn(
          `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${encodeURIComponent(accountId)}/insights?metric=follower_count&period=day&since=${sinceTs}&until=${untilTs}&access_token=${encodeURIComponent(accessToken)}`,
        ).catch(() => null)
      : Promise.resolve(null);

    const [dailyRes, followerRes, totalRes, followsRes, followBdRes, mediaBdRes, reachMediaBdRes] = await Promise.all([
      fetchFn(
        `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${encodeURIComponent(accountId)}/insights?metric=reach&period=day&since=${sinceTs}&until=${untilTs}&access_token=${encodeURIComponent(accessToken)}`,
      ),
      followerPromise,
      fetchFn(
        `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${encodeURIComponent(accountId)}/insights?metric=${totalMetrics.join(',')}&metric_type=total_value&period=day&since=${sinceTs}&until=${untilTs}&access_token=${encodeURIComponent(accessToken)}`,
      ),
      fetchFn(
        `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${encodeURIComponent(accountId)}/insights?metric=follows_and_unfollows&metric_type=total_value&period=day&since=${sinceTs}&until=${untilTs}&access_token=${encodeURIComponent(accessToken)}`,
      ),
      fetchFn(
        `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${encodeURIComponent(accountId)}/insights?metric=views&metric_type=total_value&breakdown=follow_type&period=day&since=${sinceTs}&until=${untilTs}&access_token=${encodeURIComponent(accessToken)}`,
      ),
      fetchFn(
        `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${encodeURIComponent(accountId)}/insights?metric=views&metric_type=total_value&breakdown=media_product_type&period=day&since=${sinceTs}&until=${untilTs}&access_token=${encodeURIComponent(accessToken)}`,
      ),
      fetchFn(
        `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${encodeURIComponent(accountId)}/insights?metric=reach&metric_type=total_value&breakdown=media_product_type&period=day&since=${sinceTs}&until=${untilTs}&access_token=${encodeURIComponent(accessToken)}`,
      ).catch(() => null),
    ]);

    const dailyText = await dailyRes.text();
    if (!dailyRes.ok) {
      console.error('[integrations][instagram] daily insights error:', dailyRes.status, dailyText.slice(0, 200));
      throw mapGenericProviderError('instagram', dailyRes.status, dailyText);
    }

    const totalText = await totalRes.text();
    if (!totalRes.ok) {
      console.error('[integrations][instagram] total insights error:', totalRes.status, totalText.slice(0, 200));
      throw mapGenericProviderError('instagram', totalRes.status, totalText);
    }

    const dailyData = JSON.parse(dailyText) as {
      data?: Array<{ name?: string; values?: Array<{ value?: number; end_time?: string }> }>;
    };
    for (const metric of dailyData.data ?? []) {
      for (const pt of metric.values ?? []) {
        if (typeof pt.value !== 'number') continue;
        const val = Math.round(pt.value);
        if (metric.name === 'reach' && pt.end_time) {
          const dateStr = pt.end_time.slice(0, 10);
          timeline.push({
            label: pt.end_time.slice(5, 10),
            leads: 0,
            reach: val,
          });
          dailyEntries.push({ metric: 'reach', date: dateStr, value: val });
        }
      }
    }

    if (followerRes && followerRes.ok) {
      const followerData = (await followerRes.json().catch(() => ({}))) as {
        data?: Array<{ name?: string; values?: Array<{ value?: number; end_time?: string }> }>;
      };
      for (const metric of followerData.data ?? []) {
        for (const pt of metric.values ?? []) {
          if (typeof pt.value === 'number' && pt.end_time) {
            const val = Math.round(pt.value);
            const dateStr = pt.end_time.slice(0, 10);
            dailyFollowerCount.push({ date: dateStr, value: val });
            dailyEntries.push({ metric: 'follower_count', date: dateStr, value: val });
          }
        }
      }
    }

    const totalData = JSON.parse(totalText) as {
      data?: Array<{ name?: string; total_value?: { value?: number } }>;
    };
    for (const metric of totalData.data ?? []) {
      if (metric.name && typeof metric.total_value?.value === 'number') {
        totals.set(metric.name, (totals.get(metric.name) ?? 0) + Math.round(metric.total_value.value));
      }
    }

    if (followsRes.ok) {
      const followsData = (await followsRes.json().catch(() => ({}))) as {
        data?: Array<{ total_value?: { value?: number } }>;
      };
      const val = followsData.data?.[0]?.total_value?.value;
      if (typeof val === 'number') {
        followsAndUnfollows = (followsAndUnfollows ?? 0) + Math.round(val);
      }
    }

    const followBdText = await followBdRes.text();
    if (!followBdRes.ok) {
      if (isAuthHttpFailure(followBdRes.status, followBdText)) {
        throw mapGenericProviderError('instagram', followBdRes.status, followBdText);
      }
      console.error('[integrations][instagram] follow_type breakdown ignored:', followBdRes.status, followBdText.slice(0, 200));
    } else {
      const followBdJson = JSON.parse(followBdText);
      if (parseBreakdownResults(followBdJson, followTypeTotals)) {
        hasFollowType = true;
      }
    }

    const mediaBdText = await mediaBdRes.text();
    if (!mediaBdRes.ok) {
      if (isAuthHttpFailure(mediaBdRes.status, mediaBdText)) {
        throw mapGenericProviderError('instagram', mediaBdRes.status, mediaBdText);
      }
      console.error('[integrations][instagram] media_product_type breakdown ignored:', mediaBdRes.status, mediaBdText.slice(0, 200));
    } else {
      const mediaBdJson = JSON.parse(mediaBdText);
      if (parseBreakdownResults(mediaBdJson, mediaProductTypeTotals)) {
        hasMediaProductType = true;
      }
    }

    if (reachMediaBdRes) {
      const reachMediaBdText = await reachMediaBdRes.text();
      if (!reachMediaBdRes.ok) {
        if (isAuthHttpFailure(reachMediaBdRes.status, reachMediaBdText)) {
          throw mapGenericProviderError('instagram', reachMediaBdRes.status, reachMediaBdText);
        }
        console.warn('[integrations][instagram] reach media_product_type breakdown ignored:', reachMediaBdRes.status, reachMediaBdText.slice(0, 200));
      } else {
        const reachMediaBdJson = JSON.parse(reachMediaBdText);
        if (parseBreakdownResults(reachMediaBdJson, reachMediaProductTypeTotals)) {
          hasReachMediaProductType = true;
        }
      }
    }
  }

  const pick = (name: string): number | null => (totals.has(name) ? totals.get(name)! : null);
  const reach = pick('reach');
  const views = pick('views');
  const totalInteractions = pick('total_interactions');
  const websiteClicks = pick('website_clicks');
  const hasChannelData =
    reach !== null || views !== null || totalInteractions !== null || websiteClicks !== null;

  const reachNum = reach ?? 0;
  const viewsNum = views ?? 0;
  const interactionsNum = totalInteractions ?? 0;
  const conversionRate =
    reachNum > 0 ? Number(((interactionsNum / reachNum) * 100).toFixed(2)) : 0;

  return {
    provider,
    channelName: 'Instagram Insights',
    origin: 'organic',
    impressions: reachNum, // Na tabela Desempenho por canal, "Alcance / Imp." exibe reach (views ficam em detail.views)
    clicks: websiteClicks ?? 0,
    leads: 0, // Instagram orgânico não gera leads; interações ficam em detail.total_interactions
    investment: 0,
    reach: reachNum,
    conversionRate,
    timeline,
    hasChannelData,
    dailyEntries,
    detail: {
      followers_count: followersCount,
      media_count: mediaCount,
      reach,
      views,
      accounts_engaged: pick('accounts_engaged'),
      total_interactions: totalInteractions,
      likes: pick('likes'),
      comments: pick('comments'),
      shares: pick('shares'),
      saves: pick('saves'),
      replies: pick('replies'),
      profile_views: pick('profile_views'),
      website_clicks: websiteClicks,
      profile_links_taps: pick('profile_links_taps'),
      reposts: pick('reposts'),
      follows_and_unfollows: followsAndUnfollows,
      daily_follower_count: dailyFollowerCount,
      breakdowns: {
        follow_type: hasFollowType ? followTypeTotals : null,
        media_product_type: hasMediaProductType ? mediaProductTypeTotals : null,
      },
      reach_breakdowns: {
        media_product_type: hasReachMediaProductType ? reachMediaProductTypeTotals : null,
      },
      audience: audienceDemographics,
      media: null,
      stories: null,
    },
  };
}

export const SYNC_TIMELINE_DAILY_FILTER =
  'and(provider.eq.instagram,metric.eq.reach),and(provider.eq.meta_ads,metric.in.(reach,leads,spend))';

export const DAILY_PAGINATION_PAGE_SIZE = 1000;
export const DAILY_PAGINATION_MAX_PAGES = 25;

export interface DailyHistoryRow {
  id?: string;
  provider: string;
  metric: string;
  date: string;
  value: number | null;
}

export interface DailyQueryClientLike {
  from(table: 'portal_integration_daily'): {
    select(columns: string): {
      eq(column: 'brand_id', value: string): {
        or(filter: string): {
          order(column: string, opts: { ascending: boolean }): {
            order(column: string, opts: { ascending: boolean }): {
              range(from: number, to: number): PromiseLike<{ data: unknown[] | null; error?: unknown }>;
            };
          };
        };
      };
    };
  };
}

/**
 * Busca todas as páginas de `portal_integration_daily` usando `.range(from, to)`
 * em blocos de até `pageSize` (máx. 1000 por página devido ao PGRST_DB_MAX_ROWS).
 */
export async function fetchAllPaginatedDailyRows<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error?: unknown }>,
  pageSize = DAILY_PAGINATION_PAGE_SIZE,
  maxPages = DAILY_PAGINATION_MAX_PAGES,
): Promise<T[]> {
  const safePageSize = Math.max(1, Math.min(pageSize, DAILY_PAGINATION_PAGE_SIZE));
  const rows: T[] = [];

  for (let page = 0; page < maxPages; page += 1) {
    const from = page * safePageSize;
    const to = from + safePageSize - 1;
    const { data, error } = await fetchPage(from, to);
    if (error || !Array.isArray(data) || data.length === 0) {
      break;
    }
    rows.push(...data);
    if (data.length < safePageSize) {
      break;
    }
  }

  return rows;
}

/**
 * Carrega o histórico diário filtrado para reconstrução do timeline mensal de `portal_brand_results`,
 * paginando em lotes de 1000 para não truncar em bases com > 1000 registros.
 */
export async function fetchSyncTimelineDailyRows(
  client: DailyQueryClientLike,
  brandId: string,
  pageSize = DAILY_PAGINATION_PAGE_SIZE,
): Promise<DailyHistoryRow[]> {
  if (!brandId) return [];
  const rows = await fetchAllPaginatedDailyRows(
    (from, to) =>
      client
        .from('portal_integration_daily')
        .select('id, provider, metric, date, value')
        .eq('brand_id', brandId)
        .or(SYNC_TIMELINE_DAILY_FILTER)
        .order('date', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to),
    pageSize,
  );
  return rows as DailyHistoryRow[];
}

export type InstagramPaidReachSource = 'instagram' | 'meta_ads_instagram';

export interface InstagramPaidReachShare {
  value: number;
  source: InstagramPaidReachSource;
}

/**
 * Resolve a parcela do alcance vinda de anúncios no Instagram ("dos quais via anúncios"),
 * em ordem estrita:
 * 1) `reach_breakdowns.media_product_type.AD` do Instagram (nunca `breakdowns` de views);
 * 2) `instagram_reach` do Meta Ads (publisher_platform=instagram, nunca reach total do Meta Ads).
 */
export function resolveInstagramPaidReachShare(params: {
  igDetail?: Record<string, unknown> | null;
  metaAdsDetail?: Record<string, unknown> | null;
}): InstagramPaidReachShare | null {
  const reachBreakdowns = params.igDetail?.reach_breakdowns as
    | Record<string, Record<string, unknown> | null | undefined>
    | undefined;
  const igAdReach = reachBreakdowns?.media_product_type?.AD;
  if (typeof igAdReach === 'number' && Number.isFinite(igAdReach)) {
    return {
      value: Math.round(igAdReach),
      source: 'instagram',
    };
  }

  const metaIgReach = params.metaAdsDetail?.instagram_reach;
  if (typeof metaIgReach === 'number' && Number.isFinite(metaIgReach)) {
    return {
      value: Math.round(metaIgReach),
      source: 'meta_ads_instagram',
    };
  }

  return null;
}

export async function fetchInstagramReachBreakdownForBlock(params: {
  accountId: string;
  accessToken: string;
  startIso: string;
  endIso: string;
  fetchFn?: FetchLike;
}): Promise<Record<string, number> | null> {
  const fetchFn = params.fetchFn ?? fetch;
  const sinceTs = Math.floor(Date.parse(`${params.startIso}T00:00:00Z`) / 1000);
  const untilTs = Math.floor(Date.parse(`${params.endIso}T23:59:59Z`) / 1000);
  const url =
    `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${encodeURIComponent(params.accountId)}/insights` +
    `?metric=reach&metric_type=total_value&breakdown=media_product_type&period=day` +
    `&since=${sinceTs}&until=${untilTs}&access_token=${encodeURIComponent(params.accessToken)}`;

  const res = await fetchFn(url);
  const rawText = await res.text();
  if (!res.ok) {
    if (isAuthHttpFailure(res.status, rawText)) {
      throw mapGenericProviderError('instagram', res.status, rawText);
    }
    if (isTwoYearLimitError(rawText)) {
      throw new ProviderFriendlyError('two_year_limit', 'Limite de histórico de 2 anos atingido.', false);
    }
    return null;
  }

  const json = JSON.parse(rawText) as {
    data?: Array<{
      total_value?: {
        breakdowns?: Array<{
          results?: Array<{ dimension_values?: string[]; value?: number }>;
        }>;
      };
    }>;
  };

  const out: Record<string, number> = {};
  for (const metric of json.data ?? []) {
    for (const bd of metric.total_value?.breakdowns ?? []) {
      for (const resItem of bd.results ?? []) {
        const key = resItem.dimension_values?.[0];
        if (key && typeof resItem.value === 'number') {
          out[key] = (out[key] ?? 0) + Math.round(resItem.value);
        }
      }
    }
  }
  return out;
}

export async function fetchMetaAdsInstagramReachForBlock(params: {
  accountId: string;
  accessToken: string;
  startIso: string;
  endIso: string;
  fetchFn?: FetchLike;
}): Promise<number | null> {
  const fetchFn = params.fetchFn ?? fetch;
  const cleanId = params.accountId.startsWith('act_') ? params.accountId : `act_${params.accountId}`;
  const timeRange = JSON.stringify({ since: params.startIso, until: params.endIso });
  const url =
    `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${encodeURIComponent(cleanId)}/insights` +
    `?fields=reach&breakdowns=publisher_platform&time_range=${encodeURIComponent(timeRange)}` +
    `&access_token=${encodeURIComponent(params.accessToken)}`;

  const res = await fetchFn(url);
  const rawText = await res.text();
  if (!res.ok) {
    if (isAuthHttpFailure(res.status, rawText)) {
      throw mapGenericProviderError('meta_ads', res.status, rawText);
    }
    if (isTwoYearLimitError(rawText)) {
      throw new ProviderFriendlyError('two_year_limit', 'Limite de histórico atingido.', false);
    }
    return null;
  }

  const json = JSON.parse(rawText) as {
    data?: Array<{ publisher_platform?: string; reach?: string | number }>;
  };
  const rows = Array.isArray(json.data) ? json.data : [];
  const igRow = rows.find((r) => String(r.publisher_platform ?? '').toLowerCase() === 'instagram');
  if (igRow && igRow.reach !== undefined) {
    return Math.round(toNum(igRow.reach));
  }
  return rows.length > 0 ? 0 : null;
}

export interface ExistingMetricBlockRow {
  id: string;
  period_start: string;
  period_end: string;
  payload: Record<string, unknown> | null;
}

function hasInstagramReachBreakdown(payload: Record<string, unknown> | null): boolean {
  if (!payload || typeof payload !== 'object') return false;
  if (typeof payload.reach === 'number' && payload.reach === 0) return true;
  const rb = payload.reach_breakdowns as Record<string, unknown> | undefined;
  const mpt = rb?.media_product_type;
  return Boolean(mpt && typeof mpt === 'object');
}

function hasMetaAdsInstagramReach(payload: Record<string, unknown> | null): boolean {
  if (!payload || typeof payload !== 'object') return false;
  if (typeof payload.reach === 'number' && payload.reach === 0) return true;
  return typeof payload.instagram_reach === 'number' && Number.isFinite(payload.instagram_reach);
}

/**
 * Etapa retomável que preenche `payload.reach_breakdowns.media_product_type` (Instagram)
 * ou `payload.instagram_reach` (Meta Ads) em blocos já salvos, priorizando os mais recentes
 * e preservando integralmente o restante do payload.
 */
export async function backfillReachBreakdownsForBlocks(params: {
  provider: 'instagram' | 'meta_ads';
  blocks: readonly ExistingMetricBlockRow[];
  prevBackfillState: Record<string, unknown>;
  endIso: string;
  timeBudgetMs?: number;
  nowMs?: () => number;
  fetchBlockValue: (block: ExistingMetricBlockRow) => Promise<Record<string, number> | number | null>;
  updateBlockPayload: (id: string, nextPayload: Record<string, unknown>) => Promise<void>;
}): Promise<{
  nextBackfillPatch: Record<string, unknown>;
  updatedCount: number;
}> {
  if (params.prevBackfillState.reach_breakdown_status === 'complete') {
    return { nextBackfillPatch: {}, updatedCount: 0 };
  }

  const nowFn = params.nowMs ?? Date.now;
  const startedAt = nowFn();
  const timeBudgetMs = params.timeBudgetMs ?? 12_000;
  const endMs = Date.parse(`${params.endIso}T00:00:00Z`);
  const maxHistoryDays = params.provider === 'instagram' ? 730 : 1125;
  const earliestAllowedIso = Number.isFinite(endMs)
    ? new Date(endMs - maxHistoryDays * DAY_MS).toISOString().slice(0, 10)
    : '1970-01-01';

  const candidates = params.blocks
    .filter((b) => {
      if (b.period_end < earliestAllowedIso) return false;
      return params.provider === 'instagram'
        ? !hasInstagramReachBreakdown(b.payload)
        : !hasMetaAdsInstagramReach(b.payload);
    })
    .slice()
    .sort((a, b) => {
      const endCmp = b.period_end.localeCompare(a.period_end);
      if (endCmp !== 0) return endCmp;
      return a.period_start.localeCompare(b.period_start);
    });

  if (candidates.length === 0) {
    return {
      nextBackfillPatch: {
        reach_breakdown_status: 'complete',
        ...(typeof params.prevBackfillState.reach_breakdown_oldest_done === 'string'
          ? { reach_breakdown_oldest_done: params.prevBackfillState.reach_breakdown_oldest_done }
          : {}),
      },
      updatedCount: 0,
    };
  }

  let updatedCount = 0;
  let oldestDone =
    typeof params.prevBackfillState.reach_breakdown_oldest_done === 'string'
      ? params.prevBackfillState.reach_breakdown_oldest_done
      : null;
  let hitTwoYearLimit = false;
  let stoppedEarly = false;

  for (const block of candidates) {
    if (nowFn() - startedAt >= timeBudgetMs) {
      stoppedEarly = true;
      break;
    }

    try {
      const val = await params.fetchBlockValue(block);
      if (val !== null) {
        const existing = block.payload && typeof block.payload === 'object' ? block.payload : {};
        let nextPayload: Record<string, unknown>;
        if (params.provider === 'instagram') {
          const existingRb =
            existing.reach_breakdowns && typeof existing.reach_breakdowns === 'object'
              ? (existing.reach_breakdowns as Record<string, unknown>)
              : {};
          nextPayload = {
            ...existing,
            reach_breakdowns: {
              ...existingRb,
              media_product_type: val,
            },
          };
        } else {
          nextPayload = {
            ...existing,
            instagram_reach: val,
          };
        }
        await params.updateBlockPayload(block.id, nextPayload);
        updatedCount += 1;
      }
      if (!oldestDone || block.period_start < oldestDone) {
        oldestDone = block.period_start;
      }
    } catch (err) {
      if (err instanceof ProviderFriendlyError && err.isAuthError) {
        throw err;
      }
      const msg = err instanceof Error ? err.message : '';
      if (
        (err instanceof ProviderFriendlyError && err.code === 'two_year_limit') ||
        isTwoYearLimitError(msg)
      ) {
        hitTwoYearLimit = true;
        break;
      }
      stoppedEarly = true;
      break;
    }
  }

  const allProcessed = !stoppedEarly || hitTwoYearLimit;
  return {
    nextBackfillPatch: {
      reach_breakdown_status: allProcessed ? 'complete' : 'in_progress',
      ...(oldestDone ? { reach_breakdown_oldest_done: oldestDone } : {}),
    },
    updatedCount,
  };
}
