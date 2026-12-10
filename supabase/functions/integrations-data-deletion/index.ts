import {
  CORS_HEADERS,
  deleteVaultSecret,
  jsonResponse,
  verifyMetaSignedRequest,
} from '../_shared/integrations/index.ts';
import { createAdminClient } from '../_shared/integrations/supabase-admin.ts';

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405);
  }

  const appSecret = (Deno.env.get('META_APP_SECRET') ?? '').trim();
  const portalUrl = (Deno.env.get('PORTAL_PUBLIC_URL') ?? '').trim().replace(/\/+$/, '');

  if (!appSecret) {
    return jsonResponse({ ok: false, error: 'provider_not_configured' }, 503);
  }

  try {
    let signedRequest = '';
    const contentType = req.headers.get('content-type') ?? '';
    if (contentType.includes('application/x-www-form-urlencoded')) {
      const form = await req.formData();
      signedRequest = String(form.get('signed_request') ?? '');
    } else if (contentType.includes('application/json')) {
      const body = (await req.json().catch(() => ({}))) as { signed_request?: string };
      signedRequest = String(body.signed_request ?? '');
    } else {
      const text = await req.text();
      const params = new URLSearchParams(text);
      signedRequest = params.get('signed_request') ?? '';
    }

    const payload = await verifyMetaSignedRequest(signedRequest, appSecret);
    if (!payload || !payload.user_id) {
      return jsonResponse({ ok: false, error: 'invalid_signed_request' }, 400);
    }

    const metaUserId = String(payload.user_id);
    const supabaseAdmin = createAdminClient();

    const { data: matches } = await supabaseAdmin
      .from('portal_integrations')
      .select('id')
      .in('provider', ['meta_ads', 'instagram'])
      .filter('account_ref->>meta_user_id', 'eq', metaUserId);

    for (const row of matches ?? []) {
      await deleteVaultSecret(supabaseAdmin, row.id).catch(() => {});
      await supabaseAdmin.from('portal_integrations').delete().eq('id', row.id);
    }

    const confirmationCode = `del_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    return jsonResponse({
      url: `${portalUrl}/privacidade`,
      confirmation_code: confirmationCode,
    });
  } catch (err) {
    console.error('[integrations-data-deletion] error:', err);
    return jsonResponse({ ok: false, error: 'internal_error' }, 500);
  }
});
