# Stufe 4: Nachweis und Messung

Stand: 2026-11-30. Die Ausgaben stammen vom Code dieses Branches und sind wörtlich wiedergegeben.

## Abnahme

Laut Design Stufe 4, Abschnitt 9:

- **Einzelmodi unverändert:** Der Festwert-Test „Fahren lernen“ ist unverändert grün. Die Einzelwelten rechnen wie vorher (`npm test`, 268 Tests).
- **Rennen:** Auf 6 Kontrollstrecken mit Verkehr kommen in mindestens einem Rennen alle vier Teams ins Ziel. Rangliste, Überhol- und Kontaktzähler stimmen mit der Simulation überein.
- **Überholen kommt vor:** Über alle Rennen gibt es im Mittel mindestens ein Überholmanöver je Rennen, Summe aller vier Autos.

Befehl: `npm run proof:verkehr`, Startwerte 4 bis 6. Diese Startwerte wurden vorher nie benutzt; an 1 bis 3 wurden in Stufe 3 die Teams abgestimmt.

Ablauf je Startwert:

1. 60 Generationen „Fahren lernen“.
2. Eine Liga aus dem besten Fahrer, 60 Generationen in gemischten Gruppen zu acht mit Verkehr. Die ersten 40 Generationen ist der Fahrer eingefroren, wie auf der Seite.
3. Jedes Team wählt sein Auto im Qualifying. Das Qualifying fahren die Autos allein.
4. 6 Rennen mit Verkehr. Danach fahren dieselben Autos auf denselben Strecken noch einmal als Geisterrennen.

### Ergebnis: bestanden

```
Nachweis Verkehr: Liga über 60 Generationen in gemischten Gruppen zu 8, aufbauend auf 60 Generationen "Fahren lernen" (bester Fahrer, 40 Generationen eingefroren)
Danach 6 Rennen je Startwert mit Verkehr auf Kontrollstrecken, 480 s, Startaufstellung gelost; dieselben Autos zum Vergleich als Geisterrennen.
Jedes Team wählt sein Auto in einem Qualifying auf zwei anderen Kontrollstrecken (Einzelfahrten). Werte je Rennen.

Seed | Team      | im Ziel | Siege | Distanz  | als Geist | Kosten | Überholt | überholt worden | Kontakte | Stopps | Liga-Kontakte Gen 1-5 → letzte 5 | Ausfälle
-----|-----------|---------|-------|----------|-----------|--------|----------|-----------------|----------|--------|----------------------------------|---------
   4 | Prototyp  | 4/6     | 0     | 6151 m   | 8649 m    | 29 %   | 0.7      | 1.0             | 3.0      | 3.7    | 2.1 → 2.5                        | 2× schaden
   4 | GT        | 6/6     | 6     | 9614 m   | 9698 m    | 1 %    | 1.8      | 0.0             | 1.7      | 5.8    | 2.2 → 2.5                        | -
   4 | Leichtbau | 3/6     | 0     | 6048 m   | 9237 m    | 35 %   | 1.0      | 1.2             | 3.3      | 3.2    | 2.1 → 2.5                        | 3× schaden
   4 | Zwilling  | 5/6     | 0     | 7737 m   | 9181 m    | 16 %   | 0.5      | 1.8             | 4.7      | 4.3    | 2.3 → 2.5                        | 1× schaden
     | Alle vier im Ziel: 2 von 6 · Überholmanöver je Rennen: 3, 2, 6, 5, 3, 5 · Schwierigkeit 1
     | Berührungen: 38, Annäherung Median 3.2 m/s, höchste 20.0 m/s, 1 mit 10 m/s oder mehr
     | Rechenzeit 7 s
   5 | Prototyp  | 6/6     | 0     | 8912 m   | 9015 m    | 1 %    | 0.8      | 0.7             | 1.7      | 5.5    | 3.8 → 2.9                        | -
   5 | GT        | 6/6     | 1     | 9312 m   | 9475 m    | 2 %    | 2.2      | 0.2             | 2.5      | 6.0    | 4.5 → 3.3                        | -
   5 | Leichtbau | 6/6     | 1     | 9242 m   | 9367 m    | 1 %    | 1.8      | 0.3             | 2.5      | 5.8    | 3.6 → 2.9                        | -
   5 | Zwilling  | 6/6     | 4     | 9770 m   | 9811 m    | 0 %    | 0.0      | 3.7             | 0.3      | 2.5    | 4.4 → 3.7                        | -
     | Alle vier im Ziel: 6 von 6 · Überholmanöver je Rennen: 11, 4, 7, 4, 2, 1 · Schwierigkeit 1
     | Berührungen: 21, Annäherung Median 2.3 m/s, höchste 11.9 m/s, 1 mit 10 m/s oder mehr
     | Rechenzeit 8 s
   6 | Prototyp  | 4/6     | 0     | 6219 m   | 8908 m    | 30 %   | 0.5      | 0.8             | 2.7      | 3.7    | 4.3 → 3.2                        | 1× schaden, 1× stillstand
   6 | GT        | 5/6     | 4     | 8319 m   | 9561 m    | 13 %   | 1.3      | 1.0             | 3.5      | 5.2    | 4.9 → 4.0                        | 1× schaden
   6 | Leichtbau | 6/6     | 1     | 8791 m   | 9389 m    | 6 %    | 0.5      | 2.3             | 6.7      | 5.5    | 4.2 → 3.6                        | -
   6 | Zwilling  | 6/6     | 1     | 9393 m   | 9706 m    | 3 %    | 2.0      | 0.2             | 3.8      | 5.8    | 5.0 → 3.5                        | -
     | Alle vier im Ziel: 3 von 6 · Überholmanöver je Rennen: 6, 3, 4, 2, 9, 2 · Schwierigkeit 1
     | Berührungen: 50, Annäherung Median 2.6 m/s, höchste 11.6 m/s, 3 mit 10 m/s oder mehr
     | Rechenzeit 7 s

Selbstprüfung von Rangliste, Zählern und Stints gegen die Simulation: ohne Abweichung.
Überholmanöver im Mittel aller 18 Rennen: 4.39 je Rennen (gefordert: mindestens 1).
3 von 3 Startwerten mit mindestens einem Rennen, in dem alle vier ins Ziel kamen.
```

