# Sistema de E-mails — Portal Eagle OS

Todos os e-mails transacionais e de autenticação do Portal do Cliente são enviados pela infraestrutura própria da **Eagle Digital House** via **Amazon SES v2** (`us-east-2`), sem uso de SMTP do Supabase ou provedores terceiros.

---

## Arquitetura

- **Módulo compartilhado**: `supabase/functions/_shared/email/`
  - `ses.ts`: cliente leve para a API SES v2 (`POST https://email.<region>.amazonaws.com/v2/email/outbound-emails`) assinado com AWS Signature Version 4 (`crypto.subtle`, sem dependências externas).
  - `layout.ts`: shell HTML em tabelas (largura máx. `600px`), CSS inline, VML para botões no Outlook desktop, responsivo (`@media (max-width: 620px)`), seguro para modo escuro (`color-scheme: light dark` e `[data-ogsc]`), preheader oculto, escape rigoroso (`escapeHtml`, `sanitizeUrl`), proteção anti-palavras órfãs (`preventOrphan`, `preventOrphanHtml` com `text-wrap: balance` e `&nbsp;` entre as duas últimas palavras de títulos e parágrafos curtos) e componentes reutilizáveis:
    - `renderEmailShell`: documento base com header padrão ou modo `security` compacto e rodapé.
    - `renderBannerHero`: banner retina (`1200×400` exibido a `600×200`) com `alt` descritivo.
    - `renderStatusBadge`: selo de status semântico (`neutral`, `accent`, `success`, `warning`, `danger`).
    - `renderSummaryCard`: cartão de resumo/valores com destaque numérico e borda tracejada opcional (ticket/recibo).
    - `renderCodeBlock`: bloco monospace de alto contraste para código OTP/MFA.
    - `renderTimelineSteps`: lista numerada de 3 passos para onboarding.
    - `renderQuoteBubble`: balão de conversa com avatar de iniciais e citação.
    - `renderPaymentMethodsStrip`: faixa de formas de pagamento aceitas (`Pix · Boleto bancário · Cartão de crédito`).
    - `renderNoticeBox`: caixa de aviso de segurança ou ajuda.
    - `renderBulletproofButton`: botão compatível com Gmail, Apple Mail e Outlook (VML).
  - `templates.ts`: 15 templates em PT-BR com composições próprias por contexto (assunto, HTML e texto simples), sempre mantendo o título (`<h1>`) como texto HTML vivo mesmo quando há banner.
  - `samples.ts`: dados de exemplo compartilhados entre `scripts/render-email-samples.ts` e o Sample Mode de `send-email`.
  - `types.ts` e `index.ts`: tipos e reexportações.
- **Ativos públicos**:
  - Logo: `public/email/logo.png` (`https://portal.eagledigitalhouse.com/email/logo.png`)
  - Banners: `public/email/banners/<nome>.jpg` (`https://portal.eagledigitalhouse.com/email/banners/<nome>.jpg`)
- **Edge Functions**:
  - `supabase/functions/send-email/`: endpoint do **Send Email Hook** do GoTrue. Valida assinatura `standard-webhooks`, monta os links `{SUPABASE_PUBLIC_URL}/auth/v1/verify?...` com allow-list de `redirect_to`, suporta **Sample Mode** (desligado por padrão) e envia via SES v2.
  - `supabase/functions/notify/`: notificações do portal (`portal_notifications`) via SES v2 e WhatsApp.
  - `supabase/functions/send-invite-email/`: convites de workspace (`portal_invites`) via SES v2, mantendo validação de JWT e permissão de admin.

---

## Catálogo de templates (15)

