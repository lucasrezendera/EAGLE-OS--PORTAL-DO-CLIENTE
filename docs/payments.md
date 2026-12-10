# Pagamentos Online — Portal do Cliente (Eagle OS)

## 1. Visão Geral e Estado Atual

- **Estado padrão:** **desligado** (`payments_disabled`). Sem **chave de API E segredo de webhook** configurados simultaneamente (e `ASAAS_ENV` explícito no caso do Asaas), todas as Edge Functions de pagamento respondem **HTTP 503** (`{ "ok": false, "error": "payments_disabled" }`) e o portal exibe apenas os dados manuais (Pix Copia e Cola, linha digitável, dados bancários e envio de comprovante).
- **Segurança:**
  - Segredos (API keys, Access Tokens, Webhook Secrets) vivem **exclusivamente** nas variáveis de ambiente das Edge Functions (`/opt/supabase-portal/.env` com `chmod 600`), **nunca** no frontend, no repositório Git ou no banco.
  - **Nunca** recebemos dados de cartão de crédito no frontend ou no servidor do portal. Cobranças de cartão usam **checkout hospedado** (`invoiceUrl`, Checkout Pro, Stripe Checkout Session ou Pagar.me Payment Link).
  - A tabela opcional `public.portal_payment_configs` armazena apenas metadados não sensíveis por marca (`provider`, `enabled`, `environment`, `allowed_methods`).
  - A tabela `public.portal_payment_events` garante **idempotência atômica** de webhooks (`PRIMARY KEY (provider, event_id)` com estados `processing`, `processed`, `failed`). O evento é inserido **antes** do processamento via `portal_payment_claim_event` e só marcado como `processed` quando tudo dá certo via `portal_payment_apply_event`. Em qualquer falha, `portal_payment_fail_event` marca `failed` e a função responde **HTTP 5xx** para o provedor reenviar.
  - Todas as mutações financeiras vindas de cobrança/webhook ocorrem via RPCs `SECURITY DEFINER` (`portal_payment_attach_charge`, `portal_payment_apply_event`) executáveis **exclusivamente por `service_role`**, mantendo o bloqueio de `portal_guard_invoice_update` contra usuários comuns.

---

## 2. Arquitetura e Fluxo

```text
[Portal UI] --(JWT)--> [Edge Function: payments-create-charge]
                              |-- Verifica JWT + portal_can_view_financial (admin/financial)
                              |-- Resolve provedor (portal_payment_configs -> PAYMENTS_PROVIDER)
                              |-- Chama adaptador (_shared/payments/<provedor>.ts)
                              '-- Atualiza portal_invoices (payment_methods + payment_gateway)

[Provedor] --(POST + Assinatura)--> [Edge Function: payments-webhook-<provedor>]
                                          |-- Valida assinatura em tempo constante (+ timestamp)
                                          |-- Checa idempotência em portal_payment_events
                                          |-- Reconsulta cobrança na API (Mercado Pago / Asaas)
                                          '-- Atualiza portal_invoices via service_role
```

### Arquivos no servidor

- `supabase/functions/_shared/payments/`:
  - `types.ts` — interface `PaymentProviderAdapter`, validação de `amount`+`currency`, `fetchWithTimeout` (10s), validação de CPF/CNPJ (dígitos verificadores) e mapeamento de status.
  - `crypto.ts` — comparação em tempo constante (`constantTimeEquals`), HMAC-SHA256 e HMAC-SHA1 via Web Crypto.
  - `asaas.ts`, `mercadopago.ts`, `stripe.ts`, `pagarme.ts` — adaptadores por provedor.
  - `create-charge-core.ts` — regra de criação/reuso de cobrança, allowlist de redirect URLs, catálogo de métodos e derivação de idempotência no servidor.
  - `webhook-core.ts` e `webhook-handler.ts` — fluxo comum de verificação, idempotência atômica, reconsulta, conferência de valor/moeda (`needs_review`) e RPCs no Postgres.
- `supabase/functions/payments-create-charge/` — criação de cobrança autenticada (exige JWT `admin`/`financial`).
- `supabase/functions/payments-webhook-{asaas,mercadopago,stripe,pagarme}/` — receptores de webhook públicos (sem JWT do Supabase; protegidos por assinatura criptográfica e/ou reconsulta obrigatória na API do provedor).
- `supabase/migrations/202612090701_portal_payments.sql` e `supabase/migrations/202612091001_portal_payments_fixes.sql` — tabelas `portal_payment_configs`, `portal_payment_events`, estados `refunded`/`disputed`, `needs_review`, `paid_at` (`timestamptz`) e RPCs `SECURITY DEFINER`.

### Fluxo de Estados e Regras de Transição

- Estados possíveis em `portal_invoices.status`:
  `open`, `upcoming`, `overdue`, `awaiting_confirmation`, `paid`, `refunded`, `disputed`.
