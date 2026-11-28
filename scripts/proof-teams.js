// Stage 3 proof. For each seed: 60 generations of "fahren", then a league of four teams from
// its best driver (frozen-driver phase as on the page), then six races on control tracks.
// Passed when in at least one race all four teams reach the finish, and the standings and
// stints agree with the simulation. Whether the teams end up with different strategies is
// the experiment; the table reports it as it comes out.
// usage: node scripts/proof-teams.js [--seeds 3] [--gens 60] [--first 1] [--save DIR] [--load DIR]
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { createTrainer, runGeneration, validationTracks, FREEZE_DRIVER_GENS } from '../src/core/trainer.js';
import fs from 'node:fs';
import path from 'node:path';
import { createLeague, runLeagueGeneration, serializeLeague, restoreLeague } from '../src/core/league.js';
import { createRace, runRace, standings, stintBars, qualify, raceCandidates } from '../src/core/race.js';
import { TEAMS } from '../src/core/teams.js';

const FAHREN_GENS = 60;
const RACE_TRACKS = [20, 35, 50, 65, 80, 95];
const RACE_SECONDS = 480;
const QUALI_TRACKS = [5, 57]; // control tracks no race below uses
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? Number(process.argv[i + 1]) : fallback;
};
// --save DIR writes each trained league there; --load DIR races saved leagues instead of training
const text = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : null;
};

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
    while (league.gen < gens) runLeagueGeneration(league);
    if (save) { fs.mkdirSync(save, { recursive: true }); fs.writeFileSync(path.join(save, `liga-${seed}.json`), JSON.stringify(serializeLeague(league))); }
    // As on the page: each team picks its race car in a qualifying on tracks of its own.
    const qualiTracks = QUALI_TRACKS.map((i) => validationTracks()[i]);
    const entries = league.teams.map(({ team, trainer }) => {
      const base = { sizes: trainer.sizes, rules: trainer.rules, spec: trainer.spec };
      return { team, genome: qualify(raceCandidates(trainer), base, qualiTracks, RACE_SECONDS).genome, ...base };
    });
    const teams = Object.fromEntries(TEAMS.map((t) => [t.id, { finished: 0, distance: 0, stops: 0, stint: 0, stints: 0, pace: 0, wins: 0, reasons: {} }]));
    let allFinished = 0;
    const problems = [];
    for (const index of RACE_TRACKS) {
      const race = createRace(validationTracks()[index], entries, RACE_SECONDS);
      runRace(race);
      const rows = standings(race);
      const bars = stintBars(race);
      // self-check: the table must follow the simulation
      for (let i = 1; i < rows.length; i++) {
        const a = rows[i - 1], b = rows[i];
        if (a.retired === b.retired && a.distance < b.distance) problems.push(`Strecke ${index}: Platz ${a.position} hinter Platz ${b.position} in der Distanz`);
        if (a.retired && !b.retired) problems.push(`Strecke ${index}: Ausgefallener vor Fahrendem`);
      }
      // every row must say what its car says
      for (const row of rows) {
        const car = race.entries[row.index].car;
        const where = `Strecke ${index}, ${row.team.id}`;
        if (row.team !== race.entries[row.index].team) problems.push(`${where}: Zeile gehört zu einem anderen Team`);
        if (row.distance !== Math.max(0, car.progress)) problems.push(`${where}: Distanz ${row.distance} gegen ${car.progress}`);
        if (row.laps !== car.laps || row.stops !== car.stops || row.stint !== car.stints.length) problems.push(`${where}: Runden, Stopps oder Stint weichen ab`);
        if ((row.status === 'ziel') !== (car.endReason === 'zeit')) problems.push(`${where}: Status ${row.status} gegen ${car.endReason}`);
        if (Math.abs(row.gap - (rows[0].distance - row.distance)) > 1e-9) problems.push(`${where}: Abstand stimmt nicht`);
      }
      race.entries.forEach((entry, i) => {
        const driven = bars[i].stints.reduce((sum, s) => sum + (s.end - s.start), 0);
        if (Math.abs(driven + entry.car.pitTime - entry.car.time) > 1) problems.push(`Strecke ${index}, ${entry.team.id}: Stints ${driven.toFixed(0)} s + Box ${entry.car.pitTime.toFixed(0)} s passen nicht zur Zeit ${entry.car.time.toFixed(0)} s`);
        if (bars[i].stops.length !== entry.car.stops) problems.push(`Strecke ${index}, ${entry.team.id}: Stopps im Diagramm ungleich Stopps des Autos`);
      });
      if (rows.every((r) => r.status === 'ziel')) allFinished++;
      for (const row of rows) {
        const s = teams[row.team.id];
        if (row.status === 'ziel') s.finished++;
        else s.reasons[row.status] = (s.reasons[row.status] ?? 0) + 1;
        if (row.position === 1) s.wins++;
        s.distance += row.distance;
        s.stops += row.stops;
        const bar = bars[row.index];
        for (const st of bar.stints.slice(0, -1)) { s.stint += st.end - st.start; s.stints++; } // completed stints only
        s.pace += race.entries[row.index].car.cond.pace;
      }
    }
    const n = RACE_TRACKS.length;
    for (const s of Object.values(teams)) {
      s.distance /= n; s.stops /= n; s.pace /= n;
      s.stint = s.stints ? s.stint / s.stints : null;
    }
    const lastStops = Object.fromEntries(league.teams.map(({ team, trainer }) => [team.id, trainer.history.at(-1).stops]));
    process.send({ seed, teams, allFinished, problems, lastStops, difficulty: league.difficulty, seconds: (Date.now() - t0) / 1000 });
    process.exit(0);
  });
} else {
  const seeds = arg('seeds', 3), gens = arg('gens', 60), first = arg('first', 1);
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
  console.log(`Nachweis Teams: Liga über ${gens} Generationen, aufbauend auf ${FAHREN_GENS} Generationen "Fahren lernen" (bester Fahrer, ${FREEZE_DRIVER_GENS} Generationen eingefroren)`);
  console.log(`Danach ${RACE_TRACKS.length} Geisterrennen je Startwert auf Kontrollstrecken, ${RACE_SECONDS} s. Jedes Team wählt sein Auto in einem Qualifying auf zwei anderen Kontrollstrecken.\n`);
  console.log('Seed | Team      | im Ziel | Siege | Distanz  | % des Besten | Stopps | Stint   | Tempo am Ende | Ausfälle');
  console.log('-----|-----------|---------|-------|----------|--------------|--------|---------|---------------|---------');
  let passed = 0, problems = 0, hopeless = [];
  for (const r of results) {
    const best = Math.max(...Object.values(r.teams).map((t) => t.distance));
    for (const team of TEAMS) {
      const t = r.teams[team.id];
      const share = t.distance / best;
      if (share < 0.7) hopeless.push(`${team.name} (Seed ${r.seed}: ${Math.round(share * 100)} %)`);
      const reasons = Object.entries(t.reasons).map(([k, v]) => `${v}× ${k}`).join(', ') || '-';
      console.log([
        String(r.seed).padStart(4), team.name.padEnd(9), `${t.finished}/${RACE_TRACKS.length}`.padEnd(7), String(t.wins).padEnd(5),
        `${Math.round(t.distance)} m`.padEnd(8), `${Math.round(share * 100)} %`.padEnd(12), t.stops.toFixed(1).padEnd(6),
        (t.stint === null ? '-' : `${Math.round(t.stint)} s`).padEnd(7), `${Math.round(t.pace * 100)} %`.padEnd(13), reasons,
      ].join(' | '));
    }
    console.log(`     | Rennen, in denen alle vier ins Ziel kamen: ${r.allFinished} von ${RACE_TRACKS.length} · Schwierigkeit ${r.difficulty} · ${r.seconds.toFixed(0)} s Rechenzeit`);
    if (r.allFinished >= 1) passed++;
    problems += r.problems.length;
    for (const p of r.problems) console.log(`     ! ${p}`);
  }
  console.log(`\nSelbstprüfung von Rangliste und Stints gegen die Simulation: ${problems === 0 ? 'ohne Abweichung' : `${problems} Abweichung(en)`}.`);
  console.log(hopeless.length ? `Chancenlos (unter 70 % des Besten): ${hopeless.join(', ')}.` : 'Kein Team liegt unter 70 % des Besten.');
  console.log(`${passed} von ${seeds} Startwerten bestanden (alle vier Teams in mindestens einem Rennen im Ziel).`);
  process.exit(passed === seeds && problems === 0 ? 0 : 1);
}
