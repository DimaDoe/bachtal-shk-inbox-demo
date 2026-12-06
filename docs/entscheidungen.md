# Entscheidungsprotokoll

Kurzes Gedächtnis: was wir festgelegt haben und warum. Neue Etappen bekommen einen neuen Eintrag. Alte Einträge bleiben stehen.

## Etappe 0 — Projektgerüst (2026-11-26)

### Stack

Das Gerüst besteht aus:

- Next.js mit dem App Router und TypeScript im strengen Modus. Unklare Typen stoppen die Prüfung, statt still durchzurutschen.
- Tailwind CSS für die Gestaltung.
- shadcn/ui für wiederverwendbare Bedienelemente. In dieser Etappe ist der Button der Nachweis, dass das eingerichtet ist.
- Vitest und Testing Library prüfen die Startseite automatisch.
- Playwright ist nur vorbereitet. Die normale Prüfung lädt dafür keine Browser herunter.
- GitHub Actions prüft bei jeder Änderung auf `main` oder `master`: Lint, Typen, Tests und einen Sicherheits-Check.

Die Versionen kommen vom aktuellen stabilen `create-next-app` (derzeit Next.js 16) und von der shadcn-Kommandozeile. Wir erfinden keinen zweiten, parallelen Technikstapel.

### Warum der Start privat blieb

Die Anwendung sollte später Zugangsdaten und demo-hafte Kundenanfragen enthalten. Solange nicht entschieden war, was öffentlich gezeigt werden darf, blieb der Code privat. In Etappe 0 waren ein öffentliches Repository und ein Deploy ausdrücklich nicht angelegt. Das verhinderte, dass Schlüssel oder interne Abläufe versehentlich im Internet landen.

Diese Kopie ist die öffentliche Portfolio-Demo. Sie enthält nur Platzhalter und fiktive Beispieldaten. Die Live-Demo steht unter https://bachtal-shk-inbox.vercel.app. Geheimnisse bleiben außerhalb des Repositorys. Die fachlichen Entscheidungen der Etappen gelten weiter.

### Schlüssel nur in `.env.local`

Zugangsdaten für Supabase und das Geheimnis für den späteren Daten-Empfang stehen nicht im Code und nicht in Git. Im Repository liegt nur `.env.example` mit Platzhaltern, damit die Namen sichtbar sind. Echte Werte kommen in `.env.local` auf dem Rechner, der sie braucht. Diese Datei wird nicht mit committed.

Der Service-Role-Schlüssel und das Ingest-Geheimnis dürfen nie in den Browser. Sie sind Serverseiten-Geheimnisse, sobald sie später benutzt werden. Etappe 0 verdrahtet sie noch nicht.

### Keine automatischen Mails, ein Mensch gibt frei

Das System verschickt keine E-Mails und keine Nachrichten von allein. Eine Anfrage wird später angezeigt. Ein Mensch liest sie und entscheidet, was passiert. Diese Etappe baut das noch nicht. Die Regel gilt trotzdem ab jetzt, damit spätere Schritte sie nicht aus Versehen umgehen.

### Review-Tor Etappe 0

Drei getrennte Grok-Build-Reviews (Qualität, Sicherheit, Performance) am 26.11.2026: alle PASS. Details in `docs/reviews/etappe-0.md`.

## Etappe 1 — Datenbank, Anmeldung, Mandantentrennung (2026-11-26)

### Lokale Postgres-Prüfung statt Live-Migration

Die Mandantentrennung wird gegen eine lokale Datenbank `bachtal_test` geprüft. In GitHub Actions stellt ein Postgres-17-Dienst dieselbe Prüfung. Die Migrationen liegen versioniert unter `supabase/migrations/` und sind so geschrieben, dass sie auf einem echten Supabase-Projekt laufen: sie rufen `auth.uid()` auf und nennen die Rollen `anon` und `authenticated`. Sie legen `auth.uid()` nicht selbst an.

