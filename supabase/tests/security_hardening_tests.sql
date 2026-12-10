-- ============================================================================
-- Eagle OS — Portal do Cliente: Testes SQL de Endurecimento de Segurança (a–g)
-- Executa tudo dentro de BEGIN ... ROLLBACK para não alterar dados reais.
-- Como rodar: psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f supabase/tests/security_hardening_tests.sql
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_sysadmin uuid := gen_random_uuid();
  v_brand_admin uuid := gen_random_uuid();
  v_approver uuid := gen_random_uuid();
  v_other_approver uuid := gen_random_uuid();
  v_financial uuid := gen_random_uuid();
  v_viewer uuid := gen_random_uuid();
  v_failed boolean;
  v_count integer;
  v_obj_id uuid := gen_random_uuid();
BEGIN
  -- 1. Seed de usuários confirmados
  INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data)
  VALUES
    (v_sysadmin, 'sec_sysadmin@test.local', now(), '{"full_name":"Sec SysAdmin"}'::jsonb),
    (v_brand_admin, 'sec_badmin@test.local', now(), '{"full_name":"Sec BrandAdmin"}'::jsonb),
    (v_approver, 'sec_approver@test.local', now(), '{"full_name":"Sec Approver"}'::jsonb),
    (v_other_approver, 'sec_other_approver@test.local', now(), '{"full_name":"Sec Other Approver"}'::jsonb),
    (v_financial, 'sec_financial@test.local', now(), '{"full_name":"Sec Financial"}'::jsonb),
    (v_viewer, 'sec_viewer@test.local', now(), '{"full_name":"Sec Viewer"}'::jsonb);

  INSERT INTO public.portal_system_admins (user_id, email, active)
  VALUES (v_sysadmin, 'sec_sysadmin@test.local', true);

  INSERT INTO public.portal_brands (id, owner_id, name, monogram)
  VALUES ('sec_b1', v_brand_admin, 'Marca Sec', 'MS');

  PERFORM set_config('app.bypass_member_guard', 'on', true);
  INSERT INTO public.portal_brand_members (brand_id, user_id, name, role, organization, status)
  VALUES
    ('sec_b1', v_brand_admin, 'Sec BrandAdmin', 'admin', 'client', 'active'),
    ('sec_b1', v_approver, 'Sec Approver', 'approver', 'client', 'active'),
    ('sec_b1', v_other_approver, 'Sec Other Approver', 'approver', 'client', 'active'),
    ('sec_b1', v_financial, 'Sec Financial', 'financial', 'client', 'active'),
    ('sec_b1', v_viewer, 'Sec Viewer', 'viewer', 'client', 'active');
  PERFORM set_config('app.bypass_member_guard', 'off', true);

  INSERT INTO public.portal_projects (id, brand_id, name, status)
  VALUES ('sec_p1', 'sec_b1', 'Projeto Sec', 'in_production');

  INSERT INTO public.portal_deliverables (id, brand_id, project_id, title, format, channel, status, current_version, approvers)
  VALUES (
    'sec_d1',
    'sec_b1',
    'sec_p1',
    'Peça Sec',
    'image',
    'Instagram',
    'waiting_approval',
    1,
    jsonb_build_array(
      jsonb_build_object('userId', v_approver::text, 'userName', 'Sec Approver', 'roleLabel', 'Marketing', 'status', 'pending')
    )
  );

  -- Objeto de storage sensível (receipts) e comum (files)
  INSERT INTO storage.objects (id, bucket_id, name)
  VALUES
    (v_obj_id, 'portal-brand-files', 'brands/sec_b1/receipts/comprovante.pdf'),
    (gen_random_uuid(), 'portal-brand-files', 'brands/sec_b1/contracts/contrato.pdf'),
    (gen_random_uuid(), 'portal-brand-files', 'brands/sec_b1/fiscal-notes/nfse.xml'),
    (gen_random_uuid(), 'portal-brand-files', 'brands/sec_b1/files/manual.pdf');

  -- --------------------------------------------------------------------------
  -- (e) Papel anon NÃO tem privilégios em tabelas nem funções portal_*
  -- --------------------------------------------------------------------------
  IF has_table_privilege('anon', 'public.portal_brands', 'SELECT')
     OR has_table_privilege('anon', 'public.portal_deliverables', 'SELECT')
     OR has_table_privilege('anon', 'public.portal_notifications', 'INSERT') THEN
    RAISE EXCEPTION 'FALHA SEC (e): Papel anon ainda possui privilégio em tabela portal_*';
  END IF;

  IF has_function_privilege('anon', 'public.portal_create_brand(text,text,text,text,text,text,jsonb,text,text)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.portal_decide_deliverable(text,text,text,integer,text,integer,numeric)', 'EXECUTE') THEN
    RAISE EXCEPTION 'FALHA SEC (e): Papel anon ainda possui EXECUTE em função portal_*';
  END IF;

  SET LOCAL ROLE authenticated;

  -- --------------------------------------------------------------------------
  -- (a) authenticated NÃO pode inserir diretamente em portal_deliverable_decisions
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_approver::text, 'email', 'sec_approver@test.local', 'role', 'authenticated')::text, true);
  v_failed := false;
  BEGIN
    INSERT INTO public.portal_deliverable_decisions (id, deliverable_id, brand_id, version_number, user_id, user_name, status)
    VALUES ('sec_dec_direct', 'sec_d1', 'sec_b1', 1, v_approver, 'Sec Approver', 'approved');
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA SEC (a): authenticated conseguiu inserir diretamente em portal_deliverable_decisions';
  END IF;

  -- --------------------------------------------------------------------------
  -- (b) Aprovador NÃO pode alterar approvers, annotations nem status='approved' diretamente
  -- --------------------------------------------------------------------------
  v_failed := false;
  BEGIN
    UPDATE public.portal_deliverables SET approvers = '[]'::jsonb WHERE id = 'sec_d1';
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA SEC (b1): Aprovador conseguiu alterar approvers diretamente';
  END IF;

  v_failed := false;
  BEGIN
    UPDATE public.portal_deliverables SET annotations = '[{"id":"x"}]'::jsonb WHERE id = 'sec_d1';
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA SEC (b2): Aprovador conseguiu alterar annotations diretamente';
  END IF;

  v_failed := false;
  BEGIN
    UPDATE public.portal_deliverables SET status = 'approved' WHERE id = 'sec_d1';
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA SEC (b3): Aprovador conseguiu mudar status para approved sem RPC';
  END IF;

  -- Brand admin também não pode pular status para approved sem RPC
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_brand_admin::text, 'email', 'sec_badmin@test.local', 'role', 'authenticated')::text, true);
  v_failed := false;
  BEGIN
    UPDATE public.portal_deliverables SET status = 'approved' WHERE id = 'sec_d1';
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA SEC (b4): Brand admin conseguiu mudar status para approved sem RPC';
  END IF;

  -- --------------------------------------------------------------------------
  -- (c) portal_decide_deliverable rejeita quem não está na lista de approvers
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_other_approver::text, 'email', 'sec_other_approver@test.local', 'role', 'authenticated')::text, true);
  v_failed := false;
  BEGIN
    PERFORM public.portal_decide_deliverable('sec_b1', 'sec_d1', 'approved', 1, 'Intruso');
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA SEC (c): portal_decide_deliverable aceitou aprovador fora da lista';
  END IF;

  -- Aprovador listado consegue aprovar via RPC
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_approver::text, 'email', 'sec_approver@test.local', 'role', 'authenticated')::text, true);
  PERFORM public.portal_decide_deliverable('sec_b1', 'sec_d1', 'approved', 1, 'Aprovado pela RPC');

  -- --------------------------------------------------------------------------
  -- (d) Storage SELECT em receipts/contracts/fiscal-notes restrito a portal_can_view_financial
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_approver::text, 'email', 'sec_approver@test.local', 'role', 'authenticated')::text, true);
  SELECT count(*) INTO v_count
  FROM storage.objects
  WHERE bucket_id = 'portal-brand-files'
    AND name LIKE 'brands/sec_b1/%';
  -- Approver só deve ver brands/sec_b1/files/manual.pdf (1 objeto)
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FALHA SEC (d1): Approver viu % objetos em storage (esperado 1)', v_count;
  END IF;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_financial::text, 'email', 'sec_financial@test.local', 'role', 'authenticated')::text, true);
  SELECT count(*) INTO v_count
  FROM storage.objects
  WHERE bucket_id = 'portal-brand-files'
    AND name LIKE 'brands/sec_b1/%';
  IF v_count <> 4 THEN
    RAISE EXCEPTION 'FALHA SEC (d2): Financial viu % objetos em storage (esperado 4)', v_count;
  END IF;

  -- --------------------------------------------------------------------------
  -- (f) Papel financial NÃO pode inserir notificações financeiras diretamente
  -- --------------------------------------------------------------------------
  v_failed := false;
  BEGIN
    INSERT INTO public.portal_notifications (id, brand_id, category, title, created_by)
    VALUES ('sec_notif_fin', 'sec_b1', 'financial', 'Fatura falsa', v_financial);
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA SEC (f): Papel financial conseguiu inserir notificação financeira diretamente';
  END IF;

  -- --------------------------------------------------------------------------
  -- (g) portal_create_brand restrita a system admins
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_brand_admin::text, 'email', 'sec_badmin@test.local', 'role', 'authenticated')::text, true);
  v_failed := false;
  BEGIN
    PERFORM public.portal_create_brand('sec_b2', 'Marca Não Autorizada', 'Tech', '', 'MN', 'EAGLE OS', '{}'::jsonb, 'User', 'Admin');
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA SEC (g1): Usuário não-sysadmin conseguiu criar marca via portal_create_brand';
  END IF;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_sysadmin::text, 'email', 'sec_sysadmin@test.local', 'role', 'authenticated')::text, true);
  PERFORM public.portal_create_brand('sec_b2', 'Marca Autorizada', 'Tech', '', 'MA', 'EAGLE OS', '{}'::jsonb, 'SysAdmin', 'Admin');

  RAISE NOTICE 'Todos os testes SQL de endurecimento de segurança (a-g) passaram com sucesso.';
END;
$$;

ROLLBACK;
