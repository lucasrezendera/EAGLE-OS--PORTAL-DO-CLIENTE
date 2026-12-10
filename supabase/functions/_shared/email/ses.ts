import type { EmailMessage, SendEmailResult, SesConfig } from './types.ts';

const encoder = new TextEncoder();

function readEnv(name: string): string {
  const denoEnv = (globalThis as { Deno?: { env?: { get(k: string): string | undefined } } }).Deno?.env;
  if (denoEnv) {
    return (denoEnv.get(name) ?? '').trim();
  }
  const nodeProcess = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  return (nodeProcess?.env?.[name] ?? '').trim();
}

export function getSesConfigFromEnv(): SesConfig | null {
  const accessKeyId = readEnv('AWS_ACCESS_KEY_ID');
  const secretAccessKey = readEnv('AWS_SECRET_ACCESS_KEY');
  const sessionToken = readEnv('AWS_SESSION_TOKEN') || undefined;
  const region = readEnv('AWS_REGION') || readEnv('EAGLE_SES_REGION') || 'us-east-2';
  const from = readEnv('EMAIL_FROM') || readEnv('EAGLE_SES_FROM');

  if (!accessKeyId || !secretAccessKey || !from) {
    return null;
  }

  return {
    accessKeyId,
    secretAccessKey,
    sessionToken,
    region,
    from,
  };
}

export function isSesConfigured(): boolean {
  return getSesConfigFromEnv() !== null;
}

function toHex(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i]!.toString(16).padStart(2, '0');
  }
  return out;
}

async function sha256Hex(data: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(data));
  return toHex(digest);
}

async function hmacSha256(key: Uint8Array | ArrayBuffer, data: string): Promise<ArrayBuffer> {
  const keyBytes = key instanceof Uint8Array ? key : new Uint8Array(key);
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes.buffer.slice(keyBytes.byteOffset, keyBytes.byteOffset + keyBytes.byteLength) as ArrayBuffer,
    { name: 'HMAC', hash: { name: 'SHA-256' } },
    false,
    ['sign'],
  );
  return crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(data));
}

async function deriveSigningKey(
  secretAccessKey: string,
  dateStamp: string,
  region: string,
  service: string,
): Promise<ArrayBuffer> {
  const kDate = await hmacSha256(encoder.encode(`AWS4${secretAccessKey}`), dateStamp);
  const kRegion = await hmacSha256(kDate, region);
  const kService = await hmacSha256(kRegion, service);
  return hmacSha256(kService, 'aws4_request');
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString(); // YYYY-MM-DDTHH:mm:ss.sssZ
  const dateStamp = iso.slice(0, 10).replace(/-/g, '');
  const timeStamp = iso.slice(11, 19).replace(/:/g, '');
  return {
    amzDate: `${dateStamp}T${timeStamp}Z`,
    dateStamp,
  };
}

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export async function signSesV2Request(
  config: SesConfig,
  payloadJson: string,
  now: Date = new Date(),
): Promise<{ url: string; headers: Record<string, string> }> {
  const host = `email.${config.region}.amazonaws.com`;
  const canonicalUri = '/v2/email/outbound-emails';
  const url = `https://${host}${canonicalUri}`;
  const { amzDate, dateStamp } = formatAmzDate(now);
  const payloadHash = await sha256Hex(payloadJson);

  const headerPairs: [string, string][] = [
    ['content-type', 'application/json'],
    ['host', host],
    ['x-amz-content-sha256', payloadHash],
    ['x-amz-date', amzDate],
  ];
  if (config.sessionToken) {
    headerPairs.push(['x-amz-security-token', config.sessionToken]);
  }
  headerPairs.sort((a, b) => a[0].localeCompare(b[0]));

  const canonicalHeaders = headerPairs.map(([k, v]) => `${k}:${v}\n`).join('');
  const signedHeaders = headerPairs.map(([k]) => k).join(';');

  const canonicalRequest = [
    'POST',
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${config.region}/ses/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = await deriveSigningKey(config.secretAccessKey, dateStamp, config.region, 'ses');
  const signature = toHex(await hmacSha256(signingKey, stringToSign));

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Amz-Date': amzDate,
    'X-Amz-Content-Sha256': payloadHash,
    Authorization: authorization,
  };
  if (config.sessionToken) {
    headers['X-Amz-Security-Token'] = config.sessionToken;
  }

  return { url, headers };
}

export async function sendEmailViaSes(
  config: SesConfig,
  email: EmailMessage,
  fetchFn: FetchLike = fetch,
): Promise<SendEmailResult> {
  const bodyObj: Record<string, unknown> = {
    FromEmailAddress: config.from,
    Destination: {
      ToAddresses: [email.to],
    },
    Content: {
      Simple: {
        Subject: { Data: email.subject, Charset: 'UTF-8' },
        Body: {
          Html: { Data: email.html, Charset: 'UTF-8' },
          Text: { Data: email.text, Charset: 'UTF-8' },
        },
      },
    },
  };
  if (email.replyTo) {
    bodyObj.ReplyToAddresses = [email.replyTo];
  }

  const payloadJson = JSON.stringify(bodyObj);

  try {
    const { url, headers } = await signSesV2Request(config, payloadJson);
    const res = await fetchFn(url, {
      method: 'POST',
      headers,
      body: payloadJson,
    });

    const textBody = await res.text().catch(() => '');
    if (!res.ok) {
      return {
        sent: false,
        provider: 'sesv2',
        error: `SES HTTP ${res.status}: ${textBody.slice(0, 300)}`,
      };
    }

    let messageId: string | undefined;
    try {
      const parsed = JSON.parse(textBody) as { MessageId?: string };
      messageId = parsed.MessageId;
    } catch {
      // Ignore JSON parse errors on 2xx
    }

    return {
      sent: true,
      provider: 'sesv2',
      messageId,
    };
  } catch (err) {
    return {
      sent: false,
      provider: 'sesv2',
      error: err instanceof Error ? err.message.slice(0, 300) : 'SES request failed',
    };
  }
}

export async function sendEmailFromEnv(
  email: EmailMessage,
  fetchFn: FetchLike = fetch,
): Promise<SendEmailResult> {
  const config = getSesConfigFromEnv();
  if (!config) {
    return {
      sent: false,
      provider: 'disabled',
      error: 'SES_NOT_CONFIGURED',
    };
  }
  return sendEmailViaSes(config, email, fetchFn);
}
