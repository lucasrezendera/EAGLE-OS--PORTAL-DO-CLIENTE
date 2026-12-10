import {
  base64UrlDecode,
  base64UrlEncode,
  constantTimeEquals,
  hmacSha256Base64Url,
  sha256Bytes,
  sha256Hex,
} from './crypto.ts';
import { isIntegrationProviderId } from './providers.ts';
import type { IntegrationProviderId, OAuthStatePayload } from './types.ts';

export const OAUTH_STATE_TTL_SECONDS = 600; // 10 minutos
export const BROWSER_NONCE_COOKIE_NAME = 'portal_int_nonce';

export function parseCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    if (key !== name) continue;
    const val = trimmed.slice(eqIndex + 1).trim();
    return val ? decodeURIComponent(val) : null;
  }
  return null;
}

export function buildBrowserNonceSetCookie(nonce: string, maxAgeSeconds = OAUTH_STATE_TTL_SECONDS): string {
  return `${BROWSER_NONCE_COOKIE_NAME}=${encodeURIComponent(nonce)}; HttpOnly; Secure; SameSite=Lax; Path=/functions/v1; Max-Age=${maxAgeSeconds}`;
}

export function buildBrowserNonceClearCookie(): string {
  return `${BROWSER_NONCE_COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/functions/v1; Max-Age=0`;
}

