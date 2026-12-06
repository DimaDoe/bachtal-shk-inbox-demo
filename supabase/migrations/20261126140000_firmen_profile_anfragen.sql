-- Etappe 1: Firmen, Profile, Anfragen, Protokoll und Mandantentrennung.
-- Auf Supabase anwendbar: auth.uid() und die Rollen anon/authenticated
-- existieren dort bereits. Kein eigenes CREATE FUNCTION auth.uid().

CREATE TABLE IF NOT EXISTS public.companies (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies (id) ON DELETE RESTRICT,
  role text NOT NULL CHECK (role IN ('buero')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.inquiries (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES public.companies (id) ON DELETE RESTRICT,
  origin text NOT NULL CHECK (origin IN ('formular', 'mail', 'telefon')),
  category text NOT NULL CHECK (category IN (
    'notdienst',
    'heizungstausch',
    'wartung',
    'bafa',
    'reklamation'
  )),
  urgency text NOT NULL CHECK (urgency IN ('hoch', 'mittel', 'niedrig')),
  status text NOT NULL CHECK (status IN ('neu', 'in_arbeit', 'erledigt')),
  customer_name text NOT NULL,
  customer_email text NOT NULL,
  customer_phone text NOT NULL,
  subject text NOT NULL,
  raw_text text NOT NULL,
  summary text NOT NULL,
  reply_draft text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.inquiry_events (
  id uuid PRIMARY KEY,
  inquiry_id uuid NOT NULL REFERENCES public.inquiries (id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies (id) ON DELETE RESTRICT,
  actor_user_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  action text NOT NULL CHECK (action IN ('angelegt')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS inquiries_company_id_idx
  ON public.inquiries (company_id);

CREATE INDEX IF NOT EXISTS inquiry_events_company_id_idx
  ON public.inquiry_events (company_id);

CREATE INDEX IF NOT EXISTS profiles_company_id_idx
  ON public.profiles (company_id);

-- Liest nur die Firma des aktuellen auth.uid(). Keine Parameter, kein Nutzereingriff.
-- search_path ist fest. SECURITY DEFINER, damit die Profil-Policy sich nicht selbst sperrt.
CREATE OR REPLACE FUNCTION public.current_company_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.company_id
  FROM public.profiles AS p
  WHERE p.user_id = auth.uid()
$$;

REVOKE ALL ON FUNCTION public.current_company_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_company_id() TO anon, authenticated;

ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inquiry_events ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.companies FORCE ROW LEVEL SECURITY;
ALTER TABLE public.profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.inquiries FORCE ROW LEVEL SECURITY;
ALTER TABLE public.inquiry_events FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS companies_select_own ON public.companies;
CREATE POLICY companies_select_own
  ON public.companies
  FOR SELECT
  TO authenticated
  USING (id = public.current_company_id());

DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (company_id = public.current_company_id());

DROP POLICY IF EXISTS inquiries_select_own ON public.inquiries;
CREATE POLICY inquiries_select_own
  ON public.inquiries
  FOR SELECT
  TO authenticated
  USING (company_id = public.current_company_id());

DROP POLICY IF EXISTS inquiries_insert_own ON public.inquiries;
CREATE POLICY inquiries_insert_own
  ON public.inquiries
  FOR INSERT
  TO authenticated
  WITH CHECK (company_id = public.current_company_id());

DROP POLICY IF EXISTS inquiries_update_own ON public.inquiries;
CREATE POLICY inquiries_update_own
  ON public.inquiries
  FOR UPDATE
  TO authenticated
  USING (company_id = public.current_company_id())
  WITH CHECK (company_id = public.current_company_id());

DROP POLICY IF EXISTS inquiries_delete_own ON public.inquiries;
CREATE POLICY inquiries_delete_own
  ON public.inquiries
  FOR DELETE
  TO authenticated
  USING (company_id = public.current_company_id());

DROP POLICY IF EXISTS inquiry_events_select_own ON public.inquiry_events;
CREATE POLICY inquiry_events_select_own
  ON public.inquiry_events
  FOR SELECT
  TO authenticated
  USING (company_id = public.current_company_id());

DROP POLICY IF EXISTS inquiry_events_insert_own ON public.inquiry_events;
CREATE POLICY inquiry_events_insert_own
  ON public.inquiry_events
  FOR INSERT
  TO authenticated
  WITH CHECK (company_id = public.current_company_id());

GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT ON TABLE public.companies TO anon, authenticated;
GRANT SELECT ON TABLE public.profiles TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.inquiries TO anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.inquiry_events TO anon, authenticated;
