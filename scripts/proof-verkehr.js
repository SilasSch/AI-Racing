// Stage 4 proof. It also reports how the pit radio does against a plain pit rule with the
// same cars (see docs/boxenfunk-nachweis.md); that comparison is reported, not required.
// For each seed: 60 generations of "fahren", then a league of four teams from
// its best driver (frozen-driver phase as on the page), trained in mixed heats in traffic.
// Then six races on control tracks with traffic, and the same cars once more as ghost races
// on the same tracks. Passed when for every seed all four teams reach the finish in at least
// one race with traffic, there is on average at least one pass per race, and the standings
// agree with the simulation. What traffic costs, whether contacts fall during training and
// whether cars ram each other are reported as they come out.
// usage: node scripts/proof-verkehr.js [--seeds 3] [--first 4] [--gens 60] [--save DIR] [--load DIR]
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { createTrainer, runGeneration, validationTracks, FREEZE_DRIVER_GENS } from '../src/core/trainer.js';
import { createLeague, runLeagueGeneration, serializeLeague, restoreLeague } from '../src/core/league.js';
import { createRace, stepRace, runRace, standings, stintBars, qualify, raceCandidates } from '../src/core/race.js';
import { createRng, hashSeed } from '../src/core/rng.js';
import { TEAMS } from '../src/core/teams.js';

const FAHREN_GENS = 60;
const RACE_TRACKS = [20, 35, 50, 65, 80, 95];
const RACE_SECONDS = 480;
const QUALI_TRACKS = [5, 57]; // control tracks no race below uses
const HARD = 10; // m/s closing speed: a touch this hard is a crash, not a nudge
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? Number(process.argv[i + 1]) : fallback;
};
// --save DIR writes each trained league there; --load DIR races saved leagues instead of training
const text = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : null;
};

/** The grid of race `r`: a seeded draw, so every run of the proof uses the same one. */
function gridFor(seed, r, n) {
  const slots = Array.from({ length: n }, (_, i) => i);
  const rng = createRng(hashSeed(10, seed, r));
  for (let i = n - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  return slots;
}

/** Every row must say what its car says, and the order must follow the simulation. */
function check(race, where, problems) {
  const rows = standings(race);
  const bars = stintBars(race);
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1], b = rows[i];
    if (a.retired === b.retired && a.at < b.at) problems.push(`${where}: Platz ${a.position} hinter Platz ${b.position} in der Distanz`);
    if (a.retired && !b.retired) problems.push(`${where}: Ausgefallener vor Fahrendem`);
  }
  let passes = 0, passed = 0;
  for (const row of rows) {
    const car = race.entries[row.index].car;
    const at = `${where}, ${row.team.id}`;
    if (row.team !== race.entries[row.index].team) problems.push(`${at}: Zeile gehört zu einem anderen Team`);
    if (row.distance !== Math.max(0, car.progress)) problems.push(`${at}: Distanz ${row.distance} gegen ${car.progress}`);
    if (row.laps !== car.laps || row.stops !== car.stops || row.stint !== car.stints.length) problems.push(`${at}: Runden, Stopps oder Stint weichen ab`);
    if ((row.status === 'ziel') !== (car.endReason === 'zeit')) problems.push(`${at}: Status ${row.status} gegen ${car.endReason}`);
    if (Math.abs(row.gap - (rows[0].at - row.at)) > 1e-9) problems.push(`${at}: Abstand stimmt nicht`);
    if (row.overtakes !== (car.overtakes ?? 0) || row.overtaken !== (car.overtaken ?? 0) || row.contacts !== (car.contacts ?? 0)) {
      problems.push(`${at}: Überholt oder Kontakte weichen vom Auto ab`);
    }
    passes += row.overtakes;
    passed += row.overtaken;
  }
  if (passes !== passed) problems.push(`${where}: ${passes}× überholt, aber ${passed}× überholt worden`);
  race.entries.forEach((entry, i) => {
    const driven = bars[i].stints.reduce((sum, s) => sum + (s.end - s.start), 0);
    if (Math.abs(driven + entry.car.pitTime - entry.car.time) > 1) problems.push(`${where}, ${entry.team.id}: Stints ${driven.toFixed(0)} s + Box ${entry.car.pitTime.toFixed(0)} s passen nicht zur Zeit ${entry.car.time.toFixed(0)} s`);
    if (bars[i].stops.length !== entry.car.stops) problems.push(`${where}, ${entry.team.id}: Stopps im Diagramm ungleich Stopps des Autos`);
  });
  return rows;
}

/**
 * Counts passes and touches again, from where the cars are after each step, without the
 * counters of the simulation: a pass is a change of order on track between two cars less than
 * 50 m apart (one more than 5 m ahead), a touch begins when two cars that drove in this step
 * are 3 m apart or closer (contacts push them to exactly that) and ends once they are more
 * than 3.5 m apart. A car may meet another and retire from the damage in the same step.
 */
