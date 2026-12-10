-- ============================================================================
-- Eagle OS — Portal do Cliente: Correções Críticas de Pagamentos
-- Prefixo: 202612091001_
-- Idempotente. Altera apenas objetos portal_*.
-- ============================================================================

-- 1. Evolução de portal_invoices: estados refunded/disputed, needs_review e paid_at timestamptz
ALTER TABLE public.portal_invoices
  ADD COLUMN IF NOT EXISTS needs_review boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS review_reason text;

ALTER TABLE public.portal_invoices
  DROP CONSTRAINT IF EXISTS portal_invoices_status_check;

ALTER TABLE public.portal_invoices
  ADD CONSTRAINT portal_invoices_status_check
  CHECK (status IN ('open', 'upcoming', 'overdue', 'awaiting_confirmation', 'paid', 'refunded', 'disputed'));

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'portal_invoices'
      AND column_name = 'paid_at'
      AND data_type = 'text'
  ) THEN
    ALTER TABLE public.portal_invoices
      ALTER COLUMN paid_at TYPE timestamptz
      USING CASE
        WHEN paid_at IS NULL OR btrim(paid_at) = '' THEN NULL
        WHEN paid_at ~ '^\d{4}-\d{2}-\d{2}$' THEN (paid_at || ' 12:00:00 America/Sao_Paulo')::timestamptz
        ELSE paid_at::timestamptz
      END;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_portal_invoices_gateway_external_id
  ON public.portal_invoices ((payment_gateway ->> 'externalId'))
  WHERE payment_gateway IS NOT NULL;

-- 2. Idempotência atômica de webhooks em portal_payment_events
ALTER TABLE public.portal_payment_events
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'processing',
  ADD COLUMN IF NOT EXISTS last_error text,
  ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS received_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.portal_payment_events
  DROP CONSTRAINT IF EXISTS portal_payment_events_status_check;

ALTER TABLE public.portal_payment_events
  ADD CONSTRAINT portal_payment_events_status_check
  CHECK (status IN ('processing', 'processed', 'failed'));

ALTER TABLE public.portal_payment_events
  ALTER COLUMN processed_at DROP NOT NULL,
  ALTER COLUMN processed_at DROP DEFAULT;

UPDATE public.portal_payment_events
SET status = 'processed'
WHERE processed_at IS NOT NULL
  AND status = 'processing';

-- 3. Corrigir portal_guard_invoice_update para permitir service_role e proteger novos campos
CREATE OR REPLACE FUNCTION public.portal_guard_invoice_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF coalesce(current_setting('portal.payment_rpc_bypass', true), '') = 'on'
     OR auth.role() = 'service_role'
     OR coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'service_role'
     OR public.portal_is_system_admin()
  THEN
    RETURN NEW;
  END IF;

  IF OLD.status IN ('paid', 'refunded', 'disputed') THEN
    RAISE EXCEPTION 'Faturas liquidadas, estornadas ou em disputa não podem ser alteradas pelo cliente.';
  END IF;

  IF NEW.number IS DISTINCT FROM OLD.number
    OR NEW.project_name IS DISTINCT FROM OLD.project_name
    OR NEW.period IS DISTINCT FROM OLD.period
    OR NEW.period_label IS DISTINCT FROM OLD.period_label
    OR NEW.description IS DISTINCT FROM OLD.description
    OR NEW.installment_label IS DISTINCT FROM OLD.installment_label
    OR NEW.amount IS DISTINCT FROM OLD.amount
    OR NEW.due_date IS DISTINCT FROM OLD.due_date
    OR NEW.paid_at IS DISTINCT FROM OLD.paid_at
    OR NEW.payment_methods IS DISTINCT FROM OLD.payment_methods
    OR NEW.fiscal_note IS DISTINCT FROM OLD.fiscal_note
    OR NEW.payment_gateway IS DISTINCT FROM OLD.payment_gateway
    OR NEW.needs_review IS DISTINCT FROM OLD.needs_review
    OR NEW.review_reason IS DISTINCT FROM OLD.review_reason
  THEN
    RAISE EXCEPTION 'Apenas a agência pode editar valores, vencimentos, cobranças ou notas fiscais da fatura.';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'awaiting_confirmation' THEN
    RAISE EXCEPTION 'Cliente só pode sinalizar pagamento informado (awaiting_confirmation), nunca marcar como paga.';
  END IF;

  IF NEW.receipt IS NOT NULL AND coalesce((NEW.receipt ->> 'verified')::boolean, false) = true THEN
    RAISE EXCEPTION 'Apenas a agência pode marcar comprovante como verificado.';
  END IF;

  RETURN NEW;
END;
$$;

-- 4. RPCs SECURITY DEFINER exclusivas para service_role

