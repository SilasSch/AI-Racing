# Stufe 3: Nachweis und Messung

Stand: 2026-11-28. Die Ausgaben stammen vom Code dieses Commits und sind wörtlich wiedergegeben.

## Nachweis

Abnahme laut Design (Abschnitt 12, Stufe 3): Alle vier Teams beenden ein Rennen auf einer ungesehenen
Strecke. Rangliste und Strategie-Diagramm stimmen mit den Simulationsdaten überein.
Befehl: `npm run proof:teams`

### Startwerte 1 bis 3

An diesen drei Startwerten wurden die Teamwerte abgestimmt und das Qualifying eingeführt.

```
Nachweis Teams: Liga über 60 Generationen, aufbauend auf 60 Generationen "Fahren lernen" (bester Fahrer, 40 Generationen eingefroren)
Danach 6 Geisterrennen je Startwert auf Kontrollstrecken, 480 s. Jedes Team wählt sein Auto in einem Qualifying auf zwei anderen Kontrollstrecken.

Seed | Team      | im Ziel | Siege | Distanz  | % des Besten | Stopps | Stint   | Tempo am Ende | Ausfälle
-----|-----------|---------|-------|----------|--------------|--------|---------|---------------|---------
   1 | Prototyp  | 6/6     | 0     | 6406 m   | 74 %         | 3.8    | 93 s    | 44 %          | -
   1 | GT        | 6/6     | 1     | 8595 m   | 99 %         | 5.0    | 65 s    | 68 %          | -
   1 | Leichtbau | 5/6     | 0     | 7045 m   | 81 %         | 4.0    | 68 s    | 70 %          | 1× schaden
   1 | Zwilling  | 6/6     | 5     | 8712 m   | 100 %        | 5.2    | 66 s    | 51 %          | -
     | Rennen, in denen alle vier ins Ziel kamen: 5 von 6 · Schwierigkeit 1
   2 | Prototyp  | 4/6     | 1     | 9650 m   | 96 %         | 4.2    | 66 s    | 91 %          | 2× sprit
   2 | GT        | 6/6     | 3     | 10009 m  | 100 %        | 3.0    | 125 s   | 84 %          | -
   2 | Leichtbau | 6/6     | 0     | 9189 m   | 92 %         | 5.8    | 55 s    | 84 %          | -
   2 | Zwilling  | 6/6     | 2     | 9956 m   | 99 %         | 2.5    | 141 s   | 95 %          | -
     | Rennen, in denen alle vier ins Ziel kamen: 4 von 6 · Schwierigkeit 1
   3 | Prototyp  | 6/6     | 0     | 9764 m   | 92 %         | 4.8    | 58 s    | 41 %          | -
   3 | GT        | 5/6     | 3     | 10582 m  | 100 %        | 2.5    | 121 s   | 99 %          | 1× sprit
   3 | Leichtbau | 5/6     | 0     | 9530 m   | 90 %         | 5.5    | 54 s    | 88 %          | 1× schaden
   3 | Zwilling  | 6/6     | 3     | 10536 m  | 100 %        | 2.7    | 129 s   | 98 %          | -
     | Rennen, in denen alle vier ins Ziel kamen: 4 von 6 · Schwierigkeit 1

Selbstprüfung von Rangliste und Stints gegen die Simulation: ohne Abweichung.
Kein Team liegt unter 70 % des Besten.
3 von 3 Startwerten bestanden (alle vier Teams in mindestens einem Rennen im Ziel).
```

Diese Ausgabe stammt aus den gespeicherten Ligen des Trainingslaufs, erneut gefahren mit dem
endgültigen Code und der verschärften Selbstprüfung. Die Zeilen sind identisch mit dem Trainingslauf.

### Startwerte 4 bis 6: Bestätigung

An diesen Startwerten wurde nichts abgestimmt. Sie liefen erst, als Teamwerte und Qualifying feststanden.

