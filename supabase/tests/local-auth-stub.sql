-- Lokales Testharnisch für Vanilla-Postgres (CI und `psql -d bachtal_test`).
-- Nicht auf dem gehosteten Supabase ausführen: dort gibt es auth.uid(),
-- auth.users und die Rollen anon/authenticated bereits.
--
-- Die Rollen legt scripts/apply-migrations.mjs an, falls sie fehlen
-- (CREATE ROLE darf nicht in einer Transaktion stehen). Diese Datei
-- schaltet BYPASSRLS aus und stellt auth.uid() bereit.

ALTER ROLE anon NOLOGIN NOBYPASSRLS;
ALTER ROLE authenticated NOLOGIN NOBYPASSRLS;

CREATE SCHEMA IF NOT EXISTS auth;

CREATE TABLE IF NOT EXISTS auth.users (
  id uuid PRIMARY KEY,
  email text UNIQUE
);

CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

GRANT USAGE ON SCHEMA auth TO anon, authenticated;
REVOKE ALL ON FUNCTION auth.uid() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
