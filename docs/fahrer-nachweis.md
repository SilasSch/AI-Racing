# Fahrer verbessern: Diagnose, Versuche, Nachweis

Stand: 2026-11-29.

## Ergebnis in einem Satz

Ein zusätzlicher Eingang, **die Zeit bis zur Wand voraus**, macht den Fahrer auf unbekannten
Strecken um etwa 17 % schneller (89 statt 77 % eines perfekten Fahrers), ohne dass er öfter
verunglückt. Alles andere, was versucht wurde, brachte nichts Belastbares.

## Wie gemessen wird

Das Auto mit dem besten Testergebnis fährt je eine Runde aus dem Stand auf 40 Kontrollstrecken,
die weder Training noch Auswahl je sehen. Sie reichen von leicht bis schwer (Kontrollsatz
Nr. 0 bis 97). Die **Wertung** ist das mittlere Rundentempo über alle 40 Strecken in km/h, eine Runde
mit Unfall zählt 0. Zum Vergleich dient ein **perfekter Fahrer auf der Mittellinie** mit demselben
Auto, ebenfalls aus dem Stand (`src/core/reference.js`): Er fährt in jeder Kurve an der
Haftungsgrenze und bremst und beschleunigt so spät und so stark wie möglich. Das ist eine Näherung.
Sie lässt außer Acht, dass Bremsen in der Kurve Seitenführung kostet (macht sie zu schnell) und
dass der Luftwiderstand beim Bremsen mithilft (macht sie zu langsam). Eine echte Ideallinie nutzt
die Fahrbahnbreite und wäre schneller.

Gemessen wird mit `npm run proof:fahrer`: 8 Startwerte (9 bis 16), je 150 Generationen.
Die Streuung zwischen Startwerten liegt bei etwa ±11 Punkten.

## Wo der Fahrer Zeit verlor

Zwei trainierte Fahrer vor der Änderung (150 Generationen), je sechs Strecken, Zeitverlust gegenüber
dem perfekten Fahrer auf einer fliegenden Runde, eingeteilt nach dessen Tempo an der Stelle:

| Abschnitt | Zeitverlust |
|---|---|
| Geraden (über 216 km/h möglich) | 2 s |
| mittlere Bögen (126 bis 216 km/h möglich) | 42 bis 50 s |
| enge Kurven (unter 126 km/h möglich) | 8 bis 14 s |

Der Fahrer gab nur 4 bis 8 % der Zeit Vollgas und bremste 30 % der Zeit. Er fuhr wie ein vorsichtiger
Tempomat: In engen Kurven fast perfekt, in schnellen Bögen traute er sich nicht.

## Erkundung

Zuerst liefen kleine Versuche über je 4 Startwerte (1 bis 4). Sie dienten nur dazu, Kandidaten zu
finden. Gemessen wurde da noch auf den leichteren zwei Dritteln der Kontrollstrecken; die Zahlen sind
untereinander vergleichbar, aber nicht mit den Zahlen weiter unten.

| Versuch (150 Generationen) | Wertung |
|---|---|
| bisher | 97 |
| Sichtweite 250 statt 150 m | 98 |
| 5 statt 3 Strecken je Generation | 103 |
| feinere Mutation, schärfere Auswahl | 86 |
| Unfall zählt halbe Distanz | 105 |
| 90 statt 45 s Fahrzeit | 92 |
| zufälliger Startpunkt auf der Strecke | 103 |
| Unfallstrafe und Zufallsstart | 93 |
| Zeit bis zur Wand als Eingang | 115 |
| Zeit bis zur Wand und Unfallstrafe | 122 |

Bei vier Startwerten hat der Unterschied zweier Mittelwerte eine Unsicherheit von etwa ±12. Nur die
Zeit bis zur Wand lag deutlich darüber. Länger trainieren (400 statt 150 Generationen) brachte in
diesen Versuchen ebenfalls viel, bei der Gegenprobe auf den Startwerten 5 bis 8 aber nur noch +6 %
und etwas weniger geschaffte Runden. Das ist nicht belastbar und wurde nicht weiter verfolgt.

## Entscheidender Vergleich

Acht neue Startwerte (9 bis 16), an denen nichts ausgewählt wurde, gemessen wie oben beschrieben.
Alle drei Varianten trainierten 150 Generationen.

