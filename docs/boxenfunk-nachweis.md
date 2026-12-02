# Boxenfunk verbessern: Untersuchung

Stand: 2026-12-02. Ausgaben wörtlich, Zahlen aus den Läufen dieses Branches.
Design: `docs/superpowers/specs/2026-11-30-boxenfunk-verbessern-design.md`.

## Ergebnis in Kürze

**Nicht gelöst.** Der Boxenfunk der Liga stoppt weiter fast jede Runde und kommt 6 bis 11 % weniger weit als eine einfache Regel. Keine der versuchten Änderungen bringt ihn verlässlich auf das Niveau der Regel, ohne dass Autos mit leerem Tank liegen bleiben. Der Auftraggeber hat entschieden, hier abzuschließen und zu dokumentieren.

Im Code bleibt nur, dass der Verkehrs-Nachweis den Boxenfunk jetzt mit der Regel vergleicht und leere Tanks zählt. Dieser Vergleich wird berichtet, nicht gefordert. Die Liga trainiert wie in Stufe 4.

## Befund: der Stand heute

Die Vergleichsregel trifft nur die Box-Entscheidung, direkt nachdem das Netz entschieden hat:

- an die Box, wenn der Sprit für weniger als 1,5 Runden reicht, bei mehr als 60 % Schaden oder bei mehr als 100 % Reifenverschleiß;
- dann voll tanken, neue Reifen ab 50 % Verschleiß;
- das Tempo kommt weiter vom Netz.

`node scripts/proof-verkehr.js --load <Ligen des Stufe-4-Nachweises>`, Startwerte 4 bis 6:

```
Boxenfunk gegen die Regel „Box unter 1,5 Runden Sprit“ (Geisterrennen, dieselben Autos, dasselbe Tempo; Mittel aller Startwerte):
  Prototyp  Netz 8857 m, Regel 9950 m (-11.0 %) · 1.00 Stopps je Runde · 0× leerer Tank (Verkehr und Geister)
  GT        Netz 9578 m, Regel 10371 m (-7.6 %) · 1.00 Stopps je Runde · 0× leerer Tank (Verkehr und Geister)
  Leichtbau Netz 9331 m, Regel 9964 m (-6.4 %) · 1.00 Stopps je Runde · 0× leerer Tank (Verkehr und Geister)
  Zwilling  Netz 9566 m, Regel 10318 m (-7.3 %) · 0.80 Stopps je Runde · 0× leerer Tank (Verkehr und Geister)
Teams mindestens so weit wie die Regel: 0 von 4 (berichtet, nicht gefordert; siehe docs/boxenfunk-nachweis.md).
```

## Was gemessen wurde

- **Es beginnt mit der ersten Generation.** Schon dann stoppt das beste Auto jeder Liga in jeder Runde, und das bleibt so. Es wird also nicht im Lauf des Trainings schlechter.
- **Die Populationen sind gespalten.** Je Team stoppen 22 bis 36 von 40 Autos jede Runde. Die übrigen stoppen viel seltener und bleiben meist mit leerem Tank liegen. Den Mittelweg, etwa jede zweite Runde, hat fast kein Auto. Nur eines von 12 Teams ist entkommen (Zwilling, Startwert 5).
- **Ein leerer Tank kostet den Rest des Rennens.** Unter der verrauschten Bewertung gewinnt deshalb das vorsichtige „jede Runde“: drei Strecken je Generation, wechselnde Gruppen.
- **Für den Prototyp ist fast jede Runde auf schweren Strecken richtig.** Sein Tank reicht kaum länger, auch die Regel stoppt dort fast jede Runde. Viel verschenkt wird vor allem mit großem Tank (GT, Zwilling) und auf leichteren Strecken.
- **Woran leere Tanks liegen,** nachverfolgt am Rennauto des GT (Startwert 6, gemischte Schwierigkeit):
  - Bei der ersten Entscheidung kennt das Netz seinen Verbrauch noch nicht, und die Eingabe sagt dann „Tank reicht“.
  - Die gelernte Schwelle liegt bei etwa 0,65 Runden Sprit. Nötig wären etwa 1,05, denn entschieden wird 80 m vor der Linie für diese Linie, und wer draußen bleibt, muss eine ganze weitere Runde schaffen.

## Versuche

### 1. Gelernte Spritschwelle statt Ja/Nein (voller Lauf, zurückgenommen)

Die erste Ausgabe wurde zur Schwelle „Box, wenn der Sprit für weniger als X Runden reicht“. Ergebnis:

- weiter 4 bis 6 Stopps je Rennen bei mehreren Teams;
- drei leere Tanks;
- ein Team kroch mit 7 % Tempo;
- bei Startwert 4 kam in keinem Rennen das ganze Feld ins Ziel, damit war der Stufe-4-Nachweis verfehlt.

Zurückgenommen (293134f, 558a5f6).

