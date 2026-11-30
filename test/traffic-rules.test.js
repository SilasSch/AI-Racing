import test from 'node:test';
import assert from 'node:assert/strict';
import { pitExitClear, trackOvertakes, PASS_MARGIN, BLOCKED_RANGE } from '../src/core/traffic.js';
import { createTrafficWorld, stepWorld } from '../src/core/world.js';
import { DT, RULES_AUSDAUER } from '../src/core/rules.js';
import { STRATEGY_SIZES } from '../src/core/strategy.js';
import { pitDuration } from '../src/core/endurance.js';
import { buildTrack } from '../src/core/track.js';
import { CAR } from '../src/core/car.js';
import { genomeLength } from '../src/core/net.js';
import { kreis, near } from './helpers.js';

const big = buildTrack(kreis(300, 40), 8);
const blank = () => new Float32Array(genomeLength([16, 4, 2]) + genomeLength(STRATEGY_SIZES));
const entry = () => ({ genome: blank(), sizes: [16, 4, 2], rules: RULES_AUSDAUER, spec: CAR });
const spacing = big.length / big.n;

/** Puts `car` `metres` along the track from the start line (negative: before it). */
function placeAt(car, metres) {
  const i = ((big.start.index + Math.round(metres / spacing)) % big.n + big.n) % big.n;
  Object.assign(car.state, { x: big.xs[i], y: big.ys[i] });
  car.index = i;
}

function pitStop(w, car, seconds) {
  car.pit = { left: seconds, fuel: 0, tyres: false };
  car.decision = { box: false, fuelTarget: 0, tyres: false, pace: 1 };
}

test('Ampel: frei, wenn niemand kommt; rot, solange 60 m vor oder 10 m hinter der Linie jemand fährt', () => {
  const w = createTrafficWorld(big, [entry(), entry()], { seconds: 60 });
  const [a, b] = w.cars;
  pitStop(w, a, 5);
  for (const [metres, clear] of [[-200, true], [-59, false], [-10, false], [5, false], [12, true], [300, true]]) {
    placeAt(b, metres);
    assert.equal(pitExitClear(w, a), clear, `${metres} m`);
  }
  b.alive = false;
  placeAt(b, -10);
  assert.equal(pitExitClear(w, a), true, 'ausgeschiedene zählen nicht');
  b.alive = true;
  pitStop(w, b, 5);
  assert.equal(pitExitClear(w, a), true, 'Autos in der Box zählen nicht');
});

test('Wartezeit an der Ampel ist Standzeit; danach fährt das Auto los', () => {
  const w = createTrafficWorld(big, [entry(), entry()], { seconds: 60 });
  const [a, b] = w.cars;
  pitStop(w, a, 0.5);
  placeAt(b, -30);
  for (let i = 0; i < 60; i++) { placeAt(b, -30); b.stallMark = b.progress - 100; stepWorld(w); }
  assert.ok(a.pit, 'fährt trotz Verkehr los');
  near(a.pitTime, 60 * DT, 1e-9);
  b.alive = false;
  stepWorld(w);
  assert.equal(a.pit, null);
});

test('Rennende während des Wartens: Status zeit, steht in der Box', () => {
  const w = createTrafficWorld(big, [entry(), entry()], { seconds: 2 });
  const [a, b] = w.cars;
  pitStop(w, a, 0.2);
  while (!w.done && a.alive) { placeAt(b, -20); b.stallMark = b.progress - 100; stepWorld(w); }
  assert.equal(a.endReason, 'zeit');
  assert.ok(a.pit);
});

test('ohne anderen Verkehr dauert ein Stopp genau so lange wie berechnet', () => {
  const w = createTrafficWorld(big, [entry()], { seconds: 60 });
  const a = w.cars[0];
  const duration = pitDuration(a.cond, { box: true, fuelTarget: 0, tyres: false, pace: 1 }, RULES_AUSDAUER);
  pitStop(w, a, duration);
  let steps = 0;
  while (a.pit) { stepWorld(w); steps++; }
  near(steps * DT, duration, DT * 1.01);
});

/** Pair bookkeeping without physics: cars with given progress, on a 1000 m lap. */
function pairWorld() {
  const cars = [0, 1].map((id) => ({ id, alive: true, pit: null, progress: 0, overtakes: 0, overtaken: 0 }));
  return { cars, track: { length: 1000 }, traffic: { order: new Int8Array(4) } };
}
function at(w, pa, pb) { w.cars[0].progress = pa; w.cars[1].progress = pb; trackOvertakes(w); }

test('Überholen zählt einmal je Vorbeifahrt, beim Überrunden ebenso', () => {
  assert.equal(PASS_MARGIN, 5);
  const w = pairWorld();
  at(w, -20, 0); at(w, -8, 0); at(w, 3, 0); // within the margin: nothing yet
  assert.equal(w.cars[0].overtakes, 0);
  at(w, 10, 0);
  assert.equal(w.cars[0].overtakes, 1);
  assert.equal(w.cars[1].overtaken, 1);
  // A pulls away and laps the crawling B twice: two more passes, never the other way round
  for (let k = 0; k < 2200; k++) at(w, 10 + k, k * 0.05);
  assert.equal(w.cars[0].overtakes, 3);
  assert.equal(w.cars[1].overtaken, 3);
  assert.equal(w.cars[1].overtakes, 0);
});

