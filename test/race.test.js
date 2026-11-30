import test from 'node:test';
import assert from 'node:assert/strict';
import { gridPose } from '../src/core/world.js';
import { createRace, stepRace, runRace, standings, stintBars, qualify, raceCandidates, startQualifying, advanceQualifying } from '../src/core/race.js';
import { DT, RULES_AUSDAUER } from '../src/core/rules.js';
import { ENDURANCE } from '../src/core/endurance.js';
import { STRATEGY_SIZES } from '../src/core/strategy.js';
import { buildTrack } from '../src/core/track.js';
import { CAR } from '../src/core/car.js';
import { genomeLength } from '../src/core/net.js';
import { kreis, near } from './helpers.js';

const track = buildTrack(kreis(100, 24), 8);
const THIRSTY = { ...ENDURANCE, idle: 0, burn: 5.7e-4 }; // the slow circle driver empties it in about 100 s
const rulesWith = (endurance) => ({ ...RULES_AUSDAUER, endurance, pit: { ...RULES_AUSDAUER.pit, exitSpeed: 9 } });
const NEVER = [-0.9, 0.99, -0.9, 0.999], ALWAYS = [0.9, 0.999, 0.9, 0.999];

function genome(sizes, steer, throttle, strategy) {
  const driver = genomeLength(sizes);
  const g = new Float32Array(driver + genomeLength(STRATEGY_SIZES));
  g[driver - 1] = Math.atanh(throttle);
  g[driver - 1 - (sizes.at(-2) + 1)] = Math.atanh(steer);
  const hidden = STRATEGY_SIZES[1];
  const outStart = driver + (STRATEGY_SIZES[0] + 1) * hidden;
  strategy.forEach((v, i) => { g[outStart + i * (hidden + 1) + hidden] = Math.atanh(v); });
  return g;
}
/** Entry of a slow circle driver. `name` stands in for a team. */
function entry(name, strategy, opts = {}) {
  const sizes = opts.sizes ?? [15, 4, 2];
  return {
    team: { id: name, name, letter: name[0] },
    genome: genome(sizes, opts.steer ?? 0.052, opts.throttle ?? 0.02, strategy),
    sizes, rules: rulesWith(opts.endurance ?? THIRSTY), spec: CAR,
  };
}
function start(entries, seconds) {
  const race = createRace(track, entries, seconds);
  for (const e of race.entries) e.car.state.vx = 9;
  return race;
}

test('alle Autos fahren dieselbe Strecke und dieselbe Zeit', () => {
  const race = start([entry('a', ALWAYS), entry('b', ALWAYS)], 100);
  assert.equal(race.entries.length, 2);
  for (const e of race.entries) { assert.equal(e.world.track, track); assert.equal(e.world.cars.length, 1); assert.equal(e.car, e.world.cars[0]); }
  stepRace(race);
  near(race.time, DT, 1e-9);
  runRace(race);
  assert.equal(race.done, true);
  near(race.time, 100, DT);
  for (const e of race.entries) near(e.car.time, 100, DT);
});

test('Rangliste nach Distanz, Abstand zum Ersten in Metern', () => {
  const race = start([entry('pitter', ALWAYS), entry('stayer', NEVER, { endurance: { ...ENDURANCE, idle: 0, burn: 1e-6 } })], 200);
  runRace(race);
  const rows = standings(race);
  assert.deepEqual(rows.map((r) => r.position), [1, 2]);
  assert.equal(rows[0].team.id, 'stayer'); // never stood in the pit
  assert.equal(rows[0].gap, 0);
  near(rows[1].gap, rows[0].distance - rows[1].distance, 1e-9);
  assert.ok(rows[1].gap > 50);
  assert.equal(rows[1].stops, rows[1].laps);
  for (const r of rows) {
    assert.equal(r.status, 'ziel');
    for (const k of ['fuel', 'tyres', 'damage']) assert.ok(r[k] >= 0 && r[k] <= 1, k);
    assert.ok(Number.isInteger(r.laps) && Number.isInteger(r.stint) && r.stint >= 1);
  }
});

