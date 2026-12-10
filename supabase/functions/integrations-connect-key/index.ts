import {
  CORS_HEADERS,
  PROVIDER_REGISTRY,
  isIntegrationProviderId,
  jsonResponse,
  requireIntegrationAdmin,
  storeVaultSecret,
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
      key?: string;
      extra?: Record<string, unknown>;
    };

    const brandId = typeof body.brandId === 'string' ? body.brandId.trim() : '';
    const providerRaw = typeof body.provider === 'string' ? body.provider.trim() : '';
    const apiKey = typeof body.key === 'string' ? body.key.trim() : '';

    if (!brandId || !isIntegrationProviderId(providerRaw) || !apiKey) {
      return jsonResponse({ ok: false, error: 'invalid_request', message: 'Dados inválidos.' }, 400);
    }

    const supabaseAdmin = createAdminClient();
    const roleDb = createIntegrationRoleDb(supabaseAdmin);
    const auth = await requireIntegrationAdmin({ req, db: roleDb, brandId });
    if (auth instanceof Response) return auth;

    const def = PROVIDER_REGISTRY[providerRaw];
    if (def.authType !== 'api_key') {
      return jsonResponse(
        {
          ok: false,
          error: 'provider_not_key_based',
          message: 'Este conector funciona apenas entrando na sua conta.',
        },
        400,
      );
    }

    let accountRef: Record<string, unknown> = { display_name: def.name };
    if (def.validateKey) {
      const check = await def.validateKey(apiKey, fetch);
      if (!check.ok) {
        return jsonResponse(
          {
            ok: false,
            error: 'invalid_key',
            message: check.message ?? 'Chave inválida. Verifique e tente novamente.',
          },
          400,
        );
      }
      if (check.accountRef) accountRef = check.accountRef;
    }

    const { data: integrationRow, error: upsertErr } = await supabaseAdmin
      .from('portal_integrations')
      .upsert(
        {
          brand_id: brandId,
          provider: providerRaw,
          status: 'connected',
          account_ref: accountRef,
          scopes: [],
          last_error: null,
          connected_by: auth.userId,
        },
        { onConflict: 'brand_id,provider' },
      )
      .select('id')
      .single();

    if (upsertErr || !integrationRow) {
      throw new Error(upsertErr?.message ?? 'Failed to save key integration');
    }

    await storeVaultSecret(supabaseAdmin, integrationRow.id, {
      access_token: '',
      api_key: apiKey,
    });

    return jsonResponse({ ok: true });
  } catch (err) {
    console.error('[integrations-connect-key] error:', err);
    return jsonResponse(
      { ok: false, error: 'internal_error', message: 'Não foi possível salvar a chave.' },
      500,
    );
  }
});