test('im echten Schritt: ein Auto überrundet ein stehendes, je Runde einmal', () => {
  const w = createTrafficWorld(big, [entry(), entry()], { seconds: 60 });
  const [a, b] = w.cars;
  b.stallAt = Infinity;
  let i = a.index;
  for (let k = 0; k < 2.2 * big.n / 4; k++) { // 4 samples per step: 2.2 laps
    i = (i + 4) % big.n;
    const j = (i + 1) % big.n;
    const h = Math.atan2(big.ys[j] - big.ys[i], big.xs[j] - big.xs[i]);
    Object.assign(a.state, { x: big.xs[i] - Math.sin(h) * 5, y: big.ys[i] + Math.cos(h) * 5, heading: h, vx: 0, vy: 0 });
    a.stallAt = Infinity;
    stepWorld(w);
  }
  assert.ok(a.progress > 2 * big.length);
  assert.equal(a.overtakes, 2);
  assert.equal(b.overtaken, 2);
  assert.equal(a.contacts, 0);
});

test('Gegenüber auf der Strecke (halbe Runde) zählt nicht', () => {
  const w = pairWorld();
  at(w, 499, 0); at(w, 501, 0);
  assert.equal(w.cars[0].overtakes + w.cars[1].overtakes, 0);
});

test('Wackeln um die Gleichstandslinie zählt nicht, ein echter Platztausch in beide Richtungen schon', () => {
  const w = pairWorld();
  at(w, -6, 0);
  for (const p of [-3, 3, -3, 3, -2]) at(w, p, 0);
  assert.equal(w.cars[0].overtakes + w.cars[1].overtakes, 0);
  at(w, 6, 0); at(w, -6, 0);
  assert.equal(w.cars[0].overtakes, 1);
  assert.equal(w.cars[1].overtakes, 1);
});

test('Vorbeifahren am Auto in der Box zählt nicht, auch nicht beim Wiedereinsetzen', () => {
  const w = pairWorld();
  at(w, -20, 0);
  w.cars[1].pit = { left: 10 };
  at(w, 0, 0); at(w, 20, 0);
  w.cars[1].pit = null;
  at(w, 25, 0); at(w, 30, 1);
  assert.equal(w.cars[0].overtakes, 0);
  at(w, 30, 40); // now B passes A on track
  assert.equal(w.cars[1].overtakes, 1);
});

test('zwei Autos mit gleichzeitigem Stoppende fahren nacheinander los, nicht aufeinander', () => {
  const w = createTrafficWorld(big, [entry(), entry()], { seconds: 60 });
  const [a, b] = w.cars;
  pitStop(w, a, 0.1);
  pitStop(w, b, 0.1);
  for (let k = 0; k < 4; k++) stepWorld(w);
  assert.equal(a.pit, null);
  assert.ok(b.pit, 'wartet, bis das erste Auto die Ausfahrt frei gemacht hat');
  assert.equal(a.contacts + b.contacts, 0);
});

test('Stillstand: wer hinter einem Auto wartet, fällt nicht aus; erst wenn die Fahrbahn frei ist, läuft seine Uhr', () => {
  assert.equal(BLOCKED_RANGE, 15);
  // all three stand still: slot 0 at the line, slot 2 right behind it, slot 6 30 m back
  const w = createTrafficWorld(big, [entry(), entry(), entry()], { seconds: 60, grid: [0, 2, 6] });
  const [front, behind, far] = w.cars;
  while (front.alive) stepWorld(w);
  near(front.time, 4, 1e-9);
  assert.equal(front.endReason, 'stillstand');
  assert.equal(behind.alive, true, 'wartet hinter dem Vordermann');
  assert.equal(far.alive, false, '18,5 m bis zum nächsten Auto: frei, also Stillstand');
  near(far.time, 4, 1e-9);
  while (behind.alive) stepWorld(w);
  near(behind.time, 8, 1e-9);
  assert.equal(behind.endReason, 'stillstand');
});

test('Stillstand: wer spät frei wird, bekommt ab da die volle Frist', () => {
  const w = createTrafficWorld(big, [entry(), entry()], { seconds: 60, grid: [0, 2] });
  const [front, behind] = w.cars;
  front.stallAt = Infinity;
  for (let k = 0; k < 69; k++) stepWorld(w); // 2.3 s: the front car still stands in the way
  placeAt(front, 200); // now it is gone
  while (behind.alive && w.steps < 600) stepWorld(w);
  assert.equal(behind.endReason, 'stillstand');
  near(behind.time, 2.3 + 4, 2 * DT);
});
