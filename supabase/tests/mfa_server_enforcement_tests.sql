-- ============================================================================
-- Eagle OS — Portal do Cliente: Testes SQL de MFA no Servidor (aal2)
-- Executa tudo dentro de BEGIN ... ROLLBACK para não alterar dados reais.
-- Como rodar: psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f supabase/tests/mfa_server_enforcement_tests.sql
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_no_mfa uuid := gen_random_uuid();
  v_unverified uuid := gen_random_uuid();
  v_verified uuid := gen_random_uuid();
  v_sysadmin uuid := gen_random_uuid();

  v_brand_id text := 'mfa_b_' || replace(gen_random_uuid()::text, '-', '');
  v_brand2_id text := 'mfa_b2_' || replace(gen_random_uuid()::text, '-', '');
  v_proj_id text := 'mfa_p_' || replace(gen_random_uuid()::text, '-', '');
  v_del_id text := 'mfa_d_' || replace(gen_random_uuid()::text, '-', '');
  v_inv_id text := 'mfa_i_' || replace(gen_random_uuid()::text, '-', '');
  v_inv_tok text := 'tok_mfa_invite_' || replace(gen_random_uuid()::text, '-', '');

  v_count integer;
  v_failed boolean;
  v_res jsonb;
  v_obj_path text := 'brands/' || v_brand_id || '/files/guia.pdf';
