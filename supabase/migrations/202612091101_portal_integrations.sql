-- ============================================================================
-- Eagle OS — Portal do Cliente: Conectores Nativos de Integrações (Resultados)
-- Prefixo: 202612091101_
-- Idempotente. Altera apenas objetos portal_*.
-- Tokens OAuth e chaves ficam exclusivamente no supabase_vault, sem AES na aplicação.
-- ============================================================================

-- 1. Tabela principal de integrações por marca e provedor
CREATE TABLE IF NOT EXISTS public.portal_integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id text NOT NULL REFERENCES public.portal_brands(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('google_ads', 'ga4', 'meta_ads', 'instagram')),
  status text NOT NULL DEFAULT 'connected' CHECK (status IN ('pending_account', 'connected', 'expired', 'error', 'revoked')),
  account_ref jsonb NOT NULL DEFAULT '{}'::jsonb,
  scopes text[] NOT NULL DEFAULT ARRAY[]::text[],
  secret_id uuid,
  token_expires_at timestamptz,
  last_synced_at timestamptz,
  last_error text,
  connected_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (brand_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_portal_integrations_brand
  ON public.portal_integrations (brand_id);

DROP TRIGGER IF EXISTS trg_portal_integrations_updated ON public.portal_integrations;
CREATE TRIGGER trg_portal_integrations_updated
  BEFORE UPDATE ON public.portal_integrations
  FOR EACH ROW EXECUTE FUNCTION public.portal_set_updated_at();

-- 2. Tabela de states OAuth de uso único (PKCE + nonce hash)
CREATE TABLE IF NOT EXISTS public.portal_integration_oauth_states (
  state_hash text PRIMARY KEY,
  brand_id text NOT NULL REFERENCES public.portal_brands(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('google_ads', 'ga4', 'meta_ads', 'instagram')),
  code_verifier text NOT NULL,
  return_to text NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '10 minutes'),
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_portal_integration_oauth_states_expires
  ON public.portal_integration_oauth_states (expires_at);

-- 3. RLS, privilégios por coluna e política RESTRICTIVE de MFA
ALTER TABLE public.portal_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_integration_oauth_states ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.portal_integrations FROM anon, authenticated, PUBLIC;
REVOKE ALL ON public.portal_integration_oauth_states FROM anon, authenticated, PUBLIC;

GRANT ALL ON public.portal_integrations TO service_role;
GRANT ALL ON public.portal_integration_oauth_states TO service_role;

-- Privilégio por coluna para authenticated (secret_id, scopes e connected_by NUNCA são expostos)
GRANT SELECT (
  id,
  brand_id,
  provider,
  status,
  account_ref,
  token_expires_at,
  last_synced_at,
  last_error,
  created_at,
  updated_at
) ON public.portal_integrations TO authenticated;

DROP POLICY IF EXISTS portal_integrations_select ON public.portal_integrations;
CREATE POLICY portal_integrations_select ON public.portal_integrations
  FOR SELECT TO authenticated
  USING (
    public.portal_is_brand_member(brand_id)
    OR public.portal_is_system_admin()
  );

DROP POLICY IF EXISTS portal_integrations_require_mfa ON public.portal_integrations;
CREATE POLICY portal_integrations_require_mfa ON public.portal_integrations
  AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (public.portal_mfa_ok())
  WITH CHECK (public.portal_mfa_ok());

-- 4. View pública com security_invoker = true (sem secret_id, scopes ou connected_by)
CREATE OR REPLACE VIEW public.portal_integrations_public
WITH (security_invoker = true) AS
SELECT
  id,
  brand_id,
  provider,
  status,
  account_ref,
  token_expires_at,
  last_synced_at,
  last_error,
  created_at,
  updated_at
FROM public.portal_integrations;

REVOKE ALL ON public.portal_integrations_public FROM anon, PUBLIC;
GRANT SELECT ON public.portal_integrations_public TO authenticated, service_role;

-- 5. Funções SECURITY DEFINER para manipular segredos no supabase_vault (exclusivo service_role)
CREATE OR REPLACE FUNCTION public.portal_integration_store_secret(
  p_integration_id uuid,
  p_secret text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault
AS $$
DECLARE
  v_existing_secret_id uuid;
  v_secret_name text;
  v_new_secret_id uuid;
BEGIN
  SELECT secret_id
    INTO v_existing_secret_id
    FROM public.portal_integrations
   WHERE id = p_integration_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Integração % não encontrada', p_integration_id;
  END IF;

  v_secret_name := 'portal_integration_' || p_integration_id::text;

  IF v_existing_secret_id IS NOT NULL THEN
    PERFORM vault.update_secret(
      v_existing_secret_id,
      p_secret,
      v_secret_name,
      'Portal integration OAuth/API credentials'
    );
    RETURN v_existing_secret_id;
  END IF;

  v_new_secret_id := vault.create_secret(
    p_secret,
    v_secret_name,
    'Portal integration OAuth/API credentials'
  );

  UPDATE public.portal_integrations
     SET secret_id = v_new_secret_id
   WHERE id = p_integration_id;

  RETURN v_new_secret_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.portal_integration_read_secret(
  p_integration_id uuid
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault
AS $$
DECLARE
  v_secret text;
BEGIN
  SELECT ds.decrypted_secret
    INTO v_secret
    FROM public.portal_integrations pi
    JOIN vault.decrypted_secrets ds ON ds.id = pi.secret_id
   WHERE pi.id = p_integration_id;

  RETURN v_secret;
END;
$$;

CREATE OR REPLACE FUNCTION public.portal_integration_delete_secret(
  p_integration_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault
AS $$
DECLARE
  v_secret_id uuid;
BEGIN
  SELECT secret_id
    INTO v_secret_id
    FROM public.portal_integrations
   WHERE id = p_integration_id;

  IF v_secret_id IS NOT NULL THEN
    DELETE FROM vault.secrets WHERE id = v_secret_id;
    UPDATE public.portal_integrations
       SET secret_id = NULL
     WHERE id = p_integration_id;
  END IF;
END;
$$;

-- Trigger para apagar o segredo do Vault automaticamente ao deletar a integração
CREATE OR REPLACE FUNCTION public.portal_integration_cleanup_secret_on_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault
AS $$
BEGIN
  IF OLD.secret_id IS NOT NULL THEN
    DELETE FROM vault.secrets WHERE id = OLD.secret_id;
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_portal_integrations_delete_secret ON public.portal_integrations;
CREATE TRIGGER trg_portal_integrations_delete_secret
  BEFORE DELETE ON public.portal_integrations
  FOR EACH ROW EXECUTE FUNCTION public.portal_integration_cleanup_secret_on_delete();

-- 6. Função de limpeza de states expirados
CREATE OR REPLACE FUNCTION public.portal_integration_cleanup_expired_states()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted integer;
BEGIN
  DELETE FROM public.portal_integration_oauth_states
   WHERE expires_at < now();
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.portal_integration_store_secret(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.portal_integration_read_secret(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.portal_integration_delete_secret(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.portal_integration_cleanup_secret_on_delete() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.portal_integration_cleanup_expired_states() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.portal_integration_store_secret(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.portal_integration_read_secret(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.portal_integration_delete_secret(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.portal_integration_cleanup_expired_states() TO service_role;
