import { useCallback } from 'react';
import type { BrandResults, MonthlyReportRecord } from '../../../shared/types/domain';
import {
  createNotificationRecord,
  generateSafeId,
  saveBrandResultsRecord,
} from '../../supabase/portalRepository';
import { useToast } from '../ToastProvider';
import { useInternalStore } from './PortalStoreContext';

export function useResultsModule() {
  const { results, currentUser, activeBrand } = useInternalStore();
  const { pushToast } = useToast();

  const saveResults = useCallback(
    async (next: Omit<BrandResults, 'brandId' | 'lastUpdatedAt'>) => {
      if (!activeBrand.id) return { ok: false, error: 'Marca não selecionada.' };
      try {
        await saveBrandResultsRecord(activeBrand.id, currentUser.id, next, Boolean(results));
        pushToast({ tone: 'success', title: 'Indicadores de performance atualizados' });
        return { ok: true };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao salvar resultados.';
        pushToast({ tone: 'error', title: 'Erro ao salvar indicadores', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand.id, currentUser.id, results, pushToast],
  );

  const addMonthlyReport = useCallback(
    async (report: Omit<MonthlyReportRecord, 'id' | 'brandId'>) => {
      if (!activeBrand.id) return { ok: false, error: 'Marca não selecionada.' };
      const created: MonthlyReportRecord = {
        ...report,
        id: generateSafeId('rep'),
        brandId: activeBrand.id,
      };
      const base: Omit<BrandResults, 'brandId' | 'lastUpdatedAt'> = results
        ? {
            periodLabel: results.periodLabel,
            kpis: results.kpis,
            timeline: results.timeline,
            channels: results.channels,
            goals: results.goals,
            topContent: results.topContent,
            agencyAnalysis: results.agencyAnalysis,
            unavailableMetrics: results.unavailableMetrics,
            reports: [created, ...results.reports],
          }
        : {
            periodLabel: report.periodLabel,
            kpis: {
              qualifiedLeads: { value: 0, delta: 0, target: 100 },
              organicReach: { value: 0, delta: 0 },
              paidInvestment: { value: 0, delta: 0, roas: 0 },
              avgCpl: { value: 0, delta: 0 },
            },
            timeline: [],
            channels: [],
            goals: [],
            topContent: [],
            agencyAnalysis: {
              summary: report.summary,
              learnings: report.highlights,
              nextActions: [],
            },
            unavailableMetrics: [],
            reports: [created],
          };

      try {
        await saveBrandResultsRecord(activeBrand.id, currentUser.id, base, Boolean(results));
        await createNotificationRecord(activeBrand.id, currentUser.id, {
          category: 'report',
          title: `Novo relatório: ${report.periodLabel}`,
          description: report.summary.slice(0, 140),
          read: false,
          requiresAction: false,
          groupKey: `rep-${created.id}`,
          targetSection: 'results',
        }).catch(() => {});
        pushToast({ tone: 'success', title: 'Relatório publicado no histórico' });
        return { ok: true };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao salvar relatório.';
        pushToast({ tone: 'error', title: 'Erro ao salvar relatório', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand.id, currentUser.id, results, pushToast],
  );

  return { results, saveResults, addMonthlyReport };
}
