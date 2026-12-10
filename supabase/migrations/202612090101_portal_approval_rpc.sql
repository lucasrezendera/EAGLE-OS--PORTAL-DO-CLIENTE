-- ============================================================================
-- Eagle OS — Portal do Cliente: RPC Atômica de Decisão de Entregáveis
-- ============================================================================
-- Garante que aprovações e solicitações de ajuste sejam atômicas no servidor:
--   1. Verifica e-mail confirmado e permissão (portal_can_approve).
--   2. Faz lock da linha em portal_deliverables (SELECT ... FOR UPDATE) para
--      evitar corrida entre aprovadores simultâneos.
--   3. Valida versão vigente (p_expected_version) e transições de status.
--   4. Grava registro imutável em portal_deliverable_decisions.
--   5. Atualiza approvers, annotations (em ajuste) e status agregado em
--      portal_deliverables (todos os aprovadores obrigatórios -> approved;
--      caso contrário -> waiting_approval).
-- ============================================================================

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

  -- Lock exclusivo da linha para evitar corrida entre aprovadores simultâneos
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

  -- Resolve identidade do ator a partir do banco (nunca confia em dados do cliente)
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
    v_updated_approvers := v_updated_approvers || jsonb_build_array(v_actor_entry);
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

  UPDATE public.portal_deliverables
  SET status = v_next_status,
      approvers = v_updated_approvers,
      annotations = v_updated_annotations
  WHERE id = p_deliverable_id
    AND brand_id = p_brand_id
  RETURNING * INTO v_updated_del;

  RETURN jsonb_build_object(
    'decision', to_jsonb(v_decision_row),
    'deliverable', to_jsonb(v_updated_del),
    'fullyApproved', v_fully_approved,
    'nextStatus', v_next_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.portal_decide_deliverable(text, text, text, integer, text, integer, numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.portal_decide_deliverable(text, text, text, integer, text, integer, numeric) TO authenticated;
