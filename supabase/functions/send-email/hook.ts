import {
  renderAuthEmailChangeEmail,
  renderAuthInviteEmail,
  renderAuthMagicLinkEmail,
  renderAuthReauthenticationEmail,
  renderAuthRecoveryEmail,
  renderAuthSignupEmail,
  renderEmailSampleById,
  type EmailMessage,
} from '../_shared/email/index.ts';

const encoder = new TextEncoder();

export interface GoTrueHookUser {
  id?: string;
  email?: string;
  new_email?: string;
  user_metadata?: {
    full_name?: string;
    name?: string;
    [key: string]: unknown;
  };
}

export interface GoTrueHookEmailData {
  token?: string;
  token_hash?: string;
  token_new?: string;
  token_hash_new?: string;
  redirect_to?: string;
  email_action_type?: string;
  site_url?: string;
}

export interface SampleHookRequest {
  template?: string;
  to?: string;
  subject_prefix?: string;
}

export interface GoTrueSendEmailPayload {
  user?: GoTrueHookUser;
  email_data?: GoTrueHookEmailData;
  sample?: SampleHookRequest;
}

export interface WebhookVerifyResult {
  ok: boolean;
  status?: number;
  message?: string;
}

export function constantTimeEquals(a: string, b: string): boolean {
  const bytesA = encoder.encode(a);
  const bytesB = encoder.encode(b);
  if (bytesA.length !== bytesB.length || bytesA.length === 0) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < bytesA.length; i++) {
    diff |= bytesA[i]! ^ bytesB[i]!;
  }
  return diff === 0;
}

function base64ToBytes(b64: string): Uint8Array | null {
  try {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]!);
  }
  return btoa(bin);
}

export function decodeStandardWebhookSecret(rawSecret: string): Uint8Array | null {
  let s = rawSecret.trim();
  if (!s) return null;
  if (s.startsWith('v1,')) {
    s = s.slice(3).trim();
  }
  if (s.startsWith('whsec_')) {
    s = s.slice(6).trim();
  }
  if (!s) return null;
  const bytes = base64ToBytes(s);
  return bytes && bytes.length > 0 ? bytes : null;
}

export async function signStandardWebhookPayload(
  rawSecret: string,
  webhookId: string,
  webhookTimestamp: string,
  rawBody: string,
): Promise<string> {
  const keyBytes = decodeStandardWebhookSecret(rawSecret);
  if (!keyBytes) {
    throw new Error('Invalid standard-webhooks secret');
  }
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes.buffer.slice(keyBytes.byteOffset, keyBytes.byteOffset + keyBytes.byteLength) as ArrayBuffer,
    { name: 'HMAC', hash: { name: 'SHA-256' } },
    false,
    ['sign'],
  );
  const signedContent = `${webhookId}.${webhookTimestamp}.${rawBody}`;
  const mac = await crypto.subtle.sign('HMAC', key, encoder.encode(signedContent));
  return `v1,${bytesToBase64(new Uint8Array(mac))}`;
}

export async function verifyStandardWebhook(input: {
  rawBody: string;
  headers: Headers | Record<string, string | undefined>;
  secret: string;
  nowSeconds?: number;
  toleranceSeconds?: number;
}): Promise<WebhookVerifyResult> {
  if (!input.secret.trim()) {
    return {
      ok: false,
      status: 503,
      message: 'SEND_EMAIL_HOOK_SECRET is not configured',
    };
  }

  const keyBytes = decodeStandardWebhookSecret(input.secret);
  if (!keyBytes) {
    return {
      ok: false,
      status: 503,
      message: 'Invalid SEND_EMAIL_HOOK_SECRET format',
    };
  }

  const getHeader = (name: string): string => {
    if (input.headers instanceof Headers) {
      return (input.headers.get(name) ?? '').trim();
    }
    const lower = name.toLowerCase();
    for (const [k, v] of Object.entries(input.headers)) {
      if (k.toLowerCase() === lower) {
        return (v ?? '').trim();
      }
    }
    return '';
  };

  const webhookId = getHeader('webhook-id');
  const webhookTimestamp = getHeader('webhook-timestamp');
  const webhookSignature = getHeader('webhook-signature');

  if (!webhookId || !webhookTimestamp || !webhookSignature) {
    return {
      ok: false,
      status: 401,
      message: 'Missing standard-webhooks headers',
    };
  }

  if (!/^\d+$/.test(webhookTimestamp)) {
    return {
      ok: false,
      status: 401,
      message: 'Invalid webhook timestamp',
    };
  }

  const ts = Number(webhookTimestamp);
  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  const tolerance = input.toleranceSeconds ?? 300;
  if (!Number.isFinite(ts) || Math.abs(now - ts) > tolerance) {
    return {
      ok: false,
      status: 401,
      message: 'Webhook timestamp outside tolerance window',
    };
  }

  const expected = await signStandardWebhookPayload(
    input.secret,
    webhookId,
    webhookTimestamp,
    input.rawBody,
  );

  const candidates = webhookSignature.split(/\s+/).filter(Boolean);
  const matched = candidates.some((candidate) => constantTimeEquals(candidate, expected));
  if (!matched) {
    return {
      ok: false,
      status: 401,
      message: 'Invalid webhook signature',
    };
  }

  return { ok: true };
}