| ID | Função / Tipo | Grupo | Banner | Composição |
| --- | --- | --- | --- | --- |
| `01-auth-signup` | `renderAuthSignupEmail` (`signup`) | Auth | `welcome.jpg` | Banner + selo + CTA + timeline de 3 passos |
| `02-auth-invite` | `renderAuthInviteEmail` (`invite`) | Auth | `welcome.jpg` | Banner + selo + timeline 3 passos + CTA accent |
| `03-auth-magiclink` | `renderAuthMagicLinkEmail` (`magiclink`) | Auth | — | Header segurança + pill + CTA + aviso "Não foi você?" |
| `04-auth-recovery` | `renderAuthRecoveryEmail` (`recovery`) | Auth | — | Header segurança + copy direto + CTA + aviso warning |
| `05-auth-email-change` | `renderAuthEmailChangeEmail` (`email_change`) | Auth | — | Header segurança + cartão atual/novo + aviso danger |
| `06-auth-reauthentication` | `renderAuthReauthenticationEmail` (`reauthentication`) | Auth | — | Header segurança + bloco OTP 32px + aviso |
| `07-app-portal-invite` | `renderPortalInviteEmail` | Portal | `welcome.jpg` | Banner + cartão de acesso + timeline 3 passos + CTA |
| `08-app-new-delivery` | `renderNewDeliveryEmail` | Portal | `new-delivery.jpg` | Banner + selo + cartão entrega (formato/versão) + CTA |
| `09-app-approval-needed` | `renderApprovalNeededEmail` | Portal | `approval-needed.jpg` | Banner + selo warning + cartão com prazo + CTA fullWidth |
| `10-app-approval-decided` | `renderApprovalDecidedEmail` | Portal | `approval-decided.jpg` | Banner + selo dinâmico + resumo + citação + próximos passos |
| `11-app-new-message` | `renderNewMessageEmail` | Portal | — | Estilo conversa: avatar com iniciais + balão de citação |
| `12-fin-invoice-issued` | `renderInvoiceIssuedEmail` | Financeiro | `invoice.jpg` | Banner + cartão valor destaque + meios de pagamento + CTA |
| `13-fin-payment-confirmed` | `renderPaymentConfirmedEmail` | Financeiro | `payment-confirmed.jpg` | Banner + selo Pago + ticket tracejado + CTA |
| `14-fin-payment-overdue` | `renderPaymentOverdueEmail` | Financeiro | `overdue.jpg` | Banner + selo danger + valor/dias atraso + CTA danger + ajuda |
| `15-fin-payment-receipt` | `renderPaymentReceiptEmail` | Financeiro | `receipt.jpg` | Banner + comprovante ticket oficial + botão baixar PDF |

---

## Banners (`public/email/banners/`)

Todos os banners são JPGs otimizados de **1200×400 px** (retina 2x para exibição em **600×200 px**), compostos com ilustrações 3D exclusivas geradas no Nano Banana + tipografia **Inter Tight** (PT-BR) sobre fundo escuro sólido (compatível com modo claro e escuro):

| Arquivo | Uso | Dimensões | Tamanho |
| --- | --- | --- | --- |
| `overdue.jpg` | Cobrança em atraso ("Não recebemos o pagamento") | 1200×400 | ~45.2 KB |
| `invoice.jpg` | Nova fatura emitida | 1200×400 | ~48.6 KB |
| `payment-confirmed.jpg` | Pagamento confirmado | 1200×400 | ~46.5 KB |
| `receipt.jpg` | Recibo oficial de quitação | 1200×400 | ~41.1 KB |
| `approval-needed.jpg` | Aprovação pendente no portal | 1200×400 | ~49.6 KB |
| `approval-decided.jpg` | Decisão registrada (aprovada / ajustes) | 1200×400 | ~38.2 KB |
| `new-delivery.jpg` | Nova entrega / versão publicada | 1200×400 | ~42.2 KB |
| `welcome.jpg` | Boas-vindas (signup, invite, convite workspace) | 1200×400 | ~56.8 KB |

### Como gerar ou atualizar os banners

```bash
node scripts/generate-email-banners.mjs
```

O script combina as ilustrações 3D geradas no Nano Banana com HTML/CSS em **Inter Tight** via Playwright (`1200×400`) e salva em `public/email/banners/*.jpg` (`quality: 86`, todos abaixo de 60 KB).

---

## Sample Mode (teste real via `send-email`)

Por padrão, o modo de amostra fica **desligado**. Para habilitar em ambiente controlado, defina `SAMPLE_ALLOWED_TO` nas variáveis de ambiente da Edge Function `send-email` com uma lista separada por vírgula de destinatários autorizados.

Quando o webhook assinado (`standard-webhooks` com `SEND_EMAIL_HOOK_SECRET`) receber:

```json
{
  "sample": {
    "template": "14-fin-payment-overdue",
    "to": "lucas@eagledigitalhouse.com",
    "subject_prefix": "[Teste v2] "
  }
}
```

- Se `SAMPLE_ALLOWED_TO` estiver vazio/ausente, se `to` não estiver na lista ou se `template` for desconhecido, a função responde **HTTP 400**.
- Quando válido, renderiza o template com os dados de `supabase/functions/_shared/email/samples.ts` e envia pelo mesmo transporte SES v2.

