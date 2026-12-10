-- ============================================================================
-- Eagle OS — Portal do Cliente: Miniaturas no Storage para Arquivos (v1)
-- Prefixo: 202612090501_ (idempotente, apenas objetos portal_*)
-- ============================================================================

ALTER TABLE public.portal_files
  ADD COLUMN IF NOT EXISTS thumbnail_storage_path text;

COMMENT ON COLUMN public.portal_files.thumbnail_storage_path IS
  'Caminho codificado (<bucket>:<objectPath>) da miniatura leve gerada no cliente e armazenada no Supabase Storage (sem base64 no banco).';
