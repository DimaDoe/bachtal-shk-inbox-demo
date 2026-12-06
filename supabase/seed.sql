-- Feste UUIDs für Etappe 1. Dieselben Werte stehen in den RLS-Tests.
-- Firmen
--   Bachtal SHK:              10000000-0000-4000-8000-000000000001
--   Lindenhof Haustechnik:    10000000-0000-4000-8000-000000000002
-- Demo-User (auth.users, lokal über das Testharnisch, in der Cloud über das Seed-Skript)
--   buero@bachtal-shk.example:            20000000-0000-4000-8000-000000000001
--   buero@lindenhof-haustechnik.example:  20000000-0000-4000-8000-000000000002
-- Bachtal-Anfragen 30000000-…-0001 bis 0005, Lindenhof 0006.
-- Protokoll 40000000-…-0001 bis 0006, Aktion nur „angelegt“. Kein Versand.

INSERT INTO public.companies (id, name) VALUES
  ('10000000-0000-4000-8000-000000000001', 'Bachtal SHK'),
  ('10000000-0000-4000-8000-000000000002', 'Lindenhof Haustechnik')
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;

INSERT INTO public.profiles (user_id, company_id, role) VALUES
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'buero'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'buero')
ON CONFLICT (user_id) DO UPDATE SET
  company_id = EXCLUDED.company_id,
  role = EXCLUDED.role;

INSERT INTO public.inquiries (
  id, company_id, origin, category, urgency, status,
  customer_name, customer_email, customer_phone,
  subject, raw_text, summary, reply_draft, created_at, updated_at
) VALUES
  (
    '30000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    'telefon', 'notdienst', 'hoch', 'neu',
    'Erika Sommer', 'erika.sommer@example.com', '030 00000001',
    'Heizung ausgefallen',
    'Guten Tag, seit gestern Abend ist die Heizung im Einfamilienhaus kalt und es gibt kein warmes Wasser. Bitte um einen Notdienst.',
    'Notdienst: Heizungsausfall im Einfamilienhaus, kein Warmwasser seit gestern Abend.',
    'Guten Tag Frau Sommer, wir haben Ihre Störung aufgenommen und melden uns mit einem Termin aus dem Notdienst. Diese Nachricht ist nur ein Entwurf und wurde nicht versendet.',
    '2026-11-26 08:15:00+00',
    '2026-11-26 08:15:00+00'
  ),
  (
    '30000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001',
    'formular', 'heizungstausch', 'mittel', 'neu',
    'Jonas Keller', 'jonas.keller@example.com', '030 00000002',
    'Angebot Wärmepumpe',
    'Wir möchten die Gasheizung von 1998 gegen eine Wärmepumpe tauschen und bitten um ein Angebot für unser Reihenhaus.',
    'Wunsch nach einem Angebot für den Heizungstausch auf eine Wärmepumpe, Baujahr 1998.',
    'Guten Tag Herr Keller, danke für Ihre Anfrage zum Heizungstausch. Wir stellen einen Entwurf für ein Angebot zusammen. Diese Nachricht wurde nicht versendet.',
    '2026-11-25 11:00:00+00',
    '2026-11-25 11:00:00+00'
  ),
  (
    '30000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000001',
    'mail', 'wartung', 'niedrig', 'in_arbeit',
    'Petra Lang', 'petra.lang@example.com', '030 00000003',
    'Jährliche Wartung',
    'Bitte um einen Termin für die jährliche Wartung der Gastherme im Frühjahr.',
    'Terminanfrage für die jährliche Wartung der Gastherme.',
    'Guten Tag Frau Lang, wir schlagen einen Wartungstermin vor. Diese Nachricht ist ein Entwurf und wurde nicht versendet.',
    '2026-11-24 09:30:00+00',
    '2026-11-24 09:30:00+00'
  ),
  (
    '30000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000001',
    'formular', 'bafa', 'mittel', 'neu',
    'Cem Yilmaz', 'cem.yilmaz@example.com', '030 00000004',
    'Frage zur BAFA-Förderung',
    'Ist der geplante Tausch unserer alten Heizung gegen eine Wärmepumpe über die BAFA förderfähig?',
    'Frage, ob der geplante Wärmepumpentausch BAFA-förderfähig ist.',
    'Guten Tag Herr Yilmaz, wir sehen uns Ihre Förderfrage an und fassen die nächsten Schritte zusammen. Diese Nachricht wurde nicht versendet.',
    '2026-11-23 16:45:00+00',
    '2026-11-23 16:45:00+00'
  ),
  (
    '30000000-0000-4000-8000-000000000005',
    '10000000-0000-4000-8000-000000000001',
    'telefon', 'reklamation', 'hoch', 'neu',
    'Sabine Orth', 'sabine.orth@example.com', '030 00000005',
    'Termin verschieben',
    'Der Montagetermin nächste Woche kollidiert. Außerdem tropft die neue Armatur seit dem Einbau.',
    'Montagetermin kollidiert, zusätzlich tropft die neu eingebaute Armatur.',
    'Guten Tag Frau Orth, wir nehmen die Terminverschiebung und die Reklamation auf. Diese Nachricht ist nur ein Entwurf und wurde nicht versendet.',
    '2026-11-22 14:10:00+00',
    '2026-11-22 14:10:00+00'
  ),
  (
    '30000000-0000-4000-8000-000000000006',
    '10000000-0000-4000-8000-000000000002',
    'mail', 'wartung', 'niedrig', 'neu',
    'Holm Berger', 'holm.berger@example.com', '030 00000006',
    'Wartung Ölheizung',
    'Bitte um einen Wartungstermin für die Ölheizung im Haus an der Beispielstraße.',
    'Lindenhof-Kunde bittet um einen Wartungstermin für die Ölheizung.',
    'Guten Tag Herr Berger, wir notieren Ihre Wartungsanfrage. Diese Nachricht wurde nicht versendet.',
    '2026-11-21 10:00:00+00',
    '2026-11-21 10:00:00+00'
  )
