import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import {
  isSesConfigured,
  renderPortalInviteEmail,
  sendEmailFromEnv,
} from '../_shared/email/index.ts';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface InviteEmailRequest {
  inviteId?: string;
  brandId?: string;
  brandName?: string;
  inviteeName?: string;
  inviteeEmail?: string;
  roleLabel?: string;
  inviteLink?: string;
  inviterName?: string;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const authHeader = req.headers.get('authorization') ?? '';
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  let body: InviteEmailRequest;
  try {
    body = (await req.json()) as InviteEmailRequest;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  const brandId = (body.brandId ?? '').trim();
  const inviteId = (body.inviteId ?? '').trim();
  const inviteeEmail = (body.inviteeEmail ?? '').trim().toLowerCase();
  const inviteeName = (body.inviteeName ?? '').trim();
  const brandName = (body.brandName ?? 'Portal Eagle OS').trim();
  const roleLabel = (body.roleLabel ?? 'Membro').trim();
  const inviteLink = (body.inviteLink ?? '').trim();
  const inviterName = (body.inviterName ?? 'Administrador').trim();

  if (!brandId || !inviteId || !inviteeEmail || !inviteLink) {
    return jsonResponse({ error: 'Missing required invite fields' }, 400);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY' }, 500);
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const jwt = authHeader.slice(7).trim();
  const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(jwt);
  if (userErr || !userData?.user) {
    return jsonResponse({ error: 'Invalid user token' }, 401);
  }

  const callerId = userData.user.id;
  const [{ data: membership }, { data: sysAdmin }, { data: inviteRow }] = await Promise.all([
    supabaseAdmin
      .from('portal_brand_members')
      .select('role, status')
      .eq('brand_id', brandId)
      .eq('user_id', callerId)
      .maybeSingle(),
    supabaseAdmin
      .from('portal_system_admins')
      .select('active')
      .eq('user_id', callerId)
      .maybeSingle(),
    supabaseAdmin
      .from('portal_invites')
      .select('id, status')
      .eq('id', inviteId)
      .eq('brand_id', brandId)
      .maybeSingle(),
  ]);

  const isBrandAdmin =
    Boolean(sysAdmin?.active) ||
    (membership?.status === 'active' && membership?.role === 'admin');

  if (!isBrandAdmin) {
    return jsonResponse({ error: 'Forbidden' }, 403);
  }
  if (!inviteRow || inviteRow.status !== 'pending') {
    return jsonResponse({ error: 'Invite not found or not pending' }, 404);
  }

  const provider = (Deno.env.get('EMAIL_PROVIDER') ?? 'sesv2').toLowerCase();
  if (provider === 'disabled' || provider === 'none') {
    return jsonResponse({
      ok: true,
      sent: false,
      skipped: true,
      reason: 'EMAIL_PROVIDER is disabled',
    });
  }

  if (!isSesConfigured()) {
    return jsonResponse({
      ok: true,
      sent: false,
      skipped: true,
      reason: 'SES credentials or EMAIL_FROM not configured',
    });
  }

  const rendered = renderPortalInviteEmail({
    brandName,
    inviteeName: inviteeName || undefined,
    inviteeEmail,
    roleLabel,
    inviteLink,
    inviterName,
  });

  const outcome = await sendEmailFromEnv({
    to: inviteeEmail,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });

  if (!outcome.sent) {
    return jsonResponse(
      { ok: false, sent: false, provider: outcome.provider, error: outcome.error ?? 'SES send failed' },
      502,
    );
  }

  return jsonResponse({
    ok: true,
    sent: true,
    provider: outcome.provider,
    messageId: outcome.messageId ?? null,
  });
});
