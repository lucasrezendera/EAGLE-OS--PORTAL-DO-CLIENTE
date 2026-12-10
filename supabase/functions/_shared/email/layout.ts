const DEFAULT_LOGO_URL = 'https://portal.eagledigitalhouse.com/email/logo.png';
const DEFAULT_ASSETS_BASE_URL = 'https://portal.eagledigitalhouse.com/email';

export const PALETTE = {
  canvas: '#f5f6f8',
  card: '#ffffff',
  surfaceSubtle: '#f8f9fb',
  surfaceMuted: '#f0f2f5',
  ink: '#16181d',
  body: '#2c313a',
  soft: '#5b6170',
  muted: '#7d8594',
  line: '#e3e5ea',
  accent: '#0b7f91',
  accentBg: '#eef6f8',
  accentBorder: '#c5e2e7',
  success: '#0f8a6c',
  successBg: '#ecf8f4',
  successBorder: '#bce8da',
  warning: '#b4690e',
  warningBg: '#fdf6eb',
  warningBorder: '#f3d9b1',
  danger: '#c93b3b',
  dangerBg: '#fdf0f0',
  dangerBorder: '#f3c6c6',
  buttonBg: '#16181d',
  buttonText: '#ffffff',
} as const;

export type EmailTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

export type EmailBannerName =
  | 'overdue'
  | 'invoice'
  | 'payment-confirmed'
  | 'receipt'
  | 'approval-needed'
  | 'approval-decided'
  | 'new-delivery'
  | 'welcome';

export function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
    .replaceAll('`', '&#96;');
}

const SHORT_TEXT_MAX_LEN = 220;

export function preventOrphan(raw: string): string {
  const trimmed = raw.trim();
  const escaped = escapeHtml(trimmed);
  if (!trimmed || /https?:\/\//i.test(trimmed) || trimmed.length > SHORT_TEXT_MAX_LEN) {
    return escaped;
  }
  return escaped.replace(/\s+([^\s]+)$/, '&nbsp;$1');
}

export function preventOrphanHtml(safeHtml: string): string {
  const trimmed = safeHtml.trim();
  if (!trimmed || /https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const plainLen = trimmed.replace(/<[^>]*>/g, '').length;
  if (plainLen > SHORT_TEXT_MAX_LEN) {
    return trimmed;
  }
  return trimmed.replace(
    / (?=(?:<[a-z0-9]+(?:\s[^>]*)?>)*[^<>\s]+(?:<\/[a-z0-9]+>)*[^\w\s<>]*$)/i,
    '&nbsp;',
  );
}

export function sanitizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '#';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:'
    ) {
      return parsed.toString();
    }
  } catch {
    // Invalid URL
  }
  return '#';
}

function readEnv(key: string): string {
  const denoEnv = (globalThis as { Deno?: { env?: { get(k: string): string | undefined } } }).Deno?.env;
  const nodeEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  return (denoEnv?.get(key) ?? nodeEnv?.[key] ?? '').trim();
}

export function resolveLogoUrl(override?: string): string {
  if (override && override.trim()) {
    return sanitizeUrl(override);
  }
  const explicitLogo = readEnv('EMAIL_LOGO_URL');
  if (explicitLogo) {
    return sanitizeUrl(explicitLogo);
  }
  const portal = readEnv('PORTAL_PUBLIC_URL');
  return portal ? sanitizeUrl(`${portal.replace(/\/+$/, '')}/email/logo.png`) : DEFAULT_LOGO_URL;
}

export function resolveBannerUrl(name: EmailBannerName, overrideBaseUrl?: string): string {
  if (overrideBaseUrl && overrideBaseUrl.trim()) {
    return sanitizeUrl(`${overrideBaseUrl.trim().replace(/\/+$/, '')}/banners/${name}.jpg`);
  }
  const explicitBase = readEnv('EMAIL_ASSETS_BASE_URL');
  if (explicitBase) {
    return sanitizeUrl(`${explicitBase.replace(/\/+$/, '')}/banners/${name}.jpg`);
  }
  const portal = readEnv('PORTAL_PUBLIC_URL');
  const base = portal ? `${portal.replace(/\/+$/, '')}/email` : DEFAULT_ASSETS_BASE_URL;
  return sanitizeUrl(`${base}/banners/${name}.jpg`);
}

export interface EmailDetailRow {
  label: string;
  value: string;
}

export interface EmailStep {
  title: string;
  description?: string;
}