Lokal gibt es dieses Auth-Schema nicht. Deshalb legt das Testharnisch `supabase/tests/local-auth-stub.sql` es nur für die Testdatenbank an, und das Setup-Skript spielt den Stub vor den Migrationen ein. Sonst findet `CREATE POLICY` die Funktion `auth.uid()` nicht. Auf Supabase ist das Schema schon da. Dort wird nur der Inhalt von `supabase/migrations/` angewendet, nicht die Stub-Datei. Das gehostete Projekt wird in dieser Etappe nicht verbunden, nicht migriert und nicht zurückgesetzt. Echte Schlüssel stehen nicht im Repository.

### Zwei Mandanten, feste UUIDs

Es gibt „Bachtal SHK“ und „Lindenhof Haustechnik“. Lindenhof ist nur der Gegenbeweis: ein zweites Konto darf Bachtal-Zeilen nicht sehen und nicht schreiben. Firmen, Demo-User und Anfragen haben feste UUIDs in `supabase/seed.sql`, damit die Tests immer dieselben Zeilen erwarten. Ein Konto hängt über `profiles` an genau einer Firma.

### Keine automatischen Nachrichten

Die Saat schreibt ins Protokoll nur „angelegt“. Es gibt keine Versand-Aktion und keine Mail-Bibliothek. Eine spätere Freigabe bleibt einem Menschen vorbehalten.

### Schlüssel nur in `.env.local`

Der Browser erhält höchstens die öffentliche Supabase-URL und den anon-Schlüssel (`NEXT_PUBLIC_*`). Der Service-Role-Schlüssel wird in Etappe 1 von der App nicht geladen. Ein optionales Skript `scripts/seed-auth-users.mjs` kann die Demo-Konten später in der Cloud anlegen. Es läuft nur, wenn die Werte in der Umgebung stehen, und die Prüfung ruft es nicht auf. Die lokale Test-URL `postgresql:///bachtal_test` hat kein Passwort und ist kein Geheimnis.

### Review-Tor Etappe 1

Drei getrennte Grok-Build-Reviews (Qualität, Sicherheit, Performance) am 26.11.2026: alle PASS. Details in `docs/reviews/etappe-1.md`.

## Etappe 2 — Filter, Detail, Freigabe (2026-11-27)

Dima hat den Start am 27.11.2026, 06:00 Europe/Berlin freigegeben.

### Filter über die URL

Status, Kategorie und optional die Herkunft stehen in den Suchparametern `status`, `category` und `origin`. Die Liste filtert dadurch auf dem Server, und ein Neuladen behält die Auswahl. Ein unbekannter Wert wird ignoriert, statt die Seite abzubrechen. Eine Kombination ohne Treffer ist eine leere Liste mit dem Hinweis „Keine Anfragen für diese Filter.“

### Freigabe in dieser Etappe, nicht erst in Etappe 4

Der Bauplan beschreibt die Freigabe im Kapitel Etappe 4. Die Annahmekriterien nennen Filter, Detail und Freigabe schon bei Etappe 2. Deshalb ist der Freigabeschritt hier mitgebaut: Entwurf speichern, freigeben, erst danach „Sendung simulieren“. Das Protokoll kennt zusätzlich zu `angelegt` die Aktionen `entwurf_geaendert`, `freigegeben`, `status_geaendert` und `sendung_simuliert`. Die Spalte `detail` hält die Fassung fest: den freigegebenen Text, den neuen Entwurf oder den Statuswechsel.

### Keine echten Mails, Simulation nur nach Freigabe

Es wird keine E-Mail und nichts anderes über das Netz verschickt. Es gibt keine Mail-Bibliothek. „Sendung simulieren“ setzt den Status auf erledigt und schreibt „Sendung simuliert“ ins Protokoll. Die Regel sitzt in der Domänenfunktion und in der Server-Aktion. Ein Trigger in der Datenbank lehnt `sendung_simuliert` ab, wenn für den aktuellen Entwurf keine Freigabe mit derselben Fassung vorliegt. Eine Änderung nach der Freigabe verlangt eine neue Freigabe. Der Trigger ist die zusätzliche Sicherung, nicht der Ersatz für den Test der Funktion. Er sperrt die Anfragezeile vor der Prüfung mit `FOR UPDATE`.