### 2. Kurzversuche

Aufbau (Wegwerf-Skripte):

- Je Startwert und Team trainiert nur dieses Team, 40 Autos, 40 Generationen.
- Der Fahrer bleibt eingefroren (wie die eingefrorene Phase der Liga), kein Verkehr.
- Danach fährt das beste Auto allein 6 schwere und 6 gemischte Kontrollstrecken, einmal mit seinem Boxenfunk und einmal mit der Regel.

Werte: Summe über die Startwerte 4 bis 6. Angegeben ist, wie weit das Netz auf gemischten Kontrollstrecken im Vergleich zur Regel kommt, und die Zahl der Ausfälle des Netzes auf allen 12 Strecken.

| Variante | Rechenzeit | GT | Leichtbau |
|---|---|---|---|
| heute: 3 schwere Strecken je Generation | 1× | 1 von 3 Startwerten entkommt | (fast jede Runde, wie die Regel) |
| 5 schwere Strecken | 1,6× | 2 von 3 entkommen | – |
| doppelte Mutationsstärke | 1× | schlechter, bis 5 Ausfälle | – |
| 3 gemischte (1/3, 2/3, 1) | 1× | +1,8 %, 3 Ausfälle | −4,7 %, 13 Ausfälle |
| 5 gemischte (0,2 bis 1) | 1,7× | −4,9 %, 14 | −3,2 %, 6 |
| 3 gemischte + Verbrauch vor der ersten Runde geschätzt | 1× | −5,3 %, 3 | +3,3 %, 3 |
| 5 gemischte + Schätzung | 1,7× | +1,5 %, 3 | −1,8 %, 0 |
| 3 gemischte + Schätzung + Spritanzeige um 1 Runde zentriert | 1× | −4,7 %, 3 | −2,7 %, 5 |
| 5 gemischte + Schätzung + zentriert | 1,7× | −6,0 %, 8 | +3,6 %, 0 |

Innerhalb einer Variante schwanken die Startwerte um bis zu ±15 %. Mit drei Startwerten lassen sich die Varianten nicht sicher trennen.

### 3. Gemischte Schwierigkeit in der Liga (voller Lauf, zurückgenommen)

Oben im Lehrplan fuhren die drei Strecken einer Generation mit 1/3, 2/3 und voller Schwierigkeit. `npm run proof:verkehr` mit `--save`, Startwerte 4 bis 6:

```
Boxenfunk gegen die Regel „Box unter 1,5 Runden Sprit“ (Geisterrennen, dieselben Autos, dasselbe Tempo; Mittel aller Startwerte):
  Prototyp  Netz 9398 m, Regel 10018 m (-6.2 %) · 1.00 Stopps je Runde · 0× leerer Tank (Verkehr und Geister)
  GT        Netz 9134 m, Regel 10778 m (-15.2 %) · 0.62 Stopps je Runde · 7× leerer Tank (Verkehr und Geister)
  Leichtbau Netz 9477 m, Regel 10413 m (-9.0 %) · 1.00 Stopps je Runde · 1× leerer Tank (Verkehr und Geister)
  Zwilling  Netz 9991 m, Regel 10483 m (-4.7 %) · 0.61 Stopps je Runde · 2× leerer Tank (Verkehr und Geister)
Teams mindestens so weit wie die Regel: 0 von 4.

Selbstprüfung von Rangliste, Zählern und Stints gegen die Simulation: ohne Abweichung.
Überholmanöver im Mittel aller 18 Rennen: 4.89 je Rennen (gefordert: mindestens 1).
3 von 3 Startwerten mit mindestens einem Rennen, in dem alle vier ins Ziel kamen.
```

Was sich gegenüber heute änderte:

- GT und Zwilling stoppen nur noch etwa jede zweite Runde.
- Prototyp und Zwilling liegen näher an der Regel.
- Der GT verliert aber 15 % und bleibt 7-mal mit leerem Tank liegen. Damit ist die Abnahme verfehlt, mindestens so weit wie die Regel und nicht öfter leer als heute.
- Die Rechenzeit blieb gleich (`npm run bench`: 26,8 s je Liga-Generation).

Zurückgenommen (20136cc).

## Was ein nächster Anlauf bräuchte

- **Mehr Startwerte je Vergleich** (6 oder mehr), damit das Rauschen nicht mehr entscheidet.
- **Verbrauch schon vor der ersten vollen Runde schätzen.** Das ist eine echte Lücke der Eingabe und betrifft auch den Modus Ausdauer.
- **Eine Bewertung, die den leeren Tank sicherer erkennt:** mehr Strecken je Generation, was mehr Rechenzeit kostet.
- **Vielleicht ein anderer Umgang mit einem leeren Tank,** etwa langsam weiterrollen statt sofort ausscheiden. Das wäre eine Änderung der Spielregeln aus Stufe 2 und ist Sache des Auftraggebers.
