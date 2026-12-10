-- ============================================================================
-- Eagle OS — Portal do Cliente: Testes de Segurança RLS (SQL Transacional)
-- Executa tudo dentro de BEGIN ... ROLLBACK para não deixar dados de teste.
-- Como rodar: psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f supabase/tests/rls_tests.sql
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_sysadmin uuid := 'a1111111-0001-4111-8111-111111111101';
  v_brand_admin uuid := 'a1111111-0002-4111-8111-111111111102';
  v_approver uuid := 'a1111111-0003-4111-8111-111111111103';
  v_financial uuid := 'a1111111-0004-4111-8111-111111111104';
  v_viewer uuid := 'a1111111-0005-4111-8111-111111111105';
  v_outsider uuid := 'a1111111-0006-4111-8111-111111111106';
  v_unverified uuid := 'a1111111-0007-4111-8111-111111111107';
  v_other uuid := 'a1111111-0008-4111-8111-111111111108';

  v_count integer;
  v_org text;
  v_failed boolean;
BEGIN
  -- Setup de usuários de teste em auth.users
  INSERT INTO auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role)
  VALUES
    (v_sysadmin, 'rls_sysadmin@test.local', now(), '{"provider":"email"}'::jsonb, '{"full_name":"Sys Admin"}'::jsonb, 'authenticated', 'authenticated'),
    (v_brand_admin, 'rls_admin@test.local', now(), '{"provider":"email"}'::jsonb, '{"full_name":"Brand Admin"}'::jsonb, 'authenticated', 'authenticated'),
    (v_approver, 'rls_approver@test.local', now(), '{"provider":"email"}'::jsonb, '{"full_name":"Approver"}'::jsonb, 'authenticated', 'authenticated'),
    (v_financial, 'rls_financial@test.local', now(), '{"provider":"email"}'::jsonb, '{"full_name":"Financial"}'::jsonb, 'authenticated', 'authenticated'),
    (v_viewer, 'rls_viewer@test.local', now(), '{"provider":"email"}'::jsonb, '{"full_name":"Viewer"}'::jsonb, 'authenticated', 'authenticated'),
    (v_outsider, 'rls_outsider@test.local', now(), '{"provider":"email"}'::jsonb, '{"full_name":"Outsider"}'::jsonb, 'authenticated', 'authenticated'),
    (v_unverified, 'rls_unverified@test.local', NULL, '{"provider":"email"}'::jsonb, '{"full_name":"Unverified"}'::jsonb, 'authenticated', 'authenticated'),
    (v_other, 'rls_other@test.local', now(), '{"provider":"email"}'::jsonb, '{"full_name":"Other Brand"}'::jsonb, 'authenticated', 'authenticated');

  INSERT INTO public.portal_system_admins (user_id, active, role, email)
  VALUES (v_sysadmin, true, 'admin', 'rls_sysadmin@test.local');

  INSERT INTO public.portal_brands (id, owner_id, name, monogram)
  VALUES ('rls_b1', v_brand_admin, 'Marca Teste 1', 'MT');

  PERFORM set_config('app.bypass_member_guard', 'on', true);
  INSERT INTO public.portal_brand_members (brand_id, user_id, name, role, organization, status)
  VALUES
    ('rls_b1', v_brand_admin, 'Brand Admin', 'admin', 'client', 'active'),
    ('rls_b1', v_approver, 'Approver', 'approver', 'client', 'active'),
    ('rls_b1', v_financial, 'Financial', 'financial', 'client', 'active'),
    ('rls_b1', v_viewer, 'Viewer', 'viewer', 'client', 'active');
  PERFORM set_config('app.bypass_member_guard', 'off', true);

  INSERT INTO public.portal_projects (id, brand_id, name, status)
  VALUES ('rls_p1', 'rls_b1', 'Projeto Teste', 'in_production');

  INSERT INTO public.portal_deliverables (id, brand_id, project_id, title, format, channel, status, current_version, approvers)
  VALUES (
    'rls_d1',
    'rls_b1',
    'rls_p1',
    'Entrega Teste',
    'image',
    'Instagram',
    'waiting_approval',
    1,
    jsonb_build_array(jsonb_build_object('userId', v_approver::text, 'userName', 'Approver', 'roleLabel', 'Aprovador', 'status', 'pending'))
  );

  INSERT INTO public.portal_invoices (id, brand_id, number, amount, due_date, status)
  VALUES ('rls_inv1', 'rls_b1', 'FAT-001', 5000.00, '2026-12-20', 'open');

  INSERT INTO public.portal_invites (id, brand_id, token, name, email, role, organization, invited_by)
  VALUES ('rls_invite1', 'rls_b1', 'tok_rls_invite_1234567890', 'Outsider Convidado', 'rls_outsider@test.local', 'approver', 'client', v_brand_admin);

  -- --------------------------------------------------------------------------
  -- Teste 1: Usuário sem e-mail confirmado NÃO vê projetos
  -- --------------------------------------------------------------------------
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_unverified::text, 'email', 'rls_unverified@test.local', 'role', 'authenticated')::text, true);

  SELECT count(*) INTO v_count FROM public.portal_projects WHERE id = 'rls_p1';
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FALHA RLS 1: Usuário sem e-mail confirmado leu projeto';
  END IF;

  -- --------------------------------------------------------------------------
  -- Teste 2: Outsider NÃO se auto-cadastra como agency nem admin da marca
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_outsider::text, 'email', 'rls_outsider@test.local', 'role', 'authenticated')::text, true);

  INSERT INTO public.portal_user_profiles (user_id, display_name, organization, email)
  VALUES (v_outsider, 'Outsider', 'agency', 'rls_outsider@test.local');

  SELECT organization INTO v_org FROM public.portal_user_profiles WHERE user_id = v_outsider;
  IF v_org <> 'client' THEN
    RAISE EXCEPTION 'FALHA RLS 2a: Outsider conseguiu organization=agency (atual: %)', v_org;
  END IF;

  v_failed := false;
  BEGIN
    INSERT INTO public.portal_brand_members (brand_id, user_id, name, role, organization, status)
    VALUES ('rls_b1', v_outsider, 'Hacker', 'admin', 'client', 'active');
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA RLS 2b: Outsider conseguiu inserir-se como admin em marca existente';
  END IF;

  -- --------------------------------------------------------------------------
  -- Teste 3: Aceite de convite por link vincula outsider com papel 'approver'
  -- --------------------------------------------------------------------------
  PERFORM public.portal_accept_invite('tok_rls_invite_1234567890');
  SELECT count(*) INTO v_count FROM public.portal_brand_members WHERE brand_id = 'rls_b1' AND user_id = v_outsider AND role = 'approver';
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FALHA RLS 3: Aceite de convite não vinculou usuário como approver';
  END IF;

  -- --------------------------------------------------------------------------
  -- Teste 4: Papel financeiro NÃO cria/edita fatura nem marca como paga
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_financial::text, 'email', 'rls_financial@test.local', 'role', 'authenticated')::text, true);

  SELECT count(*) INTO v_count FROM public.portal_invoices WHERE id = 'rls_inv1';
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FALHA RLS 4a: Papel financeiro deveria ler fatura da própria marca';
  END IF;

  v_failed := false;
  BEGIN
    INSERT INTO public.portal_invoices (id, brand_id, number, amount, due_date, status)
    VALUES ('rls_inv2', 'rls_b1', 'FAT-002', 100.00, '2026-12-30', 'open');
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA RLS 4b: Papel financeiro conseguiu criar fatura';
  END IF;

  v_failed := false;
  BEGIN
    UPDATE public.portal_invoices SET status = 'paid' WHERE id = 'rls_inv1';
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA RLS 4c: Papel financeiro conseguiu marcar fatura como paid';
  END IF;

  -- Mas pode sinalizar awaiting_confirmation com receipt.verified = false
  UPDATE public.portal_invoices
  SET status = 'awaiting_confirmation',
      receipt = '{"fileName":"comp.pdf","uploadedAt":"2026-12-09T10:00:00Z","verified":false}'::jsonb
  WHERE id = 'rls_inv1';

  -- --------------------------------------------------------------------------
  -- Teste 5: Approver/Viewer NÃO leem faturas; Viewer NÃO cria notificações
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_viewer::text, 'email', 'rls_viewer@test.local', 'role', 'authenticated')::text, true);

  SELECT count(*) INTO v_count FROM public.portal_invoices WHERE id = 'rls_inv1';
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FALHA RLS 5a: Viewer conseguiu ler fatura';
  END IF;

  v_failed := false;
  BEGIN
    INSERT INTO public.portal_notifications (id, brand_id, category, title, created_by)
    VALUES ('rls_n1', 'rls_b1', 'comment', 'Spam viewer', v_viewer);
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA RLS 5b: Viewer conseguiu criar notificação';
  END IF;

  -- --------------------------------------------------------------------------
  -- Teste 6: Approver NÃO pula status nem altera histórico imutável
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_approver::text, 'email', 'rls_approver@test.local', 'role', 'authenticated')::text, true);

  v_failed := false;
  BEGIN
    UPDATE public.portal_deliverables SET status = 'published' WHERE id = 'rls_d1';
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA RLS 6a: Approver conseguiu pular status para published';
  END IF;

  -- Aprovação válida via RPC + decisão imutável
  PERFORM public.portal_decide_deliverable('rls_b1', 'rls_d1', 'approved', 1, 'Aprovado no teste RLS');

  v_failed := false;
  BEGIN
    UPDATE public.portal_deliverable_decisions SET status = 'pending' WHERE deliverable_id = 'rls_d1';
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA RLS 6b: Histórico de decisões permitiu UPDATE';
  END IF;

  -- --------------------------------------------------------------------------
  -- Teste 7: System Admin consegue criar fatura e marcar como paga
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_sysadmin::text, 'email', 'rls_sysadmin@test.local', 'role', 'authenticated')::text, true);
  UPDATE public.portal_invoices SET status = 'paid', paid_at = '2026-12-09' WHERE id = 'rls_inv1';

  -- --------------------------------------------------------------------------
  -- Teste 8: Leitura de notificações por usuário (portal_notification_reads)
  -- --------------------------------------------------------------------------
  INSERT INTO public.portal_notifications (id, brand_id, category, title, created_by)
  VALUES ('rls_notif1', 'rls_b1', 'approval', 'Nova peça', v_sysadmin);

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_approver::text, 'email', 'rls_approver@test.local', 'role', 'authenticated')::text, true);
  INSERT INTO public.portal_notification_reads (notification_id, user_id)
  VALUES ('rls_notif1', v_approver)
  ON CONFLICT (notification_id, user_id) DO UPDATE SET read_at = now();

  -- Viewer ainda não leu (isolamento por usuário)
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_viewer::text, 'email', 'rls_viewer@test.local', 'role', 'authenticated')::text, true);
  SELECT count(*) INTO v_count FROM public.portal_notification_reads WHERE notification_id = 'rls_notif1';
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FALHA RLS 8a: Viewer viu leitura de notificação de outro usuário';
  END IF;

  -- --------------------------------------------------------------------------
  -- Teste 9: Leitura de conversas por usuário (portal_conversation_reads)
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_sysadmin::text, 'email', 'rls_sysadmin@test.local', 'role', 'authenticated')::text, true);
  INSERT INTO public.portal_conversations (id, brand_id, category, title, created_by)
  VALUES ('rls_conv1', 'rls_b1', 'general', 'Alinhamento', v_sysadmin);
  INSERT INTO public.portal_messages (id, conversation_id, brand_id, author_id, author_name, author_org, text)
  VALUES ('rls_msg1', 'rls_conv1', 'rls_b1', v_sysadmin, 'Admin', 'agency', 'Olá equipe');

  -- Approver vê 1 não lida; após marcar leitura vê 0
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_approver::text, 'email', 'rls_approver@test.local', 'role', 'authenticated')::text, true);
  SELECT unread_count INTO v_count FROM public.portal_get_conversation_unread_counts('rls_b1') WHERE conversation_id = 'rls_conv1';
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FALHA RLS 9a: Approver deveria ter 1 mensagem não lida, obteve %', v_count;
  END IF;

  INSERT INTO public.portal_conversation_reads (conversation_id, user_id, last_read_at)
  VALUES ('rls_conv1', v_approver, now() + interval '1 second')
  ON CONFLICT (conversation_id, user_id) DO UPDATE SET last_read_at = EXCLUDED.last_read_at;

  SELECT unread_count INTO v_count FROM public.portal_get_conversation_unread_counts('rls_b1') WHERE conversation_id = 'rls_conv1';
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FALHA RLS 9b: Approver deveria ter 0 não lidas após leitura, obteve %', v_count;
  END IF;

  -- Viewer (outro usuário da mesma marca) ainda vê 1 não lida
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_viewer::text, 'email', 'rls_viewer@test.local', 'role', 'authenticated')::text, true);
  SELECT unread_count INTO v_count FROM public.portal_get_conversation_unread_counts('rls_b1') WHERE conversation_id = 'rls_conv1';
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FALHA RLS 9c: Viewer deveria continuar com 1 não lida, obteve %', v_count;
  END IF;

  -- Membro de outra marca NÃO pode registrar leitura em rls_conv1
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_other::text, 'email', 'rls_other@test.local', 'role', 'authenticated')::text, true);
  v_failed := false;
  BEGIN
    INSERT INTO public.portal_conversation_reads (conversation_id, user_id)
    VALUES ('rls_conv1', v_other);
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA RLS 9d: Usuário de outra marca conseguiu inserir em portal_conversation_reads';
  END IF;

  -- --------------------------------------------------------------------------
  -- Teste 10: portal_notification_deliveries visível apenas para system_admin
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_approver::text, 'email', 'rls_approver@test.local', 'role', 'authenticated')::text, true);
  SELECT count(*) INTO v_count FROM public.portal_notification_deliveries;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FALHA RLS 10: Não-admin conseguiu consultar portal_notification_deliveries';
  END IF;

  -- --------------------------------------------------------------------------
  -- Teste 11: Financeiro (Melhoria 8) - payment_gateway protegido & contratos
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_sysadmin::text, 'email', 'rls_sysadmin@test.local', 'role', 'authenticated')::text, true);
  INSERT INTO public.portal_invoices (id, brand_id, number, amount, due_date, status, payment_gateway)
  VALUES ('rls_inv2', 'rls_b1', 'FAT-002', 3200.00, '2026-12-25', 'open', '{"provider":"manual","status":"pending"}'::jsonb);

  INSERT INTO public.portal_contracts (id, brand_id, title, type, signed_at, valid_until, monthly_value, file_size_bytes, file_name, mime_type, storage_path)
  VALUES ('rls_ctr1', 'rls_b1', 'Contrato 2026', 'Contrato', '2026-01-01', '2026-12-31', 3200.00, 102400, 'contrato.pdf', 'application/pdf', 'portal-brand-files:brands/rls_b1/contracts/contrato.pdf');

  -- Cliente financial pode informar pagamento (awaiting_confirmation) com comprovante não verificado
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_financial::text, 'email', 'rls_financial@test.local', 'role', 'authenticated')::text, true);
  UPDATE public.portal_invoices
  SET status = 'awaiting_confirmation',
      receipt = '{"fileName":"comprovante.pdf","uploadedAt":"2026-12-09T12:00:00Z","verified":false,"storagePath":"portal-brand-files:brands/rls_b1/receipts/comp.pdf"}'::jsonb
  WHERE id = 'rls_inv2';

  -- Cliente financial NÃO pode alterar payment_gateway nem inserir contrato
  v_failed := false;
  BEGIN
    UPDATE public.portal_invoices
    SET payment_gateway = '{"provider":"asaas","status":"paid"}'::jsonb
    WHERE id = 'rls_inv2';
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA RLS 11a: Cliente financial conseguiu alterar payment_gateway';
  END IF;

  v_failed := false;
  BEGIN
    INSERT INTO public.portal_contracts (id, brand_id, title, type, signed_at)
    VALUES ('rls_ctr_hack', 'rls_b1', 'Hack', 'Contrato', '2026-12-09');
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA RLS 11b: Cliente financial conseguiu inserir contrato';
  END IF;

  RAISE NOTICE 'TODOS OS TESTES RLS PASSARAM COM SUCESSO!';
END;
$$;

ROLLBACK;
