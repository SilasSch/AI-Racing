// Many cars on one track. They share the track but never affect each other.
import { DT, defaultSeconds } from './rules.js';
import { sense } from './sensors.js';
import { forward, createScratch } from './net.js';
import { createCar, stepCar } from './car.js';
import { locate, wallDistance } from './track.js';
import { genomeLength } from './net.js';
import { createCondition, carCondition, wearAndBurn, hitWall, pitDuration } from './endurance.js';
import { strategyInput, decide } from './strategy.js';
import { blockedAhead, nearbyCars, pitExitClear, resolveContacts, trackOvertakes } from './traffic.js';

/** Length of a genome under `rules`: the driver net, plus the strategy net if the rules have one. */
export function genomeLengthFor(rules, sizes) {
  return genomeLength(sizes) + (rules.strategy ? genomeLength(rules.strategy.sizes) : 0);
}

/** One car at `pose`, with its own rules, car values and net sizes. */
function makeCar(track, pose, genome, rules, spec, sizes) {
  const car = {
    state: createCar(pose),
    genome,
    rules, spec, sizes,
    alive: true,
    endReason: null, // 'wand' | 'stillstand' | 'zeit' | 'runde' | 'schaden' | 'sprit'
    progress: 0, // metres along the centerline since the start line; negative when behind it
    time: 0,
    steps: 0,
    index: pose.index,
    stallMark: 0,
    input: new Float32Array(sizes[0]),
    scratch: createScratch(sizes),
  };
  if (rules.endurance) {
    car.cond = createCondition(rules.endurance);
    car.factors = { grip: 1, power: 1, mass: spec.mass };
    car.laps = 0;
    car.lapStart = 0; // time the running lap began
    car.lastLap = NaN; // seconds
    car.bestLap = NaN;
    car.fuelAtLapStart = car.cond.fuel;
    car.fuelPerLap = NaN; // kg burned in the last lap
    car.decision = null; // last answer of the strategy net
    car.decisions = 0;
    car.nextDecision = track.length - rules.strategy.decideBefore; // progress at which it decides next
    car.pit = null; // { left, fuel, tyres } while standing in the pit
    car.stops = 0;
    car.pitTime = 0; // seconds spent in the pit in total
    car.stints = [{ start: 0, end: null }];
    car.stallAt = Math.round(rules.stall.seconds / DT);
    car.strategyOffset = genomeLength(sizes);
    car.strategyInput = new Float32Array(rules.strategy.sizes[0]);
    car.strategyScratch = createScratch(rules.strategy.sizes);
  }
  return car;
}

function makeWorld(track, rules, spec, sizes, cars, opts) {
  return {
    track, rules, spec, sizes, cars,
    untilLap: Boolean(opts.untilLap),
    time: 0,
    steps: 0,
    done: cars.length === 0,
    spacing: track.length / track.n,
    stallSteps: Math.round(rules.stall.seconds / DT),
    maxSteps: Math.round((opts.untilLap ? rules.lapTimeout : opts.seconds ?? defaultSeconds(rules)) / DT),
  };
}

/**
 * @param {object} track
 * @param {object} rules rule set, e.g. RULES_FAHREN
 * @param {object} spec car spec, e.g. CAR
 * @param {number[]} sizes layer sizes of the driver net
 * @param {Float32Array[]} genomes one car per genome
 * @param {{untilLap?: boolean, seconds?: number}} [opts] untilLap: a car's run ends after its
 *   first full lap; seconds: driving time, instead of the rule set's default
 */
export function createWorld(track, rules, spec, sizes, genomes, opts = {}) {
  const cars = genomes.map((genome) => makeCar(track, track.start, genome, rules, spec, sizes));
  return makeWorld(track, rules, spec, sizes, cars, opts);
}

const GRID_ROW = 10; // metres between rows of the starting grid
const GRID_SIDE = 2.5; // metres left and right of the centerline
const GRID_WALL = 1.5; // the grid keeps at least this far from the wall

