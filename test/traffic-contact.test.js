import test from 'node:test';
import assert from 'node:assert/strict';
import { CAR_RADIUS, CONTACT_GAP, RESTITUTION, resolveContacts } from '../src/core/traffic.js';
import { createTrafficWorld, stepWorld } from '../src/core/world.js';
import { RULES_AUSDAUER } from '../src/core/rules.js';
import { ENDURANCE } from '../src/core/endurance.js';
import { STRATEGY_SIZES } from '../src/core/strategy.js';
import { buildTrack, wallDistance } from '../src/core/track.js';
import { CAR } from '../src/core/car.js';
import { genomeLength } from '../src/core/net.js';
import { createRng } from '../src/core/rng.js';
import { kreis, near } from './helpers.js';

const big = buildTrack(kreis(300, 40), 8);
const blank = (sizes = [16, 4, 2]) => new Float32Array(genomeLength(sizes) + genomeLength(STRATEGY_SIZES));
const entry = (over = {}) => ({ genome: blank(), sizes: [16, 4, 2], rules: RULES_AUSDAUER, spec: CAR, ...over });

/** Two cars on the same heading along x, B `gap` metres ahead of A. */
function pair(vA, vB, gap, over = {}) {
  const w = createTrafficWorld(big, [entry(over.a), entry(over.b)], { seconds: 10 });
  const [a, b] = w.cars;
  Object.assign(a.state, { x: 0, y: 0, heading: 0, vx: vA, vy: 0 });
  Object.assign(b.state, { x: gap, y: 0, heading: 0, vx: vB, vy: 0 });
  return { w, a, b };
}
const momentum = (c) => (c.spec.mass + c.cond.fuel) * c.state.vx;

test('Auffahren: beide bekommen Schaden nach Aufprallwucht, Impuls bleibt erhalten', () => {
  assert.equal(RESTITUTION, 0.3);
  const { w, a, b } = pair(30, 10, 2.5);
  const before = momentum(a) + momentum(b);
  resolveContacts(w.cars, w.traffic.touching, 2);
  near(momentum(a) + momentum(b), before, 1e-6);
  near(a.cond.damage, ENDURANCE.damageBase + ENDURANCE.damagePerSpeed * 20, 1e-9);
  near(b.cond.damage, ENDURANCE.damageBase + ENDURANCE.damagePerSpeed * 20, 1e-9);
  assert.equal(a.contacts, 1);
  assert.equal(b.contacts, 1);
  // closing speed after the hit: 30 % of it, now apart
  near(b.state.vx - a.state.vx, 20 * RESTITUTION, 1e-9);
});

test('jedes Auto bekommt Schaden nach den eigenen Werten', () => {
  const robust = { rules: { ...RULES_AUSDAUER, endurance: { ...ENDURANCE, damagePerSpeed: ENDURANCE.damagePerSpeed * 0.6 } } };
  const { w, a, b } = pair(30, 10, 2.5, { b: robust });
  resolveContacts(w.cars, w.traffic.touching, 2);
  assert.ok(b.cond.damage < a.cond.damage);
});

test('nach dem Stoß überlappen sie nicht mehr', () => {
  const { w, a, b } = pair(30, 10, 2.0);
  resolveContacts(w.cars, w.traffic.touching, 2);
  assert.ok(Math.hypot(b.state.x - a.state.x, b.state.y - a.state.y) >= 2 * CAR_RADIUS - 1e-9);
});

test('Dauerkontakt zählt einmal, neue Berührung nach Trennung wieder', () => {
  const { w, a, b } = pair(10, 10, 2.9);
  resolveContacts(w.cars, w.traffic.touching, 2);
  b.state.x = a.state.x + 2.9; // still touching, no approach
  resolveContacts(w.cars, w.traffic.touching, 2);
  assert.equal(a.contacts, 1);
  b.state.x = a.state.x + 10; // apart
  resolveContacts(w.cars, w.traffic.touching, 2);
  b.state.x = a.state.x + 2.5; // touch again
  resolveContacts(w.cars, w.traffic.touching, 2);
  assert.equal(a.contacts, 2);
  assert.equal(b.contacts, 2);
});

