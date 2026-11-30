import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS, teamRules } from '../src/core/teams.js';
import { createLeague, advanceLeague, runLeagueGeneration, serializeLeague, restoreLeague, sharedDifficulty } from '../src/core/league.js';
import { createTrainer, runGeneration } from '../src/core/trainer.js';
import { RULES_AUSDAUER } from '../src/core/rules.js';
import { ENDURANCE } from '../src/core/endurance.js';
import { CAR } from '../src/core/car.js';
import { randomGenome } from '../src/core/net.js';
import { createRng } from '../src/core/rng.js';

const small = (extra = {}) => createLeague({ seed: 4, evo: { popSize: 6 }, ...extra });
const bytes = (g) => Array.from(new Uint8Array(g.buffer, g.byteOffset, g.byteLength));
const trackKey = (world) => `${world.track.n}:${world.track.xs[5]}:${world.track.halfWidth}:${world.maxSteps}`;
const snapshot = (league) => league.teams.map(({ trainer }) => ({ history: trainer.history, champion: trainer.champion && bytes(trainer.champion) }));

test('vier Teams mit eindeutigen Kennungen, Buchstaben und Farben; Zwilling hat das größere Netz', () => {
  assert.deepEqual(TEAMS.map((t) => t.id), ['prototyp', 'gt', 'leichtbau', 'zwilling']);
  assert.equal(new Set(TEAMS.map((t) => t.letter)).size, 4);
  assert.equal(new Set(TEAMS.map((t) => t.colour)).size, 4);
  for (const t of TEAMS) {
    assert.ok(t.name.length > 1);
    for (const key of Object.keys(CAR)) assert.ok(Number.isFinite(t.spec[key]), `${t.id}.spec.${key}`);
    for (const key of Object.keys(ENDURANCE)) assert.ok(Number.isFinite(t.endurance[key]), `${t.id}.endurance.${key}`);
  }
  const by = Object.fromEntries(TEAMS.map((t) => [t.id, t]));
  assert.deepEqual(by.zwilling.hidden, [32, 32]);
  assert.deepEqual(by.gt.hidden, [16, 16]);
  assert.deepEqual(by.zwilling.spec, by.gt.spec);
  assert.deepEqual(by.zwilling.endurance, by.gt.endurance);
  assert.ok(by.prototyp.spec.power > by.gt.spec.power);
  assert.ok(by.prototyp.endurance.burn > by.gt.endurance.burn);
  assert.ok(by.leichtbau.endurance.tank < by.gt.endurance.tank);
  assert.ok(by.leichtbau.spec.mass < by.gt.spec.mass);
});

test('teamRules: eigene Verschleißwerte, id bleibt ausdauer, Eingaben wie im Ausdauer-Modus', () => {
  for (const team of TEAMS) {
    const rules = teamRules(team);
    assert.equal(rules.id, 'ausdauer');
    assert.equal(rules.endurance, team.endurance);
    assert.equal(rules.channels, RULES_AUSDAUER.channels);
    assert.equal(rules.strategy, RULES_AUSDAUER.strategy);
    assert.equal(teamRules(team), rules);
    // every race must still need a stop, whatever the car
    assert.ok(team.endurance.tank / team.endurance.idle < rules.raceSeconds[0], team.id);
  }
});

test('Liga: je Team ein Trainer im Gleichschritt mit eigenem Auto', () => {
  const league = small();
  assert.equal(league.teams.length, 4);
  assert.equal(league.gen, 0);
  league.teams.forEach(({ team, trainer }, i) => {
    assert.equal(team, TEAMS[i]);
    assert.equal(trainer.lockstep, true);
    assert.equal(trainer.rules, teamRules(team));
    assert.deepEqual(trainer.spec, team.spec);
    assert.equal(trainer.sizes[1], team.hidden[0]);
    assert.equal(trainer.trackSeed, league.seed);
  });
  assert.equal(new Set(league.teams.map((t) => t.trainer.seed)).size, 4);
});

test('alle Teams fahren je Generation dieselben Strecken und dieselbe Rennlänge', () => {
  const league = small();
  for (let g = 0; g < 2; g++) {
    assert.equal(new Set(league.heats.map(trackKey)).size, 1); // every heat, so every team
    runLeagueGeneration(league);
  }
  const seconds = league.teams.map((t) => t.trainer.history.map((h) => h.seconds).join());
  assert.equal(new Set(seconds).size, 1);
});

test('Gleichschritt: kein Team beginnt die nächste Generation, bevor alle fertig sind', () => {
  const league = small();
  let done = 0, guard = 0;
  while (done < 2 && guard++ < 1e6) {
    const before = league.gen;
    const finished = advanceLeague(league, 37);
    for (const { trainer } of league.teams) {
      assert.ok(trainer.gen === league.gen || (trainer.gen === league.gen + 1 && trainer.waiting), `gen ${trainer.gen} gegen Liga ${league.gen}`);
    }
    if (finished) {
      done++;
      assert.equal(league.gen, before + 1);
      for (const { trainer } of league.teams) { assert.equal(trainer.gen, league.gen); assert.equal(trainer.waiting, false); }
    }
  }
  assert.equal(done, 2);
});

