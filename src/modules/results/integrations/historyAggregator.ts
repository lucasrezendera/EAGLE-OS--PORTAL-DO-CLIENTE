import type { PerformanceChartPoint } from '../../../shared/ui/PerformanceChart';
import type {
  AudienceBreakdownItem,
  AudienceDemographics,
  BrandIntegrationDailyRow,
  BrandIntegrationMetricsRow,
} from './types';

export type HistoryPeriodKey = '30d' | '90d' | '6m' | '12m';

export const HISTORY_PERIOD_OPTIONS: ReadonlyArray<{
  value: HistoryPeriodKey;
  label: string;
  days: number;
}> = [
  { value: '30d', label: '30 dias', days: 30 },
  { value: '90d', label: '90 dias', days: 90 },
  { value: '6m', label: '6 meses', days: 180 },
  { value: '12m', label: '12 meses', days: 365 },
];

const DAY_MS = 24 * 60 * 60 * 1000;

const MONTH_LABELS_PT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

export function computeDelta(
  current: number | null,
  previous: number | null,
  hasCompletePreviousCoverage = true,
): number | null {
  if (!hasCompletePreviousCoverage) return null;
  if (current === null || previous === null || previous < 10) return null;
  if (current > 0 && previous < current * 0.05) return null;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

function daysBetweenInclusive(startIso: string, endIso: string): number {
  const s = Date.parse(`${startIso}T00:00:00Z`);
  const e = Date.parse(`${endIso}T00:00:00Z`);
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return 0;
  return Math.floor((e - s) / DAY_MS) + 1;
}

/**
 * Seleciona blocos não sobrepostos dentro de [startIso, endIso] e calcula o peso proporcional
 * quando um bloco cruza a borda do período, evitando dupla contagem.
 */
export function selectNonOverlappingBlocks(
  blocks: readonly BrandIntegrationMetricsRow[],
  startIso: string,
  endIso: string,
): Array<{ row: BrandIntegrationMetricsRow; weight: number }> {
  const overlapping = blocks
    .filter((b) => b.period_end >= startIso && b.period_start <= endIso)
    .slice()
    .sort((a, b) => {
      const lenDiff =
        daysBetweenInclusive(b.period_start, b.period_end) -
        daysBetweenInclusive(a.period_start, a.period_end);
      if (lenDiff !== 0) return lenDiff;
      return b.synced_at.localeCompare(a.synced_at);
    });

  const selected: Array<{ row: BrandIntegrationMetricsRow; weight: number }> = [];
  const coveredIntervals: Array<{ start: string; end: string }> = [];

  for (const block of overlapping) {
    const hasOverlap = coveredIntervals.some(
      (iv) => block.period_start <= iv.end && block.period_end >= iv.start,
    );
    if (hasOverlap) continue;

    const totalDays = daysBetweenInclusive(block.period_start, block.period_end);
    if (totalDays <= 0) continue;

    const clippedStart = block.period_start < startIso ? startIso : block.period_start;
    const clippedEnd = block.period_end > endIso ? endIso : block.period_end;
    const overlapDays = daysBetweenInclusive(clippedStart, clippedEnd);
    if (overlapDays <= 0) continue;

    const weight = overlapDays / totalDays;
    selected.push({ row: block, weight });
    coveredIntervals.push({ start: block.period_start, end: block.period_end });
  }

  return selected;
}

function sumNullable(values: Array<number | null | undefined>): number | null {
  let hasAny = false;
  let total = 0;
  for (const v of values) {
    if (typeof v === 'number' && Number.isFinite(v)) {
      total += v;
      hasAny = true;
    }
  }
  return hasAny ? total : null;
}

function normalizeAudienceList(raw: unknown): AudienceBreakdownItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      key: String(item.key ?? ''),
      label: String(item.label ?? item.key ?? ''),
      value: typeof item.value === 'number' && Number.isFinite(item.value) ? item.value : 0,
      percent:
        typeof item.percent === 'number' && Number.isFinite(item.percent) ? item.percent : 0,
    }))
    .filter((item) => item.key && item.value > 0);
}

