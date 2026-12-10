# Edge Function: `notify` (E-mail e WhatsApp)

Dispara notificações externas quando um registro é inserido em `public.portal_notifications`, respeitando:
- `NOTIFY_ENABLED` (`false` por padrão — desativado até configuração explícita);
- Preferências individuais em `portal_user_profiles.notification_prefs`;
- Permissão financeira (notificações `financial` só são enviadas a `admin`, `financial` e `portal_system_admins`);
- Idempotência via tabela `public.portal_notification_deliveries`.

## Variáveis de ambiente

### Geral
- `NOTIFY_ENABLED`: `false` (padrão) ou `true`
- `NOTIFY_WEBHOOK_SECRET`: segredo opcional validado no header `x-webhook-secret` ou `Authorization: Bearer ...`
- `PORTAL_PUBLIC_URL`: URL pública do portal para incluir botão/link nas mensagens (ex.: `https://portal.eagledigitalhouse.com.br`)
- `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`: injetadas automaticamente pelo runtime de Edge Functions do Supabase

### E-mail (`EMAIL_PROVIDER`)
- `EMAIL_PROVIDER`: `disabled` (padrão) | `resend` | `smtp`
- `EMAIL_FROM`: remetente (ex.: `Portal Eagle <no-reply@seudominio.com.br>`)
- **Se `resend`**:
  - `RESEND_API_KEY`
- **Se `smtp`**:
  - `SMTP_HOST`, `SMTP_PORT` (padrão `587`), `SMTP_SECURE` (`false` | `true`), `SMTP_USER`, `SMTP_PASS`

### WhatsApp (`WHATSAPP_PROVIDER`)
- `WHATSAPP_PROVIDER`: `disabled` (padrão) | `meta` | `twilio`
- **Se `meta` (Meta WhatsApp Cloud API)**:
  - `META_WA_ACCESS_TOKEN`
  - `META_WA_PHONE_NUMBER_ID`
- **Se `twilio` (Twilio WhatsApp)**:
  - `TWILIO_ACCOUNT_SID`
  - `TWILIO_AUTH_TOKEN`
  - `TWILIO_WHATSAPP_FROM` (ex.: `whatsapp:+14155238886`)

## Como publicar no Supabase Self-Hosted
1. Copie a pasta `supabase/functions/notify` para o volume de Edge Functions do container `supabase-edge-functions` na VPS (ou use `supabase functions deploy notify` se o CLI estiver apontado para o projeto).
2. Defina as variáveis de ambiente acima no `.env` do `edge-runtime` / `docker-compose` do Supabase self-hosted e reinicie apenas o serviço de Edge Functions.
3. No Supabase Studio -> **Database -> Webhooks**, crie um webhook em `public.portal_notifications` (evento `INSERT`) apontando para `http://edge-functions:9000/notify` (ou URL pública `/functions/v1/notify`) com o header `x-webhook-secret`.
   *(Alternativa via Postgres `pg_net`: configure `ALTER DATABASE postgres SET app.settings.notify_webhook_url = '...';` e `app.settings.notify_webhook_secret = '...';` para usar o trigger `trg_portal_notifications_dispatch_webhook`.)*
