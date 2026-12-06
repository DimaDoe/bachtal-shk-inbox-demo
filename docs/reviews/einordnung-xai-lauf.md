# Live-Lauf xAI-Einordnung

Stand: 27.11.2026, 12:26:06–12:26:39 Europe/Berlin
Modell: grok-4.3
Endpoint: api.x.ai/v1/chat/completions
reasoning_effort: none
Preise: 1,25 USD / 1M Input, 0,20 USD / 1M cached, 2,50 USD / 1M Output.
Es wurde keine E-Mail versendet. Der Schlüssel steht nicht in diesem Bericht.

16 von 16 Fällen treffen die erwartete Kategorie (keine Abweichung). Die App übernimmt die 13 fachlichen Fälle (confidence 0,85–0,95) und lehnt die drei Kanten mit `keine` ab. Gesamtlauf 33,4 s. Geschätzte Kosten 0,014152 USD.

| # | Fall | erwartet | Kategorie | Dringlichkeit | confidence | trifft | App übernimmt | Latenz ms | Tokens in/cached/out | USD |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Saat Notdienst | notdienst | notdienst | hoch | 0.95 | ja | ja | 2543 | 825/128/124 | 0.001207 |
| 2 | Saat Heizungstausch | heizungstausch | heizungstausch | mittel | 0.9 | ja | ja | 2563 | 826/128/124 | 0.001208 |
| 3 | Saat Wartung | wartung | wartung | niedrig | 0.95 | ja | ja | 2147 | 813/128/115 | 0.001169 |
| 4 | Saat BAFA | bafa | bafa | niedrig | 0.9 | ja | ja | 1859 | 823/128/154 | 0.001279 |
| 5 | Saat Reklamation | reklamation | reklamation | mittel | 0.85 | ja | ja | 2279 | 812/128/101 | 0.001133 |
| 6 | Saat Wartung Öl | wartung | wartung | niedrig | 0.9 | ja | ja | 2308 | 813/768/121 | 0.000512 |
| 7 | Notdienst Gasgeruch | notdienst | notdienst | hoch | 0.9 | ja | ja | 1279 | 805/128/91 | 0.001099 |
| 8 | Notdienst Rohrbruch | notdienst | notdienst | hoch | 0.95 | ja | ja | 2180 | 810/768/110 | 0.000481 |
| 9 | Heizungstausch Wärmepumpe | heizungstausch | heizungstausch | mittel | 0.9 | ja | ja | 1635 | 817/768/119 | 0.000512 |
| 10 | Wartung Kompositum | wartung | wartung | niedrig | 0.9 | ja | ja | 2403 | 809/768/126 | 0.000520 |
| 11 | Wartung Fußbodenheizung | wartung | wartung | niedrig | 0.9 | ja | ja | 2137 | 811/128/127 | 0.001197 |
| 12 | BAFA Unterlagen | bafa | bafa | niedrig | 0.95 | ja | ja | 3146 | 812/768/149 | 0.000581 |
| 13 | Reklamation laut | reklamation | reklamation | mittel | 0.9 | ja | ja | 2020 | 807/768/130 | 0.000527 |
| 14 | Kante Rückruf | keine | keine | niedrig | 0.4 | ja | nein | 1304 | 814/128/105 | 0.001146 |
| 15 | Kante Erwartung | keine | keine | niedrig | 0.9 | ja | nein | 1284 | 807/128/96 | 0.001114 |
| 16 | Kante Siphon | keine oder reklamation | keine | niedrig | 0.8 | ja | nein | 2122 | 813/768/102 | 0.000465 |

Summe USD (Schätzung aus Token, ohne API-Ticks): 0.014152
Abweichungen von der erwarteten Kategorie: 0
Fälle gesendet: 16