/**
 * Starting place `slot` (0..7): two cars per row, row 0 at the start line, each further row
 * 10 m behind, even slots on the left. `offset` is the distance from the start line (≤ 0).
 */
export function gridPose(track, slot) {
  const row = slot >> 1;
  const back = row * GRID_ROW;
  const n = track.n, spacing = track.length / n;
  const index = (((track.start.index - Math.round(back / spacing)) % n) + n) % n;
  const next = (index + 1) % n;
  const heading = Math.atan2(track.ys[next] - track.ys[index], track.xs[next] - track.xs[index]);
  const lateral = Math.min(GRID_SIDE, track.halfWidth - GRID_WALL) * (slot % 2 === 0 ? 1 : -1);
  return {
    x: track.xs[index] - Math.sin(heading) * lateral,
    y: track.ys[index] + Math.cos(heading) * lateral,
    heading, index, offset: back ? -back : 0,
  };
}

/**
 * A world in which the cars meet: cars of different teams (own rules, car values, net sizes)
 * on one track, from a starting grid, seeing and touching each other.
 * @param {{genome:Float32Array, sizes:number[], rules:object, spec:object}[]} entries
 * @param {{seconds?: number, grid?: number[]}} [opts] grid[i]: starting slot of entry i
 */
export function createTrafficWorld(track, entries, opts = {}) {
  const rules = entries[0]?.rules;
  if (!rules || !rules.endurance) throw new Error('A traffic world needs an endurance rule set');
  for (const e of entries) if (e.rules.id !== rules.id) throw new Error('All cars of a traffic world need the same kind of rules');
  const cars = entries.map((e, i) => {
    const pose = gridPose(track, opts.grid ? opts.grid[i] : i);
    const car = makeCar(track, pose, e.genome, e.rules, e.spec, e.sizes);
    car.id = i; // index in the world, for the pair tables
    car.gridOffset = pose.offset;
    car.progress = pose.offset;
    car.stallMark = pose.offset;
    car.contacts = 0; // touches with other cars
    car.overtakes = 0; // cars it passed on track
    car.overtaken = 0; // times it was passed
    return car;
  });
  const world = makeWorld(track, rules, entries[0].spec, entries[0].sizes, cars, opts);
  const n = cars.length;
  world.traffic = { touching: new Uint8Array(n * n), order: new Int8Array(n * n), active: [], pitting: [] };
  return world;
}

function end(car, reason) {
  car.alive = false;
  car.endReason = reason;
}

/**
 * Laps the fuel lasts: at the last full lap's consumption, or before the first full lap at
 * the consumption so far over the distance driven from the car's own place on the grid.
 * NaN while nothing is known (the car has not moved or burned nothing).
 */
function lapsOfFuel(world, car) {
  const fuel = car.cond.fuel;
  if (car.fuelPerLap > 0) return fuel / car.fuelPerLap;
  const burned = car.fuelAtLapStart - fuel;
  const driven = car.progress - (car.gridOffset ?? 0);
  return burned > 0 && driven > 1 ? fuel / (burned / driven * world.track.length) : NaN;
}

/** Asks the strategy net. The pace it names applies at once; the pit call applies at the line. */
function consultStrategy(world, car) {
  const rules = car.rules;
  const tank = rules.endurance.tank;
  const left = (world.maxSteps - car.steps) * DT;
  strategyInput({
    fuelShare: car.cond.fuel / tank,
    wear: car.cond.wear,
    damage: car.cond.damage,
    timeLeftShare: left / rules.raceSeconds[1],
    lapsOfFuel: lapsOfFuel(world, car),
    lastLapRatio: car.lastLap / car.bestLap,
  }, car.strategyInput);
  car.decision = decide(car.genome, car.strategyOffset, car.strategyInput, car.strategyScratch, lapsOfFuel(world, car));
  car.decisions++;
  car.cond.pace = car.decision.pace;
}

function parkAtStart(world, car, speed) {
  const start = world.track.start;
  const state = car.state;
  state.x = start.x;
  state.y = start.y;
  state.heading = start.heading;
  state.vx = speed;
  state.vy = 0;
  state.steer = 0;
  car.index = start.index;
}

