# Stufe 4: Echter Verkehr – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Autos aller vier Teams trainieren in gemischten Gruppen auf derselben Strecke, sehen und berühren einander, und Rennen im Tab „Rennen“ laufen mit Verkehr.

**Architecture:** Jedes Auto einer Welt trägt künftig seine eigenen Regeln, Fahrzeugwerte und Netzgrößen; damit kann eine Welt Autos verschiedener Teams enthalten. Eine Verkehrswelt (`createTrafficWorld`) rechnet jeden Zeitschritt in Phasen: erst alle Autos wahrnehmen und entscheiden, dann alle bewegen, dann Berührungen auflösen, dann Buchhaltung. Die Liga erzeugt je Strecke 20 solche Welten (Gruppen) und schreibt die Ergebnisse in die Trainer der Teams zurück; Auswahl, Tests und Lehrplan bleiben in den Trainern.

**Tech Stack:** wie bisher (ES-Module, Node 22 `node:test`, Canvas, SVG, Playwright nur im Rauchtest).

**Spec:** `docs/superpowers/specs/2026-11-29-stufe-4-verkehr-design.md` (ergänzt `2026-11-27-ki-endurance-rennen-design.md`).

## Global Constraints

- „Fahren lernen“ und „Ausdauer“ rechnen bitgleich wie vor dieser Stufe: `test/golden-fahren.test.js` bleibt unverändert grün; Welten ohne Verkehr laufen durch den bisherigen Code-Pfad.
- Kein fest programmiertes Ausweichen, Überholen, Bremsen hinter anderen. Keine neuen Netzeingänge.
- Andere Autos sind für die Sensoren nur Hindernisse (Kreis, Radius `CAR_RADIUS = 1.5` m). Keine Kennung, kein Team.
- Autos in der Box und ausgeschiedene Autos sind unsichtbar und nicht berührbar.
- Berührung: Mittelpunkte näher als 3 m; Auseinanderschieben nach Masse; Rückprall `RESTITUTION = 0.3`; Schaden beider nach eigenen `damageBase`/`damagePerSpeed` und Aufprallgeschwindigkeit.
- Gruppen zu 8 (je 2 je Team), Gruppe 1 = Slots 0 und 1 jedes Teams; Startaufstellung 4 Reihen × 2, 10 m Reihenabstand, ±2,5 m seitlich, erste Reihe an der Linie.
- Training wertet die Strecke ab dem eigenen Startplatz; Rennen wertet die Strecke ab der Startlinie.
- Kein `Math.random`/`Date` unter `src/core`; die Startreihenfolge im Rennen kommt als Parameter.
- Liga-Generation höchstens 20 s (`npm run bench`).
- Commits enden mit den Attributionszeilen der Sitzung. Branch `stufe-4-verkehr`, abgezweigt von `fahrer-verbessern`.

## Review Focus

1. **Boxenausfahrt unter Dauerverkehr:** Die Strecke an der Ausfahrt ist lange belegt. Erwartet: Das Auto wartet, die Wartezeit zählt als Standzeit, es verschwindet nicht und rechnet nicht unendlich; endet das Rennen beim Warten, Status „box“. → Task 4
2. **Mehrere Autos berühren sich gleichzeitig** (Massenkarambolage am Start, drei Autos in einem Knäuel). Erwartet: keine Werte `NaN`/`Infinity`, Schaden höchstens 1, Autos landen nicht in der Wand. → Task 3
3. **Ein Auto überholt ein anderes, das gerade aus der Box kommt oder hineinfährt.** Erwartet: zählt nur, wenn beide auf der Strecke sind. → Task 4
4. **Alter Liga-Stand aus Stufe 3, mitten in der Generation gespeichert, einige Teams schon fertig.** Erwartet: lädt, trainiert weiter, späteres Neuladen verwirft ihn nicht. → Task 5
5. **Rennen mit Verkehr auf einer gezeichneten Strecke mit schmaler Fahrbahn.** Erwartet: Startaufstellung passt auf die Fahrbahn (seitlicher Versatz höchstens halbe Breite minus 1,5 m), kein Auto startet in der Wand. → Task 1

