import {
  CORS_HEADERS,
  ProviderFriendlyError,
  TokenExpiredError,
  createVaultTokenPersistence,
  fetchProviderAccountsWithMessage,
  getValidAccessToken,
  isIntegrationProviderId,
  isProviderAvailable,
  jsonResponse,
  readVaultSecret,
  requireIntegrationAdmin,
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
    };

    const brandId = typeof body.brandId === 'string' ? body.brandId.trim() : '';
    const providerRaw = typeof body.provider === 'string' ? body.provider.trim() : '';

    if (!brandId || !isIntegrationProviderId(providerRaw)) {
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
      .select('id, status')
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

    return jsonResponse({
      ok: true,
      accounts,
      ...(emptyMessage ? { message: emptyMessage } : {}),
    });
  } catch (err) {
    if (err instanceof TokenExpiredError) {
      return jsonResponse({ ok: false, error: 'expired', message: err.message }, 401);
    }
    if (err instanceof ProviderFriendlyError) {
      return jsonResponse({ ok: false, error: err.code, message: err.message }, 400);
    }
    console.error('[integrations-list-accounts] error:', err);
    return jsonResponse(
      { ok: false, error: 'internal_error', message: 'Não foi possível listar as contas agora.' },
      500,
    );
  }
});
