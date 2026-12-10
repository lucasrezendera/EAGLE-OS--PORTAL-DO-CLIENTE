-- ============================================================================
-- Eagle OS — Portal do Cliente: Melhoria 8 (Pagamentos Online: Config & Idempotência)
-- Prefixo: 202612090701_
-- Idempotente. Altera apenas objetos portal_*.
-- NÃO armazena segredos no banco (chaves/tokens ficam apenas em env vars das Edge Functions).
-- ============================================================================

-- 1. Configuração não-sensível de gateway por marca (opcional; fallback para env PAYMENTS_PROVIDER)
CREATE TABLE IF NOT EXISTS public.portal_payment_configs (
  brand_id text PRIMARY KEY REFERENCES public.portal_brands(id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'manual' CHECK (provider IN ('manual', 'asaas', 'mercadopago', 'stripe', 'pagarme')),
  enabled boolean NOT NULL DEFAULT false,
  environment text NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox', 'production')),
  allowed_methods text[] NOT NULL DEFAULT ARRAY['pix', 'boleto']::text[],
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_portal_payment_configs_updated ON public.portal_payment_configs;
CREATE TRIGGER trg_portal_payment_configs_updated
  BEFORE UPDATE ON public.portal_payment_configs
  FOR EACH ROW EXECUTE FUNCTION public.portal_set_updated_at();

ALTER TABLE public.portal_payment_configs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.portal_payment_configs FROM anon, PUBLIC;
GRANT SELECT ON public.portal_payment_configs TO authenticated;

DROP POLICY IF EXISTS portal_payment_configs_select ON public.portal_payment_configs;
CREATE POLICY portal_payment_configs_select ON public.portal_payment_configs
  FOR SELECT TO authenticated
  USING (public.portal_can_view_financial(brand_id));

DROP POLICY IF EXISTS portal_payment_configs_insert ON public.portal_payment_configs;
CREATE POLICY portal_payment_configs_insert ON public.portal_payment_configs
  FOR INSERT TO authenticated
  WITH CHECK (public.portal_is_system_admin());

DROP POLICY IF EXISTS portal_payment_configs_update ON public.portal_payment_configs;
CREATE POLICY portal_payment_configs_update ON public.portal_payment_configs
  FOR UPDATE TO authenticated
  USING (public.portal_is_system_admin())
  WITH CHECK (public.portal_is_system_admin());

DROP POLICY IF EXISTS portal_payment_configs_delete ON public.portal_payment_configs;
CREATE POLICY portal_payment_configs_delete ON public.portal_payment_configs
  FOR DELETE TO authenticated
  USING (public.portal_is_system_admin());

-- 2. Tabela de idempotência de eventos de webhook (exclusiva do service_role)
CREATE TABLE IF NOT EXISTS public.portal_payment_events (
  provider text NOT NULL CHECK (provider IN ('asaas', 'mercadopago', 'stripe', 'pagarme')),
  event_id text NOT NULL CHECK (length(trim(event_id)) > 0),
  event_type text NOT NULL,
  external_id text,
  invoice_id text REFERENCES public.portal_invoices(id) ON DELETE SET NULL,
  processed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, event_id)
);

CREATE INDEX IF NOT EXISTS idx_portal_payment_events_invoice ON public.portal_payment_events (invoice_id)
  WHERE invoice_id IS NOT NULL;

ALTER TABLE public.portal_payment_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.portal_payment_events FROM anon, authenticated, PUBLIC;