| Startwert | bisher | Zeit bis zur Wand | Zeit bis zur Wand + Unfallstrafe |
|---|---|---|---|
| 9 | 99,8 | 114,8 | 118,5 |
| 10 | 112,7 | 110,5 | 121,0 |
| 11 | 106,3 | 114,3 | 87,9 |
| 12 | 96,6 | 116,1 | 121,6 |
| 13 | 100,2 | 117,2 | 109,6 |
| 14 | 92,9 | 118,5 | 115,4 |
| 15 | 94,1 | 108,5 | 119,1 |
| 16 | 73,8 | 110,3 | 116,2 |
| **Mittel** | **97,0** | **113,8** | **113,7** |
| Runden geschafft | 312 von 320 | 316 von 320 | 316 von 320 |
| % des perfekten Fahrers | 77 % | 89 % | 89 % |

- **Zeit bis zur Wand:** im Mittel +16,7 Punkte gegenüber bisher, Messunsicherheit ±4,1, besser bei
  7 von 8 Startwerten. Die Ergebnisse streuen auch deutlich weniger (±3,6 statt ±11,4).
  **Eingebaut.** Der Eingang ist der Abstand zur Wand geradeaus geteilt durch das eigene Tempo, bis
  4 s. Das Netz hatte beide Werte schon einzeln, musste ihre Kombination aber selbst bilden. Mit ihr
  erkennt es Bremspunkte direkt. Er verrät nichts über die Strecke, was das Auto nicht selbst misst.
- **Unfallstrafe** (eine Fahrt, die an der Wand endet, zählt für die Auswahl halb): −0,1 ± 4,4 und
  größere Streuung. **Nicht eingebaut.** Zwischenzeitlich war sie es; sie wurde nach diesem Vergleich
  wieder entfernt. Ausgewählt wird weiter nach gefahrener Distanz, wie im Design vorgesehen.

## Nachweis

Befehl: `npm run proof:fahrer` (Startwerte 9 bis 16, 150 Generationen). Die Ausgabe stimmt Zahl für
Zahl mit der Spalte „Zeit bis zur Wand“ oben überein.

```
Fahrerqualität nach 150 Generationen "Fahren lernen", Auto mit dem besten Testergebnis, 40 Kontrollstrecken

Seed | Runden geschafft | Rundentempo | % des perfekten Fahrers | Wertung (Unfall = 0) | aus Generation | Rechenzeit
-----|------------------|-------------|-------------------------|----------------------|----------------|-----------
   9 | 40/40            | 115 km/h    | 89 %                    | 115                  | 100            | 85 s
  10 | 39/40            | 113 km/h    | 87 %                    | 110                  | 85             | 77 s
  11 | 39/40            | 117 km/h    | 90 %                    | 114                  | 100            | 78 s
  12 | 39/40            | 119 km/h    | 92 %                    | 116                  | 135            | 77 s
  13 | 39/40            | 120 km/h    | 93 %                    | 117                  | 120            | 86 s
  14 | 40/40            | 119 km/h    | 92 %                    | 119                  | 95             | 83 s
  15 | 40/40            | 109 km/h    | 84 %                    | 109                  | 65             | 75 s
  16 | 40/40            | 110 km/h    | 85 %                    | 110                  | 100            | 77 s

Mittel: 39.5/40 Runden, 115 km/h, 89 % des perfekten Fahrers, Wertung 114.
```

## Wirkung auf die drei Stufen

Alle drei Nachweise neu gerechnet mit dem endgültigen Fahrer, wörtlich.

### Stufe 1: `npm run proof`

```
Lernnachweis: mindestens 16 von 20 unbekannten Strecken innerhalb von 150 Generationen

Seed | bestanden in Generation | Testsatz (20) | Kontrollsatz (100) | Schwierigkeit am Ende | Rechenzeit
-----|-------------------------|---------------|--------------------|-----------------------|-----------
   1 | 40                      | 19/20         | 92/100             | 1                     | 14 s
   2 | 40                      | 17/20         | 97/100             | 1                     | 10 s
   3 | 30                      | 20/20         | 100/100            | 1                     | 11 s
   4 | 40                      | 19/20         | 93/100             | 1                     | 11 s
   5 | 50                      | 17/20         | 79/100             | 1                     | 19 s
   6 | 60                      | 17/20         | 96/100             | 1                     | 24 s
   7 | 40                      | 16/20         | 82/100             | 1                     | 12 s
   8 | 65                      | 19/20         | 92/100             | 1                     | 19 s
   9 | 45                      | 16/20         | 69/100             | 1                     | 16 s
  10 | 40                      | 19/20         | 99/100             | 1                     | 14 s

Kontrollsatz: Das Auto, das den Test als erstes bestand, schafft im Mittel 90 von 100 Strecken, die weder Training noch Auswahl je gesehen haben (schlechtester Startwert: 69).
10 von 10 Startwerten bestanden (gefordert: 8).
```

