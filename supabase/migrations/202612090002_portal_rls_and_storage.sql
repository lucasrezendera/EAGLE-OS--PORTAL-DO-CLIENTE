-- ============================================================================
-- Eagle OS — Portal do Cliente: RLS, Triggers de Integridade, RPCs e Storage
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Helper Functions
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.portal_is_verified()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM auth.users u
      WHERE u.id = auth.uid()
        AND u.email_confirmed_at IS NOT NULL
    );
$$;

CREATE OR REPLACE FUNCTION public.portal_is_system_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT public.portal_is_verified()
    AND (
      coalesce((auth.jwt() -> 'app_metadata' ->> 'admin')::boolean, false)
      OR coalesce((auth.jwt() -> 'app_metadata' ->> 'agency')::boolean, false)
      OR EXISTS (
        SELECT 1
        FROM public.portal_system_admins sa
        WHERE sa.user_id = auth.uid()
          AND sa.active = true
      )
    );
$$;

CREATE OR REPLACE FUNCTION public.portal_is_brand_member(p_brand_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT public.portal_is_verified()
    AND p_brand_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.portal_brand_members m
      JOIN public.portal_brands b ON b.id = m.brand_id
      WHERE m.brand_id = p_brand_id
        AND m.user_id = auth.uid()
        AND m.status = 'active'
    );
$$;