## Dateien

| Datei | Änderung |
|---|---|
| `src/core/world.js` | Regeln, Fahrzeug, Netzgrößen je Auto; `createTrafficWorld`; Phasen-Schritt; Startaufstellung |
| `src/core/traffic.js` | neu: Strahl gegen Kreise, Berührungen, Überholzähler, Ampel |
| `src/core/sensors.js` | Strahlen und ttc sehen andere Autos (optionale Liste) |
| `src/core/trainer.js` | `recordRun`, `endTrack`, Trainer ohne eigene Welt (`external`), `pickSeconds` exportiert, GenStats `contacts`/`overtakes` |
| `src/core/league.js` | Gruppen je Strecke, eigene Welten, Speichern Version 2 |
| `src/core/race.js` | Rennen mit Verkehr, Rangliste mit Überholt/Kontakte |
| `src/ui/*`, `index.html` | Spitzengruppe in der Trainingsansicht, Liga-Tabelle, Schalter im Rennen |
| `scripts/proof-verkehr.js`, `docs/stufe-4-nachweis.md` | Nachweis |

---

### Task 1: Autos mit eigenen Regeln, Verkehrswelt, Startaufstellung

**Files:** Modify `src/core/world.js`; Create `test/traffic-world.test.js`

**Produces:**
- Jedes Auto jeder Welt hat `car.rules`, `car.spec`, `car.sizes`. `createWorld(...)` setzt sie für alle Autos gleich; `stepWorld` liest im Ausdauer-Pfad nur noch diese Felder (Strategie, Box, Zustand, Sensoren, Netz).
- `gridPose(track, slot): { x, y, heading, index, offset }`: Slot 0..7, Reihe `slot >> 1`, Seite links für gerade Slots; `offset` = Meter hinter der Linie (negativ, 0 für Reihe 0); seitlicher Versatz `min(2.5, track.halfWidth − 1.5)`.
- `createTrafficWorld(track, entries, opts): World` mit `entries: { genome, sizes, rules, spec }[]`, `opts: { seconds?, grid?: number[] }` (`grid[i]` = Startslot von Eintrag i, Vorgabe i). Setzt `world.traffic = {...}` (Task 2 bis 4 füllen es), `car.gridOffset` (≤ 0), `car.progress = gridOffset`, `car.index` am Startplatz, Zähler `car.contacts = 0`, `car.overtakes = 0`, `car.overtaken = 0`. `world.rules` = `entries[0].rules`; alle Einträge müssen dieselbe `rules.id` haben, sonst Fehler.
- `stepWorld` leitet Welten mit `world.traffic` an `stepTraffic(world)` (Phasen: wahrnehmen + entscheiden aller aktiven Autos → bewegen + Verschleiß + Wand → Berührungen → Buchhaltung je Auto → Überholzähler). Die Buchhaltung (Fortschritt, Ende, Strategie, Runde, Box) wird als Hilfsfunktion aus `stepEndurance` herausgezogen und von beiden benutzt.

- [ ] **Step 1: Tests**

```js
test('homogene Welten rechnen wie vorher', ...);            // Festwert-Test + world-ausdauer.test.js unverändert grün
test('Verkehrswelt: jedes Auto mit eigenem Tank, eigenen Netzgrößen', () => { /* Eintrag A tank 110 [16,4,2], B tank 80 [16,6,2]; cond.fuel 110 / 80; input.length 16 */ });
test('verschiedene Regel-Kennungen in einer Welt sind ein Fehler', ...);
test('Startaufstellung: 4 Reihen zu 2, 10 m Abstand, ±2,5 m, Reihe 0 an der Linie', () => { /* Abstand längs der Mittellinie, Seite, offset 0/-10/-20/-30 */ });
test('Startaufstellung auf schmaler Fahrbahn bleibt mindestens 1,5 m von der Wand', () => { /* halfWidth 3.5: seitlich 2 m; wallDistance > 1.5 */ });
test('Strecke zählt ab der Linie: Auto aus Reihe 3 startet mit progress −30', ...);
test('Verkehrswelt ohne Berührung und ohne Sicht auf andere = Einzelwelten', () => { /* 2 Autos weit auseinander gesetzt (Slots 0 und 7 auf großem Kreis): Fortschritt jedes Autos gleich wie allein in createTrafficWorld */ });
test('gleiche Eingabe, gleiches Ergebnis', ...);
```

