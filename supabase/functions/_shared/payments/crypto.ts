const encoder = new TextEncoder();

/**
 * Comparação em tempo constante para evitar timing attacks.
 */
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

function bufferToHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i]!.toString(16).padStart(2, '0');
  }
  return hex;
}

export async function hmacHex(
  algorithm: 'SHA-256' | 'SHA-1',
  secret: string,
  message: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: { name: algorithm } },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return bufferToHex(signature);
}

export function hmacSha256Hex(secret: string, message: string): Promise<string> {
  return hmacHex('SHA-256', secret, message);
}

export function hmacSha1Hex(secret: string, message: string): Promise<string> {
  return hmacHex('SHA-1', secret, message);
}

/**
 * Faz parsing de headers estilo `t=1700000000,v1=abc,v1=def`.
 */
export function parseKeyValueHeader(headerValue: string): Map<string, string[]> {
  const result = new Map<string, string[]>();
  for (const part of headerValue.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const val = trimmed.slice(eqIndex + 1).trim();
    if (!key || !val) continue;
    const list = result.get(key) ?? [];
    list.push(val);
    result.set(key, list);
  }
  return result;
}