-- 4a. Claim atômico de evento de webhook (insere antes; permite retry se falhou)
CREATE OR REPLACE FUNCTION public.portal_payment_claim_event(
  p_provider text,
  p_event_id text,
  p_event_type text,
  p_external_id text DEFAULT NULL,
  p_invoice_id text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_inserted text;
  v_existing record;
BEGIN
  INSERT INTO public.portal_payment_events (
    provider,
    event_id,
    event_type,
    external_id,
    invoice_id,
    status,
    processed_at,
    attempts,
    received_at
  )
  VALUES (
    p_provider,
    p_event_id,
    p_event_type,
    p_external_id,
    p_invoice_id,
    'processing',
    NULL,
    1,
    now()
  )
  ON CONFLICT (provider, event_id) DO NOTHING
  RETURNING event_id INTO v_inserted;

  IF v_inserted IS NOT NULL THEN
    RETURN 'claimed';
  END IF;

  SELECT status, received_at
  INTO v_existing
  FROM public.portal_payment_events
  WHERE provider = p_provider
    AND event_id = p_event_id
  FOR UPDATE;

  IF v_existing.status = 'processed' THEN
    RETURN 'already_processed';
  END IF;

  IF v_existing.status = 'failed'
     OR (v_existing.status = 'processing' AND v_existing.received_at < now() - interval '5 minutes')
  THEN
    UPDATE public.portal_payment_events
    SET
      status = 'processing',
      attempts = attempts + 1,
      last_error = NULL,
      received_at = now(),
      processed_at = NULL,
      event_type = coalesce(NULLIF(btrim(p_event_type), ''), event_type),
      external_id = coalesce(NULLIF(btrim(p_external_id), ''), external_id),
      invoice_id = coalesce(NULLIF(btrim(p_invoice_id), ''), invoice_id)
    WHERE provider = p_provider
      AND event_id = p_event_id;

    RETURN 'claimed';
  END IF;

  RETURN 'in_progress';
END;
$$;

-- 4b. Marca evento como falho para permitir reprocessamento pelo provedor (5xx)
CREATE OR REPLACE FUNCTION public.portal_payment_fail_event(
  p_provider text,
  p_event_id text,
  p_error text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  UPDATE public.portal_payment_events
  SET
    status = 'failed',
    last_error = left(coalesce(p_error, 'unknown_error'), 1000),
    processed_at = NULL
  WHERE provider = p_provider
    AND event_id = p_event_id
    AND status <> 'processed';
END;
$$;

-- 4c. Anexa cobrança gerada à fatura (chamada por payments-create-charge)
CREATE OR REPLACE FUNCTION public.portal_payment_attach_charge(
  p_invoice_id text,
  p_payment_methods jsonb,
  p_payment_gateway jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_inv public.portal_invoices%ROWTYPE;
  v_next_methods jsonb;
BEGIN
  SELECT *
  INTO v_inv
  FROM public.portal_invoices
  WHERE id = p_invoice_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Fatura % não encontrada.', p_invoice_id;
  END IF;

  IF v_inv.status IN ('paid', 'refunded', 'disputed') THEN
    RAISE EXCEPTION 'Fatura % no status % não aceita nova cobrança.', p_invoice_id, v_inv.status;
  END IF;

  v_next_methods := coalesce(v_inv.payment_methods, '{}'::jsonb) || coalesce(p_payment_methods, '{}'::jsonb);

  PERFORM set_config('portal.payment_rpc_bypass', 'on', true);
  UPDATE public.portal_invoices
  SET
    payment_methods = v_next_methods,
    payment_gateway = p_payment_gateway
  WHERE id = v_inv.id;
  PERFORM set_config('portal.payment_rpc_bypass', 'off', true);

  RETURN jsonb_build_object(
    'ok', true,
    'invoice_id', v_inv.id,
    'status', v_inv.status
  );
END;
$$;

-- 4d. Aplica evento de webhook na fatura e marca evento como processado atomicamente
CREATE OR REPLACE FUNCTION public.portal_payment_apply_event(
  p_provider text,
  p_event_id text,
  p_invoice_id text DEFAULT NULL,
  p_external_id text DEFAULT NULL,
  p_event_type text DEFAULT 'charge.updated',
  p_target_status text DEFAULT NULL,
  p_paid_at timestamptz DEFAULT NULL,
  p_paid_amount numeric DEFAULT NULL,
  p_paid_currency text DEFAULT NULL,
  p_raw_status text DEFAULT NULL,
  p_needs_review boolean DEFAULT false,
  p_review_reason text DEFAULT NULL,
  p_gateway_patch jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_inv public.portal_invoices%ROWTYPE;
  v_found boolean := false;
  v_final_status text;
  v_final_paid_at timestamptz;
  v_final_needs_review boolean;
  v_final_review_reason text;
  v_next_gateway jsonb;
  v_now timestamptz := now();
BEGIN
  IF NULLIF(btrim(p_invoice_id), '') IS NOT NULL THEN
    SELECT *
    INTO v_inv
    FROM public.portal_invoices
    WHERE id = p_invoice_id
    FOR UPDATE;
    v_found := FOUND;
  END IF;

  IF NOT v_found AND NULLIF(btrim(p_external_id), '') IS NOT NULL THEN
    SELECT *
    INTO v_inv
    FROM public.portal_invoices
    WHERE payment_gateway ->> 'externalId' = p_external_id
    ORDER BY updated_at DESC
    LIMIT 1
    FOR UPDATE;
    v_found := FOUND;
  END IF;

  IF v_found THEN
    v_final_status := v_inv.status;
    v_final_paid_at := v_inv.paid_at;
    v_final_needs_review := v_inv.needs_review;
    v_final_review_reason := v_inv.review_reason;

    IF p_needs_review THEN
      v_final_needs_review := true;
      v_final_review_reason := coalesce(NULLIF(btrim(p_review_reason), ''), 'Divergência entre valor/moeda pago e fatura.');
    ELSE
      IF p_target_status IN ('refunded', 'disputed') THEN
        v_final_status := p_target_status;
      ELSIF v_inv.status IN ('paid', 'refunded', 'disputed') THEN
        -- Nunca regredir fatura já paga, estornada ou em disputa
        v_final_status := v_inv.status;
      ELSIF p_target_status = 'paid' THEN
        v_final_status := 'paid';
        v_final_paid_at := coalesce(p_paid_at, v_inv.paid_at, v_now);
        v_final_needs_review := false;
        v_final_review_reason := NULL;
      ELSIF p_target_status = 'overdue' THEN
        IF v_inv.status IN ('open', 'upcoming') THEN
          v_final_status := 'overdue';
        END IF;
      ELSIF p_target_status = 'awaiting_confirmation' THEN
        IF v_inv.status IN ('open', 'upcoming', 'overdue') THEN
          v_final_status := 'awaiting_confirmation';
        END IF;
      -- Eventos updated/cancelled/expired nunca rebaixam overdue/upcoming/awaiting_confirmation
      END IF;
    END IF;

    v_next_gateway :=
      coalesce(v_inv.payment_gateway, '{}'::jsonb)
      || coalesce(p_gateway_patch, '{}'::jsonb)
      || jsonb_build_object(
           'provider', p_provider,
           'status', coalesce(NULLIF(btrim(p_raw_status), ''), p_target_status, v_inv.payment_gateway ->> 'status'),
           'lastEventId', p_event_id,
           'updatedAt', to_char(v_now AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
         );

    IF NULLIF(btrim(p_external_id), '') IS NOT NULL THEN
      v_next_gateway := v_next_gateway || jsonb_build_object('externalId', p_external_id);
    END IF;

    IF p_paid_amount IS NOT NULL THEN
      v_next_gateway := v_next_gateway || jsonb_build_object('paidAmount', p_paid_amount);
    END IF;

    IF NULLIF(btrim(p_paid_currency), '') IS NOT NULL THEN
      v_next_gateway := v_next_gateway || jsonb_build_object('paidCurrency', upper(btrim(p_paid_currency)));
    END IF;

    PERFORM set_config('portal.payment_rpc_bypass', 'on', true);
    UPDATE public.portal_invoices
    SET
      status = v_final_status,
      paid_at = v_final_paid_at,
      needs_review = v_final_needs_review,
      review_reason = v_final_review_reason,
      payment_gateway = v_next_gateway
    WHERE id = v_inv.id;
    PERFORM set_config('portal.payment_rpc_bypass', 'off', true);
  END IF;

  UPDATE public.portal_payment_events
  SET
    status = 'processed',
    processed_at = v_now,
    last_error = NULL,
    event_type = coalesce(NULLIF(btrim(p_event_type), ''), event_type),
    external_id = coalesce(NULLIF(btrim(p_external_id), ''), external_id),
    invoice_id = coalesce(v_inv.id, NULLIF(btrim(p_invoice_id), ''), invoice_id)
  WHERE provider = p_provider
    AND event_id = p_event_id;

  RETURN jsonb_build_object(
    'ok', true,
    'found', v_found,
    'invoice_id', v_inv.id,
    'invoice_status', v_final_status,
    'needs_review', coalesce(v_final_needs_review, false)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.portal_payment_claim_event(text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.portal_payment_claim_event(text, text, text, text, text) TO service_role;

REVOKE ALL ON FUNCTION public.portal_payment_fail_event(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.portal_payment_fail_event(text, text, text) TO service_role;

REVOKE ALL ON FUNCTION public.portal_payment_attach_charge(text, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.portal_payment_attach_charge(text, jsonb, jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.portal_payment_apply_event(text, text, text, text, text, text, timestamptz, numeric, text, text, boolean, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.portal_payment_apply_event(text, text, text, text, text, text, timestamptz, numeric, text, text, boolean, text, jsonb) TO service_role;
