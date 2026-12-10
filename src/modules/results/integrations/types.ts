export type IntegrationProviderId = 'meta_ads' | 'google_ads' | 'ga4' | 'instagram';

export type IntegrationCategory = 'paid_media' | 'analytics' | 'organic_social';

export type IntegrationAuthType = 'oauth' | 'api_key';

export type IntegrationConnectionStatus =
  | 'disconnected'
  | 'pending_account'
  | 'connected'
  | 'expired'
  | 'error'
  | 'revoked';

export interface IntegrationAccountSummary {
  id: string;
  name: string;
}

export interface IntegrationAccountRef {
  display_name?: string;
  customer_id?: string;
  login_customer_id?: string;
  property_id?: string;
  ad_account_id?: string;
  ig_user_id?: string;
}

export interface PublicIntegrationRow {
  id: string;
  brand_id: string;
  provider: IntegrationProviderId;
  status: Exclude<IntegrationConnectionStatus, 'disconnected'>;
  account_ref: IntegrationAccountRef;
  token_expires_at: string | null;
  last_synced_at: string | null;
  last_error: string | null;
}

export interface ProviderAvailabilityItem {
  provider: IntegrationProviderId;
  available: boolean;
}

export interface IntegrationStatusSnapshot {
  id: IntegrationProviderId;
  name: string;
  category: IntegrationCategory;
  authType: IntegrationAuthType;
  description: string;
  available: boolean;
  status: IntegrationConnectionStatus;
  statusLabel: string;
  accountName: string | null;
  externalAccountId: string | null;
  canManage: boolean;
  lastSyncedAt: string | null;
  lastError: string | null;
}

export interface IntegrationSyncResult {
  synced: IntegrationProviderId[];
  skipped: Array<{ provider: IntegrationProviderId; reason: string }>;
}

export interface BrandIntegrationMetricsRow {
  id: string;
  brand_id: string;
  provider: IntegrationProviderId;
  period_start: string;
  period_end: string;
  payload: Record<string, unknown>;
  synced_at: string;
}

export interface BrandIntegrationDailyRow {
  id: string;
  brand_id: string;
  provider: IntegrationProviderId;
  metric: string;
  date: string;
  value: number | null;
  breakdown_key: string | null;
}

export interface BrandIntegrationMediaRow {
  id: string;
  brand_id: string;
  provider: 'meta_ads' | 'instagram';
  media_id: string;
  media_type: string;
  published_at: string | null;
  caption: string | null;
  permalink: string | null;
  thumbnail_url: string | null;
  metrics: Record<string, number | null>;
}

export interface AudienceBreakdownItem {
  key: string;
  label: string;
  value: number;
  percent: number;
}

export interface AudienceDemographics {
  source: 'instagram_followers' | 'instagram_reached';
  gender: {
    female: number;
    male: number;
    unknown: number;
    total: number;
  } | null;
  ageGroups: AudienceBreakdownItem[];
  topCities: AudienceBreakdownItem[];
  topCountries: AudienceBreakdownItem[];
}
