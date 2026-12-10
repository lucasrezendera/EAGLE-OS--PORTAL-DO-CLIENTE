import {
  CORS_HEADERS,
  ProviderFriendlyError,
  SYNCABLE_INTEGRATION_STATUSES,
  TokenExpiredError,
  backfillReachBreakdownsForBlocks,
  buildBackfillChunks,
  buildInstagramDailySyncPlan,
  computeSyncedBrandResultsTotals,
  createVaultTokenPersistence,
  extractAccountIdFromRef,
  fetchInstagramDailyTotalValues,
  fetchInstagramMediaItems,
  fetchInstagramReachBreakdownForBlock,
  fetchMetaAdsInstagramReachForBlock,
  fetchProviderSyncMetrics,
  fetchSyncTimelineDailyRows,
  getValidAccessToken,
  isIntegrationProviderId,
  isProviderAvailable,
  isTwoYearLimitError,
  jsonResponse,
  pickDeterministicLatestInstagramReach,
  readVaultSecret,
  requireIntegrationAdmin,
  resolveInstagramPaidReachShare,
  type DailyMetricEntry,
  type IntegrationAccountRef,
  type IntegrationProviderId,
  type SyncAdapterOutput,
} from '../_shared/integrations/index.ts';
import { createAdminClient, createIntegrationRoleDb } from '../_shared/integrations/supabase-admin.ts';

function defaultDateRange(): { startIso: string; endIso: string } {
  const end = new Date();
  const start = new Date(end.getTime() - 29 * 24 * 60 * 60 * 1000);
  return {
    startIso: start.toISOString().slice(0, 10),
    endIso: end.toISOString().slice(0, 10),
  };
}

