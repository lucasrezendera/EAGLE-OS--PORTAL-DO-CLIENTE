export type IntegrationProviderId = 'google_ads' | 'ga4' | 'meta_ads' | 'instagram';

export type IntegrationAuthType = 'oauth' | 'api_key';

export type IntegrationStatus =
  | 'pending_account'
  | 'connected'
  | 'expired'
  | 'error'
  | 'revoked';

export interface IntegrationAccountSummary {
  id: string;
  name: string;
  username?: string;
  pageId?: string;
}

export interface IntegrationAccountRef {
  display_name?: string;
  customer_id?: string;
  login_customer_id?: string;
  property_id?: string;
  ad_account_id?: string;
  ig_user_id?: string;
  username?: string;
  page_id?: string;
  meta_user_id?: string;
}

export interface IntegrationSecretBundle {
  access_token: string;
  refresh_token?: string;
  api_key?: string;
  expires_at?: string;
  token_type?: string;
}

export interface IntegrationRecord {
  id: string;
  brand_id: string;
  provider: IntegrationProviderId;
  status: IntegrationStatus;
  account_ref: IntegrationAccountRef;
  token_expires_at: string | null;
  last_synced_at: string | null;
  last_error: string | null;
}

export interface OAuthStatePayload {
  n: string; // nonce
  b: string; // brandId
  u: string; // userId
  p: IntegrationProviderId; // provider
  e: number; // exp unix seconds
}

export interface DailyMetricEntry {
  metric: string;
  date: string;
  value: number | null;
  breakdownKey?: string | null;
}

export interface MediaItemEntry {
  media_id: string;
  media_type: string;
  published_at: string | null;
  caption: string | null;
  permalink: string | null;
  thumbnail_url: string | null;
  metrics: Record<string, number | null>;
}

export interface SyncAdapterOutput {
  provider: IntegrationProviderId;
  channelName: string;
  origin: 'paid' | 'organic';
  impressions: number;
  clicks: number;
  leads: number;
  investment: number;
  reach: number;
  conversionRate: number;
  cpl?: number;
  timeline: Array<{
    label: string;
    leads: number;
    reach: number;
    investment?: number;
  }>;
  hasChannelData?: boolean;
  dailyEntries?: DailyMetricEntry[];
  mediaItems?: MediaItemEntry[];
  detail?: Record<string, unknown>;
}

export type EnvReader = (key: string) => string | undefined;
export type FetchLike = typeof fetch;
