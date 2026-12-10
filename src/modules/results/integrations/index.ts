export {
  extractAccountId,
  formatLastSyncRelative,
  getDefaultIntegrationStatuses,
  mapPublicRowsToSnapshots,
  PROVIDER_DESCRIPTORS,
  PROVIDER_NAME_MAP,
  resolveStatusLabel,
} from './providers';
export {
  createResultsIntegrationService,
  resultsIntegrationService,
  type FunctionInvoker,
  type PublicRowsReader,
  type ResultsIntegrationService,
} from './resultsSyncService';
export {
  aggregateIntegrationHistory,
  computeDelta,
  HISTORY_PERIOD_OPTIONS,
  selectNonOverlappingBlocks,
  type AggregatedHistoryResult,
  type HistoryPeriodKey,
} from './historyAggregator';
export type {
  AudienceBreakdownItem,
  AudienceDemographics,
  BrandIntegrationDailyRow,
  BrandIntegrationMediaRow,
  BrandIntegrationMetricsRow,
  IntegrationAccountRef,
  IntegrationAccountSummary,
  IntegrationAuthType,
  IntegrationCategory,
  IntegrationConnectionStatus,
  IntegrationProviderId,
  IntegrationStatusSnapshot,
  IntegrationSyncResult,
  ProviderAvailabilityItem,
  PublicIntegrationRow,
} from './types';
