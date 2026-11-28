// A ghost race: one car per team on the same track at the same time. The cars do not
// affect each other, so each runs in a world of its own and the race compares them.
import { DT } from './rules.js';
import { createWorld, stepWorld } from './world.js';

/**
 * @param {object} track a track no team has trained on
 * @param {{team:object, genome:Float32Array, sizes:number[], rules:object, spec:object}[]} entries
 * @param {number} seconds race time
 */
export function createRace(track, entries, seconds) {
  const list = entries.map((entry) => {
    const world = createWorld(track, entry.rules, entry.spec, entry.sizes, [entry.genome], { seconds });
    return { team: entry.team, world, car: world.cars[0] };
  });
  return { track, seconds, time: 0, steps: 0, done: list.length === 0, entries: list };
}

/** One time step for every car. The race is done when no car is running any more. */
export function stepRace(race) {
  if (race.done) return;
  let running = 0;
  for (const entry of race.entries) {
    if (!entry.world.done) stepWorld(entry.world);
    if (!entry.world.done) running++;
  }
  race.steps++;
  race.time = race.steps * DT;
  if (running === 0) race.done = true;
}

export function runRace(race) {
  while (!race.done) stepRace(race);
}

function status(car) {
  if (car.alive) return car.pit ? 'box' : 'fährt';
  return car.endReason === 'zeit' ? 'ziel' : car.endReason; // 'schaden' | 'sprit' | 'stillstand'
}

/**
 * The order of the race right now: cars that have not retired by distance, then the
 * retired ones by distance. Equal distances keep the order of the entries.
 */
export function standings(race) {
  const rows = race.entries.map((entry, index) => {
    const car = entry.car;
    const tank = entry.world.rules.endurance.tank;
    const state = status(car);
    return {
      team: entry.team,
      index,
      retired: state !== 'fährt' && state !== 'box' && state !== 'ziel',
      distance: car.progress > 0 ? car.progress : 0,
      laps: car.laps,
      stint: car.stints.length,
      fuel: car.cond.fuel / tank,
      tyres: 1 - (car.cond.wear < 1 ? car.cond.wear : 1),
      damage: car.cond.damage,
      stops: car.stops,
      inPit: Boolean(car.pit),
      status: state,
    };
  });
  rows.sort((a, b) => (a.retired - b.retired) || (b.distance - a.distance) || (a.index - b.index));
  const lead = rows.length ? rows[0].distance : 0;
  rows.forEach((row, i) => {
    row.position = i + 1;
    row.gap = lead - row.distance;
  });
  return rows;
}

/**
 * For the strategy chart: each car's stints over the race time, the times of its pit
 * stops, and the time it retired (or null).
 */
export function stintBars(race) {
  return race.entries.map((entry) => {
    const car = entry.car;
    const now = car.alive ? race.time : car.time;
    const stints = car.stints.map((s) => ({ start: s.start, end: s.end === null ? now : s.end }));
    const stops = car.stints.filter((s) => s.end !== null).map((s) => s.end);
    const out = !car.alive && car.endReason !== 'zeit' ? car.time : null;
    return { team: entry.team, stints, stops, out };
  });
}

/**
 * The cars a team may choose from for a race: the best of the last generation, which sit
 * unchanged at the front of the population, plus the champion and the best-tested car.
 */
export function raceCandidates(trainer) {
  const list = trainer.gen > 0 ? trainer.genomes.slice(0, trainer.evo.elites) : [];
  for (const extra of [trainer.proven?.genome, trainer.champion]) {
    if (extra && !list.includes(extra)) list.push(extra);
  }
  return list;
}

/**
 * Qualifying: every candidate drives every track for the race time. The car with the fewest
 * retirements wins, then the one with the most distance, then the earlier candidate.
 * One generation's champion is often a lucky car; this picks the one that holds up.
 * @param {Float32Array[]} candidates
 * @param {{sizes:number[], rules:object, spec:object}} base
 * @param {object[]} tracks tracks that are neither training tracks nor the race track
 * @param {number} seconds
 * @param {(world:object) => void} [prepare] called on each fresh world (tests use it)
 * @returns {{genome:Float32Array, index:number, results:{retired:number, distance:number}[]}|null}
 */
export function qualify(candidates, base, tracks, seconds, prepare) {
  if (!candidates.length) return null;
  const results = candidates.map((genome) => {
    let retired = 0, distance = 0;
    for (const track of tracks) {
      const world = createWorld(track, base.rules, base.spec, base.sizes, [genome], { seconds });
      if (prepare) prepare(world);
      while (!world.done) stepWorld(world);
      const car = world.cars[0];
      if (car.endReason !== 'zeit') retired++;
      if (car.progress > 0) distance += car.progress;
    }
    return { retired, distance };
  });
  let best = 0;
  for (let i = 1; i < results.length; i++) {
    const a = results[i], b = results[best];
    if (a.retired < b.retired || (a.retired === b.retired && a.distance > b.distance)) best = i;
  }
  return { genome: candidates[best], index: best, results };
}