function enterPit(world, car) {
  const rules = car.rules;
  const duration = pitDuration(car.cond, car.decision, rules);
  car.pit = { left: duration, fuel: car.decision.fuelTarget * rules.endurance.tank, tyres: car.decision.tyres };
  car.stops++;
  car.stints[car.stints.length - 1].end = car.time;
  parkAtStart(world, car, 0);
}

function leavePit(world, car) {
  const cond = car.cond;
  if (car.pit.fuel > cond.fuel) cond.fuel = car.pit.fuel;
  if (car.pit.tyres) cond.wear = 0;
  cond.damage = 0;
  car.pit = null;
  car.fuelAtLapStart = cond.fuel;
  car.stints.push({ start: car.time, end: null });
  car.stallMark = car.progress;
  car.stallAt = car.steps + world.stallSteps;
  parkAtStart(world, car, car.rules.pit.exitSpeed);
}

/** One DT standing in the pit: only time passes. `clear`: whether the car may leave. */
function stepPit(world, car, clear) {
  car.steps++;
  car.time = car.steps * DT;
  car.pit.left -= DT;
  car.pitTime += DT; // counted as it passes, so a stop cut off by the end counts only what was stood
  if (car.steps >= world.maxSteps) end(car, 'zeit');
  else if (car.pit.left <= 0 && clear) leavePit(world, car);
}

/** The driver net decides, from what the car senses. Returns its outputs. */
function think(world, car, others) {
  if (car.decision === null) consultStrategy(world, car); // once at the start
  const e = car.rules.endurance;
  carCondition(car.cond, car.spec, e, car.factors);
  sense(world.track, car.state, car.rules, car.spec, car.input, car.cond, car.factors, others);
  return forward(car.genome, car.sizes, car.input, car.scratch);
}

/** Moves the car by its commands, wears it, and lets the walls push it back. */
function move(world, car, steer, throttle) {
  const e = car.rules.endurance;
  stepCar(car.state, steer, throttle, car.spec, DT, car.factors);
  wearAndBurn(car.cond, car.state, e, DT);
  hitWall(car.cond, car.state, world.track, car.rules.carRadius, e);
}

const WAITING_SPEED = 2; // m/s: slower than this behind another car counts as waiting

/** After moving: progress, the end of the race, the strategy net, laps and the pit. */
function bookkeep(world, car) {
  const { track, spacing } = world;
  const n = track.n;
  const half = n >> 1;
  const length = track.length;
  const state = car.state;
  const index = locate(track, state.x, state.y, car.index);
  let delta = index - car.index;
  if (delta > half) delta -= n; else if (delta < -half) delta += n;
  car.progress += delta * spacing;
  car.index = index;
  car.steps++;
  car.time = car.steps * DT;
  // In traffic a car that waits behind another one is not stuck: its stall clock starts
  // again for as long as it crawls with the road ahead blocked.
  if (state.vx < WAITING_SPEED && blockedAhead(car)) {
    car.stallMark = car.progress;
    car.stallAt = car.steps + world.stallSteps;
  }

  if (car.cond.fuel <= 0) {
    // An empty tank is the end of the race: no rolling on, no rescue in the pit.
    end(car, 'sprit');
  } else if (car.cond.damage >= 1) {
    end(car, 'schaden');
  } else if (world.untilLap && car.progress >= length) {
    end(car, 'runde');
  } else if (car.steps >= world.maxSteps) {
    end(car, 'zeit');
  } else if (car.steps >= car.stallAt) {
    if (car.progress - car.stallMark < world.rules.stall.minProgress) end(car, 'stillstand');
    car.stallMark = car.progress;
    car.stallAt = car.steps + world.stallSteps;
  }
  if (!car.alive) return;

  if (car.progress >= car.nextDecision) {
    consultStrategy(world, car);
    car.nextDecision += length;
  }
  if (car.progress >= (car.laps + 1) * length) {
    car.laps++;
    car.lastLap = car.time - car.lapStart;
    if (!(car.bestLap <= car.lastLap)) car.bestLap = car.lastLap;
    const burned = car.fuelAtLapStart - car.cond.fuel;
    if (burned > 0) car.fuelPerLap = burned;
    car.lapStart = car.time;
    car.fuelAtLapStart = car.cond.fuel;
    if (car.decision.box) enterPit(world, car);
  }
}

