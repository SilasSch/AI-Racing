# Stufe 4: Echter Verkehr – Design

Stand: 2026-11-29. Ergänzt `2026-11-27-ki-endurance-rennen-design.md` (dort Abschnitt 5: „Stufe 4:
Echter Verkehr, nicht Teil dieses Designs“). Alles, was dort steht, gilt weiter, soweit hier nichts
anderes steht.

## 1. Absicht

Bis Stufe 3 fahren die Autos als Geister durcheinander hindurch. Der Auftraggeber will Rennen, in
denen Autos einander sehen, überholen, langsamere Klassen überrunden und sich berühren können, und
in denen man diesem Verhalten beim Entstehen zusehen kann. Gewählt hat er: **gemischte Gruppen im
Liga-Training**. In jeder Generation fahren Autos aller vier Teams zusammen, damit Überholen und
Überrunden gelernt wird, nicht nur im Rennen vorkommt.

## 2. Ziele, Nicht-Ziele, Anti-Ziele

**Ziele**

- Im Modus „Teams“ fahren die Autos in jeder Generation in gemischten Gruppen auf derselben Strecke,
  sehen einander und können sich berühren.
- Rennen im Tab „Rennen“ mit Verkehr. Das Geisterrennen bleibt als Schalter erhalten, zum Vergleich.
- Überholmanöver und Berührungen werden gezählt und angezeigt.
- Die Trainingsansicht zeigt eine Gruppe als echtes Rennen in Teamfarben.

**Nicht-Ziele**

- Kein Verkehr in „Fahren lernen“ und „Ausdauer“. Beide bleiben Einzeltraining und rechnen
  bitgleich wie vorher (Festwert-Test, Nachweise).
- Keine Schuldfrage bei Berührungen, keine blauen Flaggen, keine Rennleitung. Nur Physik.
- Keine gefahrene Boxengasse. Die Box bleibt Stehen neben der Linie.
- Keine neuen Eingänge für das Netz.

**Anti-Ziele (Fehlschlag, auch wenn es läuft)**

- Fest programmiertes Ausweichen, Überholen oder Bremsen hinter anderen Autos.
- Eingänge, die anderen Autos eine Identität, ein Team oder eine Position verraten, die das Auto
  nicht selbst messen könnte.
- Ein Auto gewinnt durch Berühren oder durch die Box Strecke, die es nicht gefahren ist.
- Rangliste, Zähler oder Diagramm zeigen etwas anderes, als die Simulation rechnet.

## 3. Wie Autos einander sehen

- Jedes Auto ist für die anderen ein **Kreis mit 1,5 m Radius** um seinen Mittelpunkt.
- Die neun **Abstandsstrahlen** enden am ersten Hindernis: Wand oder ein solcher Kreis, je nachdem,
  was näher ist. Die Strahlen unterscheiden nicht, was sie treffen.
- **Zeit bis zum Hindernis voraus** (der Eingang „ttc“ aus „Fahrer verbessern“): Trifft der
  Vorwärtsstrahl ein Auto, zählt statt des eigenen Tempos die **Annäherungsgeschwindigkeit**
  (eigenes Tempo längs minus das Tempo des anderen in dieselbe Richtung), wie bei einem Radar.
  Ist der andere schneller, steht der Eingang auf 1.
- Autos in der Box und ausgeschiedene Autos sind **nicht auf der Strecke**: Niemand sieht sie,
  niemand stößt mit ihnen zusammen.

Damit braucht das Netz keine neuen Eingänge. Fahrer aus den Stufen 1 bis 3 sehen andere Autos
sofort als Hindernis und weichen aus wie vor einer Wand.

## 4. Berührungen

- Zwei Autos berühren sich, wenn ihre Mittelpunkte weniger als 3 m auseinander sind.
- Sie werden entlang der Verbindungslinie auseinandergeschoben, je nach Masse (Auto plus Sprit).
- Der Anteil der Geschwindigkeiten aufeinander zu wird ausgetauscht wie bei einem weichen Stoß
  (Rückprall 0,3), Impuls bleibt erhalten.
- Beide bekommen Schaden nach den Schadenswerten ihres Teams und der Aufprallgeschwindigkeit
  (Anteil aufeinander zu), wie an der Wand. Genug Schaden ist Ausfall.
- Jede Berührung wird je Auto gezählt (höchstens eine je Paar, solange sie sich berühren).

### Boxenausfahrt (Entscheidung des Erbauers)

Heute steht ein Auto nach dem Stopp sofort mit 15 m/s auf der Mittellinie an der Startlinie, genau
dort, wo andere mit vollem Tempo vorbeikommen. Mit Verkehr wäre das eine Unfallquelle, für die der
Fahrer nichts kann. Deshalb gibt es eine **Ampel an der Boxenausfahrt**: Das Auto fährt erst los,
wenn auf den 60 m hinter der Ausfahrt und 10 m davor kein Auto auf der Strecke ist. Die Wartezeit
zählt als Standzeit. Ohne Verkehr ist die Ampel immer grün, die Einzelmodi ändern sich also nicht.
Das ist Physik der Box, keine Rennleitung: Es gibt keine Entscheidung nach Lage, nur „frei“ oder
„nicht frei“.

## 5. Gemischte Gruppen im Training

- Jede Strecke einer Generation wird in **Gruppen zu 8 Autos** gefahren: je 2 aus jedem Team.
  Bei 40 Autos je Team sind das 20 Gruppen. Alle Gruppen fahren dieselbe Strecke.
