# Boxenfunk verbessern Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The league's pit radio stops stopping every lap: at the top of the curriculum each generation's three tracks have mixed difficulty, and the traffic proof checks the result against a plain pit rule.

**Architecture:** Only the league changes (`trackDifficulty` decides each heat track's difficulty). The proof gains a rule comparison and fuel-out counts. Single-car modes and the golden test stay untouched.

**Tech Stack:** Node 22, ES modules, `node:test`, Playwright smoke test.

**Spec:** `docs/superpowers/specs/2026-11-30-boxenfunk-verbessern-design.md`

## Global Constraints

- Rechenzeit höchstens 1,5× der heutigen Liga-Generation.
- „Fahren lernen“ und „Ausdauer“ unverändert; Festwert-Test unverändert.
- Keine Boxenregel im Kern, keine Belohnung für wenige Stopps.
- Abnahme: jedes Team im Mittel mindestens so weit wie die Regel (Box, wenn der Sprit für weniger als 1,5 Runden reicht, oder Schaden > 0,6, oder Verschleiß > 1,0; dann voll tanken, Reifen bei Verschleiß > 0,5; Tempo vom Netz). Kein Team öfter mit leerem Tank als heute. Abnahme Stufe 4 gilt weiter.

## Review Focus

1. Liga aus einem Stand, der bei Schwierigkeit 1 gespeichert wurde: lädt, die Generation beginnt bei Strecke 0 mit Schwierigkeit 1/3. → Task 1
2. Liga von null (Schwierigkeit unter 1): alle drei Strecken mit der aktuellen Schwierigkeit, Lehrplan wie bisher. → Task 1 (bestehender Test)
3. Rennen-Tab und Qualifying fahren weiter mit der Liga-Schwierigkeit (1), nicht gemischt. → Task 1, Test
4. Statuszeile nennt die Schwierigkeit der laufenden Strecke, auch nach Neuladen. → Task 1, Smoke

---

### Task 1: Gemischte Schwierigkeit oben im Lehrplan

**Files:** Modify `src/core/league.js`, `src/ui/main.js`, `index.html`, `scripts/smoke.cjs`; Test `test/league-traffic.test.js`

**Produces:**
- `export const MIXED_SHARES = [1 / 3, 2 / 3, 1];`
- `export function trackDifficulty(league, trackIndex): number` — `league.difficulty >= 1 ? MIXED_SHARES[trackIndex] : league.difficulty`. `startHeats` builds the track with it.

- [ ] **Step 1: Tests**

```js
test('oben im Lehrplan: Strecken mit 1/3, 2/3 und voller Schwierigkeit', () => {
  // small league, saved, set to difficulty 1 (league and every trainer), restored
  // trackDifficulty(l, 0..2) deepEqual MIXED_SHARES; l.track.xs[7] equals generateTrack(trainingTrackSeed(seed, gen, k), MIXED_SHARES[k]).xs[7] for k = 0, 1, 2 while advancing
  // l.difficulty stays 1; trainers' history .difficulty is 1
});
test('darunter: alle drei Strecken mit der aktuellen Schwierigkeit', () => { /* difficulty 0.4: trackDifficulty = 0.4 for k = 0..2 */ });
```
Update `alle Gruppen fahren dieselbe Strecke gleich lang` to build the expected track with `trackDifficulty(league, k)`.

- [ ] **Step 2:** rot · **Step 3:** umsetzen
  - Status line in team mode: `Strecke k von 3 · Schwierigkeit n/10`, where n = round(trackDifficulty · 10).
  - Explain card „Gemischte Gruppen“ adds one sentence: oben im Lehrplan je eine leichte, mittlere und schwere Strecke.
  - Smoke: the team-mode status contains `Schwierigkeit \d+/10`.
- [ ] **Step 4:** `npm test` green, golden unchanged, `npm run smoke` all ok · **Step 5:** commit `feat: mixed track difficulty at the top of the league's curriculum`

### Task 2: Nachweis prüft gegen die Regel und zählt leere Tanks

**Files:** Modify `scripts/proof-verkehr.js`

- [ ] **Step 1:** Per seed, for the same race cars, run ghost races on the 6 control tracks with the rule override; the rule is applied right after each net decision, the net's pace is kept.
  - Columns per team: `Regel` (distance per race) and `leer` (fuel-outs, `endReason === 'sprit'`, traffic + ghost).
  - Bottom lines:
    - per team over all seeds: net (ghost) against rule, in % ;
    - fuel-outs per team.
  - Exit code non-zero also if any team's net mean is below its rule mean.
- [ ] **Step 2:** Baseline („heute“): `node scripts/proof-verkehr.js --load <Ligen des letzten Stufe-4-Nachweises>`, keep the output for the document.
- [ ] **Step 3:** commit `feat: traffic proof compares the pit radio with a plain rule`

### Task 3: Nachweis, Dokumente, Veröffentlichung

- [ ] **Step 1:** Run, one after the other:
  1. `node scripts/proof-verkehr.js --save DIR` (Startwerte 4 bis 6)
  2. `node scripts/proof-teams.js --first 4 --load DIR`
  3. `npm run bench`
- [ ] **Step 2:** Check the acceptance criteria. If any fails because of the Leichtbau (fuel-outs) or a team staying below the rule:
  - apply the fallback (league `tracksPerGen` 5 with shares `[0.2, 0.4, 0.6, 0.8, 1]`);
  - rerun Step 1;
  - report both runs.
- [ ] **Step 3:** Write `docs/boxenfunk-nachweis.md`, with outputs verbatim:
  - „heute“ against new;
  - stops per lap;
  - distances against the last stage 4 proof (do drivers lose on hard tracks?);
  - test tracks;
  - compute time.
- [ ] **Step 4:** Update the docs:
  - `docs/stufe-4-nachweis.md`: point the „Bekannte Schwäche“ to the new document;
  - README: one line;
  - design: Nachtrag with the result.
- [ ] **Step 5:**
  - independent review of the branch;
  - fix findings;
  - `npm test`, `npm run smoke`;
  - publish the page;
  - push;
  - draft PR against `stufe-4-verkehr`.
