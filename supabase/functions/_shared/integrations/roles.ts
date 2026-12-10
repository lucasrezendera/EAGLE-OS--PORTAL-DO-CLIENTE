import { base64UrlDecode } from './crypto.ts';

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

export function normalizeOrigin(portalPublicUrl: string): string {
  const trimmed = portalPublicUrl.trim().replace(/\/+$/, '');
  try {
    return new URL(trimmed).origin;
  } catch {
    return trimmed;
  }
}

export function buildCredentialCorsHeaders(portalPublicUrl: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': normalizeOrigin(portalPublicUrl),
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

export function jsonResponse(
  body: Record<string, unknown>,
  status = 200,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      ...(extraHeaders ?? {}),
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

export function extractBearerToken(req: Request): string | null {
  const auth = req.headers.get('authorization') ?? req.headers.get('Authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(auth.trim());
  return match?.[1]?.trim() || null;
}

export function decodeJwtClaims(jwt: string): {
  aal?: string;
  app_metadata?: Record<string, unknown>;
} {
  try {
    const parts = jwt.split('.');
    if (parts.length < 2 || !parts[1]) return {};
    const json = new TextDecoder().decode(base64UrlDecode(parts[1]));
    const parsed = JSON.parse(json) as Record<string, unknown>;
    return {
      aal: typeof parsed.aal === 'string' ? parsed.aal : undefined,
      app_metadata:
        parsed.app_metadata && typeof parsed.app_metadata === 'object'
          ? (parsed.app_metadata as Record<string, unknown>)
          : undefined,
    };
  } catch {
    return {};
  }
}

export interface IntegrationAuthUser {
  id: string;
  email?: string;
  email_confirmed_at?: string | null;
  app_metadata?: Record<string, unknown>;
}

export interface IntegrationRoleDb {
  getUserFromJwt(jwt: string): Promise<IntegrationAuthUser | null>;
  getUserById?(userId: string): Promise<IntegrationAuthUser | null>;
  hasVerifiedTotpFactor(userId: string): Promise<boolean>;
  isSystemAdmin(userId: string): Promise<boolean>;
  getBrandMembership(
    userId: string,
    brandId: string,
  ): Promise<{ role: string; status: string } | null>;
}

export async function isMfaSatisfied(
  db: IntegrationRoleDb,
  userId: string,
  jwt: string,
): Promise<boolean> {
  const claims = decodeJwtClaims(jwt);
  if (claims.aal === 'aal2') return true;
  const hasTotp = await db.hasVerifiedTotpFactor(userId);
  return !hasTotp;
}

export async function isBrandAdminOrSystemAdmin(
  db: IntegrationRoleDb,
  userId: string,
  brandId: string,
  appMetadata?: Record<string, unknown>,
): Promise<boolean> {
  if (appMetadata?.admin === true || appMetadata?.agency === true) {
    return true;
  }
  if (await db.isSystemAdmin(userId)) {
    return true;
  }
  const membership = await db.getBrandMembership(userId, brandId);
  return membership?.status === 'active' && membership.role === 'admin';
}

export async function isVerifiedBrandAdminOrSystemAdmin(
  db: IntegrationRoleDb,
  userId: string,
  brandId: string,
): Promise<boolean> {
  if (db.getUserById) {
    const user = await db.getUserById(userId);
    if (!user || !user.email_confirmed_at) {
      return false;
    }
    return isBrandAdminOrSystemAdmin(db, userId, brandId, user.app_metadata);
  }
  return isBrandAdminOrSystemAdmin(db, userId, brandId);
}

export async function requireIntegrationAdmin(params: {
  req: Request;
  db: IntegrationRoleDb;
  brandId: string;
  corsHeaders?: Record<string, string>;
}): Promise<{ userId: string } | Response> {
  const extraHeaders = params.corsHeaders;
  const jwt = extractBearerToken(params.req);
  if (!jwt) {
    return jsonResponse(
      { ok: false, error: 'unauthorized', message: 'Sessão inválida.' },
      401,
      extraHeaders,
    );
  }

  const user = await params.db.getUserFromJwt(jwt);
  if (!user) {
    return jsonResponse(
      { ok: false, error: 'unauthorized', message: 'Sessão expirada.' },
      401,
      extraHeaders,
    );
  }

  if (!user.email_confirmed_at) {
    return jsonResponse(
      {
        ok: false,
        error: 'email_not_confirmed',
        message: 'Confirme seu e-mail antes de gerenciar conexões.',
      },
      403,
      extraHeaders,
    );
  }

  const mfaOk = await isMfaSatisfied(params.db, user.id, jwt);
  if (!mfaOk) {
    return jsonResponse(
      { ok: false, error: 'mfa_required', message: 'Confirme a verificação em duas etapas.' },
      403,
      extraHeaders,
    );
  }

  const claims = decodeJwtClaims(jwt);
  const isAdmin = await isBrandAdminOrSystemAdmin(
    params.db,
    user.id,
    params.brandId,
    user.app_metadata ?? claims.app_metadata,
  );
  if (!isAdmin) {
    return jsonResponse(
      { ok: false, error: 'forbidden', message: 'Apenas administradores podem gerenciar conexões.' },
      403,
      extraHeaders,
    );
  }

  return { userId: user.id };
}
