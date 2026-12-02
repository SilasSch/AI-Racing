import test from 'node:test';
import assert from 'node:assert/strict';
import { createLeague, advanceLeague, runLeagueGeneration, serializeLeague, restoreLeague, heatsFor, HEAT_SIZE, MIXED_SHARES, trackDifficulty } from '../src/core/league.js';
import { createTrainer, recordRun, pickSeconds, trainingTrackSeed } from '../src/core/trainer.js';
import { generateTrack } from '../src/core/generator.js';
import { TEAMS, teamRules } from '../src/core/teams.js';

const small = (extra = {}) => createLeague({ seed: 4, evo: { popSize: 6 }, ...extra });
const json = (v) => JSON.parse(JSON.stringify(v));

test('Gruppen: 20 zu 8, je 2 aus jedem Team, jedes Auto genau einmal, Gruppe 0 = Slots 0 und 1', () => {
  assert.equal(HEAT_SIZE, 8);
  const league = createLeague({ seed: 1 });
  const heats = heatsFor(league, 0, 0);
  assert.equal(heats.length, 20);
  const seen = new Set();
  for (const heat of heats) {
    assert.equal(heat.length, 8);
    for (let t = 0; t < 4; t++) assert.equal(heat.filter((c) => c.team === t).length, 2);
    assert.deepEqual(heat.map((c) => c.slot).sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7]);
    for (const c of heat) seen.add(`${c.team}:${c.index}`);
  }
  assert.equal(seen.size, 160);
  for (let t = 0; t < 4; t++) assert.deepEqual(heats[0].filter((c) => c.team === t).map((c) => c.index).sort(), [0, 1]);
  assert.equal(league.heats.length, 20);
  assert.equal(league.teams[0].trainer.world, null, 'die Trainer bauen keine eigenen Welten mehr');
});

test('alle Gruppen fahren dieselbe Strecke gleich lang, mit den Autos aus der Aufstellung', () => {
  const league = small();
  for (let g = 0; g < 2; g++) {
    for (let k = 0; k < 3; k++) {
      assert.equal(league.trackIndex, k);
      const track = generateTrack(trainingTrackSeed(league.seed, league.gen, k), trackDifficulty(league, k));
      const seconds = pickSeconds(teamRules(TEAMS[0]), league.seed, league.gen);
      assert.equal(league.heats.length, 3);
      league.heats.forEach((world, h) => {
        assert.equal(world.track, league.heats[0].track);
        assert.equal(world.track.xs[7], track.xs[7]);
        assert.equal(world.maxSteps, league.heats[0].maxSteps);
        world.cars.forEach((car, i) => {
          const { team, index } = league.lineup[h][i];
          assert.equal(car.genome, league.teams[team].trainer.genomes[index]);
          assert.equal(car.rules, league.teams[team].trainer.rules);
        });
      });
      for (const { trainer } of league.teams) assert.equal(trainer.raceSeconds, seconds);
      while (league.trackIndex === k && league.gen === g) advanceLeague(league, 4096);
    }
  }
});

test('Gruppenzusammensetzung wechselt je Strecke, ist aber geseedet', () => {
  const a = createLeague({ seed: 1 }), b = createLeague({ seed: 1 }), c = createLeague({ seed: 2 });
  assert.deepEqual(heatsFor(a, 0, 0), heatsFor(b, 0, 0));
  assert.notDeepEqual(heatsFor(a, 0, 0), heatsFor(a, 0, 1));
  assert.notDeepEqual(heatsFor(a, 0, 0), heatsFor(a, 1, 0));
  assert.notDeepEqual(heatsFor(a, 0, 0), heatsFor(c, 0, 0));
  const members = (h) => h.map((x) => `${x.team}:${x.index}`).sort();
  assert.deepEqual(members(heatsFor(a, 0, 0)[0]), members(heatsFor(a, 3, 2)[0]), 'die Spitzengruppe bleibt die Spitzengruppe');
});

test('Training wertet ab dem Startplatz: Reihe 3 hat keinen Nachteil', () => {
  const trainer = createTrainer({ seed: 1, rules: teamRules(TEAMS[1]), spec: TEAMS[1].spec, evo: { popSize: 2 }, lockstep: true, external: true });
  assert.equal(trainer.world, null);
  const track = { length: 900 };
  const car = { progress: 970, gridOffset: -30, endReason: 'zeit', stops: 1, laps: 1, contacts: 2, overtakes: 3 };
  recordRun(trainer, 0, car, track);
  assert.equal(trainer.distance[0], 1000);
  assert.equal(trainer.cleanRuns[0], 1);
  assert.equal(trainer.contacts[0], 2);
  assert.equal(trainer.overtakes[0], 3);
  recordRun(trainer, 1, { ...car, gridOffset: undefined }, track);
  assert.equal(trainer.distance[1], 970);
  // clean, too, counts from the car's own slot: a full lap from row 3 ends 30 m short of the line
  recordRun(trainer, 0, { ...car, progress: 875 }, track);
  assert.equal(trainer.cleanRuns[0], 2);
  recordRun(trainer, 0, { ...car, progress: 875, gridOffset: undefined }, track);
  assert.equal(trainer.cleanRuns[0], 2);
  recordRun(trainer, 1, { ...car, progress: -40, gridOffset: -30, endReason: 'schaden' }, track);
  assert.equal(trainer.distance[1], 970, 'rückwärts zählt nichts');
  assert.equal(trainer.retired[1], 1);
});