test('Ausgefallene stehen hinter allen anderen, mit ihrem Grund', () => {
  // "dry" drives further before it runs out than "slow" gets in the whole race, but it is out
  const race = start([entry('dry', NEVER), entry('slow', ALWAYS)], 320);
  runRace(race);
  const rows = standings(race);
  assert.equal(rows[0].team.id, 'slow');
  assert.equal(rows[1].team.id, 'dry');
  assert.equal(rows[1].status, 'sprit');
  assert.equal(rows[1].fuel, 0);
});

test('unter Ausgefallenen entscheidet die Distanz', () => {
  const stuck = entry('stuck', NEVER, { throttle: 0 });
  const race = start([stuck, entry('dry', NEVER)], 320);
  race.entries[0].car.state.vx = 0;
  runRace(race);
  const rows = standings(race);
  assert.deepEqual(rows.map((r) => r.team.id), ['dry', 'stuck']);
  assert.equal(rows[1].status, 'stillstand');
});

test('Gleichstand: Reihenfolge der Einträge, Plätze ohne Lücke', () => {
  const race = start([entry('eins', ALWAYS), entry('zwei', ALWAYS), entry('drei', ALWAYS)], 120);
  for (let i = 0; i < 400; i++) stepRace(race);
  const rows = standings(race);
  assert.deepEqual(rows.map((r) => r.team.id), ['eins', 'zwei', 'drei']);
  assert.deepEqual(rows.map((r) => r.position), [1, 2, 3]);
  assert.deepEqual(rows.map((r) => r.gap), [0, 0, 0]);
  for (const r of rows) assert.equal(r.status, 'fährt');
});

test('Auto in der Box bei Rennende: Status box, Distanz bis zur Einfahrt, Rennen ist fertig', () => {
  const probe = start([entry('a', ALWAYS)], 320);
  while (!probe.entries[0].car.pit) stepRace(probe);
  const race = start([entry('a', ALWAYS)], probe.time + 3);
  for (let i = 0; i < Math.round((probe.time + 1) / DT); i++) stepRace(race);
  assert.equal(standings(race)[0].status, 'box');
  assert.equal(standings(race)[0].inPit, true);
  runRace(race);
  assert.equal(race.done, true);
  const row = standings(race)[0];
  assert.equal(row.status, 'ziel');
  near(row.distance, track.length, 3);
});

test('alle fallen aus: das Rennen endet vor der Zeit', () => {
  const race = start([entry('a', NEVER), entry('b', NEVER)], 320);
  runRace(race);
  assert.equal(race.done, true);
  assert.ok(race.time < 300, `time ${race.time}`);
  for (const r of standings(race)) assert.equal(r.status, 'sprit');
});

test('stintBars stimmen mit den Autos überein; der laufende Stint endet bei der aktuellen Zeit', () => {
  const race = start([entry('pitter', ALWAYS), entry('dry', NEVER)], 320);
  for (let i = 0; i < Math.round(150 / DT); i++) stepRace(race);
  let bars = stintBars(race);
  assert.equal(bars.length, 2);
  const pitter = bars[0], car = race.entries[0].car;
  assert.equal(pitter.team.id, 'pitter');
  assert.equal(pitter.stops.length, car.stops);
  assert.equal(pitter.stints.length, car.stints.length);
  near(pitter.stints.at(-1).end, car.pit ? car.stints.at(-1).end : race.time, DT * 1.5);
  assert.equal(pitter.out, null);
  pitter.stints.forEach((s) => assert.ok(s.end >= s.start));
  pitter.stops.forEach((t, i) => near(t, car.stints[i].end, 1e-9));
  runRace(race);
  bars = stintBars(race);
  const dry = bars[1];
  near(dry.out, race.entries[1].car.time, 1e-9);
  near(dry.stints.at(-1).end, dry.out, 1e-9);
  // stints plus standing time add up to the race time
  const p = bars[0];
  const driven = p.stints.reduce((sum, s) => sum + (s.end - s.start), 0);
  near(driven + race.entries[0].car.pitTime, 320, 25); // the last stop may be cut off by the end
});

