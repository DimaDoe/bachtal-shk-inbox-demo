# Reviews Etappe 3

Stand: 27.11.2026, Europe/Berlin. Geprüft wurde der Arbeitsstand (n8n-Eingang, KI-Attrappe, `POST /api/ingest` mit `INGEST_API_SECRET`, öffentliches Formular `/anfrage`, Migration `20261127101100_anfrage_eingang.sql`). Die drei formalen Review-Agenten liefen getrennt über die Grok Build CLI (nur Lesen, keine Code-Änderungen) gegen den Arbeitsbaum nach den Toolkit-Nachbesserungen, nicht nur gegen den letzten Commit. Zuvor liefen `code-reviewer` und `silent-failure-hunter` aus dem pr-review-toolkit gegen den Stand vor den Nachbesserungen. Deren wichtige Funde wurden per TDD nachgezogen. Die automatischen Prüfungen wurden nach den Nachbesserungen noch einmal unabhängig ausgeführt.

Ein Cloud-Import von n8n, ein KI-Schlüssel und ein Deploy gehören nicht zu dieser Etappe.

## Automatische Prüfungen (lokal, 27.11.2026, 11:20 Europe/Berlin)

Nach den Toolkit-Nachbesserungen, unabhängig von der Grok-Build-CLI wiederholt (11:20:11–11:20:31 Europe/Berlin):

| Prüfung | Befehl | Ergebnis |
|---|---|---|
| Lint | `npm run lint` | PASS (Exit 0) |
| Typen | `npm run typecheck` | PASS (Exit 0) |
| Tests | `npm test` (140 Tests in 24 Dateien) | PASS (Exit 0) |
| Build | `npm run build` | PASS (Exit 0) |
| Secret-Scan | `node scripts/secret-scan.mjs` | PASS (Exit 0, keine Treffer in 103 Dateien) |
| npm audit | `npm audit --audit-level=high` | PASS (Exit 0, 0 Schwachstellen) |

TDD der Nachbesserungen: Die neuen Tests liefen zuerst rot (15 fehlgeschlagen: Teiltreffer wie „Erwartung“/„förderlich“/„Siphon tauschen“, Speicherfehler ohne Protokoll, Lesefehler als 400, ungültige `INGEST_COMPANY_ID` still auf Bachtal, `client.end()` überdeckte den Query-Fehler, ungefangener Action-Wurf, `pg` noch in `devDependencies`). Danach 140 Tests grün, einschließlich der bisherigen 121. Die Nachbesserungen selbst waren 27.11.2026, 11:19:48 Europe/Berlin abgeschlossen.

Build: `/`, `/login` und `/anfrage` statisch; `/api/ingest` dynamisch; `/inbox` und `/inbox/[id]` als Partial Prerender; Proxy als Middleware.

Playwright gehört weiterhin nicht zur Pflicht-CI.

Ein früherer Lauf derselben Prüfungen vor den Nachbesserungen (27.11.2026, 10:42 Europe/Berlin) war ebenfalls grün (damals 121 Tests in 19 Dateien).

## Qualität / Lesbarkeit

Agent: Grok Build, Prompt `docs/review-prompts/quality.md` über `briefs/review-quality-etappe-3.md`, gegen den aktuellen Arbeitsbaum nach den Nachbesserungen (nicht nur Commit Etappe 2), abgeschlossen 27.11.2026, 11:25:47 Europe/Berlin.

VERDICT: PASS

Der Eingang ist in kurze Schritte geteilt. Formular und Ingest-Route rufen dieselbe Verarbeitung auf. Die Attrappe ist eine reine Funktion ohne Netz. Die Firma kommt aus der Konfiguration, nicht aus dem Aufruf.

## Sicherheit

Agent: Grok Build, Prompt `docs/review-prompts/security.md` über `briefs/review-security-etappe-3.md`, gegen den aktuellen Arbeitsbaum nach den Nachbesserungen, abgeschlossen 27.11.2026, 11:32:14 Europe/Berlin.

VERDICT: PASS

Ingest verlangt `Authorization: Bearer` und `INGEST_API_SECRET`. Platzhalter und fehlende oder falsche Werte ergeben 401. Der Service-Role-Schlüssel bleibt serverseitig. `lege_anfrage_an` ist `SECURITY DEFINER` mit festem `search_path` und `EXECUTE` nur für `service_role`. Im n8n-JSON und in `.env.example` stehen nur Platzhalter. Secret-Scan ohne Treffer. Keine Mail-Bibliothek.

## Performance / Effizienz

