-- ============================================================================
-- Eagle OS — Portal do Cliente: Postgres Schema (prefixo portal_ no schema public)
-- Evita colisões com tabelas existentes no mesmo banco Supabase self-hosted.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.portal_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- 1. System Admins (operadores da agência; nunca gerenciado pelo cliente)
CREATE TABLE IF NOT EXISTS public.portal_system_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  active boolean NOT NULL DEFAULT true,
  role text NOT NULL DEFAULT 'admin',
  email text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. User Profiles (PII isolada via RLS)
CREATE TABLE IF NOT EXISTS public.portal_user_profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 120),
  role_label text NOT NULL DEFAULT 'Direção de Conta',
  organization text NOT NULL DEFAULT 'client' CHECK (organization IN ('client', 'agency')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'invited')),
  email text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  two_factor_enabled boolean NOT NULL DEFAULT false,
  notification_prefs jsonb NOT NULL DEFAULT '{"emailApprovals":true,"emailDeadlines":true,"emailReports":true,"emailFinancial":true,"whatsappUrgent":false,"groupSimilarUpdates":true}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_portal_user_profiles_updated ON public.portal_user_profiles;
CREATE TRIGGER trg_portal_user_profiles_updated
  BEFORE UPDATE ON public.portal_user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.portal_set_updated_at();