function isIsoDate(v: unknown): v is string {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.trim());
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'method_not_allowed', message: 'Método não permitido.' }, 405);
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      brandId?: string;
      provider?: string;
      startIso?: string;
      endIso?: string;
    };

    const brandId = typeof body.brandId === 'string' ? body.brandId.trim() : '';
    const providerFilter =
      typeof body.provider === 'string' && body.provider.trim().length > 0
        ? body.provider.trim()
        : null;

    if (!brandId || (providerFilter && !isIntegrationProviderId(providerFilter))) {
      return jsonResponse({ ok: false, error: 'invalid_request', message: 'Dados inválidos.' }, 400);
    }

    const supabaseAdmin = createAdminClient();
    const roleDb = createIntegrationRoleDb(supabaseAdmin);
    const auth = await requireIntegrationAdmin({ req, db: roleDb, brandId });
    if (auth instanceof Response) return auth;

    const defaults = defaultDateRange();
    const startIso = isIsoDate(body.startIso) ? body.startIso.trim() : defaults.startIso;
    const endIso = isIsoDate(body.endIso) ? body.endIso.trim() : defaults.endIso;

    let query = supabaseAdmin
      .from('portal_integrations')
      .select('id, provider, status, account_ref, backfill_state')
      .eq('brand_id', brandId)
      .in('status', [...SYNCABLE_INTEGRATION_STATUSES]);

    if (providerFilter) {
      query = query.eq('provider', providerFilter);
    }

    const { data: rows, error: listErr } = await query;
    if (listErr) throw new Error(listErr.message);

    const env = (key: string) => Deno.env.get(key);
    const persistence = createVaultTokenPersistence(supabaseAdmin);

    const synced: IntegrationProviderId[] = [];
    const skipped: Array<{ provider: IntegrationProviderId; reason: string }> = [];
    const outputs: SyncAdapterOutput[] = [];

    for (const row of rows ?? []) {
      const provider = String(row.provider) as IntegrationProviderId;
      if (!isProviderAvailable(provider, env)) {
        skipped.push({ provider, reason: 'Conector ainda não disponível.' });
        continue;
      }

      try {
        const bundle = await readVaultSecret(supabaseAdmin, row.id);
        if (!bundle) {
          await persistence.markExpired(row.id, 'Reconecte sua conta para continuar atualizando os dados.');
          skipped.push({ provider, reason: 'Reconecte sua conta.' });
          continue;
        }

        const accessToken = await getValidAccessToken({
          integrationId: row.id,
          provider,
          bundle,
          env,
          persistence,
        });

        const output = await fetchProviderSyncMetrics({
          provider,
          accountRef: (row.account_ref as IntegrationAccountRef | null) ?? {},
          accessToken,
          startIso,
          endIso,
          env,
        });

        const syncedAt = new Date().toISOString();
        const accountRef = (row.account_ref as IntegrationAccountRef | null) ?? {};

        const upsertDailyEntries = async (entries?: DailyMetricEntry[]) => {
          if (!entries || entries.length === 0) return;
          const rowsToUpsert = entries.map((e) => ({
            brand_id: brandId,
            provider,
            metric: e.metric,
            date: e.date,
            value: e.value,
            breakdown_key: e.breakdownKey ?? null,
            synced_at: syncedAt,
          }));
          await supabaseAdmin
            .from('portal_integration_daily')
            .upsert(rowsToUpsert, {
              onConflict: 'brand_id,provider,metric,date,breakdown_key',
            });
        };

        await upsertDailyEntries(output.dailyEntries);

        await supabaseAdmin
          .from('portal_integration_metrics')
          .upsert(
            {
              brand_id: brandId,
              provider,
              period_start: startIso,
              period_end: endIso,
              payload: output.detail ?? {
                impressions: output.impressions,
                clicks: output.clicks,
                leads: output.leads,
                investment: output.investment,
                reach: output.reach,
                conversionRate: output.conversionRate,
                cpl: output.cpl ?? null,
              },
              synced_at: syncedAt,
            },
            { onConflict: 'brand_id,provider,period_start,period_end' },
          );

        // Backfill em lotes retomáveis dentro do orçamento de tempo (~40s)
        const BACKFILL_TIME_BUDGET_MS = 40_000;
        const syncStartedAt = Date.now();
        const prevBackfill = (row.backfill_state as Record<string, unknown> | null) ?? {};
        let nextBackfill: Record<string, unknown> = { ...prevBackfill };

        // 1) Backfill de blocos (apenas enquanto status !== 'complete')
        if (
          (provider === 'instagram' || provider === 'meta_ads') &&
          prevBackfill.status !== 'complete'
        ) {
          let oldestSynced =
            typeof prevBackfill.oldest_synced_date === 'string'
              ? prevBackfill.oldest_synced_date
              : startIso;
          let blocksDone = Number(prevBackfill.blocks_done ?? 0);
          let hitTwoYearLimit = false;
          let noMoreBlocks = false;
          let transientError: string | null = null;

          while (Date.now() - syncStartedAt < BACKFILL_TIME_BUDGET_MS) {
            const chunks = buildBackfillChunks({
              endIso,
              oldestSyncedDate: oldestSynced,
              maxBlocksPerBatch: provider === 'instagram' ? 4 : 2,
              maxHistoryDays: provider === 'meta_ads' ? 1125 : 730,
              chunkDays: provider === 'instagram' ? 30 : 180,
            });

            if (chunks.length === 0) {
              noMoreBlocks = true;
              break;
            }

            let stoppedByError = false;
            for (const chunk of chunks) {
              if (Date.now() - syncStartedAt >= BACKFILL_TIME_BUDGET_MS) break;
              try {
                const blockOut = await fetchProviderSyncMetrics({
                  provider,
                  accountRef,
                  accessToken,
                  startIso: chunk.startIso,
                  endIso: chunk.endIso,
                  env,
                });
                await upsertDailyEntries(blockOut.dailyEntries);
                await supabaseAdmin.from('portal_integration_metrics').upsert(
                  {
                    brand_id: brandId,
                    provider,
                    period_start: chunk.startIso,
                    period_end: chunk.endIso,
                    payload: blockOut.detail ?? {},
                    synced_at: syncedAt,
                  },
                  { onConflict: 'brand_id,provider,period_start,period_end' },
                );
                oldestSynced = chunk.startIso;
                blocksDone += 1;
              } catch (bfErr) {
                if (bfErr instanceof ProviderFriendlyError && bfErr.isAuthError) {
                  throw bfErr;
                }
                const msg = bfErr instanceof Error ? bfErr.message : '';
                if (
                  (bfErr instanceof ProviderFriendlyError && bfErr.code === 'two_year_limit') ||
                  isTwoYearLimitError(msg)
                ) {
                  hitTwoYearLimit = true;
                } else {
                  transientError = msg || 'Falha temporária no histórico.';
                  console.warn('[integrations-sync] backfill transient error:', provider, transientError);
                }
                stoppedByError = true;
                break;
              }
            }

            if (stoppedByError || hitTwoYearLimit) break;
          }

          nextBackfill = {
            ...nextBackfill,
            status: hitTwoYearLimit || noMoreBlocks ? 'complete' : 'in_progress',
            oldest_synced_date: oldestSynced,
            blocks_done: blocksDone,
            last_batch_at: syncedAt,
            ...(transientError ? { last_error: transientError } : {}),
          };
        }

        // 1b) Backfill de reach_breakdowns (Instagram) / instagram_reach (Meta Ads) em blocos antigos
        if (
          (provider === 'instagram' || provider === 'meta_ads') &&
          prevBackfill.reach_breakdown_status !== 'complete'
        ) {
          const providerAccountId = extractAccountIdFromRef(provider, accountRef);
          if (providerAccountId) {
            try {
              const { data: existingBlocks } = await supabaseAdmin
                .from('portal_integration_metrics')
                .select('id, period_start, period_end, payload')
                .eq('brand_id', brandId)
                .eq('provider', provider)
                .order('period_end', { ascending: false })
                .limit(120);

              const { nextBackfillPatch } = await backfillReachBreakdownsForBlocks({
                provider,
                blocks: (existingBlocks ?? []) as Array<{
                  id: string;
                  period_start: string;
                  period_end: string;
                  payload: Record<string, unknown> | null;
                }>,
                prevBackfillState: prevBackfill,
                endIso,
                timeBudgetMs: 12_000,
                fetchBlockValue: (block) =>
                  provider === 'instagram'
                    ? fetchInstagramReachBreakdownForBlock({
                        accountId: providerAccountId,
                        accessToken,
                        startIso: block.period_start,
                        endIso: block.period_end,
                      })
                    : fetchMetaAdsInstagramReachForBlock({
                        accountId: providerAccountId,
                        accessToken,
                        startIso: block.period_start,
                        endIso: block.period_end,
                      }),
                updateBlockPayload: async (id, nextPayload) => {
                  await supabaseAdmin
                    .from('portal_integration_metrics')
                    .update({ payload: nextPayload })
                    .eq('id', id);
                },
              });

              nextBackfill = {
                ...nextBackfill,
                ...nextBackfillPatch,
              };
            } catch (rbErr) {
              console.warn('[integrations-sync] reach_breakdown backfill skipped:', provider, rbErr);
            }
          }
        }

        // 2) Instagram: valores diários (1 chamada/dia com metric_type=total_value)
        // Desacoplado do status dos blocos: roda em todo sync enquanto daily_status !== 'complete'
        if (provider === 'instagram') {
          const igId = extractAccountIdFromRef('instagram', accountRef);
          if (igId) {
            const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
            const dailyStartMs = Date.now();
            const DAILY_BUDGET_MS = 25_000;
            let dailyOldestSynced =
              typeof prevBackfill.daily_oldest_synced_date === 'string'
                ? prevBackfill.daily_oldest_synced_date
                : endIso;

            const plan = buildInstagramDailySyncPlan({
              endIso,
              dailyOldestSynced,
              maxHistoryDays: 90,
            });

            // Sempre atualiza os últimos 3 dias
            for (const dateIso of plan.recentDates) {
              if (Date.now() - dailyStartMs >= DAILY_BUDGET_MS) break;
              try {
                const dayEntries = await fetchInstagramDailyTotalValues({
                  accountId: igId,
                  accessToken,
                  dateIso,
                });
                await upsertDailyEntries(dayEntries);
                await sleep(100);
              } catch (dayErr) {
                if (dayErr instanceof ProviderFriendlyError && dayErr.isAuthError) {
                  throw dayErr;
                }
                console.warn('[integrations-sync] instagram daily total failed:', dateIso, dayErr);
                break;
              }
            }

            // Backfill diário para trás até 90 dias (independente de backfill_state.status)
            let dailyComplete = prevBackfill.daily_status === 'complete' || plan.backfillDates.length === 0;
            if (prevBackfill.daily_status !== 'complete') {
              for (const dateIso of plan.backfillDates) {
                if (Date.now() - dailyStartMs >= DAILY_BUDGET_MS) break;
                try {
                  const dayEntries = await fetchInstagramDailyTotalValues({
                    accountId: igId,
                    accessToken,
                    dateIso,
                  });
                  await upsertDailyEntries(dayEntries);
                  dailyOldestSynced = dateIso;
                  await sleep(100);
                } catch (dayErr) {
                  if (dayErr instanceof ProviderFriendlyError && dayErr.isAuthError) {
                    throw dayErr;
                  }
                  const msg = dayErr instanceof Error ? dayErr.message : '';
                  if (
                    (dayErr instanceof ProviderFriendlyError && dayErr.code === 'two_year_limit') ||
                    isTwoYearLimitError(msg)
                  ) {
                    dailyComplete = true;
                  }
                  break;
                }
              }
              if (dailyOldestSynced <= plan.earliestDailyIso) {
                dailyComplete = true;
              }
            }

            nextBackfill = {
              ...nextBackfill,
              daily_status: dailyComplete ? 'complete' : 'in_progress',
              daily_oldest_synced_date: dailyOldestSynced,
              last_daily_at: syncedAt,
            };
          }
        }

        // Mídias do Instagram (lifetime insights por post/reel)
        if (provider === 'instagram') {
          const igId = extractAccountIdFromRef('instagram', accountRef);
          if (igId) {
            try {
              const mediaItems = await fetchInstagramMediaItems({
                accountId: igId,
                accessToken,
              });
              if (mediaItems.length > 0) {
                await supabaseAdmin.from('portal_integration_media').upsert(
                  mediaItems.map((m) => ({
                    brand_id: brandId,
                    provider: 'instagram',
                    media_id: m.media_id,
                    media_type: m.media_type,
                    published_at: m.published_at,
                    caption: m.caption,
                    permalink: m.permalink,
                    thumbnail_url: m.thumbnail_url,
                    metrics: m.metrics,
                    synced_at: syncedAt,
                  })),
                  { onConflict: 'brand_id,provider,media_id' },
                );
              }
            } catch (mediaErr) {
              if (mediaErr instanceof ProviderFriendlyError && mediaErr.isAuthError) {
                throw mediaErr;
              }
              console.error('[integrations-sync] media fetch failed:', mediaErr);
            }
          }
        }

        await supabaseAdmin
          .from('portal_integrations')
          .update({
            status: 'connected',
            last_synced_at: syncedAt,
            last_error: null,
            backfill_state: nextBackfill,
          })
          .eq('id', row.id);

        outputs.push(output);
        synced.push(provider);
      } catch (err) {
        const friendly =
          err instanceof TokenExpiredError || err instanceof ProviderFriendlyError
            ? err.message
            : 'Não foi possível atualizar os dados agora.';
        const nextStatus =
          err instanceof TokenExpiredError ||
          (err instanceof ProviderFriendlyError && err.isAuthError)
            ? 'expired'
            : 'error';

        await supabaseAdmin
          .from('portal_integrations')
          .update({
            status: nextStatus,
            last_error: friendly,
          })
          .eq('id', row.id);

        skipped.push({ provider, reason: friendly });
      }
    }

    if (outputs.length > 0) {
      const { data: existingResults } = await supabaseAdmin
        .from('portal_brand_results')
        .select('kpis, channels, timeline, period_label, agency_analysis')
        .eq('brand_id', brandId)
        .maybeSingle();

      const prevChannels = Array.isArray(existingResults?.channels)
        ? (existingResults.channels as Array<Record<string, unknown>>)
        : [];
      const channelOutputs = outputs.filter((o) => o.hasChannelData !== false);
      const syncedChannelNames = new Set(channelOutputs.map((o) => o.channelName));
      const preservedManualChannels = prevChannels.filter(
        (ch) => typeof ch.channel === 'string' && !syncedChannelNames.has(ch.channel),
      );

      const newSyncedChannels = channelOutputs.map((o) => ({
        channel: o.channelName,
        origin: o.origin,
        impressions: o.impressions,
        leads: o.leads,
        conversionRate: o.conversionRate,
        ...(o.origin === 'paid' ? { investment: o.investment } : {}),
        ...(o.cpl !== undefined ? { cpl: o.cpl } : {}),
        deltaPercent: 0,
      }));

      const mergedChannels = [...preservedManualChannels, ...newSyncedChannels];

      const { data: recentIgMetrics } = await supabaseAdmin
        .from('portal_integration_metrics')
        .select('period_start, period_end, synced_at, payload')
        .eq('brand_id', brandId)
        .eq('provider', 'instagram')
        .order('period_end', { ascending: false })
        .order('period_start', { ascending: true })
        .order('synced_at', { ascending: false })
        .limit(10);

      const prevKpis = (existingResults?.kpis as Record<string, Record<string, unknown>> | null) ?? {};
      const deterministicIgReach = pickDeterministicLatestInstagramReach(
        (recentIgMetrics ?? []) as Array<{
          period_start?: string | null;
          period_end?: string | null;
          synced_at?: string | null;
          payload?: Record<string, unknown> | null;
        }>,
      );
      const fallbackIgReach =
        deterministicIgReach !== null
          ? deterministicIgReach
          : typeof prevKpis.organicReach?.value === 'number'
            ? Number(prevKpis.organicReach.value)
            : 0;

      const { qualifiedLeads: totalLeads, paidInvestment: totalPaidInvestment, organicReach: totalOrganicReach, avgCpl } =
        computeSyncedBrandResultsTotals(outputs, preservedManualChannels, fallbackIgReach);
      const igOutput = outputs.find((o) => o.provider === 'instagram');
      const metaAdsOutput = outputs.find((o) => o.provider === 'meta_ads');
      const paidReachShare = resolveInstagramPaidReachShare({
        igDetail:
          igOutput?.detail ??
          ((recentIgMetrics?.[0]?.payload as Record<string, unknown> | undefined) ?? null),
        metaAdsDetail: metaAdsOutput?.detail ?? null,
      });
      const preservedPaidReach =
        !igOutput && !metaAdsOutput && typeof prevKpis.organicReach?.paidReach === 'number'
          ? {
              paidReach: prevKpis.organicReach.paidReach,
              ...(typeof prevKpis.organicReach?.paidReachSource === 'string'
                ? { paidReachSource: prevKpis.organicReach.paidReachSource }
                : {}),
            }
          : {};
      const nextKpis = {
        qualifiedLeads: {
          value: totalLeads,
          delta: Number(prevKpis.qualifiedLeads?.delta ?? 0),
          target: Number(prevKpis.qualifiedLeads?.target ?? totalLeads),
        },
        organicReach: {
          value: totalOrganicReach,
          delta: Number(prevKpis.organicReach?.delta ?? 0),
          ...(paidReachShare
            ? { paidReach: paidReachShare.value, paidReachSource: paidReachShare.source }
            : preservedPaidReach),
        },
        paidInvestment: {
          value: Number(totalPaidInvestment.toFixed(2)),
          delta: Number(prevKpis.paidInvestment?.delta ?? 0),
          roas: Number(prevKpis.paidInvestment?.roas ?? 0),
        },
        avgCpl: {
          value: avgCpl,
          delta: Number(prevKpis.avgCpl?.delta ?? 0),
        },
      };

      // Preserva o timeline mensal existente se houver (não sobrescreve edição mensal com 4 pontos diários)
      const existingTimeline = Array.isArray(existingResults?.timeline)
        ? (existingResults.timeline as Array<Record<string, unknown>>)
        : [];
      const isOnlyRawDailyPoints =
        existingTimeline.length > 0 &&
        existingTimeline.length <= 7 &&
        existingTimeline.every((pt) => /^\d{2}-\d{2}$/.test(String(pt.label ?? '')));

      let nextTimeline: unknown[] = existingTimeline;
      if (existingTimeline.length === 0 || isOnlyRawDailyPoints) {
        const dailyHistory = await fetchSyncTimelineDailyRows(supabaseAdmin, brandId);

        const monthNames = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
        const byMonth = new Map<
          string,
          { currentLeads: number; organicReach: number; paidReach: number; investment: number }
        >();
        for (const dRow of dailyHistory) {
          if (typeof dRow.value !== 'number') continue;
          const ym = String(dRow.date ?? '').slice(0, 7);
          if (ym.length !== 7) continue;
          const m = byMonth.get(ym) ?? {
            currentLeads: 0,
            organicReach: 0,
            paidReach: 0,
            investment: 0,
          };
          if (dRow.provider === 'instagram' && dRow.metric === 'reach') m.organicReach += dRow.value;
          if (dRow.provider === 'meta_ads' && dRow.metric === 'reach') m.paidReach += dRow.value;
          if (dRow.provider === 'meta_ads' && dRow.metric === 'leads') m.currentLeads += dRow.value;
          if (dRow.provider === 'meta_ads' && dRow.metric === 'spend') m.investment += dRow.value;
          byMonth.set(ym, m);
        }

        const monthlyTimeline = Array.from(byMonth.entries())
          .filter(([, v]) => v.organicReach > 0 || v.paidReach > 0 || v.currentLeads > 0 || v.investment > 0)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([ym, v]) => {
            const monthIdx = Number(ym.slice(5, 7)) - 1;
            const label = `${monthNames[monthIdx] ?? ym.slice(5, 7)}/${ym.slice(2, 4)}`;
            return {
              label,
              currentLeads: Math.round(v.currentLeads),
              previousLeads: 0,
              organicReach: Math.round(v.organicReach),
              paidReach: Math.round(v.paidReach),
              investment: Number(v.investment.toFixed(2)),
            };
          });

        if (monthlyTimeline.length > 0) {
          nextTimeline = monthlyTimeline;
        }
      }

      const rawAnalysis =
        existingResults?.agency_analysis && typeof existingResults.agency_analysis === 'object'
          ? (existingResults.agency_analysis as Record<string, unknown>)
          : {};
      const safeAgencyAnalysis = {
        summary: typeof rawAnalysis.summary === 'string' ? rawAnalysis.summary : '',
        learnings: Array.isArray(rawAnalysis.learnings) ? rawAnalysis.learnings : [],
        nextActions: Array.isArray(rawAnalysis.nextActions) ? rawAnalysis.nextActions : [],
      };

      const nowIso = new Date().toISOString();
      await supabaseAdmin.from('portal_brand_results').upsert(
        {
          brand_id: brandId,
          last_updated_at: nowIso,
          period_label: existingResults?.period_label || `${startIso} a ${endIso}`,
          kpis: nextKpis,
          channels: mergedChannels,
          timeline: nextTimeline,
          agency_analysis: safeAgencyAnalysis,
        },
        { onConflict: 'brand_id' },
      );
    }

    return jsonResponse({ ok: true, synced, skipped });
  } catch (err) {
    console.error('[integrations-sync] error:', err);
    return jsonResponse(
      { ok: false, error: 'internal_error', message: 'Não foi possível sincronizar os dados agora.' },
      500,
    );
  }
});
