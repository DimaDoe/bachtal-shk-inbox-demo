# Reviews Etappe 1

Stand: 26.11.2026, Europe/Berlin. Geprüft wurde der Arbeitsstand (Datenbank-Migrationen, RLS-Tests, E-Mail-Login, authentifizierte Inbox-Liste). Die drei Review-Agenten liefen getrennt über die Grok Build CLI (nur Lesen, keine Code-Änderungen). Die automatischen Prüfungen wurden danach noch einmal lokal ausgeführt.

Das gehostete Supabase-Projekt wurde in dieser Etappe nicht angebunden und nicht migriert.

## Automatische Prüfungen (lokal, 26.11.2026, 22:26 Europe/Berlin)

| Prüfung | Befehl | Ergebnis |
|---|---|---|
| Lint | `npm run lint` | PASS (Exit 0) |
| Typen | `npm run typecheck` | PASS (Exit 0) |
| Tests | `npm test` (22 Tests in 7 Dateien, inkl. RLS) | PASS (Exit 0) |
| Build | `npm run build` | PASS (Exit 0) |
| Secret-Scan | `node scripts/secret-scan.mjs` | PASS (Exit 0, keine Treffer) |
| npm audit | `npm audit --audit-level=high` | PASS (Exit 0, 0 Schwachstellen) |

TDD: Die neuen Fachtests liefen zuerst rot (Exit 1), der bestehende Startseiten-Test blieb dabei grün. Nach Schema, Saat und App waren alle 22 Tests grün.

Playwright gehört weiterhin nicht zur Pflicht-CI.

## Qualität / Lesbarkeit

Agent: Grok Build, Prompt `docs/review-prompts/quality.md`, gegen den aktuellen Arbeitsbaum (nicht nur Commit Etappe 0), abgeschlossen 26.11.2026, 22:37 Europe/Berlin.

Etappe 1 ist lesbar und ehrlich. README, Akzeptanzkriterien und Entscheidungsprotokoll beschreiben denselben Stand: Anmeldung unter `/login`, Inbox-Liste unter `/inbox`, Mandantentrennung in Postgres. Filter, Detail, Freigabe und die Anbindung des gehosteten Supabase-Projekts sind als später gekennzeichnet. Die Startseite nennt Portfolio-Demo, fiktive Firma und Beispieldaten und verlinkt Anmeldung und Inbox.

Der Code bleibt in kurzen Einheiten: Eingabeprüfung, Sitzungsentscheid, öffentliche Supabase-Konfiguration, Listen-Darstellung, Proxy. Kommentare erklären Grenzen (Cookies in Server Components, lokaler Auth-Stub, keine Secrets im Seed-Skript). `tsconfig` steht auf `strict`. Im TypeScript gibt es kein `any`. `parseInboxItem` prüft unbekannte Zeilen über `unknown`.

Die Tests prüfen erkennbares Verhalten. Die Startseite, Formularfehler, die Meldung ohne Schlüssel, die deutschen Listenfelder und der leere Zustand sind abgedeckt. Die RLS-Tests setzen die Rollen `anon` und `authenticated`, spielen die Migrationen ein und prüfen fünf Bachtal-Kategorien, die Lindenhof-Trennung und die Protokoll-Aktion „angelegt“.

Doppelter Verbindungsaufbau in Setup-Skript und RLS-Test sowie parallele Kategorie-Listen in SQL und TypeScript sind kleine Stilfragen. Darauf kann die nächste Etappe aufbauen.

VERDICT: PASS

## Sicherheit

Agent: Grok Build, Prompt `docs/review-prompts/security.md`, abgeschlossen 26.11.2026, 22:32 Europe/Berlin.

Die sechs Prüfpunkte sind am aktuellen Stand erfüllt. Login, Inbox und Mandantentrennung sind vorhanden.

Secrets: In `.env.example` stehen nur Platzhalter (`YOUR_…`). Im Anwendungscode, in den Tests, in der Saat und in den Docs liegen keine echten Schlüssel. Eine lokale `.env` oder `.env.local` ist nicht versioniert. Die CI-Datenbank-URL gilt nur für den flüchtigen Postgres-Dienst im Job und ist kein Produktgeheimnis.

`.gitignore`: `.env*` ist ausgeschlossen. `.env.example` ist mit `!.env.example` wieder zugelassen und im Repository.

Service-Role und Ingest: `SUPABASE_SERVICE_ROLE_KEY` und `INGEST_API_SECRET` sind nicht `NEXT_PUBLIC_`. Browser, Server-Client und Proxy lesen nur URL und Anon-Schlüssel. Der Service-Role-Schlüssel kommt nur in `scripts/seed-auth-users.mjs` aus der Umgebung vor, nicht im Client.

RLS: Row Level Security ist auf Firmen, Profilen, Anfragen und Protokoll erzwungen. Sicht und Änderung hängen an `current_company_id()` und `auth.uid()`. Die Inbox fragt mit der Nutzersitzung ab, nicht mit der Service-Role. Die Tests prüfen, dass die andere Firma und `anon` nichts sehen und nichts unterschieben.

Eingaben: Das Loginformular prüft E-Mail und Passwort, bevor es sie an die Anmeldung gibt. Die Inbox nimmt keine Schreibeingaben an und übernimmt nur bekannte Kategorien.

Sendungen: Keine Mail- oder Webhook-Bibliothek. Entwürfe bleiben Text, das Protokoll kennt nur die Aktion `angelegt`.

VERDICT: PASS

## Performance / Effizienz

Agent: Grok Build, Prompt `docs/review-prompts/performance.md`, abgeschlossen 26.11.2026, 22:28 Europe/Berlin.

Die Anwendung lädt Daten einmal und serverseitig. Startseite, Layout und Inbox-Seite sind Server Components. Die Inbox fragt die Anfragen in einem Aufruf mit fester Spaltenliste ab. Es gibt keine Bildladungen und keine Abrufschleife. Die einzige Client-Komponente ist das Anmeldeformular. Die Seite selbst bleibt auf dem Server.

`npm test` ist `vitest run` und endet nach einem Durchlauf. In der App gibt es kein Polling und keine Debug-Ausgabe im Dauerbetrieb. Die Pflicht-Jobs setzen `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD` und starten kein Deploy. Chromium lädt nur der manuelle Playwright-Job.

Keine klare Performance-Falle.

VERDICT: PASS

## Gesamt

Alle drei Agenten: PASS. Die Etappe-1-Tore sind offen, sobald die CI auf GitHub nach dem Push ebenfalls grün ist. Das Live-Supabase-Projekt ist noch nicht migriert; dafür fehlen die Schlüssel in `.env.local`.