/** One DT for every living car under an endurance rule set, without traffic. */
function stepEndurance(world) {
  const cars = world.cars;
  let alive = 0;
  for (let k = 0; k < cars.length; k++) {
    const car = cars[k];
    if (!car.alive) continue;
    if (car.pit) {
      stepPit(world, car, true);
    } else {
      const out = think(world, car);
      move(world, car, out[0], out[1]);
      bookkeep(world, car);
    }
    if (car.alive) alive++;
  }
  world.steps++;
  world.time = world.steps * DT;
  if (alive === 0) world.done = true;
}

/**
 * One DT with traffic, in phases, so every car sees the others where they are now:
 * all cars sense and decide, then all move, then touching cars are resolved, then each
 * car's bookkeeping runs.
 */
function stepTraffic(world) {
  const cars = world.cars;
  const { active, pitting } = world.traffic;
  active.length = 0;
  pitting.length = 0;
  for (const car of cars) {
    if (!car.alive) continue;
    if (car.pit) pitting.push(car);
    else active.push(car);
  }
  nearbyCars(active, world.rules.rayRange);
  for (const car of active) {
    const out = think(world, car, car.near);
    car.command = car.command ?? new Float32Array(2);
    car.command[0] = out[0];
    car.command[1] = out[1];
  }
  for (const car of active) move(world, car, car.command[0], car.command[1]);
  resolveContacts(active, world.traffic.touching, cars.length, world.traffic.impacts);
  // A car pushed into the wall by another one meets the wall now.
  for (const car of active) {
    if (!car.pushed) continue;
    car.pushed = false;
    hitWall(car.cond, car.state, world.track, car.rules.carRadius, car.rules.endurance);
  }
  for (const car of active) bookkeep(world, car);
  // Cars in the pit last, so the light sees every car where it is now, one that just left too.
  for (const car of pitting) stepPit(world, car, pitExitClear(world, car));
  trackOvertakes(world);
  let alive = 0;
  for (const car of cars) if (car.alive) alive++;
  world.steps++;
  world.time = world.steps * DT;
  if (alive === 0) world.done = true;
}

/** Advances every living car by one DT. */
export function stepWorld(world) {
  if (world.done) return;
  if (world.traffic) { stepTraffic(world); return; }
  if (world.rules.endurance) { stepEndurance(world); return; }
  const { track, rules, spec, sizes, cars, spacing } = world;
  const n = track.n;
  const half = n >> 1;
  let alive = 0;
  for (let k = 0; k < cars.length; k++) {
    const car = cars[k];
    if (!car.alive) continue;
    const state = car.state;

    sense(track, state, rules, spec, car.input);
    const out = forward(car.genome, sizes, car.input, car.scratch);
    stepCar(state, out[0], out[1], spec, DT);

    const index = locate(track, state.x, state.y, car.index);
    let delta = index - car.index;
    if (delta > half) delta -= n; else if (delta < -half) delta += n;
    car.progress += delta * spacing;
    car.index = index;
    car.steps++;
    car.time = car.steps * DT;

    if (wallDistance(track, state.x, state.y) <= rules.carRadius) {
      end(car, 'wand');
    } else if (world.untilLap && car.progress >= track.length) {
      end(car, 'runde');
    } else if (car.steps >= world.maxSteps) {
      end(car, 'zeit');
    } else if (car.steps % world.stallSteps === 0) {
      if (car.progress - car.stallMark < rules.stall.minProgress) end(car, 'stillstand');
      car.stallMark = car.progress;
    }
    if (car.alive) alive++;
  }
  world.steps++;
  world.time = world.steps * DT;
  if (alive === 0) world.done = true;
}

export function runToEnd(world) {
  while (!world.done) stepWorld(world);
}