function normalizeAudienceDemographics(raw: unknown): AudienceDemographics | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const genderRaw = obj.gender as Record<string, unknown> | null | undefined;
  const gender =
    genderRaw && typeof genderRaw === 'object'
      ? {
          female: typeof genderRaw.female === 'number' ? genderRaw.female : 0,
          male: typeof genderRaw.male === 'number' ? genderRaw.male : 0,
          unknown: typeof genderRaw.unknown === 'number' ? genderRaw.unknown : 0,
          total: typeof genderRaw.total === 'number' ? genderRaw.total : 0,
        }
      : null;
  const ageGroups = normalizeAudienceList(obj.ageGroups);
  const topCities = normalizeAudienceList(obj.topCities);
  const topCountries = normalizeAudienceList(obj.topCountries);
  if (
    (!gender || gender.total <= 0) &&
    ageGroups.length === 0 &&
    topCities.length === 0 &&
    topCountries.length === 0
  ) {
    return null;
  }
  return {
    source: obj.source === 'instagram_reached' ? 'instagram_reached' : 'instagram_followers',
    gender: gender && gender.total > 0 ? gender : null,
    ageGroups,
    topCities,
    topCountries,
  };
}

export interface AggregatedHistoryResult {
  period: HistoryPeriodKey;
  startIso: string;
  endIso: string;
  instagram: {
    hasData: boolean;
    reach: number | null;
    reachDelta: number | null;
    reachIsBlockSum: boolean;
    paidReach: number | null;
    paidReachSource: 'instagram' | 'meta_ads_instagram' | null;
    paidReachIsBlockSum: boolean;
    views: number | null;
    viewsDelta: number | null;
    accountsEngaged: number | null;
    totalInteractions: number | null;
    interactionsDelta: number | null;
    followersCount: number | null;
    reposts: number | null;
    likes: number | null;
    comments: number | null;
    shares: number | null;
    saves: number | null;
    profileViews: number | null;
    websiteClicks: number | null;
    followType: Record<string, number> | null;
    mediaProductType: Record<string, number> | null;
    audience: AudienceDemographics | null;
  };
  metaAds: {
    hasData: boolean;
    spend: number | null;
    spendDelta: number | null;
    reach: number | null;
    impressions: number | null;
    clicks: number | null;
    leads: number | null;
    leadsDelta: number | null;
  };
  chartPoints: PerformanceChartPoint[];
  chartLabelMode: 'daily' | 'monthly';
}

