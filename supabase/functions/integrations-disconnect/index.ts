import {
  CORS_HEADERS,
  deleteVaultSecret,
  isIntegrationProviderId,
  jsonResponse,
  readVaultSecret,
  requireIntegrationAdmin,
  revokeProviderAccess,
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

    const { data: integration, error: intErr } = await supabaseAdmin
      .from('portal_integrations')
      .select('id')
      .eq('brand_id', brandId)
      .eq('provider', providerRaw)
      .maybeSingle();

    if (intErr) throw new Error(intErr.message);

    if (integration) {
      const bundle = await readVaultSecret(supabaseAdmin, integration.id).catch(() => null);
      if (bundle) {
        await revokeProviderAccess(providerRaw, bundle);
      }

      await deleteVaultSecret(supabaseAdmin, integration.id).catch(() => {});

      const { error: delErr } = await supabaseAdmin
        .from('portal_integrations')
        .delete()
        .eq('id', integration.id);

      if (delErr) throw new Error(delErr.message);
    }

    return jsonResponse({ ok: true });
  } catch (err) {
    console.error('[integrations-disconnect] error:', err);
    return jsonResponse(
      { ok: false, error: 'internal_error', message: 'Não foi possível desconectar a conta agora.' },
      500,
    );
  }
});