test('weit auseinander: nichts passiert', () => {
  const { w, a, b } = pair(30, 10, 20);
  const sa = { ...a.state }, sb = { ...b.state };
  resolveContacts(w.cars, w.traffic.touching, 2);
  assert.deepEqual(a.state, sa);
  assert.deepEqual(b.state, sb);
  assert.equal(a.contacts + b.contacts, 0);
});

test('schwereres Auto wird weniger weggeschoben', () => {
  const heavy = { spec: { ...CAR, mass: 2000 } };
  const { w, a, b } = pair(0, 0, 2.0, { b: heavy });
  resolveContacts(w.cars, w.traffic.touching, 2);
  const moveA = -a.state.x, moveB = b.state.x - 2.0;
  near(moveA / moveB, (2000 + 110) / (1000 + 110), 1e-6);
});

test('Knäuel aus acht Autos: alles endlich, Schaden höchstens 1, niemand in der Wand', () => {
  const rng = createRng(3);
  const g = () => { const x = blank(); for (let i = 0; i < x.length; i++) x[i] = rng.normal() * 0.5; return x; };
  const w = createTrafficWorld(big, Array.from({ length: 8 }, () => entry({ genome: g() })), { seconds: 30 });
  for (const c of w.cars) Object.assign(c.state, { x: w.cars[0].state.x, y: w.cars[0].state.y });
  for (let i = 0; i < 60; i++) stepWorld(w);
  for (const c of w.cars) {
    for (const k of ['x', 'y', 'vx', 'vy', 'heading']) assert.ok(Number.isFinite(c.state[k]), k);
    assert.ok(c.cond.damage >= 0 && c.cond.damage <= 1);
    if (c.alive && !c.pit) assert.ok(wallDistance(big, c.state.x, c.state.y) > 0, 'in der Wand');
  }
});

test('Aufprall-Protokoll: jede neue Berührung einmal, mit der Annäherung', () => {
  const { w } = pair(30, 10, 2.5);
  const impacts = [];
  resolveContacts(w.cars, w.traffic.touching, 2, impacts);
  resolveContacts(w.cars, w.traffic.touching, 2, impacts); // still touching: not new
  assert.equal(impacts.length, 1);
  near(impacts[0], 20, 1e-9);
  const { w: v } = pair(10, 10, 2.5);
  v.traffic.impacts = [];
  stepWorld(v);
  assert.equal(v.traffic.impacts.length, v.cars[0].contacts);
});

test('Auffahren mit Gas: kurzes Abprallen und wieder Anliegen ist dieselbe Berührung', () => {
  assert.equal(CONTACT_GAP, 0.5);
  const { w, a, b } = pair(12, 10, 2.9);
  resolveContacts(w.cars, w.traffic.touching, 2);
  for (let k = 0; k < 20; k++) {
    b.state.x = a.state.x + 3.3; // bounced off, less than half a metre apart
    resolveContacts(w.cars, w.traffic.touching, 2);
    a.state.vx = b.state.vx + 2; // the follower keeps pushing
    b.state.x = a.state.x + 2.9;
    resolveContacts(w.cars, w.traffic.touching, 2);
  }
  assert.equal(a.contacts, 1);
  assert.equal(b.contacts, 1);
  near(a.cond.damage, ENDURANCE.damageBase + ENDURANCE.damagePerSpeed * (2 + 20 * 2), 1e-6);
  b.state.x = a.state.x + 3.6; // clearly apart
  resolveContacts(w.cars, w.traffic.touching, 2);
  b.state.x = a.state.x + 2.9;
  resolveContacts(w.cars, w.traffic.touching, 2);
  assert.equal(a.contacts, 2);
});