test('GenStats tragen contacts, overtakes und contactsMean je Rennen', () => {
  const league = small();
  const sums = league.teams.map(() => new Float64Array(6));
  let guard = 0, done = false;
  while (!done && guard++ < 1e5) {
    const before = league.heats, lineup = league.lineup;
    done = advanceLeague(league, 500);
    if (league.heats === before) continue;
    lineup.forEach((heat, h) => heat.forEach(({ team, index }, i) => { sums[team][index] += before[h].cars[i].contacts; }));
  }
  league.teams.forEach(({ trainer }, t) => {
    const h = trainer.history[0];
    for (const key of ['contacts', 'overtakes', 'contactsMean']) assert.ok(Number.isFinite(h[key]) && h[key] >= 0, `${key}: ${h[key]}`);
    const mean = sums[t].reduce((s, v) => s + v, 0) / 6 / 3;
    assert.ok(Math.abs(h.contactsMean - mean) < 1e-9, `${h.contactsMean} gegen ${mean}`);
  });
});

test('Speichern und Laden (Version 2) mitten auf einer Strecke ändert nichts', () => {
  const a = small(), b = small();
  runLeagueGeneration(a); runLeagueGeneration(a);
  runLeagueGeneration(b);
  for (let i = 0; i < 5; i++) advanceLeague(b, 300);
  const data = json(serializeLeague(b));
  assert.equal(data.version, 2);
  assert.equal(data.heats, undefined, 'laufende Gruppen werden nicht gespeichert');
  const restored = restoreLeague(data);
  assert.ok(restored);
  assert.equal(restored.trackIndex, 0);
  runLeagueGeneration(restored);
  const snap = (l) => l.teams.map(({ trainer }) => trainer.history);
  assert.deepEqual(snap(restored), snap(a));
  for (const { trainer } of restored.teams) assert.equal(trainer.world, null);
});

test('alter Stand Version 1, einige Teams eine Generation voraus: lädt, läuft, lädt wieder', () => {
  const league = small();
  runLeagueGeneration(league);
  const old = json(serializeLeague(league));
  old.version = 1;
  // as stage 3 saved it in the middle of a generation: teams 0 and 2 already finished it
  for (const t of [0, 2]) { old.teams[t].trainer.gen += 1; old.teams[t].trainer.waiting = true; }
  const restored = restoreLeague(old);
  assert.ok(restored, 'Stufe-3-Stand lädt');
  assert.equal(restored.gen, 1);
  const lengths = restored.teams.map(({ trainer }) => trainer.history.length);
  for (let i = 0; i < 3; i++) advanceLeague(restored, 200);
  const again = restoreLeague(json(serializeLeague(restored)));
  assert.ok(again, 'mitten in der Generation gespeichert lädt wieder');
  runLeagueGeneration(again);
  assert.equal(again.gen, 2);
  again.teams.forEach(({ trainer }, t) => {
    assert.equal(trainer.gen, 2);
    assert.equal(trainer.waiting, false);
    assert.equal(trainer.difficulty, again.difficulty);
    // teams that were ahead drove along as traffic without being scored twice
    assert.equal(trainer.history.length, t === 0 || t === 2 ? lengths[t] : lengths[t] + 1);
  });
  runLeagueGeneration(again);
  assert.ok(restoreLeague(json(serializeLeague(again))));
});

test('alter Stand, in dem alle Teams fertig waren, geht gleich zur nächsten Generation', () => {
  const league = small();
  runLeagueGeneration(league);
  const old = json(serializeLeague(league));
  old.version = 1;
  for (const team of old.teams) { team.trainer.gen += 1; team.trainer.waiting = true; }
  const restored = restoreLeague(old);
  assert.ok(restored);
  assert.equal(restored.gen, 2);
  for (const { trainer } of restored.teams) assert.equal(trainer.waiting, false);
});

/** A small league, saved and restored at difficulty `d` (league and every team). */
function atDifficulty(d) {
  const league = small();
  runLeagueGeneration(league);
  const data = json(serializeLeague(league));
  data.difficulty = d;
  for (const team of data.teams) team.trainer.difficulty = d;
  return restoreLeague(data);
}

test('oben im Lehrplan: die Strecken einer Generation haben 1/3, 2/3 und volle Schwierigkeit', () => {
  assert.deepEqual(MIXED_SHARES, [1 / 3, 2 / 3, 1]);
  const league = atDifficulty(1);
  assert.ok(league, 'Stand bei Schwierigkeit 1 lädt');
  assert.deepEqual([0, 1, 2].map((k) => trackDifficulty(league, k)), MIXED_SHARES);
  const gen = league.gen;
  for (let k = 0; k < 3; k++) {
    assert.equal(league.trackIndex, k);
    const expected = generateTrack(trainingTrackSeed(league.seed, gen, k), MIXED_SHARES[k]);
    assert.equal(league.track.xs[7], expected.xs[7]);
    assert.equal(league.track.halfWidth, expected.halfWidth);
    while (league.trackIndex === k && league.gen === gen) advanceLeague(league, 4096);
  }
  assert.equal(league.difficulty, 1, 'die Liga bleibt oben');
  for (const { trainer } of league.teams) assert.equal(trainer.history.at(-1).difficulty, 1);
});

test('darunter: alle drei Strecken mit der aktuellen Schwierigkeit', () => {
  const league = atDifficulty(0.4);
  assert.deepEqual([0, 1, 2].map((k) => trackDifficulty(league, k)), [0.4, 0.4, 0.4]);
  const expected = generateTrack(trainingTrackSeed(league.seed, league.gen, 0), 0.4);
  assert.equal(league.track.xs[7], expected.xs[7]);
});