Der Test wird früher bestanden: nach 30 bis 65 Generationen statt 40 bis 105. Das Auto, das ihn als
erstes besteht, ist auf dem Kontrollsatz aber nicht zuverlässiger als vorher: im Mittel 90 von 100
wie vorher, beim schwächsten Startwert 69 statt 77. Es wird eben früher im Training ausgewählt.

### Stufe 2: `npm run proof:ausdauer`

```
Nachweis Ausdauer: bis zu 80 Generationen, aufbauend auf 60 Generationen "Fahren lernen"
Start wie auf der Seite: alle Autos mit dem besten Fahrer, 40 Generationen lang lernt nur der Boxenfunk.
Prüfrennen: Kontrollstrecke 50, 480 s. Bestanden heißt: Rennen beendet (also nie mit leerem Tank), mindestens ein Stopp, und ohne Box wäre der Tank leer.

Seed | bestanden in Gen. | Stopps | Stints (s)        | Distanz  | Gen. 5: Distanz, Ende | Rechenzeit
-----|-------------------|--------|-------------------|----------|-----------------------|-----------
   1 | 5                 | 5      | 114 / 61 / 57 / 57 / 60 / 23 | 10251 m  | 10251 m, zeit         | 518 s
   2 | 5                 | 2      | 155 / 152 / 125   | 9028 m   | 9028 m, zeit          | 466 s
   3 | 5                 | 5      | 124 / 59 / 68 / 70 / 70 | 9578 m   | 9578 m, zeit          | 526 s
   4 | 5                 | 5      | 113 / 56 / 56 / 56 / 56 / 41 | 10675 m  | 10675 m, zeit         | 471 s
   5 | 5                 | 5      | 123 / 62 / 62 / 63 / 65 / 2 | 9618 m   | 9618 m, zeit          | 529 s
   6 | 5                 | 5      | 127 / 64 / 64 / 64 / 64 | 9578 m   | 9578 m, zeit          | 513 s

Ist die gelernte Strategie gut? Mittlere Distanz des letzten besten Autos auf 6 Kontrollstrecken, 480 s,
gegen feste Vergleichsstrategien mit demselben Fahrer und demselben Tempo:

Seed | gelernt  | jede Runde Box | so spät wie möglich | nie Box  | Stopps je Rennen: Gen. 40 / am Ende
-----|----------|----------------|---------------------|----------|--------------------------------
   1 | 10722 m  | 10277 m        | 11105 m             | 3432 m   | 4.7 / 5.3
   2 | 9965 m   | 8660 m         | 9690 m              | 4908 m   | 2.3 / 2.7
   3 | 10229 m  | 9749 m         | 10713 m             | 3446 m   | 4.0 / 3.7
   4 | 11022 m  | 9732 m         | 11136 m             | 4193 m   | 2.3 / 3.7
   5 | 11072 m  | 8964 m         | 10799 m             | 4863 m   | 3.0 / 2.0
   6 | 10185 m  | 9924 m         | 9393 m              | 3129 m   | 4.3 / 4.3

Gelernte Strategie mindestens so gut wie "so spät wie möglich": bei 3 von 6 Startwerten.
6 von 6 Startwerten bestanden (gefordert: 4).
```

Das beste Auto kommt im Mittel 10 533 m weit statt 9 501 m (+11 %). Die gelernte Boxenstrategie
liegt jetzt im Mittel gleichauf mit der Handregel „so spät wie möglich“ (10 533 gegen 10 473 m),
vorher 5 % dahinter. Alle sechs Startwerte bestehen schon in Generation 5.

### Stufe 3: `npm run proof:teams -- --first 4`

