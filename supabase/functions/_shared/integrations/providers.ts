import { computePkceChallengeS256 } from './state.ts';
import type { EnvReader, FetchLike, IntegrationAuthType, IntegrationProviderId } from './types.ts';

export const META_GRAPH_API_VERSION = 'v27.0';
export const GOOGLE_ADS_API_VERSION = 'v26';

export const INTEGRATION_PROVIDER_IDS: readonly IntegrationProviderId[] = [
  'google_ads',
  'ga4',
  'meta_ads',
  'instagram',
];

export const SYNCABLE_INTEGRATION_STATUSES = ['connected', 'error'] as const;

export function isSyncableIntegrationStatus(status: string): boolean {
  return status === 'connected' || status === 'error';
}

export interface KeyValidationResult {
  ok: boolean;
  accountRef?: Record<string, unknown>;
  message?: string;
}

export interface ProviderDefinition {
  id: IntegrationProviderId;
  name: string;
  authType: IntegrationAuthType;
  clientIdEnvVar: string;
  clientSecretEnvVar: string;
  authorizeUrl: string;
  tokenUrl: string;
  scopes: readonly string[];
  scopeSeparator: ' ' | ',';
  requiredEnvVars: readonly string[];
  optionalEnvVars?: readonly string[];
  extraAuthorizeParams?: Record<string, string>;
  supportsPkce: boolean;
  validateKey?: (key: string, fetchFn: FetchLike) => Promise<KeyValidationResult>;
}

export const META_UNIFIED_SCOPES: readonly string[] = [
  'instagram_basic',
  'instagram_manage_insights',
  'pages_show_list',
  'pages_read_engagement',
  'ads_read',
  'business_management',
];

export const PROVIDER_REGISTRY: Record<IntegrationProviderId, ProviderDefinition> = {
  google_ads: {
    id: 'google_ads',
    name: 'Google Ads',
    authType: 'oauth',
    clientIdEnvVar: 'GOOGLE_INTEGRATIONS_CLIENT_ID',
    clientSecretEnvVar: 'GOOGLE_INTEGRATIONS_CLIENT_SECRET',
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scopes: ['https://www.googleapis.com/auth/adwords', 'openid', 'email'],
    scopeSeparator: ' ',
    requiredEnvVars: [
      'GOOGLE_INTEGRATIONS_CLIENT_ID',
      'GOOGLE_INTEGRATIONS_CLIENT_SECRET',
    ],
    optionalEnvVars: ['GOOGLE_ADS_DEVELOPER_TOKEN', 'GOOGLE_ADS_LOGIN_CUSTOMER_ID'],
    extraAuthorizeParams: {
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
    },
    supportsPkce: true,
  },
  ga4: {
    id: 'ga4',
    name: 'Google Analytics 4',
    authType: 'oauth',
    clientIdEnvVar: 'GOOGLE_INTEGRATIONS_CLIENT_ID',
    clientSecretEnvVar: 'GOOGLE_INTEGRATIONS_CLIENT_SECRET',
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scopes: ['https://www.googleapis.com/auth/analytics.readonly', 'openid', 'email'],
    scopeSeparator: ' ',
    requiredEnvVars: ['GOOGLE_INTEGRATIONS_CLIENT_ID', 'GOOGLE_INTEGRATIONS_CLIENT_SECRET'],
    extraAuthorizeParams: {
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
    },
    supportsPkce: true,
  },
  meta_ads: {
    id: 'meta_ads',
    name: 'Meta Ads',
    authType: 'oauth',
    clientIdEnvVar: 'META_APP_ID',
    clientSecretEnvVar: 'META_APP_SECRET',
    authorizeUrl: `https://www.facebook.com/${META_GRAPH_API_VERSION}/dialog/oauth`,
    tokenUrl: `https://graph.facebook.com/${META_GRAPH_API_VERSION}/oauth/access_token`,
    scopes: META_UNIFIED_SCOPES,
    scopeSeparator: ',',
    requiredEnvVars: ['META_APP_ID', 'META_APP_SECRET'],
    supportsPkce: true,
  },
  instagram: {
    id: 'instagram',
    name: 'Instagram Insights',
    authType: 'oauth',
    clientIdEnvVar: 'META_APP_ID',
    clientSecretEnvVar: 'META_APP_SECRET',
    authorizeUrl: `https://www.facebook.com/${META_GRAPH_API_VERSION}/dialog/oauth`,
    tokenUrl: `https://graph.facebook.com/${META_GRAPH_API_VERSION}/oauth/access_token`,
    scopes: META_UNIFIED_SCOPES,
    scopeSeparator: ',',
    requiredEnvVars: ['META_APP_ID', 'META_APP_SECRET'],
    supportsPkce: true,
  },
};

export function isIntegrationProviderId(value: string): value is IntegrationProviderId {
  return (
    value === 'google_ads' ||
    value === 'ga4' ||
    value === 'meta_ads' ||
    value === 'instagram'
  );
}

function hasEnv(env: EnvReader, key: string): boolean {
  const val = env(key);
  return typeof val === 'string' && val.trim().length > 0;
}

export function isProviderAvailable(providerId: IntegrationProviderId, env: EnvReader): boolean {
  const def = PROVIDER_REGISTRY[providerId];
  return def.requiredEnvVars.every((key) => hasEnv(env, key));
}

export function buildOAuthRedirectUri(env: EnvReader): string {
  const base = (env('SUPABASE_PUBLIC_URL') ?? env('SUPABASE_URL') ?? '').trim().replace(/\/+$/, '');
  return `${base}/functions/v1/integrations-oauth-callback`;
}

export async function buildAuthorizeUrl(
  providerId: IntegrationProviderId,
  state: string,
  codeVerifier: string,
  env: EnvReader,
): Promise<string> {
  const def = PROVIDER_REGISTRY[providerId];
  const clientId = (env(def.clientIdEnvVar) ?? '').trim();
  const redirectUri = buildOAuthRedirectUri(env);

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: def.scopes.join(def.scopeSeparator),
    state,
  });

  if (def.supportsPkce) {
    params.set('code_challenge', await computePkceChallengeS256(codeVerifier));
    params.set('code_challenge_method', 'S256');
  }

  if (def.extraAuthorizeParams) {
    for (const [k, v] of Object.entries(def.extraAuthorizeParams)) {
      params.set(k, v);
    }
  }

  return `${def.authorizeUrl}?${params.toString()}`;
}
