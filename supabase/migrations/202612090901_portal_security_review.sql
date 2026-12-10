-- ============================================================================
-- Eagle OS — Portal do Cliente: Revisão de Segurança (MFA no servidor & Convites)
-- Migration: 202612090901_portal_security_review.sql
--
-- 1. Função public.portal_mfa_ok():
--    - service_role sempre permitido
--    - usuário sem fator TOTP verificado em auth.mfa_factors: permitido (aal1)
--    - usuário com fator TOTP verificado: exige JWT com aal = 'aal2'
-- 2. Políticas RESTRICTIVE (AS RESTRICTIVE FOR ALL TO authenticated) em todas
--    as tabelas portal_* e em storage.objects para buckets portal-*.
-- 3. Enforcement de portal_mfa_ok() nas RPCs SECURITY DEFINER sensíveis:
--    portal_accept_invite, portal_resend_invite, portal_create_brand,
--    portal_decide_deliverable.
-- 4. Mensagem genérica em portal_accept_invite quando o e-mail não corresponde
--    ao convite (sem vazar v_invite.email).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Função auxiliar STABLE SECURITY DEFINER para verificação de MFA (aal2)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.portal_mfa_ok()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT
    coalesce(auth.jwt() ->> 'role', '') = 'service_role'
    OR (
      auth.uid() IS NOT NULL
      AND (
        coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
        OR NOT EXISTS (
          SELECT 1
          FROM auth.mfa_factors f
          WHERE f.user_id = auth.uid()
            AND f.factor_type = 'totp'
            AND f.status = 'verified'
        )
      )
    );
$$;

REVOKE ALL ON FUNCTION public.portal_mfa_ok() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.portal_mfa_ok() TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 2. Políticas RESTRICTIVE em todas as tabelas portal_* (para authenticated)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_table text;
  v_policy text;
  v_tables text[] := ARRAY[
    'portal_brand_members',
    'portal_brand_results',
    'portal_brands',
    'portal_calendar_publications',
    'portal_contracts',
    'portal_conversation_reads',
    'portal_conversations',
    'portal_deliverable_decisions',
    'portal_deliverable_versions',
    'portal_deliverables',
    'portal_files',
    'portal_invites',
    'portal_invoices',
    'portal_messages',
    'portal_notification_deliveries',
    'portal_notification_reads',
    'portal_notifications',
    'portal_payment_configs',
    'portal_payment_events',
    'portal_projects',
    'portal_system_admins',
    'portal_user_profiles'
  ];
BEGIN
  FOREACH v_table IN ARRAY v_tables
  LOOP
    IF EXISTS (
      SELECT 1
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name = v_table
    ) THEN
      v_policy := v_table || '_require_mfa';
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', v_policy, v_table);
      EXECUTE format(
        'CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (public.portal_mfa_ok()) WITH CHECK (public.portal_mfa_ok())',
        v_policy,
        v_table
      );
    END IF;
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 3. Política RESTRICTIVE em storage.objects para buckets portal-*
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS portal_storage_require_mfa ON storage.objects;
CREATE POLICY portal_storage_require_mfa
ON storage.objects
AS RESTRICTIVE
FOR ALL
TO authenticated
USING (
  bucket_id NOT LIKE 'portal-%'
  OR public.portal_mfa_ok()
)
WITH CHECK (
  bucket_id NOT LIKE 'portal-%'
  OR public.portal_mfa_ok()
);

-- ----------------------------------------------------------------------------
-- 4. RPCs SECURITY DEFINER: exigir portal_mfa_ok() e sanitizar erro de convite
-- ----------------------------------------------------------------------------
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

  IF NOT public.portal_mfa_ok() THEN
    RAISE EXCEPTION 'Autenticação em duas etapas (MFA) obrigatória.';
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
    RAISE EXCEPTION 'Convite inválido ou não corresponde a esta conta.';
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

  IF NOT public.portal_mfa_ok() THEN
    RAISE EXCEPTION 'Autenticação em duas etapas (MFA) obrigatória.';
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

  IF NOT public.portal_mfa_ok() THEN
    RAISE EXCEPTION 'Autenticação em duas etapas (MFA) obrigatória.';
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

  IF NOT public.portal_mfa_ok() THEN
    RAISE EXCEPTION 'Autenticação em duas etapas (MFA) obrigatória.';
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
