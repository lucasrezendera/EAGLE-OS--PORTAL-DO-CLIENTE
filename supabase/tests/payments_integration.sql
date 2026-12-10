-- ============================================================================
-- Testes de integração SQL — Pagamentos (Portal do Cliente)
-- Executa inteiramente dentro de BEGIN / ROLLBACK sem alterar dados reais.
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_user_id uuid := '00000000-0000-0000-0000-000000009901';
  v_brand_id text := 'brand_sql_test_9901';
  v_inv_paid text := 'inv_sql_test_paid_9901';
  v_inv_rev text := 'inv_sql_test_rev_9901';
  v_inv_over text := 'inv_sql_test_over_9901';
  v_claim text;
  v_res jsonb;
  v_status text;
  v_paid_at timestamptz;
  v_needs_review boolean;
  v_ev_status text;
  v_attempts integer;
  v_blocked boolean := false;
BEGIN
  -- 0. Seed descartável dentro da transação
  INSERT INTO auth.users (id, email)
  VALUES (v_user_id, 'sqltest9901@example.com')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.portal_brands (id, owner_id, name, cnpj)
  VALUES (v_brand_id, v_user_id, 'Marca Teste SQL', '11222333000181')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.portal_invoices (id, brand_id, number, amount, due_date, status)
  VALUES
    (v_inv_paid, v_brand_id, 'FAT-SQL-01', 250.00, '2026-12-20', 'open'),
    (v_inv_rev,  v_brand_id, 'FAT-SQL-02', 300.00, '2026-12-20', 'open'),
    (v_inv_over, v_brand_id, 'FAT-SQL-03', 400.00, '2026-12-01', 'overdue');

  -- 1. Anexar cobrança via RPC SECURITY DEFINER
  v_res := public.portal_payment_attach_charge(
    v_inv_paid,
    '{"pixCode":"000201SQLTEST"}'::jsonb,
    '{"provider":"stripe","externalId":"cs_sql_1","method":"pix","status":"open","amount":250,"currency":"BRL","idempotencyKey":"portal-inv-stripe-pix"}'::jsonb
  );
  IF coalesce((v_res ->> 'ok')::boolean, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Falha ao anexar cobrança: %', v_res;
  END IF;

  -- 2. Claim atômico + pagamento -> fatura vira paid com paid_at timestamptz
  v_claim := public.portal_payment_claim_event('stripe', 'evt_sql_paid_1', 'charge.paid', 'cs_sql_1', v_inv_paid);
  IF v_claim <> 'claimed' THEN
    RAISE EXCEPTION 'Esperado claimed, obtido %', v_claim;
  END IF;

  v_res := public.portal_payment_apply_event(
    'stripe', 'evt_sql_paid_1', NULL, 'cs_sql_1', 'charge.paid',
    'paid', '2026-12-09T15:00:00Z'::timestamptz, 250.00, 'BRL', 'paid', false, NULL, '{}'::jsonb
  );

  SELECT status, paid_at INTO v_status, v_paid_at FROM public.portal_invoices WHERE id = v_inv_paid;
  IF v_status <> 'paid' OR v_paid_at IS NULL THEN
    RAISE EXCEPTION 'Fatura deveria estar paid com paid_at preenchido (status=%, paid_at=%)', v_status, v_paid_at;
  END IF;

  -- 3. Replay idempotente retorna already_processed
  v_claim := public.portal_payment_claim_event('stripe', 'evt_sql_paid_1', 'charge.paid', 'cs_sql_1', v_inv_paid);
  IF v_claim <> 'already_processed' THEN
    RAISE EXCEPTION 'Replay idempotente deveria retornar already_processed, obtido %', v_claim;
  END IF;

  -- 4. Divergência de valor -> needs_review = true e NÃO marca como paid
  v_claim := public.portal_payment_claim_event('asaas', 'evt_sql_div_1', 'charge.paid', 'pay_sql_div', v_inv_rev);
  v_res := public.portal_payment_apply_event(
    'asaas', 'evt_sql_div_1', v_inv_rev, 'pay_sql_div', 'charge.paid',
    'paid', now(), 199.00, 'BRL', 'RECEIVED', true, 'Divergência de valor', '{}'::jsonb
  );

  SELECT status, needs_review INTO v_status, v_needs_review FROM public.portal_invoices WHERE id = v_inv_rev;
  IF v_status = 'paid' OR v_needs_review IS NOT TRUE THEN
    RAISE EXCEPTION 'Divergência deveria marcar needs_review=true sem pagar (status=%, needs_review=%)', v_status, v_needs_review;
  END IF;

  -- 5. Falha deixa evento reprocessável
  v_claim := public.portal_payment_claim_event('mercadopago', 'evt_sql_fail_1', 'charge.updated', '999', v_inv_over);
  IF v_claim <> 'claimed' THEN
    RAISE EXCEPTION 'Primeiro claim deveria ser claimed, obtido %', v_claim;
  END IF;
  PERFORM public.portal_payment_fail_event('mercadopago', 'evt_sql_fail_1', 'Timeout na API do provedor');

  SELECT status, attempts INTO v_ev_status, v_attempts
  FROM public.portal_payment_events
  WHERE provider = 'mercadopago' AND event_id = 'evt_sql_fail_1';
  IF v_ev_status <> 'failed' OR v_attempts <> 1 THEN
    RAISE EXCEPTION 'Evento deveria estar failed com 1 tentativa (status=%, attempts=%)', v_ev_status, v_attempts;
  END IF;

  v_claim := public.portal_payment_claim_event('mercadopago', 'evt_sql_fail_1', 'charge.updated', '999', v_inv_over);
  IF v_claim <> 'claimed' THEN
    RAISE EXCEPTION 'Reprocessamento após falha deveria retornar claimed, obtido %', v_claim;
  END IF;

  -- 6. Refund em fatura paga vira refunded (nunca reabre como open)
  v_claim := public.portal_payment_claim_event('stripe', 'evt_sql_ref_1', 'charge.refunded', 'cs_sql_1', v_inv_paid);
  v_res := public.portal_payment_apply_event(
    'stripe', 'evt_sql_ref_1', v_inv_paid, 'cs_sql_1', 'charge.refunded',
    'refunded', NULL, 250.00, 'BRL', 'refunded', false, NULL, '{}'::jsonb
  );
  SELECT status INTO v_status FROM public.portal_invoices WHERE id = v_inv_paid;
  IF v_status <> 'refunded' THEN
    RAISE EXCEPTION 'Estorno deveria mover fatura paga para refunded, obtido %', v_status;
  END IF;

  -- 7. Eventos cancelled/expired/updated NUNCA rebaixam overdue
  v_claim := public.portal_payment_claim_event('stripe', 'evt_sql_exp_1', 'charge.cancelled', 'cs_sql_over', v_inv_over);
  v_res := public.portal_payment_apply_event(
    'stripe', 'evt_sql_exp_1', v_inv_over, 'cs_sql_over', 'charge.cancelled',
    'open', NULL, NULL, 'BRL', 'expired', false, NULL, '{}'::jsonb
  );
  SELECT status INTO v_status FROM public.portal_invoices WHERE id = v_inv_over;
  IF v_status <> 'overdue' THEN
    RAISE EXCEPTION 'Evento expired não pode rebaixar fatura overdue (obtido %)', v_status;
  END IF;

  -- 8. Usuário comum continua bloqueado pelo trigger portal_guard_invoice_update
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_user_id, 'role', 'authenticated')::text, true);
  BEGIN
    UPDATE public.portal_invoices SET status = 'paid' WHERE id = v_inv_over;
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;

  IF NOT v_blocked THEN
    RAISE EXCEPTION 'Usuário comum conseguiu marcar fatura como paid!';
  END IF;

  RAISE NOTICE 'TODOS OS TESTES SQL DE PAGAMENTOS PASSARAM COM SUCESSO.';
END $$;

ROLLBACK;
