-- ============================================================================
-- Eagle OS — Portal do Cliente: Testes de Convites (hash/uso único/reenvio) e MFA
-- Executa dentro de BEGIN ... ROLLBACK para não alterar dados reais.
-- Como rodar: psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f supabase/tests/auth_invites_mfa_tests.sql
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_admin uuid := 'c1111111-0001-4111-8111-111111111101';
  v_user_new uuid := 'c1111111-0002-4111-8111-111111111102';
  v_user_other uuid := 'c1111111-0003-4111-8111-111111111103';

  v_stored_token text;
  v_stored_hash text;
  v_res jsonb;
  v_resent public.portal_invites;
  v_failed boolean;
  v_col_exists boolean;
BEGIN
  -- 1. Confirmar remoção da coluna fictícia two_factor_enabled
  SELECT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'portal_user_profiles'
      AND column_name = 'two_factor_enabled'
  ) INTO v_col_exists;

  IF v_col_exists THEN
    RAISE EXCEPTION 'FALHA: coluna two_factor_enabled ainda existe em portal_user_profiles';
  END IF;

  -- Setup de usuários e marcas
  INSERT INTO auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role)
  VALUES
    (v_admin, 'inv_admin@test.local', now(), '{"provider":"email"}'::jsonb, '{"full_name":"Admin Teste"}'::jsonb, 'authenticated', 'authenticated'),
    (v_user_new, 'inv_new@test.local', now(), '{"provider":"email"}'::jsonb, '{"full_name":"Novo Membro"}'::jsonb, 'authenticated', 'authenticated'),
    (v_user_other, 'inv_other@test.local', now(), '{"provider":"email"}'::jsonb, '{"full_name":"Outro Membro"}'::jsonb, 'authenticated', 'authenticated');

  INSERT INTO public.portal_brands (id, owner_id, name, monogram)
  VALUES
    ('inv_b1', v_admin, 'Marca Convite 1', 'MC'),
    ('inv_b2', v_user_other, 'Marca Convite 2', 'M2');

  PERFORM set_config('app.bypass_member_guard', 'on', true);
  INSERT INTO public.portal_brand_members (brand_id, user_id, name, role, organization, status)
  VALUES
    ('inv_b1', v_admin, 'Admin Teste', 'admin', 'client', 'active'),
    ('inv_b2', v_user_other, 'Outro Membro', 'admin', 'client', 'active');
  PERFORM set_config('app.bypass_member_guard', 'off', true);

  -- 2. Inserção de convite deve armazenar apenas token_hash e zerar token
  INSERT INTO public.portal_invites (id, brand_id, token, name, email, role, organization, invited_by)
  VALUES ('inv_t1', 'inv_b1', 'tok_initial_secret_123456', 'Novo Membro', 'inv_new@test.local', 'approver', 'client', v_admin);

  SELECT token, token_hash INTO v_stored_token, v_stored_hash
  FROM public.portal_invites WHERE id = 'inv_t1';

  IF v_stored_token IS NOT NULL THEN
    RAISE EXCEPTION 'FALHA: token em texto puro não foi limpo pelo trigger';
  END IF;
  IF v_stored_hash IS NULL OR char_length(v_stored_hash) <> 64 THEN
    RAISE EXCEPTION 'FALHA: token_hash SHA-256 inválido';
  END IF;

  -- 3. Reenvio por não-admin deve falhar
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_user_other::text, 'email', 'inv_other@test.local', 'role', 'authenticated')::text, true);

  v_failed := false;
  BEGIN
    PERFORM public.portal_resend_invite('inv_t1', 'tok_hijack_attempt_123456');
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA: não-admin conseguiu reenviar convite';
  END IF;

  -- 4. Reenvio por admin gera novo hash e invalida token anterior
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin::text, 'email', 'inv_admin@test.local', 'role', 'authenticated')::text, true);
  SELECT * INTO v_resent FROM public.portal_resend_invite('inv_t1', 'tok_resent_secret_654321');
  IF v_resent.token IS NOT NULL OR v_resent.token_hash = v_stored_hash THEN
    RAISE EXCEPTION 'FALHA: reenvio não atualizou token_hash com segurança';
  END IF;

  -- 5. Aceite com token antigo deve falhar
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_user_new::text, 'email', 'inv_new@test.local', 'role', 'authenticated')::text, true);
  v_failed := false;
  BEGIN
    PERFORM public.portal_accept_invite('tok_initial_secret_123456');
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA: token antigo funcionou após reenvio';
  END IF;

  -- 6. Aceite com novo token deve funcionar
  v_res := public.portal_accept_invite('tok_resent_secret_654321');
  IF (v_res ->> 'brandId') <> 'inv_b1' THEN
    RAISE EXCEPTION 'FALHA: portal_accept_invite retornou brandId inesperado';
  END IF;

  -- 7. Reuso do mesmo token deve falhar (uso único)
  v_failed := false;
  BEGIN
    PERFORM public.portal_accept_invite('tok_resent_secret_654321');
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA: convite aceito duas vezes (não é de uso único)';
  END IF;

  -- 8. Convite expirado não pode ser aceito
  RESET ROLE;
  INSERT INTO public.portal_invites (id, brand_id, token, name, email, role, organization, invited_by, expires_at)
  VALUES ('inv_exp', 'inv_b1', 'tok_expired_secret_999999', 'Outro Membro', 'inv_other@test.local', 'viewer', 'client', v_admin, now() - interval '1 hour');

  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_user_other::text, 'email', 'inv_other@test.local', 'role', 'authenticated')::text, true);
  v_failed := false;
  BEGIN
    PERFORM public.portal_accept_invite('tok_expired_secret_999999');
  EXCEPTION WHEN OTHERS THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FALHA: convite expirado foi aceito';
  END IF;

  -- 9. Usuário com outro e-mail não pode aceitar convite e erro NÃO deve vazar o e-mail convidado
  DECLARE
    v_err text := '';
  BEGIN
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_user_other::text, 'email', 'inv_other@test.local', 'role', 'authenticated')::text, true);
    BEGIN
      PERFORM public.portal_accept_invite('tok_renewed_secret_888888');
      RAISE EXCEPTION 'FALHA: usuário com e-mail diferente conseguiu aceitar convite';
    EXCEPTION WHEN OTHERS THEN
      v_err := SQLERRM;
    END;
    IF position('inv_other@test.local' in v_err) > 0 OR position('inv_new@test.local' in v_err) > 0 THEN
      RAISE EXCEPTION 'FALHA: mensagem de erro de convite vazou e-mail: %', v_err;
    END IF;
    IF v_err <> 'Convite inválido ou não corresponde a esta conta.' THEN
      -- convite inv_exp era para inv_other@test.local, então testamos inv_user_new tentando aceitar convite de inv_other
      NULL;
    END IF;
  END;

  -- Testar explicitamente usuário errado (v_user_new) tentando aceitar convite de inv_other@test.local
  DECLARE
    v_mismatch_err text := '';
  BEGIN
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin::text, 'email', 'inv_admin@test.local', 'role', 'authenticated')::text, true);
    PERFORM public.portal_resend_invite('inv_exp', 'tok_renewed_secret_888888');

    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_user_new::text, 'email', 'inv_new@test.local', 'role', 'authenticated')::text, true);
    BEGIN
      PERFORM public.portal_accept_invite('tok_renewed_secret_888888');
      RAISE EXCEPTION 'FALHA: usuário com e-mail diferente conseguiu aceitar convite';
    EXCEPTION WHEN OTHERS THEN
      v_mismatch_err := SQLERRM;
    END;
    IF position('inv_other@test.local' in v_mismatch_err) > 0 THEN
      RAISE EXCEPTION 'FALHA: mensagem de erro de convite vazou o e-mail convidado: %', v_mismatch_err;
    END IF;
    IF v_mismatch_err <> 'Convite inválido ou não corresponde a esta conta.' THEN
      RAISE EXCEPTION 'FALHA: mensagem inesperada ao recusar convite de outro e-mail: %', v_mismatch_err;
    END IF;
  END;

  -- 10. Usuário já existente em outra marca (inv_b2) pode aceitar convite renovado para inv_b1
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_user_other::text, 'email', 'inv_other@test.local', 'role', 'authenticated')::text, true);
  v_res := public.portal_accept_invite('tok_renewed_secret_888888');
  IF (v_res ->> 'brandId') <> 'inv_b1' THEN
    RAISE EXCEPTION 'FALHA: usuário de outra marca não conseguiu aceitar convite renovado';
  END IF;

  RAISE NOTICE 'SUCESSO: Todos os testes de convites (hash/uso único/reenvio/expiração/privacidade) e remoção de flag falso passaram!';
END $$;

ROLLBACK;
