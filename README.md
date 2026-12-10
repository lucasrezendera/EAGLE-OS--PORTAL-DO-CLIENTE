# Eagle OS — Portal do Cliente

Portal do Cliente da Eagle Digital House para acompanhamento de projetos, aprovações de entregas com versionamento, calendário editorial, resultados, conversas, financeiro (faturas, comprovantes e NFS-e), arquivos e equipe.

## Stack

- **Frontend:** React 19, TypeScript, Vite 8, React Router DOM 7
- **Estilização e UI:** Tailwind CSS v4 (`@tailwindcss/vite`), Motion, Lucide React
- **Backend / BaaS:** Supabase Self-Hosted (Postgres 17, Auth + MFA TOTP, Storage, Realtime, Edge Functions em Deno)
- **Qualidade:** `tsc --noEmit`, `oxlint --deny-warnings`, `tsx --test` (`node:test`)
- **Empacotamento:** Docker multi-stage (`node:22-alpine` + `nginx:1.27-alpine`)

## Como rodar localmente

1. Instale as dependências:
   ```bash
   npm install
   ```
2. Copie o arquivo de exemplo de variáveis de ambiente e preencha com os dados da sua instância Supabase:
   ```bash
   cp .env.example .env
   ```
3. Inicie o servidor de desenvolvimento (porta `3000`):
   ```bash
   npm run dev
   ```

### Scripts disponíveis

- `npm run dev` — inicia o Vite dev server em `http://localhost:3000`
- `npm run typecheck` — executa `tsc --noEmit`
- `npm run lint` — executa `oxlint --deny-warnings src`
- `npm test` — executa os testes unitários (`tsx --test "src/**/*.test.ts"`)
- `npm run check` — executa `typecheck`, `lint` e `test` em sequência
- `npm run build` — gera o build de produção em `dist/`

## Variáveis de ambiente (`.env.example`)

Nunca coloque `SUPABASE_SERVICE_ROLE_KEY` ou segredos de servidor no frontend. As variáveis públicas do Vite são:

| Variável | Obrigatória | Padrão | Descrição |
| --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | Sim | — | URL pública da API do Supabase Self-Hosted |
| `VITE_SUPABASE_ANON_KEY` | Sim | — | Chave pública (`anon`) do Supabase |
| `VITE_CAPTCHA_SITE_KEY` | Não | `""` (desligado) | Site Key do Cloudflare Turnstile ou hCaptcha no login/cadastro/reset |
| `VITE_CAPTCHA_PROVIDER` | Não | `turnstile` | Provedor do captcha: `turnstile` ou `hcaptcha` |

## Proteção contra bots (Captcha no Supabase Auth / GoTrue)

O frontend já suporta captcha no login, cadastro e recuperação de senha via `VITE_CAPTCHA_SITE_KEY`. Se a variável estiver vazia, o widget permanece desligado.

Para ativar em produção no **GoTrue** (container `supabase-auth` no Supabase Self-Hosted):

```env
GOTRUE_SECURITY_CAPTCHA_ENABLED=true
GOTRUE_SECURITY_CAPTCHA_PROVIDER=turnstile   # ou hcaptcha
GOTRUE_SECURITY_CAPTCHA_SECRET=sua_secret_key_do_provedor
```

E no build do frontend:

```env
VITE_CAPTCHA_SITE_KEY=sua_site_key_publica
VITE_CAPTCHA_PROVIDER=turnstile              # ou hcaptcha
```

Reinicie o serviço `auth` do Supabase após alterar as variáveis do GoTrue.

## Migrações no Supabase Self-Hosted

Todas as tabelas do portal usam prefixo `portal_` no schema `public` (e buckets `portal-brand-files` e `portal-deliverable-media`) para evitar colisões em instâncias compartilhadas.

Ordem das migrações em `supabase/migrations/`:

1. `202612090001_portal_schema.sql` — tabelas `portal_*`, índices, constraints e triggers de `updated_at`
2. `202612090002_portal_rls_and_storage.sql` — políticas RLS, RPCs (`portal_accept_invite`, `portal_create_brand`), buckets de Storage e publicação `supabase_realtime`
3. `202612090101_portal_approval_rpc.sql` — RPC atômica `portal_decide_deliverable`
4. `202612090201_portal_notifications_and_reads.sql` — leitura individual de notificações e conversas (`portal_notification_reads`, `portal_conversation_reads`)
5. `202612090301_portal_financial_docs.sql` — suporte a documentos fiscais (NFS-e) e contratos
6. `202612090401_portal_auth_invites_mfa.sql` — fluxo de convites (`portal_resend_invite`) e endurecimento de Auth/MFA
7. `202612090501_portal_file_thumbnails.sql` — colunas e políticas para miniaturas de arquivos
8. `202612090601_portal_security_hardening.sql` — endurecimento de segurança (RPC-only decisions/approvals, Storage financeiro, revogação de `anon`, criação de marca restrita a `system_admin`)

Para aplicar manualmente em um Postgres self-hosted (em ordem):

```bash
for file in supabase/migrations/*.sql; do
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$file"
done
```

Ou via container Docker do Postgres (`supabase-db`):

```bash
for file in supabase/migrations/*.sql; do
  docker exec -i <nome-container-db> psql -U postgres -d postgres -v ON_ERROR_STOP=1 < "$file"
done
```

Opcionalmente, `supabase/tests/*.sql` (`rls_tests.sql`, `approval_rpc_tests.sql`, `auth_invites_mfa_tests.sql`, `file_thumbnails_tests.sql`, `security_hardening_tests.sql`) contém testes SQL transacionais (`BEGIN ... ROLLBACK`) para validar o isolamento de RLS e segurança.

### Criar o primeiro System Admin

Após criar o usuário no Auth (via Studio ou signup) e confirmar o e-mail, execute no Postgres (`supabase-portal-db`):

```sql
INSERT INTO public.portal_system_admins (user_id, email, role, active)
SELECT id, email, 'admin', true
FROM auth.users
WHERE email = 'lucas@eagledigitalhouse.com'
ON CONFLICT (user_id) DO UPDATE SET active = true;
```

## Edge Functions existentes (`supabase/functions/`)

- **`notify`**: processa eventos de `portal_notifications` e dispara alertas por e-mail / WhatsApp respeitando preferências e permissões por papel.
- **`send-invite-email`**: envia o link de convite por e-mail (via SMTP/`nodemailer`) ao convidar ou reenviar convite para um membro da marca.
- **`payments-webhook`**: endpoint agnóstico para webhooks de confirmação de pagamento (desativado por padrão quando `PAYMENTS_WEBHOOK_ENABLED !== 'true'`).

## Build Docker

O `Dockerfile` usa build multi-stage (`node:22-alpine` para compilar o Vite e `nginx:1.27-alpine` com `nginx.conf` configurado para fallback SPA `try_files $uri $uri/ /index.html`).

Como as variáveis `VITE_*` são injetadas em tempo de build pelo Vite, passe-as via `--build-arg`:

```bash
docker build \
  --build-arg VITE_SUPABASE_URL="https://sua-instancia-supabase.exemplo.com" \
  --build-arg VITE_SUPABASE_ANON_KEY="sua-anon-key-publica" \
  --build-arg VITE_CAPTCHA_SITE_KEY="" \
  --build-arg VITE_CAPTCHA_PROVIDER="turnstile" \
  -t eagle-portal-cliente:latest .
```

Para executar localmente o container gerado:

```bash
docker run --rm -p 8080:80 eagle-portal-cliente:latest
```