Entwurf und Protokoll, Status und Protokoll sowie die simulierte Sendung schreibt die Funktion `schreibe_anfrage_aenderung` in einer Transaktion (`SECURITY INVOKER`, festes `search_path`, `EXECUTE` nur für `authenticated`). Der Protokolleintrag setzt `actor_user_id` auf `auth.uid()`. Die Einfüge-Regel verlangt denselben Nutzer und eine Anfrage derselben Firma. Fehlt nach einem abgebrochenen Schreibversuch der passende Protokolleintrag, zieht der nächste Aufruf ihn nach, statt Erfolg ohne Ereignis zu melden.

Ein Entwurf gilt als brauchbar, wenn er nach dem Kürzen mindestens zwölf Zeichen hat, einen Buchstaben enthält und keine Tastaturfolge wie „asdf“ ist. Leer oder unsinnig wird abgelehnt, der gespeicherte Text bleibt.

### Schlüssel nur in `.env.local`

Daran ändert sich nichts. Die neue Migration liegt versioniert im Repository und ist lokal sowie in der GitHub-Prüfung gegen `bachtal_test` angewendet. Das gehostete Supabase-Projekt wird in dieser Etappe nicht verbunden und nicht migriert. Echte Schlüssel bleiben in `.env.local`.

### Review-Tor Etappe 2

Drei getrennte Grok-Build-Reviews (Qualität, Sicherheit, Performance) am 27.11.2026: alle PASS, gegen den Arbeitsbaum vor den Toolkit-Nachbesserungen. Zusätzlich liefen die Agenten aus dem pr-review-toolkit. Die wichtigen Funde (atomares Schreiben, `actor_user_id = auth.uid()`, Filter-Reset, Lesefehler) wurden danach per TDD nachgezogen. Die lokalen Prüfungen liefen nach den Nachbesserungen erneut grün. Details in `docs/reviews/etappe-2.md`.

## Etappe 3 — Eingang und Einordnung (2026-11-27)

Dima hat den Start am 27.11.2026, 10:11 Europe/Berlin freigegeben.

### Ingest nur mit Geheimnis

Neue Anfragen von außen schreibt nur die Server-Route `/api/ingest`. Der Header ist `Authorization: Bearer` und der Wert ist `INGEST_API_SECRET`. Fehlt der Header, stimmt das Geheimnis nicht, oder der Wert ist ein Platzhalter (`YOUR_…`), antwortet die Route mit 401. Es wird nichts angelegt. Ein Geheimnis im JSON-Body zählt nicht. Das Geheimnis ist kein `NEXT_PUBLIC_`-Wert und steht nicht im Browser und nicht im Repository.

n8n bekommt keinen Datenbank-Hauptschlüssel und keinen Service-Role-Schlüssel. Der Workflow in `n8n/eingang-einordnung.json` ruft nur `/api/ingest` auf. In dieser Etappe wird er nicht in eine n8n-Cloud importiert und gegen kein Cloud-Konto registriert. Ohne laufendes n8n bleibt das Formular unter `/anfrage` benutzbar: die Seite ist öffentlich, der Server ruft dieselbe Eingangslogik auf und gibt das Geheimnis nicht an den Browser.

### Die Firma setzt die API

Die Firma kommt aus der Konfiguration, Standard Bachtal SHK (`10000000-0000-4000-8000-000000000001`), optional überschreibbar mit einer gültigen UUID in `INGEST_COMPANY_ID`. Leer oder ungesetzt bleibt Bachtal. Ein gesetzter ungültiger Wert fällt nicht still auf Bachtal zurück; der Speichervorgang bricht ab. Eine im Aufruf mitgeschickte `company_id` wird ignoriert. Kategorie, Dringlichkeit, Kurzfassung, Entwurf und Status aus dem Body ebenfalls. Der Status ist immer `neu`. So kann ein Aufruf keine fertige Lindenhof-Zeile und keine fremde Kategorie unterschieben.