const FONT_STACK = `'Inter Tight',Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif`;
const MONO_STACK = `'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace`;

function toneColors(tone: EmailTone): { fg: string; bg: string; border: string; darkClass: string } {
  switch (tone) {
    case 'accent':
      return { fg: PALETTE.accent, bg: PALETTE.accentBg, border: PALETTE.accentBorder, darkClass: 'email-tone-accent' };
    case 'success':
      return { fg: PALETTE.success, bg: PALETTE.successBg, border: PALETTE.successBorder, darkClass: 'email-tone-success' };
    case 'warning':
      return { fg: PALETTE.warning, bg: PALETTE.warningBg, border: PALETTE.warningBorder, darkClass: 'email-tone-warning' };
    case 'danger':
      return { fg: PALETTE.danger, bg: PALETTE.dangerBg, border: PALETTE.dangerBorder, darkClass: 'email-tone-danger' };
    default:
      return { fg: PALETTE.soft, bg: PALETTE.surfaceSubtle, border: PALETTE.line, darkClass: 'email-subtle' };
  }
}

export function renderStatusBadge(label: string, tone: EmailTone = 'neutral'): string {
  const c = toneColors(tone);
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 14px;">
    <tr>
      <td class="${c.darkClass}" style="background-color:${c.bg};border:1px solid ${c.border};border-radius:999px;padding:5px 12px;font-family:${FONT_STACK};font-size:11px;font-weight:700;letter-spacing:0.07em;text-transform:uppercase;color:${c.fg};line-height:1.2;">
        ${escapeHtml(label)}
      </td>
    </tr>
  </table>`;
}

export function renderEyebrow(label: string, tone: EmailTone = 'accent'): string {
  const c = toneColors(tone);
  return `<div class="${c.darkClass}-text" style="margin:0 0 8px;font-family:${FONT_STACK};font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${c.fg};line-height:1.3;">${escapeHtml(label)}</div>`;
}

export function renderHeading(text: string, sizePx = 22): string {
  return `<h1 class="email-ink" style="margin:0 0 16px;font-family:${FONT_STACK};font-size:${sizePx}px;font-weight:700;line-height:1.25;letter-spacing:-0.02em;color:${PALETTE.ink};text-wrap:balance;">${preventOrphan(text)}</h1>`;
}

export function renderParagraphs(paragraphs: string[]): string {
  return paragraphs
    .filter((p) => p.trim().length > 0)
    .map((p) => {
      const balanced = preventOrphanHtml(p);
      const plainLen = p.replace(/<[^>]*>/g, '').length;
      const wrapCss = plainLen <= SHORT_TEXT_MAX_LEN ? 'text-wrap:balance;' : '';
      return `<p class="email-body" style="margin:0 0 14px;font-family:${FONT_STACK};font-size:15px;line-height:1.6;color:${PALETTE.body};${wrapCss}">${balanced}</p>`;
    })
    .join('\n');
}

export function renderBannerHero(input: {
  banner: EmailBannerName;
  alt: string;
  assetsBaseUrl?: string;
}): string {
  const src = resolveBannerUrl(input.banner, input.assetsBaseUrl);
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
    <tr>
      <td style="padding:0;line-height:0;font-size:0;">
        <img src="${escapeHtml(src)}" width="600" height="200" alt="${escapeHtml(input.alt)}" class="email-banner-img" style="display:block;width:100%;max-width:600px;height:auto;border:0;outline:none;text-decoration:none;" />
      </td>
    </tr>
  </table>`;
}

