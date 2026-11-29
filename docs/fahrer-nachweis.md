# Fahrer verbessern: Diagnose, Versuche, Nachweis

Stand: 2026-11-29.

## Ausgangslage

In allen drei Stufen war der Fahrer die Bremse: Er fuhr langsam und streifte oft die Wand.
Gemessen wird hier immer dasselbe: Das Auto mit dem besten Testergebnis fährt je eine Runde auf
40 Kontrollstrecken, die weder Training noch Auswahl je sehen. Die **Wertung** ist das mittlere
Rundentempo über alle 40 Strecken, eine Runde mit Unfall zählt 0. Zum Vergleich dient ein
**perfekter Fahrer auf der Mittellinie** mit demselben Auto (`src/core/reference.js`): Er fährt in
jeder Kurve an der Haftungsgrenze, bremst und beschleunigt so spät und so stark wie möglich.
Auf den 40 Kontrollstrecken käme er auf 147 km/h, eine Runde dauerte im Mittel 34 s. Eine echte
Ideallinie nutzt die Fahrbahnbreite und wäre noch schneller.

## Wo der Fahrer Zeit verlor

Zwei trainierte Fahrer (150 Generationen), je sechs Strecken, Zeitverlust gegenüber dem perfekten
Fahrer, eingeteilt nach dessen Tempo an der Stelle:

| Abschnitt | Zeitverlust |
|---|---|
| Geraden (über 216 km/h möglich) | 2 s |
| mittlere Bögen (126 bis 216 km/h möglich) | 42 bis 50 s |
| enge Kurven (unter 126 km/h möglich) | 8 bis 14 s |

Der Fahrer gab nur 4 bis 8 % der Zeit Vollgas, bremste 30 % der Zeit und erreichte 80 bis 82 % des
perfekten Rundentempos. Er fuhr wie ein vorsichtiger Tempomat: In engen Kurven fast perfekt, in
schnellen Bögen traute er sich nicht.

## Versuche

Jeder Versuch über vier Startwerte. Die Startwerte 1 bis 4 dienten zur Auswahl, die Startwerte 5
bis 8 liefen erst danach als unabhängige Gegenprobe. Gemessen mit dem Code vor der Änderung plus dem
jeweiligen Eingriff (Versuchsaufbau außerhalb des Repos, Messung wie in `scripts/proof-fahrer.js`).

| Versuch | Generationen | Startwerte | Wertung |
|---|---|---|---|
| bisher | 150 | 1 bis 4 | 97 |
| Sichtweite 250 statt 150 m | 150 | 1 bis 4 | 98 |
| 5 statt 3 Strecken je Generation | 150 | 1 bis 4 | 103 |
| feinere Mutation, schärfere Auswahl | 150 | 1 bis 4 | 86 |
| Unfall zählt halbe Distanz | 150 | 1 bis 4 | 105 |
| 90 statt 45 s Fahrzeit | 150 | 1 bis 4 | 92 |
| zufälliger Startpunkt auf der Strecke | 150 | 1 bis 4 | 103 |
| Unfallstrafe und Zufallsstart | 150 | 1 bis 4 | 93 |
| bisher | 400 | 1 bis 4 | 118 |
| Unfallstrafe | 400 | 1 bis 4 | 120 |
| **Zeit bis zur Wand als Eingang** | 150 | 1 bis 4 | **115** |
| **Zeit bis zur Wand und Unfallstrafe** | 150 | 1 bis 4 | **122** |
| *Gegenprobe:* bisher | 150 | 5 bis 8 | 98 |
| *Gegenprobe:* Zeit bis zur Wand und Unfallstrafe | 150 | 5 bis 8 | 111 |
| *Gegenprobe:* Zeit bis zur Wand und Unfallstrafe | 400 | 5 bis 8 | 118 |
| *Gegenprobe:* nur Zeit bis zur Wand | 400 | 5 bis 8 | 117 |

