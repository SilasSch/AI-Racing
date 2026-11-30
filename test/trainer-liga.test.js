import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrainer, advance, runGeneration, beginGeneration, serialize, restoreTrainer, widenDriver } from '../src/core/trainer.js';
import { RULES_AUSDAUER } from '../src/core/rules.js';
import { ENDURANCE } from '../src/core/endurance.js';
import { genomeLength, forward, createScratch, randomGenome } from '../src/core/net.js';
import { createRng } from '../src/core/rng.js';

const make = (extra = {}) => createTrainer({ seed: 1, rules: RULES_AUSDAUER, evo: { popSize: 6 }, ...extra });
const bytes = (g) => Array.from(new Uint8Array(g.buffer, g.byteOffset, g.byteLength));
const trackKey = (t) => `${t.world.track.n}:${t.world.track.xs[5]}:${t.world.track.halfWidth}:${t.raceSeconds}`;

test('trackSeed: gleiche Strecken und Rennlängen bei verschiedenem seed', () => {
  const a = make({ seed: 11, trackSeed: 99 }), b = make({ seed: 22, trackSeed: 99 }), c = make({ seed: 11, trackSeed: 98 });
  assert.equal(a.trackSeed, 99);
  assert.equal(trackKey(a), trackKey(b));
  assert.notEqual(trackKey(a), trackKey(c));
  assert.notDeepEqual(bytes(a.genomes[0]), bytes(b.genomes[0])); // evolution still follows seed
  runGeneration(a); runGeneration(b);
  assert.equal(trackKey(a), trackKey(b));
  assert.equal(a.history[0].seconds, b.history[0].seconds);
});

test('ohne trackSeed gilt seed', () => {
  const t = make({ seed: 5 });
  assert.equal(t.trackSeed, 5);
  assert.equal(trackKey(t), trackKey(make({ seed: 77, trackSeed: 5 })));
});

test('lockstep: nach der Generation wartet der Trainer, advance tut nichts, Schwierigkeit bleibt', () => {
  const t = make({ lockstep: true, drivers: undefined });
  assert.equal(t.waiting, false);
  while (!advance(t, 5000)) { /* run */ }
  assert.equal(t.gen, 1);
  assert.equal(t.waiting, true);
  const steps = t.world.steps;
  assert.equal(advance(t, 1000), false);
  assert.equal(t.world.steps, steps);
  assert.equal(t.gen, 1);
  // difficulty is not the trainer's business in lockstep
  for (let i = 0; i < 4; i++) { beginGeneration(t); runGeneration(t); }
  assert.equal(t.difficulty, 0);
});

test('beginGeneration setzt die Schwierigkeit und startet darauf die nächste Generation', () => {
  const t = make({ lockstep: true });
  runGeneration(t);
  beginGeneration(t, 0.7);
  assert.equal(t.waiting, false);
  assert.equal(t.difficulty, 0.7);
  assert.equal(t.world.steps, 0);
  assert.ok(Math.abs(t.world.track.halfWidth - (9 + (5.5 - 9) * 0.7)) < 1e-6);
  assert.equal(runGeneration(t).difficulty, 0.7);
  beginGeneration(t, 5);
  assert.equal(t.difficulty, 1);
  beginGeneration(t, NaN);
  assert.equal(t.difficulty, 1);
});

test('lockstep-Stand übersteht Speichern und Laden, auch im Wartezustand', () => {
  const t = make({ lockstep: true, trackSeed: 42 });
  runGeneration(t);
  const r = restoreTrainer(JSON.parse(JSON.stringify(serialize(t))));
  assert.equal(r.lockstep, true);
  assert.equal(r.waiting, true);
  assert.equal(r.trackSeed, 42);
  assert.equal(advance(r, 100), false);
  beginGeneration(t, 0.2); beginGeneration(r, 0.2);
  runGeneration(t); runGeneration(r);
  assert.deepEqual(r.history, t.history);
  assert.deepEqual(bytes(r.champion), bytes(t.champion));
});