Geschrieben wird über `lege_anfrage_an`: `SECURITY DEFINER`, festes `search_path`, Anfrage und Protokoll `angelegt` in einer Transaktion. `EXECUTE` nur für `service_role`. `anon` und `authenticated` dürfen die Funktion nicht ausführen. Die bestehenden RLS-Policies bleiben erzwungen. Der Service-Role-Schlüssel wird nur serverseitig gelesen, in den Tests gegen die lokale Datenbank gar nicht benutzt.

### Leere und unsinnige Texte werden abgelehnt

Pflicht sind Kanal (`formular`, `mail` oder `telefon`), ein Name, ein Text und mindestens E-Mail oder Telefon. Fehlt davon etwas, ist der Text leer oder ist er Unsinn wie „asdf asdf“, wird die Anfrage abgelehnt. Es entsteht keine Zeile. Die Antwort sagt das klar.

Ein verständlicher Text, den weder Grok bei ausreichender Sicherheit noch die Attrappe einer der fünf Kategorien zuordnen kann, wird abgelehnt. Es gibt keine „falsch fertige“ Anfrage mit erfundener Kategorie. Die Stichwörter der Attrappe sind an Wortgrenzen gebunden: „wartung“ trifft „Erwartung“ nicht, „förder“ trifft „förderlich“ nicht, und „tauschen“ ohne Heizungsbezug ist kein Heizungstausch. Komposita mit Wartung als Kern, zum Beispiel Heizungswartung, Jahreswartung und Kesselwartung, gelten als Wartung.

Speicherfehler werden geloggt, nur mit Operation, Anfrage-Id, Firmen-Id und Fehlercode. Unerwartete Fehler antworten mit 500 und einem anderen Satz als ein Speicherfehler (503). `request.json()` gilt nur bei einem Syntaxfehler als ungültige Anfrage. `pg` ist eine Laufzeitabhängigkeit. Der n8n-HTTP-Knoten gibt Fehlerkörper der API (auch 400, 401, 503) an „Webhook antworten“ weiter. Ein Cloud-Import findet nicht statt.

### Einordnung: Attrappe oder Grok

Die Einordnung läuft in der App. n8n schickt den Text nur an `/api/ingest`. Die App ordnet beim Speichern erneut ein.

Ohne `XAI_API_KEY`, bei einem Platzhalter `YOUR_…`, bei `EINGANG_KI=attrappe` und unter `VITEST=true` arbeitet nur die Attrappe. Sie ruft kein Netz auf. Kurzfassung, Entwurf und die Bestätigung sagen, dass es die Attrappe ist und dass nichts versendet wurde. Die Pflicht-Prüfung bleibt dadurch offline, auch wenn in der Umgebung ein Schlüssel stünde.

Liegt ein echter Schlüssel nur in der Server-Umgebung, ruft die App `https://api.x.ai/v1/chat/completions` auf. Das Modell ist `XAI_MODEL` oder sonst `grok-4.3`. `reasoning_effort` ist `none`. Die Antwort ist strukturiertes JSON mit Kategorie, Dringlichkeit, Kurzfassung, Entwurf und einer Sicherheit von 0 bis 1. Der Schlüssel ist kein `NEXT_PUBLIC_`-Wert. Er steht nicht im Browser, nicht im Entwurf, nicht in der Kurzfassung und nicht im Protokoll.

Timeout (Standard 8 Sekunden, optional `XAI_TIMEOUT_MS`), Netz- oder API-Fehler, eine ungültige Antwort oder eine Sicherheit unter 0,6 fallen auf die Attrappe zurück. Antwortet das Modell mit der Kategorie `keine`, gilt dasselbe. Findet auch die Attrappe keine Kategorie, wird nichts angelegt.

