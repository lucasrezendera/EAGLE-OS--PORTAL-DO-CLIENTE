# Plano de Migração: Firebase → Supabase Self-Hosted

## Contexto da Instância Real
- **Supabase API URL**: `https://supabase-portal.eagledigitalhouse.com` (teste via `https://supabase-portal.200-141-22-157.sslip.io` enquanto o DNS não aponta)
- **Supabase Studio URL**: `https://studio-portal.eagledigitalhouse.com` (ou `https://studio-portal.200-141-22-157.sslip.io`, protegido com Basic Auth via Traefik)
- **Banco Postgres**: PostgreSQL 17 (instância dedicada em `/opt/supabase-portal` na VPS Hostinger, `COMPOSE_PROJECT_NAME=supabase-portal`, container `supabase-portal-db`).
- **Otimização de RAM**: Serviços opcionais de logs (`analytics`/Logflare e `vector` em `docker-compose.logs.yml`) foram mantidos desativados para economizar memória na VPS.
- **Prevenção de colisões**: Todas as tabelas do Portal do Cliente usam o prefixo `portal_` e os buckets usam `portal-brand-files` e `portal-deliverable-media`.

## Fases da Migração
1. **Schema Postgres (`supabase/migrations/202612090001_portal_schema.sql`)**:
   - Tabelas `portal_system_admins`, `portal_user_profiles`, `portal_brands`, `portal_brand_members`, `portal_invites`, `portal_projects`, `portal_deliverables`, `portal_deliverable_versions`, `portal_deliverable_decisions` (imutável), `portal_calendar_publications`, `portal_brand_results`, `portal_monthly_reports`, `portal_conversations`, `portal_messages`, `portal_invoices`, `portal_contracts`, `portal_files`, `portal_notifications`, `portal_notification_reads`.
   - Índices, chaves estrangeiras com `ON DELETE CASCADE`/`SET NULL`, constraints de domínio e `updated_at` automático.
2. **Segurança RLS, Triggers e Storage (`supabase/migrations/202612090002_portal_rls_and_storage.sql`)**:
   - RLS habilitado em 100% das tabelas `portal_*`.
   - Verificação de e-mail confirmado (`email_confirmed_at IS NOT NULL`) e membro ativo (`status = 'active'`).
   - Triggers de integridade:
     - Bloqueio de auto-cadastro como `agency` ou `admin` de marca existente.
     - Bloqueio de manipulação financeira pelo cliente (`financial`/`admin` só anexa comprovante não verificado e sinaliza `awaiting_confirmation`).
     - Validação de transição de status em `portal_deliverables` e imutabilidade de `portal_deliverable_decisions`.
   - RPC `portal_accept_invite(p_token)` e `portal_create_brand(...)` atômicas.
   - Buckets privados `portal-brand-files` e `portal-deliverable-media` com políticas por marca.
   - Publicação `supabase_realtime` para sincronização em tempo real.
3. **Seed e Testes de RLS (`supabase/seed.sql`, `supabase/tests/rls_tests.sql`)**:
   - Dados fictícios de exemplo e bateria de testes SQL em transação (`BEGIN ... ROLLBACK`) validando isolamento entre marcas, financeiro, aprovadores, viewers, convites e admins.
4. **Frontend (`src/app/supabase/*` + módulos)**:
   - Cliente Supabase via `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
   - Auth: e-mail/senha, Google OAuth, confirmação de e-mail, fluxo de convite por link (sem criação de senha pelo admin).
   - Storage: upload com validação/limites, URLs assinadas com cache para visualização/download e PDFs.
   - Realtime: `postgres_changes` por marca/conversa/entregável com cleanup no unmount.
5. **Limpeza Firebase e Deploy Prep**:
   - Remoção de `firebase`, `@firebase/*`, `firebase-tools`, `firebase.json`, `firestore.rules`, `storage.rules` e scripts de emulador.
   - Adição de `Dockerfile` e `nginx.conf` com fallback SPA (`try_files $uri $uri/ /index.html`).
