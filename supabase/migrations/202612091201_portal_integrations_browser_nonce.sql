-- ============================================================================
-- Eagle OS — Portal do Cliente: Nonce de navegador no state OAuth (anti-CSRF)
-- Prefixo: 202612091201_
-- Idempotente. Altera apenas portal_integration_oauth_states.
-- ============================================================================

ALTER TABLE public.portal_integration_oauth_states
  ADD COLUMN IF NOT EXISTS browser_nonce_hash text;