Bei Grok nennen Kurzfassung, Entwurf und Bestätigung das Live-Modell. Der Entwurf enthält immer, dass er nicht versendet wurde. Es geht keine E-Mail hinaus.

Das Skript `scripts/teste-einordnung-xai.mjs` ist ein manueller Live-Lauf und gehört nicht zu `npm test`. Es liest den Schlüssel aus der Umgebung oder aus `.env.local`, gibt ihn nicht aus und schreibt nur Modell, Labels, Latenz, Token und Kosten nach `docs/reviews/einordnung-xai-lauf.md`.

### Keine echten Mails

Es wird keine E-Mail und nichts anderes über das Netz an Kunden geschickt. Es gibt keine Mail-Bibliothek. Telefon in der Oberfläche ist ein eingetipptes Protokoll, kein Voice-Agent. Mail ist eingefügter Text, kein IMAP-Konto.

### Gehostetes Projekt

Die neue Migration liegt im Repository und läuft lokal sowie in der GitHub-Prüfung über `scripts/apply-migrations.mjs` gegen `bachtal_test`. Dieser Lauf verbindet das gehostete Supabase-Projekt nicht, migriert es nicht und setzt dort nichts zurück. Die Dateien unter `supabase/tests/` bleiben nur für die lokale Testdatenbank.

### Review-Tor Etappe 3

Drei getrennte Grok-Build-Reviews (Qualität, Sicherheit, Performance) am 27.11.2026: alle PASS, gegen den Arbeitsbaum nach den Toolkit-Nachbesserungen. Zusätzlich liefen `code-reviewer` und `silent-failure-hunter` aus dem pr-review-toolkit vor den Nachbesserungen. Die wichtigen Funde (Wortgrenzen, `pg` als Laufzeitpaket, Fehlerprotokoll, ungültige Firmen-Id, JSON-Catch, Action-Catch, `client.end()`) wurden danach per TDD nachgezogen. Die lokalen Prüfungen liefen nach den Nachbesserungen erneut grün. Details in `docs/reviews/etappe-3.md`.

## Etappe 4 und Politur (2026-11-27)

Dima startet Etappe 4 direkt mit der Politur. In diesem Lauf blieben ein öffentliches Repository und jeder Deploy, auch ein Preview, aus. Die spätere öffentliche Portfolio-Kopie und die Live-Demo ändern die fachlichen Entscheidungen dieses Laufs nicht.

### Freigabe bleibt die aus Etappe 2

Die Annahmekriterien von Etappe 4 waren im Code schon erfüllt: Entwurf speichern, freigeben, Protokoll mit Person und Fassung, keine E-Mail, „Sendung simulieren“ nur nach Freigabe der aktuellen Fassung, Status auf in Arbeit oder erledigt, Lindenhof ohne Zugriff auf Bachtal-Zeilen. Das sitzt weiter in `schreibe_anfrage_aenderung`, in den Server-Aktionen, im Trigger und in den bestehenden RLS-Prüfungen. Diese Logik wird nicht neu gebaut. Eine neue Migration gibt es nicht.

Sichtbar fehlte die Lesbarkeit der Fassung. Das Protokoll zeigt bei „Entwurf geändert“ und „Freigegeben“ jetzt die Beschriftungen Wer, Wann und Fassung. Der Text der Fassung behält Zeilenumbrüche. Statuswechsel und „Sendung simuliert“ bleiben ohne das Label Fassung, der Wortlaut „Sendung simuliert“ bleibt im Eintrag. „Wer“ bleibt die bisherige Bezeichnung: Eigenes Büro für die angemeldete Person, sonst Mitarbeiter. Es kommt keine E-Mail-Adresse ins Protokoll.

### Demo-Hinweis

Auf Startseite, Anmeldung, `/anfrage`, Inbox und Detail steht der Satz „Fiktiver Betrieb, keine echten Kunden, keine echte Beratung.“ Die Zeile „Portfolio-Demo“ bleibt. Der Kopf der Detailseite steht außerhalb des Ladezustands, damit der Hinweis auch beim Laden sichtbar ist.

