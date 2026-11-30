import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, createTrafficWorld, gridPose, stepWorld, runToEnd } from '../src/core/world.js';
import { RULES_AUSDAUER, RULES_FAHREN } from '../src/core/rules.js';
import { ENDURANCE } from '../src/core/endurance.js';
import { STRATEGY_SIZES } from '../src/core/strategy.js';
import { buildTrack, wallDistance } from '../src/core/track.js';
import { CAR } from '../src/core/car.js';
import { genomeLength, randomGenome } from '../src/core/net.js';
import { createRng } from '../src/core/rng.js';
import { kreis, near } from './helpers.js';

const big = buildTrack(kreis(300, 40), 8);

function genome(sizes, rng) {
  const g = new Float32Array(genomeLength(sizes) + genomeLength(STRATEGY_SIZES));
  for (let i = 0; i < g.length; i++) g[i] = rng.normal() * 0.4;
  return g;
}
const entry = (sizes, endurance = ENDURANCE, seed = 1) => ({
  genome: genome(sizes, createRng(seed)), sizes, rules: { ...RULES_AUSDAUER, endurance }, spec: CAR,
});

test('Verkehrswelt: jedes Auto mit eigenem Tank und eigenen Netzgrößen', () => {
  const w = createTrafficWorld(big, [entry([16, 4, 2]), entry([16, 6, 2], { ...ENDURANCE, tank: 80 }, 2)], { seconds: 30 });
  assert.equal(w.cars[0].cond.fuel, 110);
  assert.equal(w.cars[1].cond.fuel, 80);
  assert.deepEqual(w.cars[1].sizes, [16, 6, 2]);
  assert.equal(w.cars[1].input.length, 16);
  assert.equal(w.cars[1].rules.endurance.tank, 80);
  for (let i = 0; i < 300; i++) stepWorld(w);
  for (const c of w.cars) for (const k of ['x', 'y', 'vx', 'vy']) assert.ok(Number.isFinite(c.state[k]));
});

test('verschiedene Regel-Kennungen in einer Welt sind ein Fehler', () => {
  const odd = { ...entry([16, 4, 2]), rules: { ...RULES_FAHREN } };
  assert.throws(() => createTrafficWorld(big, [entry([16, 4, 2]), odd], {}));
});

test('Startaufstellung: 4 Reihen zu 2, 10 m Abstand, ±2,5 m, Reihe 0 an der Linie', () => {
  const spacing = big.length / big.n;
  const poses = Array.from({ length: 8 }, (_, s) => gridPose(big, s));
  assert.deepEqual(poses.map((p) => p.offset), [0, 0, -10, -10, -20, -20, -30, -30]);
  for (const p of poses) near(wallDistance(big, p.x, p.y), 8 - 2.5, 0.4);
  near(Math.hypot(poses[0].x - poses[1].x, poses[0].y - poses[1].y), 5, 0.2);
  const back = ((big.start.index - poses[6].index + big.n) % big.n) * spacing;
  near(back, 30, spacing);
  // even slots on one side, odd slots on the other
  const side = (p) => Math.sign((p.x - big.xs[p.index]) * -Math.sin(p.heading) + (p.y - big.ys[p.index]) * Math.cos(p.heading));
  assert.equal(side(poses[0]), side(poses[2]));
  assert.notEqual(side(poses[0]), side(poses[1]));
});

test('Startaufstellung auf schmaler Fahrbahn bleibt mindestens 1,5 m von der Wand', () => {
  const narrow = buildTrack(kreis(300, 40), 3.5);
  for (let s = 0; s < 8; s++) {
    const p = gridPose(narrow, s);
    assert.ok(wallDistance(narrow, p.x, p.y) > 1.4, `Slot ${s}: ${wallDistance(narrow, p.x, p.y)}`);
  }
});

test('Strecke zählt ab der Linie: Auto aus Reihe 3 startet mit −30', () => {
  const w = createTrafficWorld(big, [entry([16, 4, 2])], { grid: [7] });
  assert.equal(w.cars[0].progress, -30);
  assert.equal(w.cars[0].gridOffset, -30);
  assert.equal(w.cars[0].contacts, 0);
  assert.equal(w.cars[0].overtakes, 0);
  assert.equal(w.cars[0].overtaken, 0);
});

test('ein Auto allein: der Schritt in Phasen rechnet wie der bisherige Schritt', () => {
  const e = entry([16, 6, 2]);
  const traffic = createTrafficWorld(big, [e], { seconds: 60 });
  const plain = createWorld(big, e.rules, e.spec, e.sizes, [e.genome], { seconds: 60 });
  const a = traffic.cars[0], b = plain.cars[0];
  Object.assign(b.state, a.state);
  b.index = a.index;
  for (let i = 0; i < 900; i++) { stepWorld(traffic); stepWorld(plain); }
  assert.deepEqual(a.state, b.state);
  assert.deepEqual(a.cond, b.cond);
  assert.equal(a.progress, b.progress);
  assert.equal(a.endReason, b.endReason);
});

test('gleiche Eingabe, gleiches Ergebnis', () => {
  const make = () => createTrafficWorld(big, [1, 2, 3, 4].map((s) => entry([16, 4, 2], ENDURANCE, s)), { seconds: 40, grid: [3, 0, 2, 1] });
  const w1 = make(), w2 = make();
  runToEnd(w1); runToEnd(w2);
  w1.cars.forEach((c, i) => { assert.deepEqual(c.state, w2.cars[i].state); assert.equal(c.progress, w2.cars[i].progress); });
});

test('homogene Welten bekommen Regeln, Auto und Netz je Auto', () => {
  const w = createWorld(big, RULES_FAHREN, CAR, [13, 4, 2], [randomGenome([13, 4, 2], createRng(3))]);
  assert.equal(w.cars[0].rules, RULES_FAHREN);
  assert.equal(w.cars[0].spec, CAR);
  assert.deepEqual(w.cars[0].sizes, [13, 4, 2]);
});
