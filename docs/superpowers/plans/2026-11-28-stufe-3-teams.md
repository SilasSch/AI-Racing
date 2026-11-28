# Stufe 3: Teams und Rennen – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Vier Teams mit verschiedenen Autos trainieren im Gleichschritt auf denselben Strecken und fahren dann als Geisterrennen gegeneinander, mit Live-Rangliste und Strategie-Diagramm.

**Architecture:** Ein Team ist ein Ausdauer-Trainer mit eigenem Auto (Fahrzeugwerte, Verschleiß- und Verbrauchswerte) und eigener Netzgröße. Eine Liga hält vier Trainer, gibt allen dieselben Strecken und dieselbe Schwierigkeit und lässt sie Generation für Generation gemeinsam vorrücken. Ein Rennen ist je Team eine Welt mit einem Auto auf derselben Strecke, im Gleichschritt gerechnet; die Rangliste entsteht aus dem Vergleich. Alles läuft im Hauptthread in Zeitscheiben.

**Tech Stack:** wie Stufe 1 und 2.

**Spec:** `docs/superpowers/specs/2026-11-27-ki-endurance-rennen-design.md` (Abschnitte 9, 10, 11, 12 Stufe 3, 13). Messwerte: `docs/stufe-2-nachweis.md`.

## Global Constraints

- Alle Global Constraints der Pläne für Stufe 1 und 2 gelten weiter. `fahren` und `ausdauer` rechnen wie bisher (Festwert-Test), ihre gespeicherten Stände laden weiter.
- Teams unterscheiden sich nur durch Auto und Netzgröße. Strategie, Tankmenge, Tempo kommen aus den Netzen; es gibt keine teamspezifische Regel im Code.
- Alle Teams fahren in jeder Generation dieselben Strecken mit derselben Rennlänge und teilen sich eine Schwierigkeit. Sie steigt, wenn mindestens die Hälfte der Teams die Bedingung aus Abschnitt 7 erfüllt.
- Ein Rennen findet auf einer Strecke statt, die kein Team im Training gesehen hat (Seed mit gesetztem höchstem Bit oder gezeichnet).
- Rangliste und Strategie-Diagramm zeigen ausschließlich Werte aus der Simulation.
- Ob die Teams unterschiedliche Strategien finden, ist das Experiment. Das Ergebnis wird berichtet, wie es ausfällt. Ein chancenloses Team wird nicht kaschiert.
- Teamfarben: drei geprüfte Farbtöne (Blau, Orange, Aqua) plus neutrale Tinte für das vierte Team. Vier Farbtöne bestehen die Prüfung auf Unterscheidbarkeit nicht. Jedes Team trägt zusätzlich seinen Buchstaben, Farbe allein trägt nie die Bedeutung.
- Gespeicherter Stand: `rennlabor:teams`. Arbeit auf Branch `stufe-3-teams`, abgezweigt von `stufe-2-ausdauer`.

## Review Focus

1. **Gleichschritt bei ungleichem Tempo:** Ein Team ist mit seiner Generation fertig, während andere noch fahren, oder alle Autos eines Teams fallen sofort aus. Erwartet: Es wartet, die Liga rückt erst gemeinsam vor, nichts hängt. → Task 2
2. **Gespeicherter Liga-Stand unvollständig oder kaputt** (ein Team fehlt, falsche Team-Kennung, Teams mit verschiedenen Generationen): Erwartet: Liga wird verworfen, Seite bleibt bedienbar, Auswahl erscheint. → Task 2, Task 5
3. **Rennen mit Ausfällen:** Ein oder alle Autos fallen aus, zwei Autos sind gleich weit, ein Auto steht bei Rennende in der Box. Erwartet: Rangliste bleibt eindeutig und stabil, Ausgefallene stehen hinten mit Grund, Rennen endet. → Task 3
4. **Rennen ohne trainierte Teams oder mit gezeichneter Strecke, die es nicht mehr gibt:** Erwartet: klarer Hinweis, kein Start, keine Ausnahme. → Task 5
5. **Größeres Fahrer-Netz aus kleinem Fahrer:** Das Team mit dem größeren Netz startet aus demselben Fahrer wie die anderen. Erwartet: fährt zu Beginn exakt gleich wie der Ausgangsfahrer. → Task 1

