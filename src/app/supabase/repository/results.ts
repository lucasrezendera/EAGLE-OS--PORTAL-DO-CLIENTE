import type { BrandResults } from '../../../shared/types/domain';
import { supabase } from '../config';
import { normalizeAgencyAnalysis, normalizeBrandResultsKpis } from '../mappers';
import { throwIfError } from './shared';

export function buildBrandResultsUpsertPayload(
  brandId: string,
  results: Omit<BrandResults, 'brandId' | 'lastUpdatedAt'>,
  nowIso = new Date().toISOString(),
) {
  return {
    brand_id: brandId,
    last_updated_at: nowIso,
    period_label: results.periodLabel ?? '',
    kpis: normalizeBrandResultsKpis(results.kpis),
    timeline: Array.isArray(results.timeline) ? results.timeline : [],
    channels: Array.isArray(results.channels) ? results.channels : [],
    goals: Array.isArray(results.goals) ? results.goals : [],
    top_content: Array.isArray(results.topContent) ? results.topContent : [],
    agency_analysis: normalizeAgencyAnalysis(results.agencyAnalysis),
    unavailable_metrics: Array.isArray(results.unavailableMetrics)
      ? results.unavailableMetrics
      : [],
    reports: Array.isArray(results.reports) ? results.reports : [],
  };
}

export async function saveBrandResultsRecord(
  brandId: string,
  _updatedBy: string,
  results: Omit<BrandResults, 'brandId' | 'lastUpdatedAt'>,
  _exists?: boolean,
): Promise<void> {
  const { error } = await supabase
    .from('portal_brand_results')
    .upsert(buildBrandResultsUpsertPayload(brandId, results));

  throwIfError(error, 'Erro ao salvar resultados da marca');
}
