export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export interface SendEmailResult {
  sent: boolean;
  provider: 'sesv2' | 'disabled';
  messageId?: string;
  error?: string;
}

export interface SesConfig {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
  region: string;
  from: string;
}
