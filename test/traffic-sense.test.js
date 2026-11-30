import test from 'node:test';
import assert from 'node:assert/strict';
import { CAR_RADIUS, rayToCars } from '../src/core/traffic.js';
import { sense } from '../src/core/sensors.js';
import { createTrafficWorld, stepWorld } from '../src/core/world.js';
import { RULES_AUSDAUER } from '../src/core/rules.js';
import { STRATEGY_SIZES } from '../src/core/strategy.js';
import { buildTrack } from '../src/core/track.js';
import { CAR, createCar } from '../src/core/car.js';
import { genomeLength } from '../src/core/net.js';
import { kreis, near } from './helpers.js';

const circle = buildTrack(kreis(100, 24), 8);
const at = (x, y, heading = 0, vx = 0) => { const s = createCar({ x, y, heading }); s.vx = vx; return { state: s }; };

test('rayToCars: voraus, daneben, dahinter, im Kreis', () => {
  assert.equal(CAR_RADIUS, 1.5);
  const ahead = rayToCars(0, 0, 0, 150, [at(10, 0)]);
  near(ahead.d, 8.5, 1e-9);
  assert.ok(ahead.hit);
  assert.deepEqual(rayToCars(0, 0, 0, 150, [at(10, 3)]), { d: 150, hit: null });
  assert.deepEqual(rayToCars(0, 0, 0, 150, [at(-10, 0)]), { d: 150, hit: null });
  assert.equal(rayToCars(0, 0, 0, 150, [at(1, 0)]).d, 0);
  near(rayToCars(0, 0, 0, 150, [at(30, 0), at(12, 1)]).d, 12 - Math.sqrt(1.5 ** 2 - 1), 1e-9);
  assert.equal(rayToCars(0, 0, 0, 5, [at(10, 0)]).d, 5);
});

/** Ego car on the circle, driving along the track at (100, 0). */
function ego(vx) { const s = createCar({ x: 100, y: 0, heading: Math.PI / 2 }); s.vx = vx; return s; }

test('Strahl endet am näheren Hindernis: Auto voraus statt Wand', () => {
  const out = new Float32Array(16), alone = new Float32Array(16);
  const other = at(100, 4, Math.PI / 2, 0);
  sense(circle, ego(20), RULES_AUSDAUER, CAR, out, undefined, undefined, [other]);
  sense(circle, ego(20), RULES_AUSDAUER, CAR, alone);
  near(out[4], Math.sqrt((4 - 1.5) / 150), 1e-6);
  assert.ok(alone[4] > out[4] + 0.2);
  assert.equal(out[0], alone[0]); // the side rays do not see it
});

test('ttc nutzt bei einem Auto voraus die Annäherungsgeschwindigkeit', () => {
  const out = new Float32Array(16);
  const ttc = (otherSpeed) => { sense(circle, ego(20), RULES_AUSDAUER, CAR, out, undefined, undefined, [at(100, 10, Math.PI / 2, otherSpeed)]); return out[12]; };
  const gap = rayToCars(100, 0, Math.PI / 2, 150, [at(100, 10)]).d;
  near(ttc(0), gap / 20 / 4, 1e-6);   // standing: like a wall
  near(ttc(10), gap / 10 / 4, 1e-6);  // slower: by the closing speed
  assert.equal(ttc(20), 1);           // same speed: no danger
  assert.equal(ttc(30), 1);           // faster: pulls away
});

test('ohne andere Autos rechnet sense wie bisher', () => {
  const a = new Float32Array(16), b = new Float32Array(16), c = new Float32Array(16);
  sense(circle, ego(20), RULES_AUSDAUER, CAR, a);
  sense(circle, ego(20), RULES_AUSDAUER, CAR, b, undefined, undefined, []);
  sense(circle, ego(20), RULES_AUSDAUER, CAR, c, undefined, undefined, [at(-100, 0)]); // far away
  assert.deepEqual(Array.from(a), Array.from(b));
  assert.deepEqual(Array.from(a), Array.from(c));
});

test('Autos in der Box und ausgeschiedene sieht niemand', () => {
  const g = new Float32Array(genomeLength([16, 4, 2]) + genomeLength(STRATEGY_SIZES));
  const e = { genome: g, sizes: [16, 4, 2], rules: RULES_AUSDAUER, spec: CAR };
  const big = buildTrack(kreis(300, 40), 8);
  const input = (mark) => {
    const w = createTrafficWorld(big, [e, e], { seconds: 10, grid: [2, 0] }); // car 1 right ahead of car 0
    w.cars[1].state.x = w.cars[0].state.x + Math.cos(w.cars[0].state.heading) * 6;
    w.cars[1].state.y = w.cars[0].state.y + Math.sin(w.cars[0].state.heading) * 6;
    mark(w.cars[1]);
    stepWorld(w);
    return w.cars[0].input[4];
  };
  const seen = input(() => {});
  const retired = input((c) => { c.alive = false; c.endReason = 'schaden'; });
  const inPit = input((c) => { c.pit = { left: 50, fuel: 0, tyres: false }; });
  assert.ok(seen < retired - 0.2, `${seen} vs ${retired}`);
  assert.equal(retired, inPit);
});
