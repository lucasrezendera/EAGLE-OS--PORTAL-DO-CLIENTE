const encoder = new TextEncoder();

export type EnvReader = (key: string) => string | undefined;

export type NotifyAuthResult =
  | { ok: true }
  | { ok: false; status: 503 | 401; body: { error: string } };

export type NotifyPrecheckResult =
  | { proceed: true }
  | { proceed: false; status: 405 | 503 | 401 | 200; body: Record<string, unknown> };

/**
 * Comparação em tempo constante baseada em digest SHA-256 (tamanho fixo de 32 bytes),
 * evitando vazamento por tamanho diferente ou short-circuit.
 */
export async function constantTimeEquals(a: string, b: string): Promise<boolean> {
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(a)),
    crypto.subtle.digest('SHA-256', encoder.encode(b)),
  ]);
  const bytesA = new Uint8Array(hashA);
  const bytesB = new Uint8Array(hashB);
  let diff = 0;
  for (let i = 0; i < bytesA.length; i++) {
    diff |= bytesA[i]! ^ bytesB[i]!;
  }
  return diff === 0;
}

export function extractNotifyWebhookSecret(headers: Headers): string {
  const headerSecret = headers.get('x-webhook-secret')?.trim() ?? '';
  if (headerSecret) {
    return headerSecret;
  }

  const authHeader = headers.get('authorization')?.trim() ?? '';
  const bearerMatch = /^Bearer\s+(.+)$/i.exec(authHeader);
  return bearerMatch ? bearerMatch[1]!.trim() : '';
}

export async function authorizeNotifyRequest(
  req: Request,
  env: EnvReader,
): Promise<NotifyAuthResult> {
  const webhookSecret = (env('NOTIFY_WEBHOOK_SECRET') ?? '').trim();
  if (!webhookSecret) {
    return { ok: false, status: 503, body: { error: 'notify_not_configured' } };
  }

  const provided = extractNotifyWebhookSecret(req.headers);
  const isValid = await constantTimeEquals(provided, webhookSecret);
  if (!isValid) {
    return { ok: false, status: 401, body: { error: 'Unauthorized' } };
  }

  return { ok: true };
}

export async function runNotifyPrechecks(
  req: Request,
  env: EnvReader,
): Promise<NotifyPrecheckResult> {
  if (req.method !== 'POST') {
    return { proceed: false, status: 405, body: { error: 'Method not allowed' } };
  }

  const auth = await authorizeNotifyRequest(req, env);
  if (!auth.ok) {
    return { proceed: false, status: auth.status, body: auth.body };
  }

  // Desativado por padrão até configuração explícita no ambiente
  const enabled = (env('NOTIFY_ENABLED') ?? 'false').trim().toLowerCase() === 'true';
  if (!enabled) {
    return {
      proceed: false,
      status: 200,
      body: { ok: true, skipped: true, reason: 'NOTIFY_ENABLED is false' },
    };
  }

  return { proceed: true };
}