test('Autos mit verschiedenen Regelsätzen und Netzgrößen im selben Rennen', () => {
  const big = entry('breit', ALWAYS, { sizes: [15, 9, 2], endurance: { ...THIRSTY, burn: 2e-4, tank: 70 } }); // small tank, but enough for a lap
  const race = start([entry('schmal', ALWAYS), big], 100);
  runRace(race);
  const rows = standings(race);
  assert.equal(rows.length, 2);
  assert.equal(race.entries[1].world.rules.endurance.tank, 70);
  for (const r of rows) assert.equal(r.status, 'ziel');
});

test('gleiche Eingabe, gleiches Ergebnis', () => {
  const run = () => { const r = start([entry('a', ALWAYS), entry('b', NEVER)], 200); runRace(r); return standings(r).map((x) => [x.team.id, x.distance, x.status]); };
  assert.deepEqual(run(), run());
});

test('Rennen ohne Einträge ist sofort fertig', () => {
  const race = createRace(track, [], 100);
  stepRace(race);
  assert.equal(race.done, true);
  assert.deepEqual(standings(race), []);
});

test('Qualifying: das zuverlässigste Auto gewinnt, nicht das schnellste, das ausfällt', () => {
  const base = { sizes: [15, 4, 2], rules: rulesWith(THIRSTY), spec: CAR };
  const dry = entry('dry', NEVER).genome;      // drives on without pitting and runs out of fuel
  const safe = entry('safe', ALWAYS).genome;   // pits every lap and finishes
  const q = qualify([dry, safe], base, [track], 320, (world) => { world.cars[0].state.vx = 9; });
  assert.equal(q.index, 1);
  assert.equal(q.genome, safe);
  assert.equal(q.results.length, 2);
  assert.equal(q.results[0].retired, 1);
  assert.equal(q.results[1].retired, 0);
});

test('Qualifying: unter gleich zuverlässigen entscheidet die Distanz, bei Gleichstand der frühere Kandidat', () => {
  // a tank for about four laps: both last the 200 s, but the one that pits loses time
  const frugal = rulesWith({ ...ENDURANCE, idle: 0, burn: 2e-4 });
  const base = { sizes: [15, 4, 2], rules: frugal, spec: CAR };
  const stays = entry('s', NEVER).genome, pits = entry('p', ALWAYS).genome;
  const prep = (world) => { world.cars[0].state.vx = 9; };
  assert.equal(qualify([pits, stays], base, [track], 200, prep).index, 1); // no stops, more distance
  assert.equal(qualify([stays, Float32Array.from(stays)], base, [track], 200, prep).index, 0);
  assert.equal(qualify([], base, [track], 200), null);
});

test('raceCandidates: die unveränderten Besten der letzten Generation, dazu proven und champion, ohne Doppelte', () => {
  const [a, b, c, d] = [1, 2, 3, 4].map((v) => new Float32Array(3).fill(v)); // four different cars
  const trainer = { genomes: [a, b, c, d], evo: { elites: 2 }, proven: { genome: d }, champion: a, gen: 3 };
  assert.deepEqual(raceCandidates(trainer), [a, b, d]);
  assert.deepEqual(raceCandidates({ ...trainer, proven: null, champion: null }), [a, b]);
  // before the first generation there are no elites yet
  assert.deepEqual(raceCandidates({ ...trainer, gen: 0, proven: null, champion: null }), []);
});

test('raceCandidates entfernt auch inhaltsgleiche Kopien', () => {
  const a = Float32Array.from([1, 2, 3]), b = Float32Array.from([4, 5, 6]);
  const trainer = { genomes: [a, b], evo: { elites: 2 }, proven: { genome: Float32Array.from(b) }, champion: Float32Array.from(a), gen: 2 };
  assert.deepEqual(raceCandidates(trainer), [a, b]);
});