### README und Walkthrough

Das README dieses Laufs beschrieb den Stand Etappe 4 und Politur, den lokalen Start, die Demo-Konten, die offline Prüfung und den Ort der Logs. `docs/walkthrough.md` ist die Klickfolge. Veröffentlichung und die Live-Demo waren nicht Teil dieses Laufs. Die öffentliche Portfolio-Kopie beschreibt denselben Produktstand auf Englisch und verweist auf die Live-Demo.

### Review-Datei

`docs/reviews/etappe-4.md` sollte in dem Lauf vor den formalen Toren nicht angelegt werden. Die Datei liegt in dieser Kopie vor.

### Review-Tor Etappe 4 und Politur

Drei getrennte Grok-Build-Reviews (Qualität, Sicherheit, Performance) am 27.11.2026: alle PASS, gegen den Arbeitsbaum nach der Politur (Demo-Hinweis, lesbares Protokoll, README und Walkthrough). Die Freigabe-Logik aus Etappe 2 blieb unverändert. Die lokalen Prüfungen liefen zuvor unabhängig grün. Details in `docs/reviews/etappe-4.md`.

## Missbrauchsschutz für Live-xAI (2026-11-27)

Bezahlte Aufrufe an api.x.ai gibt es nur unter zwei Grenzen. Pro gehashter Client-IP sind es standardmäßig 10 Versuche in 600 Sekunden (`XAI_IP_LIMIT`, `XAI_IP_FENSTER_SEKUNDEN`). Über alle Aufrufe sind es 200 je Kalendertag `Europe/Berlin` (`XAI_TAGESLIMIT`). Leer, 0, negativ oder keine ganze Zahl fällt auf diesen Standard zurück. Die Textgrenze von 8000 Zeichen bleibt.

Die Client-IP kommt aus `x-forwarded-for` (erstes Element), sonst `x-real-ip`, sonst `x-vercel-forwarded-for`. Sie steht nicht im Body, nicht in `raw_text`, nicht im Protokoll und nicht in den Anfragefeldern. Intern liegt nur ein HMAC-SHA-256. Das Salz ist `INGEST_API_SECRET`, wenn es gesetzt und kein Platzhalter ist. Sonst ein fester, nicht geheimer Pepper. `XAI_API_KEY` ist nie das Salz.

Greift ein Limit oder lässt sich der Zähler nicht prüfen, gibt es keinen Live-Aufruf. Die Keyword-Attrappe läuft, die Anfrage wird trotzdem angelegt (Status neu, kein Versand). Der Versuch zählt, sobald er reserviert ist, auch wenn xAI danach ausfällt. Ein Aufruf zählt nicht doppelt. Die Nutzerhinweise nennen das Limit nicht.

Der Zähler liegt in `public.ki_kontingent` und `verbrauche_ki_kontingent` (`20261127153000_ki_kontingent.sql`). Die Funktion ist `SECURITY DEFINER` mit festem `search_path`, sperrt den Berlin-Tag mit `pg_advisory_xact_lock` und darf nur `service_role` ausführen. RLS ist erzwungen, ohne Policy. Ist der Dienst konfiguriert wie beim Speichern, zählt die App über diese RPC. Schlägt das fehl, bleibt der Live-Aufruf aus.

Unter `VITEST=true` und ohne konfigurierten Dienst zählt ein Speicher im Prozess. Das ist für Tests gedacht. In Production ohne Service-Role ist dieser Speicher nur ein Notnagel: mehrere Serverless-Instanzen teilen ihn nicht, das Tageslimit ist dann keine harte Obergrenze. Der robuste Pfad ist die Tabelle.

Kurzes Sicherheitstor am 27.11.2026 (Grok Build, nur Lesen): `VERDICT: PASS`. Details in `docs/reviews/kontingent-sicherheit.md`.
