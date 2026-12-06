# Akzeptanzkriterien

Prüfliste in Alltagssprache. Etappe 0 ist das Gerüst. Etappe 1, Etappe 2, Etappe 3 und Etappe 4 sind im Repository umgesetzt und werden lokal sowie in der GitHub-Prüfung gegen eine eigene Postgres-Datenbank geprüft. Die Politur aus Etappe 5 (README, Walkthrough, Demo-Hinweis) ist ebenfalls umgesetzt. Die öffentliche Portfolio-Kopie und die Live-Demo unter https://bachtal-shk-inbox.vercel.app gehören zu dieser Veröffentlichung. Die fachlichen Etappen verbinden das gehostete Supabase-Projekt nicht von selbst und wenden dort keine Migration an. Die Migrationen liegen versioniert unter `supabase/migrations/`, einschließlich `20261127060000_anfrage_protokoll_freigabe.sql` und `20261127101100_anfrage_eingang.sql`. Eine neue Migration war für Etappe 4 nicht nötig. Ob die vorhandenen Dateien auf dem gehosteten Projekt schon ausgeführt wurden, prüft dieser Lauf nicht.

## Etappe 0 — Gerüst

Erledigt, wenn alle Punkte stimmen:

- Das Projekt lässt sich lokal bauen, prüfen und starten.
- Die Startseite zeigt den Titel „Bachtal SHK – Anfragen-Inbox“.
- Auf der Startseite steht klar: dies ist eine Portfolio-Demo, die Firma ist fiktiv, die Daten sind Beispiele. Eine Inbox gibt es noch nicht.
- Lint, Typenprüfung und die automatischen Tests (Vitest) sind grün.
- Die GitHub-Prüfung läuft bei Änderungen auf `main` und `master`. Pflicht sind Lint, Typen, Tests und ein Sicherheits-Check. Der Sicherheits-Check umfasst `npm audit` für ernste Schwachstellen und einen Scan, der echte Schlüssel und lokale Env-Dateien ablehnt.
- Playwright ist vorbereitet, läuft in der normalen Prüfung aber nicht mit. So lädt die Pipeline keine Browser herunter.
- Im Repository liegen keine echten Schlüssel. Nur Platzhalter in `.env.example`. Echte Werte gehören in `.env.local` und bleiben draußen.
- README und dieses Protokoll beschreiben den Stand ehrlich.

## Etappe 1 — Firmen, Anmeldung, Beispielanfragen

Umgesetzt im Code und in der lokalen Prüfung. Noch nicht auf dem gehosteten Supabase-Projekt angewendet.

- Es gibt Tabellen für Firmen, Profile, Anfragen und ein Protokoll (`companies`, `profiles`, `inquiries`, `inquiry_events`).
- Die Anmeldung ist eine Seite unter `/login` mit E-Mail und Passwort (Supabase Auth). Ohne hinterlegte Schlüssel bleibt die Meldung verständlich, der Bau der App bleibt grün.
- Wer nicht angemeldet ist, kommt von `/inbox` auf `/login` und sieht keine Daten.
- Eine angemeldete Person sieht nur die Zeilen der eigenen Firma. Das erzwingt die Datenbank (Row Level Security), nicht nur die Oberfläche. Die automatischen Tests setzen die Datenbankrolle `authenticated` oder `anon` und prüfen das. Ein Superuser würde die Trennung umgehen, deshalb prüfen die Tests nicht als Tabellenbesitzer.
- Beispieldaten: genau fünf Bachtal-Anfragen, je eine Kategorie:
  1. Notdienst / Störung
  2. Angebot Heizungstausch / Wärmepumpe
  3. Wartung
  4. BAFA-Förderfrage
  5. Reklamation / Terminverschiebung
- Eine zweite fiktive Firma, Lindenhof Haustechnik, hat eine eigene Beispielanfrage. Sie kann Bachtal-Zeilen nicht lesen, nicht ändern, nicht löschen und keine Anfrage mit der Bachtal-Firma anlegen.
- Die Inbox-Liste zeigt Kategorie, Dringlichkeit, Status, Herkunft und Kurzfassung. Filter, Detail und Freigabe beschreibt Etappe 2.
- Es geht keine Nachricht automatisch hinaus. Das Protokoll der Saat kennt nur die Aktion „angelegt“.

## Etappe 2 — Filter, Detail, Entwurf, Freigabe

Umgesetzt im Code und in der lokalen Prüfung. Die Migration `supabase/migrations/20261127060000_anfrage_protokoll_freigabe.sql` bleibt ein späterer Schritt auf dem gehosteten Projekt und läuft nur mit den Schlüsseln aus `.env.local`, über den SQL-Editor oder die Supabase-CLI. Etappe 2 hat das gehostete Projekt nicht verbunden. Etappe 3 tut das ebenfalls nicht und wendet die Migration dort nicht an.

