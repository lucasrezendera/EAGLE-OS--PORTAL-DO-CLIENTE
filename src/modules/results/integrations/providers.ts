import type {
  IntegrationAccountRef,
  IntegrationAuthType,
  IntegrationCategory,
  IntegrationConnectionStatus,
  IntegrationProviderId,
  IntegrationStatusSnapshot,
  ProviderAvailabilityItem,
  PublicIntegrationRow,
} from './types';

export interface ProviderDescriptor {
  id: IntegrationProviderId;
  name: string;
  category: IntegrationCategory;
  authType: IntegrationAuthType;
  description: string;
}

export const PROVIDER_DESCRIPTORS: readonly ProviderDescriptor[] = [
  {
    id: 'google_ads',
    name: 'Google Ads',
    category: 'paid_media',
    authType: 'oauth',
    description: 'Veja investimento, cliques e leads das suas campanhas.',
  },
  {
    id: 'ga4',
    name: 'Google Analytics 4',
    category: 'analytics',
    authType: 'oauth',
    description: 'Acompanhe sessões, usuários e conversões do seu site.',
  },
  {
    id: 'meta_ads',
    name: 'Meta Ads',
    category: 'paid_media',
    authType: 'oauth',
    description: 'Acompanhe alcance, cliques, investimento e resultados.',
  },
  {
    id: 'instagram',
    name: 'Instagram Insights',
    category: 'organic_social',
    authType: 'oauth',
    description: 'Veja alcance, seguidores e interações do perfil.',
  },
];

export const PROVIDER_NAME_MAP: Record<IntegrationProviderId, string> = {
  google_ads: 'Google Ads',
  ga4: 'Google Analytics 4',
  meta_ads: 'Meta Ads',
  instagram: 'Instagram Insights',
};

export function resolveStatusLabel(
  status: IntegrationConnectionStatus,
  available: boolean,
): string {
  if (!available) return 'Em breve';
  if (status === 'connected') return 'Conectado';
  if (status === 'pending_account') return 'Selecionar conta';
  if (status === 'expired' || status === 'revoked') return 'Reconectar';
  if (status === 'error') return 'Atenção';
  return 'Não conectado';
}

export function extractAccountId(
  provider: IntegrationProviderId,
  ref?: IntegrationAccountRef | null,
): string | null {
  if (!ref) return null;
  if (provider === 'google_ads') return ref.customer_id ?? null;
  if (provider === 'ga4') return ref.property_id ?? null;
  if (provider === 'meta_ads') return ref.ad_account_id ?? null;
  return ref.ig_user_id ?? null;
}

export function formatLastSyncRelative(
  lastSyncedAt: string | null,
  nowMs = Date.now(),
): string | null {
  if (!lastSyncedAt) return null;
  const ts = Date.parse(lastSyncedAt);
  if (!Number.isFinite(ts)) return null;
  const diffMin = Math.max(0, Math.floor((nowMs - ts) / 60_000));
  if (diffMin < 1) return 'Última sincronização agora mesmo';
  if (diffMin < 60) return `Última sincronização há ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Última sincronização há ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  return diffDays === 1
    ? 'Última sincronização há 1 dia'
    : `Última sincronização há ${diffDays} dias`;
}

export function getDefaultIntegrationStatuses(canManage = false): IntegrationStatusSnapshot[] {
  return PROVIDER_DESCRIPTORS.map((descriptor) => ({
    id: descriptor.id,
    name: descriptor.name,
    category: descriptor.category,
    authType: descriptor.authType,
    description: descriptor.description,
    available: false,
    status: 'disconnected',
    statusLabel: 'Em breve',
    accountName: null,
    externalAccountId: null,
    canManage,
    lastSyncedAt: null,
    lastError: null,
  }));
}

export function mapPublicRowsToSnapshots(params: {
  availability: readonly ProviderAvailabilityItem[];
  rows: readonly PublicIntegrationRow[];
  canManage: boolean;
}): IntegrationStatusSnapshot[] {
  const availMap = new Map<IntegrationProviderId, boolean>(
    params.availability.map((item) => [item.provider, Boolean(item.available)]),
  );
  const rowMap = new Map<IntegrationProviderId, PublicIntegrationRow>(
    params.rows.map((row) => [row.provider, row]),
  );

  return PROVIDER_DESCRIPTORS.map((descriptor) => {
    const available = availMap.get(descriptor.id) ?? false;
    const row = rowMap.get(descriptor.id);
    const status: IntegrationConnectionStatus = row?.status ?? 'disconnected';

    return {
      id: descriptor.id,
      name: descriptor.name,
      category: descriptor.category,
      authType: descriptor.authType,
      description: descriptor.description,
      available,
      status,
      statusLabel: resolveStatusLabel(status, available),
      accountName: row?.account_ref?.display_name ?? null,
      externalAccountId: extractAccountId(descriptor.id, row?.account_ref),
      canManage: params.canManage,
      lastSyncedAt: row?.last_synced_at ?? null,
      lastError: row?.last_error ?? null,
    };
  });
}