---

## Variáveis de ambiente e segredos

### Runtime de Edge Functions (`supabase-portal-edge-functions` em `/opt/supabase-portal/.env` + `docker-compose`)

Nunca coloque estas variáveis no frontend (`VITE_*`) nem em commits.

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `AWS_ACCESS_KEY_ID` | Sim | Access Key ID do usuário IAM restrito `portal-cliente-smtp` |
| `AWS_SECRET_ACCESS_KEY` | Sim | Secret Access Key do usuário IAM `portal-cliente-smtp` |
| `AWS_REGION` | Sim | Região SES (`us-east-2`) |
| `EMAIL_FROM` | Sim | Remetente verificado no SES (ex.: `Eagle Digital House <lucas@eagledigitalhouse.com>`) |
| `SEND_EMAIL_HOOK_SECRET` | Sim (`send-email`) | Segredo compartilhado com o GoTrue no formato `v1,whsec_<base64>` |
| `SUPABASE_PUBLIC_URL` | Sim (`send-email`) | URL pública da API Supabase (`https://supabase-portal.eagledigitalhouse.com`) |
| `PUBLIC_SITE_URL` | Recomendada | URL pública do portal (`https://portal.eagledigitalhouse.com`) |
| `ALLOWED_REDIRECT_URLS` | Opcional | Lista separada por vírgula de origens permitidas em `redirect_to` |
| `EMAIL_LOGO_URL` | Opcional | Sobrescreve a URL do logo (`https://portal.eagledigitalhouse.com/email/logo.png`) |
| `EMAIL_ASSETS_BASE_URL` | Opcional | Base URL dos banners (`https://portal.eagledigitalhouse.com/email`) |
| `SAMPLE_ALLOWED_TO` | Opcional | Lista separada por vírgula de e-mails permitidos no Sample Mode de `send-email` |
| `EMAIL_PROVIDER` | Opcional | Padrão `sesv2`; defina `disabled` para silenciar envios em `notify`/`send-invite-email` |
| `NOTIFY_ENABLED` | Sim (`notify`) | `true` para habilitar o envio em `notify` |
| `NOTIFY_WEBHOOK_SECRET` | Recomendada (`notify`) | Segredo validado via `x-webhook-secret` ou `Authorization: Bearer` |
| `PORTAL_PUBLIC_URL` | Recomendada (`notify`) | URL base usada nos botões de notificações |

### GoTrue (`supabase-portal-auth`)

| Variável | Valor |
| --- | --- |
| `GOTRUE_HOOK_SEND_EMAIL_ENABLED` | `true` |
| `GOTRUE_HOOK_SEND_EMAIL_URI` | `http://functions:9000/send-email` (rede interna do compose) |
| `GOTRUE_HOOK_SEND_EMAIL_SECRETS` | Mesmo valor de `SEND_EMAIL_HOOK_SECRET` (`v1,whsec_<base64>`) |

> Quando o hook estiver ativo e validado, limpe as variáveis `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `SMTP_ADMIN_EMAIL` e `SMTP_SENDER_NAME` no `.env` do Supabase para garantir que o GoTrue nunca tente fallback para SMTP.

---

## URLs importantes

- **Logo nos e-mails**: `https://portal.eagledigitalhouse.com/email/logo.png`
- **Banners nos e-mails**: `https://portal.eagledigitalhouse.com/email/banners/<nome>.jpg`
- **Endpoint de verificação de Auth**: `https://supabase-portal.eagledigitalhouse.com/auth/v1/verify`
- **Endpoint interno do hook (GoTrue -> Edge Runtime)**: `http://functions:9000/send-email`

---

## Scripts auxiliares (local)

- **Gerar amostras HTML/TXT/Assunto + contact sheet `index.html`** (grava em `./tmp-email-samples/`, ignorada no `.gitignore`):
  ```bash
  npx tsx scripts/render-email-samples.ts
  ```
- **Assinar um payload de teste para o hook `send-email` (Auth)**:
  ```bash
  SEND_EMAIL_HOOK_SECRET="v1,whsec_..." node scripts/sign-hook-event.mjs signup lucas@eagledigitalhouse.com
  ```
- **Assinar um payload de teste para o Sample Mode**:
  ```bash
  SEND_EMAIL_HOOK_SECRET="v1,whsec_..." node scripts/sign-hook-event.mjs sample 14-fin-payment-overdue lucas@eagledigitalhouse.com "[Teste v2] "
  ```
