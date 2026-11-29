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

## Wirkung auf die drei Stufen

Alle drei Nachweise neu gerechnet mit dem verbesserten Fahrer, wörtlich.

### Stufe 1: `npm run proof`

```
Lernnachweis: mindestens 16 von 20 unbekannten Strecken innerhalb von 150 Generationen

Seed | bestanden in Generation | Testsatz (20) | Kontrollsatz (100) | Schwierigkeit am Ende | Rechenzeit
-----|-------------------------|---------------|--------------------|-----------------------|-----------
   1 | 25                      | 19/20         | 97/100             | 0.7                   | 8 s
   2 | 35                      | 18/20         | 85/100             | 1                     | 10 s
   3 | 50                      | 18/20         | 97/100             | 1                     | 16 s
   4 | 30                      | 19/20         | 98/100             | 1                     | 11 s
   5 | 30                      | 18/20         | 90/100             | 1                     | 11 s
   6 | 35                      | 18/20         | 86/100             | 0.8                   | 10 s
   7 | 30                      | 19/20         | 95/100             | 1                     | 10 s
   8 | 25                      | 18/20         | 95/100             | 0.8                   | 9 s
   9 | 20                      | 16/20         | 80/100             | 0.4                   | 7 s
  10 | 30                      | 18/20         | 92/100             | 1                     | 12 s

Kontrollsatz: Das Auto, das den Test als erstes bestand, schafft im Mittel 92 von 100 Strecken, die weder Training noch Auswahl je gesehen haben (schlechtester Startwert: 80).
10 von 10 Startwerten bestanden (gefordert: 8).
```

Vorher wurde der Test nach 40 bis 105 Generationen bestanden, jetzt nach 20 bis 50. Kontrollsatz
im Mittel 92 statt 90 von 100, schlechtester Startwert 80 statt 77.

### Stufe 2: `npm run proof:ausdauer`

```
Nachweis Ausdauer: bis zu 80 Generationen, aufbauend auf 60 Generationen "Fahren lernen"
Start wie auf der Seite: alle Autos mit dem besten Fahrer, 40 Generationen lang lernt nur der Boxenfunk.
Prüfrennen: Kontrollstrecke 50, 480 s. Bestanden heißt: Rennen beendet (also nie mit leerem Tank), mindestens ein Stopp, und ohne Box wäre der Tank leer.

Seed | bestanden in Gen. | Stopps | Stints (s)        | Distanz  | Gen. 5: Distanz, Ende | Rechenzeit
-----|-------------------|--------|-------------------|----------|-----------------------|-----------
   1 | 15                | 5      | 130 / 64 / 69 / 64 / 63 | 9578 m   | 9266 m, sprit         | 516 s
   2 | 5                 | 4      | 126 / 62 / 62 / 62 / 77 | 9981 m   | 9981 m, zeit          | 562 s
   3 | 5                 | 4      | 90 / 89 / 89 / 91 / 58 | 7366 m   | 7366 m, zeit          | 561 s
   4 | 10                | 3      | 133 / 132 / 132 / 11 | 9823 m   | 8616 m, sprit         | 564 s
   5 | 5                 | 6      | 62 / 61 / 62 / 61 / 61 / 62 / 1 | 9602 m   | 9602 m, zeit          | 594 s
   6 | 5                 | 5      | 68 / 67 / 67 / 66 / 67 / 51 | 9192 m   | 9192 m, zeit          | 588 s

Ist die gelernte Strategie gut? Mittlere Distanz des letzten besten Autos auf 6 Kontrollstrecken, 480 s,
gegen feste Vergleichsstrategien mit demselben Fahrer und demselben Tempo:

Seed | gelernt  | jede Runde Box | so spät wie möglich | nie Box  | Stopps je Rennen: Gen. 40 / am Ende
-----|----------|----------------|---------------------|----------|--------------------------------
   1 | 10143 m  | 9715 m         | 10696 m             | 3286 m   | 3.7 / 5.3
   2 | 10160 m  | 8984 m         | 10278 m             | 4112 m   | 2.3 / 4.0
   3 | 9477 m   | 9087 m         | 10275 m             | 4096 m   | 2.0 / 3.3
   4 | 9695 m   | 9623 m         | 10475 m             | 3779 m   | 2.0 / 6.0
   5 | 10066 m  | 9848 m         | 9016 m              | 3204 m   | 2.3 / 5.0
   6 | 11328 m  | 9776 m         | 11222 m             | 4141 m   | 2.7 / 3.0

Gelernte Strategie mindestens so gut wie "so spät wie möglich": bei 2 von 6 Startwerten.
6 von 6 Startwerten bestanden (gefordert: 4).
```