test('alte Stände ohne die neuen Felder: trackSeed = seed, kein lockstep', () => {
  const saved = JSON.parse(JSON.stringify(serialize(make({ seed: 9 }))));
  delete saved.trackSeed; delete saved.lockstep; delete saved.waiting;
  const r = restoreTrainer(saved);
  assert.equal(r.trackSeed, 9);
  assert.equal(r.lockstep, false);
  assert.equal(r.waiting, false);
});

test('restoreTrainer mit Regelsatz von außen; falsche id wird abgelehnt', () => {
  const own = { ...RULES_AUSDAUER, endurance: { ...ENDURANCE, tank: 70 } };
  const t = make({ rules: own });
  const saved = JSON.parse(JSON.stringify(serialize(t)));
  assert.equal(restoreTrainer(saved).rules, RULES_AUSDAUER);
  const r = restoreTrainer(saved, { rules: own });
  assert.equal(r.rules, own);
  assert.equal(r.world.cars[0].cond.fuel, 70);
  assert.equal(restoreTrainer(saved, { rules: { ...own, id: 'fahren' } }), null);
});

test('widenDriver: breitere und mehr Eingaben, rechnet exakt wie das Original', () => {
  const from = [12, 16, 16, 2], to = [15, 32, 32, 2];
  const rng = createRng(8);
  const g = randomGenome(from, rng);
  for (let i = 0; i < g.length; i++) g[i] += rng.normal() * 0.2; // non-zero biases too
  const big = widenDriver(g, from, to);
  assert.equal(big.length, genomeLength(to));
  const a = new Float32Array(12), b = new Float32Array(15);
  for (let k = 0; k < 30; k++) {
    for (let i = 0; i < 12; i++) a[i] = b[i] = rng.range(-1, 1);
    for (let i = 12; i < 15; i++) b[i] = rng.range(-1, 1);
    assert.deepEqual(Array.from(forward(big, to, b, createScratch(to))), Array.from(forward(g, from, a, createScratch(from))));
  }
  assert.deepEqual(bytes(widenDriver(g, from, from)), bytes(g));
});

test('widenDriver lehnt schmalere Schichten, andere Tiefe, andere Ausgaben und kaputte Genome ab', () => {
  const g = new Float32Array(genomeLength([12, 16, 16, 2]));
  assert.equal(widenDriver(g, [12, 16, 16, 2], [15, 8, 16, 2]), null);
  assert.equal(widenDriver(g, [12, 16, 16, 2], [15, 32, 2]), null);
  assert.equal(widenDriver(g, [12, 16, 16, 2], [15, 32, 32, 3]), null);
  assert.equal(widenDriver(g.slice(3), [12, 16, 16, 2], [15, 32, 32, 2]), null);
  assert.equal(widenDriver(Float32Array.from(g, () => NaN), [12, 16, 16, 2], [15, 32, 32, 2]), null);
  assert.equal(widenDriver(null, [12, 16, 16, 2], [15, 32, 32, 2]), null);
});

test('createTrainer mit drivers und größerem hidden startet aus dem verbreiterten Fahrer', () => {
  const driver = randomGenome([13, 16, 16, 2], createRng(3));
  const t = make({ hidden: [32, 32], drivers: { genomes: [driver], sizes: [13, 16, 16, 2], difficulty: 0.3 } });
  assert.deepEqual(t.sizes, [16, 32, 32, 2]);
  const expected = widenDriver(driver, [13, 16, 16, 2], [16, 32, 32, 2]);
  assert.deepEqual(bytes(t.genomes[0].subarray(0, expected.length)), bytes(expected));
  assert.equal(make({ hidden: [8, 8], drivers: { genomes: [driver], sizes: [13, 16, 16, 2], difficulty: 0.3 } }), null);
});

test('testOffset verschiebt, in welcher Generation getestet wird', () => {
  const t = make({ testOffset: 3 });
  assert.equal(t.testOffset, 3);
  for (let i = 0; i < 7; i++) runGeneration(t);
  assert.deepEqual(t.tests.map((x) => x.gen), [2, 7]);
  const r = restoreTrainer(JSON.parse(JSON.stringify(serialize(t))));
  assert.equal(r.testOffset, 3);
  const old = JSON.parse(JSON.stringify(serialize(t))); delete old.testOffset;
  assert.equal(restoreTrainer(old).testOffset, 0);
  assert.equal(make().testOffset, 0);
});