export function renderSummaryCard(input: {
  label?: string;
  highlightValue?: string;
  highlightCaption?: string;
  tone?: EmailTone;
  rows: EmailDetailRow[];
  dashedTop?: boolean;
}): string {
  const tone = input.tone ?? 'neutral';
  const c = toneColors(tone);
  const topBorder = input.dashedTop
    ? `border-top:2px dashed ${PALETTE.line};`
    : `border:1px solid ${PALETTE.line};`;
  const cardStyle = input.dashedTop
    ? `margin:18px 0 20px;background-color:${PALETTE.surfaceSubtle};border-left:1px solid ${PALETTE.line};border-right:1px solid ${PALETTE.line};border-bottom:1px solid ${PALETTE.line};${topBorder}border-radius:10px;`
    : `margin:18px 0 20px;background-color:${PALETTE.surfaceSubtle};${topBorder}border-radius:10px;`;

  const highlightHtml = input.highlightValue
    ? `<tr>
        <td style="padding:18px 20px ${input.rows.length > 0 ? '14px' : '18px'};border-bottom:${input.rows.length > 0 ? `1px solid ${PALETTE.line}` : 'none'};">
          ${input.label ? `<div class="email-soft" style="margin:0 0 4px;font-family:${FONT_STACK};font-size:11px;font-weight:700;letter-spacing:0.07em;text-transform:uppercase;color:${PALETTE.soft};">${escapeHtml(input.label)}</div>` : ''}
          <div class="${tone === 'danger' ? 'email-danger-text' : tone === 'success' ? 'email-success-text' : 'email-ink'}" style="font-family:${FONT_STACK};font-size:28px;font-weight:700;letter-spacing:-0.025em;line-height:1.15;color:${tone === 'neutral' ? PALETTE.ink : c.fg};">${escapeHtml(input.highlightValue)}</div>
          ${input.highlightCaption ? `<div class="email-soft" style="margin:6px 0 0;font-family:${FONT_STACK};font-size:13px;line-height:1.45;color:${PALETTE.soft};">${escapeHtml(input.highlightCaption)}</div>` : ''}
        </td>
      </tr>`
    : '';

  const rowsHtml =
    input.rows.length > 0
      ? `<tr>
          <td style="padding:14px 20px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
              ${input.rows
                .map(
                  (row, idx) => `<tr>
                    <td class="email-soft" style="padding:${idx === 0 ? '0' : '8px'} 12px ${idx === input.rows.length - 1 ? '0' : '8px'} 0;font-family:${FONT_STACK};font-size:13px;line-height:1.45;color:${PALETTE.soft};border-bottom:${idx === input.rows.length - 1 ? 'none' : `1px solid ${PALETTE.line}`};vertical-align:top;width:40%;">${escapeHtml(row.label)}</td>
                    <td class="email-ink" align="right" style="padding:${idx === 0 ? '0' : '8px'} 0 ${idx === input.rows.length - 1 ? '0' : '8px'} 12px;font-family:${FONT_STACK};font-size:13px;line-height:1.45;font-weight:600;color:${PALETTE.ink};border-bottom:${idx === input.rows.length - 1 ? 'none' : `1px solid ${PALETTE.line}`};vertical-align:top;word-break:break-word;">${escapeHtml(row.value)}</td>
                  </tr>`,
                )
                .join('')}
            </table>
          </td>
        </tr>`
      : '';

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="email-subtle" style="${cardStyle}">
    ${highlightHtml}
    ${rowsHtml}
  </table>`;
}

export function renderCodeBlock(code: string, caption?: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0 20px;">
    <tr>
      <td align="center" class="email-subtle" style="background-color:${PALETTE.surfaceSubtle};border:1px solid ${PALETTE.line};border-radius:12px;padding:22px 20px;">
        <div class="email-ink" style="font-family:${MONO_STACK};font-size:32px;font-weight:700;letter-spacing:8px;color:${PALETTE.ink};line-height:1.2;">${escapeHtml(code)}</div>
        ${caption ? `<div class="email-soft" style="margin-top:10px;font-family:${FONT_STACK};font-size:12px;line-height:1.4;color:${PALETTE.soft};">${escapeHtml(caption)}</div>` : ''}
      </td>
    </tr>
  </table>`;
}

