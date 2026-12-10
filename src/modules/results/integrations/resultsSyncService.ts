import { isSupabaseConfigured, supabase, SUPABASE_CONFIG_META } from '../../../app/supabase/config';
import type { OperationResult } from '../../../shared/types/domain';
import {
  getDefaultIntegrationStatuses,
  mapPublicRowsToSnapshots,
} from './providers';
import type {
  BrandIntegrationDailyRow,
  BrandIntegrationMediaRow,
  BrandIntegrationMetricsRow,
  IntegrationAccountSummary,
  IntegrationProviderId,
  IntegrationStatusSnapshot,
  IntegrationSyncResult,
  ProviderAvailabilityItem,
  PublicIntegrationRow,
} from './types';

export type FunctionInvoker = (
  functionName: string,
  options?: { method?: 'GET' | 'POST'; body?: Record<string, unknown> },
) => Promise<{ data: unknown; error: { message?: string } | null }>;

export type PublicRowsReader = (brandId: string) => Promise<PublicIntegrationRow[]>;

export const PORTAL_DAILY_METRICS_FILTER =
  'and(provider.eq.instagram,metric.in.(reach,views,total_interactions,reposts,likes,comments,shares,saves,profile_views,website_clicks)),and(provider.eq.meta_ads,metric.in.(reach,leads,spend,impressions,clicks))';

const DAILY_PAGE_SIZE = 1000;
const DAILY_MAX_PAGES = 25;

export interface DailySupabaseClientLike {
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

export async function fetchAllBrandDailyRows(
  client: DailySupabaseClientLike,
  brandId: string,
  pageSize = DAILY_PAGE_SIZE,
): Promise<BrandIntegrationDailyRow[]> {
  if (!brandId) return [];
  const safePageSize = Math.max(1, Math.min(pageSize, DAILY_PAGE_SIZE));
  const rows: BrandIntegrationDailyRow[] = [];

  for (let page = 0; page < DAILY_MAX_PAGES; page += 1) {
    const from = page * safePageSize;
    const to = from + safePageSize - 1;
    const { data, error } = await client
      .from('portal_integration_daily')
      .select('id, brand_id, provider, metric, date, value, breakdown_key')
      .eq('brand_id', brandId)
      .or(PORTAL_DAILY_METRICS_FILTER)
      .order('date', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to);

    if (error || !Array.isArray(data) || data.length === 0) {
      break;
    }
    rows.push(...(data as BrandIntegrationDailyRow[]));
    if (data.length < safePageSize) {
      break;
    }
  }

  return rows;
}

const defaultInvoker: FunctionInvoker = async (functionName, options) => {
  if (!isSupabaseConfigured) {
    return {
      data: null,
      error: { message: 'Serviço indisponível no modo offline.' },
    };
  }
  const { data, error } = await supabase.functions.invoke(functionName, {
    method: options?.method ?? 'POST',
    body: options?.body,
  });
  return { data, error };
};

export type CredentialFetchInvoker = (
  functionName: string,
  body: Record<string, unknown>,
) => Promise<{ data: unknown; error: { message?: string } | null }>;

const defaultCredentialInvoker: CredentialFetchInvoker = async (functionName, body) => {
  if (!isSupabaseConfigured) {
    return {
      data: null,
      error: { message: 'Serviço indisponível no modo offline.' },
    };
  }
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const accessToken = session?.access_token;
  if (!accessToken) {
    return {
      data: null,
      error: { message: 'Sessão inválida. Faça login novamente.' },
    };
  }

  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const anonKey = env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';
  const baseUrl = SUPABASE_CONFIG_META.url.replace(/\/+$/, '');

  const res = await fetch(`${baseUrl}/functions/v1/${functionName}`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
      ...(anonKey ? { apikey: anonKey } : {}),
    },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg =
      data && typeof data === 'object' && 'message' in data && typeof data.message === 'string'
        ? data.message
        : 'Não foi possível iniciar a conexão agora.';
    return { data, error: { message: msg } };
  }
  return { data, error: null };
};

const defaultPublicReader: PublicRowsReader = async (brandId) => {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('portal_integrations_public')
    .select('id, brand_id, provider, status, account_ref, token_expires_at, last_synced_at, last_error')
    .eq('brand_id', brandId);
  if (error || !Array.isArray(data)) return [];
  return data as PublicIntegrationRow[];
};

export interface ResultsIntegrationService {
  listProviderStatuses(brandId?: string, canManage?: boolean): Promise<IntegrationStatusSnapshot[]>;
  startConnection(
    brandId: string,
    provider: IntegrationProviderId,
  ): Promise<OperationResult<{ url: string }>>;
  connectWithKey(
    brandId: string,
    provider: IntegrationProviderId,
    key: string,
  ): Promise<OperationResult>;
  listAccounts(
    brandId: string,
    provider: IntegrationProviderId,
  ): Promise<OperationResult<{ accounts: IntegrationAccountSummary[]; message?: string }>>;
  selectAccount(
    brandId: string,
    provider: IntegrationProviderId,
    accountId: string,
  ): Promise<OperationResult<{ account: IntegrationAccountSummary }>>;
  disconnect(brandId: string, provider: IntegrationProviderId): Promise<OperationResult>;
  syncBrand(
    brandId: string,
    provider?: IntegrationProviderId,
    startIso?: string,
    endIso?: string,
  ): Promise<OperationResult<IntegrationSyncResult>>;
  listBrandIntegrationMetrics(brandId?: string): Promise<BrandIntegrationMetricsRow[]>;
  listBrandIntegrationDaily(brandId?: string): Promise<BrandIntegrationDailyRow[]>;
  listBrandIntegrationMedia(brandId?: string): Promise<BrandIntegrationMediaRow[]>;
}