## Dateien

| Datei | Aufgabe |
|---|---|
| `src/core/trainer.js` | `trackSeed`, Warten an der Generationsgrenze, Schwierigkeit von außen, Laden mit Regelsatz von außen, `widenDriver` |
| `src/core/teams.js` | neu: vier Teams, Regelsatz je Team |
| `src/core/league.js` | neu: Liga aus vier Trainern, Gleichschritt, gemeinsame Schwierigkeit, Speichern |
| `src/core/race.js` | neu: Geisterrennen, Rangliste, Stints |
| `src/ui/league-view.js`, `src/ui/race-view.js`, `src/ui/view-strategy.js` | neu: Team-Modus, Renn-Ansicht, Strategie-Diagramm |
| `src/ui/main.js`, `index.html`, `src/ui/view-track.js` | dritter Modus „Teams“, Tab „Rennen“, Autos in Teamfarbe |
| `scripts/proof-teams.js`, `docs/stufe-3-nachweis.md` | Nachweis und Abstimmung der Teams |

---

### Task 1: Trainer für die Liga vorbereiten

**Files:** Modify `src/core/trainer.js`; Create `test/trainer-liga.test.js`

**Produces:**
- `createTrainer({ ..., trackSeed?, lockstep?, drivers })`: `trackSeed` (Vorgabe: `seed`) bestimmt Strecken und Rennlänge, `seed` weiter die Evolution. `lockstep: true`: Nach einer Generation wartet der Trainer (`trainer.waiting === true`), `advance` tut dann nichts; die Schwierigkeit ändert er nicht selbst.
- `beginGeneration(trainer, difficulty?): void`: setzt optional die Schwierigkeit, beendet das Warten und startet die erste Strecke.
- `restoreTrainer(data, overrides?: { rules })`: nimmt den übergebenen Regelsatz, wenn seine `id` zu `data.rules` passt. Felder `trackSeed`, `lockstep`, `waiting` werden gespeichert; alte Stände laden mit `trackSeed = seed`, `lockstep = false`.
- `widenDriver(genome, fromSizes, toSizes): Float32Array | null`: wie `expandDriver`, zusätzlich dürfen versteckte Schichten breiter werden. Neue Knoten haben eingehend und ausgehend Gewicht 0, das Netz rechnet exakt wie vorher. `createTrainer({ drivers, hidden })` nutzt es, wenn `hidden` größer ist als die Schichten des Fahrers.

- [ ] **Step 1: Tests**

```js
test('trackSeed: zwei Trainer mit gleichem trackSeed und verschiedenem seed fahren dieselben Strecken und Rennlängen', ...);
test('ohne trackSeed gilt seed (Festwert-Test bleibt grün)', ...);
test('lockstep: nach der Generation wartet der Trainer, advance tut nichts, Schwierigkeit bleibt', ...);
test('beginGeneration setzt Schwierigkeit und startet die nächste Generation auf dieser Schwierigkeit', ...);
test('lockstep-Stand übersteht Speichern und Laden, auch im Wartezustand', ...);
test('restoreTrainer mit Regelsatz von außen; falsche id wird abgelehnt', ...);
test('widenDriver: [12,16,16,2] → [15,32,32,2] rechnet bei beliebigen Eingaben exakt wie das Original', ...);
test('widenDriver lehnt schmalere Schichten, andere Tiefe und kaputte Genome ab', ...);
test('createTrainer mit drivers und größerem hidden startet aus dem verbreiterten Fahrer', ...);
```

- [ ] **Step 2:** rot · **Step 3:** umsetzen · **Step 4:** `npm test` grün inkl. Festwert-Test · **Step 5:** Commit `feat: trainer hooks for league training`

### Task 2: Teams und Liga

**Files:** Create `src/core/teams.js`, `src/core/league.js`, `test/league.test.js`

**Produces:**
- `TEAMS: Team[]` mit `Team = { id, name, letter, colour: 'series-1' | 'series-2' | 'series-3' | 'ink', spec, endurance, hidden }`. Startwerte (Task 4 stimmt ab), jeweils als Abweichung von `CAR` und `ENDURANCE`:

