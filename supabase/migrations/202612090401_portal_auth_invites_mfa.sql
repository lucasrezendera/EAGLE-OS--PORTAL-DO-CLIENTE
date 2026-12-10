-- ============================================================================
-- Eagle OS — Portal do Cliente: Auth, Convites (hash/uso único/reenvio) e MFA
-- Prefixo: 202612090401_ (somente objetos portal_*)
-- ============================================================================

-- 1. Remover flag fictício de 2FA (2FA real é gerenciado pelo Supabase Auth MFA / TOTP)
ALTER TABLE public.portal_user_profiles
  DROP COLUMN IF EXISTS two_factor_enabled;

-- 2. Hash de token de convite (SHA-256) e eliminação de token em texto puro no banco
ALTER TABLE public.portal_invites
  ADD COLUMN IF NOT EXISTS token_hash text;

ALTER TABLE public.portal_invites
  ALTER COLUMN token DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_portal_invites_token_hash
  ON public.portal_invites (token_hash)
  WHERE token_hash IS NOT NULL;

CREATE OR REPLACE FUNCTION public.portal_hash_invite_token(p_token text)
RETURNS text
LANGUAGE sql
IMMUTABLE
STRICT
AS $$
  SELECT encode(sha256(convert_to(trim(p_token), 'UTF8')), 'hex');
$$;

-- Backfill de convites existentes que ainda tenham token em texto puro
UPDATE public.portal_invites
SET token_hash = public.portal_hash_invite_token(token),
    token = NULL
WHERE token IS NOT NULL
  AND token_hash IS NULL;

-- Trigger que garante hash automático ao inserir/atualizar com token em texto puro
CREATE OR REPLACE FUNCTION public.portal_hash_invite_token_trigger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.token IS NOT NULL AND char_length(trim(NEW.token)) > 0 THEN
    IF char_length(trim(NEW.token)) < 16 THEN
      RAISE EXCEPTION 'Token de convite deve ter pelo menos 16 caracteres.';
    END IF;
    NEW.token_hash := public.portal_hash_invite_token(NEW.token);
    NEW.token := NULL;
  END IF;

  IF TG_OP = 'INSERT' AND (NEW.token_hash IS NULL OR char_length(NEW.token_hash) = 0) THEN
    RAISE EXCEPTION 'Convite requer token válido.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_portal_hash_invite_token ON public.portal_invites;
CREATE TRIGGER trg_portal_hash_invite_token
  BEFORE INSERT OR UPDATE ON public.portal_invites
  FOR EACH ROW EXECUTE FUNCTION public.portal_hash_invite_token_trigger();

-- 3. Atualizar portal_accept_invite para validar por token_hash e garantir uso único
CREATE OR REPLACE FUNCTION public.portal_accept_invite(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_display_name text;
  v_token text := trim(coalesce(p_token, ''));
  v_token_hash text;
  v_invite public.portal_invites;
BEGIN
  IF v_uid IS NULL OR NOT public.portal_is_verified() THEN
    RAISE EXCEPTION 'Confirme seu e-mail antes de aceitar o convite.';
  END IF;

  IF char_length(v_token) < 16 THEN
    RAISE EXCEPTION 'Convite inválido, expirado ou já utilizado.';
  END IF;

  v_token_hash := public.portal_hash_invite_token(v_token);

  SELECT u.email, coalesce(u.raw_user_meta_data ->> 'full_name', split_part(u.email, '@', 1))
  INTO v_email, v_display_name
  FROM auth.users u
  WHERE u.id = v_uid;

  SELECT *
  INTO v_invite
  FROM public.portal_invites i
  WHERE (
      i.token_hash = v_token_hash
      OR (i.token_hash IS NULL AND i.token = v_token)
    )
    AND i.status = 'pending'
    AND i.expires_at > now()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Convite inválido, expirado ou já utilizado.';
  END IF;

  IF lower(v_invite.email) <> lower(coalesce(v_email, '')) THEN
    RAISE EXCEPTION 'Este convite foi emitido para outro endereço de e-mail (%).', v_invite.email;
  END IF;

  PERFORM set_config('app.bypass_member_guard', 'on', true);
  INSERT INTO public.portal_brand_members (brand_id, user_id, name, role, role_label, organization, status)
  VALUES (
    v_invite.brand_id,
    v_uid,
    coalesce(nullif(v_invite.name, ''), v_display_name),
    v_invite.role,
    v_invite.role_label,
    v_invite.organization,
    'active'
  )
  ON CONFLICT (brand_id, user_id) DO UPDATE SET
    role = EXCLUDED.role,
    role_label = EXCLUDED.role_label,
    organization = EXCLUDED.organization,
    status = 'active',
    updated_at = now();
  PERFORM set_config('app.bypass_member_guard', 'off', true);

  UPDATE public.portal_invites
  SET status = 'accepted',
      accepted_by = v_uid,
      accepted_at = now(),
      token = NULL,
      updated_at = now()
  WHERE id = v_invite.id;

  RETURN jsonb_build_object(
    'brandId', v_invite.brand_id,
    'role', v_invite.role,
    'organization', v_invite.organization
  );
END;
$$;

-- 4. RPC para reenviar convite (gera novo token/hash e renova expiração por 14 dias)
CREATE OR REPLACE FUNCTION public.portal_resend_invite(
  p_invite_id text,
  p_new_token text
)
RETURNS public.portal_invites
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_clean_token text := trim(coalesce(p_new_token, ''));
  v_invite public.portal_invites;
BEGIN
  IF v_uid IS NULL OR NOT public.portal_is_verified() THEN
    RAISE EXCEPTION 'Sessão inválida ou e-mail não confirmado.';
  END IF;

  IF char_length(v_clean_token) < 16 THEN
    RAISE EXCEPTION 'Token de convite inválido.';
  END IF;

  SELECT *
  INTO v_invite
  FROM public.portal_invites
  WHERE id = p_invite_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Convite não encontrado.';
  END IF;

  IF NOT public.portal_is_brand_admin(v_invite.brand_id) THEN
    RAISE EXCEPTION 'Apenas administradores da marca podem reenviar convites.';
  END IF;

  IF v_invite.status <> 'pending' THEN
    RAISE EXCEPTION 'Apenas convites pendentes podem ser reenviados.';
  END IF;

  UPDATE public.portal_invites
  SET token = v_clean_token,
      expires_at = now() + interval '14 days',
      updated_at = now()
  WHERE id = v_invite.id
  RETURNING * INTO v_invite;

  RETURN v_invite;
END;
$$;

REVOKE ALL ON FUNCTION public.portal_hash_invite_token(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.portal_hash_invite_token(text) TO authenticated;

REVOKE ALL ON FUNCTION public.portal_accept_invite(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.portal_accept_invite(text) TO authenticated;

REVOKE ALL ON FUNCTION public.portal_resend_invite(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.portal_resend_invite(text, text) TO authenticated;