```
Nachweis Teams: Liga über 60 Generationen, aufbauend auf 60 Generationen "Fahren lernen" (bester Fahrer, 40 Generationen eingefroren)
Danach 6 Geisterrennen je Startwert auf Kontrollstrecken, 480 s. Jedes Team wählt sein Auto in einem Qualifying auf zwei anderen Kontrollstrecken.

Seed | Team      | im Ziel | Siege | Distanz  | % des Besten | Stopps | Stint   | Tempo am Ende | Ausfälle
-----|-----------|---------|-------|----------|--------------|--------|---------|---------------|---------
   4 | Prototyp  | 6/6     | 0     | 10491 m  | 94 %         | 6.2    | 51 s    | 78 %          | -
   4 | GT        | 5/6     | 2     | 11164 m  | 100 %        | 3.0    | 113 s   | 78 %          | 1× sprit
   4 | Leichtbau | 6/6     | 0     | 10531 m  | 94 %         | 6.3    | 52 s    | 97 %          | -
   4 | Zwilling  | 6/6     | 4     | 11214 m  | 100 %        | 3.0    | 113 s   | 98 %          | -
     | Rennen, in denen alle vier ins Ziel kamen: 5 von 6 · Schwierigkeit 1 · 1161 s Rechenzeit
   5 | Prototyp  | 6/6     | 1     | 10254 m  | 99 %         | 6.2    | 52 s    | 98 %          | -
   5 | GT        | 6/6     | 4     | 10400 m  | 100 %        | 4.5    | 79 s    | 98 %          | -
   5 | Leichtbau | 6/6     | 1     | 10293 m  | 99 %         | 6.2    | 54 s    | 88 %          | -
   5 | Zwilling  | 6/6     | 0     | 9924 m   | 95 %         | 5.2    | 67 s    | 96 %          | -
     | Rennen, in denen alle vier ins Ziel kamen: 6 von 6 · Schwierigkeit 1 · 1186 s Rechenzeit
   6 | Prototyp  | 6/6     | 0     | 10096 m  | 94 %         | 6.2    | 51 s    | 82 %          | -
   6 | GT        | 6/6     | 0     | 10124 m  | 94 %         | 6.2    | 54 s    | 68 %          | -
   6 | Leichtbau | 6/6     | 3     | 10637 m  | 99 %         | 6.3    | 52 s    | 93 %          | -
   6 | Zwilling  | 6/6     | 3     | 10788 m  | 100 %        | 3.0    | 116 s   | 51 %          | -
     | Rennen, in denen alle vier ins Ziel kamen: 6 von 6 · Schwierigkeit 1 · 1245 s Rechenzeit

Selbstprüfung von Rangliste und Stints gegen die Simulation: ohne Abweichung.
Kein Team liegt unter 70 % des Besten.
3 von 3 Startwerten bestanden (alle vier Teams in mindestens einem Rennen im Ziel).
```

Gegenüber Stufe 3 auf denselben Startwerten fahren die Teams weiter: Prototyp +7 %, GT +11 %,
Leichtbau +12 %, Zwilling +6 %. In 17 von 18 Rennen kommen alle vier ins Ziel, vorher 13. Die Siege
verteilen sich gleichmäßiger: Zwilling 7, GT 6, Leichtbau 4, Prototyp 1 (vorher Leichtbau 0).

## Was sich für den Nutzer ändert

- Das Netz hat 13 statt 12 Eingänge, im Modus Ausdauer und bei den Teams 16 statt 15.
  Die Netzansicht zeigt den neuen Eingang als „Zeit bis Wand“.
- Gespeicherte Stände von vorher laden weiter. Ihre Fahrer bekommen den neuen Eingang mit Gewicht
  null und fahren zunächst genau wie vorher; das weitere Training kann ihn dann nutzen.
- Die Lernkurve im Modus „Fahren lernen“ zeigt den perfekten Fahrer als gestrichelte Linie im
  Tempo-Feld, und die Kachel „Teststrecken“ nennt das Tempo in Prozent davon. Beides misst dasselbe
  wie der Test: die Distanz in 45 Sekunden ab dem Stand, ein Unfall beendet die Fahrt. Früh im
  Training liegt der Wert niedrig, weil Unfälle mitzählen.

## Bekannte Grenzen

- Als „bester Fahrer“ gilt das Auto mit den meisten geschafften Teststrecken. Ein langsames Auto,
  das als Einziges alle 20 schafft, bleibt der beste Fahrer, auch wenn spätere Autos mit 19 von 20
  deutlich schneller sind. Die Auswahl bevorzugt Zuverlässigkeit vor Tempo.
- Der perfekte Fahrer ist eine Näherung (siehe „Wie gemessen wird“).
