# Boxenfunk verbessern: Design

Stand: 2026-11-30. Kurzes Design, vom Auftraggeber im Gespräch freigegeben („ja, so vorgehen“).

## Warum

Im Rennen-Tab fahren die Autos fast jede Runde an die Box. Gemessen: Der Boxenfunk der Liga stoppt ab Generation 1 in fast jeder Runde und kommt nicht davon weg. In den trainierten Populationen stoppen 22 bis 36 von 40 Autos je Team jede Runde; die übrigen stoppen viel seltener und bleiben meist mit leerem Tank liegen. Den Mittelweg trifft die Mutation selten, und ein leerer Tank kostet den Rest des Rennens. Eine einfache Regel („Box, wenn der Sprit für weniger als 1,5 Runden reicht“) fährt mit denselben Autos auf leichten Strecken 16 bis 24 % weiter, auf schweren 5 bis 10 %.

## Ziele

- Der Boxenfunk lernt, nur zu stoppen, wenn es sich lohnt, ohne einprogrammierte Regel.
- **Abnahme:** Im Nachweis kommt jedes Team im Mittel mindestens so weit wie mit der Regel, gemessen mit denselben Autos, derselben Fahrweise und demselben Tempo. Kein Team bleibt öfter mit leerem Tank liegen als heute. Die Abnahme von Stufe 4 gilt weiter.
- Rechenzeit höchstens 1,5× (Entscheidung des Auftraggebers).

## Nicht-Ziele

- Modi „Fahren lernen“ und „Ausdauer“ ändern sich nicht. Der Boxenfunk im Modus Ausdauer erreicht das Niveau der Handregel schon.
- Keine Boxenregel, keine Belohnung für wenige Stopps.

## Ansätze (Kurzversuch, GT, Startwerte 4 bis 6, 40 Generationen nur Boxenfunk)

| Ansatz | Rechenzeit | Ergebnis |
|---|---|---|
| heute: 3 schwere Strecken je Generation | 1× | 1 von 3 dem „jede Runde“ entkommen |
| 5 schwere Strecken | 1,6× | 2 von 3 |
| **gemischte Schwierigkeit** (ein Drittel, zwei Drittel, volle Schwierigkeit) | 1× | **3 von 3**, gegen die Regel 3 von 3 vorn auf gemischten Kontrollstrecken |
| doppelte Mutationsstärke für den Boxenfunk | 1× | schlechter, viele Ausfälle |
| gelernte Spritschwelle statt Ja/Nein (schon zurückgenommen) | 1× | kein Erfolg, Ausfälle mit leerem Tank |

Gewählt: **gemischte Schwierigkeit**. Auf leichten Strecken verliert „jede Runde Box“ deutlich, das gibt der Auswahl ein klares Signal.

Gegenprobe mit allen Teams:
- Zwilling 3 von 3 besser.
- Prototyp etwa gleich; für ihn ist fast jede Runde auf schweren Strecken richtig.
- **Leichtbau kippte bei einem von drei Startwerten:** Er sparte Stopps, und der Tank lief leer.

Rückfall, falls der volle Nachweis das zeigt: gemischte Schwierigkeit **und** 5 Strecken je Generation (1,6×).

## Was gebaut wird

- **Liga:** Ist die gemeinsame Schwierigkeit oben angekommen (1, also 10/10), fahren die drei Strecken einer Generation mit den Schwierigkeiten 1/3, 2/3 und 1. Darunter fahren alle drei mit der aktuellen Schwierigkeit, wie bisher.
  - Grund für diese Schwelle (meine Entscheidung): Mit zwei leichteren Strecken wäre das Elite-Auto fast immer auf 2 von 3 Strecken sauber, und der Lehrplan würde einfach durchsteigen.
- **Nachweis Verkehr:**
  - Für jedes Team fahren dieselben Rennautos als Geisterrennen auch mit der Regel.
  - Gezählt werden Ausfälle mit leerem Tank (Verkehr und Geister).
  - Die Abnahme oben wird geprüft und ausgegeben.
  - Grundlage für „heute“: dieselbe Auswertung auf den gespeicherten Ligen des letzten Stufe-4-Nachweises.
- **Seite:** Statuszeile und Erklärtext im Modus Teams nennen die Schwierigkeit der laufenden Strecke und die gemischten Strecken.

## Dem Erbauer überlassen

- Genaue Werte 1/3 und 2/3, solange der Nachweis sie trägt.
- Wie die Statuszeile die Schwierigkeit zeigt.

## Bekannte Risiken

- Die Fahrer trainieren nach der eingefrorenen Phase auch auf leichteren Strecken. Ob sie auf schweren schlechter werden, zeigen der Nachweis (Distanzen gegen den letzten Lauf) und die Teststrecken.
- Gespeicherte Ligen laden unverändert; ihr Boxenfunk lernt ab dann auf gemischten Strecken weiter.

## Nachtrag 2026-12-02: Ergebnis

Abnahme verfehlt, Ansatz zurückgenommen.

- Im vollen Lauf mit gemischter Schwierigkeit lagen alle Teams weiter hinter der Regel.
- Der GT blieb 7-mal mit leerem Tank liegen.
- Der Rückfall mit 5 Strecken und weitere Varianten (Verbrauchsschätzung vor der ersten Runde, zentrierte Spritanzeige) zeigten im Kurzversuch keine verlässliche Besserung. Das Rauschen zwischen den Startwerten war größer als die Unterschiede.

Entscheidung des Auftraggebers: abschließen und dokumentieren (`docs/boxenfunk-nachweis.md`). Im Code bleibt der Vergleich mit der Regel im Verkehrs-Nachweis, nur berichtet.