export async function verifyBrowserNonce(
  cookieHeader: string | null,
  expectedHash: string | null | undefined,
): Promise<boolean> {
  if (!expectedHash || expectedHash.trim().length === 0) {
    return false;
  }
  const cookieNonce = parseCookieValue(cookieHeader, BROWSER_NONCE_COOKIE_NAME);
  if (!cookieNonce) {
    return false;
  }
  const actualHash = await sha256Hex(cookieNonce);
  return constantTimeEquals(actualHash, expectedHash);
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function generateRandomBase64Url(byteLength = 32): string {
  const bytes = crypto.getRandomValues(new Uint8Array(byteLength));
  return base64UrlEncode(bytes);
}

export async function computePkceChallengeS256(codeVerifier: string): Promise<string> {
  const digest = await sha256Bytes(codeVerifier);
  return base64UrlEncode(digest);
}

export async function computeStateHash(nonce: string): Promise<string> {
  return sha256Hex(nonce);
}

export async function createSignedState(
  input: {
    brandId: string;
    userId: string;
    provider: IntegrationProviderId;
    nonce?: string;
    nowMs?: number;
  },
  secret: string,
): Promise<{ state: string; payload: OAuthStatePayload; stateHash: string }> {
  const nonce = input.nonce ?? generateRandomBase64Url(32);
  const nowSec = Math.floor((input.nowMs ?? Date.now()) / 1000);
  const payload: OAuthStatePayload = {
    n: nonce,
    b: input.brandId,
    u: input.userId,
    p: input.provider,
    e: nowSec + OAUTH_STATE_TTL_SECONDS,
  };

  const encodedPayload = base64UrlEncode(encoder.encode(JSON.stringify(payload)));
  const signature = await hmacSha256Base64Url(secret, encodedPayload);
  const stateHash = await computeStateHash(nonce);

  return {
    state: `${encodedPayload}.${signature}`,
    payload,
    stateHash,
  };
}

export async function verifySignedState(
  state: string,
  secret: string,
  nowMs?: number,
): Promise<OAuthStatePayload | null> {
  if (!state || !secret) return null;
  const parts = state.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) return null;

  let expectedSig: string;
  try {
    expectedSig = await hmacSha256Base64Url(secret, encodedPayload);
  } catch {
    return null;
  }

  if (!constantTimeEquals(signature, expectedSig)) {
    return null;
  }

  let parsed: unknown;
  try {
    const json = decoder.decode(base64UrlDecode(encodedPayload));
    parsed = JSON.parse(json);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object') return null;
  const c = parsed as Record<string, unknown>;

  if (
    typeof c.n !== 'string' ||
    c.n.trim().length === 0 ||
    typeof c.b !== 'string' ||
    c.b.trim().length === 0 ||
    typeof c.u !== 'string' ||
    c.u.trim().length === 0 ||
    typeof c.p !== 'string' ||
    !isIntegrationProviderId(c.p) ||
    typeof c.e !== 'number' ||
    !Number.isFinite(c.e)
  ) {
    return null;
  }

  const nowSec = Math.floor((nowMs ?? Date.now()) / 1000);
  if (nowSec > c.e) {
    return null;
  }

  return {
    n: c.n,
    b: c.b,
    u: c.u,
    p: c.p,
    e: c.e,
  };
}

/**
 * Valida signed_request da Meta (Data Deletion Callback):
 * encoded_sig.payload onde sig = HMAC-SHA256(META_APP_SECRET, payload) em base64url.
 */
export async function verifyMetaSignedRequest(
  signedRequest: string,
  appSecret: string,
): Promise<{ user_id?: string; [key: string]: unknown } | null> {
  if (!signedRequest || !appSecret) return null;
  const parts = signedRequest.split('.');
  if (parts.length !== 2) return null;
  const [encodedSig, payload] = parts;
  if (!encodedSig || !payload) return null;

  let expectedSig: string;
  try {
    expectedSig = await hmacSha256Base64Url(appSecret, payload);
  } catch {
    return null;
  }

  const normalizedSig = encodedSig.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  if (!constantTimeEquals(normalizedSig, expectedSig)) {
    return null;
  }

  try {
    const decoded = decoder.decode(base64UrlDecode(payload));
    const data = JSON.parse(decoded) as Record<string, unknown>;
    if (!data || typeof data !== 'object') return null;
    return data as { user_id?: string; [key: string]: unknown };
  } catch {
    return null;
  }
}

export async function resolveDataDeletionTarget(
  signedRequest: string,
  secrets: { metaAppSecret?: string; instagramAppSecret?: string },
): Promise<{ provider: 'meta_ads' | 'instagram'; userId: string } | null> {
  const metaSecret = (secrets.metaAppSecret ?? '').trim();
  const igSecret = (secrets.instagramAppSecret ?? '').trim();

  if (metaSecret) {
    const metaPayload = await verifyMetaSignedRequest(signedRequest, metaSecret);
    if (metaPayload?.user_id) {
      return { provider: 'meta_ads', userId: String(metaPayload.user_id) };
    }
  }

  if (igSecret) {
    const igPayload = await verifyMetaSignedRequest(signedRequest, igSecret);
    if (igPayload?.user_id) {
      return { provider: 'instagram', userId: String(igPayload.user_id) };
    }
  }

  return null;
}

export interface OAuthCallbackStateRecord {
  brand_id: string;
  user_id: string;
  provider: string;
  code_verifier: string;
  browser_nonce_hash: string | null;
  expires_at: string;
  used_at: string | null;
}

export interface OAuthCallbackStateStore {
  findByHash(stateHash: string): Promise<OAuthCallbackStateRecord | null>;
  consumeAtomically(stateHash: string): Promise<{ code_verifier: string } | null>;
}

export async function validateAndConsumeOAuthCallbackState(params: {
  stateParam: string;
  cookieHeader: string | null;
  stateSecret: string;
  store: OAuthCallbackStateStore;
  nowMs?: number;
}): Promise<
  | { ok: true; payload: OAuthStatePayload; codeVerifier: string }
  | { ok: false; reason: string; provider?: IntegrationProviderId }
> {
  const nowMs = params.nowMs ?? Date.now();
  const statePayload = await verifySignedState(params.stateParam, params.stateSecret, nowMs);
  if (!statePayload) {
    return { ok: false, reason: 'invalid_state' };
  }

  const stateHash = await computeStateHash(statePayload.n);

  // (b) LÊ a linha do state sem marcar como usada
  const row = await params.store.findByHash(stateHash);
  if (
    !row ||
    row.used_at !== null ||
    Date.parse(row.expires_at) <= nowMs ||
    row.brand_id !== statePayload.b ||
    row.user_id !== statePayload.u ||
    row.provider !== statePayload.p
  ) {
    return { ok: false, reason: 'state_reused_or_expired', provider: statePayload.p };
  }

  // (c) Confere o cookie portal_int_nonce contra browser_nonce_hash SEM consumir o state
  const nonceOk = await verifyBrowserNonce(params.cookieHeader, row.browser_nonce_hash);
  if (!nonceOk) {
    return { ok: false, reason: 'session_mismatch', provider: statePayload.p };
  }

  // (d) Só agora marca used_at de forma atômica
  const consumed = await params.store.consumeAtomically(stateHash);
  if (!consumed) {
    return { ok: false, reason: 'state_reused_or_expired', provider: statePayload.p };
  }

  return {
    ok: true,
    payload: statePayload,
    codeVerifier: consumed.code_verifier,
  };
}

/**
 * Constrói URL de redirecionamento exclusivamente na origem de PORTAL_PUBLIC_URL.
 */
export function buildPortalRedirectUrl(
  portalPublicUrl: string,
  params: {
    integration: 'ok' | 'erro';
    provider?: string;
    reason?: string;
  },
): string {
  const base = portalPublicUrl.trim().replace(/\/+$/, '');
  const query = new URLSearchParams({ integration: params.integration });
  if (params.provider) query.set('provider', params.provider);
  if (params.reason) query.set('reason', params.reason);
  return `${base}/resultados?${query.toString()}`;
}