Agent: Grok Build, Prompt `docs/review-prompts/performance.md` über `briefs/review-performance-etappe-3.md`, gegen den aktuellen Arbeitsbaum nach den Nachbesserungen, abgeschlossen 27.11.2026, 11:35:22 Europe/Berlin.

VERDICT: PASS

Einordnung und Speichern laufen lokal, ohne `fetch` und ohne KI-Anruf. Der Text ist begrenzt. Der n8n-Workflow ist inaktiv und hat keinen Zeitplan. Playwright bleibt außerhalb der Pflicht-CI. Ein Deploy-Job fehlt.

## pr-review-toolkit (27.11.2026, 10:52–10:59 Europe/Berlin)

Zusätzlich zu den drei Toren, gegen den Arbeitsbaum vor den Nachbesserungen. Zwei Läufe Exit 0. `pr-test-analyzer`, `type-design-analyzer` und `code-simplifier` wurden nicht extra gestartet, damit die einvernehmlichen Funde zuerst in einem TDD-Lauf nachgezogen werden konnten.

| Agent | Wichtige Punkte |
|---|---|
| code-reviewer | Keine kritischen Funde. Wichtig: unangeankerte Stichwörter (`wartung` in „Erwartung“, `foerder` in „förderlich“, `tauschen` zu weit) und `pg` als Dev-Dependency, obwohl `speichern.ts` es zur Laufzeit nutzt. |
| silent-failure-hunter | Muss behoben werden: Speicherfehler ohne `console.error`, Sonderweg `VITEST` vor dem `catch`, zu breiter `request.json()`-Catch. Wichtig: ungültiges gesetztes `INGEST_COMPANY_ID` fiel still auf Bachtal zurück; die Server-Action fing unerwartete Würfe nicht; `client.end()` konnte den Query-Fehler überdecken. |

Happy Path, Mandantentrennung, Ingest-Geheimnis und das Verbot echter Mails waren unstrittig.

## Nachbesserungen

Umgesetzt über Grok Build mit TDD, abgeschlossen 27.11.2026, 11:19:48 Europe/Berlin:

- `pg` steht in `dependencies`, `@types/pg` bleibt Dev-Dependency. `package-lock.json` folgt dem.
- Stichwörter in `src/lib/eingang/einordnung.ts` sind an Wortgrenzen gebunden. „Erwartung“, „förderlich“ und „Siphon tauschen“ werden abgelehnt und legen nichts an. Die fünf bestehenden Beispiele bleiben Notdienst, Heizungstausch, Wartung, BAFA und Reklamation.
- Speicherfehler loggen nur Operation, Anfrage-Id, Firmen-Id und Fehlercode und antworten mit 503. Programmierfehler antworten mit 500. Der Vitest-Wurf vor dem `catch` ist entfernt.
- `request.json()` ergibt nur bei `SyntaxError` 400. Andere Lesefehler werden geloggt und als 500 zurückgegeben.
- `client.end()` sitzt im `finally` und verschluckt einen Schließfehler, der ursprüngliche Query-Fehler bleibt.
- Die Server-Action fängt unerwartete Würfe und gibt `{ ok: false, meldung }` zurück.
- Ein leeres oder ungesetztes `INGEST_COMPANY_ID` bleibt Bachtal. Ein gesetzter ungültiger Wert bricht das Speichern ab und wird ohne Rohwert geloggt.
- `INGEST_API_SECRET` wird vor dem Hash-Vergleich gekürzt.
- Der n8n-HTTP-Knoten hat `neverError`, damit „Webhook antworten“ den API-Körper auch bei 400, 401 und 503 erhält.

Offen, ohne Blockade: Die Stichwort-Kopie im n8n-Code-Knoten bleibt unangeankert; gespeichert wird nur, was die App neu einordnet. Der Webhook kopiert den HTTP-Status der API nicht. n8n ist nicht ausgeführt und nicht in eine Cloud importiert. Zusammengesetzte Wörter wie „Heizungswartung“ treffen „Wartung“ nicht mehr.

## Gesamt

Alle drei formalen Agenten: PASS, gegen den Arbeitsbaum nach den Nachbesserungen. Die Toolkit-Funde der Korrektheit und der stillen Fehler sind nachgezogen. Die Etappe-3-Tore sind offen, sobald die CI auf GitHub nach dem Push ebenfalls grün ist. Die Live-Migration `20261127101100_anfrage_eingang.sql` wird bewusst, getrennt und nur über den verbundenen Supabase-Connector angewendet; `supabase/tests/` läuft nicht gegen das gehostete Projekt. In diesem Lauf gab es keinen Deploy und kein öffentliches Repository. Keine echte Mail. Die spätere Portfolio-Veröffentlichung und die Live-Demo sind nicht Teil dieses Laufs.
