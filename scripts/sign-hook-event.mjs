#!/usr/bin/env node
/**
 * Monta e assina um payload do GoTrue Send Email Hook (ou Sample Mode) usando o padrão standard-webhooks.
 *
 * Uso (Auth Hook):
 *   SEND_EMAIL_HOOK_SECRET="v1,whsec_..." node scripts/sign-hook-event.mjs [tipo] [email]
 *   Tipos suportados: signup | invite | magiclink | recovery | email_change | reauthentication
 *
 * Uso (Sample Mode):
 *   SEND_EMAIL_HOOK_SECRET="v1,whsec_..." node scripts/sign-hook-event.mjs sample <template_id> [email] [subject_prefix]
 *   Ex.: node scripts/sign-hook-event.mjs sample 14-fin-payment-overdue lucas@eagledigitalhouse.com "[Teste v2] "
 *
 * Nunca imprime o segredo no stdout.
 */
import crypto from 'node:crypto';

const VALID_TYPES = new Set([
  'signup',
  'invite',
  'magiclink',
  'recovery',
  'email_change',
  'reauthentication',
]);

const arg1 = (process.argv[2] || 'signup').trim();
const isSampleMode = arg1 === 'sample' || arg1 === '--sample';

const rawSecret = (process.env.SEND_EMAIL_HOOK_SECRET || '').trim();
if (!rawSecret) {
  console.error('Defina a variável de ambiente SEND_EMAIL_HOOK_SECRET (ex.: v1,whsec_...).');
  process.exit(1);
}

let stripped = rawSecret;
if (stripped.startsWith('v1,')) stripped = stripped.slice(3).trim();
if (stripped.startsWith('whsec_')) stripped = stripped.slice(6).trim();
const keyBytes = Buffer.from(stripped, 'base64');
if (keyBytes.length === 0) {
  console.error('SEND_EMAIL_HOOK_SECRET inválido.');
  process.exit(1);
}

let payload;

if (isSampleMode) {
  const template = (process.argv[3] || '').trim();
  const to = (process.argv[4] || 'lucas@eagledigitalhouse.com').trim();
  const subjectPrefix = process.argv[5] ?? '[Teste v2] ';
  if (!template) {
    console.error('Informe o ID do template para o modo sample (ex.: 14-fin-payment-overdue).');
    process.exit(1);
  }
  payload = {
    sample: {
      template,
      to,
      subject_prefix: subjectPrefix,
    },
  };
} else {
  const actionType = arg1;
  const email = (process.argv[3] || 'lucas@eagledigitalhouse.com').trim();

  if (!VALID_TYPES.has(actionType)) {
    console.error(`Tipo inválido: ${actionType}. Use um de: ${Array.from(VALID_TYPES).join(', ')} ou "sample".`);
    process.exit(1);
  }

  payload = {
    user: {
      id: '00000000-0000-4000-8000-000000000001',
      email,
      ...(actionType === 'email_change' ? { new_email: 'novo+' + email } : {}),
      user_metadata: {
        full_name: 'Usuário Teste Eagle',
      },
    },
    email_data: {
      token: '482913',
      token_hash: `demo-hash-${actionType}`,
      ...(actionType === 'email_change'
        ? { token_new: '918273', token_hash_new: `demo-hash-old-${actionType}` }
        : {}),
      redirect_to: 'https://portal.eagledigitalhouse.com',
      email_action_type: actionType,
      site_url: 'https://portal.eagledigitalhouse.com',
    },
  };
}

const rawBody = JSON.stringify(payload);
const webhookId = `msg_${crypto.randomUUID().replace(/-/g, '')}`;
const webhookTimestamp = String(Math.floor(Date.now() / 1000));
const signedContent = `${webhookId}.${webhookTimestamp}.${rawBody}`;
const mac = crypto.createHmac('sha256', keyBytes).update(signedContent, 'utf8').digest('base64');
const webhookSignature = `v1,${mac}`;

console.log(
  JSON.stringify(
    {
      headers: {
        'content-type': 'application/json',
        'webhook-id': webhookId,
        'webhook-timestamp': webhookTimestamp,
        'webhook-signature': webhookSignature,
      },
      body: rawBody,
    },
    null,
    2,
  ),
);