CREATE OR REPLACE FUNCTION public.portal_brand_role(p_brand_id text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT m.role
  FROM public.portal_brand_members m
  WHERE m.brand_id = p_brand_id
    AND m.user_id = auth.uid()
    AND m.status = 'active'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.portal_is_brand_admin(p_brand_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT public.portal_is_system_admin()
    OR (
      public.portal_is_brand_member(p_brand_id)
      AND public.portal_brand_role(p_brand_id) = 'admin'
    );
$$;

CREATE OR REPLACE FUNCTION public.portal_can_approve(p_brand_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT public.portal_is_system_admin()
    OR (
      public.portal_is_brand_member(p_brand_id)
      AND public.portal_brand_role(p_brand_id) IN ('admin', 'approver')
    );
$$;

CREATE OR REPLACE FUNCTION public.portal_can_view_financial(p_brand_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT public.portal_is_system_admin()
    OR (
      public.portal_is_brand_member(p_brand_id)
      AND public.portal_brand_role(p_brand_id) IN ('admin', 'financial')
    );
$$;

-- ----------------------------------------------------------------------------
-- 2. Integrity Triggers
-- ----------------------------------------------------------------------------

-- Impede auto-cadastro como 'agency' em portal_user_profiles
CREATE OR REPLACE FUNCTION public.portal_guard_user_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.portal_is_system_admin() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.organization := 'client';
      NEW.status := 'active';
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.organization IS DISTINCT FROM OLD.organization AND NEW.organization = 'agency' THEN
        RAISE EXCEPTION 'Apenas administradores do sistema podem atribuir organização agency.';
      END IF;
      NEW.organization := OLD.organization;
      NEW.status := OLD.status;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_portal_guard_user_profile ON public.portal_user_profiles;
CREATE TRIGGER trg_portal_guard_user_profile
  BEFORE INSERT OR UPDATE ON public.portal_user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.portal_guard_user_profile();

-- Impede auto-escalação de papel ou organização 'agency' em portal_brand_members
CREATE OR REPLACE FUNCTION public.portal_guard_brand_member()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF current_setting('app.bypass_member_guard', true) = 'on' THEN
    RETURN NEW;
  END IF;

  IF NOT public.portal_is_system_admin() THEN
    IF NEW.organization = 'agency' THEN
      RAISE EXCEPTION 'Apenas administradores do sistema podem atribuir organização agency.';
    END IF;
    IF TG_OP = 'UPDATE' THEN
      IF NOT public.portal_is_brand_admin(OLD.brand_id) THEN
        IF NEW.role IS DISTINCT FROM OLD.role OR NEW.status IS DISTINCT FROM OLD.status THEN
          RAISE EXCEPTION 'Sem permissão para alterar papel ou status de membro.';
        END IF;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_portal_guard_brand_member ON public.portal_brand_members;
CREATE TRIGGER trg_portal_guard_brand_member
  BEFORE INSERT OR UPDATE ON public.portal_brand_members
  FOR EACH ROW EXECUTE FUNCTION public.portal_guard_brand_member();

-- Impede convites com organização 'agency' por não-system-admin
CREATE OR REPLACE FUNCTION public.portal_guard_invite()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.portal_is_system_admin() AND NEW.organization = 'agency' THEN
    RAISE EXCEPTION 'Apenas administradores do sistema podem convidar membros agency.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_portal_guard_invite ON public.portal_invites;
CREATE TRIGGER trg_portal_guard_invite
  BEFORE INSERT OR UPDATE ON public.portal_invites
  FOR EACH ROW EXECUTE FUNCTION public.portal_guard_invite();

-- Valida transições de status e campos em portal_deliverables por papel
CREATE OR REPLACE FUNCTION public.portal_guard_deliverable_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_role text;
BEGIN
  IF public.portal_is_system_admin() THEN
    RETURN NEW;
  END IF;

  IF OLD.status = 'published' THEN
    RAISE EXCEPTION 'Entregáveis já publicados não podem ser alterados por não-administradores.';
  END IF;

  v_role := public.portal_brand_role(OLD.brand_id);

  IF v_role IN ('viewer', 'financial') THEN
    IF NEW.status IS DISTINCT FROM OLD.status
      OR NEW.current_version IS DISTINCT FROM OLD.current_version
      OR NEW.approvers IS DISTINCT FROM OLD.approvers
      OR NEW.title IS DISTINCT FROM OLD.title
      OR NEW.objective IS DISTINCT FROM OLD.objective
      OR NEW.format IS DISTINCT FROM OLD.format
      OR NEW.channel IS DISTINCT FROM OLD.channel
      OR NEW.campaign IS DISTINCT FROM OLD.campaign
      OR NEW.review_deadline IS DISTINCT FROM OLD.review_deadline
      OR NEW.published_url IS DISTINCT FROM OLD.published_url
      OR NEW.scheduled_date IS DISTINCT FROM OLD.scheduled_date
      OR NEW.scheduled_time IS DISTINCT FROM OLD.scheduled_time
    THEN
      RAISE EXCEPTION 'Papel % só pode adicionar comentários/anotações no entregável.', v_role;
    END IF;
    RETURN NEW;
  END IF;

  IF v_role = 'approver' THEN
    IF NEW.current_version IS DISTINCT FROM OLD.current_version
      OR NEW.title IS DISTINCT FROM OLD.title
      OR NEW.objective IS DISTINCT FROM OLD.objective
      OR NEW.format IS DISTINCT FROM OLD.format
      OR NEW.channel IS DISTINCT FROM OLD.channel
      OR NEW.campaign IS DISTINCT FROM OLD.campaign
      OR NEW.review_deadline IS DISTINCT FROM OLD.review_deadline
      OR NEW.published_url IS DISTINCT FROM OLD.published_url
      OR NEW.scheduled_date IS DISTINCT FROM OLD.scheduled_date
      OR NEW.scheduled_time IS DISTINCT FROM OLD.scheduled_time
    THEN
      RAISE EXCEPTION 'Aprovadores não podem alterar metadados ou versão do entregável.';
    END IF;

    IF jsonb_array_length(NEW.approvers) < jsonb_array_length(OLD.approvers) THEN
      RAISE EXCEPTION 'Não é permitido remover aprovadores.';
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status THEN
      IF NOT (OLD.status = 'waiting_approval' AND NEW.status IN ('approved', 'adjustment_requested')) THEN
        RAISE EXCEPTION 'Transição de status inválida para aprovador (% -> %).', OLD.status, NEW.status;
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  IF v_role = 'admin' THEN
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      IF NOT (
        (OLD.status = 'in_production' AND NEW.status = 'waiting_approval')
        OR (OLD.status = 'waiting_approval' AND NEW.status IN ('approved', 'adjustment_requested', 'in_production'))
        OR (OLD.status = 'adjustment_requested' AND NEW.status IN ('waiting_approval', 'in_production'))
        OR (OLD.status = 'approved' AND NEW.status IN ('scheduled', 'published'))
        OR (OLD.status = 'scheduled' AND NEW.status IN ('published', 'approved'))
      ) THEN
        RAISE EXCEPTION 'Transição de status inválida (% -> %).', OLD.status, NEW.status;
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Sem permissão para atualizar entregável.';
END;
$$;

DROP TRIGGER IF EXISTS trg_portal_guard_deliverable_update ON public.portal_deliverables;
CREATE TRIGGER trg_portal_guard_deliverable_update
  BEFORE UPDATE ON public.portal_deliverables
  FOR EACH ROW EXECUTE FUNCTION public.portal_guard_deliverable_update();

-- Histórico imutável de decisões
CREATE OR REPLACE FUNCTION public.portal_immutable_decision()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Histórico de decisões é imutável e não pode ser alterado ou removido.';
END;
$$;

DROP TRIGGER IF EXISTS trg_portal_immutable_decision ON public.portal_deliverable_decisions;
CREATE TRIGGER trg_portal_immutable_decision
  BEFORE UPDATE OR DELETE ON public.portal_deliverable_decisions
  FOR EACH ROW EXECUTE FUNCTION public.portal_immutable_decision();

-- Proteção financeira: cliente (financial/admin) só anexa comprovante não verificado e sinaliza awaiting_confirmation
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
  THEN
    RAISE EXCEPTION 'Apenas a agência pode editar valores, vencimentos ou notas fiscais da fatura.';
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

DROP TRIGGER IF EXISTS trg_portal_guard_invoice_update ON public.portal_invoices;
CREATE TRIGGER trg_portal_guard_invoice_update
  BEFORE UPDATE ON public.portal_invoices
  FOR EACH ROW EXECUTE FUNCTION public.portal_guard_invoice_update();

-- ----------------------------------------------------------------------------
-- 3. RPCs Seguras (Criação de Marca & Aceite de Convite)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.portal_create_brand(
  p_brand_id text,
  p_name text,
  p_segment text,
  p_cnpj text,
  p_monogram text,
  p_plan_name text,
  p_account_lead jsonb,
  p_creator_name text,
  p_creator_role_label text
)
RETURNS public.portal_brands
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_brand public.portal_brands;
BEGIN
  IF NOT public.portal_is_verified() THEN
    RAISE EXCEPTION 'Confirme seu e-mail antes de criar uma marca.';
  END IF;

  INSERT INTO public.portal_brands (id, owner_id, name, segment, cnpj, monogram, plan_name, account_lead)
  VALUES (p_brand_id, v_uid, p_name, coalesce(p_segment, ''), coalesce(p_cnpj, ''), p_monogram, coalesce(p_plan_name, 'EAGLE OS'), coalesce(p_account_lead, '{}'::jsonb))
  RETURNING * INTO v_brand;

  PERFORM set_config('app.bypass_member_guard', 'on', true);
  INSERT INTO public.portal_brand_members (brand_id, user_id, name, role, role_label, organization, status)
  VALUES (p_brand_id, v_uid, p_creator_name, 'admin', coalesce(p_creator_role_label, 'Administrador'), 'client', 'active')
  ON CONFLICT (brand_id, user_id) DO NOTHING;
  PERFORM set_config('app.bypass_member_guard', 'off', true);

  RETURN v_brand;
END;
$$;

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
  v_invite public.portal_invites;
BEGIN
  IF NOT public.portal_is_verified() THEN
    RAISE EXCEPTION 'Confirme seu e-mail antes de aceitar o convite.';
  END IF;

  SELECT u.email, coalesce(u.raw_user_meta_data ->> 'full_name', split_part(u.email, '@', 1))
  INTO v_email, v_display_name
  FROM auth.users u
  WHERE u.id = v_uid;

  SELECT *
  INTO v_invite
  FROM public.portal_invites i
  WHERE i.token = p_token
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
      updated_at = now()
  WHERE id = v_invite.id;

  RETURN jsonb_build_object(
    'brandId', v_invite.brand_id,
    'role', v_invite.role,
    'organization', v_invite.organization
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Enable RLS & Policies on All portal_* Tables
-- ----------------------------------------------------------------------------

ALTER TABLE public.portal_system_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_brand_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_deliverables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_deliverable_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_deliverable_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_calendar_publications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_brand_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_notification_reads ENABLE ROW LEVEL SECURITY;

-- portal_system_admins: usuário só verifica o próprio registro; escrita bloqueada no cliente
DROP POLICY IF EXISTS portal_system_admins_select ON public.portal_system_admins;
CREATE POLICY portal_system_admins_select ON public.portal_system_admins
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- portal_user_profiles: PII isolada
DROP POLICY IF EXISTS portal_user_profiles_select ON public.portal_user_profiles;
CREATE POLICY portal_user_profiles_select ON public.portal_user_profiles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.portal_is_system_admin());

DROP POLICY IF EXISTS portal_user_profiles_insert ON public.portal_user_profiles;
CREATE POLICY portal_user_profiles_insert ON public.portal_user_profiles
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS portal_user_profiles_update ON public.portal_user_profiles;
CREATE POLICY portal_user_profiles_update ON public.portal_user_profiles
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.portal_is_system_admin())
  WITH CHECK (user_id = auth.uid() OR public.portal_is_system_admin());

-- portal_brands
DROP POLICY IF EXISTS portal_brands_select ON public.portal_brands;
CREATE POLICY portal_brands_select ON public.portal_brands
  FOR SELECT TO authenticated
  USING (public.portal_is_system_admin() OR public.portal_is_brand_member(id));

DROP POLICY IF EXISTS portal_brands_insert ON public.portal_brands;
CREATE POLICY portal_brands_insert ON public.portal_brands
  FOR INSERT TO authenticated
  WITH CHECK (public.portal_is_verified() AND owner_id = auth.uid());

DROP POLICY IF EXISTS portal_brands_update ON public.portal_brands;
CREATE POLICY portal_brands_update ON public.portal_brands
  FOR UPDATE TO authenticated
  USING (public.portal_is_brand_admin(id))
  WITH CHECK (public.portal_is_brand_admin(id));

DROP POLICY IF EXISTS portal_brands_delete ON public.portal_brands;
CREATE POLICY portal_brands_delete ON public.portal_brands
  FOR DELETE TO authenticated
  USING (public.portal_is_system_admin());

-- portal_brand_members
DROP POLICY IF EXISTS portal_brand_members_select ON public.portal_brand_members;
CREATE POLICY portal_brand_members_select ON public.portal_brand_members
  FOR SELECT TO authenticated
  USING (
    public.portal_is_system_admin()
    OR public.portal_is_brand_member(brand_id)
    OR (public.portal_is_verified() AND user_id = auth.uid() AND status = 'active')
  );

DROP POLICY IF EXISTS portal_brand_members_insert ON public.portal_brand_members;
CREATE POLICY portal_brand_members_insert ON public.portal_brand_members
  FOR INSERT TO authenticated
  WITH CHECK (public.portal_is_brand_admin(brand_id));

DROP POLICY IF EXISTS portal_brand_members_update ON public.portal_brand_members;
CREATE POLICY portal_brand_members_update ON public.portal_brand_members
  FOR UPDATE TO authenticated
  USING (public.portal_is_brand_admin(brand_id) OR (public.portal_is_brand_member(brand_id) AND user_id = auth.uid()))
  WITH CHECK (public.portal_is_brand_admin(brand_id) OR (public.portal_is_brand_member(brand_id) AND user_id = auth.uid()));

DROP POLICY IF EXISTS portal_brand_members_delete ON public.portal_brand_members;
CREATE POLICY portal_brand_members_delete ON public.portal_brand_members
  FOR DELETE TO authenticated
  USING (public.portal_is_brand_admin(brand_id));

-- portal_invites
DROP POLICY IF EXISTS portal_invites_select ON public.portal_invites;
CREATE POLICY portal_invites_select ON public.portal_invites
  FOR SELECT TO authenticated
  USING (
    public.portal_is_brand_admin(brand_id)
    OR (public.portal_is_verified() AND lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')))
  );

DROP POLICY IF EXISTS portal_invites_insert ON public.portal_invites;
CREATE POLICY portal_invites_insert ON public.portal_invites
  FOR INSERT TO authenticated
  WITH CHECK (public.portal_is_brand_admin(brand_id) AND invited_by = auth.uid());

DROP POLICY IF EXISTS portal_invites_update ON public.portal_invites;
CREATE POLICY portal_invites_update ON public.portal_invites
  FOR UPDATE TO authenticated
  USING (public.portal_is_brand_admin(brand_id))
  WITH CHECK (public.portal_is_brand_admin(brand_id));

DROP POLICY IF EXISTS portal_invites_delete ON public.portal_invites;
CREATE POLICY portal_invites_delete ON public.portal_invites
  FOR DELETE TO authenticated
  USING (public.portal_is_brand_admin(brand_id));

-- portal_projects
DROP POLICY IF EXISTS portal_projects_select ON public.portal_projects;
CREATE POLICY portal_projects_select ON public.portal_projects
  FOR SELECT TO authenticated
  USING (public.portal_is_system_admin() OR public.portal_is_brand_member(brand_id));

DROP POLICY IF EXISTS portal_projects_insert ON public.portal_projects;
CREATE POLICY portal_projects_insert ON public.portal_projects
  FOR INSERT TO authenticated
  WITH CHECK (public.portal_is_brand_admin(brand_id));

DROP POLICY IF EXISTS portal_projects_update ON public.portal_projects;
CREATE POLICY portal_projects_update ON public.portal_projects
  FOR UPDATE TO authenticated
  USING (public.portal_can_approve(brand_id))
  WITH CHECK (public.portal_can_approve(brand_id));

DROP POLICY IF EXISTS portal_projects_delete ON public.portal_projects;
CREATE POLICY portal_projects_delete ON public.portal_projects
  FOR DELETE TO authenticated
  USING (public.portal_is_brand_admin(brand_id));

-- portal_deliverables
DROP POLICY IF EXISTS portal_deliverables_select ON public.portal_deliverables;
CREATE POLICY portal_deliverables_select ON public.portal_deliverables
  FOR SELECT TO authenticated
  USING (public.portal_is_system_admin() OR public.portal_is_brand_member(brand_id));

DROP POLICY IF EXISTS portal_deliverables_insert ON public.portal_deliverables;
CREATE POLICY portal_deliverables_insert ON public.portal_deliverables
  FOR INSERT TO authenticated
  WITH CHECK (public.portal_is_brand_admin(brand_id));

DROP POLICY IF EXISTS portal_deliverables_update ON public.portal_deliverables;
CREATE POLICY portal_deliverables_update ON public.portal_deliverables
  FOR UPDATE TO authenticated
  USING (public.portal_is_system_admin() OR public.portal_is_brand_member(brand_id))
  WITH CHECK (public.portal_is_system_admin() OR public.portal_is_brand_member(brand_id));

DROP POLICY IF EXISTS portal_deliverables_delete ON public.portal_deliverables;
CREATE POLICY portal_deliverables_delete ON public.portal_deliverables
  FOR DELETE TO authenticated
  USING (public.portal_is_brand_admin(brand_id));

-- portal_deliverable_versions
DROP POLICY IF EXISTS portal_deliverable_versions_select ON public.portal_deliverable_versions;
CREATE POLICY portal_deliverable_versions_select ON public.portal_deliverable_versions
  FOR SELECT TO authenticated
  USING (public.portal_is_system_admin() OR public.portal_is_brand_member(brand_id));

DROP POLICY IF EXISTS portal_deliverable_versions_insert ON public.portal_deliverable_versions;
CREATE POLICY portal_deliverable_versions_insert ON public.portal_deliverable_versions
  FOR INSERT TO authenticated
  WITH CHECK (public.portal_is_brand_admin(brand_id));

DROP POLICY IF EXISTS portal_deliverable_versions_update ON public.portal_deliverable_versions;
CREATE POLICY portal_deliverable_versions_update ON public.portal_deliverable_versions
  FOR UPDATE TO authenticated
  USING (public.portal_is_system_admin())
  WITH CHECK (public.portal_is_system_admin());

DROP POLICY IF EXISTS portal_deliverable_versions_delete ON public.portal_deliverable_versions;
CREATE POLICY portal_deliverable_versions_delete ON public.portal_deliverable_versions
  FOR DELETE TO authenticated
  USING (public.portal_is_system_admin());

-- portal_deliverable_decisions (histórico imutável)
DROP POLICY IF EXISTS portal_deliverable_decisions_select ON public.portal_deliverable_decisions;
CREATE POLICY portal_deliverable_decisions_select ON public.portal_deliverable_decisions
  FOR SELECT TO authenticated
  USING (public.portal_is_system_admin() OR public.portal_is_brand_member(brand_id));

DROP POLICY IF EXISTS portal_deliverable_decisions_insert ON public.portal_deliverable_decisions;
CREATE POLICY portal_deliverable_decisions_insert ON public.portal_deliverable_decisions
  FOR INSERT TO authenticated
  WITH CHECK (public.portal_can_approve(brand_id) AND user_id = auth.uid());

-- portal_calendar_publications
DROP POLICY IF EXISTS portal_calendar_select ON public.portal_calendar_publications;
CREATE POLICY portal_calendar_select ON public.portal_calendar_publications
  FOR SELECT TO authenticated
  USING (public.portal_is_system_admin() OR public.portal_is_brand_member(brand_id));

DROP POLICY IF EXISTS portal_calendar_insert ON public.portal_calendar_publications;
CREATE POLICY portal_calendar_insert ON public.portal_calendar_publications
  FOR INSERT TO authenticated
  WITH CHECK (public.portal_is_brand_admin(brand_id));

DROP POLICY IF EXISTS portal_calendar_update ON public.portal_calendar_publications;
CREATE POLICY portal_calendar_update ON public.portal_calendar_publications
  FOR UPDATE TO authenticated
  USING (public.portal_can_approve(brand_id))
  WITH CHECK (public.portal_can_approve(brand_id));

DROP POLICY IF EXISTS portal_calendar_delete ON public.portal_calendar_publications;
CREATE POLICY portal_calendar_delete ON public.portal_calendar_publications
  FOR DELETE TO authenticated
  USING (public.portal_is_brand_admin(brand_id));

-- portal_brand_results
DROP POLICY IF EXISTS portal_results_select ON public.portal_brand_results;
CREATE POLICY portal_results_select ON public.portal_brand_results
  FOR SELECT TO authenticated
  USING (public.portal_is_system_admin() OR public.portal_is_brand_member(brand_id));

DROP POLICY IF EXISTS portal_results_insert ON public.portal_brand_results;
CREATE POLICY portal_results_insert ON public.portal_brand_results
  FOR INSERT TO authenticated
  WITH CHECK (public.portal_is_brand_admin(brand_id));

DROP POLICY IF EXISTS portal_results_update ON public.portal_brand_results;
CREATE POLICY portal_results_update ON public.portal_brand_results
  FOR UPDATE TO authenticated
  USING (public.portal_is_brand_admin(brand_id))
  WITH CHECK (public.portal_is_brand_admin(brand_id));

-- portal_conversations
DROP POLICY IF EXISTS portal_conversations_select ON public.portal_conversations;
CREATE POLICY portal_conversations_select ON public.portal_conversations
  FOR SELECT TO authenticated
  USING (public.portal_is_system_admin() OR public.portal_is_brand_member(brand_id));

DROP POLICY IF EXISTS portal_conversations_insert ON public.portal_conversations;
CREATE POLICY portal_conversations_insert ON public.portal_conversations
  FOR INSERT TO authenticated
  WITH CHECK (public.portal_is_system_admin() OR (public.portal_is_brand_member(brand_id) AND public.portal_brand_role(brand_id) <> 'viewer'));

DROP POLICY IF EXISTS portal_conversations_update ON public.portal_conversations;
CREATE POLICY portal_conversations_update ON public.portal_conversations
  FOR UPDATE TO authenticated
  USING (public.portal_is_system_admin() OR public.portal_is_brand_member(brand_id))
  WITH CHECK (public.portal_is_system_admin() OR public.portal_is_brand_member(brand_id));

DROP POLICY IF EXISTS portal_conversations_delete ON public.portal_conversations;
CREATE POLICY portal_conversations_delete ON public.portal_conversations
  FOR DELETE TO authenticated
  USING (public.portal_is_brand_admin(brand_id));

-- portal_messages
DROP POLICY IF EXISTS portal_messages_select ON public.portal_messages;
CREATE POLICY portal_messages_select ON public.portal_messages
  FOR SELECT TO authenticated
  USING (public.portal_is_system_admin() OR public.portal_is_brand_member(brand_id));

DROP POLICY IF EXISTS portal_messages_insert ON public.portal_messages;
CREATE POLICY portal_messages_insert ON public.portal_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    (public.portal_is_system_admin() OR public.portal_is_brand_member(brand_id))
    AND author_id = auth.uid()
    AND (author_org = 'client' OR public.portal_is_system_admin())
  );

DROP POLICY IF EXISTS portal_messages_update ON public.portal_messages;
CREATE POLICY portal_messages_update ON public.portal_messages
  FOR UPDATE TO authenticated
  USING (public.portal_is_system_admin() OR (public.portal_is_brand_member(brand_id) AND author_id = auth.uid()))
  WITH CHECK (public.portal_is_system_admin() OR (public.portal_is_brand_member(brand_id) AND author_id = auth.uid()));

DROP POLICY IF EXISTS portal_messages_delete ON public.portal_messages;
CREATE POLICY portal_messages_delete ON public.portal_messages
  FOR DELETE TO authenticated
  USING (public.portal_is_system_admin() OR (public.portal_is_brand_member(brand_id) AND author_id = auth.uid()));

-- portal_invoices
DROP POLICY IF EXISTS portal_invoices_select ON public.portal_invoices;
CREATE POLICY portal_invoices_select ON public.portal_invoices
  FOR SELECT TO authenticated
  USING (public.portal_can_view_financial(brand_id));

DROP POLICY IF EXISTS portal_invoices_insert ON public.portal_invoices;
CREATE POLICY portal_invoices_insert ON public.portal_invoices
  FOR INSERT TO authenticated
  WITH CHECK (public.portal_is_system_admin());

DROP POLICY IF EXISTS portal_invoices_update ON public.portal_invoices;
CREATE POLICY portal_invoices_update ON public.portal_invoices
  FOR UPDATE TO authenticated
  USING (public.portal_can_view_financial(brand_id))
  WITH CHECK (public.portal_can_view_financial(brand_id));

DROP POLICY IF EXISTS portal_invoices_delete ON public.portal_invoices;
CREATE POLICY portal_invoices_delete ON public.portal_invoices
  FOR DELETE TO authenticated
  USING (public.portal_is_system_admin());

-- portal_contracts
DROP POLICY IF EXISTS portal_contracts_select ON public.portal_contracts;
CREATE POLICY portal_contracts_select ON public.portal_contracts
  FOR SELECT TO authenticated
  USING (public.portal_can_view_financial(brand_id));

DROP POLICY IF EXISTS portal_contracts_insert ON public.portal_contracts;
CREATE POLICY portal_contracts_insert ON public.portal_contracts
  FOR INSERT TO authenticated
  WITH CHECK (public.portal_is_system_admin());

DROP POLICY IF EXISTS portal_contracts_update ON public.portal_contracts;
CREATE POLICY portal_contracts_update ON public.portal_contracts
  FOR UPDATE TO authenticated
  USING (public.portal_is_system_admin())
  WITH CHECK (public.portal_is_system_admin());

DROP POLICY IF EXISTS portal_contracts_delete ON public.portal_contracts;
CREATE POLICY portal_contracts_delete ON public.portal_contracts
  FOR DELETE TO authenticated
  USING (public.portal_is_system_admin());

-- portal_files
DROP POLICY IF EXISTS portal_files_select ON public.portal_files;
CREATE POLICY portal_files_select ON public.portal_files
  FOR SELECT TO authenticated
  USING (public.portal_is_system_admin() OR public.portal_is_brand_member(brand_id));

DROP POLICY IF EXISTS portal_files_insert ON public.portal_files;
CREATE POLICY portal_files_insert ON public.portal_files
  FOR INSERT TO authenticated
  WITH CHECK (
    public.portal_is_system_admin()
    OR (public.portal_is_brand_member(brand_id) AND public.portal_brand_role(brand_id) IN ('admin', 'approver', 'financial'))
  );

DROP POLICY IF EXISTS portal_files_update ON public.portal_files;
CREATE POLICY portal_files_update ON public.portal_files
  FOR UPDATE TO authenticated
  USING (public.portal_is_brand_admin(brand_id))
  WITH CHECK (public.portal_is_brand_admin(brand_id));

DROP POLICY IF EXISTS portal_files_delete ON public.portal_files;
CREATE POLICY portal_files_delete ON public.portal_files
  FOR DELETE TO authenticated
  USING (public.portal_is_brand_admin(brand_id));

-- portal_notifications
DROP POLICY IF EXISTS portal_notifications_select ON public.portal_notifications;
CREATE POLICY portal_notifications_select ON public.portal_notifications
  FOR SELECT TO authenticated
  USING (
    public.portal_is_system_admin()
    OR (
      public.portal_is_brand_member(brand_id)
      AND (category <> 'financial' OR public.portal_can_view_financial(brand_id))
    )
  );

DROP POLICY IF EXISTS portal_notifications_insert ON public.portal_notifications;
CREATE POLICY portal_notifications_insert ON public.portal_notifications
  FOR INSERT TO authenticated
  WITH CHECK (
    public.portal_is_system_admin()
    OR (
      category = 'financial'
      AND public.portal_can_view_financial(brand_id)
    )
    OR (
      category IN ('approval', 'project_status', 'new_version', 'deadline', 'report')
      AND public.portal_can_approve(brand_id)
    )
    OR (
      category = 'comment'
      AND public.portal_is_brand_member(brand_id)
      AND public.portal_brand_role(brand_id) <> 'viewer'
    )
  );

DROP POLICY IF EXISTS portal_notifications_delete ON public.portal_notifications;
CREATE POLICY portal_notifications_delete ON public.portal_notifications
  FOR DELETE TO authenticated
  USING (public.portal_is_system_admin());

-- portal_notification_reads (estado de leitura por usuário)
DROP POLICY IF EXISTS portal_notification_reads_select ON public.portal_notification_reads;
CREATE POLICY portal_notification_reads_select ON public.portal_notification_reads
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS portal_notification_reads_insert ON public.portal_notification_reads;
CREATE POLICY portal_notification_reads_insert ON public.portal_notification_reads
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.portal_notifications n
      WHERE n.id = notification_id
        AND (public.portal_is_system_admin() OR public.portal_is_brand_member(n.brand_id))
    )
  );

DROP POLICY IF EXISTS portal_notification_reads_delete ON public.portal_notification_reads;
CREATE POLICY portal_notification_reads_delete ON public.portal_notification_reads
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 5. Storage Buckets & Policies
-- ----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'portal-brand-files',
    'portal-brand-files',
    false,
    157286400, -- 150 MB
    ARRAY[
      'image/jpeg','image/jpg','image/png','image/webp','image/gif','image/svg+xml',
      'video/mp4','video/quicktime','video/webm',
      'application/pdf','application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'text/plain','text/csv'
    ]
  ),
  (
    'portal-deliverable-media',
    'portal-deliverable-media',
    false,
    157286400, -- 150 MB
    ARRAY[
      'image/jpeg','image/jpg','image/png','image/webp','image/gif','image/svg+xml',
      'video/mp4','video/quicktime','video/webm',
      'application/pdf','application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'text/plain','text/csv'
    ]
  )
