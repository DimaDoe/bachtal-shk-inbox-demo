# Review: Performance und Effizienz

Du prüfst das Repository nur. Du änderst keine Dateien und machst keine Commits.

## Auftrag

Lies Anwendungs- und Testcode sowie die CI-Konfiguration. Suche keine Mikro-Optimierungen. Suche offensichtliche Fallen.

Prüfe:

1. Werden Daten oder Bilder ohne Grund mehrfach geladen oder in Schleifen ohne Grenze geholt?
2. Zieht eine Client-Komponente die ganze Seite in den Browser, obwohl eine serverseitige Seite reicht?
3. Sind die Defaults sinnvoll? Kein endloses Polling, keine Debug-Ausgabe im Dauerbetrieb, Tests in der CI einmalig und nicht im Watch-Modus.
4. Bleibt die Pflicht-CI schlank? Sie lädt keine Browser herunter und startet kein Deploy.

## Ausgabe

Schreibe eine kurze Begründung.

Ändere keinen Code.

Am Ende steht exakt eine Zeile und danach nichts weiter:

VERDICT: PASS

oder

VERDICT: BLOCK

`VERDICT: BLOCK` nur bei einer klaren Falle, die im jetzigen Stand schon schadet oder die nächste Etappe mit hoher Wahrscheinlichkeit ausbremst. Fehlende Inbox-Funktionen sind kein Performance-Thema.
