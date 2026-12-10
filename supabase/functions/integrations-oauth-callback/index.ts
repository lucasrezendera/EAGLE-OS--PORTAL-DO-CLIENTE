import {
  ProviderFriendlyError,
  buildAccountRef,
  buildBrowserNonceClearCookie,
  buildPortalRedirectUrl,
  exchangeOAuthCode,
  fetchProviderAccountsWithMessage,
  isVerifiedBrandAdminOrSystemAdmin,
  resolveCompanionMetaPlan,
  storeVaultSecret,
  validateAndConsumeOAuthCallbackState,
  type IntegrationAccountRef,
  type OAuthCallbackStateRecord,
} from '../_shared/integrations/index.ts';
import { createAdminClient, createIntegrationRoleDb } from '../_shared/integrations/supabase-admin.ts';

function redirectWithClearedCookie(location: string): Response {
  return new Response(null, {
    status: 302,
    headers: {
      Location: location,
      'Set-Cookie': buildBrowserNonceClearCookie(),
    },
  });
}

function redirectError(portalUrl: string, provider?: string, reason?: string): Response {
  return redirectWithClearedCookie(
    buildPortalRedirectUrl(portalUrl, {
      integration: 'erro',
      provider,
      reason,
    }),
  );
}

Deno.serve(async (req: Request): Promise<Response> => {
  const env = (key: string) => Deno.env.get(key);
  const stateSecret = (env('INTEGRATIONS_STATE_SECRET') ?? '').trim();
  const portalUrl = (env('PORTAL_PUBLIC_URL') ?? '').trim();

  if (!stateSecret || !portalUrl) {
    return new Response('Serviço indisponível.', {
      status: 503,
      headers: { 'Set-Cookie': buildBrowserNonceClearCookie() },
    });
  }

  if (req.method !== 'GET') {
    return redirectError(portalUrl, undefined, 'invalid_method');
  }

  const url = new URL(req.url);
  const stateParam = url.searchParams.get('state') ?? '';
  const codeParam = url.searchParams.get('code') ?? '';
  const providerErr = url.searchParams.get('error') ?? '';

  try {
    const supabaseAdmin = createAdminClient();

    const stateCheck = await validateAndConsumeOAuthCallbackState({
      stateParam,
      cookieHeader: req.headers.get('cookie'),
      stateSecret,
      store: {
        async findByHash(stateHash) {
          const { data, error } = await supabaseAdmin
            .from('portal_integration_oauth_states')
            .select(
              'brand_id, user_id, provider, code_verifier, browser_nonce_hash, expires_at, used_at',
            )
            .eq('state_hash', stateHash)
            .maybeSingle();
          if (error || !data) return null;
          return data as OAuthCallbackStateRecord;
        },
        async consumeAtomically(stateHash) {
          const { data, error } = await supabaseAdmin
            .from('portal_integration_oauth_states')
            .update({ used_at: new Date().toISOString() })
            .eq('state_hash', stateHash)
            .is('used_at', null)
            .gt('expires_at', new Date().toISOString())
            .select('code_verifier')
            .maybeSingle();
          if (error || !data) return null;
          return { code_verifier: String(data.code_verifier) };
        },
      },
    });

    if (!stateCheck.ok) {
      return redirectError(portalUrl, stateCheck.provider, stateCheck.reason);
    }

    const { payload: statePayload, codeVerifier } = stateCheck;

    if (providerErr || !codeParam) {
      return redirectError(portalUrl, statePayload.p, 'access_denied');
    }

    // (e) Reverifica no servidor que user_id tem e-mail confirmado e ainda é admin ativo da marca ou admin do sistema
    const roleDb = createIntegrationRoleDb(supabaseAdmin);
    const stillAdmin = await isVerifiedBrandAdminOrSystemAdmin(
      roleDb,
      statePayload.u,
      statePayload.b,
    );
    if (!stillAdmin) {
      return redirectError(portalUrl, statePayload.p, 'forbidden');
    }

    const { bundle, scopes, metaUserId } = await exchangeOAuthCode({
      provider: statePayload.p,
      code: codeParam,
      codeVerifier,
      env,
    });

    // Meta unificado: conectar por Meta Ads ou Instagram descobre e grava as duas integrações
    const providersToPersist: Array<'meta_ads' | 'instagram' | 'google_ads' | 'ga4'> =
      statePayload.p === 'meta_ads' || statePayload.p === 'instagram'
        ? [statePayload.p, statePayload.p === 'instagram' ? 'meta_ads' : 'instagram']
        : [statePayload.p];

    const baseRef = metaUserId ? { meta_user_id: metaUserId } : {};

    for (const targetProvider of providersToPersist) {
      const isPrimary = targetProvider === statePayload.p;
      let accounts: Array<{ id: string; name: string; username?: string; pageId?: string }> = [];
      let accountError: string | null = null;
      try {
        const res = await fetchProviderAccountsWithMessage({
          provider: targetProvider,
          accessToken: bundle.access_token,
          env,
        });
        accounts = res.accounts;
        if (accounts.length === 0 && res.emptyMessage) {
          accountError = res.emptyMessage;
        }
      } catch (accErr) {
        accountError =
          accErr instanceof ProviderFriendlyError
            ? accErr.message
            : 'Não foi possível listar as contas agora.';
      }

      let existingRow: { status: string; account_ref: IntegrationAccountRef } | null = null;
      if (!isPrimary) {
        const { data: existing } = await supabaseAdmin
          .from('portal_integrations')
          .select('status, account_ref')
          .eq('brand_id', statePayload.b)
          .eq('provider', targetProvider)
          .maybeSingle();
        if (existing) {
          existingRow = {
            status: String(existing.status),
            account_ref: (existing.account_ref as IntegrationAccountRef | null) ?? {},
          };
        }
      }

      const plan = resolveCompanionMetaPlan({
        isPrimary,
        provider: targetProvider,
        existing: existingRow,
        accounts,
        discoveryError: accountError,
        baseRef,
        env,
      });

      if (!plan.shouldPersist) {
        console.warn(
          '[integrations-oauth-callback] Preserving existing companion integration:',
          targetProvider,
          accountError,
        );
        continue;
      }

      const { data: integrationRow, error: upsertErr } = await supabaseAdmin
        .from('portal_integrations')
        .upsert(
          {
            brand_id: statePayload.b,
            provider: targetProvider,
            status: plan.status ?? 'pending_account',
            account_ref: plan.accountRef ?? baseRef,
            scopes,
            token_expires_at: bundle.expires_at ?? null,
            last_error: plan.lastError ?? null,
            connected_by: statePayload.u,
          },
          { onConflict: 'brand_id,provider' },
        )
        .select('id')
        .single();

      if (upsertErr || !integrationRow) {
        throw new Error(upsertErr?.message ?? 'Failed to upsert integration');
      }

      await storeVaultSecret(supabaseAdmin, integrationRow.id, bundle);
    }

    return redirectWithClearedCookie(
      buildPortalRedirectUrl(portalUrl, {
        integration: 'ok',
        provider: statePayload.p,
      }),
    );
  } catch (err) {
    console.error('[integrations-oauth-callback] error:', err);
    return redirectError(portalUrl, undefined, 'callback_failed');
  }
});