-- 3. Brands
CREATE TABLE IF NOT EXISTS public.portal_brands (
  id text PRIMARY KEY CHECK (id ~ '^[a-zA-Z0-9_-]{1,128}$'),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  segment text NOT NULL DEFAULT '',
  cnpj text NOT NULL DEFAULT '',
  monogram text NOT NULL DEFAULT 'EG' CHECK (char_length(monogram) BETWEEN 1 AND 4),
  plan_name text NOT NULL DEFAULT 'EAGLE OS',
  account_lead jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_portal_brands_updated ON public.portal_brands;
CREATE TRIGGER trg_portal_brands_updated
  BEFORE UPDATE ON public.portal_brands
  FOR EACH ROW EXECUTE FUNCTION public.portal_set_updated_at();

-- 4. Brand Members (Master Gate Membership)
CREATE TABLE IF NOT EXISTS public.portal_brand_members (
  brand_id text NOT NULL REFERENCES public.portal_brands(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  role text NOT NULL CHECK (role IN ('admin', 'approver', 'financial', 'viewer')),
  role_label text NOT NULL DEFAULT '',
  organization text NOT NULL DEFAULT 'client' CHECK (organization IN ('client', 'agency')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'invited')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (brand_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_portal_brand_members_user ON public.portal_brand_members (user_id, status);

DROP TRIGGER IF EXISTS trg_portal_brand_members_updated ON public.portal_brand_members;
CREATE TRIGGER trg_portal_brand_members_updated
  BEFORE UPDATE ON public.portal_brand_members
  FOR EACH ROW EXECUTE FUNCTION public.portal_set_updated_at();

-- 5. Invites (convite por link com token seguro)
CREATE TABLE IF NOT EXISTS public.portal_invites (
  id text PRIMARY KEY CHECK (id ~ '^[a-zA-Z0-9_-]{1,128}$'),
  brand_id text NOT NULL REFERENCES public.portal_brands(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE CHECK (char_length(token) >= 16),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  email text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 200),
  role text NOT NULL CHECK (role IN ('admin', 'approver', 'financial', 'viewer')),
  role_label text NOT NULL DEFAULT '',
  organization text NOT NULL DEFAULT 'client' CHECK (organization IN ('client', 'agency')),
  invited_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked')),
  accepted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  accepted_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '14 days'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_portal_invites_brand ON public.portal_invites (brand_id, status);
CREATE INDEX IF NOT EXISTS idx_portal_invites_email ON public.portal_invites (lower(email), status);

DROP TRIGGER IF EXISTS trg_portal_invites_updated ON public.portal_invites;
CREATE TRIGGER trg_portal_invites_updated
  BEFORE UPDATE ON public.portal_invites
  FOR EACH ROW EXECUTE FUNCTION public.portal_set_updated_at();

-- 6. Projects
CREATE TABLE IF NOT EXISTS public.portal_projects (
  id text PRIMARY KEY CHECK (id ~ '^[a-zA-Z0-9_-]{1,128}$'),
  brand_id text NOT NULL REFERENCES public.portal_brands(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 200),
  objective text NOT NULL DEFAULT '',
  scope jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL CHECK (status IN ('in_production', 'in_review', 'waiting_client', 'completed', 'paused')),
  progress integer NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
  start_date text NOT NULL DEFAULT '',
  due_date text NOT NULL DEFAULT '',
  agency_owner jsonb NOT NULL DEFAULT '{}'::jsonb,
  client_owner jsonb NOT NULL DEFAULT '{}'::jsonb,
  stages jsonb NOT NULL DEFAULT '[]'::jsonb,
  next_milestone jsonb NOT NULL DEFAULT '{"title":"","date":""}'::jsonb,
  deadline_changes jsonb NOT NULL DEFAULT '[]'::jsonb,
  client_requirements jsonb NOT NULL DEFAULT '[]'::jsonb,
  decisions jsonb NOT NULL DEFAULT '[]'::jsonb,
  history jsonb NOT NULL DEFAULT '[]'::jsonb,
  archived boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_portal_projects_brand_updated ON public.portal_projects (brand_id, updated_at DESC);

DROP TRIGGER IF EXISTS trg_portal_projects_updated ON public.portal_projects;
CREATE TRIGGER trg_portal_projects_updated
  BEFORE UPDATE ON public.portal_projects
  FOR EACH ROW EXECUTE FUNCTION public.portal_set_updated_at();

-- 7. Deliverables
CREATE TABLE IF NOT EXISTS public.portal_deliverables (
  id text PRIMARY KEY CHECK (id ~ '^[a-zA-Z0-9_-]{1,128}$'),
  brand_id text NOT NULL REFERENCES public.portal_brands(id) ON DELETE CASCADE,
  project_id text NOT NULL REFERENCES public.portal_projects(id) ON DELETE CASCADE,
  project_name text NOT NULL DEFAULT '',
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  objective text NOT NULL DEFAULT '',
  format text NOT NULL CHECK (format IN ('carousel', 'video', 'image', 'copy', 'document')),
  channel text NOT NULL CHECK (channel IN ('Instagram', 'LinkedIn', 'YouTube', 'Meta Ads', 'Site / Landing', 'E-mail')),
  campaign text NOT NULL DEFAULT '',
  status text NOT NULL CHECK (status IN ('in_production', 'waiting_approval', 'adjustment_requested', 'approved', 'scheduled', 'published')),
  review_deadline text NOT NULL DEFAULT '',
  current_version integer NOT NULL DEFAULT 1 CHECK (current_version >= 1),
  annotations jsonb NOT NULL DEFAULT '[]'::jsonb,
  approvers jsonb NOT NULL DEFAULT '[]'::jsonb,
  published_url text,
  scheduled_date text,
  scheduled_time text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_portal_deliverables_brand_updated ON public.portal_deliverables (brand_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_portal_deliverables_project ON public.portal_deliverables (project_id);

DROP TRIGGER IF EXISTS trg_portal_deliverables_updated ON public.portal_deliverables;
CREATE TRIGGER trg_portal_deliverables_updated
  BEFORE UPDATE ON public.portal_deliverables
  FOR EACH ROW EXECUTE FUNCTION public.portal_set_updated_at();

-- 8. Deliverable Versions (tabela própria substituindo subcoleção)
CREATE TABLE IF NOT EXISTS public.portal_deliverable_versions (
  id text PRIMARY KEY CHECK (id ~ '^[a-zA-Z0-9_-]{1,128}$'),
  deliverable_id text NOT NULL REFERENCES public.portal_deliverables(id) ON DELETE CASCADE,
  brand_id text NOT NULL REFERENCES public.portal_brands(id) ON DELETE CASCADE,
  version_number integer NOT NULL CHECK (version_number >= 1),
  created_by text NOT NULL,
  change_summary text NOT NULL DEFAULT '',
  slides jsonb NOT NULL DEFAULT '[]'::jsonb,
  video_duration_sec integer,
  copy_text text,
  document_outline jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (deliverable_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_portal_deliverable_versions_del ON public.portal_deliverable_versions (deliverable_id, version_number ASC);

-- 9. Deliverable Decision History (histórico imutável de aprovações)
CREATE TABLE IF NOT EXISTS public.portal_deliverable_decisions (
  id text PRIMARY KEY CHECK (id ~ '^[a-zA-Z0-9_-]{1,128}$'),
  deliverable_id text NOT NULL REFERENCES public.portal_deliverables(id) ON DELETE CASCADE,
  brand_id text NOT NULL REFERENCES public.portal_brands(id) ON DELETE CASCADE,
  version_number integer NOT NULL CHECK (version_number >= 1),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  user_name text NOT NULL,
  role_label text NOT NULL DEFAULT '',
  status text NOT NULL CHECK (status IN ('pending', 'approved', 'adjustment_requested')),
  note text,
  decided_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_portal_deliverable_decisions_del ON public.portal_deliverable_decisions (deliverable_id, decided_at ASC);

-- 10. Calendar Publications
CREATE TABLE IF NOT EXISTS public.portal_calendar_publications (
  id text PRIMARY KEY CHECK (id ~ '^[a-zA-Z0-9_-]{1,128}$'),
  brand_id text NOT NULL REFERENCES public.portal_brands(id) ON DELETE CASCADE,
  deliverable_id text REFERENCES public.portal_deliverables(id) ON DELETE SET NULL,
  project_id text REFERENCES public.portal_projects(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  campaign text NOT NULL DEFAULT '',
  channel text NOT NULL CHECK (channel IN ('Instagram', 'LinkedIn', 'YouTube', 'Meta Ads', 'Site / Landing', 'E-mail')),
  format text NOT NULL CHECK (format IN ('carousel', 'video', 'image', 'copy', 'document')),
  date text NOT NULL,
  time text NOT NULL DEFAULT '10:00',
  status text NOT NULL CHECK (status IN ('in_production', 'waiting_approval', 'adjustment_requested', 'approved', 'scheduled', 'published')),
  caption text,
  preview_image_url text,
  published_url text,
  reschedule_request jsonb,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_portal_calendar_brand_date ON public.portal_calendar_publications (brand_id, date ASC);

DROP TRIGGER IF EXISTS trg_portal_calendar_updated ON public.portal_calendar_publications;
CREATE TRIGGER trg_portal_calendar_updated
  BEFORE UPDATE ON public.portal_calendar_publications
  FOR EACH ROW EXECUTE FUNCTION public.portal_set_updated_at();

-- 11. Brand Results & Monthly Reports
CREATE TABLE IF NOT EXISTS public.portal_brand_results (
  brand_id text PRIMARY KEY REFERENCES public.portal_brands(id) ON DELETE CASCADE,
  last_updated_at timestamptz NOT NULL DEFAULT now(),
  period_label text NOT NULL DEFAULT '',
  kpis jsonb NOT NULL DEFAULT '{}'::jsonb,
  timeline jsonb NOT NULL DEFAULT '[]'::jsonb,
  channels jsonb NOT NULL DEFAULT '[]'::jsonb,
  goals jsonb NOT NULL DEFAULT '[]'::jsonb,
  top_content jsonb NOT NULL DEFAULT '[]'::jsonb,
  agency_analysis jsonb NOT NULL DEFAULT '{}'::jsonb,
  unavailable_metrics jsonb NOT NULL DEFAULT '[]'::jsonb,
  reports jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_portal_brand_results_updated ON public.portal_brand_results;
CREATE TRIGGER trg_portal_brand_results_updated
  BEFORE UPDATE ON public.portal_brand_results
  FOR EACH ROW EXECUTE FUNCTION public.portal_set_updated_at();

-- 12. Conversations & Messages
CREATE TABLE IF NOT EXISTS public.portal_conversations (
  id text PRIMARY KEY CHECK (id ~ '^[a-zA-Z0-9_-]{1,128}$'),
  brand_id text NOT NULL REFERENCES public.portal_brands(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN ('project', 'deliverable', 'general', 'meeting')),
  related_id text,
  related_label text,
  related_project_id text REFERENCES public.portal_projects(id) ON DELETE SET NULL,
  related_deliverable_id text REFERENCES public.portal_deliverables(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  owner_name text NOT NULL DEFAULT '',
  participant_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'in_progress', 'waiting_alignment', 'resolved')),
  out_of_scope boolean NOT NULL DEFAULT false,
  pinned boolean NOT NULL DEFAULT false,
  archived boolean NOT NULL DEFAULT false,
  unread_count integer NOT NULL DEFAULT 0 CHECK (unread_count >= 0),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_portal_conversations_brand_updated ON public.portal_conversations (brand_id, updated_at DESC);

DROP TRIGGER IF EXISTS trg_portal_conversations_updated ON public.portal_conversations;
CREATE TRIGGER trg_portal_conversations_updated
  BEFORE UPDATE ON public.portal_conversations
  FOR EACH ROW EXECUTE FUNCTION public.portal_set_updated_at();

CREATE TABLE IF NOT EXISTS public.portal_messages (
  id text PRIMARY KEY CHECK (id ~ '^[a-zA-Z0-9_-]{1,128}$'),
  conversation_id text NOT NULL REFERENCES public.portal_conversations(id) ON DELETE CASCADE,
  brand_id text NOT NULL REFERENCES public.portal_brands(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  author_name text NOT NULL,
  author_org text NOT NULL CHECK (author_org IN ('client', 'agency')),
  text text NOT NULL DEFAULT '',
  mentions jsonb NOT NULL DEFAULT '[]'::jsonb,
  attachment_name text,
  attachment_type text CHECK (attachment_type IS NULL OR attachment_type IN ('pdf', 'image', 'audio', 'file')),
  attachment_size text,
  attachment_preview_url text,
  attachment_storage_path text,
  audio_duration_sec integer,
  reply_to jsonb,
  reactions jsonb NOT NULL DEFAULT '[]'::jsonb,
  pinned boolean NOT NULL DEFAULT false,
  edited boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_portal_messages_conv_created ON public.portal_messages (conversation_id, created_at ASC);

DROP TRIGGER IF EXISTS trg_portal_messages_updated ON public.portal_messages;
CREATE TRIGGER trg_portal_messages_updated
  BEFORE UPDATE ON public.portal_messages
  FOR EACH ROW EXECUTE FUNCTION public.portal_set_updated_at();

-- 13. Invoices & Contracts
CREATE TABLE IF NOT EXISTS public.portal_invoices (
  id text PRIMARY KEY CHECK (id ~ '^[a-zA-Z0-9_-]{1,128}$'),
  brand_id text NOT NULL REFERENCES public.portal_brands(id) ON DELETE CASCADE,
  number text NOT NULL,
  project_name text NOT NULL DEFAULT '',
  period text NOT NULL DEFAULT '',
  period_label text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  installment_label text NOT NULL DEFAULT '',
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  due_date text NOT NULL,
  paid_at text,
  status text NOT NULL CHECK (status IN ('open', 'upcoming', 'overdue', 'awaiting_confirmation', 'paid')),
  payment_methods jsonb NOT NULL DEFAULT '{}'::jsonb,
  receipt jsonb,
  fiscal_note jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_portal_invoices_brand_due ON public.portal_invoices (brand_id, due_date DESC);

DROP TRIGGER IF EXISTS trg_portal_invoices_updated ON public.portal_invoices;
CREATE TRIGGER trg_portal_invoices_updated
  BEFORE UPDATE ON public.portal_invoices
  FOR EACH ROW EXECUTE FUNCTION public.portal_set_updated_at();

CREATE TABLE IF NOT EXISTS public.portal_contracts (
  id text PRIMARY KEY CHECK (id ~ '^[a-zA-Z0-9_-]{1,128}$'),
  brand_id text NOT NULL REFERENCES public.portal_brands(id) ON DELETE CASCADE,
  title text NOT NULL,
  type text NOT NULL CHECK (type IN ('Contrato', 'Proposta aprovada', 'Aditivo de escopo')),
  signed_at text NOT NULL,
  valid_until text NOT NULL DEFAULT '',
  monthly_value numeric(12,2) NOT NULL DEFAULT 0 CHECK (monthly_value >= 0),
  file_size_bytes bigint NOT NULL DEFAULT 0 CHECK (file_size_bytes >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_portal_contracts_brand ON public.portal_contracts (brand_id, signed_at DESC);

DROP TRIGGER IF EXISTS trg_portal_contracts_updated ON public.portal_contracts;
CREATE TRIGGER trg_portal_contracts_updated
  BEFORE UPDATE ON public.portal_contracts
  FOR EACH ROW EXECUTE FUNCTION public.portal_set_updated_at();

-- 14. Files
CREATE TABLE IF NOT EXISTS public.portal_files (
  id text PRIMARY KEY CHECK (id ~ '^[a-zA-Z0-9_-]{1,128}$'),
  brand_id text NOT NULL REFERENCES public.portal_brands(id) ON DELETE CASCADE,
  project_id text REFERENCES public.portal_projects(id) ON DELETE SET NULL,
  project_name text NOT NULL DEFAULT '',
  name text NOT NULL,
  category text NOT NULL CHECK (category IN ('Marca', 'Entregas finais', 'Relatórios', 'Contratos', 'Documentos')),
  file_type text NOT NULL CHECK (file_type IN ('PDF', 'JPG', 'MP4', 'PNG', 'SVG', 'DOCX')),
  size_bytes bigint NOT NULL DEFAULT 0 CHECK (size_bytes >= 0),
  version text NOT NULL DEFAULT 'v1',
  is_current_valid boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  approved_by text,
  period text NOT NULL DEFAULT '',
  preview_url text,
  download_url text,
  storage_path text,
  mime_type text,
  uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  previous_versions jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_portal_files_brand_updated ON public.portal_files (brand_id, updated_at DESC);

DROP TRIGGER IF EXISTS trg_portal_files_updated ON public.portal_files;
CREATE TRIGGER trg_portal_files_updated
  BEFORE UPDATE ON public.portal_files
  FOR EACH ROW EXECUTE FUNCTION public.portal_set_updated_at();

-- 15. Notifications + Per-User Read State
CREATE TABLE IF NOT EXISTS public.portal_notifications (
  id text PRIMARY KEY CHECK (id ~ '^[a-zA-Z0-9_-]{1,128}$'),
  brand_id text NOT NULL REFERENCES public.portal_brands(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN ('approval', 'project_status', 'comment', 'new_version', 'deadline', 'report', 'financial')),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  requires_action boolean NOT NULL DEFAULT false,
  group_key text NOT NULL DEFAULT '',
  target_section text NOT NULL DEFAULT 'overview',
  target_item_id text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_portal_notifications_brand_created ON public.portal_notifications (brand_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.portal_notification_reads (
  notification_id text NOT NULL REFERENCES public.portal_notifications(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (notification_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_portal_notification_reads_user ON public.portal_notification_reads (user_id);