| id | Name | Auto | Verschleiß und Verbrauch | Netz |
|---|---|---|---|---|
| `prototyp` | Prototyp (P) | `power` 420 kW, `grip` 1.5 | `burn` × 1.5, `wearBase`/`wearLoad` × 1.5 | [16, 16] |
| `gt` | GT (G) | `power` 260 kW, `mass` 1150 | `burn` × 0.8, `damagePerSpeed` × 0.6 | [16, 16] |
| `leichtbau` | Leichtbau (L) | `mass` 850, `grip` 1.55, `power` 280 kW | `tank` 70 | [16, 16] |
| `zwilling` | Zwilling (Z) | wie GT | wie GT | [32, 32] |

- `teamRules(team): object` = `{ ...RULES_AUSDAUER, endurance: team.endurance }` (id bleibt `'ausdauer'`), je Team einmal erzeugt und zwischengespeichert
- `createLeague({ seed, driver?: { genome, sizes, difficulty }, freezeDriverGens?, evo? }): League | null`: je Team ein Trainer mit `lockstep`, `trackSeed = seed`, `seed = hashSeed(6, seed, teamIndex)`, Regelsatz und Auto des Teams; mit `driver` starten alle aus diesem Fahrer (verbreitert, wo nötig). `null`, wenn der Fahrer nicht passt.
- `League = { seed, gen, difficulty, teams: { team, trainer }[] }`
- `advanceLeague(league, maxSteps, focus = 0): boolean`: verteilt die Schritte so, dass das Team `focus` genau `maxSteps` Schritte bekommt und die anderen gleich viele; fertige Teams warten. Sind alle fertig: gemeinsame Schwierigkeit (`+0.1`, wenn bei mindestens der Hälfte der Teams `eliteClean ≥ 2`), `gen` hoch, `beginGeneration` für alle; gibt dann `true` zurück.
- `runLeagueGeneration(league): void`
- `serializeLeague(league): object` (`version: 1`), `restoreLeague(data): League | null` (verwirft bei fehlendem Team, unbekannter Kennung, ungleichen Generationen; wirft nie)

- [ ] **Step 1: Tests**

```js
test('vier Teams mit eindeutigen Kennungen, Buchstaben und Farben; Zwilling hat das größere Netz', ...);
test('teamRules: eigene Verschleißwerte, id bleibt ausdauer, Eingaben wie im Ausdauer-Modus', ...);
test('Liga: alle Teams fahren je Generation dieselben Strecken und dieselbe Rennlänge', ...);
test('Gleichschritt: kein Team beginnt Generation n+1, bevor alle n beendet haben', () => { /* advanceLeague in kleinen Schritten; nach jedem Aufruf max(gen) - min(gen) === 0 oder Wartende */ });
test('advanceLeague in kleinen Schritten = runLeagueGeneration', ...);
test('gemeinsame Schwierigkeit: steigt nur, wenn mindestens die Hälfte der Teams eliteClean ≥ 2 hat, und gilt dann für alle', ...);
test('Start aus einem Fahrer: alle Teams fahren los, auch das mit dem größeren Netz', ...);
test('unpassender Fahrer ergibt null', ...);
test('gleicher Seed, identischer Verlauf', ...);
test('Speichern und Laden ändert nichts; mitten in der Generation setzt es an deren Anfang auf', ...);
test('restoreLeague verwirft: Müll, fehlendes Team, unbekannte Kennung, ungleiche Generationen', ...);
test('ein Team, dessen Autos alle sofort ausfallen, hält die Liga nicht auf', ...);
```

- [ ] **Step 2:** rot · **Step 3:** umsetzen · **Step 4:** grün · **Step 5:** Commit `feat: teams and league training in lockstep`

### Task 3: Geisterrennen

**Files:** Create `src/core/race.js`, `test/race.test.js`

