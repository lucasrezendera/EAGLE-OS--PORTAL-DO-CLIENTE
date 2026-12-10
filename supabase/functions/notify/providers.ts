import { isSesConfigured, sendEmailFromEnv } from '../_shared/email/index.ts';

export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface WhatsAppPayload {
  toE164: string;
  text: string;
}

export interface DispatchResult {
  provider: string;
  status: 'sent' | 'skipped' | 'failed';
  errorMessage?: string;
}

export interface EmailProvider {
  readonly name: string;
  send(payload: EmailPayload): Promise<DispatchResult>;
}

export interface WhatsAppProvider {
  readonly name: string;
  send(payload: WhatsAppPayload): Promise<DispatchResult>;
}

class DisabledProvider implements EmailProvider, WhatsAppProvider {
  readonly name = 'disabled';
  async send(): Promise<DispatchResult> {
    return { provider: this.name, status: 'skipped', errorMessage: 'Provider disabled' };
  }
}

class SesV2EmailProvider implements EmailProvider {
  readonly name = 'sesv2';

  async send(payload: EmailPayload): Promise<DispatchResult> {
    const outcome = await sendEmailFromEnv(payload);
    if (!outcome.sent) {
      return {
        provider: outcome.provider,
        status: outcome.provider === 'disabled' ? 'skipped' : 'failed',
        errorMessage: outcome.error,
      };
    }
    return { provider: this.name, status: 'sent' };
  }
}

class MetaWhatsAppProvider implements WhatsAppProvider {
  readonly name = 'meta';
  constructor(
    private readonly accessToken: string,
    private readonly phoneNumberId: string,
  ) {}

  async send(payload: WhatsAppPayload): Promise<DispatchResult> {
    const toDigits = payload.toE164.replace(/\D/g, '');
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${this.phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: toDigits,
          type: 'text',
          text: {
            preview_url: true,
            body: payload.text,
          },
        }),
      },
    );

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      return {
        provider: this.name,
        status: 'failed',
        errorMessage: `Meta WA HTTP ${res.status}: ${body.slice(0, 300)}`,
      };
    }

    return { provider: this.name, status: 'sent' };
  }
}

class TwilioWhatsAppProvider implements WhatsAppProvider {
  readonly name = 'twilio';
  constructor(
    private readonly accountSid: string,
    private readonly authToken: string,
    private readonly fromWhatsApp: string,
  ) {}

  async send(payload: WhatsAppPayload): Promise<DispatchResult> {
    const from = this.fromWhatsApp.startsWith('whatsapp:')
      ? this.fromWhatsApp
      : `whatsapp:${this.fromWhatsApp}`;
    const to = `whatsapp:${payload.toE164}`;

    const form = new URLSearchParams({
      From: from,
      To: to,
      Body: payload.text,
    });

    const auth = btoa(`${this.accountSid}:${this.authToken}`);
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${this.accountSid}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      },
    );

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      return {
        provider: this.name,
        status: 'failed',
        errorMessage: `Twilio HTTP ${res.status}: ${body.slice(0, 300)}`,
      };
    }

    return { provider: this.name, status: 'sent' };
  }
}

export function createEmailProviderFromEnv(): EmailProvider {
  const kind = (Deno.env.get('EMAIL_PROVIDER') ?? 'sesv2').toLowerCase();
  if (kind === 'disabled' || kind === 'none') {
    return new DisabledProvider();
  }
  if (!isSesConfigured()) {
    return new DisabledProvider();
  }
  return new SesV2EmailProvider();
}

export function createWhatsAppProviderFromEnv(): WhatsAppProvider {
  const kind = (Deno.env.get('WHATSAPP_PROVIDER') ?? 'disabled').toLowerCase();
  if (kind === 'meta') {
    const token = Deno.env.get('META_WA_ACCESS_TOKEN') ?? '';
    const phoneId = Deno.env.get('META_WA_PHONE_NUMBER_ID') ?? '';
    if (!token || !phoneId) return new DisabledProvider();
    return new MetaWhatsAppProvider(token, phoneId);
  }
  if (kind === 'twilio') {
    const sid = Deno.env.get('TWILIO_ACCOUNT_SID') ?? '';
    const token = Deno.env.get('TWILIO_AUTH_TOKEN') ?? '';
    const from = Deno.env.get('TWILIO_WHATSAPP_FROM') ?? '';
    if (!sid || !token || !from) return new DisabledProvider();
    return new TwilioWhatsAppProvider(sid, token, from);
  }
  return new DisabledProvider();
}