- [ ] **Step 2:** rot · **Step 3:** umsetzen · **Step 4:** `npm test` grün, Festwert-Test unverändert · **Step 5:** Commit `feat: cars carry their own rules; traffic world with a starting grid`

### Task 2: Andere Autos sehen

**Files:** Create `src/core/traffic.js`; Modify `src/core/sensors.js`, `src/core/world.js`; Create `test/traffic-sense.test.js`

**Produces:**
- `export const CAR_RADIUS = 1.5;`
- `rayToCars(x, y, angle, range, others): { d: number, hit: object|null }`: kleinster Abstand entlang des Strahls zu einem Kreis mit `CAR_RADIUS` um `other.state`; `range`, wenn keiner getroffen wird; Startpunkt innerhalb eines Kreises → 0.
- `sense(track, car, rules, spec, out, cond, factors, others?)`: mit `others` (Liste anderer aktiver Autos) endet jeder Strahl am näheren Hindernis. ttc: Trifft der 0°-Strahl zuerst ein Auto, zählt die Annäherungsgeschwindigkeit `vx − (Geschwindigkeit des anderen projiziert auf die eigene Blickrichtung)`; ≤ 0 → Eingang 1. Ohne `others` exakt wie bisher.
- In `stepTraffic` bekommt jedes aktive Auto als `others` alle anderen aktiven Autos (lebend, nicht in der Box).

- [ ] **Step 1: Tests**

```js
test('rayToCars: Kreis voraus, daneben, hinter dem Strahl, Start im Kreis', ...);
test('Strahl endet am näheren Hindernis: Auto vor der Wand', () => { /* Kreisstrecke, Auto 4 m voraus: Strahl 0° = sqrt((4-1.5)/150) */ });
test('ttc: gleich schnelles Auto voraus ergibt 1, stehendes wie eine Wand, langsameres nach Annäherung', ...);
test('ohne others rechnet sense wie bisher', ...);
test('Autos in der Box und ausgeschiedene sieht niemand', ...);
```

- [ ] **Step 2:** rot · **Step 3:** umsetzen · **Step 4:** grün · **Step 5:** Commit `feat: rays and time-to-impact see other cars`

### Task 3: Berührungen

**Files:** Modify `src/core/traffic.js`, `src/core/world.js`; Create `test/traffic-contact.test.js`

**Produces:**
- `export const RESTITUTION = 0.3;`
- `resolveContacts(cars, track, touching: Uint8Array, n): void` für die aktiven Autos einer Verkehrswelt: je Paar mit Abstand < `2 * CAR_RADIUS` auseinanderschieben (nach inverser Masse `spec.mass + cond.fuel`), bei Annäherung Stoß mit Rückprall, Impuls erhalten; Schaden je Auto `damageBase + damagePerSpeed · Annäherung` (eigene Werte), höchstens 1; `car.contacts++` nur beim Beginn einer Berührung (Paar war vorher nicht in `touching`). Geschwindigkeiten im Weltsystem rechnen, danach in `vx`/`vy` des Autos zurück. Ein dadurch in die Wand geschobenes Auto behandelt anschließend `hitWall`.

- [ ] **Step 1: Tests**

```js
test('Auffahren: beide bekommen Schaden nach Aufprallgeschwindigkeit, Impuls bleibt erhalten', ...);
test('nach dem Stoß überlappen sie nicht mehr und entfernen sich', ...);
test('Dauerkontakt zählt einmal; erneute Berührung nach Trennung zählt wieder', ...);
test('weit auseinander: nichts passiert', ...);
test('Knäuel aus drei Autos und Startkarambolage: alles endlich, Schaden ≤ 1, niemand in der Wand', () => { /* 8 Autos auf denselben Punkt gesetzt, 60 Schritte */ });
test('schwereres Auto wird weniger weggeschoben', ...);
```