**Produces:**
- `createRace(track, entries: { team, genome, sizes, rules, spec }[], seconds): Race`: je Eintrag eine Welt mit einem Auto
- `Race = { track, seconds, time, done, entries: { team, world, car }[] }`
- `stepRace(race): void`: ein Zeitschritt für alle; `done`, wenn alle Autos am Ende sind
- `standings(race): Row[]`, sortiert: erst Autos ohne Ausfall nach Distanz, dann Ausgefallene nach Distanz; bei Gleichstand die Reihenfolge der Einträge. `Row = { team, position, laps, distance, gap (Meter hinter dem Ersten), stint (Nummer), fuel (0…1), tyres (0…1), damage (0…1), stops, inPit, status: 'fährt' | 'box' | 'ziel' | 'schaden' | 'sprit' | 'stillstand' }`
- `stintBars(race): { team, stints: { start, end }[], stops: number[], out: number | null }[]`: für das Strategie-Diagramm; `end` des laufenden Stints ist die aktuelle Zeit; `out` ist der Zeitpunkt eines Ausfalls

- [ ] **Step 1: Tests** (Kreisstrecke, Genome mit festen Ausgaben wie in `world-ausdauer.test.js`)

```js
test('alle Autos fahren dieselbe Strecke und dieselbe Zeit', ...);
test('Rangliste nach Distanz, Abstand zum Ersten in Metern', ...);
test('Ausgefallene stehen hinter allen, die noch fahren, mit ihrem Grund', ...);
test('Gleichstand: Reihenfolge der Einträge, Positionen 1..n ohne Lücke', ...);
test('Auto in der Box bei Rennende: Status box, Distanz bis zur Einfahrt, Rennen ist fertig', ...);
test('alle fallen aus: Rennen endet vor der Zeit', ...);
test('stintBars: Stints und Stopps stimmen mit den Autos überein, laufender Stint endet bei der aktuellen Zeit', ...);
test('Autos mit verschiedenen Regelsätzen und Netzgrößen im selben Rennen', ...);
test('gleiche Eingabe, gleiches Ergebnis', ...);
```

- [ ] **Step 2:** rot · **Step 3:** umsetzen · **Step 4:** grün · **Step 5:** Commit `feat: ghost race with standings and stints`

### Task 4: Abstimmung der Teams und Nachweis

**Files:** Create `scripts/proof-teams.js`, `docs/stufe-3-nachweis.md`; Modify `package.json`, `scripts/bench.js`

- [ ] **Step 1:** `bench.js`: Zeit je Liga-Generation (4 Teams). Ziel: **unter 20 s**, damit 80 Generationen in den 20 bis 30 Minuten des Designs bleiben. Verfehlt: Population je Team auf 40.
- [ ] **Step 2:** `scripts/proof-teams.js [--seeds 3] [--gens 60]`: je Startwert 60 Generationen „fahren“, dann Liga aus dem besten Fahrer mit eingefrorener Phase. Danach 6 Rennen auf Kontrollstrecken (480 s). Ausgabe je Startwert und Team: beendete Rennen, mittlere Distanz, Stopps je Rennen, mittlere Stintlänge, Tankmenge je Stopp, Tempovorgabe. Bestanden, wenn in mindestens einem Rennen **alle vier Teams** ins Ziel kommen (Abschnitt 12, Stufe 3) und Rangliste und Stints mit den Simulationsdaten übereinstimmen (Selbstprüfung im Skript: Summe der Stints plus Standzeiten = Rennzeit; Positionen folgen den Distanzen).
- [ ] **Step 3:** Lauf. Ist ein Team chancenlos (mittlere Distanz unter 70 % des Besten), dessen Startwerte anpassen und erneut laufen lassen, höchstens zwei Runden. Bleibt es dabei, steht es so im Nachweis.
- [ ] **Step 4:** `docs/stufe-3-nachweis.md`: Ausgaben wörtlich; Tabelle „Welches Team macht was“ (Stopps, Stintlänge, Tempo); ein ehrlicher Satz dazu, ob sich die Strategien wirklich unterscheiden; ob das größere Netz hilft; endgültige Teamwerte.
- [ ] **Step 5:** `npm test` grün · Commit `feat: team balance and stage 3 proof`

### Task 5: Oberfläche