function createRecount(cars, lap) {
  const n = cars.length;
  const side = new Int8Array(n * n), touch = new Uint8Array(n * n);
  const passes = new Array(n).fill(0), passed = new Array(n).fill(0), touches = new Array(n).fill(0);
  const onTrack = (car) => car.alive && !car.pit;
  const drove = new Uint8Array(n); // on track at the start of the step
  return {
    passes, passed, touches,
    /** Before each step. */
    begin() { cars.forEach((car, i) => { drove[i] = onTrack(car) ? 1 : 0; }); },
    /** After each step. */
    step() {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const a = cars[i], b = cars[j], k = i * n + j;
          // passes: both on track now
          if (!onTrack(a) || !onTrack(b)) side[k] = 0;
          else {
            let d = (a.progress - b.progress) % lap;
            if (d > lap / 2) d -= lap; else if (d < -lap / 2) d += lap;
            if (Math.abs(d) >= 50) side[k] = 0;
            else if (Math.abs(d) > 5) {
              const now = Math.sign(d);
              if (side[k] === -now) { if (now > 0) { passes[i]++; passed[j]++; } else { passes[j]++; passed[i]++; } }
              side[k] = now;
            }
          }
          // touches: both drove in this step; a car that just pitted stands at the line
          if (!drove[i] || !drove[j] || a.pit || b.pit) continue;
          const gap = Math.hypot(a.state.x - b.state.x, a.state.y - b.state.y);
          if (gap <= 3 + 1e-6) { if (!touch[k]) { touches[i]++; touches[j]++; } touch[k] = 1; }
          else if (gap > 3.5) touch[k] = 0;
        }
      }
    },
  };
}

const mean = (list) => (list.length ? list.reduce((s, v) => s + v, 0) / list.length : NaN);

/**
 * The comparison rule for the pit radio: pit when the fuel lasts fewer than 1.5 laps, or with
 * more than 60 % damage or more than 100 % tyre wear; then fill up, new tyres past 50 % wear.
 * It takes over only the pit call, right after the net has decided; the net's pace stays.
 */
function rulePit(car) {
  const perLap = car.fuelPerLap > 0 ? car.fuelPerLap : car.rules.endurance.tank / 3;
  return { box: car.cond.fuel < 1.5 * perLap || car.cond.damage > 0.6 || car.cond.wear > 1.0, fuelTarget: 1, tyres: car.cond.wear > 0.5 };
}

/** A ghost race in which the rule makes every pit call. */
function ruleRace(track, entries) {
  const race = createRace(track, entries, RACE_SECONDS);
  const seen = race.entries.map(() => 0);
  while (!race.done) {
    stepRace(race);
    race.entries.forEach((entry, i) => {
      if (entry.car.decisions === seen[i]) return;
      seen[i] = entry.car.decisions;
      Object.assign(entry.car.decision, rulePit(entry.car));
    });
  }
  return race;
}

