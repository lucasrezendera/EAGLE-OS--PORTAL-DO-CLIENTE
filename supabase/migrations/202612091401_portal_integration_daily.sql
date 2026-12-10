-- ============================================================================
-- Eagle OS — Portal do Cliente: Histórico Diário, Mídias e Progresso de Backfill
-- Prefixo: 202612091401_
-- Idempotente. Altera apenas objetos portal_*.
-- ============================================================================

-- 1. Estado de backfill resumível em portal_integrations
ALTER TABLE public.portal_integrations
  ADD COLUMN IF NOT EXISTS backfill_state jsonb NOT NULL DEFAULT '{}'::jsonb;

-- 2. Série diária por marca/provedor/métrica/data (valor ausente = NULL)
CREATE TABLE IF NOT EXISTS public.portal_integration_daily (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id text NOT NULL REFERENCES public.portal_brands(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('google_ads', 'ga4', 'meta_ads', 'instagram')),
  metric text NOT NULL,
  date date NOT NULL,
  value numeric,
  breakdown_key text,
  synced_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE NULLS NOT DISTINCT (brand_id, provider, metric, date, breakdown_key)
);

CREATE INDEX IF NOT EXISTS idx_portal_integration_daily_lookup
  ON public.portal_integration_daily (brand_id, provider, date DESC);

DROP TRIGGER IF EXISTS trg_portal_integration_daily_updated ON public.portal_integration_daily;
CREATE TRIGGER trg_portal_integration_daily_updated
  BEFORE UPDATE ON public.portal_integration_daily
  FOR EACH ROW EXECUTE FUNCTION public.portal_set_updated_at();

ALTER TABLE public.portal_integration_daily ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.portal_integration_daily FROM anon, authenticated, PUBLIC;
GRANT ALL ON public.portal_integration_daily TO service_role;
GRANT SELECT ON public.portal_integration_daily TO authenticated;

DROP POLICY IF EXISTS portal_integration_daily_select ON public.portal_integration_daily;
CREATE POLICY portal_integration_daily_select ON public.portal_integration_daily
  FOR SELECT TO authenticated
  USING (
    public.portal_is_brand_member(brand_id)
    OR public.portal_is_system_admin()
  );

DROP POLICY IF EXISTS portal_integration_daily_require_mfa ON public.portal_integration_daily;
CREATE POLICY portal_integration_daily_require_mfa ON public.portal_integration_daily
  AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (public.portal_mfa_ok())
  WITH CHECK (public.portal_mfa_ok());

-- 3. Mídias (posts e reels com métricas lifetime)
CREATE TABLE IF NOT EXISTS public.portal_integration_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id text NOT NULL REFERENCES public.portal_brands(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('meta_ads', 'instagram')),
  media_id text NOT NULL,
  media_type text NOT NULL DEFAULT 'POST',
  published_at timestamptz,
  caption text,
  permalink text,
  thumbnail_url text,
  metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
  synced_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (brand_id, provider, media_id)
);

CREATE INDEX IF NOT EXISTS idx_portal_integration_media_lookup
  ON public.portal_integration_media (brand_id, provider, published_at DESC);

DROP TRIGGER IF EXISTS trg_portal_integration_media_updated ON public.portal_integration_media;
CREATE TRIGGER trg_portal_integration_media_updated
  BEFORE UPDATE ON public.portal_integration_media
  FOR EACH ROW EXECUTE FUNCTION public.portal_set_updated_at();

ALTER TABLE public.portal_integration_media ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.portal_integration_media FROM anon, authenticated, PUBLIC;
GRANT ALL ON public.portal_integration_media TO service_role;
GRANT SELECT ON public.portal_integration_media TO authenticated;

DROP POLICY IF EXISTS portal_integration_media_select ON public.portal_integration_media;
CREATE POLICY portal_integration_media_select ON public.portal_integration_media
  FOR SELECT TO authenticated
  USING (
    public.portal_is_brand_member(brand_id)
    OR public.portal_is_system_admin()
  );

DROP POLICY IF EXISTS portal_integration_media_require_mfa ON public.portal_integration_media;
CREATE POLICY portal_integration_media_require_mfa ON public.portal_integration_media
  AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (public.portal_mfa_ok())
  WITH CHECK (public.portal_mfa_ok());