```
Nachweis Teams: Liga über 60 Generationen, aufbauend auf 60 Generationen "Fahren lernen" (bester Fahrer, 40 Generationen eingefroren)
Danach 6 Geisterrennen je Startwert auf Kontrollstrecken, 480 s. Jedes Team wählt sein Auto in einem Qualifying auf zwei anderen Kontrollstrecken.

Seed | Team      | im Ziel | Siege | Distanz  | % des Besten | Stopps | Stint   | Tempo am Ende | Ausfälle
-----|-----------|---------|-------|----------|--------------|--------|---------|---------------|---------
   4 | Prototyp  | 5/6     | 2     | 9645 m   | 95 %         | 2.3    | 134 s   | 64 %          | 1× sprit
   4 | GT        | 5/6     | 2     | 10101 m  | 100 %        | 2.8    | 108 s   | 87 %          | 1× schaden
   4 | Leichtbau | 6/6     | 0     | 9357 m   | 93 %         | 5.5    | 58 s    | 75 %          | -
   4 | Zwilling  | 6/6     | 2     | 10058 m  | 100 %        | 2.5    | 129 s   | 89 %          | -
     | Rennen, in denen alle vier ins Ziel kamen: 4 von 6 · Schwierigkeit 1 · 1152 s Rechenzeit
   5 | Prototyp  | 6/6     | 0     | 9701 m   | 96 %         | 6.0    | 56 s    | 52 %          | -
   5 | GT        | 5/6     | 0     | 9043 m   | 90 %         | 2.2    | 155 s   | 99 %          | 1× schaden
   5 | Leichtbau | 6/6     | 0     | 9490 m   | 94 %         | 5.8    | 56 s    | 96 %          | -
   5 | Zwilling  | 6/6     | 6     | 10087 m  | 100 %        | 2.8    | 123 s   | 90 %          | -
     | Rennen, in denen alle vier ins Ziel kamen: 5 von 6 · Schwierigkeit 1 · 1142 s Rechenzeit
   6 | Prototyp  | 6/6     | 1     | 9367 m   | 95 %         | 5.8    | 54 s    | 78 %          | -
   6 | GT        | 6/6     | 1     | 9474 m   | 96 %         | 5.8    | 52 s    | 94 %          | -
   6 | Leichtbau | 6/6     | 0     | 9229 m   | 94 %         | 5.5    | 54 s    | 74 %          | -
   6 | Zwilling  | 4/6     | 4     | 9867 m   | 100 %        | 2.3    | 102 s   | 43 %          | 2× sprit
     | Rennen, in denen alle vier ins Ziel kamen: 4 von 6 · Schwierigkeit 1 · 893 s Rechenzeit

Selbstprüfung von Rangliste und Stints gegen die Simulation: ohne Abweichung.
Kein Team liegt unter 70 % des Besten.
3 von 3 Startwerten bestanden (alle vier Teams in mindestens einem Rennen im Ziel).
```

## Was das zeigt und was nicht

- **Die Abnahme ist erfüllt**, bei allen sechs Startwerten. In 26 von 36 Rennen kamen alle vier Teams
  ins Ziel. Die Selbstprüfung vergleicht jede Zeile der Rangliste mit ihrem Auto (Distanz, Runden,
  Stopps, Stint, Status, Abstand) und die Summe aus Stints und Standzeit mit der Rennzeit:
  keine Abweichung. Die Browser-Prüfung vergleicht zusätzlich die angezeigte Tabelle und die Balken
  des Diagramms mit den Autos.
- **Verschiedene Autos führen zu verschiedenen Strategien, soweit die Physik sie erzwingt.**
  Der Leichtbau mit kleinem Tank stoppt in allen sechs Ligen fast jede Runde (4,0 bis 5,8 Stopps,
  Stints von 54 bis 68 s). GT und Zwilling fahren meist Doppelstints (2,2 bis 3,0 Stopps, Stints von
  102 bis 155 s). Der GT geht aber in zwei Ligen und der Zwilling in einer ebenfalls jede Runde
  an die Box. Der Prototyp liegt mal hier,
  mal dort (2,3 bis 6,0 Stopps). Mehr als die Stintlänge unterscheidet die Teams nicht erkennbar.
- **Kein Team ist chancenlos, aber eines gewinnt nie.** Alle liegen bei mindestens 74 % des Besten,
  in der Bestätigung bei mindestens 90 %. Von 36 Rennen gewinnt der Zwilling 22, der GT 10,
  der Prototyp 4, der Leichtbau keines.
- **Das größere Netz bringt wenig.** Der Zwilling hat dasselbe Auto wie der GT und ein doppelt so
  breites Fahrer-Netz. Er kommt im Mittel 2,4 % weiter und gewinnt öfter, liegt aber bei drei von
  sechs Startwerten gleichauf. Bei dieser Streuung ist das kein belastbarer Vorteil.
- **Leistung nützt nichts.** Der Prototyp hat 420 kW, die Fahrer rufen im Schnitt rund 25 kW ab.
  Sein Durst kostet ihn mehr, als seine Leistung bringt.

## Wie es zu diesem Stand kam

