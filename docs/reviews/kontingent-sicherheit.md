# Review: Missbrauchsschutz Live-xAI

Stand: 27.11.2026, 13:46 Europe/Berlin. Geprüft wurde der uncommittete Diff gegen `ce5ef9f` (Kontingent-Modul, Anbindung Eingang/Ingest, Migration `20261127153000_ki_kontingent.sql`). `briefs/` gehörte nicht zur Prüfung. Kurzes Sicherheitstor über die Grok Build CLI, nur Lesen, keine Code-Änderung.

## Automatische Prüfungen (lokal, 27.11.2026, 13:28–13:28 Europe/Berlin)

Unabhängig wiederholt:

| Prüfung | Befehl | Ergebnis |
|---|---|---|
| Tests | `npm test` (186 Tests) | PASS (Exit 0) |
| Lint | `npm run lint` | PASS (Exit 0) |
| Typen | `npm run typecheck` | PASS (Exit 0) |
| Secret-Scan | `node scripts/secret-scan.mjs` | PASS (Exit 0, keine Treffer in 120 Dateien) |

`npm run build` lief im Implementierungslauf zuvor grün.

## Sicherheitstor

`VERDICT: PASS`

Der bezahlte Pfad läuft nur über `ordneAnfrageEin`: zuerst `liveErlaubt()`, dann `liveVersuchErlaubt`, und nur bei `ok` `ordneMitGrok`. Body-Felder setzen die IP nicht. Klartext-IP, Roh-Header, `XAI_API_KEY` und Service-Role landen nicht im Protokoll, in Anfragefeldern oder in `ki_kontingent`. `verbrauche_ki_kontingent` ist `SECURITY DEFINER` mit `search_path = public`, `EXECUTE` nur für `service_role`. RLS ist erzwungen, ohne Policies. HMAC-Salz ist `INGEST_API_SECRET` (kein Platzhalter) oder der feste Pepper, nie `XAI_API_KEY`. CI und Vitest rufen `api.x.ai` nicht auf.

Grenzen: 8000 Zeichen Text, 10 Live-Versuche je gehashter IP in 600 Sekunden, 200 Live-Versuche je Kalendertag `Europe/Berlin`. Bei Limit oder Zählerfehler nur Keyword-Attrappe, Anfrage wird trotzdem angelegt, keine Mail.
