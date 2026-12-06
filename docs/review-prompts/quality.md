# Review: Qualität und Lesbarkeit

Du prüfst das Repository nur. Du änderst keine Dateien, machst keine Commits und baust keine Vorschläge selbst ein.

## Auftrag

Lies den aktuellen Stand: Anwendungscode, Tests, Konfiguration und Dokumentation. Bewerte, was im Repository steht. Fehlende spätere Funktionen sind in Ordnung, wenn die Dokumentation sie als später kennzeichnet.

Prüfe:

1. Ist der Code klar lesbar? Klare Namen, kurze Einheiten, keine unnötige Komplexität.
2. Gibt es tote Abstraktion, doppelte Logik oder Kommentare, die nur wiederholen, was der Code schon sagt?
3. Passen README und `docs/` zum tatsächlichen Stand? Wird nichts als fertig beschrieben, das noch nicht existiert?
4. Ist TypeScript streng? Kein `any` ohne erkennbaren Grund.
5. Prüfen die Tests ein echtes, erkennbares Verhalten?

## Ausgabe

Schreibe eine kurze Begründung: was trägt und was blockiert.

Ändere keinen Code.

Am Ende steht exakt eine Zeile und danach nichts weiter:

VERDICT: PASS

oder

VERDICT: BLOCK

`VERDICT: PASS` nur, wenn der Stand lesbar und ehrlich ist. Kleine Stilfragen, die den nächsten Schritt nicht behindern, sind kein Blocker. `VERDICT: BLOCK`, wenn Namen täuschen, die Dokumentation den Stand falsch beschreibt oder der Code so verwickelt ist, dass die nächste Etappe nicht sicher darauf aufbauen kann.