- **Liquidação:** `charge.paid` (após conferência de valor e moeda `BRL`) move a fatura para `paid` e grava `paid_at` (`timestamptz`, exibido em `America/Sao_Paulo`).
- **Divergência de valor ou moeda:** se o valor pago divergir da fatura (`> R$ 0,01`) ou a moeda não for `BRL`, a fatura **não** é marcada como `paid`; recebe `needs_review = true` e `review_reason` para conferência manual.
- **Estorno e Disputa:** `charge.refunded` move para `refunded` e `charge.disputed` / chargeback move para `disputed` (inclusive a partir de `paid`). Estorno **nunca** reabre a fatura como `open`.
- **Não-regressão:** faturas em `paid`, `refunded` ou `disputed` nunca regridem por eventos posteriores. Eventos `updated`, `cancelled` ou `expired` (ex.: `checkout.session.expired` do Stripe) **nunca** rebaixam faturas em `overdue`, `upcoming` ou `awaiting_confirmation`.

---

## 3. Métodos Suportados por Provedor

| Provedor | Pix (Copia e Cola / QR) | Boleto (Linha + PDF) | Cartão (Checkout Hospedado) |
|---|---|---|---|
| **Asaas (API v3)** | Sim (`/v3/payments` + `/pixQrCode`) | Sim (`/v3/payments` + `/identificationField`) | Sim (`invoiceUrl` com `CREDIT_CARD` / `UNDEFINED`) |
| **Mercado Pago** | Sim (`/v1/payments`, `pix`) | Sim (`/v1/payments`, `bolbradesco`) | Sim (Checkout Pro `/checkout/preferences` -> `init_point`) |
| **Stripe** | Sim (Checkout Session `brl` quando habilitado na conta) | Sim (Checkout Session `brl`) | Sim (Stripe Checkout Session `url`) |
| **Pagar.me v5** | Sim (`/core/v5/orders`, `pix`) | Sim (`/core/v5/orders`, `boleto`) | Sim (`/core/v5/paymentlinks` -> `url`) |

---

## 4. Chaves Necessárias e Variáveis de Ambiente

> Defina `PAYMENTS_PROVIDER=<asaas|mercadopago|stripe|pagarme>` para escolher o provedor padrão global. Para desligar tudo rapidamente, defina `PAYMENTS_ENABLED=false` ou remova as chaves.

| Provedor | Nome no Painel / Onde Achar | Sandbox vs Produção | Variável de Ambiente |
|---|---|---|---|
| **Asaas** | **Chave de API** (`Integrações` -> `Chaves de API` -> `Gerar nova chave de API`) | Sandbox (`sandbox.asaas.com`) gera `$aact_hmlg_...`; Produção (`asaas.com`) gera `$aact_prod_...` | `ASAAS_API_KEY` |
| **Asaas** | **Token de autenticação do Webhook** (`Integrações` -> `Webhooks` -> campo `Token de autenticação`, 32+ chars) | Criar um token distinto em Sandbox e em Produção | `ASAAS_WEBHOOK_TOKEN` |
| **Asaas** | *(Obrigatório)* Ambiente explícito | `sandbox` ou `production` (**obrigatório**, sem default) | `ASAAS_ENV` |
| **Mercado Pago** | **Access Token** (`Suas integrações` -> sua aplicação -> `Credenciais de teste` ou `Credenciais de produção`) | Teste começa com `TEST-...`; Produção começa com `APP_USR-...` | `MERCADOPAGO_ACCESS_TOKEN` |
| **Mercado Pago** | **Assinatura secreta (Webhook Secret)** (`Suas integrações` -> `Webhooks` -> `Configurar notificações` -> copiar chave secreta exibida) | Há uma assinatura secreta para Modo Teste e outra para Produção | `MERCADOPAGO_WEBHOOK_SECRET` |
| **Mercado Pago** | *(Opcional)* Ambiente explícito | `sandbox` ou `production` (auto-detectado se token começar com `TEST-`) | `MERCADOPAGO_ENV` |
| **Stripe** | **Secret key** (`Developers` -> `API keys` -> `Secret key`) | Test mode: `sk_test_...`; Live mode: `sk_live_...` | `STRIPE_SECRET_KEY` |
| **Stripe** | **Signing secret** (`Developers` -> `Webhooks` -> selecionar endpoint -> `Signing secret` -> `Reveal`) | Test mode e Live mode possuem `whsec_...` distintos | `STRIPE_WEBHOOK_SECRET` |
| **Stripe** | *(Opcional)* Métodos permitidos | Ex.: `card,boleto` ou `card,boleto,pix` | `STRIPE_PAYMENT_METHODS` |
| **Pagar.me v5** | **Chave Secreta (Secret Key)** (`Configurações` -> `Chaves` no Dashboard v5) | Teste: `sk_test_...`; Produção: `sk_live_...` | `PAGARME_SECRET_KEY` |
| **Pagar.me v5** | **Chave de assinatura do Webhook** (usada no header `x-hub-signature` HMAC-SHA1; no Pagar.me v5 é a Secret Key da conta ou segredo configurado) | Teste vs Produção distintos | `PAGARME_WEBHOOK_SECRET` |

---

## 5. URLs de Webhook e Eventos para Assinar

Cadastre a URL correspondente no painel de cada provedor:

- **Domínio definitivo (quando DNS propagar):**
  `https://supabase-portal.eagledigitalhouse.com/functions/v1/<funcao>`
