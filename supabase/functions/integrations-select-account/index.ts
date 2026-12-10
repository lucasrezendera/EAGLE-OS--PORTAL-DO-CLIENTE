import {
  CORS_HEADERS,
  ProviderFriendlyError,
  TokenExpiredError,
  buildAccountRef,
  createVaultTokenPersistence,
  fetchProviderAccountsWithMessage,
  getValidAccessToken,
  isIntegrationProviderId,
  isProviderAvailable,
  jsonResponse,
  readVaultSecret,
  requireIntegrationAdmin,
  type IntegrationAccountRef,
} from '../_shared/integrations/index.ts';
import { createAdminClient, createIntegrationRoleDb } from '../_shared/integrations/supabase-admin.ts';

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
      accountId?: string;
    };

    const brandId = typeof body.brandId === 'string' ? body.brandId.trim() : '';
    const providerRaw = typeof body.provider === 'string' ? body.provider.trim() : '';
    const accountId = typeof body.accountId === 'string' ? body.accountId.trim() : '';

    if (!brandId || !isIntegrationProviderId(providerRaw) || !accountId) {
      return jsonResponse({ ok: false, error: 'invalid_request', message: 'Dados inválidos.' }, 400);
    }

    const supabaseAdmin = createAdminClient();
    const roleDb = createIntegrationRoleDb(supabaseAdmin);
    const auth = await requireIntegrationAdmin({ req, db: roleDb, brandId });
    if (auth instanceof Response) return auth;

    const env = (key: string) => Deno.env.get(key);
    if (!isProviderAvailable(providerRaw, env)) {
      return jsonResponse(
        { ok: false, error: 'provider_not_configured', message: 'Este conector estará disponível em breve.' },
        503,
      );
    }

    const { data: integration, error: intErr } = await supabaseAdmin
      .from('portal_integrations')
      .select('id, account_ref')
      .eq('brand_id', brandId)
      .eq('provider', providerRaw)
      .maybeSingle();

    if (intErr) throw new Error(intErr.message);
    if (!integration) {
      return jsonResponse({ ok: false, error: 'not_connected', message: 'Conta não conectada.' }, 404);
    }

    const bundle = await readVaultSecret(supabaseAdmin, integration.id);
    if (!bundle) {
      return jsonResponse({ ok: false, error: 'expired', message: 'Reconecte sua conta.' }, 401);
    }

    const persistence = createVaultTokenPersistence(supabaseAdmin);
    const accessToken = await getValidAccessToken({
      integrationId: integration.id,
      provider: providerRaw,
      bundle,
      env,
      persistence,
    });

    const { accounts, emptyMessage } = await fetchProviderAccountsWithMessage({
      provider: providerRaw,
      accessToken,
      env,
    });

    const matched = accounts.find((acc) => acc.id === accountId);
    if (!matched) {
      return jsonResponse(
        {
          ok: false,
          error: 'account_not_found',
          message:
            emptyMessage ??
            'Esta conta não está disponível para seleção (conta de administrador ou inativa). Escolha uma conta de cliente ativa.',
        },
        400,
      );
    }

    const accountRef = buildAccountRef(
      providerRaw,
      matched,
      env,
      (integration.account_ref as IntegrationAccountRef | null) ?? undefined,
    );

    const { error: updateErr } = await supabaseAdmin
      .from('portal_integrations')
      .update({
        account_ref: accountRef,
        status: 'connected',
        last_error: null,
      })
      .eq('id', integration.id);

    if (updateErr) throw new Error(updateErr.message);

    return jsonResponse({
      ok: true,
      account: matched,
      accountRef,
    });
  } catch (err) {
    if (err instanceof TokenExpiredError) {
      return jsonResponse({ ok: false, error: 'expired', message: err.message }, 401);
    }
    if (err instanceof ProviderFriendlyError) {
      return jsonResponse({ ok: false, error: err.code, message: err.message }, 400);
    }
    console.error('[integrations-select-account] error:', err);
    return jsonResponse(
      { ok: false, error: 'internal_error', message: 'Não foi possível selecionar a conta.' },
      500,
    );
  }
});
