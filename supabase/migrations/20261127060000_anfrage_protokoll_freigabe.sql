-- Etappe 2: Protokoll um Entwurfsfassung, Freigabe, Status und simulierte Sendung.
-- Auf Supabase anwendbar. Legt auth.uid() nicht an.
-- Bestehende Saat-Zeilen behalten die Aktion „angelegt“ und detail NULL.

ALTER TABLE public.inquiry_events
  ADD COLUMN IF NOT EXISTS detail text;

COMMENT ON COLUMN public.inquiry_events.detail IS
  'Protokollierte Fassung: Freigabetext, neuer Entwurf, Statuswechsel oder Hinweis zur simulierten Sendung.';

-- DROP und ADD in einem Block: schlägt ADD fehl, bleibt der alte Check stehen.
-- apply-migrations.mjs führt jede Anweisung für sich aus und committed sie.
DO $$
DECLARE
  constraint_name text;
BEGIN
  FOR constraint_name IN
    SELECT con.conname
    FROM pg_constraint AS con
    JOIN pg_class AS rel ON rel.oid = con.conrelid
    JOIN pg_namespace AS nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'inquiry_events'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%action%'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.inquiry_events DROP CONSTRAINT %I',
      constraint_name
    );
  END LOOP;

  ALTER TABLE public.inquiry_events
    ADD CONSTRAINT inquiry_events_action_check
    CHECK (action IN (
      'angelegt',
      'entwurf_geaendert',
      'freigegeben',
      'status_geaendert',
      'sendung_simuliert'
    ));
END $$;

-- Zusätzliche Sicherung in der Datenbank. Die Anwendung prüft dieselbe Regel vorher.
-- Die Anfragezeile wird vor der Prüfung gesperrt, damit eine parallele
-- Entwurfsänderung die Freigabe nicht unterläuft.
CREATE OR REPLACE FUNCTION public.inquiry_events_reject_sendung_ohne_freigabe()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_reply_draft text;
BEGIN
  IF NEW.action IS DISTINCT FROM 'sendung_simuliert' THEN
    RETURN NEW;
  END IF;

  SELECT inquiry.reply_draft
    INTO v_reply_draft
  FROM public.inquiries AS inquiry
  WHERE inquiry.id = NEW.inquiry_id
    AND inquiry.company_id = NEW.company_id
  FOR UPDATE;

  IF NOT FOUND OR NOT EXISTS (
    SELECT 1
    FROM public.inquiry_events AS previous
    WHERE previous.inquiry_id = NEW.inquiry_id
      AND previous.company_id = NEW.company_id
      AND previous.action = 'freigegeben'
      AND previous.detail = v_reply_draft
  ) THEN
    RAISE EXCEPTION 'Sendung simulieren ist nur nach Freigabe des aktuellen Entwurfs erlaubt'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.inquiry_events_reject_sendung_ohne_freigabe() FROM PUBLIC;

DROP TRIGGER IF EXISTS inquiry_events_sendung_nur_nach_freigabe
  ON public.inquiry_events;

CREATE TRIGGER inquiry_events_sendung_nur_nach_freigabe
  BEFORE INSERT ON public.inquiry_events
  FOR EACH ROW
  EXECUTE FUNCTION public.inquiry_events_reject_sendung_ohne_freigabe();

-- Einfügen nur als die angemeldete Person und nur für eine Anfrage derselben Firma.
-- UPDATE auf inquiry_events ist nicht vergeben, deshalb keine UPDATE-Policy.
DROP POLICY IF EXISTS inquiry_events_insert_own ON public.inquiry_events;
CREATE POLICY inquiry_events_insert_own
  ON public.inquiry_events
  FOR INSERT
  TO authenticated
  WITH CHECK (
    actor_user_id = auth.uid()
    AND company_id = public.current_company_id()
    AND EXISTS (
      SELECT 1
      FROM public.inquiries AS inquiry
      WHERE inquiry.id = inquiry_events.inquiry_id
        AND inquiry.company_id = inquiry_events.company_id
    )
  );

-- Eine Transaktion: Anfragezeile und Protokoll, oder keins von beiden.
-- SECURITY INVOKER, damit die Rechte und die Policies der angemeldeten Person gelten.
-- actor_user_id kommt nur aus auth.uid(), nicht aus einem Parameter.
CREATE OR REPLACE FUNCTION public.schreibe_anfrage_aenderung(
  p_inquiry_id uuid,
  p_company_id uuid,
  p_reply_draft text,
  p_status text,
  p_action text,
  p_detail text,
  p_event_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_company_id uuid;
BEGIN
  IF p_reply_draft IS NULL AND p_status IS NULL AND p_action IS NULL THEN
    RAISE EXCEPTION 'Keine Änderung' USING ERRCODE = 'check_violation';
  END IF;

  SELECT inquiry.company_id
    INTO v_company_id
  FROM public.inquiries AS inquiry
  WHERE inquiry.id = p_inquiry_id
    AND inquiry.company_id = p_company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Anfrage nicht gefunden' USING ERRCODE = 'no_data_found';
  END IF;

  IF p_reply_draft IS NOT NULL THEN
    UPDATE public.inquiries
    SET reply_draft = p_reply_draft,
        updated_at = now()
    WHERE id = p_inquiry_id
      AND company_id = v_company_id;
  END IF;

  IF p_action IS NOT NULL THEN
    IF p_event_id IS NULL THEN
      RAISE EXCEPTION 'Ereignis ohne Kennung' USING ERRCODE = 'check_violation';
    END IF;

    INSERT INTO public.inquiry_events (
      id,
      inquiry_id,
      company_id,
      actor_user_id,
      action,
      detail
    ) VALUES (
      p_event_id,
      p_inquiry_id,
      v_company_id,
      auth.uid(),
      p_action,
      p_detail
    );
  END IF;

  IF p_status IS NOT NULL THEN
    UPDATE public.inquiries
    SET status = p_status,
        updated_at = now()
    WHERE id = p_inquiry_id
      AND company_id = v_company_id;
  END IF;
END $$;

REVOKE ALL ON FUNCTION public.schreibe_anfrage_aenderung(uuid, uuid, text, text, text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.schreibe_anfrage_aenderung(uuid, uuid, text, text, text, text, uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.schreibe_anfrage_aenderung(uuid, uuid, text, text, text, text, uuid) TO authenticated;