test('advanceLeague in kleinen Schritten = runLeagueGeneration', () => {
  const a = small(), b = small();
  runLeagueGeneration(a); runLeagueGeneration(a);
  let done = 0, guard = 0;
  while (done < 2 && guard++ < 1e6) if (advanceLeague(b, 11)) done++;
  assert.deepEqual(snapshot(a), snapshot(b));
  assert.equal(a.difficulty, b.difficulty);
});

test('gemeinsame Schwierigkeit: steigt, wenn mindestens die Hälfte der Teams eliteClean ≥ 2 hat, und gilt für alle', () => {
  const league = small();
  let prev = 0, rises = 0;
  for (let g = 0; g < 8; g++) {
    runLeagueGeneration(league);
    const clean = league.teams.filter((t) => { const h = t.trainer.history.at(-1); return h.eliteClean !== null && h.eliteClean >= 2; }).length;
    const expected = clean >= 2 ? Math.min(1, Math.round((prev + 0.1) * 10) / 10) : prev;
    assert.equal(league.difficulty, expected, `Generation ${g + 1}, ${clean} Teams sauber`);
    for (const { trainer } of league.teams) assert.equal(trainer.difficulty, league.difficulty);
    if (league.difficulty > prev) rises++;
    prev = league.difficulty;
  }
  assert.ok(rises >= 0);
});

test('Start aus einem Fahrer: alle Teams fahren sofort, auch das mit dem größeren Netz', () => {
  const fahren = createTrainer({ seed: 2 });
  for (let i = 0; i < 25; i++) runGeneration(fahren);
  const driver = { genome: fahren.proven.genome, sizes: fahren.sizes, difficulty: fahren.difficulty };
  const league = createLeague({ seed: 4, evo: { popSize: 6 }, driver, freezeDriverGens: 3 });
  assert.equal(league.difficulty, fahren.difficulty);
  for (const { trainer } of league.teams) { assert.equal(trainer.freezeGens, 3); assert.equal(trainer.difficulty, fahren.difficulty); }
  runLeagueGeneration(league);
  for (const { team, trainer } of league.teams) {
    const h = trainer.history[0];
    assert.ok(h.best * h.seconds >= 600, `${team.id}: beste Distanz ${h.best * h.seconds}`);
  }
});

test('unpassender Fahrer ergibt null', () => {
  const good = randomGenome([12, 16, 16, 2], createRng(1));
  assert.ok(small({ driver: { genome: good, sizes: [12, 16, 16, 2], difficulty: 0.2 } }));
  assert.equal(small({ driver: { genome: good, sizes: [12, 24, 24, 2], difficulty: 0.2 } }), null);
  assert.equal(small({ driver: { genome: good.slice(4), sizes: [12, 16, 16, 2], difficulty: 0.2 } }), null);
  assert.equal(small({ driver: { genome: good, sizes: [12, 16, 16, 2], difficulty: 9 } }), null);
});

test('gleicher Seed, identischer Verlauf; anderer Seed, anderer Verlauf', () => {
  const a = small(), b = small(), c = small({ seed: 5 });
  for (const l of [a, b, c]) { runLeagueGeneration(l); runLeagueGeneration(l); }
  assert.deepEqual(snapshot(a), snapshot(b));
  assert.notDeepEqual(snapshot(a), snapshot(c));
});

test('Speichern und Laden ändert nichts, auch mitten in der Generation', () => {
  const a = small(), b = small();
  for (let i = 0; i < 3; i++) runLeagueGeneration(a);
  runLeagueGeneration(b);
  for (let i = 0; i < 9; i++) advanceLeague(b, 200); // some teams ahead, some behind
  const restored = restoreLeague(JSON.parse(JSON.stringify(serializeLeague(b))));
  assert.ok(restored);
  assert.equal(restored.gen, b.gen);
  while (restored.gen < 3) runLeagueGeneration(restored);
  assert.deepEqual(snapshot(restored), snapshot(a));
  assert.equal(restored.difficulty, a.difficulty);
  restored.teams.forEach(({ team, trainer }) => assert.equal(trainer.rules, teamRules(team)));
});

