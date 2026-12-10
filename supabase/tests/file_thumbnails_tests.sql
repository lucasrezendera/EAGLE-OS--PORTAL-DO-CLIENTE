-- ============================================================================
-- Eagle OS — Portal do Cliente: Testes de Miniaturas em portal_files
-- Executável em transação (BEGIN ... ROLLBACK) sem alterar o banco real.
-- ============================================================================

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'portal_files'
      AND column_name = 'thumbnail_storage_path'
  ) THEN
    RAISE EXCEPTION 'Coluna portal_files.thumbnail_storage_path não encontrada';
  END IF;
END $$;

ROLLBACK;