export function createResultsIntegrationService(
  invoke: FunctionInvoker = defaultInvoker,
  readPublicRows: PublicRowsReader = defaultPublicReader,
  invokeCredentialed: CredentialFetchInvoker = defaultCredentialInvoker,
): ResultsIntegrationService {
  return {
    async listProviderStatuses(brandId, canManage = false) {
      if (!brandId) {
        return getDefaultIntegrationStatuses(canManage);
      }

      const [providersRes, rows] = await Promise.all([
        invoke('integrations-providers', { method: 'GET' }),
        readPublicRows(brandId),
      ]);

      const payload = (providersRes.data ?? {}) as {
        ok?: boolean;
        providers?: ProviderAvailabilityItem[];
      };

      const availability =
        !providersRes.error && payload.ok && Array.isArray(payload.providers)
          ? payload.providers
          : [];

      return mapPublicRowsToSnapshots({
        availability,
        rows,
        canManage,
      });
    },

    async startConnection(brandId, provider) {
      const { data, error } = await invokeCredentialed('integrations-oauth-start', {
        brandId,
        provider,
      });
      const payload = (data ?? {}) as { ok?: boolean; url?: string; message?: string };

      if (error || !payload.ok || !payload.url) {
        return {
          ok: false,
          message: payload.message ?? error?.message ?? 'Não foi possível iniciar a conexão agora.',
        };
      }
      return { ok: true, data: { url: payload.url } };
    },

    async connectWithKey(brandId, provider, key) {
      const { data, error } = await invoke('integrations-connect-key', {
        method: 'POST',
        body: { brandId, provider, key },
      });
      const payload = (data ?? {}) as { ok?: boolean; message?: string };
      if (error || !payload.ok) {
        return {
          ok: false,
          message: payload.message ?? 'Não foi possível conectar com esta chave.',
        };
      }
      return { ok: true };
    },

    async listAccounts(brandId, provider) {
      const { data, error } = await invoke('integrations-list-accounts', {
        method: 'POST',
        body: { brandId, provider },
      });
      const payload = (data ?? {}) as {
        ok?: boolean;
        accounts?: IntegrationAccountSummary[];
        message?: string;
      };
      if (error || !payload.ok || !Array.isArray(payload.accounts)) {
        return {
          ok: false,
          message: payload.message ?? 'Não foi possível listar as contas.',
        };
      }
      return { ok: true, data: { accounts: payload.accounts, message: payload.message } };
    },

    async selectAccount(brandId, provider, accountId) {
      const { data, error } = await invoke('integrations-select-account', {
        method: 'POST',
        body: { brandId, provider, accountId },
      });
      const payload = (data ?? {}) as {
        ok?: boolean;
        account?: IntegrationAccountSummary;
        message?: string;
      };
      if (error || !payload.ok || !payload.account) {
        return {
          ok: false,
          message: payload.message ?? 'Não foi possível selecionar a conta.',
        };
      }
      return { ok: true, data: { account: payload.account } };
    },

    async disconnect(brandId, provider) {
      const { data, error } = await invoke('integrations-disconnect', {
        method: 'POST',
        body: { brandId, provider },
      });
      const payload = (data ?? {}) as { ok?: boolean; message?: string };
      if (error || !payload.ok) {
        return {
          ok: false,
          message: payload.message ?? 'Não foi possível desconectar a conta.',
        };
      }
      return { ok: true };
    },

    async syncBrand(brandId, provider, startIso, endIso) {
      const { data, error } = await invoke('integrations-sync', {
        method: 'POST',
        body: {
          brandId,
          ...(provider ? { provider } : {}),
          ...(startIso ? { startIso } : {}),
          ...(endIso ? { endIso } : {}),
        },
      });
      const payload = (data ?? {}) as {
        ok?: boolean;
        synced?: IntegrationProviderId[];
        skipped?: Array<{ provider: IntegrationProviderId; reason: string }>;
        message?: string;
      };
      if (error || !payload.ok) {
        return {
          ok: false,
          message:
            payload.message ??
            error?.message ??
            'Não foi possível atualizar os dados agora.',
        };
      }
      return {
        ok: true,
        data: {
          synced: Array.isArray(payload.synced) ? payload.synced : [],
          skipped: Array.isArray(payload.skipped) ? payload.skipped : [],
        },
      };
    },

    async listBrandIntegrationMetrics(brandId) {
      if (!brandId || !isSupabaseConfigured) return [];
      const { data, error } = await supabase
        .from('portal_integration_metrics')
        .select('id, brand_id, provider, period_start, period_end, payload, synced_at')
        .eq('brand_id', brandId)
        .order('period_end', { ascending: false })
        .limit(60);
      if (error || !Array.isArray(data)) return [];
      return data as BrandIntegrationMetricsRow[];
    },

    async listBrandIntegrationDaily(brandId) {
      if (!brandId || !isSupabaseConfigured) return [];
      return fetchAllBrandDailyRows(supabase as unknown as DailySupabaseClientLike, brandId);
    },

    async listBrandIntegrationMedia(brandId) {
      if (!brandId || !isSupabaseConfigured) return [];
      const { data, error } = await supabase
        .from('portal_integration_media')
        .select('id, brand_id, provider, media_id, media_type, published_at, caption, permalink, thumbnail_url, metrics')
        .eq('brand_id', brandId)
        .order('published_at', { ascending: false })
        .limit(24);
      if (error || !Array.isArray(data)) return [];
      return data as BrandIntegrationMediaRow[];
    },
  };
}

export const resultsIntegrationService = createResultsIntegrationService();
