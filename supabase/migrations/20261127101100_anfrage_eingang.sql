-- Etappe 3: Anfrage und Protokoll „angelegt“ in einer Transaktion.
-- Auf Supabase anwendbar. Legt auth.uid() nicht an und legt die Rolle
-- service_role nicht an: die gibt es dort schon. Lokal legt sie das
-- Testskript an, bevor diese Datei läuft.
-- EXECUTE nur für service_role. anon und authenticated bleiben außen.
-- Die Firma setzt die Anwendung, nicht der Aufrufer der HTTP-Schnittstelle.
-- Der Status ist immer neu. Bestehende RLS-Policies bleiben erzwungen.

CREATE OR REPLACE FUNCTION public.lege_anfrage_an(
  p_inquiry_id uuid,
  p_company_id uuid,
  p_origin text,
  p_category text,
  p_urgency text,
  p_customer_name text,
  p_customer_email text,
  p_customer_phone text,
  p_subject text,
  p_raw_text text,
  p_summary text,
  p_reply_draft text,
  p_event_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_inquiry_id IS NULL OR p_event_id IS NULL OR p_company_id IS NULL THEN
    RAISE EXCEPTION 'Kennung fehlt' USING ERRCODE = 'check_violation';
  END IF;

  IF p_origin NOT IN ('formular', 'mail', 'telefon') THEN
    RAISE EXCEPTION 'Ungültiger Kanal' USING ERRCODE = 'check_violation';
  END IF;

  IF btrim(coalesce(p_customer_name, '')) = ''
     OR btrim(coalesce(p_subject, '')) = ''
     OR btrim(coalesce(p_raw_text, '')) = ''
     OR btrim(coalesce(p_summary, '')) = ''
     OR coalesce(p_reply_draft, '') = ''
  THEN
    RAISE EXCEPTION 'Pflichtfeld fehlt' USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO public.inquiries (
    id,
    company_id,
    origin,
    category,
    urgency,
    status,
    customer_name,
    customer_email,
    customer_phone,
    subject,
    raw_text,
    summary,
    reply_draft
  ) VALUES (
    p_inquiry_id,
    p_company_id,
    p_origin,
    p_category,
    p_urgency,
    'neu',
    btrim(p_customer_name),
    coalesce(p_customer_email, ''),
    coalesce(p_customer_phone, ''),
    btrim(p_subject),
    btrim(p_raw_text),
    btrim(p_summary),
    p_reply_draft
  );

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
    p_company_id,
    NULL,
    'angelegt',
    'Eingang angelegt, Status neu'
  );

  RETURN p_inquiry_id;
END;
$$;

REVOKE ALL ON FUNCTION public.lege_anfrage_an(uuid, uuid, text, text, text, text, text, text, text, text, text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.lege_anfrage_an(uuid, uuid, text, text, text, text, text, text, text, text, text, text, uuid) FROM anon;
REVOKE ALL ON FUNCTION public.lege_anfrage_an(uuid, uuid, text, text, text, text, text, text, text, text, text, text, uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.lege_anfrage_an(uuid, uuid, text, text, text, text, text, text, text, text, text, text, uuid) TO service_role;

GRANT USAGE ON SCHEMA public TO service_role;

COMMENT ON FUNCTION public.lege_anfrage_an(uuid, uuid, text, text, text, text, text, text, text, text, text, text, uuid) IS
  'Legt eine Anfrage mit Status neu und das Protokoll angelegt an. Nur service_role.';
