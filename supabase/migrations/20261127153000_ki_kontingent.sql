-- Missbrauchsschutz: Zählzeilen für Live-xAI.
-- Auf Supabase anwendbar. Legt die Rolle service_role nicht an.
-- EXECUTE nur für service_role. anon und authenticated bleiben außen.
-- Die Tabelle speichert nur einen Hash, nie die Klartext-IP.
-- RLS ist erzwungen und hat keine Policy. Der Eigentümer der
-- SECURITY-DEFINER-Funktion umgeht das als Superuser, wie bei lege_anfrage_an.

CREATE TABLE IF NOT EXISTS public.ki_kontingent (
  tag date NOT NULL,
  ip_hash text NOT NULL CHECK (ip_hash ~ '^[0-9a-f]{64}$'),
  erstellt_am timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ki_kontingent_tag_idx
  ON public.ki_kontingent (tag);

CREATE INDEX IF NOT EXISTS ki_kontingent_ip_idx
  ON public.ki_kontingent (ip_hash, erstellt_am);

ALTER TABLE public.ki_kontingent ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ki_kontingent FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.ki_kontingent FROM PUBLIC;
REVOKE ALL ON TABLE public.ki_kontingent FROM anon;
REVOKE ALL ON TABLE public.ki_kontingent FROM authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.ki_kontingent TO service_role;

CREATE OR REPLACE FUNCTION public.verbrauche_ki_kontingent(
  p_ip_hash text,
  p_tageslimit integer,
  p_ip_limit integer,
  p_ip_fenster_sekunden integer
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tag date;
  v_tag_anzahl bigint;
  v_ip_anzahl bigint;
BEGIN
  IF p_ip_hash IS NULL OR p_ip_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'ip_hash ungültig' USING ERRCODE = 'check_violation';
  END IF;

  IF p_tageslimit IS NULL OR p_tageslimit < 1
     OR p_ip_limit IS NULL OR p_ip_limit < 1
     OR p_ip_fenster_sekunden IS NULL OR p_ip_fenster_sekunden < 1 THEN
    RAISE EXCEPTION 'Grenze ungültig' USING ERRCODE = 'check_violation';
  END IF;

  v_tag := (timezone('Europe/Berlin', now()))::date;
  PERFORM pg_advisory_xact_lock(hashtext('ki-kontingent'), hashtext(v_tag::text));

  SELECT count(*) INTO v_tag_anzahl
  FROM public.ki_kontingent
  WHERE tag = v_tag;

  IF v_tag_anzahl >= p_tageslimit THEN
    RETURN 'tageslimit';
  END IF;

  SELECT count(*) INTO v_ip_anzahl
  FROM public.ki_kontingent
  WHERE ip_hash = p_ip_hash
    AND erstellt_am > now() - make_interval(secs => p_ip_fenster_sekunden);

  IF v_ip_anzahl >= p_ip_limit THEN
    RETURN 'ip-limit';
  END IF;

  INSERT INTO public.ki_kontingent (tag, ip_hash)
  VALUES (v_tag, p_ip_hash);

  RETURN 'ok';
END;
$$;

REVOKE ALL ON FUNCTION public.verbrauche_ki_kontingent(text, integer, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.verbrauche_ki_kontingent(text, integer, integer, integer) FROM anon;
REVOKE ALL ON FUNCTION public.verbrauche_ki_kontingent(text, integer, integer, integer) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.verbrauche_ki_kontingent(text, integer, integer, integer) TO service_role;

GRANT USAGE ON SCHEMA public TO service_role;

COMMENT ON TABLE public.ki_kontingent IS
  'Zählzeilen für Live-xAI. Nur ein Hash, keine Klartext-IP. Kein Zugriff für anon oder authenticated.';

COMMENT ON FUNCTION public.verbrauche_ki_kontingent(text, integer, integer, integer) IS
  'Zählt einen Live-xAI-Versuch. Liefert ok, tageslimit oder ip-limit. Nur service_role.';
