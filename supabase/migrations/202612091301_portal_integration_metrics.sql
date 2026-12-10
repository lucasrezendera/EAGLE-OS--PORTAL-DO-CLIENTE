-- ============================================================================
-- Eagle OS — Portal do Cliente: Métricas estruturadas por integração/período
-- Prefixo: 202612091301_
-- Idempotente. Altera apenas objetos portal_*.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.portal_integration_metrics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id text NOT NULL REFERENCES public.portal_brands(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('google_ads', 'ga4', 'meta_ads', 'instagram')),
  period_start date NOT NULL,
  period_end date NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  synced_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (brand_id, provider, period_start, period_end)
);

CREATE INDEX IF NOT EXISTS idx_portal_integration_metrics_lookup
  ON public.portal_integration_metrics (brand_id, provider, period_end DESC);

DROP TRIGGER IF EXISTS trg_portal_integration_metrics_updated ON public.portal_integration_metrics;
CREATE TRIGGER trg_portal_integration_metrics_updated
  BEFORE UPDATE ON public.portal_integration_metrics
  FOR EACH ROW EXECUTE FUNCTION public.portal_set_updated_at();

ALTER TABLE public.portal_integration_metrics ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.portal_integration_metrics FROM anon, authenticated, PUBLIC;
GRANT ALL ON public.portal_integration_metrics TO service_role;
GRANT SELECT ON public.portal_integration_metrics TO authenticated;

DROP POLICY IF EXISTS portal_integration_metrics_select ON public.portal_integration_metrics;
CREATE POLICY portal_integration_metrics_select ON public.portal_integration_metrics
  FOR SELECT TO authenticated
  USING (
    public.portal_is_brand_member(brand_id)
    OR public.portal_is_system_admin()
  );

DROP POLICY IF EXISTS portal_integration_metrics_require_mfa ON public.portal_integration_metrics;
CREATE POLICY portal_integration_metrics_require_mfa ON public.portal_integration_metrics
  AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (public.portal_mfa_ok())
  WITH CHECK (public.portal_mfa_ok());