- [ ] **Step 2:** rot · **Step 3:** umsetzen · **Step 4:** grün · **Step 5:** Commit `feat: car-to-car contacts`

### Task 4: Boxenampel und Überholzähler

**Files:** Modify `src/core/traffic.js`, `src/core/world.js`; Create `test/traffic-rules.test.js`

**Produces:**
- `pitExitClear(world, car): boolean`: kein anderes aktives Auto mit Streckenposition (Abtastpunkte ab `track.start.index`, mal Abstand) in den 60 m vor der Linie oder den 10 m danach. In Verkehrswelten verlässt ein Auto die Box erst, wenn die Standzeit abgelaufen **und** die Ampel grün ist; Wartezeit zählt in `pitTime`. Welten ohne Verkehr: unverändert.
- `trackOvertakes(world)`: je Paar aktiver Autos `r = d − L·round(d/L)` mit `d = progressA − progressB`; Vorzeichenwechsel von − nach + bei `|r| < 50` → `A.overtakes++`, `B.overtaken++`. Ist eines der beiden nicht aktiv, wird der Paarzustand auf „unbekannt“ gesetzt und beim nächsten gemeinsamen Schritt ohne Zählung neu gesetzt.

- [ ] **Step 1: Tests**

```js
test('Ampel: Auto wartet, solange hinter der Ausfahrt jemand kommt; Wartezeit ist Standzeit', ...);
test('Ampel ohne Verkehr ist immer grün (Einzelwelt rechnet wie bisher)', ...);
test('Rennende während des Wartens: Status box, Distanz bis zur Einfahrt', ...);
test('Überholen zählt einmal je Vorbeifahrt, auch beim Überrunden', () => { /* schnelles Auto auf Kreisstrecke überrundet stehendes Hindernis: zählt je Runde 1 */ });
test('Vorbeifahren am Auto in der Box zählt nicht', ...);
test('Hin und Her an derselben Stelle zählt nicht doppelt ohne echten Platzwechsel', ...); // Vorzeichenwechsel zählt, aber beide Richtungen getrennt
```

- [ ] **Step 2:** rot · **Step 3:** umsetzen · **Step 4:** grün · **Step 5:** Commit `feat: pit exit light and overtake counting`

### Task 5: Liga mit gemischten Gruppen

**Files:** Modify `src/core/trainer.js`, `src/core/league.js`, `test/league.test.js`; Create `test/league-traffic.test.js`

**Produces:**
- `trainer.js`: `pickSeconds` exportiert; `recordRun(trainer, i, car, track)` (Strecke ab Startplatz `car.progress − (car.gridOffset ?? 0)`; dazu Sauberkeit, Stopps, Runden, Ausfälle, `contacts`, `overtakes`); `finishTrack` nutzt sie. `createTrainer({ external: true })`: der Trainer baut keine eigene Welt (`world = null`), `startTrack` setzt nur `raceSeconds`; `endTrack(trainer): boolean` (Strecke abgeschlossen, `true` = Generation fertig, dann `finishGeneration`). GenStats ab Verkehr zusätzlich `contacts` und `overtakes` (des besten Autos, je Rennen) und `contactsMean` (Mittel der Population je Rennen).
- `league.js`: `HEAT_SIZE = 8`; `heatsFor(league, gen, trackIndex): { team: number, index: number, slot: number }[][]` (20 Gruppen; Gruppe 0 = Slots 0 und 1 jedes Teams; übrige je Team gemischt mit `createRng(hashSeed(8, seed, gen, trackIndex, team))`; Startslots je Gruppe gemischt mit `hashSeed(9, seed, gen, trackIndex, heat)`). `league.heats: World[]` der laufenden Strecke, `league.trackIndex`. `advanceLeague(league, maxSteps)` gibt jeder unfertigen Gruppe `maxSteps` Schritte; sind alle fertig: `recordRun` für jedes Auto in den Trainer seines Teams, `endTrack` aller Trainer, nach der dritten Strecke gemeinsame Schwierigkeit und Generation +1, neue Gruppen. Gibt `true` am Ende einer Generation.
- Speichern: `version: 2`; Laden von Version 1 und 2. Beim Laden dürfen Teams der Liga-Generation bis zu eine Generation voraus sein (Stufe-3-Stände, mitten in der Generation gespeichert); `waiting` wird aufgehoben, alle Trainer `external`. Laufende Gruppen werden nicht gespeichert: die Strecke beginnt neu.