test('Qualifying in Scheiben liefert dasselbe wie am Stück und meldet den Fortschritt', () => {
  const base = { sizes: [15, 4, 2], rules: rulesWith(THIRSTY), spec: CAR };
  const teams = [
    { candidates: [entry('dry', NEVER).genome, entry('safe', ALWAYS).genome], ...base },
    { candidates: [entry('safe', ALWAYS).genome], ...base },
  ];
  const prep = (world) => { world.cars[0].state.vx = 9; };
  const q = startQualifying(teams, [track], 320, prep);
  assert.equal(q.done, false);
  assert.equal(q.progress, 0);
  let calls = 0, last = 0;
  while (!advanceQualifying(q, 500)) { calls++; assert.ok(q.progress >= last && q.progress < 1); last = q.progress; }
  assert.ok(calls > 3, `nur ${calls} Scheiben`);
  assert.equal(q.done, true);
  assert.equal(q.progress, 1);
  assert.deepEqual(q.picks.map((p) => p.index), [1, 0]);
  const whole = qualify(teams[0].candidates, base, [track], 320, prep);
  assert.equal(q.picks[0].genome, whole.genome);
  assert.deepEqual(q.picks[0].results, whole.results);
});

test('Qualifying ohne Kandidaten bei einem Team: dessen Wahl ist null', () => {
  const base = { sizes: [15, 4, 2], rules: rulesWith(THIRSTY), spec: CAR };
  const q = startQualifying([{ candidates: [], ...base }], [track], 100);
  while (!advanceQualifying(q, 1000)) { /* run */ }
  assert.deepEqual(q.picks, [null]);
});

test('Rennen mit Verkehr: eine Welt, Startaufstellung nach grid', () => {
  const race = createRace(track, [entry('a', NEVER), entry('b', NEVER), entry('c', NEVER)], 100, { traffic: true, grid: [2, 0, 1] });
  assert.equal(race.traffic, true);
  const world = race.entries[0].world;
  assert.ok(world.traffic);
  race.entries.forEach((e, i) => { assert.equal(e.world, world); assert.equal(e.car, world.cars[i]); });
  for (const [i, slot] of [[0, 2], [1, 0], [2, 1]]) {
    const pose = gridPose(track, slot);
    near(race.entries[i].car.state.x, pose.x, 1e-9);
    near(race.entries[i].car.state.y, pose.y, 1e-9);
  }
  stepRace(race);
  assert.equal(world.steps, 1, 'die gemeinsame Welt rückt je Schritt einmal vor');
  assert.equal(createRace(track, [entry('a', NEVER), entry('b', NEVER)], 100).traffic, false);
});

test('Rangliste nach echter Position: Reihe 2 liegt am Start 10 m zurück', () => {
  const race = createRace(track, [entry('hinten', NEVER), entry('vorn', NEVER)], 100, { traffic: true, grid: [2, 0] });
  const rows = standings(race);
  assert.deepEqual(rows.map((r) => r.team.id), ['vorn', 'hinten']);
  assert.equal(rows[1].distance, 0, 'angezeigt wird nie weniger als 0');
  near(rows[1].gap, 10, 1e-9);
});

test('Zeilen tragen Überholt und Kontakte, gleich den Werten der Autos', () => {
  // a quicker car starts behind a slow one in the same lane
  const race = createRace(track, [entry('schnell', NEVER, { throttle: 0.06 }), entry('langsam', NEVER)], 120, { traffic: true, grid: [2, 0] });
  for (const e of race.entries) e.car.state.vx = 9;
  runRace(race);
  const rows = standings(race);
  let events = 0;
  for (const row of rows) {
    const car = race.entries[row.index].car;
    assert.equal(row.overtakes, car.overtakes);
    assert.equal(row.overtaken, car.overtaken);
    assert.equal(row.contacts, car.contacts);
    events += car.overtakes + car.contacts;
  }
  assert.ok(events > 0, 'im Test passiert etwas');
  assert.equal(rows.reduce((s, r) => s + r.overtakes, 0), rows.reduce((s, r) => s + r.overtaken, 0));
});

test('Geisterrennen unverändert: eigene Welten, keine Zähler', () => {
  const race = start([entry('a', NEVER), entry('b', NEVER)], 50);
  assert.notEqual(race.entries[0].world, race.entries[1].world);
  runRace(race);
  for (const row of standings(race)) {
    assert.equal(row.overtakes, 0);
    assert.equal(row.overtaken, 0);
    assert.equal(row.contacts, 0);
  }
});