**Wie diese Ausgabe entstand:**

1. Der volle Lauf mit Training (28 Minuten, mit `--save`) brachte dieselbe Tabelle. Seine Selbstprüfung meldete aber 2 Abweichungen: Prototyp und Leichtbau auf Strecke 95 bei Startwert 4, nachgezählt 4 statt 5 Berührungen.
2. Ursache war die Nachzählung, nicht die Simulation. Der Prototyp berührte den Leichtbau und schied durch genau diesen Schaden im selben Schritt aus. Die Simulation zählt diese Berührung zu Recht. Die Nachzählung verlangte aber, dass beide Autos *nach* dem Schritt noch fahren.
3. Nach der Korrektur zählt die Nachzählung alle Autos, die zu Beginn des Schritts auf der Strecke waren.
4. Die Rennen wurden dann mit den gespeicherten Ligen wiederholt (`--load`). Diese Ausgabe steht oben. Bis auf die Zeile der Selbstprüfung und die Rechenzeit ist sie mit dem vollen Lauf gleich.

**So prüft die Selbstprüfung:**

- Sie vergleicht jede Zeile der Rangliste mit ihrem Auto und prüft die Reihenfolge nach Distanz ab der Startlinie.
- Sie prüft, dass Stints plus Boxenzeit die Rennzeit ergeben.
- Sie zählt Überholmanöver und Berührungen nach jedem Schritt selbst nach, aus den Positionen der Autos und ohne die Zähler der Simulation.
- Gegenprobe: Mit abgeschaltetem Überholzähler meldet sie sofort Abweichungen.

Rechenzeit des vollen Laufs, je Startwert (drei Startwerte parallel auf vier Kernen, in den ersten zehn Minuten lief zusätzlich der Browser-Test):

```
     | Rechenzeit 1123 s, davon 18.1 s je Liga-Generation
     | Rechenzeit 1657 s, davon 26.8 s je Liga-Generation
     | Rechenzeit 1671 s, davon 27.1 s je Liga-Generation
```

## Was der Verkehr kostet

Verglichen werden dieselben, mit Verkehr trainierten Autos, einmal mit Verkehr und einmal als Geisterrennen auf denselben Strecken.

| Startwert | Prototyp | GT | Leichtbau | Zwilling | Mittel |
|---|---|---|---|---|---|
| 4 | 29 % | 1 % | 35 % | 16 % | 20 % |
| 5 | 1 % | 2 % | 1 % | 0 % | 1 % |
| 6 | 30 % | 13 % | 6 % | 3 % | 13 % |

- **Große Kosten kommen von Ausfällen durch Schaden.** Fährt ein Auto im Verkehr bis zum Ende, verliert es nur 0 bis 6 %. Fällt es aus, fehlt ihm der Rest des Rennens. Startwert 5 zeigt, wie es aussieht, wenn alle durchkommen: 24 von 24 im Ziel, Kosten 0 bis 2 %.
- **Am meisten zahlen Prototyp und Leichtbau.** Bei Startwert 4 hatten sie 5 Schadensausfälle in 12 Rennen. Bei Startwert 6 fiel der Prototyp zweimal aus, einmal durch Schaden, einmal durch Stillstand. Der Prototyp ist das schnellste Auto mit dem durstigsten Motor. Der Leichtbau ist am leichtesten und wird bei einer Berührung am weitesten weggeschoben.
- **Am wenigsten zahlt der GT.** Er nimmt je m/s Aufprall nur 60 % des Schadens und gewinnt 11 der 18 Rennen.

