-- ============================================================================
-- Eagle OS — Portal do Cliente: Melhoria 8 (Financeiro: Contratos, NFS-e e Gateway)
-- Prefixo: 202612090301_
-- Idempotente. Altera apenas objetos portal_* e bucket portal-brand-files.
-- ============================================================================

-- 1. Metadados de arquivo real nos contratos (bucket portal-brand-files)
ALTER TABLE public.portal_contracts
  ADD COLUMN IF NOT EXISTS file_name text,
  ADD COLUMN IF NOT EXISTS mime_type text,
  ADD COLUMN IF NOT EXISTS storage_path text;

-- 2. Metadados de provedor de pagamento agnóstico na fatura
ALTER TABLE public.portal_invoices
  ADD COLUMN IF NOT EXISTS payment_gateway jsonb;

-- 3. Atualiza trigger de proteção financeira para impedir alteração de payment_gateway pelo cliente
CREATE OR REPLACE FUNCTION public.portal_guard_invoice_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF public.portal_is_system_admin() THEN
    RETURN NEW;
  END IF;

  IF OLD.status = 'paid' THEN
    RAISE EXCEPTION 'Faturas pagas não podem ser alteradas pelo cliente.';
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

-- 4. Permitir XML (NFS-e) no bucket privado portal-brand-files
UPDATE storage.buckets
SET allowed_mime_types = (
  SELECT ARRAY(
    SELECT DISTINCT m
    FROM unnest(
      coalesce(allowed_mime_types, ARRAY[]::text[]) || ARRAY['application/xml', 'text/xml']
    ) AS m
  )
)
WHERE id = 'portal-brand-files';

-- 5. Permitir subpastas 'contracts' e 'fiscal-notes' na política de upload do Storage
DROP POLICY IF EXISTS portal_storage_insert ON storage.objects;
CREATE POLICY portal_storage_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id IN ('portal-brand-files', 'portal-deliverable-media')
    AND split_part(name, '/', 1) = 'brands'
    AND split_part(name, '/', 3) IN ('files', 'deliverables', 'attachments', 'receipts', 'contracts', 'fiscal-notes')
    AND (
      public.portal_is_system_admin()
      OR (
        public.portal_is_brand_member(split_part(name, '/', 2))
        AND public.portal_brand_role(split_part(name, '/', 2)) IN ('admin', 'approver', 'financial')
      )
    )
  );
