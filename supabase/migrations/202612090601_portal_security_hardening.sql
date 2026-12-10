-- ============================================================================
-- Eagle OS — Portal do Cliente: Endurecimento de Segurança (Revisão Independente)
-- Prefixo: 202612090601_
-- ============================================================================
-- (a) REVOKE INSERT em portal_deliverable_decisions de authenticated
-- (b) Endurece portal_guard_deliverable_update (approvers/annotations/approved só via RPC)
-- (c) portal_decide_deliverable rejeita quem não está na lista de approvers
-- (d) Políticas SELECT do Storage para receipts/contracts/fiscal-notes restritas a portal_can_view_financial
-- (e) REVOKE ALL nas tabelas/funções portal_* do papel anon e PUBLIC
-- (f) Papel financial não pode inserir notificações financeiras diretamente
-- (g) portal_create_brand restrita a system admins
-- ============================================================================

-- (a) Remover INSERT direto em portal_deliverable_decisions para authenticated
DROP POLICY IF EXISTS portal_deliverable_decisions_insert ON public.portal_deliverable_decisions;
REVOKE INSERT, UPDATE, DELETE ON public.portal_deliverable_decisions FROM authenticated;

-- (b) Endurecer portal_guard_deliverable_update
CREATE OR REPLACE FUNCTION public.portal_guard_deliverable_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_role text;
BEGIN
  IF current_setting('app.bypass_deliverable_guard', true) = 'on' THEN
    RETURN NEW;
  END IF;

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
      OR NEW.annotations IS DISTINCT FROM OLD.annotations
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
      RAISE EXCEPTION 'Papel % não pode alterar este entregável diretamente.', v_role;
    END IF;
    RETURN NEW;
  END IF;

  IF v_role = 'approver' THEN
    IF NEW.current_version IS DISTINCT FROM OLD.current_version
      OR NEW.approvers IS DISTINCT FROM OLD.approvers
      OR NEW.annotations IS DISTINCT FROM OLD.annotations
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
      RAISE EXCEPTION 'Aprovadores não podem alterar metadados, aprovadores, anotações ou versão diretamente.';
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status THEN
      IF NEW.status = 'approved' THEN
        RAISE EXCEPTION 'Aprovação deve ser registrada exclusivamente pela RPC portal_decide_deliverable.';
      END IF;
      IF NOT (OLD.status = 'waiting_approval' AND NEW.status = 'adjustment_requested') THEN
        RAISE EXCEPTION 'Transição de status inválida para aprovador (% -> %).', OLD.status, NEW.status;
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  IF v_role = 'admin' THEN
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      IF NEW.status = 'approved' THEN
        RAISE EXCEPTION 'Aprovação deve ser registrada exclusivamente pela RPC portal_decide_deliverable.';
      END IF;
      IF NOT (
        (OLD.status = 'in_production' AND NEW.status = 'waiting_approval')
        OR (OLD.status = 'waiting_approval' AND NEW.status IN ('adjustment_requested', 'in_production'))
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

-- (b & c) Endurecer portal_decide_deliverable: rejeitar quem não está em approvers + usar bypass GUC
CREATE OR REPLACE FUNCTION public.portal_decide_deliverable(
  p_brand_id text,
  p_deliverable_id text,
  p_decision text,
  p_expected_version integer,
  p_note text DEFAULT NULL,
  p_slide_index integer DEFAULT NULL,
  p_video_seconds numeric DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_del public.portal_deliverables;
  v_updated_del public.portal_deliverables;
  v_decision_row public.portal_deliverable_decisions;

  v_actor_name text;
  v_actor_role_label text;
  v_actor_org text;
  v_trimmed_note text;
  v_decided_at timestamptz := now();
  v_decided_at_iso text;

  v_existing_approvers jsonb;
  v_updated_approvers jsonb := '[]'::jsonb;
  v_actor_entry jsonb;
  v_elem jsonb;
  v_found_actor boolean := false;
  v_all_approved boolean := false;

  v_next_status text;
  v_fully_approved boolean := false;

  v_updated_annotations jsonb;
  v_target_type text;
  v_new_annotation jsonb;
  v_decision_id text;
  v_annotation_id text;
BEGIN
  IF NOT public.portal_is_verified() THEN
    RAISE EXCEPTION 'Confirme seu e-mail antes de registrar uma decisão.';
  END IF;

  IF NOT public.portal_can_approve(p_brand_id) THEN
    RAISE EXCEPTION 'Sem permissão para aprovar ou solicitar ajustes nesta marca.';
  END IF;

  IF p_decision IS NULL OR p_decision NOT IN ('approved', 'adjustment_requested') THEN
    RAISE EXCEPTION 'Decisão inválida: %. Use approved ou adjustment_requested.', coalesce(p_decision, '<null>');
  END IF;

  SELECT *
  INTO v_del
  FROM public.portal_deliverables
  WHERE id = p_deliverable_id
    AND brand_id = p_brand_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Entregável não encontrado nesta marca.';
  END IF;

  IF p_expected_version IS DISTINCT FROM v_del.current_version THEN
    RAISE EXCEPTION 'Você está visualizando a versão v%, mas a versão vigente é v%. Selecione a v% para decidir.',
      coalesce(p_expected_version::text, '?'),
      v_del.current_version,
      v_del.current_version;
  END IF;

  IF v_del.status = 'published' THEN
    RAISE EXCEPTION 'Este material já foi publicado.';
  END IF;

  IF v_del.status = 'in_production' THEN
    RAISE EXCEPTION 'Este material ainda está em produção.';
  END IF;

  IF v_del.status = 'adjustment_requested' THEN
    RAISE EXCEPTION 'Este material está em ajuste pela agência. Aguarde o envio da próxima versão.';
  END IF;

  IF v_del.status = 'scheduled' THEN
    RAISE EXCEPTION 'Este material já está agendado para publicação.';
  END IF;

  IF v_del.status = 'approved' AND p_decision = 'adjustment_requested' THEN
    RAISE EXCEPTION 'Este material já foi aprovado. Para alterar, solicite uma nova versão.';
  END IF;

  v_trimmed_note := nullif(trim(coalesce(p_note, '')), '');

  IF p_decision = 'adjustment_requested' AND char_length(coalesce(v_trimmed_note, '')) < 10 THEN
    RAISE EXCEPTION 'Descreva o ajuste desejado com pelo menos 10 caracteres para orientar a equipe.';
  END IF;

  SELECT
    nullif(trim(m.name), ''),
    nullif(trim(m.role_label), ''),
    m.organization
  INTO v_actor_name, v_actor_role_label, v_actor_org
  FROM public.portal_brand_members m
  WHERE m.brand_id = p_brand_id
    AND m.user_id = v_uid
    AND m.status = 'active'
  LIMIT 1;

  IF v_actor_name IS NULL THEN
    SELECT
      coalesce(
        nullif(trim(p.display_name), ''),
        nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),
        split_part(coalesce(u.email, 'usuario'), '@', 1)
      ),
      coalesce(v_actor_role_label, 'Administrador'),
      coalesce(v_actor_org, p.organization, 'client')
    INTO v_actor_name, v_actor_role_label, v_actor_org
    FROM auth.users u
    LEFT JOIN public.portal_user_profiles p ON p.user_id = u.id
    WHERE u.id = v_uid;
  END IF;

  v_actor_name := coalesce(v_actor_name, 'Aprovador');
  v_actor_role_label := coalesce(v_actor_role_label, 'Aprovador');
  v_actor_org := CASE WHEN v_actor_org = 'agency' THEN 'agency' ELSE 'client' END;

  v_decided_at_iso := to_char(v_decided_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');

  v_actor_entry := jsonb_build_object(
    'userId', v_uid::text,
    'userName', v_actor_name,
    'roleLabel', v_actor_role_label,
    'status', p_decision,
    'decidedAt', v_decided_at_iso,
    'versionNumber', v_del.current_version
  );

  IF v_trimmed_note IS NOT NULL THEN
    v_actor_entry := v_actor_entry || jsonb_build_object('note', v_trimmed_note);
  END IF;

  v_existing_approvers := CASE
    WHEN jsonb_typeof(v_del.approvers) = 'array' THEN v_del.approvers
    ELSE '[]'::jsonb
  END;

  FOR v_elem IN SELECT value FROM jsonb_array_elements(v_existing_approvers)
  LOOP
    IF (v_elem ->> 'userId') = v_uid::text THEN
      v_updated_approvers := v_updated_approvers || jsonb_build_array(v_actor_entry);
      v_found_actor := true;
    ELSE
      v_updated_approvers := v_updated_approvers || jsonb_build_array(v_elem);
    END IF;
  END LOOP;

  IF NOT v_found_actor THEN
    RAISE EXCEPTION 'Você não está listado como aprovador obrigatório deste entregável.';
  END IF;

  IF p_decision = 'adjustment_requested' THEN
    v_next_status := 'adjustment_requested';
    v_fully_approved := false;
  ELSE
    SELECT NOT EXISTS (
      SELECT 1
      FROM jsonb_array_elements(v_updated_approvers) AS elem
      WHERE coalesce(elem ->> 'status', 'pending') <> 'approved'
    )
    INTO v_all_approved;

    IF v_all_approved THEN
      v_next_status := 'approved';
      v_fully_approved := true;
    ELSE
      v_next_status := 'waiting_approval';
      v_fully_approved := false;
    END IF;
  END IF;

  v_updated_annotations := CASE
    WHEN jsonb_typeof(v_del.annotations) = 'array' THEN v_del.annotations
    ELSE '[]'::jsonb
  END;

  IF p_decision = 'adjustment_requested' THEN
    v_annotation_id := 'ann_' || replace(gen_random_uuid()::text, '-', '');
    v_target_type := CASE
      WHEN p_video_seconds IS NOT NULL THEN 'video_timestamp'
      WHEN p_slide_index IS NOT NULL THEN 'carousel_slide'
      ELSE 'general'
    END;

    v_new_annotation := jsonb_build_object(
      'id', v_annotation_id,
      'versionNumber', v_del.current_version,
      'authorName', v_actor_name,
      'authorOrg', v_actor_org,
      'createdAt', v_decided_at_iso,
      'text', 'Solicitação de ajuste (v' || v_del.current_version || '): ' || v_trimmed_note,
      'targetType', v_target_type
    );

    IF p_slide_index IS NOT NULL THEN
      v_new_annotation := v_new_annotation || jsonb_build_object('slideIndex', p_slide_index);
    END IF;

    IF p_video_seconds IS NOT NULL THEN
      v_new_annotation := v_new_annotation || jsonb_build_object('videoSeconds', p_video_seconds);
    END IF;

    v_updated_annotations := v_updated_annotations || jsonb_build_array(v_new_annotation);
  END IF;

  v_decision_id := 'dec_' || replace(gen_random_uuid()::text, '-', '');

  INSERT INTO public.portal_deliverable_decisions (
    id,
    deliverable_id,
    brand_id,
    version_number,
    user_id,
    user_name,
    role_label,
    status,
    note,
    decided_at
  )
  VALUES (
    v_decision_id,
    p_deliverable_id,
    p_brand_id,
    v_del.current_version,
    v_uid,
    v_actor_name,
    v_actor_role_label,
    p_decision,
    v_trimmed_note,
    v_decided_at
  )
  RETURNING * INTO v_decision_row;

  PERFORM set_config('app.bypass_deliverable_guard', 'on', true);
  UPDATE public.portal_deliverables
  SET status = v_next_status,
      approvers = v_updated_approvers,
      annotations = v_updated_annotations
  WHERE id = p_deliverable_id
    AND brand_id = p_brand_id
  RETURNING * INTO v_updated_del;
  PERFORM set_config('app.bypass_deliverable_guard', 'off', true);

  RETURN jsonb_build_object(
    'decision', to_jsonb(v_decision_row),
    'deliverable', to_jsonb(v_updated_del),
    'fullyApproved', v_fully_approved,
    'nextStatus', v_next_status
  );
END;
$$;

-- (d) Restringir SELECT de Storage em receipts/contracts/fiscal-notes a portal_can_view_financial
DROP POLICY IF EXISTS portal_storage_select ON storage.objects;
CREATE POLICY portal_storage_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id IN ('portal-brand-files', 'portal-deliverable-media')
    AND split_part(name, '/', 1) = 'brands'
    AND (
      public.portal_is_system_admin()
      OR (
        public.portal_is_brand_member(split_part(name, '/', 2))
        AND (
          split_part(name, '/', 3) NOT IN ('receipts', 'contracts', 'fiscal-notes')
          OR public.portal_can_view_financial(split_part(name, '/', 2))
        )
      )
    )
  );

-- (f) Impedir papel financial de inserir notificações financeiras diretamente
DROP POLICY IF EXISTS portal_notifications_insert ON public.portal_notifications;
CREATE POLICY portal_notifications_insert ON public.portal_notifications
  FOR INSERT TO authenticated
  WITH CHECK (
    public.portal_is_system_admin()
    OR (
      category = 'financial'
      AND public.portal_is_brand_admin(brand_id)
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

-- (g) Restringir portal_create_brand a system admins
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

  IF NOT public.portal_is_system_admin() THEN
    RAISE EXCEPTION 'Apenas administradores do sistema podem criar novas marcas.';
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

-- (e) REVOKE ALL nas tabelas e funções portal_* de anon e PUBLIC; garantir apenas o necessário a authenticated
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename LIKE 'portal\_%' ESCAPE '\'
  LOOP
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon', r.tablename);
  END LOOP;

  FOR r IN
    SELECT p.oid::regprocedure AS func_sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname LIKE 'portal\_%' ESCAPE '\'
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', r.func_sig);
    -- Trigger functions não precisam de EXECUTE para authenticated
    IF NOT EXISTS (
      SELECT 1 FROM pg_proc
      WHERE oid = r.func_sig::oid
        AND prorettype = 'trigger'::regtype
    ) THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', r.func_sig);
    END IF;
  END LOOP;
END;
$$;