ON CONFLICT (id) DO NOTHING;

-- Path esperado: brands/<brandId>/<scope>/<fileName>
DROP POLICY IF EXISTS portal_storage_select ON storage.objects;
CREATE POLICY portal_storage_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id IN ('portal-brand-files', 'portal-deliverable-media')
    AND split_part(name, '/', 1) = 'brands'
    AND (
      public.portal_is_system_admin()
      OR public.portal_is_brand_member(split_part(name, '/', 2))
    )
  );

DROP POLICY IF EXISTS portal_storage_insert ON storage.objects;
CREATE POLICY portal_storage_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id IN ('portal-brand-files', 'portal-deliverable-media')
    AND split_part(name, '/', 1) = 'brands'
    AND split_part(name, '/', 3) IN ('files', 'deliverables', 'attachments', 'receipts')
    AND (
      public.portal_is_system_admin()
      OR (
        public.portal_is_brand_member(split_part(name, '/', 2))
        AND public.portal_brand_role(split_part(name, '/', 2)) IN ('admin', 'approver', 'financial')
      )
    )
  );

DROP POLICY IF EXISTS portal_storage_delete ON storage.objects;
CREATE POLICY portal_storage_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id IN ('portal-brand-files', 'portal-deliverable-media')
    AND split_part(name, '/', 1) = 'brands'
    AND public.portal_is_brand_admin(split_part(name, '/', 2))
  );