- Nach der Anmeldung zeigt die Liste die Anfragen der eigenen Firma. Jede Zeile verlinkt auf `/inbox/[id]` und zeigt Kategorie, Dringlichkeit, Status, Herkunft und Kurzfassung.
- Filter über die URL-Parameter `status`, `category` und optional `origin`. Ein Neuladen behält den Filter. Unbekannte Werte werden ignoriert und führen nicht zu einem Fehler.
- Ein Filter ohne Treffer zeigt eine leere Liste und den Text „Keine Anfragen für diese Filter.“
- Die Detailansicht zeigt Rohtext, Kurzfassung und Antwortentwurf. Der Entwurf lässt sich speichern. Nach dem Neuladen steht der gespeicherte Text da, weil er in der Datenbank liegt.
- Ein leerer oder unsinniger Entwurf wird mit einer verständlichen Meldung abgelehnt. Die bisherige Fassung bleibt stehen.
- Freigeben schreibt einen Protokolleintrag `freigegeben` mit der Person und der gespeicherten Entwurfsfassung. Es geht keine E-Mail und kein anderer Netz-Versand hinaus.
- „Sendung simulieren“ gibt es erst nach der Freigabe der aktuellen Fassung. Ohne diese Freigabe verweigert die Server-Logik die Aktion, und ein Datenbank-Trigger lässt das Einfügen von `sendung_simuliert` ebenfalls nicht zu. Nach der erlaubten Simulation steht der Status auf erledigt und im Protokoll „Sendung simuliert“. Es wird keine Mail-Bibliothek benutzt.
- Der Status lässt sich auf „In Arbeit“ und „Erledigt“ setzen. Der Wechsel steht im Protokoll.
- Wer nicht angemeldet ist, kommt von `/inbox` und von `/inbox/[id]` auf `/login` und sieht keine Daten.
- Eine fehlende oder fremde Kennung zeigt „Anfrage nicht gefunden“ und keine Daten einer anderen Firma.
- Lindenhof kann Bachtal-Anfragen nicht lesen, den Entwurf nicht ändern und keine Protokolleinträge auf die Bachtal-Firma schreiben. Das erzwingen die bestehenden Rechte in der Datenbank und die neue Prüfung.

## Etappe 3 — n8n-Eingang und KI-Einordnung

Umgesetzt im Code und in der lokalen Prüfung. Die Migration `supabase/migrations/20261127101100_anfrage_eingang.sql` ist in diesem Lauf nicht auf dem gehosteten Supabase-Projekt angewendet. Es gibt kein n8n-Cloud-Konto und keinen Cloud-Import. Ohne Schlüssel, bei einem Platzhalter und in der Pflicht-Prüfung arbeitet die Attrappe, auch ohne Netz. Ein Live-Modell läuft nur mit einem lokalen Schlüssel auf dem Server und ist nicht Teil von `npm test`.

- Unter `/anfrage` liegt ein öffentliches Formular, nicht hinter der Anmeldung. Drei Kanäle sind benannt: Webformular (`formular`), nachgestellte Mail (`mail`), simuliertes Telefon-Protokoll (`telefon`). Auf der Seite steht: Telefon ist simuliert, kein echter Voice-Agent. Die E-Mail ist eingefügter Text, kein IMAP-Konto.
- Die Einordnung liefert Kategorie (`notdienst`, `heizungstausch`, `wartung`, `bafa`, `reklamation`), Dringlichkeit (`hoch`, `mittel`, `niedrig`), Kurzfassung und Antwortentwurf. Die Quelle ist `attrappe` oder `grok` und bleibt in Kurzfassung, Entwurf und Hinweis erkennbar. Die Attrappe nennt sich selbst. Grok behauptet nicht, die Attrappe zu sein. Der Entwurf sagt, dass er nicht versendet wurde. Ohne Schlüssel, bei `YOUR_…`, bei `EINGANG_KI=attrappe` und bei `VITEST=true` gibt es kein `fetch`. Timeout, API-Fehler, ungültiges JSON oder eine Sicherheit unter 0,6 fallen auf die Attrappe zurück. Die Attrappe erkennt Wartungs-Komposita wie Heizungswartung. „Erwartung“, „förderlich“ und „Siphon tauschen“ bleiben ohne Kategorie.
- Neue Zeilen von außen schreibt nur `/api/ingest`, mit dem Header `Authorization: Bearer` und dem Server-Geheimnis `INGEST_API_SECRET`. Ohne Geheimnis, mit falschem Geheimnis oder mit dem Platzhalter `YOUR_…`: Status 401, nichts wird angelegt. Das Geheimnis steht nicht im Browser und nicht im Repository. Ein Wert im JSON-Body zählt nicht.
- n8n bekommt keinen Datenbank-Hauptschlüssel und keinen Service-Role-Schlüssel. Der Workflow `n8n/eingang-einordnung.json` sendet nur HTTP POST an `/api/ingest`. Er ist nicht in eine n8n-Cloud importiert.
- Die API setzt die Firma selbst. Standard ist Bachtal SHK (`10000000-0000-4000-8000-000000000001`). Eine mitgeschickte `company_id`, auch die von Lindenhof, ändert das nicht. Kategorie, Dringlichkeit und Status aus dem Body ersetzen die Server-Entscheidung nicht. Der Status ist immer `neu`.
- Leerer Text, fehlender Name, fehlender Kanal, fehlende Kontaktmöglichkeit und Unsinn wie „asdf asdf“ werden abgelehnt. Es entsteht keine Zeile. Ein verständlicher Text ohne erkennbare Kategorie wird ebenfalls abgelehnt, statt eine Kategorie zu erfinden.
- Nach dem Erfolg liegt die Zeile in der Inbox der konfigurierten Firma, Status `neu`, im Protokoll mindestens `angelegt`. Es geht keine E-Mail hinaus. Es wird keine Mail-Bibliothek benutzt.
- Das Formular ruft dieselbe Eingangslogik auf dem Server auf. Es schickt das Ingest-Geheimnis nicht mit. Ohne laufendes n8n bleibt das Formular benutzbar. Die Bestätigung sagt, dass der Entwurf nicht versendet wurde, und nennt die Quelle: Attrappe oder Grok.
- Lindenhof kann eine so angelegte Bachtal-Anfrage nicht lesen. Die Funktion `lege_anfrage_an` ist `SECURITY DEFINER` mit festem `search_path`. Ausführen darf sie nur `service_role`, nicht `anon` und nicht `authenticated`.