export function renderTimelineSteps(title: string, steps: EmailStep[]): string {
  if (steps.length === 0) return '';
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="email-subtle" style="margin:20px 0 18px;background-color:${PALETTE.surfaceSubtle};border:1px solid ${PALETTE.line};border-radius:10px;">
    <tr>
      <td style="padding:16px 20px;">
        <div class="email-soft" style="margin:0 0 12px;font-family:${FONT_STACK};font-size:11px;font-weight:700;letter-spacing:0.07em;text-transform:uppercase;color:${PALETTE.soft};">${escapeHtml(title)}</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          ${steps
            .map(
              (step, idx) => `<tr>
                <td width="30" valign="top" style="padding:${idx === 0 ? '0' : '10px'} 12px ${idx === steps.length - 1 ? '0' : '10px'} 0;">
                  <div class="email-step-badge" style="width:24px;height:24px;border-radius:999px;background-color:${PALETTE.ink};color:#ffffff;font-family:${FONT_STACK};font-size:12px;font-weight:700;line-height:24px;text-align:center;">${idx + 1}</div>
                </td>
                <td valign="top" style="padding:${idx === 0 ? '0' : '10px'} 0 ${idx === steps.length - 1 ? '0' : '10px'} 0;border-bottom:${idx === steps.length - 1 ? 'none' : `1px solid ${PALETTE.line}`};">
                  <div class="email-ink" style="font-family:${FONT_STACK};font-size:14px;font-weight:600;line-height:1.35;color:${PALETTE.ink};">${escapeHtml(step.title)}</div>
                  ${step.description ? `<div class="email-soft" style="margin-top:2px;font-family:${FONT_STACK};font-size:13px;line-height:1.45;color:${PALETTE.soft};">${escapeHtml(step.description)}</div>` : ''}
                </td>
              </tr>`,
            )
            .join('')}
        </table>
      </td>
    </tr>
  </table>`;
}

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'EG';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export function renderQuoteBubble(input: {
  senderName: string;
  contextLabel?: string;
  message: string;
}): string {
  const initials = initialsFromName(input.senderName);
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="email-subtle" style="margin:16px 0 20px;background-color:${PALETTE.surfaceSubtle};border:1px solid ${PALETTE.line};border-radius:12px;">
    <tr>
      <td style="padding:18px 20px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td width="40" valign="top" style="padding-right:12px;">
              <div style="width:36px;height:36px;border-radius:999px;background-color:${PALETTE.accent};color:#ffffff;font-family:${FONT_STACK};font-size:13px;font-weight:700;line-height:36px;text-align:center;">${escapeHtml(initials)}</div>
            </td>
            <td valign="middle">
              <div class="email-ink" style="font-family:${FONT_STACK};font-size:14px;font-weight:700;line-height:1.25;color:${PALETTE.ink};">${escapeHtml(input.senderName)}</div>
              ${input.contextLabel ? `<div class="email-soft" style="font-family:${FONT_STACK};font-size:12px;line-height:1.3;color:${PALETTE.soft};">${escapeHtml(input.contextLabel)}</div>` : ''}
            </td>
          </tr>
        </table>
        <div class="email-body" style="margin:14px 0 0;padding:12px 14px;border-left:3px solid ${PALETTE.accent};background-color:${PALETTE.card};border-radius:0 8px 8px 0;font-family:${FONT_STACK};font-size:14px;line-height:1.55;color:${PALETTE.body};">
          “${escapeHtml(input.message)}”
        </div>
      </td>
    </tr>
  </table>`;
}

export function renderPaymentMethodsStrip(methods: string[] = ['Pix', 'Boleto bancário', 'Cartão de crédito']): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;">
    <tr>
      <td class="email-soft" style="font-family:${FONT_STACK};font-size:12px;line-height:1.5;color:${PALETTE.soft};">
        <strong class="email-ink" style="color:${PALETTE.ink};">Formas de pagamento aceitas:</strong> ${methods.map(escapeHtml).join(' · ')}
      </td>
    </tr>
  </table>`;
}

export function renderNoticeBox(input: {
  title?: string;
  body: string;
  tone?: EmailTone;
}): string {
  const c = toneColors(input.tone ?? 'neutral');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="${c.darkClass}" style="margin:18px 0 0;background-color:${c.bg};border:1px solid ${c.border};border-left:4px solid ${c.fg};border-radius:8px;">
    <tr>
      <td style="padding:13px 16px;">
        ${input.title ? `<div class="email-ink" style="margin:0 0 4px;font-family:${FONT_STACK};font-size:13px;font-weight:700;line-height:1.35;color:${PALETTE.ink};text-wrap:balance;">${preventOrphan(input.title)}</div>` : ''}
        <div class="email-body" style="font-family:${FONT_STACK};font-size:13px;line-height:1.5;color:${PALETTE.body};">${preventOrphanHtml(input.body)}</div>
      </td>
    </tr>
  </table>`;
}

