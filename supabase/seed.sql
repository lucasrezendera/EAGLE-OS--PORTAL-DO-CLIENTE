-- ============================================================================
-- Eagle OS — Portal do Cliente: Seed de Exemplo (Dados Fictícios)
-- Uso: apenas em ambiente de desenvolvimento/homologação.
-- Requer que os UUIDs abaixo existam em auth.users ou substitua pelos UUIDs reais.
-- ============================================================================

DO $$
DECLARE
  v_admin_uid uuid := '00000000-0000-4000-8000-000000000001';
  v_client_uid uuid := '00000000-0000-4000-8000-000000000002';
  v_brand_id text := 'brand-demo-aurora';
  v_proj_id text := 'proj-demo-q4';
  v_del_id text := 'del-demo-carrossel';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = v_admin_uid) THEN
    RAISE NOTICE 'Seed ignorado: crie usuários de teste em auth.users ou ajuste os UUIDs.';
    RETURN;
  END IF;

  INSERT INTO public.portal_system_admins (user_id, active, role, email)
  VALUES (v_admin_uid, true, 'admin', 'admin@example.com')
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.portal_user_profiles (user_id, display_name, role_label, organization, status, email)
  VALUES
    (v_admin_uid, 'Marina Costa (Agência)', 'Direção de Conta', 'agency', 'active', 'admin@example.com'),
    (v_client_uid, 'Rafael Mendes', 'CMO', 'client', 'active', 'cliente@example.com')
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.portal_brands (id, owner_id, name, segment, cnpj, monogram, plan_name, account_lead)
  VALUES (
    v_brand_id,
    v_client_uid,
    'Aurora Wellness',
    'Saúde & Bem-estar',
    '12.345.678/0001-90',
    'AW',
    'EAGLE OS Full Operation',
    '{"id":"00000000-0000-4000-8000-000000000001","name":"Marina Costa","roleTitle":"Direção de Conta","organization":"agency","email":"admin@example.com","initials":"MC"}'::jsonb
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.portal_brand_members (brand_id, user_id, name, role, role_label, organization, status)
  VALUES
    (v_brand_id, v_admin_uid, 'Marina Costa', 'admin', 'Direção de Conta', 'agency', 'active'),
    (v_brand_id, v_client_uid, 'Rafael Mendes', 'admin', 'CMO', 'client', 'active')
  ON CONFLICT (brand_id, user_id) DO NOTHING;

  INSERT INTO public.portal_projects (id, brand_id, name, objective, scope, status, progress, start_date, due_date)
  VALUES (
    v_proj_id,
    v_brand_id,
    'Campanha Lançamento Q4',
    'Posicionar nova linha de suplementos premium.',
    '["Social Media","Mídia Paga","Landing Page"]'::jsonb,
    'in_review',
    65,
    '2026-10-01',
    '2026-12-20'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.portal_deliverables (id, brand_id, project_id, project_name, title, objective, format, channel, campaign, status, review_deadline, current_version)
  VALUES (
    v_del_id,
    v_brand_id,
    v_proj_id,
    'Campanha Lançamento Q4',
    'Carrossel Benefícios Vitamina D3',
    'Educar público sobre absorção e rotina matinal.',
    'carousel',
    'Instagram',
    'Lançamento Q4',
    'waiting_approval',
    '2026-12-15',
    1
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.portal_deliverable_versions (id, deliverable_id, brand_id, version_number, created_by, change_summary, slides)
  VALUES (
    'ver-demo-1',
    v_del_id,
    v_brand_id,
    1,
    'Marina Costa',
    'Versão inicial para aprovação',
    '[{"id":"s1","label":"Capa — Energia Diária","aspect":"3:4"}]'::jsonb
  )
  ON CONFLICT (id) DO NOTHING;
END;
$$;