**Files:** Create `src/ui/league-view.js`, `src/ui/race-view.js`, `src/ui/view-strategy.js`; Modify `index.html`, `src/ui/main.js`, `src/ui/view-track.js`, `src/ui/draw-mode.js`, `scripts/smoke.cjs`

**Produces (DOM-IDs):** `#mode-teams`, `#team-picker` (Knöpfe `#team-prototyp` …), `#league-table`, `#tab-rennen`, `#view-rennen`, `#cv-race`, `#race-track-new`, `#race-track-drawn`, `#race-seconds`, `#btn-race`, `#race-msg`, `#standings`, `#strategy`

Verhalten:
- Dritter Modus „Teams“. Startauswahl wie bei Ausdauer („Mit meinem besten Fahrer starten“ / „Von null starten“). Die Strecke zeigt das gewählte Team; `#team-picker` wechselt es. Kacheln, Lernkurve, Anzeigen und Boxenfunk gelten für das gewählte Team. `#league-table` zeigt alle vier: Tempo, Stopps, Ausfälle der letzten Generation, Testergebnis. Während der eingefrorenen Phase steht das neben dem Umschalter.
- Tempo `max` rechnet alle Teams reihum; bei 1×/4×/16× läuft das gewählte Team in Echtzeit, die anderen im selben Takt mit.
- Tab „Rennen“: Strecke wählen (`#race-track-new` würfelt eine ungesehene; `#race-track-drawn` nimmt die zuletzt gezeichnete gültige Strecke und ist ohne sie deaktiviert mit Begründung), Dauer `#race-seconds` (240 bis 900 s, Vorgabe 480; außerhalb 400 bis 560 mit dem Hinweis „länger oder kürzer als im Training“), `#btn-race`. Ohne Liga mit mindestens einer Generation: Hinweis in `#race-msg`, Knopf deaktiviert.
- Im Rennen: Autos in Teamfarbe mit Buchstaben, Autos in der Box neben der Linie. `#standings`: Platz, Team, Runden, Abstand, Stint, Sprit, Reifen, Schaden, Stopps, Status. `#strategy`: je Team ein Balken über die Rennzeit, in Stints geteilt, Stopps als Lücke, Ausfall als Markierung, Zeiger an der aktuellen Zeit. Nach dem Ende bleibt beides stehen, mit einem Satz zum Ergebnis.
- Moduswechsel, Tabwechsel und Zurücksetzen beenden ein laufendes Rennen sauber.

- [ ] **Step 1:** `smoke.cjs` erweitern:
  - Teams ohne trainierten Fahrer: Auswahl erklärt es; „Von null starten“ → Liga läuft, `#league-table` hat vier Zeilen, `#team-picker` wechselt das angezeigte Team (Kachel-Inhalt oder Titel ändert sich)
  - Rennen ohne Liga: Knopf aus, Hinweis da
  - Rennen nach mindestens einer Liga-Generation auf neuer Strecke, Tempo `max`: `#standings` hat vier Zeilen mit Plätzen 1 bis 4, `#strategy` hat vier Balkenreihen, Ergebnissatz erscheint
  - `#race-track-drawn` ohne gezeichnete Strecke deaktiviert; nach dem Zeichnen eines Kreises aktiv; Rennen darauf liefert ein Ergebnis
  - Dauer 700 s zeigt den Hinweis „länger als im Training“
  - Tabwechsel während eines Rennens: kein Konsolenfehler; zurück im Tab steht kein halbes Rennen
  - Neuladen: Liga-Stand und Modus bleiben
  - kaputter Stand unter `rennlabor:teams`: Auswahl erscheint, andere Modi bedienbar
  - 400 px im Teams-Modus und im Renn-Tab: kein horizontales Scrollen
- [ ] **Step 2:** rot · **Step 3:** umsetzen · **Step 4:** `node scripts/smoke.cjs` alle `ok`, `npm test` grün; je ein Screenshot Teams-Modus und Rennen ansehen · **Step 5:** Commit `feat: teams mode and race view`

### Task 6: Veröffentlichen

- [ ] README ergänzen, Seite auf dieselbe Adresse veröffentlichen, Branch pushen, Draft-PR gegen `stufe-2-ausdauer`: was die Stufe kann, Nachweis wörtlich, was das Experiment ergab.