-- ----------------------------------------------------------------------------
-- 7. Table & Function Grants for authenticated role
-- ----------------------------------------------------------------------------

GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT ON public.portal_system_admins TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.portal_user_profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.portal_brands,
  public.portal_brand_members,
  public.portal_invites,
  public.portal_projects,
  public.portal_deliverables,
  public.portal_deliverable_versions,
  public.portal_calendar_publications,
  public.portal_brand_results,
  public.portal_conversations,
  public.portal_messages,
  public.portal_invoices,
  public.portal_contracts,
  public.portal_files,
  public.portal_notifications
TO authenticated;
GRANT SELECT, INSERT ON public.portal_deliverable_decisions TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.portal_notification_reads TO authenticated;

GRANT EXECUTE ON FUNCTION
  public.portal_is_verified(),
  public.portal_is_system_admin(),
  public.portal_is_brand_member(text),
  public.portal_brand_role(text),
  public.portal_is_brand_admin(text),
  public.portal_can_approve(text),
  public.portal_can_view_financial(text),
  public.portal_create_brand(text, text, text, text, text, text, jsonb, text, text),
  public.portal_accept_invite(text)
TO authenticated;

-- ----------------------------------------------------------------------------

DO $$
DECLARE
  tbl text;
  tables text[] := ARRAY[
    'portal_brands',
    'portal_brand_members',
    'portal_invites',
    'portal_projects',
    'portal_deliverables',
    'portal_deliverable_versions',
    'portal_deliverable_decisions',
    'portal_calendar_publications',
    'portal_brand_results',
    'portal_conversations',
    'portal_messages',
    'portal_invoices',
    'portal_contracts',
    'portal_files',
    'portal_notifications',
    'portal_notification_reads'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY tables LOOP
      IF NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = tbl
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
      END IF;
    END LOOP;
  END IF;
END;
$$;
