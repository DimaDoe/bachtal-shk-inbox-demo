# Reviews Etappe 2

Stand: 27.11.2026, Europe/Berlin. Geprüft wurde der Arbeitsstand (Filter über die URL, Detailansicht, Entwurf speichern, Freigabe, simulierte Sendung ohne echte Mail). Die drei Review-Agenten liefen getrennt über die Grok Build CLI (nur Lesen, keine Code-Änderungen) gegen den Arbeitsbaum, nicht nur gegen den letzten Commit. Zusätzlich liefen die Agenten aus dem pr-review-toolkit. Deren wichtige Funde wurden danach per TDD nachgezogen. Die automatischen Prüfungen wurden nach den Nachbesserungen noch einmal lokal ausgeführt.

Das gehostete Supabase-Projekt wurde in dieser Etappe nicht angebunden und nicht migriert.

## Automatische Prüfungen (lokal, 27.11.2026, 07:44–07:45 Europe/Berlin)

Nach den Toolkit-Nachbesserungen, unabhängig von der Grok-Build-CLI wiederholt:

| Prüfung | Befehl | Ergebnis |
|---|---|---|
| Lint | `npm run lint` | PASS (Exit 0) |
| Typen | `npm run typecheck` | PASS (Exit 0) |
| Tests | `npm test` (93 Tests in 15 Dateien, inkl. RLS) | PASS (Exit 0) |
| Build | `npm run build` | PASS (Exit 0) |
| Secret-Scan | `node scripts/secret-scan.mjs` | PASS (Exit 0, keine Treffer) |
| npm audit | `npm audit --audit-level=high` | PASS (Exit 0, 0 Schwachstellen) |

TDD der Nachbesserungen: Die neuen Tests liefen zuerst rot (6 fehlgeschlagen, 15 bestehend: Selects nach „Filter zurücksetzen“ blieben auf der alten Auswahl, die zweite Simulation derselben Fassung war erlaubt, fehlende Protokolleinträge wurden nicht nachgezogen). Danach 93 Tests grün.

Build: `/` und `/login` statisch; `/inbox` und `/inbox/[id]` als Partial Prerender; Proxy als Middleware.

Playwright gehört weiterhin nicht zur Pflicht-CI.

Ein früherer Lauf derselben Prüfungen vor den Nachbesserungen (27.11.2026, 06:37 Europe/Berlin) war ebenfalls grün (damals 59 Tests in 14 Dateien).

## Qualität / Lesbarkeit

Agent: Grok Build, Prompt `docs/review-prompts/quality.md`, gegen den aktuellen Arbeitsbaum (nicht nur Commit Etappe 1), abgeschlossen 27.11.2026, 06:42 Europe/Berlin.

VERDICT: PASS

## Sicherheit

Agent: Grok Build, Prompt `docs/review-prompts/security.md`, gegen den aktuellen Arbeitsbaum, abgeschlossen 27.11.2026, 06:43 Europe/Berlin.

VERDICT: PASS

## Performance / Effizienz

Agent: Grok Build, Prompt `docs/review-prompts/performance.md`, gegen den aktuellen Arbeitsbaum, abgeschlossen 27.11.2026, 06:40 Europe/Berlin.

VERDICT: PASS

Die drei formalen Tore galten dem Arbeitsbaum vor den Toolkit-Nachbesserungen. Nach den Korrekturen wurden die formalen Agenten nicht ein zweites Mal gestartet. Die Nachbesserungen setzen genau die unten genannten Funde um (eine Transaktion für Anfrage und Protokoll, `actor_user_id = auth.uid()`, Filter-Reset, gefangene Lesefehler, Trigger mit `FOR UPDATE`, Zuordnung `keine_freigabe`). Die lokalen Prüfungen danach waren grün.

## pr-review-toolkit (27.11.2026, 06:53–06:55 Europe/Berlin)

Zusätzlich zu den drei Toren, ebenfalls gegen den Arbeitsbaum vor den Nachbesserungen. Alle fünf Läufe Exit 0.

| Agent | Wichtige Punkte |
|---|---|
| code-reviewer | Getrennte Writes für Anfrage und Protokoll; Einfüge-Regel prüfte `actor_user_id` nicht gegen `auth.uid()`. Kein kritisches Cross-Tenant-Leck. |
| pr-test-analyzer | Dieselben getrennten Writes; Trigger ohne Zeilensperre; Freigabe gilt für den gespeicherten Entwurf, nicht für ungespeicherten Textarea-Inhalt. |
| type-design-analyzer | Getrennte Writes; Filter-Formular mit `defaultValue` setzt nach „Zurücksetzen“ die Selects nicht zurück; Lesefehler außerhalb des `try`. |
| code-simplifier | Dieselben Themen, ohne zusätzliche Blockade. |
| silent-failure-hunter | Getrennte Writes und leeres `catch` als muss-vor-Merge; Lesefehler als Fehlerseite statt `?fehler=speichern`. |

Happy Path, Mandantentrennung und das Verbot echter Mails waren unstrittig.

## Nachbesserungen

Umgesetzt über Grok Build mit TDD, abgeschlossen 27.11.2026, 07:44 Europe/Berlin:

- Eine Postgres-Funktion `schreibe_anfrage_aenderung` schreibt Anfrageänderung und Protokoll in einer Transaktion (`SECURITY INVOKER`, festes `search_path`, `EXECUTE` nur für `authenticated`).
- Fehlt nach einem abgebrochenen Versuch der passende Protokolleintrag, zieht der nächste Aufruf ihn nach statt Erfolg ohne Ereignis zu melden.
- INSERT auf `inquiry_events` verlangt `actor_user_id = auth.uid()` und dieselbe `company_id` wie die Anfrage.
- Trigger sperrt die Anfragezeile mit `FOR UPDATE`. SQL-Tests: fremde `actor_user_id` und abweichende `company_id` werden abgelehnt; nach Freigabe und geänderter Fassung wird `sendung_simuliert` abgelehnt.
- Filter-Formular bekommt einen `key` aus den angewendeten Werten, damit „Filter zurücksetzen“ die Selects zurücksetzt.
- Lesefehler landen als `{ ok: false, code: "speichern" }`. Trigger-Ablehnung wird `keine_freigabe`. `console.error` nennt nur Operation, Anfrage-Id und Fehlercode.
- Nach erfolgreicher Simulation derselben Fassung erscheint „Sendung simulieren“ nicht erneut. Fehlerhinweise haben `role="alert"`.

## Gesamt

Alle drei formalen Agenten: PASS. Toolkit-Funde der Korrektheit und der Audit-Integrität sind nachgezogen. Die Etappe-2-Tore sind offen, sobald die CI auf GitHub nach dem Push ebenfalls grün ist. Das Live-Supabase-Projekt ist noch nicht migriert; die Migrationen (einschließlich `20261127060000_anfrage_protokoll_freigabe.sql`) und die Demo-Konten müssen bewusst, getrennt und nur mit Werten aus `.env.local` angewendet werden. Kein Deploy.