- **Domínio temporário atual (sslip.io):**
  `https://supabase-portal.200-141-22-157.sslip.io/functions/v1/<funcao>`

| Provedor | Função / Caminho | Mecanismo de Verificação | Eventos para Assinar |
|---|---|---|---|
| **Asaas** | `payments-webhook-asaas` | Header `asaas-access-token` (tempo constante) | `PAYMENT_RECEIVED`, `PAYMENT_CONFIRMED`, `PAYMENT_OVERDUE`, `PAYMENT_DELETED`, `PAYMENT_REFUNDED` |
| **Mercado Pago** | `payments-webhook-mercadopago` | Header `x-signature` (`ts=...,v1=...`) + `x-request-id` (HMAC-SHA256 no template oficial `id:{data.id};request-id:{x-request-id};ts:{ts};` com `data.id` minúsculo, sem janela fixa de 300s) + reconsulta obrigatória `GET /v1/payments/{id}` | Tópico `Pagamentos` (`payment`) |
| **Stripe** | `payments-webhook-stripe` | Header `Stripe-Signature` (`t=...,v1=...`, HMAC-SHA256 sobre `${t}.${rawBody}` + tolerância 300s) | `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded`, `charge.dispute.created` |
| **Pagar.me v5** | `payments-webhook-pagarme` | Aceita webhook com `PAGARME_WEBHOOK_SECRET` configurado e confirma obrigatoriamente via `GET /core/v5/orders` antes de aplicar (não confia em `x-hub-signature` na v5) | `order.paid`, `charge.paid`, `order.payment_failed`, `charge.payment_failed`, `order.canceled`, `charge.canceled`, `charge.refunded`, `charge.chargedback` |

---

## 6. Como Ativar (Passo a Passo)

1. Escolha o provedor desejado (ex.: `pagarme` ou `asaas`) e obtenha as chaves de **Sandbox** conforme a tabela da seção 4.
2. No servidor do portal (`/opt/supabase-portal/.env`, `chmod 600`), adicione:
   ```env
   PAYMENTS_ENABLED=true
   PAYMENTS_PROVIDER=pagarme
   PAGARME_SECRET_KEY=sk_test_...
   PAGARME_WEBHOOK_SECRET=sk_test_...
   ```
3. Reinicie **apenas** o container de Edge Functions do portal:
   ```bash
   docker compose -f /opt/supabase-portal/docker-compose.yml restart functions
   ```
4. Cadastre a URL do webhook no painel Sandbox do provedor (usando a URL `sslip.io` enquanto o DNS definitivo não propaga, ou `supabase-portal.eagledigitalhouse.com` após propagação).
5. *(Opcional)* Para configurar por marca, atualize `public.portal_payment_configs` via painel admin/SQL.

---

## 7. Como Testar em Sandbox

1. **Testar criação de cobrança (com JWT de usuário `admin` ou `financial`):**
   ```bash
   curl -X POST "https://supabase-portal.200-141-22-157.sslip.io/functions/v1/payments-create-charge" \
     -H "Authorization: Bearer <JWT_DO_USUARIO>" \
     -H "Content-Type: application/json" \
     -d '{"invoiceId":"<ID_DA_FATURA>","method":"pix"}'
   ```
2. **Simular pagamento no Sandbox:**
   - **Asaas:** no painel Sandbox, abra a cobrança gerada e clique em *Confirmar recebimento*.
   - **Mercado Pago:** use o simulador de webhooks ou pague com usuário de teste em Checkout Pro.
   - **Stripe:** use `stripe trigger checkout.session.completed` via Stripe CLI ou pague com cartão de teste `4242...` no Checkout URL retornado.
   - **Pagar.me v5:** simule pagamento Pix/cartão no ambiente de testes da v5.
3. Confirme que `portal_invoices.status` mudou para `paid` e que `portal_payment_events` registrou o `event_id` (um segundo envio do mesmo webhook deve retornar `{ "ok": true, "deduplicated": true }`).

### Testes Automatizados (Local e CI)

- **Unitários e handlers (Node `tsx`):**
  ```bash
  npm run check   # typecheck + lint + testes unitários e de handlers
  npm run build   # build de produção
  ```
- **Integração SQL com Postgres real (`BEGIN / ROLLBACK`, sem sujar dados):**
  ```bash
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/payments_integration.sql
  ```
  No GitHub Actions (`.github/workflows/ci.yml`), o job `sql-tests` sobe um container `postgres:16`, aplica todas as migrações em `supabase/migrations/*.sql` e executa `supabase/tests/payments_integration.sql`.

---

## 8. Outros Provedores Fáceis de Plugar Depois

A arquitetura por `PaymentProviderAdapter` permite adicionar novos gateways criando apenas um arquivo em `supabase/functions/_shared/payments/`:

- **Efí Bank (antiga Gerencianet):** Pix via mTLS + Boleto/Carnê; requer suporte a certificado cliente `.p12`/PEM nas Edge Functions.
- **Iugu:** API REST simples com Basic Auth (`api_token:`) e token de webhook, similar ao Pagar.me/Asaas.