export function renderBulletproofButton(input: {
  label: string;
  url: string;
  tone?: 'primary' | 'accent' | 'danger' | 'success';
  fullWidth?: boolean;
}): string {
  const safeUrl = sanitizeUrl(input.url);
  const escapedUrl = escapeHtml(safeUrl);
  const escapedLabel = escapeHtml(input.label);
  const bg =
    input.tone === 'danger'
      ? PALETTE.danger
      : input.tone === 'success'
        ? PALETTE.success
        : input.tone === 'accent'
          ? PALETTE.accent
          : PALETTE.buttonBg;

  const vmlWidth = input.fullWidth ? '540px' : '260px';

  return `<table role="presentation" ${input.fullWidth ? 'width="100%"' : ''} cellpadding="0" cellspacing="0" style="margin:22px 0 16px;">
    <tr>
      <td align="center">
        <!--[if mso]>
        <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${escapedUrl}" style="height:46px;v-text-anchor:middle;width:${vmlWidth};" arcsize="18%" stroke="f" fillcolor="${bg}">
          <w:anchorlock/>
          <center style="color:#ffffff;font-family:Arial,sans-serif;font-size:15px;font-weight:bold;">${escapedLabel}</center>
        </v:roundrect>
        <![endif]-->
        <!--[if !mso]><!-->
        <table role="presentation" ${input.fullWidth ? 'width="100%"' : ''} cellpadding="0" cellspacing="0">
          <tr>
            <td align="center" bgcolor="${bg}" class="email-btn ${input.tone === 'danger' ? 'email-btn-danger' : ''}" style="background-color:${bg};border-radius:8px;">
              <a href="${escapedUrl}" target="_blank" rel="noopener noreferrer" class="email-btn-link" style="display:inline-block;padding:13px 26px;font-family:${FONT_STACK};font-size:15px;font-weight:600;line-height:1.2;color:${PALETTE.buttonText};text-decoration:none;border-radius:8px;">${escapedLabel}</a>
            </td>
          </tr>
        </table>
        <!--<![endif]-->
      </td>
    </tr>
  </table>
  <p class="email-soft" style="margin:0 0 14px;font-family:${FONT_STACK};font-size:12px;line-height:1.5;color:${PALETTE.soft};">
    Se o botão não abrir, copie e cole este endereço no navegador:<br />
    <span style="word-break:break-all;color:${PALETTE.accent};">${escapedUrl}</span>
  </p>`;
}