export function resolveSafeRedirectUrl(input: {
  redirectTo?: string;
  siteUrl?: string;
  publicSiteUrl?: string;
  allowedRedirectUrls?: string;
}): string {
  const defaultSite = (input.publicSiteUrl || input.siteUrl || 'https://portal.eagledigitalhouse.com').trim();
  let fallbackUrl = 'https://portal.eagledigitalhouse.com';
  try {
    const parsedDefault = new URL(defaultSite);
    if (parsedDefault.protocol === 'https:' || parsedDefault.protocol === 'http:') {
      fallbackUrl = parsedDefault.toString().replace(/\/+$/, '');
    }
  } catch {
    // Keep default fallback
  }

  const allowedOrigins = new Set<string>();
  const addOrigin = (raw?: string) => {
    if (!raw) return;
    try {
      const u = new URL(raw.trim());
      if (u.protocol === 'https:' || u.protocol === 'http:') {
        allowedOrigins.add(u.origin);
      }
    } catch {
      // Ignore invalid origin
    }
  };

  addOrigin(fallbackUrl);
  addOrigin(input.siteUrl);
  addOrigin(input.publicSiteUrl);
  if (input.allowedRedirectUrls) {
    for (const entry of input.allowedRedirectUrls.split(',')) {
      addOrigin(entry);
    }
  }

  const rawRedirect = (input.redirectTo ?? '').trim();
  if (!rawRedirect) {
    return fallbackUrl;
  }

  if (rawRedirect.startsWith('/') && !rawRedirect.startsWith('//')) {
    try {
      return new URL(rawRedirect, `${fallbackUrl}/`).toString();
    } catch {
      return fallbackUrl;
    }
  }

  try {
    const parsed = new URL(rawRedirect);
    if (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      allowedOrigins.has(parsed.origin)
    ) {
      return parsed.toString();
    }
  } catch {
    // Invalid URL
  }

  return fallbackUrl;
}

export function buildVerifyUrl(input: {
  supabasePublicUrl: string;
  tokenHash: string;
  type: string;
  redirectTo: string;
}): string {
  const base = input.supabasePublicUrl.trim().replace(/\/+$/, '');
  const params = new URLSearchParams({
    token: input.tokenHash,
    type: input.type,
    redirect_to: input.redirectTo,
  });
  return `${base}/auth/v1/verify?${params.toString()}`;
}