export function aggregateIntegrationHistory(params: {
  dailyRows?: readonly BrandIntegrationDailyRow[] | null;
  metricsRows?: readonly BrandIntegrationMetricsRow[] | null;
  period: HistoryPeriodKey;
  nowIso?: string;
}): AggregatedHistoryResult {
  const dailyRows = Array.isArray(params.dailyRows) ? params.dailyRows : [];
  const metricsRows = Array.isArray(params.metricsRows) ? params.metricsRows : [];
  const periodSpec =
    HISTORY_PERIOD_OPTIONS.find((p) => p.value === params.period) ?? HISTORY_PERIOD_OPTIONS[0]!;

  const endIso = (params.nowIso ?? new Date().toISOString()).slice(0, 10);
  const endMs = Date.parse(`${endIso}T00:00:00Z`);
  const startMs = endMs - (periodSpec.days - 1) * DAY_MS;
  const startIso = new Date(startMs).toISOString().slice(0, 10);

  const prevEndMs = startMs - DAY_MS;
  const prevStartMs = prevEndMs - (periodSpec.days - 1) * DAY_MS;
  const prevStartIso = new Date(prevStartMs).toISOString().slice(0, 10);
  const prevEndIso = new Date(prevEndMs).toISOString().slice(0, 10);

  const inRange = (date: string, from: string, to: string) => date >= from && date <= to;

  // Meta Ads diário (preferência por dailyRows; fallback para metricsRows em 30d)
  const metaDailyCurr = dailyRows.filter(
    (r) => r.provider === 'meta_ads' && inRange(r.date, startIso, endIso),
  );
  const metaDailyPrev = dailyRows.filter(
    (r) => r.provider === 'meta_ads' && inRange(r.date, prevStartIso, prevEndIso),
  );

  const sumDaily = (rows: readonly BrandIntegrationDailyRow[], metric: string): number | null =>
    sumNullable(rows.filter((r) => r.metric === metric).map((r) => r.value));

  const metaAllBlocks = metricsRows.filter((m) => m.provider === 'meta_ads');
  const metaBlocksCurr = selectNonOverlappingBlocks(metaAllBlocks, startIso, endIso);
  const metaLatestPayload = (metaBlocksCurr[0]?.row.payload ?? {}) as Record<string, unknown>;

  const adsSpendCurr =
    sumDaily(metaDailyCurr, 'spend') ??
    (typeof metaLatestPayload.spend === 'number' ? metaLatestPayload.spend : null);
  const adsSpendPrev = sumDaily(metaDailyPrev, 'spend');
  const adsLeadsCurr =
    sumDaily(metaDailyCurr, 'leads') ??
    (typeof metaLatestPayload.leads === 'number' ? metaLatestPayload.leads : null);
  const adsLeadsPrev = sumDaily(metaDailyPrev, 'leads');

  // Meta Ads reach do período: usar alcance único do bloco (sem time_increment), nunca soma diária
  const sumMetaBlockReach = (
    blocks: readonly { row: BrandIntegrationMetricsRow; weight: number }[],
  ): number | null =>
    sumNullable(
      blocks.map(({ row, weight }) => {
        const val = (row.payload ?? {}).reach;
        return typeof val === 'number' ? Math.round(val * weight) : null;
      }),
    );
  const adsReachCurr =
    sumMetaBlockReach(metaBlocksCurr) ??
    (typeof metaLatestPayload.reach === 'number' ? metaLatestPayload.reach : null);
  const adsImpCurr =
    sumDaily(metaDailyCurr, 'impressions') ??
    (typeof metaLatestPayload.impressions === 'number' ? metaLatestPayload.impressions : null);
  const adsClicksCurr =
    sumDaily(metaDailyCurr, 'clicks') ??
    (typeof metaLatestPayload.clicks === 'number' ? metaLatestPayload.clicks : null);

  // Instagram blocos sem sobreposição em portal_integration_metrics (nunca soma reach/accounts_engaged diário!)
  const igAllBlocks = metricsRows.filter((m) => m.provider === 'instagram');
  const igBlocksCurr = selectNonOverlappingBlocks(igAllBlocks, startIso, endIso);
  const igBlocksPrev = selectNonOverlappingBlocks(igAllBlocks, prevStartIso, prevEndIso);

  const igDailyCurr = dailyRows.filter(
    (r) => r.provider === 'instagram' && inRange(r.date, startIso, endIso),
  );
  const igDailyPrev = dailyRows.filter(
    (r) => r.provider === 'instagram' && inRange(r.date, prevStartIso, prevEndIso),
  );

  const sumBlockField = (
    blocks: readonly { row: BrandIntegrationMetricsRow; weight: number }[],
    field: string,
  ): number | null =>
    sumNullable(
      blocks.map(({ row, weight }) => {
        const val = (row.payload ?? {})[field];
        return typeof val === 'number' ? Math.round(val * weight) : null;
      }),
    );

  const aggregateBreakdown = (
    blocks: readonly { row: BrandIntegrationMetricsRow; weight: number }[],
    key: 'follow_type' | 'media_product_type',
  ): Record<string, number> | null => {
    const acc: Record<string, number> = {};
    let hasAny = false;
    for (const { row, weight } of blocks) {
      const breakdowns = (row.payload ?? {}).breakdowns as
        | Record<string, Record<string, number> | null | undefined>
        | undefined;
      const map = breakdowns?.[key];
      if (!map || typeof map !== 'object') continue;
      for (const [dim, rawVal] of Object.entries(map)) {
        if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
          acc[dim] = (acc[dim] ?? 0) + Math.round(rawVal * weight);
          hasAny = true;
        }
      }
    }
    return hasAny ? acc : null;
  };

  // Cobertura real do período anterior (evita deltas enganosos quando a conta ainda não tinha atividade)
  const earliestProviderDate = (provider: 'instagram' | 'meta_ads'): string | null => {
    const dates: string[] = [];
    for (const r of dailyRows) {
      if (r.provider === provider && typeof r.value === 'number' && r.value > 0) {
        dates.push(r.date);
      }
    }
    for (const m of metricsRows) {
      if (m.provider !== provider) continue;
      const p = (m.payload ?? {}) as Record<string, unknown>;
      const hasNonZero =
        (typeof p.reach === 'number' && p.reach > 0) ||
        (typeof p.views === 'number' && p.views > 0) ||
        (typeof p.spend === 'number' && p.spend > 0);
      if (hasNonZero) dates.push(m.period_start);
    }
    if (dates.length === 0) return null;
    return dates.sort((a, b) => a.localeCompare(b))[0] ?? null;
  };

  const igEarliestActive = earliestProviderDate('instagram');
  const igHasPrevCoverage = Boolean(igEarliestActive && igEarliestActive <= prevEndIso && igEarliestActive <= prevStartIso);

  const metaEarliestActive = earliestProviderDate('meta_ads');
  const metaHasPrevCoverage = Boolean(metaEarliestActive && metaEarliestActive <= prevStartIso);

  const igReachCurr = sumBlockField(igBlocksCurr, 'reach');
  const igReachPrev = sumBlockField(igBlocksPrev, 'reach');
  const igViewsCurr = sumBlockField(igBlocksCurr, 'views') ?? sumDaily(igDailyCurr, 'views');
  const igViewsPrev = sumBlockField(igBlocksPrev, 'views') ?? sumDaily(igDailyPrev, 'views');
  const igInterCurr =
    sumBlockField(igBlocksCurr, 'total_interactions') ?? sumDaily(igDailyCurr, 'total_interactions');
  const igInterPrev =
    sumBlockField(igBlocksPrev, 'total_interactions') ?? sumDaily(igDailyPrev, 'total_interactions');

  const latestIgPayload = (igBlocksCurr[0]?.row.payload ?? {}) as Record<string, unknown>;

  const latestAudience =
    normalizeAudienceDemographics(latestIgPayload.audience) ??
    igAllBlocks
      .slice()
      .sort((a, b) => b.period_end.localeCompare(a.period_end))
      .map((b) => normalizeAudienceDemographics((b.payload ?? {}).audience))
      .find((a) => a !== null) ??
    null;

  // Parcela via anúncios do alcance do Instagram:
  // 1) reach_breakdowns.media_product_type.AD do Instagram (nunca breakdowns.media_product_type de views!)
  //    Só exibe se TODOS os blocos selecionados com atividade (reach > 0) tiverem o breakdown.
  //    Blocos com reach === 0 (conta sem atividade) contam como AD = 0 sem precisar de breakdown.
  // 2) instagram_reach do Meta Ads (publisher_platform=instagram, nunca reach total do Meta Ads),
  //    somente se cobrir os blocos ativos / período selecionado.
  let igPaidReach: number | null = null;
  let igPaidReachSource: 'instagram' | 'meta_ads_instagram' | null = null;
  let igPaidReachIsBlockSum = false;

  if (igBlocksCurr.length > 0) {
    let igAllCovered = true;
    let igAdSum = 0;

    for (const { row, weight } of igBlocksCurr) {
      const payload = (row.payload ?? {}) as Record<string, unknown>;
      const reachBreakdowns = payload.reach_breakdowns as
        | Record<string, Record<string, unknown> | null | undefined>
        | undefined;
      const adVal = reachBreakdowns?.media_product_type?.AD;
      if (typeof adVal === 'number' && Number.isFinite(adVal)) {
        igAdSum += Math.round(adVal * weight);
      } else if (typeof payload.reach === 'number' && payload.reach === 0) {
        // Bloco sem atividade no Instagram (reach 0) não precisa de breakdown
        igAdSum += 0;
      } else {
        igAllCovered = false;
        break;
      }
    }

    if (igAllCovered) {
      igPaidReach = igAdSum;
      igPaidReachSource = 'instagram';
      igPaidReachIsBlockSum = igBlocksCurr.length > 1;
    } else if (metaBlocksCurr.length > 0) {
      let metaAllCovered = true;
      let metaAdSum = 0;
      let metaCoveredDays = 0;
      let hasAnyMetaIgReach = false;

      for (const { row, weight } of metaBlocksCurr) {
        const payload = (row.payload ?? {}) as Record<string, unknown>;
        const igAdsReach = payload.instagram_reach;
        const clippedStart = row.period_start < startIso ? startIso : row.period_start;
        const clippedEnd = row.period_end > endIso ? endIso : row.period_end;
        metaCoveredDays += daysBetweenInclusive(clippedStart, clippedEnd);

        if (typeof igAdsReach === 'number' && Number.isFinite(igAdsReach)) {
          metaAdSum += Math.round(igAdsReach * weight);
          hasAnyMetaIgReach = true;
        } else if (typeof payload.reach === 'number' && payload.reach === 0) {
          metaAdSum += 0;
        } else {
          metaAllCovered = false;
          break;
        }
      }

      if (metaAllCovered && hasAnyMetaIgReach && metaCoveredDays >= periodSpec.days - 5) {
        igPaidReach = metaAdSum;
        igPaidReachSource = 'meta_ads_instagram';
        igPaidReachIsBlockSum = metaBlocksCurr.length > 1;
      }
    }
  }

  // Gráfico de evolução: diário (30d/90d) ou agrupado por mês (6m/12m)
  const isMonthly = params.period === '6m' || params.period === '12m';
  const byBucket = new Map<
    string,
    { currentLeads: number; organicReach: number; paidReach: number; investment: number }
  >();
  for (const row of dailyRows) {
    if (!inRange(row.date, startIso, endIso) || typeof row.value !== 'number') continue;
    const bucketKey = isMonthly ? row.date.slice(0, 7) : row.date;
    const entry = byBucket.get(bucketKey) ?? {
      currentLeads: 0,
      organicReach: 0,
      paidReach: 0,
      investment: 0,
    };
    if (row.provider === 'instagram' && row.metric === 'reach') {
      entry.organicReach += row.value;
    } else if (row.provider === 'meta_ads' && row.metric === 'reach') {
      entry.paidReach += row.value;
    } else if (row.provider === 'meta_ads' && row.metric === 'leads') {
      entry.currentLeads += row.value;
    } else if (row.provider === 'meta_ads' && row.metric === 'spend') {
      entry.investment += row.value;
    }
    byBucket.set(bucketKey, entry);
  }

  const chartPoints: PerformanceChartPoint[] = Array.from(byBucket.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .filter(([, val]) =>
      !isMonthly || val.organicReach > 0 || val.paidReach > 0 || val.currentLeads > 0 || val.investment > 0,
    )
    .map(([key, val]) => {
      const label = isMonthly
        ? `${MONTH_LABELS_PT[Number(key.slice(5, 7)) - 1] ?? key.slice(5, 7)}/${key.slice(2, 4)}`
        : `${key.slice(8, 10)}/${key.slice(5, 7)}`;
      return {
        label,
        currentLeads: Math.round(val.currentLeads),
        previousLeads: 0,
        organicReach: Math.round(val.organicReach),
        paidReach: Math.round(val.paidReach),
        investment: Number(val.investment.toFixed(2)),
      };
    });

  return {
    period: params.period,
    startIso,
    endIso,
    instagram: {
      hasData: igBlocksCurr.length > 0,
      reach: igReachCurr,
      reachDelta: computeDelta(igReachCurr, igReachPrev, igHasPrevCoverage),
      reachIsBlockSum: igBlocksCurr.length > 1 || (params.period !== '30d' && igReachCurr !== null),
      paidReach: igPaidReach,
      paidReachSource: igPaidReachSource,
      paidReachIsBlockSum: igPaidReachIsBlockSum,
      views: igViewsCurr,
      viewsDelta: computeDelta(igViewsCurr, igViewsPrev, igHasPrevCoverage),
      accountsEngaged: sumBlockField(igBlocksCurr, 'accounts_engaged'),
      totalInteractions: igInterCurr,
      interactionsDelta: computeDelta(igInterCurr, igInterPrev, igHasPrevCoverage),
      followersCount:
        typeof latestIgPayload.followers_count === 'number'
          ? latestIgPayload.followers_count
          : null,
      reposts: sumBlockField(igBlocksCurr, 'reposts') ?? sumDaily(igDailyCurr, 'reposts'),
      likes: sumBlockField(igBlocksCurr, 'likes') ?? sumDaily(igDailyCurr, 'likes'),
      comments: sumBlockField(igBlocksCurr, 'comments') ?? sumDaily(igDailyCurr, 'comments'),
      shares: sumBlockField(igBlocksCurr, 'shares') ?? sumDaily(igDailyCurr, 'shares'),
      saves: sumBlockField(igBlocksCurr, 'saves') ?? sumDaily(igDailyCurr, 'saves'),
      profileViews:
        sumBlockField(igBlocksCurr, 'profile_views') ?? sumDaily(igDailyCurr, 'profile_views'),
      websiteClicks:
        sumBlockField(igBlocksCurr, 'website_clicks') ?? sumDaily(igDailyCurr, 'website_clicks'),
      followType: aggregateBreakdown(igBlocksCurr, 'follow_type'),
      mediaProductType: aggregateBreakdown(igBlocksCurr, 'media_product_type'),
      audience: latestAudience,
    },
    metaAds: {
      hasData: metaDailyCurr.length > 0 || metaBlocksCurr.length > 0,
      spend: adsSpendCurr !== null ? Number(adsSpendCurr.toFixed(2)) : null,
      spendDelta: computeDelta(adsSpendCurr, adsSpendPrev, metaHasPrevCoverage),
      reach: adsReachCurr,
      impressions: adsImpCurr,
      clicks: adsClicksCurr,
      leads: adsLeadsCurr,
      leadsDelta: computeDelta(adsLeadsCurr, adsLeadsPrev, metaHasPrevCoverage),
    },
    chartPoints,
    chartLabelMode: isMonthly ? 'monthly' : 'daily',
  };
}
