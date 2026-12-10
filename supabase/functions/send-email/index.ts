import { sendEmailFromEnv } from '../_shared/email/index.ts';
import {
  buildAuthHookEmails,
  buildSampleModeEmail,
  verifyStandardWebhook,
  type GoTrueSendEmailPayload,
} from './hook.ts';

function hookError(httpCode: number, message: string): Response {
  return new Response(
    JSON.stringify({
      error: {
        http_code: httpCode,
        message,
      },
    }),
    {
      status: httpCode,
      headers: { 'Content-Type': 'application/json' },
    },
  );
}

function resolveSupabasePublicUrl(): string {
  const explicit =
    (Deno.env.get('SUPABASE_PUBLIC_URL') ?? '').trim() ||
    (Deno.env.get('PUBLIC_SUPABASE_URL') ?? '').trim();
  if (explicit) return explicit;

  const internal = (Deno.env.get('SUPABASE_URL') ?? '').trim();
  if (internal && /^https:\/\//i.test(internal)) {
    return internal;
  }

  return 'https://supabase-portal.eagledigitalhouse.com';
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') {
    return hookError(405, 'Method not allowed');
  }

  const rawBody = await req.text();
  const secret = (Deno.env.get('SEND_EMAIL_HOOK_SECRET') ?? '').trim();

  const verification = await verifyStandardWebhook({
    rawBody,
    headers: req.headers,
    secret,
  });

  if (!verification.ok) {
    return hookError(verification.status ?? 401, verification.message ?? 'Unauthorized');
  }

  let payload: GoTrueSendEmailPayload;
  try {
    payload = JSON.parse(rawBody) as GoTrueSendEmailPayload;
  } catch {
    return hookError(400, 'Invalid JSON payload');
  }

  const isSample = payload.sample !== undefined;
  const built = isSample
    ? buildSampleModeEmail(payload, Deno.env.get('SAMPLE_ALLOWED_TO') ?? '')
    : buildAuthHookEmails(payload, {
        supabasePublicUrl: resolveSupabasePublicUrl(),
        publicSiteUrl: (Deno.env.get('PUBLIC_SITE_URL') ?? '').trim() || undefined,
        allowedRedirectUrls: (Deno.env.get('ALLOWED_REDIRECT_URLS') ?? '').trim() || undefined,
      });

  if (!built.ok) {
    return hookError(built.status, built.message);
  }

  const actionLabel = isSample
    ? `sample:${'templateId' in built ? built.templateId : 'unknown'}`
    : (payload.email_data?.email_action_type ?? 'unknown');

  for (const msg of built.messages) {
    const result = await sendEmailFromEnv(msg);
    if (!result.sent) {
      const status = result.provider === 'disabled' ? 503 : 502;
      console.error('send-email failed', {
        actionType: actionLabel,
        provider: result.provider,
        error: result.error,
      });
      return hookError(status, result.error ?? 'Failed to send email');
    }

    console.info('send-email sent', {
      actionType: actionLabel,
      messageId: result.messageId ?? null,
    });
  }

  return new Response(JSON.stringify({}), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});