- **Gruppe 1 ist die Spitzengruppe**: die beiden unveränderten Besten jedes Teams. Die übrigen
  Autos werden je Strecke neu gemischt, geseedet aus Liga-Seed, Generation und Strecke.
- **Startaufstellung:** 4 Reihen zu 2 Autos, 10 m Abstand je Reihe, 2,5 m links und rechts der
  Mittellinie, die erste Reihe an der Startlinie. Die Reihenfolge wird je Strecke neu gelost.
- **Gewertet** wird die Strecke ab dem eigenen Startplatz. Wer hinten startet, ist nicht im Nachteil.
- Bewertung, Auswahl, Lehrplan, Tests und eingefrorene Phase bleiben wie in Stufe 3. Jedes Team
  entwickelt sich für sich, nur das Fahren findet gemeinsam statt.
- Tests, Qualifying und Probefahrten bleiben Einzelfahrten.

## 6. Rennen

- Schalter „Mit Verkehr“ (Vorgabe) / „Geisterrennen“.
- Mit Verkehr fahren die vier Autos in einer gemeinsamen Welt, Startaufstellung wie im Training
  (2 Reihen), Reihenfolge gelost.
- Die Rangliste bekommt die Spalten **Überholt** und **Kontakte**.
- Ein **Überholmanöver** ist ein Wechsel der Reihenfolge **auf der Strecke**: Auto A war hinter B
  und ist danach vor B, beide waren dabei auf der Strecke und weniger als 50 m voneinander entfernt.
  Auch das Überrunden einer langsameren Klasse zählt, denn es ist ein echtes Vorbeifahren.
  Vorbeiziehen, weil der andere in der Box steht, zählt nicht. (Entscheidung des Erbauers.)
- Die Spalte **Überholt** zeigt, wie oft ein Auto überholt hat; im Tooltip steht zusätzlich,
  wie oft es überholt wurde.
- **Rangliste nach echter Position:** Im Rennen zählt die Strecke ab der Startlinie, so wie man es
  sieht. Wer aus der zweiten Reihe startet, liegt 10 m zurück, wie in einem echten Rennen. Im
  Training zählt dagegen die Strecke ab dem eigenen Startplatz, damit die Auswahl fair bleibt.
  (Entscheidung des Erbauers.)

## 7. Oberfläche

- Trainingsansicht im Modus „Teams“: zeigt die Spitzengruppe, alle Autos in Teamfarbe mit
  Buchstaben. Das gewählte Team ist hervorgehoben, sein führendes Auto mit Strahlen.
- Die Liga-Tabelle bekommt Spalten für Überholmanöver und Kontakte je Rennen.
- Statuszeile nennt die Gruppe.

## 8. Rechenzeit

Eine Liga-Generation darf höchstens **20 s** dauern (heute 12,5 s), damit 60 Generationen in den
20 bis 30 Minuten aus Abschnitt 11 des Hauptdesigns bleiben. Gegenmittel, falls nicht erreicht:
zuerst die Strahlen nur gegen Autos in der Nähe prüfen, dann Gruppen zu 4 (je 1 Auto je Team),
damit jedes Team gleich viel Verkehr sieht.

Nachtrag 2026-11-30: Gemessen wurden 27,5 s. Dieselben Autos brauchen auch ohne Verkehr 21,9 s,
der Verkehr selbst kostet also wenig (siehe `docs/stufe-4-nachweis.md`). Der Auftraggeber behält
40 Autos je Team und nimmt die Zeit hin. 60 Generationen dauern damit etwa 27 Minuten.

## 9. Abnahme

- **Einzelmodi unverändert:** Festwert-Test „Fahren lernen“ grün, Nachweis Stufe 2 unverändert.
- **Rennen:** Auf 6 Kontrollstrecken mit Verkehr kommen in mindestens einem Rennen alle vier Teams
  ins Ziel; Rangliste, Überhol- und Kontaktzähler stimmen mit der Simulation überein.
- **Überholen kommt vor:** über alle Rennen des Nachweises im Mittel mindestens ein
  Überholmanöver je Rennen (Summe aller vier Autos).
- **Berichtet, nicht gefordert:** ob die Kontakte im Lauf des Trainings abnehmen; wie sich die Teams
  im Verkehr anders verhalten als im Geisterrennen und wie viel Strecke der Verkehr kostet. Verglichen
  werden dafür **dieselben, mit Verkehr trainierten Autos**, einmal mit Verkehr und einmal als
  Geisterrennen auf denselben Strecken. Das Liga-Training ohne Verkehr aus Stufe 3 entfällt; die
  Rechenzeit je Generation wird getrennt gemessen. (Entscheidung des Erbauers.)

## 10. Dem Erbauer überlassen

- Datenstrukturen, wie Welten mit Autos verschiedener Teams gebaut werden, Strahl-Kreis-Rechnung.
- Wie die Liga die Gruppen über die Bilder verteilt, solange die Seite bedienbar bleibt.
- Gestaltung der Zähler und der Gruppenanzeige im Rahmen von Abschnitt 7.
- Zahlenwerte von Radius, Rückprall und Startabstand, solange der Nachweis sie begründet.

## 11. Bekannte Risiken

- Gruppen machen die Bewertung lauter: Wer hinter einem langsamen Auto festhängt, fährt weniger.
- Die Autos können lernen, andere bewusst zu rammen, wenn das dem Gegner mehr schadet als ihnen.
  Mit gleichem Schaden für beide ist das unwahrscheinlich, aber möglich. Wird berichtet.
- Gespeicherte Liga-Stände aus Stufe 3 laden und trainieren mit Verkehr weiter.
