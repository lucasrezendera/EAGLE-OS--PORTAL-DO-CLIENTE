-- ============================================================================
-- Eagle OS — Portal do Cliente: Leituras por usuário (notificações & conversas)
-- e estrutura de disparo de notificações externas (e-mail / WhatsApp).
-- Prefixo estrito portal_* no schema public (sem colisão com TEDx Hub).
-- ============================================================================

-- 1. Garantir UPDATE em portal_notification_reads para UPSERT idempotente
DROP POLICY IF EXISTS portal_notification_reads_update ON public.portal_notification_reads;
CREATE POLICY portal_notification_reads_update ON public.portal_notification_reads
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

GRANT UPDATE ON public.portal_notification_reads TO authenticated;

-- 2. Estado de leitura de conversas por usuário (portal_conversation_reads)
CREATE TABLE IF NOT EXISTS public.portal_conversation_reads (
  conversation_id text NOT NULL REFERENCES public.portal_conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  last_read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_portal_conversation_reads_user
  ON public.portal_conversation_reads (user_id, last_read_at DESC);

ALTER TABLE public.portal_conversation_reads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS portal_conversation_reads_select ON public.portal_conversation_reads;
CREATE POLICY portal_conversation_reads_select ON public.portal_conversation_reads
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS portal_conversation_reads_insert ON public.portal_conversation_reads;
CREATE POLICY portal_conversation_reads_insert ON public.portal_conversation_reads
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.portal_conversations c
      WHERE c.id = conversation_id
        AND (public.portal_is_system_admin() OR public.portal_is_brand_member(c.brand_id))
    )
  );

DROP POLICY IF EXISTS portal_conversation_reads_update ON public.portal_conversation_reads;
CREATE POLICY portal_conversation_reads_update ON public.portal_conversation_reads
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS portal_conversation_reads_delete ON public.portal_conversation_reads;
CREATE POLICY portal_conversation_reads_delete ON public.portal_conversation_reads
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.portal_conversation_reads TO authenticated;

-- 3. RPC para calcular contador de não lidas por usuário/conversa na marca
CREATE OR REPLACE FUNCTION public.portal_get_conversation_unread_counts(p_brand_id text)
RETURNS TABLE (conversation_id text, unread_count integer)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    c.id AS conversation_id,
    COUNT(m.id)::integer AS unread_count
  FROM public.portal_conversations c
  LEFT JOIN public.portal_conversation_reads r
    ON r.conversation_id = c.id
   AND r.user_id = auth.uid()
  LEFT JOIN public.portal_messages m
    ON m.conversation_id = c.id
   AND m.author_id <> auth.uid()
   AND (r.last_read_at IS NULL OR m.created_at > r.last_read_at)
  WHERE c.brand_id = p_brand_id
  GROUP BY c.id;
$$;

GRANT EXECUTE ON FUNCTION public.portal_get_conversation_unread_counts(text) TO authenticated;

-- 4. Log/idempotência de envios externos (e-mail / WhatsApp) pela Edge Function notify
CREATE TABLE IF NOT EXISTS public.portal_notification_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id text NOT NULL REFERENCES public.portal_notifications(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('email', 'whatsapp')),
  provider text NOT NULL DEFAULT 'none',
  status text NOT NULL CHECK (status IN ('sent', 'skipped', 'failed')),
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (notification_id, user_id, channel)
);

CREATE INDEX IF NOT EXISTS idx_portal_notification_deliveries_notif
  ON public.portal_notification_deliveries (notification_id, channel);

ALTER TABLE public.portal_notification_deliveries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS portal_notification_deliveries_select ON public.portal_notification_deliveries;
CREATE POLICY portal_notification_deliveries_select ON public.portal_notification_deliveries
  FOR SELECT TO authenticated
  USING (public.portal_is_system_admin());

GRANT SELECT ON public.portal_notification_deliveries TO authenticated;

-- 5. Trigger opcional não-bloqueante para chamar a Edge Function `notify` via pg_net
-- (Ativa apenas se `app.settings.notify_webhook_url` estiver configurada no Postgres;
--  alternativamente, configure um Database Webhook no Supabase Studio.)
CREATE OR REPLACE FUNCTION public.portal_dispatch_notification_webhook()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_url text;
  v_secret text;
  v_headers jsonb;
BEGIN
  v_url := NULLIF(btrim(COALESCE(current_setting('app.settings.notify_webhook_url', true), '')), '');
  IF v_url IS NULL THEN
    RETURN NEW;
  END IF;

  IF to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') IS NULL THEN
    RETURN NEW;
  END IF;

  v_secret := NULLIF(btrim(COALESCE(current_setting('app.settings.notify_webhook_secret', true), '')), '');
  v_headers := jsonb_build_object('Content-Type', 'application/json');
  IF v_secret IS NOT NULL THEN
    v_headers := v_headers || jsonb_build_object('x-webhook-secret', v_secret);
  END IF;

  BEGIN
    PERFORM net.http_post(
      url := v_url,
      body := jsonb_build_object(
        'type', 'INSERT',
        'table', 'portal_notifications',
        'schema', 'public',
        'record', to_jsonb(NEW)
      ),
      headers := v_headers
    );
  EXCEPTION WHEN OTHERS THEN
    -- Nunca bloqueia a gravação da notificação no portal caso o webhook falhe
    NULL;
  END;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_portal_notifications_dispatch_webhook ON public.portal_notifications;
CREATE TRIGGER trg_portal_notifications_dispatch_webhook
  AFTER INSERT ON public.portal_notifications
  FOR EACH ROW
  EXECUTE FUNCTION public.portal_dispatch_notification_webhook();

-- 6. Adicionar portal_conversation_reads à publicação supabase_realtime
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'portal_conversation_reads'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.portal_conversation_reads;
    END IF;
  END IF;
END $$;
