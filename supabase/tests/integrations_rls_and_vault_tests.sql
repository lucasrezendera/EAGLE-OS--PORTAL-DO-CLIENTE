-- ============================================================================
-- Testes SQL — Integrações Nativas (Vault, RLS por coluna, View e States)
-- Executa inteiramente dentro de BEGIN / ROLLBACK sem deixar dados.
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_member_id uuid := '00000000-0000-0000-0000-000000009911';
  v_outsider_id uuid := '00000000-0000-0000-0000-000000009912';
  v_brand_id text := 'brand_integ_sql_9911';
  v_integration_id uuid;
  v_count integer;
  v_blocked boolean := false;
  v_secret_read text;
BEGIN
  -- 1. Seed descartável
  INSERT INTO auth.users (id, email, email_confirmed_at)
  VALUES
    (v_member_id, 'integ_member_9911@example.com', now()),
    (v_outsider_id, 'integ_outsider_9912@example.com', now())
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.portal_brands (id, owner_id, name, cnpj)
  VALUES (v_brand_id, v_member_id, 'Marca Integração Teste', '11222333000181')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.portal_brand_members (brand_id, user_id, name, role, status)
  VALUES (v_brand_id, v_member_id, 'Membro Teste', 'admin', 'active')
  ON CONFLICT (brand_id, user_id) DO NOTHING;

  INSERT INTO public.portal_integrations (brand_id, provider, status, account_ref, connected_by)
  VALUES (v_brand_id, 'google_ads', 'connected', '{"display_name":"Conta Google Teste"}'::jsonb, v_member_id)
  RETURNING id INTO v_integration_id;

  PERFORM public.portal_integration_store_secret(v_integration_id, '{"access_token":"secret_tok"}');
  v_secret_read := public.portal_integration_read_secret(v_integration_id);
  IF v_secret_read <> '{"access_token":"secret_tok"}' THEN
    RAISE EXCEPTION 'Vault secret mismatch: %', v_secret_read;
  END IF;

  -- 2. anon não pode ler portal_integrations_public nem portal_integration_oauth_states
  SET LOCAL ROLE anon;
  BEGIN
    SELECT count(*) INTO v_count FROM public.portal_integrations_public;
    v_blocked := false;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'anon não deveria ler portal_integrations_public';
  END IF;

  v_blocked := false;
  BEGIN
    SELECT count(*) INTO v_count FROM public.portal_integration_oauth_states;
    v_blocked := false;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'anon não deveria ler portal_integration_oauth_states';
  END IF;
  RESET ROLE;

  -- 3. authenticated (membro) lê portal_integrations_public, mas NÃO lê secret_id nem states nem executa Vault
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_member_id::text, 'role', 'authenticated', 'aal', 'aal1')::text, true);

  SELECT count(*) INTO v_count
    FROM public.portal_integrations_public
   WHERE brand_id = v_brand_id;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Membro deveria ler 1 linha na view portal_integrations_public, leu %', v_count;
  END IF;

  v_blocked := false;
  BEGIN
    PERFORM secret_id FROM public.portal_integrations WHERE brand_id = v_brand_id;
    v_blocked := false;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'authenticated não deveria ler coluna secret_id';
  END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.portal_integration_read_secret(v_integration_id);
    v_blocked := false;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'authenticated não deveria executar portal_integration_read_secret';
  END IF;

  -- 4. authenticated (não-membro) não lê nenhuma linha da view
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_outsider_id::text, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  SELECT count(*) INTO v_count
    FROM public.portal_integrations_public
   WHERE brand_id = v_brand_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Não-membro não deveria ler linhas de outra marca, leu %', v_count;
  END IF;
  RESET ROLE;
END $$;

ROLLBACK;
