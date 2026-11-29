// The driver upgrade: a time-to-wall input, a crash penalty in the fitness,
// migration of states saved before, and a reference for how fast a perfect driver would be.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RULES_FAHREN, RULES_AUSDAUER } from '../src/core/rules.js';
import { sense } from '../src/core/sensors.js';
import { buildTrack } from '../src/core/track.js';
import { CAR, createCar } from '../src/core/car.js';
import { createWorld, runToEnd } from '../src/core/world.js';
import { generateTrack } from '../src/core/generator.js';
import { forward, createScratch, genomeLength } from '../src/core/net.js';
import { createRng } from '../src/core/rng.js';
import { createTrainer, runGeneration, beginGeneration, serialize, restoreTrainer, runFitness, trainingTrackSeed, testTracks } from '../src/core/trainer.js';
import { idealProfile, idealLapSpeed, idealTimedDistance, idealStandingLap, testReference } from '../src/core/reference.js';
import { TEAMS, teamRules } from '../src/core/teams.js';
import { kreis, near } from './helpers.js';

const circle = buildTrack(kreis(100, 24), 8);

test('Fahrer sieht jetzt auch die Zeit bis zur Wand voraus', () => {
  assert.equal(RULES_FAHREN.channels.length, 13);
  assert.equal(RULES_FAHREN.channels[12].type, 'ttc');
  assert.deepEqual(RULES_AUSDAUER.channels.slice(0, 13), RULES_FAHREN.channels);
  assert.deepEqual(RULES_AUSDAUER.channels.slice(13).map((c) => c.type), ['grip', 'fuel', 'pace']);
});

test('ttc: Abstand zur Wand voraus geteilt durch Tempo, bis 4 s, als Anteil', () => {
  const out = new Float32Array(13);
  const car = createCar({ x: 100, y: 0, heading: 0 }); // looking straight at the outer wall, 8 m away
  car.vx = 4;
  sense(circle, car, RULES_FAHREN, CAR, out);
  near(out[12], 8 / 4 / 4, 0.03);
  car.vx = 40;
  sense(circle, car, RULES_FAHREN, CAR, out);
  near(out[12], 8 / 40 / 4, 0.005);
  car.vx = 0; // standing: counts as 1 m/s, far from a crash
  sense(circle, car, RULES_FAHREN, CAR, out);
  assert.equal(out[12], 1);
});

test('Unfallstrafe: eine Fahrt, die an der Wand endet, zählt halb', () => {
  assert.equal(RULES_FAHREN.crashFactor, 0.5);
  assert.equal(runFitness({ progress: 800, endReason: 'zeit' }, RULES_FAHREN), 800);
  assert.equal(runFitness({ progress: 800, endReason: 'wand' }, RULES_FAHREN), 400);
  assert.equal(runFitness({ progress: 800, endReason: 'stillstand' }, RULES_FAHREN), 800);
  assert.equal(runFitness({ progress: -30, endReason: 'wand' }, RULES_FAHREN), 0);
  // endurance has no fatal walls; its retirements are judged by distance alone
  assert.equal(runFitness({ progress: 800, endReason: 'schaden' }, RULES_AUSDAUER), 800);
});

test('Auswahl nach Strafe, Anzeige nach echtem Tempo', () => {
  const t = createTrainer({ seed: 3, evo: { popSize: 12 } });
  const before = t.genomes.map((g) => Float32Array.from(g));
  const stats = runGeneration(t);
  const raw = new Array(12).fill(0), fit = new Array(12).fill(0);
  for (let k = 0; k < 3; k++) {
    const track = generateTrack(trainingTrackSeed(t.trackSeed, 0, k), 0);
    const w = createWorld(track, t.rules, t.spec, t.sizes, before, { seconds: 45 });
    runToEnd(w);
    w.cars.forEach((car, i) => { raw[i] += Math.max(0, car.progress); fit[i] += runFitness(car, t.rules); });
  }
  let best = 0;
  for (let i = 1; i < 12; i++) if (fit[i] > fit[best]) best = i;
  assert.deepEqual(Array.from(t.champion), Array.from(before[best]));
  near(stats.best * 45, raw[best] / 3, 1e-6);
  near(stats.mean * 45, raw.reduce((a, b) => a + b) / 12 / 3, 1e-6);
});

/** A trainer as it was saved before the time-to-wall input existed. */
function oldState(rules, extra = {}) {
  const channels = rules.channels.filter((c) => c.type !== 'ttc');
  const t = createTrainer({ seed: 5, rules: { ...rules, channels }, evo: { popSize: 6 }, ...extra });
  for (let i = 0; i < 5; i++) { // five generations: one test, so `proven` exists
    if (t.waiting) beginGeneration(t); // a lockstep trainer waits after each generation
    runGeneration(t);
  }
  return { t, data: JSON.parse(JSON.stringify(serialize(t))) };
}