if (process.send) {
  process.on('message', ({ seed, gens, save, load }) => {
    const t0 = Date.now();
    let league = null;
    if (load) league = restoreLeague(JSON.parse(fs.readFileSync(path.join(load, `liga-${seed}.json`), 'utf8')));
    if (!league) {
      const fahren = createTrainer({ seed });
      while (fahren.gen < FAHREN_GENS) runGeneration(fahren);
      league = createLeague({
        seed, freezeDriverGens: FREEZE_DRIVER_GENS,
        driver: { genome: fahren.proven?.genome ?? fahren.champion, sizes: fahren.sizes, difficulty: fahren.difficulty },
      });
    }
    const l0 = Date.now(), g0 = league.gen;
    while (league.gen < gens) runLeagueGeneration(league);
    const perGen = league.gen > g0 ? (Date.now() - l0) / 1000 / (league.gen - g0) : null;
    if (save) { fs.mkdirSync(save, { recursive: true }); fs.writeFileSync(path.join(save, `liga-${seed}.json`), JSON.stringify(serializeLeague(league))); }
    // As on the page: each team picks its race car in a qualifying, driven alone.
    const qualiTracks = QUALI_TRACKS.map((i) => validationTracks()[i]);
    const entries = league.teams.map(({ team, trainer }) => {
      const base = { sizes: trainer.sizes, rules: trainer.rules, spec: trainer.spec };
      return { team, genome: qualify(raceCandidates(trainer), base, qualiTracks, RACE_SECONDS).genome, ...base };
    });
    const teams = Object.fromEntries(TEAMS.map((t) => [t.id, {
      finished: 0, wins: 0, distance: 0, ghost: 0, rule: 0, ghostStops: 0, ghostLaps: 0, dry: 0, overtakes: 0, overtaken: 0, contacts: 0, stops: 0, reasons: {},
    }]));
    let allFinished = 0;
    const passesPerRace = [], impacts = [], problems = [];
    RACE_TRACKS.forEach((index, r) => {
      const track = validationTracks()[index];
      const race = createRace(track, entries, RACE_SECONDS, { traffic: true, grid: gridFor(seed, r, entries.length) });
      race.worlds[0].traffic.impacts = impacts;
      const recount = createRecount(race.entries.map((e) => e.car), track.length);
      while (!race.done) { recount.begin(); stepRace(race); recount.step(); }
      const rows = check(race, `Strecke ${index}`, problems);
      race.entries.forEach((entry, i) => {
        const car = entry.car, where = `Strecke ${index}, ${entry.team.id}`;
        if (recount.passes[i] !== car.overtakes || recount.passed[i] !== car.overtaken) problems.push(`${where}: nachgezählt ${recount.passes[i]}/${recount.passed[i]} Überholt/überholt worden, Simulation ${car.overtakes}/${car.overtaken}`);
        if (recount.touches[i] !== car.contacts) problems.push(`${where}: nachgezählt ${recount.touches[i]} Berührungen, Simulation ${car.contacts}`);
      });
      const ghost = createRace(track, entries, RACE_SECONDS);
      runRace(ghost);
      const ghostRows = check(ghost, `Strecke ${index} (Geister)`, problems);
      if (rows.every((row) => row.status === 'ziel')) allFinished++;
      passesPerRace.push(rows.reduce((s, row) => s + row.overtakes, 0));
      for (const row of rows) {
        const s = teams[row.team.id];
        if (row.status === 'ziel') s.finished++;
        else s.reasons[row.status] = (s.reasons[row.status] ?? 0) + 1;
        if (row.position === 1) s.wins++;
        s.distance += row.distance;
        s.overtakes += row.overtakes;
        s.overtaken += row.overtaken;
        s.contacts += row.contacts;
        s.stops += row.stops;
      }
      for (const row of ghostRows) {
        const s = teams[row.team.id];
        s.ghost += row.distance;
        s.ghostStops += row.stops;
        s.ghostLaps += row.laps;
        if (row.status === 'sprit') s.dry++;
      }
      for (const row of rows) if (row.status === 'sprit') teams[row.team.id].dry++;
      for (const row of standings(ruleRace(track, entries))) teams[row.team.id].rule += row.distance;
    });
    const n = RACE_TRACKS.length;
    for (const s of Object.values(teams)) for (const key of ['distance', 'ghost', 'rule', 'overtakes', 'overtaken', 'contacts', 'stops']) s[key] /= n;
    // contacts per car and race in the league: the first five generations against the last five
    const trend = Object.fromEntries(league.teams.map(({ team, trainer }) => {
      const values = trainer.history.map((h) => h.contactsMean).filter((v) => Number.isFinite(v));
      return [team.id, { first: mean(values.slice(0, 5)), last: mean(values.slice(-5)), gens: values.length }];
    }));
    impacts.sort((a, b) => a - b);
    const hits = {
      count: impacts.length,
      median: impacts.length ? impacts[impacts.length >> 1] : null,
      max: impacts.length ? impacts[impacts.length - 1] : null,
      hard: impacts.filter((v) => v >= HARD).length,
    };
    process.send({ seed, teams, allFinished, passesPerRace, hits, trend, problems, perGen, difficulty: league.difficulty, seconds: (Date.now() - t0) / 1000 });
    process.exit(0);
  });
} else {
  const seeds = arg('seeds', 3), gens = arg('gens', 60), first = arg('first', 4);
  const queue = Array.from({ length: seeds }, (_, i) => first + i);
  const results = [];
  const workers = Math.max(1, Math.min(os.availableParallelism?.() ?? 2, seeds));
  await new Promise((resolve) => {
    let running = 0;
    const launch = () => {
      if (!queue.length) { if (!running) resolve(); return; }
      const seed = queue.shift();
      running++;
      const child = fork(fileURLToPath(import.meta.url));
      child.on('message', (r) => results.push(r));
      child.on('exit', () => { running--; launch(); });
      child.send({ seed, gens, save: text('save'), load: text('load') });
    };
    for (let i = 0; i < workers; i++) launch();
  });
  results.sort((a, b) => a.seed - b.seed);
  const f = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '-');
  console.log(`Nachweis Verkehr: Liga über ${gens} Generationen in gemischten Gruppen zu 8, aufbauend auf ${FAHREN_GENS} Generationen "Fahren lernen" (bester Fahrer, ${FREEZE_DRIVER_GENS} Generationen eingefroren)`);
  console.log(`Danach ${RACE_TRACKS.length} Rennen je Startwert mit Verkehr auf Kontrollstrecken, ${RACE_SECONDS} s, Startaufstellung gelost; dieselben Autos zum Vergleich als Geisterrennen.`);
  console.log('Jedes Team wählt sein Auto in einem Qualifying auf zwei anderen Kontrollstrecken (Einzelfahrten). Werte je Rennen.\n');
  console.log('Seed | Team      | im Ziel | Siege | Distanz  | als Geist | Kosten | Regel    | St/Rd | leer | Überholt | überholt worden | Kontakte | Stopps | Liga-Kontakte Gen 1-5 → letzte 5 | Ausfälle');
  console.log('-----|-----------|---------|-------|----------|-----------|--------|----------|-------|------|----------|-----------------|----------|--------|----------------------------------|---------');
  let passed = 0, problems = 0;
  const allPasses = [];
  const byTeam = Object.fromEntries(TEAMS.map((t) => [t.id, { ghost: 0, rule: 0, dry: 0, stops: 0, laps: 0 }]));
  for (const r of results) {
    for (const team of TEAMS) {
      const t = r.teams[team.id];
      const trend = r.trend[team.id];
      const reasons = Object.entries(t.reasons).map(([k, v]) => `${v}× ${k}`).join(', ') || '-';
      const cost = t.ghost > 0 ? `${Math.round((1 - t.distance / t.ghost) * 100)} %` : '-';
      console.log([
        String(r.seed).padStart(4), team.name.padEnd(9), `${t.finished}/${RACE_TRACKS.length}`.padEnd(7), String(t.wins).padEnd(5),
        `${Math.round(t.distance)} m`.padEnd(8), `${Math.round(t.ghost)} m`.padEnd(9), cost.padEnd(6),
        `${Math.round(t.rule)} m`.padEnd(8), f(t.ghostStops / Math.max(1, t.ghostLaps), 2).padEnd(5), String(t.dry).padEnd(4),
        f(t.overtakes).padEnd(8), f(t.overtaken).padEnd(15), f(t.contacts).padEnd(8), f(t.stops).padEnd(6),
        `${f(trend.first)} → ${f(trend.last)}`.padEnd(32), reasons,
      ].join(' | '));
      const b = byTeam[team.id];
      b.ghost += t.ghost; b.rule += t.rule; b.dry += t.dry; b.stops += t.ghostStops; b.laps += t.ghostLaps;
    }
    const h = r.hits;
    console.log(`     | Alle vier im Ziel: ${r.allFinished} von ${RACE_TRACKS.length} · Überholmanöver je Rennen: ${r.passesPerRace.join(', ')} · Schwierigkeit ${r.difficulty}`);
    console.log(`     | Berührungen: ${h.count}, Annäherung Median ${f(h.median)} m/s, höchste ${f(h.max)} m/s, ${h.hard} mit ${HARD} m/s oder mehr`);
    console.log(`     | Rechenzeit ${r.seconds.toFixed(0)} s${r.perGen === null ? '' : `, davon ${r.perGen.toFixed(1)} s je Liga-Generation`}`);
    if (r.allFinished >= 1) passed++;
    allPasses.push(...r.passesPerRace);
    problems += r.problems.length;
    for (const p of r.problems) console.log(`     ! ${p}`);
  }
  const passMean = mean(allPasses);
  console.log('\nBoxenfunk gegen die Regel „Box unter 1,5 Runden Sprit“ (Geisterrennen, dieselben Autos, dasselbe Tempo; Mittel aller Startwerte):');
  let behind = 0;
  for (const team of TEAMS) {
    const b = byTeam[team.id];
    const diff = b.rule > 0 ? (b.ghost / b.rule - 1) * 100 : NaN;
    if (!(b.ghost >= b.rule)) behind++;
    console.log(`  ${team.name.padEnd(9)} Netz ${Math.round(b.ghost / results.length)} m, Regel ${Math.round(b.rule / results.length)} m (${diff >= 0 ? '+' : ''}${f(diff)} %) · ${f(b.stops / Math.max(1, b.laps), 2)} Stopps je Runde · ${b.dry}× leerer Tank (Verkehr und Geister)`);
  }
  console.log(`Teams mindestens so weit wie die Regel: ${TEAMS.length - behind} von ${TEAMS.length} (berichtet, nicht gefordert; siehe docs/boxenfunk-nachweis.md).`);
  console.log(`\nSelbstprüfung von Rangliste, Zählern und Stints gegen die Simulation: ${problems === 0 ? 'ohne Abweichung' : `${problems} Abweichung(en)`}.`);
  console.log(`Überholmanöver im Mittel aller ${allPasses.length} Rennen: ${f(passMean, 2)} je Rennen (gefordert: mindestens 1).`);
  console.log(`${passed} von ${seeds} Startwerten mit mindestens einem Rennen, in dem alle vier ins Ziel kamen.`);
  process.exit(passed === seeds && problems === 0 && passMean >= 1 ? 0 : 1);
}