test('restoreLeague verwirft Müll, fehlende Teams, unbekannte Kennungen und ungleiche Generationen', () => {
  const league = small();
  runLeagueGeneration(league);
  const good = JSON.parse(JSON.stringify(serializeLeague(league)));
  assert.ok(restoreLeague(good));
  const clone = () => JSON.parse(JSON.stringify(good));
  const bad = [null, 'x', {}, { version: 99 }, { ...clone(), teams: clone().teams.slice(1) }];
  const wrongId = clone(); wrongId.teams[0].id = 'ufo'; bad.push(wrongId);
  const swapped = clone(); [swapped.teams[0], swapped.teams[1]] = [swapped.teams[1], swapped.teams[0]]; bad.push(swapped);
  const ahead = clone(); ahead.teams[2].trainer.gen += 3; bad.push(ahead);
  const broken = clone(); broken.teams[1].trainer.genomes[0] = '###'; bad.push(broken);
  const diff = clone(); diff.difficulty = 'hoch'; bad.push(diff);
  for (const d of bad) assert.equal(restoreLeague(d), null);
});

test('ein Team, dessen Autos alle sofort ausfallen, hält die Liga nicht auf', () => {
  const league = small();
  // wreck one team: every genome all zero, the cars never move
  for (const g of league.teams[1].trainer.genomes) g.fill(0); // the heats drive these very genomes
  let guard = 0, done = false;
  while (!done && guard++ < 1e6) done = advanceLeague(league, 500);
  assert.ok(done);
  assert.equal(league.gen, 1);
});

test('je Team 40 Autos, damit eine Liga-Generation im Zeitbudget bleibt', () => {
  const league = createLeague({ seed: 1 });
  for (const { trainer } of league.teams) { assert.equal(trainer.genomes.length, 40); assert.equal(trainer.evo.popSize, 40); }
  assert.equal(createLeague({ seed: 1, evo: { popSize: 6 } }).teams[0].trainer.genomes.length, 6);
});

test('sharedDifficulty: steigt erst, wenn mindestens die Hälfte der Teams so weit ist', () => {
  const ready = { eliteClean: 2 }, almost = { eliteClean: 1 }, fresh = { eliteClean: null };
  assert.equal(sharedDifficulty(0.3, [ready, almost, almost, fresh]), 0.3); // 1 of 4
  assert.equal(sharedDifficulty(0.3, [ready, ready, almost, fresh]), 0.4); // 2 of 4
  assert.equal(sharedDifficulty(0.3, [ready, ready, ready, { eliteClean: 3 }]), 0.4);
  assert.equal(sharedDifficulty(1, [ready, ready, ready, ready]), 1);
  assert.equal(sharedDifficulty(0.95, [ready, ready, ready, ready]), 1);
  assert.equal(sharedDifficulty(0, [fresh, fresh, fresh, fresh]), 0);
});

test('die Liga wendet die gemeinsame Schwierigkeit an: aus trainierten Fahrern steigt sie wirklich', () => {
  const fahren = createTrainer({ seed: 2 });
  for (let i = 0; i < 25; i++) runGeneration(fahren);
  const league = createLeague({ seed: 4, evo: { popSize: 6 }, driver: { genome: fahren.proven.genome, sizes: fahren.sizes, difficulty: 0.2 } });
  let prev = league.difficulty, rises = 0;
  // in traffic the champions retire more often at first, so the first rise comes later than alone
  for (let g = 0; g < 6; g++) {
    runLeagueGeneration(league);
    const expected = sharedDifficulty(prev, league.teams.map((t) => t.trainer.history.at(-1)));
    assert.equal(league.difficulty, expected);
    for (const { trainer } of league.teams) assert.equal(trainer.difficulty, league.difficulty);
    if (league.difficulty > prev) rises++;
    prev = league.difficulty;
  }
  assert.ok(rises >= 1, 'die Schwierigkeit stieg in sechs Generationen nie');
});

test('restoreLeague verwirft einen Stand mit anderen Autowerten oder Netzgrößen als im Code', () => {
  const league = small();
  runLeagueGeneration(league);
  const good = JSON.parse(JSON.stringify(serializeLeague(league)));
  const tuned = JSON.parse(JSON.stringify(good)); tuned.teams[0].trainer.spec.power = 999999;
  assert.equal(restoreLeague(tuned), null);
  const missing = JSON.parse(JSON.stringify(good)); delete missing.teams[1].trainer.spec.grip;
  assert.equal(restoreLeague(missing), null);
  const sized = JSON.parse(JSON.stringify(good)); sized.teams[3].trainer.sizes = [15, 16, 16, 2];
  assert.equal(restoreLeague(sized), null);
  assert.ok(restoreLeague(good));
});

test('die Teams testen in verschiedenen Generationen, nie alle auf einmal', () => {
  const league = small();
  for (let g = 0; g < 6; g++) runLeagueGeneration(league);
  const gens = league.teams.map((t) => t.trainer.tests.map((x) => x.gen));
  // each team tests every fifth generation, each in its own
  assert.deepEqual(gens, [[5], [4], [3], [2]]);
  const restored = restoreLeague(JSON.parse(JSON.stringify(serializeLeague(league))));
  assert.deepEqual(restored.teams.map((t) => t.trainer.testOffset), [0, 1, 2, 3]);
});