ON CONFLICT (id) DO UPDATE SET
  company_id = EXCLUDED.company_id,
  origin = EXCLUDED.origin,
  category = EXCLUDED.category,
  urgency = EXCLUDED.urgency,
  status = EXCLUDED.status,
  customer_name = EXCLUDED.customer_name,
  customer_email = EXCLUDED.customer_email,
  customer_phone = EXCLUDED.customer_phone,
  subject = EXCLUDED.subject,
  raw_text = EXCLUDED.raw_text,
  summary = EXCLUDED.summary,
  reply_draft = EXCLUDED.reply_draft,
  created_at = EXCLUDED.created_at,
  updated_at = EXCLUDED.updated_at;

INSERT INTO public.inquiry_events (
  id, inquiry_id, company_id, actor_user_id, action, created_at
) VALUES
  (
    '40000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    'angelegt',
    '2026-11-26 08:15:00+00'
  ),
  (
    '40000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    'angelegt',
    '2026-11-25 11:00:00+00'
  ),
  (
    '40000000-0000-4000-8000-000000000003',
    '30000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    'angelegt',
    '2026-11-24 09:30:00+00'
  ),
  (
    '40000000-0000-4000-8000-000000000004',
    '30000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    'angelegt',
    '2026-11-23 16:45:00+00'
  ),
  (
    '40000000-0000-4000-8000-000000000005',
    '30000000-0000-4000-8000-000000000005',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    'angelegt',
    '2026-11-22 14:10:00+00'
  ),
  (
    '40000000-0000-4000-8000-000000000006',
    '30000000-0000-4000-8000-000000000006',
    '10000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000002',
    'angelegt',
    '2026-11-21 10:00:00+00'
  )
ON CONFLICT (id) DO UPDATE SET
  inquiry_id = EXCLUDED.inquiry_id,
  company_id = EXCLUDED.company_id,
  actor_user_id = EXCLUDED.actor_user_id,
  action = EXCLUDED.action,
  created_at = EXCLUDED.created_at;