BEGIN
  -- 1. Seed de usuários confirmados
  INSERT INTO auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role)
  VALUES
    (v_no_mfa, 'mfa_none_' || v_no_mfa || '@test.local', now(), '{"provider":"email"}'::jsonb, '{"full_name":"Sem MFA"}'::jsonb, 'authenticated', 'authenticated'),
    (v_unverified, 'mfa_unv_' || v_unverified || '@test.local', now(), '{"provider":"email"}'::jsonb, '{"full_name":"MFA Pendente"}'::jsonb, 'authenticated', 'authenticated'),
    (v_verified, 'mfa_ver_' || v_verified || '@test.local', now(), '{"provider":"email"}'::jsonb, '{"full_name":"MFA Verificado"}'::jsonb, 'authenticated', 'authenticated'),
    (v_sysadmin, 'mfa_sys_' || v_sysadmin || '@test.local', now(), '{"provider":"email"}'::jsonb, '{"full_name":"SysAdmin MFA"}'::jsonb, 'authenticated', 'authenticated');

  -- Fator TOTP NÃO verificado para v_unverified
  INSERT INTO auth.mfa_factors (id, user_id, friendly_name, factor_type, status, secret, created_at, updated_at)
  VALUES (gen_random_uuid(), v_unverified, 'TOTP Pendente', 'totp', 'unverified', 'JBSWY3DPEHPK3PXP', now(), now());

  -- Fator TOTP VERIFICADO para v_verified e v_sysadmin
  INSERT INTO auth.mfa_factors (id, user_id, friendly_name, factor_type, status, secret, created_at, updated_at)
  VALUES
    (gen_random_uuid(), v_verified, 'TOTP Verificado', 'totp', 'verified', 'JBSWY3DPEHPK3PXP', now(), now()),
    (gen_random_uuid(), v_sysadmin, 'TOTP SysAdmin', 'totp', 'verified', 'JBSWY3DPEHPK3PXP', now(), now());

  INSERT INTO public.portal_system_admins (user_id, email, active)
  VALUES (v_sysadmin, 'mfa_sys_' || v_sysadmin || '@test.local', true);

  -- Marca e membros
  INSERT INTO public.portal_brands (id, owner_id, name, monogram)
  VALUES (v_brand_id, v_verified, 'Marca MFA', 'MF');

  PERFORM set_config('app.bypass_member_guard', 'on', true);
  INSERT INTO public.portal_brand_members (brand_id, user_id, name, role, organization, status)
  VALUES
    (v_brand_id, v_verified, 'MFA Verificado', 'admin', 'client', 'active'),
    (v_brand_id, v_no_mfa, 'Sem MFA', 'approver', 'client', 'active'),
    (v_brand_id, v_unverified, 'MFA Pendente', 'approver', 'client', 'active');
  PERFORM set_config('app.bypass_member_guard', 'off', true);

  INSERT INTO public.portal_projects (id, brand_id, name, status)
  VALUES (v_proj_id, v_brand_id, 'Projeto MFA', 'in_production');

  INSERT INTO public.portal_deliverables (id, brand_id, project_id, title, format, channel, status, current_version, approvers)
  VALUES (
    v_del_id,
    v_brand_id,
    v_proj_id,
    'Peça MFA',
    'image',
    'Instagram',
    'waiting_approval',
    1,
    jsonb_build_array(
      jsonb_build_object('userId', v_verified::text, 'userName', 'MFA Verificado', 'roleLabel', 'Admin', 'status', 'pending'),
      jsonb_build_object('userId', v_no_mfa::text, 'userName', 'Sem MFA', 'roleLabel', 'Aprovador', 'status', 'pending')
    )
  );

  INSERT INTO public.portal_invites (id, brand_id, token, name, email, role, organization, invited_by)
  VALUES (v_inv_id, v_brand_id, v_inv_tok, 'MFA Verificado', 'mfa_ver_' || v_verified || '@test.local', 'admin', 'client', v_verified);

  INSERT INTO storage.objects (id, bucket_id, name)
  VALUES (gen_random_uuid(), 'portal-brand-files', v_obj_path);

  -- Verificar service_role
  PERFORM set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
  IF NOT public.portal_mfa_ok() THEN
    RAISE EXCEPTION 'FALHA MFA: service_role deve ter portal_mfa_ok() = true';
  END IF;

  SET LOCAL ROLE authenticated;

  -- --------------------------------------------------------------------------
  -- CASO A: Usuário SEM fator MFA em aal1 -> acesso normal
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_no_mfa::text, 'role', 'authenticated', 'aal', 'aal1')::text, true);

  SELECT count(*) INTO v_count FROM public.portal_brands WHERE id = v_brand_id;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FALHA MFA (A1): usuário sem fator deveria ler portal_brands';
  END IF;

  SELECT count(*) INTO v_count FROM storage.objects WHERE bucket_id = 'portal-brand-files' AND name = v_obj_path;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FALHA MFA (A2): usuário sem fator deveria ler storage.objects';
  END IF;

  v_res := public.portal_decide_deliverable(v_brand_id, v_del_id, 'approved', 1);
  IF (v_res ->> 'nextStatus') <> 'waiting_approval' THEN
    RAISE EXCEPTION 'FALHA MFA (A3): usuário sem fator deveria conseguir decidir entregável';
  END IF;

  -- --------------------------------------------------------------------------
  -- CASO B: Usuário com fator NÃO VERIFICADO em aal1 -> acesso permitido
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_unverified::text, 'role', 'authenticated', 'aal', 'aal1')::text, true);

  SELECT count(*) INTO v_count FROM public.portal_projects WHERE id = v_proj_id;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FALHA MFA (B1): usuário com fator unverified em aal1 deveria ler portal_projects';
  END IF;

  -- --------------------------------------------------------------------------
  -- CASO C: Usuário com fator VERIFICADO em aal1 -> NEGADO em tudo
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_verified::text, 'role', 'authenticated', 'aal', 'aal1')::text, true);

  -- C1: Leitura em tabelas portal_* deve retornar 0 linhas
  SELECT count(*) INTO v_count FROM public.portal_brands WHERE id = v_brand_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FALHA MFA (C1): usuário com fator verificado em aal1 leu portal_brands';
  END IF;

  SELECT count(*) INTO v_count FROM public.portal_projects WHERE id = v_proj_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FALHA MFA (C2): usuário com fator verificado em aal1 leu portal_projects';
  END IF;

  -- C2: Escrita em tabelas portal_* deve falhar
  v_failed := false;
  BEGIN
    INSERT INTO public.portal_projects (id, brand_id, name, status)
    VALUES ('mfa_p_denied_' || gen_random_uuid()::text, v_brand_id, 'Bloqueado', 'in_production');
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA MFA (C3): usuário com fator verificado em aal1 inseriu em portal_projects';
  END IF;

  -- C3: Storage leitura e escrita negados
  SELECT count(*) INTO v_count FROM storage.objects WHERE bucket_id = 'portal-brand-files' AND name = v_obj_path;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FALHA MFA (C4): usuário com fator verificado em aal1 leu storage.objects';
  END IF;

  v_failed := false;
  BEGIN
    INSERT INTO storage.objects (id, bucket_id, name)
    VALUES (gen_random_uuid(), 'portal-brand-files', 'brands/' || v_brand_id || '/files/denied.pdf');
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA MFA (C5): usuário com fator verificado em aal1 inseriu em storage.objects';
  END IF;

  -- C4: RPCs sensíveis negadas em aal1
  v_failed := false;
  BEGIN
    PERFORM public.portal_decide_deliverable(v_brand_id, v_del_id, 'approved', 1);
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA MFA (C6): portal_decide_deliverable permitida em aal1 com fator verificado';
  END IF;

  v_failed := false;
  BEGIN
    PERFORM public.portal_accept_invite(v_inv_tok);
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA MFA (C7): portal_accept_invite permitida em aal1 com fator verificado';
  END IF;

  -- SysAdmin com fator verificado em aal1 também deve ser negado em portal_create_brand
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_sysadmin::text, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  v_failed := false;
  BEGIN
    PERFORM public.portal_create_brand(v_brand2_id, 'Marca Negada', 'Tech', '', 'MN', 'EAGLE OS', '{}'::jsonb, 'SysAdmin', 'Admin');
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA MFA (C8): portal_create_brand permitida em aal1 com fator verificado';
  END IF;

  -- --------------------------------------------------------------------------
  -- CASO D: Usuário com fator VERIFICADO em aal2 -> PERMITIDO
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_verified::text, 'role', 'authenticated', 'aal', 'aal2')::text, true);

  SELECT count(*) INTO v_count FROM public.portal_brands WHERE id = v_brand_id;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FALHA MFA (D1): usuário com fator verificado em aal2 deveria ler portal_brands';
  END IF;

  INSERT INTO public.portal_projects (id, brand_id, name, status)
  VALUES ('mfa_p_ok_' || replace(gen_random_uuid()::text, '-', ''), v_brand_id, 'Projeto Permitido', 'in_production');

  SELECT count(*) INTO v_count FROM storage.objects WHERE bucket_id = 'portal-brand-files' AND name = v_obj_path;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FALHA MFA (D2): usuário com fator verificado em aal2 deveria ler storage.objects';
  END IF;

  INSERT INTO storage.objects (id, bucket_id, name)
  VALUES (gen_random_uuid(), 'portal-brand-files', 'brands/' || v_brand_id || '/files/allowed.pdf');

  v_res := public.portal_decide_deliverable(v_brand_id, v_del_id, 'approved', 1);
  IF (v_res ->> 'nextStatus') <> 'approved' THEN
    RAISE EXCEPTION 'FALHA MFA (D3): usuário em aal2 deveria conseguir aprovar entregável';
  END IF;

  v_res := public.portal_accept_invite(v_inv_tok);
  IF (v_res ->> 'brandId') <> v_brand_id THEN
    RAISE EXCEPTION 'FALHA MFA (D4): usuário em aal2 deveria conseguir aceitar convite';
  END IF;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_sysadmin::text, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  PERFORM public.portal_create_brand(v_brand2_id, 'Marca Permitida', 'Tech', '', 'MP', 'EAGLE OS', '{}'::jsonb, 'SysAdmin', 'Admin');

  RAISE NOTICE 'SUCESSO: Todos os testes SQL de MFA no servidor (sem fator, unverified, verified+aal1, verified+aal2, service_role) passaram!';
END $$;

ROLLBACK;