## Überholen

- **Anzahl:** Es gab 79 Überholmanöver in 18 Rennen, im Mittel 4,4 je Rennen, mindestens 1 und höchstens 11. Gezählt wird nur auf der Strecke, Überrunden eingeschlossen. Wer an einem Auto in der Box vorbeifährt, überholt nicht.
- **Ein auffälliges Muster gibt es bei Startwert 5:**
  - Der Zwilling gewinnt 4 der 6 Rennen. Er überholt dabei niemanden, wird aber 3,7-mal je Rennen überholt.
  - Er stoppt 2,5-mal je Rennen, die anderen 5,5- bis 6-mal.
  - Die anderen ziehen auf der Strecke an ihm vorbei und verlieren den Platz in der Box wieder.
  - Das ist eine Strategie, die niemand vorgegeben hat: langsamer fahren, seltener stoppen.

## Werden die Kontakte im Training weniger?

Gemessen sind die Berührungen je Auto und Rennen, gemittelt über die ganze Population: Generationen 1 bis 5 gegen 56 bis 60.

| Startwert | Prototyp | GT | Leichtbau | Zwilling |
|---|---|---|---|---|
| 4 | 2,1 → 2,5 | 2,2 → 2,5 | 2,1 → 2,5 | 2,3 → 2,5 |
| 5 | 3,8 → 2,9 | 4,5 → 3,3 | 3,6 → 2,9 | 4,4 → 3,7 |
| 6 | 4,3 → 3,2 | 4,9 → 4,0 | 4,2 → 3,6 | 5,0 → 3,5 |

- **Bei Startwert 5 und 6 nehmen sie bei allen Teams ab**, um 14 bis 30 %.
- **Bei Startwert 4 steigen sie leicht.** Dort liegen sie aber auf dem niedrigsten Stand.
- **Einschränkung:** In den ersten 40 Generationen ist der Fahrer eingefroren, nur der Boxenfunk lernt. Vom Verkehr selbst lernen die Fahrer also nur in den letzten 20 Generationen.

## Rammen

Die Simulation protokolliert bei jeder neuen Berührung die Annäherungsgeschwindigkeit.

| | Wert |
|---|---|
| Berührungen in 18 Rennen | 109 |
| Median der Annäherung je Startwert | 2,3 bis 3,2 m/s |
| Berührungen mit 10 m/s oder mehr | 5 |
| höchste Annäherung | 20 m/s |

- Die meisten Berührungen sind Anlehnen und Auffahren mit wenigen m/s.
- Ein Muster, bei dem ein Auto andere absichtlich hart trifft, ist in den Zahlen nicht zu sehen. Absicht lässt sich aus Zahlen aber nicht belegen.
- Bei einer Berührung bekommen beide Autos Schaden, jedes nach seinen eigenen Werten. Wer rammt, zahlt mit.

## Rechenzeit

`npm run bench`, Rechner sonst ruhig:

```
car-steps/s: 152,498
ms/Generation: 667 (Generationen 26-35, Schwierigkeit 1)
ms/Generation Ausdauer: 7398 (10 Generationen ab trainierten Fahrern)
car-steps/s Ausdauer allein: 182,008 · im Verkehr: 143,576 (8 Autos)
s/Generation Liga (4 Teams): 27.5
```

**Die Vorgabe von höchstens 20 s je Liga-Generation (Design Stufe 4, Abschnitt 8) ist verfehlt.**

- **Der Verkehr selbst kostet wenig.** Auf denselben Strecken brauchten dieselben Autos allein, wie in Stufe 3, 21,9 s für eine Generation. In Gruppen brauchten sie 23,5 s.
- **Je Rechenschritt eines Autos kostet der Verkehr 21 %**: Strahlen gegen andere Autos, Nachbarlisten, Berührungen, Überholzähler.
- **Gestiegen ist vor allem die Fahrzeit.** Die besseren Fahrer aus „Fahrer verbessern“ fahren länger, und nach den beiden Korrekturen unten scheiden viel weniger Autos zu Unrecht aus. Je länger ein Auto fährt, desto mehr wird gerechnet.
- **Der Rechner selbst schwankte.** Derselbe Messpunkt (ein Auto allein) lag in dieser Sitzung zwischen 140.000 und 206.000 Schritten je Sekunde.
- **Das Ziel hinter den 20 s hält:** 60 Generationen in 20 bis 30 Minuten. Mit 27,5 s sind es etwa 27 Minuten.
- **Das zweite Gegenmittel aus dem Design, Gruppen zu 4, würde nicht helfen**, weil es die Zahl der Autos nicht ändert.
- **Was wirklich helfen würde: weniger Autos je Team.** 32 statt 40 ergäben etwa 22 s, würden aber das Lernen ändern.
- **Entscheidung des Auftraggebers (2026-11-30):** Es bleibt bei 40 Autos je Team. Die 27,5 s je Liga-Generation werden hingenommen.