- [ ] **Step 1: Tests**

```js
test('Gruppen: 20 zu 8, je 2 aus jedem Team, jedes Auto genau einmal, Gruppe 0 = Slots 0 und 1', ...);
test('alle Gruppen fahren dieselbe Strecke gleich lang', ...);
test('Gruppenzusammensetzung wechselt je Strecke, ist aber geseedet', ...);
test('Training wertet ab dem Startplatz: Reihe 3 hat keinen Nachteil', () => { /* recordRun mit gridOffset -30 und progress 970 zählt 1000 */ });
test('advanceLeague in kleinen Schritten = am Stück', ...);
test('GenStats tragen contacts, overtakes, contactsMean', ...);
test('Speichern und Laden (Version 2) ändert nichts', ...);
test('alter Stand Version 1, einige Teams eine Generation voraus: lädt, läuft, lädt wieder', ...);
test('Gleichschritt-Tests aus Stufe 3 gelten weiter: gemeinsame Schwierigkeit, Teams testen versetzt', ...);
```

`test/league.test.js`: Tests, die `trainer.world` der Teams voraussetzen, auf `league.heats` umstellen; Begründung im Commit.

- [ ] **Step 2:** rot · **Step 3:** umsetzen · **Step 4:** `npm test` grün; `npm run bench` mit Zeile „s/Generation Liga“ ≤ 20 s (sonst: Strahlen nur gegen Autos im Umkreis von `rayRange` prüfen; danach Gruppen zu 4) · **Step 5:** Commit `feat: league trains in mixed heats`

### Task 6: Rennen mit Verkehr

**Files:** Modify `src/core/race.js`, `test/race.test.js`

**Produces:**
- `createRace(track, entries, seconds, opts?: { traffic?: boolean, grid?: number[] })`: mit `traffic` eine gemeinsame Verkehrswelt (Slots aus `grid`, Vorgabe 0..n−1), sonst wie bisher. `race.traffic: boolean`.
- `standings`: Distanz ab Startlinie (`car.progress`, kann am Start negativ sein; angezeigt wird max(0, …)); Zeilen zusätzlich `overtakes`, `overtaken`, `contacts`. Ohne Verkehr 0.
- `stintBars`, Qualifying unverändert.

- [ ] **Step 1: Tests**

```js
test('Rennen mit Verkehr: eine Welt, Startaufstellung nach grid', ...);
test('Rangliste nach echter Position: Reihe 2 liegt am Start 10 m zurück', ...);
test('Zeilen tragen Überholt und Kontakte, gleich den Werten der Autos', ...);
test('Geisterrennen unverändert', ...);
```

- [ ] **Step 2:** rot · **Step 3:** umsetzen · **Step 4:** grün · **Step 5:** Commit `feat: races with traffic`

### Task 7: Nachweis und Abstimmung

**Files:** Create `scripts/proof-verkehr.js`, `docs/stufe-4-nachweis.md`; Modify `package.json`, `scripts/bench.js`

