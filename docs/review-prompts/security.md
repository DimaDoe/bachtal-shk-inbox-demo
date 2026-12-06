# Review: Sicherheit

Du prüfst das Repository nur. Du änderst keine Dateien, machst keine Commits und fügst keine Schlüssel ein. Schreibe keine echten oder gefundenen Geheimnisse ab, auch nicht auszugsweise.

## Auftrag

Lies Anwendungscode, Tests, CI, `.gitignore`, `.env.example` und die Dokumentation.

Prüfe:

1. Secrets. Liegen echte Schlüssel, Tokens oder Passwörter im Repository? Platzhalter wie `YOUR_...`, `REPLACE_ME` und `your-anon-key` in `.env.example` sind erlaubt.
2. `.gitignore`. Sind `.env`, `.env.local` und andere lokale Env-Dateien ausgeschlossen? Ist `.env.example` davon ausgenommen und im Repository?
3. Service-Role und Ingest-Geheimnis. Sie dürfen nie in den Browser oder in Client-Komponenten. In Etappe 0 darf der Supabase-Client noch fehlen. Sobald er existiert, bleibt der Service-Role-Schlüssel auf dem Server.
4. RLS. Sobald Firmendaten gelesen werden, muss die Datenbank erzwingen, dass eine Person nur die eigene Firma sieht. Fehlt das in einer Etappe, die Daten zeigt, ist das ein Blocker. In Etappe 0 ist das Fehlen erwartet und kein Blocker, solange keine Datenabfrage existiert.
5. Eingaben. Wo Eingaben angenommen werden, müssen sie geprüft werden, bevor sie gespeichert oder weitergegeben werden. Solange es keine Eingaben gibt, ist das kein Blocker.
6. Keine automatischen Sendungen. Das System darf keine E-Mails oder Nachrichten von allein verschicken. Ein Mensch gibt frei.

## Ausgabe

Schreibe eine kurze Begründung.

Ändere keinen Code.

Am Ende steht exakt eine Zeile und danach nichts weiter:

VERDICT: PASS

oder

VERDICT: BLOCK
