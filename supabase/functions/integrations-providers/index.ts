import {
  CORS_HEADERS,
  INTEGRATION_PROVIDER_IDS,
  extractBearerToken,
  isProviderAvailable,
  jsonResponse,
} from '../_shared/integrations/index.ts';
import { createAdminClient, createIntegrationRoleDb } from '../_shared/integrations/supabase-admin.ts';

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== 'GET' && req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'method_not_allowed', message: 'Método não permitido.' }, 405);
  }

  try {
    const jwt = extractBearerToken(req);
    if (!jwt) {
      return jsonResponse({ ok: false, error: 'unauthorized', message: 'Sessão inválida.' }, 401);
    }

    const supabaseAdmin = createAdminClient();
    const roleDb = createIntegrationRoleDb(supabaseAdmin);
    const user = await roleDb.getUserFromJwt(jwt);
    if (!user) {
      return jsonResponse({ ok: false, error: 'unauthorized', message: 'Sessão expirada.' }, 401);
    }

    const env = (key: string) => Deno.env.get(key);
    const providers = INTEGRATION_PROVIDER_IDS.map((provider) => ({
      provider,
      available: isProviderAvailable(provider, env),
    }));

    return jsonResponse({ ok: true, providers });
  } catch (err) {
    console.error('[integrations-providers] error:', err);
    return jsonResponse({ ok: false, error: 'internal_error', message: 'Não foi possível consultar os conectores.' }, 500);
  }
});