Die Streuung zwischen Startwerten liegt bei etwa ±15, ein Unterschied unter etwa 8 ist also
Zufall. Belastbar sind zwei Ergebnisse:

1. **Der neue Eingang „Zeit bis zur Wand“** bringt in 150 Generationen so viel wie die 2,7-fache
   Trainingszeit ohne ihn. Er ist der Abstand zur Wand geradeaus geteilt durch das Tempo, bis 4 s.
   Das Netz hatte beide Werte schon einzeln, musste ihre Kombination aber erst selbst bilden.
   Mit ihr kann es Bremspunkte direkt erkennen. Der Eingang verrät nichts über die Strecke,
   was das Auto nicht selbst misst.
2. **Länger trainieren lohnt sich:** 400 statt 150 Generationen bringen bei jedem Aufbau etwa 20 %.

Die **Unfallstrafe** war in allen drei direkten Vergleichen leicht vorn (+2 bis +7), aber jedes Mal
innerhalb der Streuung. Sie ist trotzdem eingebaut, weil ein Unfall kurz vor Schluss sonst fast
nichts kostet. Alles andere brachte nichts Belastbares.

## Nachweis

Befehl: `npm run proof:fahrer` (Startwerte 5 bis 8, 400 Generationen)

```
Fahrerqualität nach 400 Generationen "Fahren lernen", Auto mit dem besten Testergebnis, 40 Kontrollstrecken

Seed | Runden geschafft | Rundentempo | % des perfekten Fahrers | Wertung (Unfall = 0) | aus Generation | Rechenzeit
-----|------------------|-------------|-------------------------|----------------------|----------------|-----------
   5 | 39/40            | 127 km/h    | 86 %                    | 124                  | 395            | 276 s
   6 | 39/40            | 135 km/h    | 91 %                    | 132                  | 400            | 255 s
   7 | 38/40            | 131 km/h    | 88 %                    | 124                  | 225            | 284 s
   8 | 40/40            | 92 km/h     | 63 %                    | 92                   | 45             | 275 s

Mittel: 39/40 Runden, 121 km/h, 82 % des perfekten Fahrers, Wertung 118.
```

Vorher, mit demselben Maß und denselben Startwerten nach 150 Generationen: 145 von 160 Runden,
Wertung 98. Jetzt nach 150 Generationen: 160 von 160 Runden, Wertung 111. Nach 400 Generationen
sind es 82 % des perfekten Fahrers, bei den drei guten Startwerten 86 bis 91 %.

**Startwert 8** zeigt eine Grenze der Auswahl: Das Auto mit dem besten Testergebnis stammt dort aus
Generation 45 und fährt 92 km/h. Es schaffte als Einziges alle 20 Teststrecken, und spätere,
schnellere Autos mit 19 von 20 verdrängen es nicht. Die Auswahl bevorzugt Zuverlässigkeit vor Tempo.
Das ist gewollt, kostet aber hier Tempo. Ein möglicher nächster Hebel.

## Was sich für den Nutzer ändert

- Das Netz hat 13 statt 12 Eingänge, im Modus Ausdauer und bei den Teams 16 statt 15.
  Die Netzansicht zeigt den neuen Eingang als „Zeit bis Wand“.
- Gespeicherte Stände von vorher laden weiter. Ihre Fahrer bekommen den neuen Eingang mit Gewicht
  null und fahren zunächst genau wie vorher; das weitere Training kann ihn dann nutzen.
- Die Lernkurve im Modus „Fahren lernen“ zeigt den perfekten Fahrer als gestrichelte Linie,
  und die Kachel „Teststrecken“ nennt das Tempo in Prozent davon. Beides misst dasselbe wie der
  Test: die Distanz in 45 Sekunden ab dem Stand, ein Unfall beendet die Fahrt.
- Wer einen guten Fahrer für Ausdauer und Teams will, lässt „Fahren lernen“ länger laufen:
  Nach etwa 400 Generationen ist der Fahrer deutlich besser als nach 150.

