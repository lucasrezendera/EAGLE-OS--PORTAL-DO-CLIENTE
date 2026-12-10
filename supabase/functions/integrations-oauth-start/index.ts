import {
  OAUTH_STATE_TTL_SECONDS,
  PROVIDER_REGISTRY,
  buildAuthorizeUrl,
  buildBrowserNonceSetCookie,
  buildCredentialCorsHeaders,
  createSignedState,
  generateRandomBase64Url,
  isIntegrationProviderId,
  isProviderAvailable,
  jsonResponse,
  requireIntegrationAdmin,
  sha256Hex,
} from '../_shared/integrations/index.ts';
import { createAdminClient, createIntegrationRoleDb } from '../_shared/integrations/supabase-admin.ts';

Deno.serve(async (req: Request): Promise<Response> => {
  const env = (key: string) => Deno.env.get(key);
  const portalUrl = (env('PORTAL_PUBLIC_URL') ?? '').trim();
  const corsHeaders = buildCredentialCorsHeaders(portalUrl || '*');

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse(
      { ok: false, error: 'method_not_allowed', message: 'Método não permitido.' },
      405,
      corsHeaders,
    );
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      brandId?: string;
      provider?: string;
    };

    const brandId = typeof body.brandId === 'string' ? body.brandId.trim() : '';
    const providerRaw = typeof body.provider === 'string' ? body.provider.trim() : '';

    if (!brandId || !isIntegrationProviderId(providerRaw)) {
      return jsonResponse(
        { ok: false, error: 'invalid_request', message: 'Dados inválidos.' },
        400,
        corsHeaders,
      );
    }

    const supabaseAdmin = createAdminClient();
    const roleDb = createIntegrationRoleDb(supabaseAdmin);
    const auth = await requireIntegrationAdmin({ req, db: roleDb, brandId, corsHeaders });
    if (auth instanceof Response) return auth;

    const def = PROVIDER_REGISTRY[providerRaw];
    if (def.authType !== 'oauth') {
      return jsonResponse(
        { ok: false, error: 'provider_not_oauth', message: 'Este conector usa chave.' },
        400,
        corsHeaders,
      );
    }

    const stateSecret = (env('INTEGRATIONS_STATE_SECRET') ?? '').trim();
    const publicUrl = (env('SUPABASE_PUBLIC_URL') ?? env('SUPABASE_URL') ?? '').trim();

    if (!isProviderAvailable(providerRaw, env) || !stateSecret || !portalUrl || !publicUrl) {
      return jsonResponse(
        { ok: false, error: 'provider_not_configured', message: 'Este conector estará disponível em breve.' },
        503,
        corsHeaders,
      );
    }

    const codeVerifier = generateRandomBase64Url(32);
    const browserNonce = generateRandomBase64Url(32);
    const browserNonceHash = await sha256Hex(browserNonce);

    const { state, payload, stateHash } = await createSignedState(
      {
        brandId,
        userId: auth.userId,
        provider: providerRaw,
      },
      stateSecret,
    );

    const expiresAt = new Date(
      (payload.e || Math.floor(Date.now() / 1000) + OAUTH_STATE_TTL_SECONDS) * 1000,
    ).toISOString();

    const { error: insertErr } = await supabaseAdmin
      .from('portal_integration_oauth_states')
      .insert({
        state_hash: stateHash,
        brand_id: brandId,
        user_id: auth.userId,
        provider: providerRaw,
        code_verifier: codeVerifier,
        browser_nonce_hash: browserNonceHash,
        return_to: '/resultados',
        expires_at: expiresAt,
      });

    if (insertErr) {
      throw new Error(insertErr.message);
    }

    const url = await buildAuthorizeUrl(providerRaw, state, codeVerifier, env);
    return jsonResponse({ ok: true, url }, 200, {
      ...corsHeaders,
      'Set-Cookie': buildBrowserNonceSetCookie(browserNonce, OAUTH_STATE_TTL_SECONDS),
    });
  } catch (err) {
    console.error('[integrations-oauth-start] error:', err);
    return jsonResponse(
      { ok: false, error: 'internal_error', message: 'Não foi possível iniciar a conexão agora.' },
      500,
      corsHeaders,
    );
  }
});