export function buildAuthHookEmails(
  payload: GoTrueSendEmailPayload,
  config: {
    supabasePublicUrl: string;
    publicSiteUrl?: string;
    allowedRedirectUrls?: string;
  },
): { ok: true; messages: EmailMessage[] } | { ok: false; status: number; message: string } {
  const user = payload.user;
  const emailData = payload.email_data;
  const recipientEmail = (user?.email ?? '').trim();
  const actionType = (emailData?.email_action_type ?? '').trim();

  if (!user || !emailData || !recipientEmail || !actionType) {
    return { ok: false, status: 400, message: 'Missing user or email_data fields' };
  }

  const recipientName =
    (typeof user.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()) ||
    (typeof user.user_metadata?.name === 'string' && user.user_metadata.name.trim()) ||
    undefined;

  const safeRedirectTo = resolveSafeRedirectUrl({
    redirectTo: emailData.redirect_to,
    siteUrl: emailData.site_url,
    publicSiteUrl: config.publicSiteUrl,
    allowedRedirectUrls: config.allowedRedirectUrls,
  });

  const makeLink = (tokenHash: string, type: string) =>
    buildVerifyUrl({
      supabasePublicUrl: config.supabasePublicUrl,
      tokenHash,
      type,
      redirectTo: safeRedirectTo,
    });

  switch (actionType) {
    case 'signup': {
      const tokenHash = (emailData.token_hash ?? '').trim();
      if (!tokenHash) return { ok: false, status: 400, message: 'Missing token_hash for signup' };
      const rendered = renderAuthSignupEmail({
        recipientEmail,
        recipientName,
        actionUrl: makeLink(tokenHash, 'signup'),
      });
      return { ok: true, messages: [{ to: recipientEmail, ...rendered }] };
    }

    case 'invite': {
      const tokenHash = (emailData.token_hash ?? '').trim();
      if (!tokenHash) return { ok: false, status: 400, message: 'Missing token_hash for invite' };
      const rendered = renderAuthInviteEmail({
        recipientEmail,
        recipientName,
        actionUrl: makeLink(tokenHash, 'invite'),
      });
      return { ok: true, messages: [{ to: recipientEmail, ...rendered }] };
    }

    case 'magiclink': {
      const tokenHash = (emailData.token_hash ?? '').trim();
      if (!tokenHash) return { ok: false, status: 400, message: 'Missing token_hash for magiclink' };
      const rendered = renderAuthMagicLinkEmail({
        recipientEmail,
        recipientName,
        actionUrl: makeLink(tokenHash, 'magiclink'),
      });
      return { ok: true, messages: [{ to: recipientEmail, ...rendered }] };
    }

    case 'recovery': {
      const tokenHash = (emailData.token_hash ?? '').trim();
      if (!tokenHash) return { ok: false, status: 400, message: 'Missing token_hash for recovery' };
      const rendered = renderAuthRecoveryEmail({
        recipientEmail,
        recipientName,
        actionUrl: makeLink(tokenHash, 'recovery'),
      });
      return { ok: true, messages: [{ to: recipientEmail, ...rendered }] };
    }

    case 'email_change': {
      const newEmail = (user.new_email ?? '').trim();
      const tokenHash = (emailData.token_hash ?? '').trim();
      const tokenHashNew = (emailData.token_hash_new ?? '').trim();

      if (!tokenHash && !tokenHashNew) {
        return { ok: false, status: 400, message: 'Missing token_hash for email_change' };
      }

      const messages: EmailMessage[] = [];
      if (newEmail && tokenHashNew) {
        // Secure Email Change: token_hash_new -> current email; token_hash -> new email
        const currentRendered = renderAuthEmailChangeEmail({
          recipientEmail,
          oldEmail: recipientEmail,
          newEmail,
          recipientName,
          actionUrl: makeLink(tokenHashNew, 'email_change'),
          isNewEmailStep: false,
        });
        messages.push({ to: recipientEmail, ...currentRendered });

        if (tokenHash) {
          const newRendered = renderAuthEmailChangeEmail({
            recipientEmail: newEmail,
            oldEmail: recipientEmail,
            newEmail,
            recipientName,
            actionUrl: makeLink(tokenHash, 'email_change'),
            isNewEmailStep: true,
          });
          messages.push({ to: newEmail, ...newRendered });
        }
      } else {
        const target = newEmail || recipientEmail;
        const rendered = renderAuthEmailChangeEmail({
          recipientEmail: target,
          oldEmail: recipientEmail,
          newEmail: newEmail || undefined,
          recipientName,
          actionUrl: makeLink(tokenHash || tokenHashNew, 'email_change'),
          isNewEmailStep: Boolean(newEmail),
        });
        messages.push({ to: target, ...rendered });
      }

      return { ok: true, messages };
    }

    case 'reauthentication': {
      const token = (emailData.token ?? '').trim();
      const tokenHash = (emailData.token_hash ?? '').trim();
      if (!token && !tokenHash) {
        return { ok: false, status: 400, message: 'Missing token for reauthentication' };
      }
      const rendered = renderAuthReauthenticationEmail({
        recipientEmail,
        recipientName,
        token: token || tokenHash,
        actionUrl: tokenHash ? makeLink(tokenHash, 'reauthentication') : undefined,
      });
      return { ok: true, messages: [{ to: recipientEmail, ...rendered }] };
    }

    default:
      return {
        ok: false,
        status: 400,
        message: `Unsupported email_action_type: ${actionType}`,
      };
  }
}

export function buildSampleModeEmail(
  payload: GoTrueSendEmailPayload,
  sampleAllowedToRaw?: string,
):
  | { ok: true; messages: EmailMessage[]; templateId: string }
  | { ok: false; status: number; message: string } {
  const allowedList = (sampleAllowedToRaw ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  if (allowedList.length === 0) {
    return {
      ok: false,
      status: 400,
      message: 'Sample mode is disabled (SAMPLE_ALLOWED_TO not configured)',
    };
  }

  const sample = payload.sample;
  if (!sample || typeof sample !== 'object') {
    return { ok: false, status: 400, message: 'Invalid sample payload' };
  }

  const to = (typeof sample.to === 'string' ? sample.to : '').trim();
  if (!to || !to.includes('@') || !allowedList.includes(to.toLowerCase())) {
    return { ok: false, status: 400, message: 'Sample recipient is not allowed' };
  }

  const templateKey = (typeof sample.template === 'string' ? sample.template : '').trim();
  if (!templateKey) {
    return { ok: false, status: 400, message: 'Missing sample template id' };
  }

  const found = renderEmailSampleById(templateKey);
  if (!found) {
    return { ok: false, status: 400, message: `Unknown sample template: ${templateKey}` };
  }

  const prefix = typeof sample.subject_prefix === 'string' ? sample.subject_prefix : '';
  return {
    ok: true,
    templateId: found.entry.id,
    messages: [
      {
        to,
        subject: `${prefix}${found.rendered.subject}`,
        html: found.rendered.html,
        text: found.rendered.text,
      },
    ],
  };
}