## Unterwegs gefunden und behoben

- **Flatternde Berührungen.** Ein Auto, das gegen ein anderes drückte, prallte um Zentimeter ab und berührte es wieder. Jede dieser Berührungen zählte neu und kostete Grundschaden. Ein Rennen zeigte 35 „Berührungen“ in 36 Sekunden. Jetzt endet eine Berührung erst bei 0,5 m Abstand. Der erste Nachweislauf wurde deshalb abgebrochen.
- **Stillstand in der Startaufstellung** (unabhängige Prüfung).
  - Ein Auto hinter einem anderen wartet, bis die Fahrbahn frei ist. Die Stillstandsregel (5 m in 4 s) nahm deshalb ganze hintere Reihen nach genau 4 Sekunden aus dem Rennen.
  - Jetzt beginnt die Stillstandsuhr neu, solange ein Auto unter 2 m/s fährt und ein anderes Auto bis 15 m vor ihm steht.
  - In 12 Testrennen fielen vorher 8 Autos so aus, danach keines.
- **Selbstprüfung, die nicht scheitern konnte** (unabhängige Prüfung). Die Zähler wurden zuerst nur mit den Feldern verglichen, aus denen die Rangliste sie liest. Jetzt zählt der Nachweis unabhängig nach, siehe oben.

## Bekannte Schwäche: Der Boxenfunk der Liga stoppt fast jede Runde

Im Rennen-Tab fiel auf, dass die Autos fast jede Runde an die Box fahren. Das stimmt, und es gilt im Verkehr wie im Geisterrennen. Es war schon in der Liga aus Stufe 3 so (dort bis 6,2 Stopps je Rennen).

**Messung:** dieselben Autos, dieselbe Fahrweise und dasselbe Tempo, aber die Box-Entscheidung kommt von einer einfachen Regel: „an die Box, wenn der Sprit für weniger als 1,5 Runden reicht, bei mehr als 60 % Schaden oder mehr als 100 % Reifenverschleiß“. Geisterrennen, Startwerte 4 bis 6, je 6 Strecken, mittlere Distanz:

| Team | leichte Strecken (2–17) | gemischte (20–95) | schwere (88–98) |
|---|---|---|---|
| Prototyp | +24 % | +12 % | +5 % |
| GT | +23 % | +8 % | +10 % |
| Leichtbau | +16 % | +7 % | −7 % (3 Ausfälle mit der Regel) |
| Zwilling | +16 % | +8 % | +6 % |

- Trainiert wird am Ende auf Strecken der Schwierigkeit 1, und auch der Rennen-Tab fährt auf dieser Schwierigkeit.
- Auf schweren Strecken ist der Abstand klein, und seltener zu stoppen bringt dort Ausfälle mit sich.
- Ein Ausfall kostet den ganzen Rest des Rennens. Unter der verrauschten Bewertung (drei Strecken je Generation, wechselnde Gruppen) gewinnt deshalb die vorsichtige Strategie: Wer jede Runde tankt und repariert, fällt nie aus.
- Auf leichteren Strecken verschenkt sie viel.

**Versuch, der nicht geholfen hat:**

- Der Boxenfunk lernte statt Ja/Nein je Runde eine Spritschwelle („Box, wenn der Sprit für weniger als X Runden reicht“).
- Ergebnis: weiter 4 bis 6 Stopps bei mehreren Teams, dazu drei Ausfälle mit leerem Tank und ein Team, das mit 7 % Tempo kroch.
- Bei Startwert 4 kamen in keinem Rennen alle vier ins Ziel.
- Die Änderung wurde zurückgenommen. Alle Zahlen oben stammen vom Ja/Nein-Boxenfunk.

Nachtrag 2026-12-02: Die Untersuchung „Boxenfunk verbessern“ (`docs/boxenfunk-nachweis.md`) hat die Schwäche nicht behoben. Der Verkehrs-Nachweis vergleicht den Boxenfunk seither mit dieser Regel und zählt leere Tanks; das wird berichtet, nicht gefordert.
