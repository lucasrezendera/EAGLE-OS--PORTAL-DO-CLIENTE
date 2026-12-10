# Edge Functions — Portal do Cliente

Funções Deno hospedadas no Supabase Self-Hosted (`FUNCTIONS_VERIFY_JWT=false`; cada função autenticada valida o JWT via `supabaseAdmin.auth.getUser(jwt)` e MFA `aal2` quando o usuário possui TOTP verificado).

## Conectores de Integrações (`integrations-*`)

Funções disponíveis:
- `integrations-providers` (`GET`) — lista `{provider, available}` para os 4 provedores (JWT).
- `integrations-oauth-start` (`POST`) — gera nonce + PKCE S256, grava `state_hash` em `portal_integration_oauth_states` e retorna `{url}` (admin da marca/sistema + MFA).
- `integrations-oauth-callback` (`GET` público) — valida `state` HMAC + uso único + expiração + reverificação de papel no servidor, troca o código com PKCE, armazena tokens no `supabase_vault` e redireciona para `${PORTAL_PUBLIC_URL}/resultados?integration=ok|erro&provider=<id>`.
- `integrations-list-accounts` (`POST`) — lista `{id, name}` das contas acessíveis do provedor (admin + MFA).
- `integrations-select-account` (`POST`) — valida e grava `account_ref` e `status='connected'` (admin + MFA).
- `integrations-connect-key` (`POST`) — conector genérico por chave de API (admin + MFA; provedores OAuth retornam `400 provider_not_key_based`).
- `integrations-disconnect` (`POST`) — revoga no provedor quando suportado, remove o segredo do Vault e exclui a integração (admin + MFA).
- `integrations-sync` (`POST`) — sincroniza métricas dos últimos 30 dias (ou período informado) e mescla em `portal_brand_results` (admin + MFA).
- `integrations-data-deletion` (`POST` público) — callback de exclusão de dados da Meta validado por `signed_request` HMAC-SHA256.

### Redirect URI única

```text
${SUPABASE_PUBLIC_URL}/functions/v1/integrations-oauth-callback
```

### Variáveis de ambiente de servidor (Edge Runtime)

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `SUPABASE_PUBLIC_URL`
- `PORTAL_PUBLIC_URL`
- `INTEGRATIONS_STATE_SECRET`
- `GOOGLE_INTEGRATIONS_CLIENT_ID`
- `GOOGLE_INTEGRATIONS_CLIENT_SECRET`
- `GOOGLE_ADS_DEVELOPER_TOKEN` (opcional / descontinuado pelo Google em 09/2026)
- `GOOGLE_ADS_LOGIN_CUSTOMER_ID` (opcional)
- `META_APP_ID`
- `META_APP_SECRET`
