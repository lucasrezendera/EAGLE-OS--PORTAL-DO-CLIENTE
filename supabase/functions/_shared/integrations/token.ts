import { META_GRAPH_API_VERSION, PROVIDER_REGISTRY } from './providers.ts';
import type {
  EnvReader,
  FetchLike,
  IntegrationProviderId,
  IntegrationSecretBundle,
} from './types.ts';

const FIVE_MINUTES_MS = 5 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const SIXTY_DAYS_SECONDS = 60 * 24 * 60 * 60;

export class TokenExpiredError extends Error {
  constructor(message = 'Reconecte sua conta para continuar atualizando os dados.') {
    super(message);
    this.name = 'TokenExpiredError';
  }
}

export interface TokenPersistenceAdapter {
  storeSecret(integrationId: string, bundle: IntegrationSecretBundle): Promise<void>;
  markExpired(integrationId: string, friendlyMessage: string): Promise<void>;
  updateExpiresAt(integrationId: string, expiresAt: string | null): Promise<void>;
}

function isGoogleProvider(provider: IntegrationProviderId): boolean {
  return provider === 'google_ads' || provider === 'ga4';
}

function computeExpiresAtIso(expiresInSeconds?: number): string {
  const sec =
    expiresInSeconds && Number.isFinite(expiresInSeconds) && expiresInSeconds > 0
      ? expiresInSeconds
      : SIXTY_DAYS_SECONDS;
  return new Date(Date.now() + sec * 1000).toISOString();
}

export async function getValidAccessToken(params: {
  integrationId: string;
  provider: IntegrationProviderId;
  bundle: IntegrationSecretBundle;
  env: EnvReader;
  persistence: TokenPersistenceAdapter;
  fetchFn?: FetchLike;
  nowMs?: number;
}): Promise<string> {
  const { integrationId, provider, bundle, env, persistence } = params;
  const fetchFn = params.fetchFn ?? fetch;
  const nowMs = params.nowMs ?? Date.now();

  if (!bundle.access_token) {
    await persistence.markExpired(
      integrationId,
      'Reconecte sua conta para continuar atualizando os dados.',
    );
    throw new TokenExpiredError();
  }

  const expiresAtMs = bundle.expires_at ? Date.parse(bundle.expires_at) : NaN;

  if (isGoogleProvider(provider)) {
    const needsRefresh = Number.isFinite(expiresAtMs) && expiresAtMs < nowMs + FIVE_MINUTES_MS;
    if (!needsRefresh) {
      return bundle.access_token;
    }

    if (!bundle.refresh_token) {
      await persistence.markExpired(
        integrationId,
        'Reconecte sua conta para continuar atualizando os dados.',
      );
      throw new TokenExpiredError();
    }

    const def = PROVIDER_REGISTRY[provider];
    const body = new URLSearchParams({
      client_id: (env(def.clientIdEnvVar) ?? '').trim(),
      client_secret: (env(def.clientSecretEnvVar) ?? '').trim(),
      refresh_token: bundle.refresh_token,
      grant_type: 'refresh_token',
    });

    const res = await fetchFn(def.tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;

    if (!res.ok || typeof data.access_token !== 'string') {
      await persistence.markExpired(
        integrationId,
        'Reconecte sua conta para continuar atualizando os dados.',
      );
      throw new TokenExpiredError();
    }

    const nextExpiresAt = computeExpiresAtIso(
      typeof data.expires_in === 'number' ? data.expires_in : 3600,
    );
    const nextBundle: IntegrationSecretBundle = {
      ...bundle,
      access_token: data.access_token,
      expires_at: nextExpiresAt,
    };
    await persistence.storeSecret(integrationId, nextBundle);
    await persistence.updateExpiresAt(integrationId, nextExpiresAt);
    return nextBundle.access_token;
  }

  // Meta Ads e Instagram: long-lived (~60 dias)
  if (Number.isFinite(expiresAtMs) && expiresAtMs <= nowMs) {
    await persistence.markExpired(
      integrationId,
      'Reconecte sua conta para continuar atualizando os dados.',
    );
    throw new TokenExpiredError();
  }

  const shouldRenewLongLived =
    Number.isFinite(expiresAtMs) && expiresAtMs < nowMs + SEVEN_DAYS_MS;
  if (!shouldRenewLongLived) {
    return bundle.access_token;
  }

  // Meta Ads e Instagram (Facebook Login unificado): renovação via fb_exchange_token
  const def = PROVIDER_REGISTRY[provider];
  const qs = new URLSearchParams({
    grant_type: 'fb_exchange_token',
    client_id: (env(def.clientIdEnvVar) ?? '').trim(),
    client_secret: (env(def.clientSecretEnvVar) ?? '').trim(),
    fb_exchange_token: bundle.access_token,
  });
  const res = await fetchFn(
    `https://graph.facebook.com/${META_GRAPH_API_VERSION}/oauth/access_token?${qs.toString()}`,
  );
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || typeof data.access_token !== 'string') {
    if ((Number.isFinite(expiresAtMs) && expiresAtMs <= nowMs) || res.status === 400 || res.status === 401) {
      await persistence.markExpired(
        integrationId,
        'Reconecte sua conta para continuar atualizando os dados.',
      );
      throw new TokenExpiredError();
    }
    return bundle.access_token;
  }
  const nextExpiresAt = computeExpiresAtIso(
    typeof data.expires_in === 'number' ? data.expires_in : SIXTY_DAYS_SECONDS,
  );
  const nextBundle: IntegrationSecretBundle = {
    ...bundle,
    access_token: data.access_token,
    expires_at: nextExpiresAt,
  };
  await persistence.storeSecret(integrationId, nextBundle);
  await persistence.updateExpiresAt(integrationId, nextExpiresAt);
  return nextBundle.access_token;
}
