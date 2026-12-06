-- Demo-Konten nur für die lokale Testdatenbank (minimales auth.users).
-- Auf dem gehosteten Supabase legt scripts/seed-auth-users.mjs die Konten an.
-- Dieselbe UUID muss in beiden Welten gelten, damit Profile und Saat passen.

INSERT INTO auth.users (id, email) VALUES
  ('20000000-0000-4000-8000-000000000001', 'buero@bachtal-shk.example'),
  ('20000000-0000-4000-8000-000000000002', 'buero@lindenhof-haustechnik.example')
ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email;