Drei Läufe auf den Startwerten 1 bis 3. Die ersten beiden bestanden die Selbstprüfung nicht oder
verfehlten die Abnahme, das steht hier, damit die Reihenfolge der Entscheidungen nachvollziehbar ist.

| Lauf | Teamwerte | Rennauto | Ergebnis |
|---|---|---|---|
| 1 | Startwerte des Plans | zuletzt getestetes bestes Auto | 3 von 3 bestanden, aber Prototyp bei Startwert 1 nur 55 % des Besten; Selbstprüfung meldet 3 Abweichungen bei der Standzeit |
| 2 | Prototyp weniger durstig und mit mehr Haftung, Leichtbau mit 80 kg Tank | wie Lauf 1 | 2 von 3 bestanden: Beim Prototyp fuhr das gemeldete beste Auto in 5 von 6 Rennen den Tank leer |
| 3 | wie Lauf 2 | Qualifying | 3 von 3 bestanden, kein Team unter 70 % |

- **Standzeit:** Ein Stopp wurde beim Einfahren voll gezählt, auch wenn das Rennen mitten im Stopp
  endete. Jetzt zählt nur, was wirklich gestanden wurde. Gefunden hat das die Selbstprüfung.
- **Qualifying:** Das Auto, das eine Generation als bestes kürt, ist oft ein Glückstreffer.
  Jetzt fahren die unveränderten Besten der letzten Generation, das beste und das am besten
  getestete Auto jedes Teams zwei unbekannte Strecken über die Renndauer. Es startet das Auto mit
  den wenigsten Ausfällen, bei Gleichstand das mit der größten Distanz. Das Qualifying wählt nur
  unter Autos, die die Evolution hervorgebracht hat, und verändert keines.
- Weil Abstimmung und Qualifying an den Startwerten 1 bis 3 und denselben sechs Strecken entschieden
  wurden, zählt als unabhängiger Beleg nur die Bestätigung auf den Startwerten 4 bis 6.

## Rechenzeit

Befehl: `npm run bench`

```
car-steps/s: 350,201
ms/Generation: 316 (Generationen 26-35, Schwierigkeit 0.6)
ms/Generation Ausdauer: 2790 (10 Generationen ab trainierten Fahrern)
s/Generation Liga (4 Teams): 12.5
```

Ziel war eine Liga-Generation unter 20 s. Mit 60 Autos je Team waren es 21,8 s, deshalb fahren in
der Liga 40 Autos je Team. 60 Generationen dauern etwa 13 bis 21 Minuten und liegen damit in den
20 bis 30 Minuten, die das Design nennt. Das Qualifying vor einem Rennen rechnet etwa 3 Sekunden
(bei 15 Minuten Renndauer etwa 6), verteilt über die Bilder und mit Fortschrittsanzeige.

## Endgültige Teamwerte

Abweichungen vom Standardauto (1000 kg, 300 kW, Haftung 1,4, Tank 110 kg):

| Team | Auto | Verschleiß und Verbrauch | Fahrer-Netz |
|---|---|---|---|
| Prototyp | 420 kW, Haftung 1,6 | Verbrauch je Motorarbeit × 1,3, Reifenverschleiß × 1,5 | 15 → 16 → 16 → 2 |
| GT | 260 kW, 1150 kg | Verbrauch je Motorarbeit × 0,8, Schaden je Aufprall × 0,6 | 15 → 16 → 16 → 2 |
| Leichtbau | 280 kW, 850 kg, Haftung 1,55 | Tank 80 kg | 15 → 16 → 16 → 2 |
| Zwilling | wie GT | wie GT | 15 → 32 → 32 → 2 |

Liga: 40 Autos je Team, alle Teams starten aus demselben Fahrer (für den Zwilling verbreitert, ohne
sein Verhalten zu ändern), 40 Generationen lang lernt nur das Strategie-Netz. Die Teams testen in
verschiedenen Generationen, damit die Seite nicht alle fünf Generationen für mehrere Sekunden steht.

## Bekannte Grenzen

- Ein Test blockiert die Seite weiterhin für etwa 1 bis 1,5 Sekunden, jetzt einmal je Generation
  statt viermal alle fünf Generationen.
- Wartet ein Team auf die anderen, zeigt seine Statuszeile schon die nächste Generation an.
- Das Kreuz für einen Ausfall sitzt im Strategie-Diagramm einige Pixel rechts vom echten Zeitpunkt.
- Warum „Meine gezeichnete Strecke“ nicht wählbar ist, steht nur im Tooltip.
- Veröffentlichte Kopie, Hintergrund-Tab und Telefon sind nicht am echten Gerät geprüft.
