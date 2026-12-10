-- ============================================================================
-- Eagle OS — Portal do Cliente: Testes SQL da RPC portal_decide_deliverable
-- Executa tudo dentro de BEGIN ... ROLLBACK para não deixar dados de teste.
-- Como rodar: psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f supabase/tests/approval_rpc_tests.sql
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_admin uuid := 'b2222222-0001-4222-8222-222222222201';
  v_app1 uuid := 'b2222222-0002-4222-8222-222222222202';
  v_app2 uuid := 'b2222222-0003-4222-8222-222222222203';
  v_viewer uuid := 'b2222222-0004-4222-8222-222222222204';
  v_financial uuid := 'b2222222-0005-4222-8222-222222222205';
  v_outsider uuid := 'b2222222-0006-4222-8222-222222222206';

  v_res jsonb;
  v_status text;
  v_count integer;
  v_failed boolean;
BEGIN
  -- Setup de usuários
  INSERT INTO auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role)
  VALUES
    (v_admin, 'rpc_admin@test.local', now(), '{"provider":"email"}'::jsonb, '{"full_name":"Admin Marca"}'::jsonb, 'authenticated', 'authenticated'),
    (v_app1, 'rpc_app1@test.local', now(), '{"provider":"email"}'::jsonb, '{"full_name":"Aprovador Um"}'::jsonb, 'authenticated', 'authenticated'),
    (v_app2, 'rpc_app2@test.local', now(), '{"provider":"email"}'::jsonb, '{"full_name":"Aprovador Dois"}'::jsonb, 'authenticated', 'authenticated'),
    (v_viewer, 'rpc_viewer@test.local', now(), '{"provider":"email"}'::jsonb, '{"full_name":"Visualizador"}'::jsonb, 'authenticated', 'authenticated'),
    (v_financial, 'rpc_fin@test.local', now(), '{"provider":"email"}'::jsonb, '{"full_name":"Financeiro"}'::jsonb, 'authenticated', 'authenticated'),
    (v_outsider, 'rpc_out@test.local', now(), '{"provider":"email"}'::jsonb, '{"full_name":"Outsider"}'::jsonb, 'authenticated', 'authenticated');

  INSERT INTO public.portal_brands (id, owner_id, name, monogram)
  VALUES ('rpc_b1', v_admin, 'Marca RPC Teste', 'MR');

  PERFORM set_config('app.bypass_member_guard', 'on', true);
  INSERT INTO public.portal_brand_members (brand_id, user_id, name, role, role_label, organization, status)
  VALUES
    ('rpc_b1', v_admin, 'Admin Marca', 'admin', 'Diretora', 'client', 'active'),
    ('rpc_b1', v_app1, 'Aprovador Um', 'approver', 'Marketing', 'client', 'active'),
    ('rpc_b1', v_app2, 'Aprovador Dois', 'approver', 'Produto', 'client', 'active'),
    ('rpc_b1', v_viewer, 'Visualizador', 'viewer', 'Leitura', 'client', 'active'),
    ('rpc_b1', v_financial, 'Financeiro', 'financial', 'Financeiro', 'client', 'active');
  PERFORM set_config('app.bypass_member_guard', 'off', true);

  INSERT INTO public.portal_projects (id, brand_id, name, status)
  VALUES ('rpc_p1', 'rpc_b1', 'Projeto RPC', 'in_production');

  -- Entregável com 2 aprovadores obrigatórios
  INSERT INTO public.portal_deliverables (
    id, brand_id, project_id, title, format, channel, status, current_version, approvers
  )
  VALUES (
    'rpc_d1',
    'rpc_b1',
    'rpc_p1',
    'Peça Quórum Duplo',
    'carousel',
    'Instagram',
    'waiting_approval',
    2,
    jsonb_build_array(
      jsonb_build_object('userId', v_app1::text, 'userName', 'Aprovador Um', 'roleLabel', 'Marketing', 'status', 'pending'),
      jsonb_build_object('userId', v_app2::text, 'userName', 'Aprovador Dois', 'roleLabel', 'Produto', 'status', 'pending')
    )
  );

  -- Entregável para testar solicitação de ajuste
  INSERT INTO public.portal_deliverables (
    id, brand_id, project_id, title, format, channel, status, current_version, approvers
  )
  VALUES (
    'rpc_d2',
    'rpc_b1',
    'rpc_p1',
    'Peça Ajuste',
    'image',
    'LinkedIn',
    'waiting_approval',
    1,
    jsonb_build_array(
      jsonb_build_object('userId', v_app1::text, 'userName', 'Aprovador Um', 'roleLabel', 'Marketing', 'status', 'pending')
    )
  );

  SET LOCAL ROLE authenticated;

  -- --------------------------------------------------------------------------
  -- Teste 1: Viewer, Financial e Outsider NÃO podem decidir
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_viewer::text, 'email', 'rpc_viewer@test.local', 'role', 'authenticated')::text, true);
  v_failed := false;
  BEGIN
    PERFORM public.portal_decide_deliverable('rpc_b1', 'rpc_d1', 'approved', 2, 'ok');
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA RPC 1a: Viewer conseguiu aprovar entregável';
  END IF;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_financial::text, 'email', 'rpc_fin@test.local', 'role', 'authenticated')::text, true);
  v_failed := false;
  BEGIN
    PERFORM public.portal_decide_deliverable('rpc_b1', 'rpc_d1', 'approved', 2, 'ok');
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA RPC 1b: Financial conseguiu aprovar entregável';
  END IF;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_outsider::text, 'email', 'rpc_out@test.local', 'role', 'authenticated')::text, true);
  v_failed := false;
  BEGIN
    PERFORM public.portal_decide_deliverable('rpc_b1', 'rpc_d1', 'approved', 2, 'ok');
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA RPC 1c: Outsider conseguiu aprovar entregável';
  END IF;

  -- --------------------------------------------------------------------------
  -- Teste 2: Versão defasada (stale expected_version) é rejeitada
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_app1::text, 'email', 'rpc_app1@test.local', 'role', 'authenticated')::text, true);
  v_failed := false;
  BEGIN
    PERFORM public.portal_decide_deliverable('rpc_b1', 'rpc_d1', 'approved', 1, 'Versão antiga');
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA RPC 2: Aprovação com versão defasada deveria falhar';
  END IF;

  -- --------------------------------------------------------------------------
  -- Teste 3: Quórum múltiplo — 1º aprovador mantém waiting_approval; 2º aprova
  -- --------------------------------------------------------------------------
  v_res := public.portal_decide_deliverable('rpc_b1', 'rpc_d1', 'approved', 2, 'Aprovado pelo Marketing.');
  IF (v_res ->> 'fullyApproved')::boolean IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'FALHA RPC 3a: 1º aprovador não deveria completar quórum (res: %)', v_res;
  END IF;

  SELECT status INTO v_status FROM public.portal_deliverables WHERE id = 'rpc_d1';
  IF v_status <> 'waiting_approval' THEN
    RAISE EXCEPTION 'FALHA RPC 3b: Status deveria permanecer waiting_approval após 1º aprovador (atual: %)', v_status;
  END IF;

  -- 2º aprovador conclui o quórum
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_app2::text, 'email', 'rpc_app2@test.local', 'role', 'authenticated')::text, true);
  v_res := public.portal_decide_deliverable('rpc_b1', 'rpc_d1', 'approved', 2, 'Aprovado pelo Produto.');
  IF (v_res ->> 'fullyApproved')::boolean IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'FALHA RPC 3c: 2º aprovador deveria completar quórum (res: %)', v_res;
  END IF;

  SELECT status INTO v_status FROM public.portal_deliverables WHERE id = 'rpc_d1';
  IF v_status <> 'approved' THEN
    RAISE EXCEPTION 'FALHA RPC 3d: Status deveria ser approved após todos aprovarem (atual: %)', v_status;
  END IF;

  SELECT count(*) INTO v_count FROM public.portal_deliverable_decisions WHERE deliverable_id = 'rpc_d1';
  IF v_count <> 2 THEN
    RAISE EXCEPTION 'FALHA RPC 3e: Deveria haver 2 decisões imutáveis gravadas (atual: %)', v_count;
  END IF;

  -- --------------------------------------------------------------------------
  -- Teste 4: Solicitação de ajuste valida mínimo de 10 chars, grava decisão + anotação
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_app1::text, 'email', 'rpc_app1@test.local', 'role', 'authenticated')::text, true);
  v_failed := false;
  BEGIN
    PERFORM public.portal_decide_deliverable('rpc_b1', 'rpc_d2', 'adjustment_requested', 1, 'curto');
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA RPC 4a: Ajuste com menos de 10 caracteres deveria falhar';
  END IF;

  v_res := public.portal_decide_deliverable('rpc_b1', 'rpc_d2', 'adjustment_requested', 1, 'Ajustar contraste do título principal na imagem.', 0, NULL);
  SELECT status INTO v_status FROM public.portal_deliverables WHERE id = 'rpc_d2';
  IF v_status <> 'adjustment_requested' THEN
    RAISE EXCEPTION 'FALHA RPC 4b: Status deveria ser adjustment_requested (atual: %)', v_status;
  END IF;

  SELECT jsonb_array_length(annotations) INTO v_count FROM public.portal_deliverables WHERE id = 'rpc_d2';
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FALHA RPC 4c: Anotação de ajuste deveria ter sido gravada atomicamente (atual: %)', v_count;
  END IF;

  -- --------------------------------------------------------------------------
  -- Teste 5: Não é possível aprovar entregável já em adjustment_requested
  -- --------------------------------------------------------------------------
  v_failed := false;
  BEGIN
    PERFORM public.portal_decide_deliverable('rpc_b1', 'rpc_d2', 'approved', 1, 'Tentando aprovar em ajuste');
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA RPC 5: Não deveria permitir aprovação enquanto está em adjustment_requested';
  END IF;

  -- --------------------------------------------------------------------------
  -- Teste 6: Histórico em portal_deliverable_decisions continua imutável
  -- --------------------------------------------------------------------------
  v_failed := false;
  BEGIN
    UPDATE public.portal_deliverable_decisions SET status = 'pending' WHERE deliverable_id = 'rpc_d1';
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA RPC 6: Histórico de decisões deveria ser imutável (UPDATE bloqueado)';
  END IF;

  RAISE NOTICE 'Todos os testes SQL da RPC portal_decide_deliverable passaram com sucesso.';
END $$;

ROLLBACK;
