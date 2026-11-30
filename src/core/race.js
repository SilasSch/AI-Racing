// A race: one car per team on the same track at the same time. With traffic all cars share
// one world, start from a grid and can touch and pass each other. As a ghost race the cars
// do not affect each other, so each runs in a world of its own and the race compares them.
import { DT } from './rules.js';
import { createWorld, createTrafficWorld, stepWorld } from './world.js';

/**
 * @param {object} track a track no team has trained on
 * @param {{team:object, genome:Float32Array, sizes:number[], rules:object, spec:object}[]} entries
 * @param {number} seconds race time
 * @param {{traffic?:boolean, grid?:number[]}} [opts] traffic: one shared world; grid[i]: the
 *   grid slot of entry i (default: the order of the entries)
 */
export function createRace(track, entries, seconds, opts = {}) {
  const traffic = Boolean(opts.traffic) && entries.length > 0;
  let list;
  if (traffic) {
    const world = createTrafficWorld(track, entries, { seconds, grid: opts.grid });
    list = entries.map((entry, i) => ({ team: entry.team, world, car: world.cars[i] }));
  } else {
    list = entries.map((entry) => {
      const world = createWorld(track, entry.rules, entry.spec, entry.sizes, [entry.genome], { seconds });
      return { team: entry.team, world, car: world.cars[0] };
    });
  }
  const worlds = [...new Set(list.map((entry) => entry.world))];
  return { track, seconds, traffic, time: 0, steps: 0, done: list.length === 0, entries: list, worlds };
}

/** One time step for every car. The race is done when no car is running any more. */
export function stepRace(race) {
  if (race.done) return;
  let running = 0;
  for (const world of race.worlds) {
    if (!world.done) stepWorld(world);
    if (!world.done) running++;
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
 * retired ones by distance. Equal distances keep the order of the entries. The distance
 * counts from the start line, as one sees it: a car from the second row starts 10 m back.
 */
export function standings(race) {
  const rows = race.entries.map((entry, index) => {
    const car = entry.car;
    const tank = car.rules.endurance.tank;
    const state = status(car);
    return {
      team: entry.team,
      index,
      retired: state !== 'fährt' && state !== 'box' && state !== 'ziel',
      at: car.progress, // may be below 0 on the grid
      distance: car.progress > 0 ? car.progress : 0,
      overtakes: car.overtakes ?? 0, // passes on track
      overtaken: car.overtaken ?? 0, // times it was passed
      contacts: car.contacts ?? 0,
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
  rows.sort((a, b) => (a.retired - b.retired) || (b.at - a.at) || (a.index - b.index));
  const lead = rows.length ? rows[0].at : 0;
  rows.forEach((row, i) => {
    row.position = i + 1;
    row.gap = lead - row.at;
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
  const same = (a, b) => a === b || (a.length === b.length && a.every((v, i) => v === b[i]));
  for (const extra of [trainer.proven?.genome, trainer.champion]) {
    // The champion is a copy of the first elite; do not let the same car qualify twice.
    if (extra && !list.some((g) => same(g, extra))) list.push(extra);
  }
  return list;
}

/**
 * Qualifying: every candidate of every team drives every track for the race time. A team's
 * car with the fewest retirements wins, then the one with the most distance, then the earlier
 * candidate. One generation's champion is often a lucky car; this picks the one that holds up.
 * It only chooses among cars evolution produced and changes none of them.
 *
 * This is the stepwise form: it takes seconds of computing, so a page can spread it over
 * frames, show `progress` and drop it at any time.
 * @param {{candidates:Float32Array[], sizes:number[], rules:object, spec:object}[]} teams
 * @param {object[]} tracks tracks that are neither training tracks nor the race track
 * @param {number} seconds
 * @param {(world:object) => void} [prepare] called on each fresh world (tests use it)
 */
export function startQualifying(teams, tracks, seconds, prepare) {
  const jobs = [];
  teams.forEach((team, t) => team.candidates.forEach((genome, c) => tracks.forEach((track) => jobs.push({ t, c, genome, track }))));
  const q = {
    teams, seconds, prepare, jobs, next: 0, world: null,
    results: teams.map((team) => team.candidates.map(() => ({ retired: 0, distance: 0 }))),
    picks: null, // per team { genome, index, results }, or null for a team without candidates
    done: false,
    progress: 0,
  };
  if (!jobs.length) finishQualifying(q);
  return q;
}

function finishQualifying(q) {
  q.picks = q.results.map((results, t) => {
    if (!results.length) return null;
    let best = 0;
    for (let i = 1; i < results.length; i++) {
      const a = results[i], b = results[best];
      if (a.retired < b.retired || (a.retired === b.retired && a.distance > b.distance)) best = i;
    }
    return { genome: q.teams[t].candidates[best], index: best, results };
  });
  q.done = true;
  q.progress = 1;
}

/**
 * Advances a qualifying by at most `maxSteps` simulation steps.
 * @returns {boolean} true once every run is done and `picks` is filled
 */
export function advanceQualifying(q, maxSteps) {
  let left = maxSteps;
  while (!q.done && left > 0) {
    const job = q.jobs[q.next];
    if (!q.world) {
      const team = q.teams[job.t];
      q.world = createWorld(job.track, team.rules, team.spec, team.sizes, [job.genome], { seconds: q.seconds });
      if (q.prepare) q.prepare(q.world);
    }
    while (!q.world.done && left > 0) { stepWorld(q.world); left--; }
    if (q.world.done) {
      const car = q.world.cars[0];
      const result = q.results[job.t][job.c];
      if (car.endReason !== 'zeit') result.retired++;
      if (car.progress > 0) result.distance += car.progress;
      q.world = null;
      q.next++;
      if (q.next >= q.jobs.length) { finishQualifying(q); break; }
    }
    q.progress = Math.min(0.999, (q.next + (q.world ? q.world.steps / q.world.maxSteps : 0)) / q.jobs.length);
  }
  return q.done;
}

/**
 * Qualifying of one team in one go.
 * @returns {{genome:Float32Array, index:number, results:{retired:number, distance:number}[]}|null}
 */
export function qualify(candidates, base, tracks, seconds, prepare) {
  if (!candidates.length) return null;
  const q = startQualifying([{ candidates, ...base }], tracks, seconds, prepare);
  while (!advanceQualifying(q, 1 << 20)) { /* keep going */ }
  return q.picks[0];
}