function sameDriving(oldGenome, oldSizes, newGenome, newSizes, ttcAt = 12) {
  const rng = createRng(9);
  const a = new Float32Array(oldSizes[0]), b = new Float32Array(newSizes[0]);
  for (let k = 0; k < 25; k++) {
    for (let i = 0; i < a.length; i++) a[i] = rng.range(-1, 1);
    for (let i = 0, j = 0; i < b.length; i++) b[i] = i === ttcAt ? rng.range(0, 1) : a[j++];
    assert.deepEqual(Array.from(forward(newGenome, newSizes, b, createScratch(newSizes))), Array.from(forward(oldGenome, oldSizes, a, createScratch(oldSizes))));
  }
}

test('alter Stand aus "Fahren lernen" lädt, und seine Fahrer fahren wie vorher', () => {
  const { t, data } = oldState(RULES_FAHREN);
  assert.equal(data.sizes[0], 12);
  const r = restoreTrainer(data);
  assert.ok(r, 'alter Stand wird nicht geladen');
  assert.deepEqual(r.sizes, [13, 16, 16, 2]);
  assert.equal(r.genomes[0].length, genomeLength(r.sizes));
  sameDriving(t.genomes[3], t.sizes, r.genomes[3], r.sizes);
  sameDriving(t.champion, t.sizes, r.champion, r.sizes);
  sameDriving(t.proven.genome, t.sizes, r.proven.genome, r.sizes);
  assert.equal(r.gen, t.gen);
  runGeneration(r); // and it trains on
  assert.equal(r.gen, t.gen + 1);
});

test('alter Stand aus "Ausdauer" lädt: Fahrer bekommt den neuen Eingang, Boxenfunk bleibt', () => {
  const { t, data } = oldState(RULES_AUSDAUER);
  assert.equal(data.sizes[0], 15);
  const r = restoreTrainer(data);
  assert.ok(r);
  assert.deepEqual(r.sizes, [16, 16, 16, 2]);
  const oldDriver = genomeLength(t.sizes), newDriver = genomeLength(r.sizes);
  sameDriving(t.genomes[2].subarray(0, oldDriver), t.sizes, r.genomes[2].subarray(0, newDriver), r.sizes);
  assert.deepEqual(Array.from(r.genomes[2].subarray(newDriver)), Array.from(t.genomes[2].subarray(oldDriver)));
});

test('alter Liga-Stand eines Teams lädt mit den Team-Regeln', () => {
  const team = TEAMS[2];
  const { data } = oldState(teamRules(team), { spec: team.spec, hidden: team.hidden, lockstep: true });
  const r = restoreTrainer(data, { rules: teamRules(team) });
  assert.ok(r);
  assert.equal(r.sizes[0], 16);
});

test('Stände mit anderer Eingangszahl werden weiter abgelehnt', () => {
  const { data } = oldState(RULES_FAHREN);
  const shorter = { ...data, sizes: [11, 16, 16, 2] };
  assert.equal(restoreTrainer(shorter), null);
  const longer = { ...data, sizes: [14, 16, 16, 2] };
  assert.equal(restoreTrainer(longer), null);
});

test('Referenz: auf einem Kreis fährt der perfekte Fahrer am Haftungslimit', () => {
  const g = 9.81, limit = Math.sqrt(CAR.grip * g * 100);
  const v = idealProfile(circle, CAR);
  for (const x of v) near(x, limit, limit * 0.03);
  near(idealLapSpeed(circle, CAR), limit, limit * 0.03);
  const d = idealTimedDistance(circle, CAR, 45);
  assert.ok(d < limit * 45 && d > limit * 41, `distance ${d}`);
});

test('Referenz: mehr Haftung ist schneller, enge Strecken sind langsamer', () => {
  const easy = generateTrack(11, 0), hard = generateTrack(11, 1);
  assert.ok(idealLapSpeed(easy, CAR) > idealLapSpeed(hard, CAR));
  assert.ok(idealLapSpeed(hard, { ...CAR, grip: 1.6 }) > idealLapSpeed(hard, CAR));
  for (const x of idealProfile(hard, CAR)) assert.ok(x > 0 && x <= 80.01);
});

test('Referenz für die Teststrecken: gleiches Maß wie das Testergebnis, nur im Modus Fahren', () => {
  const t = createTrainer({ seed: 1, evo: { popSize: 4 } });
  const ref = testReference(t);
  const expected = testTracks().reduce((s, track) => s + idealTimedDistance(track, CAR, 45), 0) / 20 / 45;
  near(ref, expected, 1e-9);
  assert.equal(testReference(t), ref); // cached
  assert.equal(testReference(createTrainer({ seed: 1, rules: RULES_AUSDAUER, evo: { popSize: 4 } })), null);
});

test('restoreTrainer verändert die übergebenen Daten nicht: zweimal laden geht', () => {
  const { data } = oldState(RULES_FAHREN);
  const sizes = [...data.sizes];
  assert.ok(restoreTrainer(data));
  assert.deepEqual(data.sizes, sizes);
  assert.ok(restoreTrainer(data));
});

test('stehender Start: eine Runde des perfekten Fahrers dauert länger als eine fliegende', () => {
  const g = 9.81, limit = Math.sqrt(CAR.grip * g * 100);
  const flying = circle.length / limit;
  const standing = idealStandingLap(circle, CAR);
  assert.ok(standing > flying && standing < flying + 4, `${standing} gegen ${flying}`);
  near(idealTimedDistance(circle, CAR, standing), circle.length, 0.5);
});