## Etappe 4 — Freigabe und Protokoll

Erfüllt. Die Freigabe stammt aus Etappe 2 und wurde hier nicht neu gebaut: `schreibe_anfrage_aenderung`, Freigabe, simulierte Sendung, Datenbank-Trigger und die Mandantentrennung. In der Oberfläche ist die freigegebene Fassung im Protokoll jetzt mit Wer, Wann und Fassung beschriftet. Zeilenumbrüche im Entwurf bleiben lesbar.

- Im Detail lässt sich der Entwurf ändern und speichern. „Freigeben“ schreibt einen Protokolleintrag mit der Person, dem Zeitpunkt und der gespeicherten Fassung. Die Beschriftungen heißen Wer, Wann und Fassung.
- Es geht keine E-Mail hinaus. Es wird keine Mail-Bibliothek benutzt.
- „Sendung simulieren“ erscheint erst nach der Freigabe der aktuellen Fassung. Danach steht der Status auf erledigt und im Protokoll „Sendung simuliert“. Es gibt keinen Netz-Versand.
- Ohne diese Freigabe verweigert die Server-Logik die Simulation. Der Datenbank-Trigger lässt `sendung_simuliert` ebenfalls nicht zu. Eine Änderung nach der Freigabe verlangt eine neue Freigabe.
- Der Status lässt sich auf „In Arbeit“ und „Erledigt“ setzen. Der Wechsel steht im Protokoll, ohne das Label Fassung.
- Lindenhof sieht keine Bachtal-Protokolle und kann auf Bachtal-Anfragen nichts freigeben. Das erzwingen die Rechte aus Etappe 2.

## Etappe 5 — Politur

Der Teil README, Walkthrough und Demo-Hinweis ist erfüllt. Die öffentliche Portfolio-Kopie führt das README auf Englisch und verweist auf die Live-Demo https://bachtal-shk-inbox.vercel.app. Die fachlichen Punkte bleiben: fiktive Daten, lokale Prüfungen, keine automatische Sendung.

- Das README sagt, was die Demo ist und was nicht, wie man lokal startet, welche Konten nötig sind, wie die Prüfungen laufen, wo Logs und Reviews liegen, und dass alle Daten fiktiv sind. Die öffentliche Fassung ist Englisch und nennt die Live-Demo.
- Die Klickfolge steht in `docs/walkthrough.md` und ist im README verlinkt: Startseite, öffentliche Anfrage oder Login, Inbox, Detail, Entwurf anpassen, Freigeben, Log prüfen, Sendung simulieren. Der Walkthrough sagt, dass keine echte Mail hinausgeht und dass die zweite Firma nur für den Sicherheitstest da ist.
- Auf Startseite, Anmeldung, Anfrage, Inbox und Detail steht sichtbar: „Fiktiver Betrieb, keine echten Kunden, keine echte Beratung.“ Die bisherige Zeile „Portfolio-Demo“ bleibt daneben stehen.
- Die Review-Datei `docs/reviews/etappe-4.md` liegt vor.

## Missbrauchsschutz für Live-xAI

- Die Textgrenze bleibt 8000 Zeichen. Längerer Text wird wie bisher abgelehnt, es entsteht keine Zeile.
- Ein Live-Aufruf braucht eine Reservierung. Standard sind 10 Versuche je gehashter IP in 10 Minuten und 200 Aufrufe je Berlin-Tag. `XAI_IP_LIMIT`, `XAI_IP_FENSTER_SEKUNDEN` und `XAI_TAGESLIMIT` können das setzen. Ungültige Werte gelten als die Standards.
- Ist das Kontingent erschöpft oder der Zähler nicht prüfbar, ordnet die Attrappe ein. Die Anfrage wird trotzdem mit Status neu angelegt. Es geht keine Mail hinaus und es gibt keinen Live-Aufruf.
- Die Klartext-IP und die Roh-Header landen nicht in der Anfrage, im Protokoll und nicht im Hash-String. `verbrauche_ki_kontingent` führt nur `service_role` aus.