export function renderEmailShell(input: {
  title: string;
  preheader: string;
  headerMode?: 'standard' | 'security';
  headerTag?: string;
  bannerHtml?: string;
  bodyHtml: string;
  footnote?: string;
  logoUrl?: string;
  footerBrand?: string;
}): string {
  const logoUrl = resolveLogoUrl(input.logoUrl);
  const title = escapeHtml(input.title);
  const preheader = escapeHtml(input.preheader);
  const footerBrand = escapeHtml(input.footerBrand ?? 'Eagle Digital House · Portal do Cliente');
  const isSecurity = input.headerMode === 'security';

  const headerRight = input.headerTag
    ? `<td align="right" valign="middle">
        <span class="email-soft" style="font-family:${FONT_STACK};font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:${PALETTE.soft};">${escapeHtml(input.headerTag)}</span>
      </td>`
    : '';

  const footnoteHtml = input.footnote
    ? `<p class="email-soft" style="margin:16px 0 0;font-family:${FONT_STACK};font-size:12px;line-height:1.55;color:${PALETTE.soft};text-wrap:balance;">${preventOrphanHtml(input.footnote)}</p>`
    : '';

  return `<!doctype html>
<html lang="pt-BR" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
  <title>${title}</title>
  <style>
    :root { color-scheme: light dark; supported-color-schemes: light dark; }
    @media only screen and (max-width: 620px) {
      .email-container { width: 100% !important; border-radius: 10px !important; }
      .email-pad { padding: 22px 18px !important; }
      .email-header-pad { padding: 16px 18px !important; }
    }
    @media (prefers-color-scheme: dark) {
      body, .email-canvas { background-color: #0f1115 !important; }
      .email-card { background-color: #151922 !important; border-color: #252b36 !important; }
      .email-subtle { background-color: #1c2129 !important; border-color: #2a313e !important; }
      .email-header, .email-footer { border-color: #252b36 !important; }
      .email-ink { color: #f2f4f7 !important; }
      .email-body { color: #d5dbe3 !important; }
      .email-soft { color: #a3aeba !important; }
      .email-btn { background-color: #9fdce6 !important; }
      .email-btn-danger { background-color: #c93b3b !important; }
      .email-btn-danger .email-btn-link { color: #ffffff !important; }
      .email-btn-link { color: #0f1115 !important; }
      .email-step-badge { background-color: #9fdce6 !important; color: #0f1115 !important; }
      .email-tone-accent { background-color: #15252c !important; border-color: #244652 !important; color: #9fdce6 !important; }
      .email-tone-success { background-color: #122420 !important; border-color: #1f483f !important; color: #5eead4 !important; }
      .email-tone-warning { background-color: #261e13 !important; border-color: #523e1f !important; color: #fbbf24 !important; }
      .email-tone-danger { background-color: #271618 !important; border-color: #54282d !important; color: #f87171 !important; }
      .email-danger-text { color: #f87171 !important; }
      .email-success-text { color: #5eead4 !important; }
    }
    [data-ogsc] body, [data-ogsc] .email-canvas { background-color: #0f1115 !important; }
    [data-ogsc] .email-card { background-color: #151922 !important; border-color: #252b36 !important; }
    [data-ogsc] .email-subtle { background-color: #1c2129 !important; border-color: #2a313e !important; }
    [data-ogsc] .email-ink { color: #f2f4f7 !important; }
    [data-ogsc] .email-body { color: #d5dbe3 !important; }
    [data-ogsc] .email-soft { color: #a3aeba !important; }
    [data-ogsc] .email-btn { background-color: #9fdce6 !important; }
    [data-ogsc] .email-btn-link { color: #0f1115 !important; }
  </style>
</head>
<body class="email-canvas" style="margin:0;padding:0;background-color:${PALETTE.canvas};font-family:${FONT_STACK};-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${PALETTE.canvas};">
    ${preheader}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;
  </div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="email-canvas" style="background-color:${PALETTE.canvas};">
    <tr>
      <td align="center" style="padding:28px 12px;">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" class="email-container email-card" style="width:600px;max-width:600px;background-color:${PALETTE.card};border:1px solid ${PALETTE.line};border-radius:14px;border-collapse:separate;overflow:hidden;">
          <tr>
            <td class="email-header email-header-pad" style="padding:${isSecurity ? '16px 28px' : '18px 28px'};border-bottom:1px solid ${PALETTE.line};">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td width="38" valign="middle" style="padding-right:12px;">
                    <img src="${escapeHtml(logoUrl)}" width="34" height="34" alt="Eagle OS" style="display:block;width:34px;height:34px;border-radius:8px;border:0;outline:none;text-decoration:none;" />
                  </td>
                  <td valign="middle">
                    <div class="email-ink" style="font-family:${FONT_STACK};font-size:14px;font-weight:700;letter-spacing:-0.01em;color:${PALETTE.ink};line-height:1.25;">Eagle Digital House</div>
                    <div class="email-soft" style="font-family:${FONT_STACK};font-size:11px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:${PALETTE.soft};line-height:1.3;">${isSecurity ? 'Segurança da Conta' : 'Portal do Cliente'}</div>
                  </td>
                  ${headerRight}
                </tr>
              </table>
            </td>
          </tr>
          ${input.bannerHtml ? `<tr><td style="padding:0;border-bottom:1px solid ${PALETTE.line};">${input.bannerHtml}</td></tr>` : ''}
          <tr>
            <td class="email-pad" style="padding:28px;">
              ${input.bodyHtml}
              ${footnoteHtml}
            </td>
          </tr>
          <tr>
            <td class="email-footer email-header-pad" style="padding:16px 28px;border-top:1px solid ${PALETTE.line};">
              <p class="email-soft" style="margin:0;font-family:${FONT_STACK};font-size:11px;line-height:1.5;color:${PALETTE.muted};">
                ${footerBrand} · Este é um e-mail automático, não responda diretamente a esta mensagem.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export interface EmailLayoutInput {
  preheader: string;
  eyebrow?: string;
  heading: string;
  paragraphs: string[];
  codeBox?: string;
  details?: EmailDetailRow[];
  button?: {
    label: string;
    url: string;
  };
  footnote?: string;
  logoUrl?: string;
  footerBrand?: string;
}

export function renderEmailLayout(input: EmailLayoutInput): string {
  const parts = [
    renderEyebrow(input.eyebrow ?? 'EAGLE DIGITAL HOUSE · PORTAL DO CLIENTE'),
    renderHeading(input.heading),
    renderParagraphs(input.paragraphs),
    input.codeBox ? renderCodeBlock(input.codeBox) : '',
    input.details && input.details.length > 0 ? renderSummaryCard({ rows: input.details }) : '',
    input.button ? renderBulletproofButton(input.button) : '',
  ].filter(Boolean);

  return renderEmailShell({
    title: input.heading,
    preheader: input.preheader,
    bodyHtml: parts.join('\n'),
    footnote: input.footnote,
    logoUrl: input.logoUrl,
    footerBrand: input.footerBrand,
  });
}

export function joinTextParagraphs(parts: (string | null | undefined | false)[]): string {
  return parts
    .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
    .map((p) => p.trim())
    .join('\n\n');
}