Das beste Auto kommt im Mittel 10 145 m weit statt 9 501 m (+7 %). Die gelernte Strategie liegt im
Mittel knapp 2 % hinter der Handregel „so spät wie möglich“, vorher 5 %.

### Stufe 3: `npm run proof:teams -- --first 4`

```
Nachweis Teams: Liga über 60 Generationen, aufbauend auf 60 Generationen "Fahren lernen" (bester Fahrer, 40 Generationen eingefroren)
Danach 6 Geisterrennen je Startwert auf Kontrollstrecken, 480 s. Jedes Team wählt sein Auto in einem Qualifying auf zwei anderen Kontrollstrecken.

Seed | Team      | im Ziel | Siege | Distanz  | % des Besten | Stopps | Stint   | Tempo am Ende | Ausfälle
-----|-----------|---------|-------|----------|--------------|--------|---------|---------------|---------
   4 | Prototyp  | 6/6     | 0     | 10401 m  | 96 %         | 6.2    | 51 s    | 66 %          | -
   4 | GT        | 6/6     | 3     | 10862 m  | 100 %        | 2.5    | 134 s   | 93 %          | -
   4 | Leichtbau | 6/6     | 0     | 9915 m   | 91 %         | 6.2    | 53 s    | 80 %          | -
   4 | Zwilling  | 6/6     | 3     | 10676 m  | 98 %         | 3.3    | 113 s   | 86 %          | -
     | Rennen, in denen alle vier ins Ziel kamen: 6 von 6 · Schwierigkeit 1 · 1337 s Rechenzeit
   5 | Prototyp  | 6/6     | 0     | 9869 m   | 97 %         | 6.2    | 52 s    | 78 %          | -
   5 | GT        | 6/6     | 4     | 10218 m  | 100 %        | 6.2    | 55 s    | 85 %          | -
   5 | Leichtbau | 6/6     | 0     | 9946 m   | 97 %         | 6.2    | 54 s    | 99 %          | -
   5 | Zwilling  | 5/6     | 2     | 10164 m  | 99 %         | 4.5    | 62 s    | 56 %          | 1× sprit
     | Rennen, in denen alle vier ins Ziel kamen: 5 von 6 · Schwierigkeit 1 · 1364 s Rechenzeit
   6 | Prototyp  | 5/6     | 0     | 10544 m  | 93 %         | 5.3    | 53 s    | 38 %          | 1× sprit
   6 | GT        | 5/6     | 3     | 11328 m  | 100 %        | 2.0    | 145 s   | 69 %          | 1× sprit
   6 | Leichtbau | 6/6     | 1     | 10676 m  | 94 %         | 6.3    | 51 s    | 94 %          | -
   6 | Zwilling  | 6/6     | 2     | 10959 m  | 97 %         | 3.0    | 125 s   | 89 %          | -
     | Rennen, in denen alle vier ins Ziel kamen: 4 von 6 · Schwierigkeit 1 · 1329 s Rechenzeit

Selbstprüfung von Rangliste und Stints gegen die Simulation: ohne Abweichung.
Kein Team liegt unter 70 % des Besten.
3 von 3 Startwerten bestanden (alle vier Teams in mindestens einem Rennen im Ziel).
```

Gegenüber Stufe 3 (gleiche Startwerte 4 bis 6) fahren alle Teams 6 bis 8 % weiter. In 15 von 18
Rennen kommen alle vier ins Ziel, vorher 13. Der Leichtbau gewinnt jetzt ein Rennen.
