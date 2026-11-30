// Measures simulation speed: car-steps per second and time per generation.
import { createTrainer, runGeneration } from '../src/core/trainer.js';
import { createLeague, runLeagueGeneration } from '../src/core/league.js';
import { generateTrack } from '../src/core/generator.js';
import { createWorld, createTrafficWorld, stepWorld } from '../src/core/world.js';
import { RULES_FAHREN, RULES_AUSDAUER } from '../src/core/rules.js';
import { CAR } from '../src/core/car.js';

// 1) Raw speed: 60 cars that all stay alive (a trained population), fixed number of world steps.
const trainer = createTrainer({ seed: 1 });
for (let i = 0; i < 25; i++) runGeneration(trainer);
const track = generateTrack(1, 0.5);
const genomes = Array.from({ length: 60 }, () => trainer.champion);
let carSteps = 0;
const t0 = performance.now();
for (let round = 0; round < 5; round++) {
  const world = createWorld(track, RULES_FAHREN, CAR, trainer.sizes, genomes);
  for (let i = 0; i < 400 && !world.done; i++) {
    stepWorld(world);
    for (const car of world.cars) if (car.alive) carSteps++;
  }
}
const seconds = (performance.now() - t0) / 1000;
console.log(`car-steps/s: ${Math.round(carSteps / seconds).toLocaleString('en-US')}`);

// 2) Whole generations, as training runs them (generations 26-35 of seed 1).
const g0 = performance.now();
for (let i = 0; i < 10; i++) runGeneration(trainer);
console.log(`ms/Generation: ${Math.round((performance.now() - g0) / 10)} (Generationen 26-35, Schwierigkeit ${trainer.difficulty})`);

// 3) Endurance, starting from the drivers trained above.
const endurance = createTrainer({ seed: 1, rules: RULES_AUSDAUER, drivers: { genomes: trainer.genomes, sizes: trainer.sizes, difficulty: trainer.difficulty } });
const e0 = performance.now();
for (let i = 0; i < 10; i++) runGeneration(endurance);
console.log(`ms/Generation Ausdauer: ${Math.round((performance.now() - e0) / 10)} (10 Generationen ab trainierten Fahrern)`);

// 4) A league of four teams from the same driver, racing in mixed heats of eight in traffic.
const league = createLeague({ seed: 1, driver: { genome: trainer.champion, sizes: trainer.sizes, difficulty: trainer.difficulty } });

// 5) What traffic costs per car: eight endurance cars alone and in one traffic world.
const team = league.teams[1].trainer;
const eight = team.genomes.slice(0, 8);
function carStepsPerSecond(make) {
  let steps = 0;
  const s0 = performance.now();
  for (let round = 0; round < 3; round++) {
    const world = make();
    for (let i = 0; i < 3000 && !world.done; i++) {
      stepWorld(world);
      for (const car of world.cars) if (car.alive && !car.pit) steps++;
    }
  }
  return Math.round(steps / ((performance.now() - s0) / 1000));
}
const alone = carStepsPerSecond(() => createWorld(league.track, team.rules, team.spec, team.sizes, eight, { seconds: 500 }));
const together = carStepsPerSecond(() => createTrafficWorld(league.track, eight.map((genome) => ({ genome, sizes: team.sizes, rules: team.rules, spec: team.spec })), { seconds: 500 }));
console.log(`car-steps/s Ausdauer allein: ${alone.toLocaleString('en-US')} · im Verkehr: ${together.toLocaleString('en-US')} (8 Autos)`);

const l0 = performance.now();
for (let i = 0; i < 3; i++) runLeagueGeneration(league);
console.log(`s/Generation Liga (4 Teams): ${((performance.now() - l0) / 3000).toFixed(1)}`);