- [ ] **Step 1:** `proof-verkehr.js [--seeds 3] [--first 4] [--gens 60] [--save DIR] [--load DIR]`: wie `proof-teams.js` (60 Generationen „fahren“, Liga aus dem besten Fahrer mit eingefrorener Phase, Qualifying), dann je 6 Rennen auf Kontrollstrecken mit Verkehr (480 s, Startaufstellung je Rennen aus `hashSeed(10, seed, rennen)`) und dieselben Autos als Geisterrennen. Ausgabe je Startwert und Team: im Ziel, Siege, Distanz mit/ohne Verkehr, Überholt, Kontakte, Stopps. Dazu Kontakte je Auto und Rennen in der Liga: Mittel der Generationen 1 bis 5 gegen die letzten 5. Selbstprüfung wie in `proof-teams.js` plus: Überholt/Kontakte jeder Zeile gleich den Werten des Autos; Summe Überholt = Summe Überholt-worden.
- [ ] **Step 2:** Lauf. Bestanden: je Startwert mindestens ein Rennen, in dem alle vier ins Ziel kommen; im Mittel aller Rennen mindestens ein Überholmanöver; Selbstprüfung ohne Abweichung. Verfehlt: Ursache ansehen (Kolonnen? Karambolagen?). Zulässige Hebel: `CAR_RADIUS`, `RESTITUTION`, Reihenabstand, Ampel-Abstände. Unzulässig: Regeln für Ausweichen oder Überholen, Abschwächen der Abnahme.
- [ ] **Step 3:** `docs/stufe-4-nachweis.md`: Ausgaben wörtlich, was der Verkehr kostet, ob Kontakte abnehmen, ob Rammen vorkommt (Kontakte mit hoher Annäherung). Ehrlich, auch wenn es schlecht ausfällt.
- [ ] **Step 4:** `npm test` grün · Commit `feat: traffic proof`

### Task 8: Oberfläche

**Files:** Modify `index.html`, `src/ui/main.js`, `src/ui/view-track.js`, `src/ui/race-view.js`, `scripts/smoke.cjs`

**Produces (DOM-IDs):** `#race-traffic-on`, `#race-traffic-off`; Spalten „Überholt“ und „Kontakte“ in `#standings` und `#league-table`.

Verhalten:
- Modus „Teams“: Die Strecke zeigt die Spitzengruppe (`league.heats[0]`) in Teamfarben mit Buchstaben. Autos des gewählten Teams voll, die übrigen halb deckend; das führende Auto des gewählten Teams mit Strahlen. Netz, Anzeigen und Boxenfunk zeigen dieses Auto. Statuszeile: „Spitzengruppe · Generation … · Strecke … · Rennzeit … · Team X: Platz p von 8“.
- Liga-Tabelle: zusätzlich Überholt und Kontakte je Rennen (bestes Auto).
- Tab „Rennen“: Schalter „Mit Verkehr“ (Vorgabe) / „Geisterrennen“; Startreihenfolge mit `Math.random` gelost, im Ergebnissatz genannt. Rangliste mit Überholt und Kontakte (Tooltip: überholt worden). Erklärtext im Renn-Tab nennt Verkehr und Ampel.
- Erklärkarte im Modus „Teams“: gemischte Gruppen, was Autos sehen, Berührungen.

- [ ] **Step 1:** `smoke.cjs` erweitern:
  - Teams-Modus nach 1 Generation: Strecke zeigt 8 Autos in vier Farben (Pixelprobe oder `window.__rennlaborHeat()` liefert 8 Autos aus 4 Teams), Statuszeile nennt „Spitzengruppe“
  - Liga-Tabelle hat Spalten Überholt und Kontakte
  - Rennen mit Verkehr: Rangliste stimmt mit `window.__rennlaborRace()` überein, einschließlich Überholt und Kontakte
  - Umschalten auf Geisterrennen: Rennen läuft, Spalten zeigen 0
  - 400 px: kein horizontales Scrollen
- [ ] **Step 2:** rot · **Step 3:** umsetzen · **Step 4:** `node scripts/smoke.cjs` alle `ok`; Screenshot Spitzengruppe und Rennen mit Verkehr ansehen · **Step 5:** Commit `feat: traffic in the page`

### Task 9: Abschluss

- [ ] README und Hauptdesign (Abschnitt 5: Stufe 4 umgesetzt) ergänzen, unabhängige Prüfung des Branches, Befunde abarbeiten, Seite veröffentlichen, Branch pushen, Draft-PR gegen `fahrer-verbessern`.
