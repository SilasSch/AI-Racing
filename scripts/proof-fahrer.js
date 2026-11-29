// How good is the driver? Trains "Fahren lernen" for some generations per seed and drives
// the car with the best test result on 40 control tracks that neither training nor selection
// ever sees. Reports laps completed, lap speed, and the speed in % of a perfect driver on the
// centerline with the same car, also from a standing start (src/core/reference.js).
// usage: node scripts/proof-fahrer.js [--seeds 8] [--first 9] [--gens 150]
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { createTrainer, runGeneration, validationTracks } from '../src/core/trainer.js';
import { createWorld, runToEnd } from '../src/core/world.js';
import { idealStandingLap } from '../src/core/reference.js';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? Number(process.argv[i + 1]) : fallback;
};
// 40 control tracks spread over all difficulties (indices 0 to 97 of the 100)
const control = () => validationTracks().filter((_, k) => k % 3 !== 2).filter((_, i) => i % 5 !== 2 && i % 5 !== 4).slice(0, 40);

if (process.send) {
  process.on('message', ({ seed, gens }) => {
    const t0 = Date.now();
    const t = createTrainer({ seed });
    while (t.gen < gens) runGeneration(t);
    const genome = t.proven?.genome ?? t.champion;
    let laps = 0, speed = 0, ideal = 0, score = 0;
    for (const track of control()) {
      const w = createWorld(track, t.rules, t.spec, t.sizes, [genome], { untilLap: true });
      runToEnd(w);
      const car = w.cars[0];
      if (car.endReason !== 'runde') continue;
      const v = track.length / car.time;
      laps++;
      speed += v;
      ideal += track.length / idealStandingLap(track, t.spec); // like the learned car: from a standstill
      score += v;
    }
    process.send({ seed, laps, kmh: laps ? (speed / laps) * 3.6 : 0, share: laps ? speed / ideal : 0, score: (score / 40) * 3.6, gen: t.proven?.gen ?? t.gen, seconds: (Date.now() - t0) / 1000 });
    process.exit(0);
  });
} else {
  const seeds = arg('seeds', 8), first = arg('first', 9), gens = arg('gens', 150);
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
      child.send({ seed, gens });
    };
    for (let i = 0; i < workers; i++) launch();
  });
  results.sort((a, b) => a.seed - b.seed);
  console.log(`Fahrerqualität nach ${gens} Generationen "Fahren lernen", Auto mit dem besten Testergebnis, 40 Kontrollstrecken\n`);
  console.log('Seed | Runden geschafft | Rundentempo | % des perfekten Fahrers | Wertung (Unfall = 0) | aus Generation | Rechenzeit');
  console.log('-----|------------------|-------------|-------------------------|----------------------|----------------|-----------');
  for (const r of results) {
    console.log(`${String(r.seed).padStart(4)} | ${`${r.laps}/40`.padEnd(16)} | ${`${Math.round(r.kmh)} km/h`.padEnd(11)} | ${`${Math.round(r.share * 100)} %`.padEnd(23)} | ${String(Math.round(r.score)).padEnd(20)} | ${String(r.gen).padEnd(14)} | ${r.seconds.toFixed(0)} s`);
  }
  const mean = (k) => results.reduce((s, r) => s + r[k], 0) / results.length;
  console.log(`\nMittel: ${Math.round(mean('laps') * 10) / 10}/40 Runden, ${Math.round(mean('kmh'))} km/h, ${Math.round(mean('share') * 100)} % des perfekten Fahrers, Wertung ${Math.round(mean('score'))}.`);
}
