// Trainer: runs generations, raises the difficulty, and measures the champion
// on test tracks that training never uses.
import { createRng, hashSeed, normalizeSeed } from './rng.js';
import { genomeLength, randomGenome } from './net.js';
import { generateTrack } from './generator.js';
import { CAR } from './car.js';
import { RULES_FAHREN, RULES_AUSDAUER, defaultSeconds } from './rules.js';
import { createWorld, stepWorld, runToEnd, genomeLengthFor } from './world.js';
import { EVO_DEFAULTS, nextGeneration } from './evolution.js';

export const TRACKS_PER_GEN = 3;
export const TEST_EVERY = 5;
export const TEST_COUNT = 20;
// Recommended length of the frozen-driver phase when endurance starts from a trained driver.
// Measured in docs/stufe-2-nachweis.md: without it the strategy net learns to pit every lap.
export const FREEZE_DRIVER_GENS = 40;
export const DIFFICULTY_STEP = 0.1;
export const CLEAN_NEEDED = 2; // of TRACKS_PER_GEN: the majority
const VERSION = 1;
const RULE_SETS = { [RULES_FAHREN.id]: RULES_FAHREN, [RULES_AUSDAUER.id]: RULES_AUSDAUER };

/** The rule set with this id, or undefined. Saved states name their rule set by id. */
export function ruleSet(id) {
  return Object.hasOwn(RULE_SETS, id) ? RULE_SETS[id] : undefined;
}

/** Driving time of generation `gen`: fixed, or drawn from the rule set's range. */
export function pickSeconds(rules, seed, gen) {
  const [min, max] = rules.raceSeconds;
  if (min === max) return min;
  return createRng(hashSeed(5, seed, gen)).range(min, max);
}

/** Training track seeds never have the top bit set ... */
export function trainingTrackSeed(seed, gen, k) {
  return hashSeed(1, seed, gen, k) & 0x7fffffff;
}

/** ... and test track seeds always do, so the two sets cannot overlap. */
export function testTrackSeed(i) {
  return (hashSeed(2, i) | 0x80000000) >>> 0;
}

let cachedTestTracks = null;

/** The 20 fixed test tracks, easiest to hardest. Independent of any trainer seed. */
export function testTracks() {
  if (!cachedTestTracks) {
    cachedTestTracks = [];
    for (let i = 0; i < TEST_COUNT; i++) {
      cachedTestTracks.push(generateTrack(testTrackSeed(i), i / (TEST_COUNT - 1)));
    }
  }
  return cachedTestTracks;
}

export const VALIDATION_COUNT = 100;

/** Seeds of the control set. Top bit set like the test set, different hash stream. */
export function validationTrackSeed(i) {
  return (hashSeed(4, i) | 0x80000000) >>> 0;
}

let cachedValidationTracks = null;

/**
 * 100 further tracks, easiest to hardest, that nothing in training or in picking
 * `proven` ever looks at. A result on these is an unbiased measurement.
 */
export function validationTracks() {
  if (!cachedValidationTracks) {
    cachedValidationTracks = [];
    for (let i = 0; i < VALIDATION_COUNT; i++) {
      cachedValidationTracks.push(generateTrack(validationTrackSeed(i), i / (VALIDATION_COUNT - 1)));
    }
  }
  return cachedValidationTracks;
}

function startTrack(trainer) {
  trainer.raceSeconds = pickSeconds(trainer.rules, trainer.trackSeed, trainer.gen);
  if (trainer.external) return; // whoever drives the cars builds the worlds
  const seed = trainingTrackSeed(trainer.trackSeed, trainer.gen, trainer.trackIndex);
  const track = generateTrack(seed, trainer.difficulty);
  trainer.world = createWorld(track, trainer.rules, trainer.spec, trainer.sizes, trainer.genomes, { seconds: trainer.raceSeconds });
}

function resetAccumulators(trainer) {
  const count = trainer.genomes.length;
  trainer.trackIndex = 0;
  trainer.distance = new Float64Array(count);
  trainer.cleanRuns = new Uint8Array(count);
  if (trainer.rules.endurance) {
    trainer.stops = new Float64Array(count);
    trainer.laps = new Float64Array(count);
    trainer.retired = new Uint8Array(count);
  }
  if (trainer.external) { // driven in traffic
    trainer.contacts = new Float64Array(count);
    trainer.overtakes = new Float64Array(count);
  }
}

const TTC_INDEX = 12; // where the time-to-wall input sits in every rule set that has it

/**
 * Inserts an input with weight zero at position `at` into the driver net at the start of
 * `genome`. Whatever follows the driver net (a strategy net) is kept as it is.
 * The driver computes exactly what it computed before, whatever the new input says.
 */
export function insertInput(genome, sizes, at) {
  const nin = sizes[0], hidden = sizes[1];
  const oldFirst = (nin + 1) * hidden;
  const out = new Float32Array(genome.length + hidden);
  let p = 0, q = 0;
  for (let j = 0; j < hidden; j++) {
    for (let i = 0; i <= nin; i++) { // nin weights and the bias
      if (i === at) q++; // the new input's weight stays 0
      out[q++] = genome[p++];
    }
  }
  out.set(genome.subarray(oldFirst), q);
  return out;
}

/**
 * A driver net with more inputs and wider hidden layers that computes exactly what the
 * original computes: old weights stay where they belong, everything new starts at zero.
 * A new hidden node then outputs zero and nothing listens to it, until mutation changes that.
 * @returns {Float32Array|null} null if the nets do not fit together
 */
export function widenDriver(genome, fromSizes, toSizes) {
  if (!genome || !Array.isArray(fromSizes) || !Array.isArray(toSizes)) return null;
  const layers = fromSizes.length;
  if (layers !== toSizes.length || fromSizes[layers - 1] !== toSizes[layers - 1]) return null;
  for (let l = 0; l < layers; l++) if (toSizes[l] < fromSizes[l]) return null;
  if (genome.length !== genomeLength(fromSizes)) return null;
  const out = new Float32Array(genomeLength(toSizes));
  let p = 0, q = 0;
  for (let l = 1; l < layers; l++) {
    const oldIn = fromSizes[l - 1], newIn = toSizes[l - 1];
    for (let j = 0; j < toSizes[l]; j++) {
      if (j < fromSizes[l]) {
        for (let i = 0; i < oldIn; i++) out[q + i] = genome[p + i];
        out[q + newIn] = genome[p + oldIn]; // bias
        p += oldIn + 1;
      }
      q += newIn + 1;
    }
  }
  for (let i = 0; i < out.length; i++) if (!Number.isFinite(out[i])) return null;
  return out;
}

/**
 * A driver net with more inputs: the weights of the inputs it already had stay,
 * the new inputs start at weight zero, so it drives exactly as before.
 * @returns {Float32Array|null} null if the nets do not fit together
 */
export function expandDriver(genome, fromSizes, toSizes) {
  if (!genome || !Array.isArray(fromSizes) || !Array.isArray(toSizes)) return null;
  if (fromSizes.length !== toSizes.length || toSizes[0] < fromSizes[0]) return null;
  for (let l = 1; l < fromSizes.length; l++) if (fromSizes[l] !== toSizes[l]) return null;
  if (genome.length !== genomeLength(fromSizes)) return null;
  const out = new Float32Array(genomeLength(toSizes));
  const oldIn = fromSizes[0], newIn = toSizes[0], hidden = fromSizes[1];
  let p = 0, q = 0;
  for (let j = 0; j < hidden; j++) {
    for (let i = 0; i < oldIn; i++) out[q + i] = genome[p + i];
    out[q + newIn] = genome[p + oldIn]; // bias
    p += oldIn + 1;
    q += newIn + 1;
  }
  out.set(genome.subarray(p), q);
  for (let i = 0; i < out.length; i++) if (!Number.isFinite(out[i])) return null;
  return out;
}

/**
 * @param {{seed?:unknown, rules?:object, spec?:object, hidden?:number[], evo?:object,
 *   drivers?:{genomes:Float32Array[], sizes:number[], difficulty:number}, freezeDriverGens?:number}} [opts]
 *   drivers: start from driver nets trained under another rule set instead of random ones.
 *   Each car gets one of them in turn; nets the rule set adds (strategy) start random.
 *   freezeDriverGens: for this many generations only the strategy net evolves. A trained
 *   driver then gives every car the same driving, so differences come from strategy alone.
 *   external: the trainer builds no worlds of its own. Whoever drives its cars (the league,
 *   in traffic) reports each run with recordRun and each finished track with endTrack.
 * @returns the trainer, or null if `drivers` was given and does not fit
 */
export function createTrainer(opts = {}) {
  const rules = opts.rules ?? RULES_FAHREN;
  const evo = { ...EVO_DEFAULTS, ...(opts.evo ?? {}) };
  const seed = normalizeSeed(opts.seed ?? 1);
  const drivers = opts.drivers;
  let hidden = opts.hidden ?? [16, 16];
  if (drivers) {
    if (!Array.isArray(drivers.genomes) || !drivers.genomes.length || !Array.isArray(drivers.sizes)) return null;
    if (!(drivers.difficulty >= 0 && drivers.difficulty <= 1)) return null;
    hidden = opts.hidden ?? drivers.sizes.slice(1, -1); // a wider net may start from a narrower driver
  }
  const sizes = [rules.channels.length, ...hidden, 2];
  const rng = createRng(hashSeed(3, seed));
  const genomes = [];
  for (let i = 0; i < evo.popSize; i++) {
    let driver;
    if (drivers) {
      driver = widenDriver(drivers.genomes[i % drivers.genomes.length], drivers.sizes, sizes);
      if (!driver) return null;
    } else {
      driver = randomGenome(sizes, rng);
    }
    if (rules.strategy) {
      const genome = new Float32Array(genomeLengthFor(rules, sizes));
      genome.set(driver);
      genome.set(randomGenome(rules.strategy.sizes, rng), driver.length);
      genomes.push(genome);
    } else {
      genomes.push(driver);
    }
  }
  const trainer = {
    seed, rules, spec: opts.spec ?? CAR, sizes, evo, rng,
    // Tracks and race lengths follow trackSeed, evolution follows seed. Trainers that share
    // a trackSeed drive the same tracks without sharing their random mutations.
    trackSeed: opts.trackSeed === undefined ? seed : normalizeSeed(opts.trackSeed),
    // lockstep: after each generation the trainer waits for beginGeneration, and leaves
    // the difficulty to whoever coordinates several trainers.
    lockstep: Boolean(opts.lockstep),
    external: Boolean(opts.external),
    waiting: false,
    // Shifts the generations in which the champion is tested, so several trainers that run
    // side by side do not all test in the same generation.
    testOffset: Number.isInteger(opts.testOffset) && opts.testOffset > 0 ? opts.testOffset : 0,
    gen: 0, // generations completed
    difficulty: drivers ? drivers.difficulty : 0,
    // Generations in which the driver net stays as it is and only the strategy net evolves.
    freezeGens: rules.strategy && Number.isInteger(opts.freezeDriverGens) && opts.freezeDriverGens > 0 ? opts.freezeDriverGens : 0,
    raceSeconds: 0, // driving time of the running generation
    trackIndex: 0,
    world: null,
    genomes,
    champion: null,
    history: [],
    tests: [],
    proven: null, // { genome, passed, gen }: the champion with the best test result so far
    distance: null,
    cleanRuns: null,
  };
  resetAccumulators(trainer);
  startTrack(trainer);
  return trainer;
}

/**
 * Scores one run of car `i` of the population. The distance counts from the car's own
 * starting place, so a car that starts further back on a grid is not worse off.
 */
export function recordRun(trainer, i, car, track) {
  const run = car.progress - (car.gridOffset ?? 0);
  if (run > 0) trainer.distance[i] += run;
  if (trainer.rules.clean(car, track)) trainer.cleanRuns[i]++;
  if (trainer.stops) {
    trainer.stops[i] += car.stops;
    trainer.laps[i] += car.laps;
    if (car.endReason !== 'zeit') trainer.retired[i]++;
  }
  if (trainer.contacts) {
    trainer.contacts[i] += car.contacts;
    trainer.overtakes[i] += car.overtakes;
  }
}

/**
 * Closes the track all cars have just driven. After the last track of a generation the
 * generation is scored and evolved; a lockstep trainer then waits for beginGeneration.
 * @returns {boolean} true if this ended a generation
 */
export function endTrack(trainer) {
  trainer.trackIndex++;
  if (trainer.trackIndex < trainer.rules.tracksPerGen) {
    startTrack(trainer);
    return false;
  }
  finishGeneration(trainer);
  if (trainer.lockstep) trainer.waiting = true; // the next generation starts with beginGeneration
  else startTrack(trainer);
  return true;
}

function finishGeneration(trainer) {
  const count = trainer.genomes.length;
  const seconds = trainer.raceSeconds;
  const tracks = trainer.rules.tracksPerGen;
  const fitness = new Array(count);
  let best = 0, sum = 0;
  for (let i = 0; i < count; i++) {
    fitness[i] = trainer.distance[i] / tracks;
    sum += fitness[i];
    if (fitness[i] > fitness[best]) best = i;
  }
  trainer.gen++;
  // Slot 0 holds the previous generation's champion, unchanged. How it does on this
  // generation's fresh tracks is an honest measure; the best of 60 on the very tracks
  // it was picked on is not, because some car always gets lucky.
  const hasElite = trainer.gen > 1 && trainer.evo.elites > 0;
  const stats = {
    gen: trainer.gen,
    best: fitness[best] / seconds, // average speed of the best car in m/s
    mean: sum / count / seconds,
    difficulty: trainer.difficulty, // difficulty this generation was driven at
    seconds, // driving time per track in this generation
    clean: trainer.cleanRuns[best], // clean runs of this generation's best car
    eliteClean: hasElite ? trainer.cleanRuns[0] : null, // clean runs of the previous champion
  };
  if (trainer.stops) {
    stats.stops = trainer.stops[best] / tracks; // pit stops per race of the best car
    stats.laps = trainer.laps[best] / tracks;
    stats.retired = trainer.retired[best]; // races it did not finish
  }
  if (trainer.contacts) {
    let all = 0;
    for (let i = 0; i < count; i++) all += trainer.contacts[i];
    stats.contacts = trainer.contacts[best] / tracks; // touches per race of the best car
    stats.overtakes = trainer.overtakes[best] / tracks; // passes per race of the best car
    stats.contactsMean = all / count / tracks; // touches per race, whole population
  }
  trainer.history.push(stats);
  trainer.champion = Float32Array.from(trainer.genomes[best]);

  if (!trainer.lockstep && stats.eliteClean !== null && stats.eliteClean >= CLEAN_NEEDED) {
    trainer.difficulty = Math.min(1, Math.round((trainer.difficulty + DIFFICULTY_STEP) * 10) / 10);
  }
  if ((trainer.gen + trainer.testOffset) % TEST_EVERY === 0) {
    const result = runTest(trainer.champion, trainer);
    trainer.tests.push({ gen: trainer.gen, passed: result.passed, meanSpeed: result.meanSpeed });
    // Champions come and go with their luck on three tracks. Keep the one that proved
    // itself best on the test tracks; on a tie the later one wins.
    if (!trainer.proven || result.passed >= trainer.proven.passed) {
      trainer.proven = { genome: Float32Array.from(trainer.champion), passed: result.passed, gen: trainer.gen };
    }
  }
  // While the driver is frozen, only the strategy net behind it is mixed and mutated.
  const params = trainer.gen < trainer.freezeGens ? { ...trainer.evo, from: genomeLength(trainer.sizes) } : trainer.evo;
  trainer.genomes = nextGeneration(trainer.genomes, fitness, params, trainer.rng);
  resetAccumulators(trainer);
  return stats;
}

/**
 * Advances training by at most `maxSteps` simulation steps.
 * Stops early at the end of a generation, so one call never spans two generations.
 * @returns {boolean} true if a generation was completed during this call
 */
export function advance(trainer, maxSteps) {
  if (trainer.external) throw new Error('an external trainer is driven by whoever built its worlds');
  if (trainer.waiting) return false;
  let left = maxSteps;
  while (left > 0) {
    const world = trainer.world;
    if (!world.done) {
      stepWorld(world);
      left--;
    }
    if (world.done) {
      for (let i = 0; i < world.cars.length; i++) recordRun(trainer, i, world.cars[i], world.track);
      if (endTrack(trainer)) return true;
    }
  }
  return false;
}

/**
 * Starts the next generation of a waiting lockstep trainer, optionally on a new difficulty.
 * Whoever coordinates several trainers calls this once all of them have finished.
 */
export function beginGeneration(trainer, difficulty) {
  if (Number.isFinite(difficulty)) trainer.difficulty = Math.min(1, Math.max(0, difficulty));
  trainer.waiting = false;
  resetAccumulators(trainer);
  startTrack(trainer);
}

/** Runs the current generation to its end and returns its statistics. */
export function runGeneration(trainer) {
  while (!advance(trainer, 4096)) { /* keep going */ }
  return trainer.history[trainer.history.length - 1];
}

/**
 * Measures `genome` on the test tracks (or on `tracks`), in two ways per track:
 * a lap attempt (ok = full lap without touching a wall), and the same measure
 * training uses (distance in the fixed episode time), so the two curves compare.
 * @returns {{passed:number, meanSpeed:number, perTrack:{ok:boolean,reason:string,speed:number}[]}}
 */
export function runTest(genome, trainer, tracks = testTracks()) {
  const perTrack = [];
  let passed = 0, speedSum = 0;
  for (const track of tracks) {
    const lap = createWorld(track, trainer.rules, trainer.spec, trainer.sizes, [genome], { untilLap: true });
    runToEnd(lap);
    const timed = createWorld(track, trainer.rules, trainer.spec, trainer.sizes, [genome]);
    runToEnd(timed);
    const speed = Math.max(0, timed.cars[0].progress) / defaultSeconds(trainer.rules);
    const ok = lap.cars[0].endReason === 'runde';
    if (ok) passed++;
    speedSum += speed;
    perTrack.push({ ok, reason: lap.cars[0].endReason, speed });
  }
  return { passed, meanSpeed: speedSum / perTrack.length, perTrack };
}

function encode(genome) {
  const bytes = new Uint8Array(genome.buffer, genome.byteOffset, genome.byteLength);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function decode(text, length) {
  if (typeof text !== 'string') return null;
  const binary = atob(text);
  if (binary.length !== length * 4) return null;
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const genome = new Float32Array(bytes.buffer);
  for (let i = 0; i < genome.length; i++) if (!Number.isFinite(genome[i])) return null;
  return genome;
}

/**
 * JSON-safe snapshot. A snapshot taken in the middle of a generation resumes
 * at the beginning of that generation.
 */
export function serialize(trainer) {
  return {
    version: VERSION,
    rules: trainer.rules.id,
    spec: { ...trainer.spec },
    seed: trainer.seed,
    trackSeed: trainer.trackSeed,
    lockstep: trainer.lockstep,
    waiting: trainer.waiting,
    testOffset: trainer.testOffset,
    sizes: [...trainer.sizes],
    evo: { ...trainer.evo },
    rngState: trainer.rng.state,
    gen: trainer.gen,
    difficulty: trainer.difficulty,
    freezeGens: trainer.freezeGens,
    genomes: trainer.genomes.map(encode),
    champion: trainer.champion ? encode(trainer.champion) : null,
    history: trainer.history.map((h) => ({ ...h })),
    tests: trainer.tests.map((t) => ({ ...t })),
    proven: trainer.proven
      ? { genome: encode(trainer.proven.genome), passed: trainer.proven.passed, gen: trainer.proven.gen }
      : null,
  };
}

const isCount = (v) => Number.isInteger(v) && v >= 0;
const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);

/**
 * @param {{rules?:object, external?:boolean}} [overrides] rules: a team's variant of the saved
 *   rule set; external: see createTrainer
 * @returns a trainer, or null if the data is from another version or damaged. Never throws.
 */
export function restoreTrainer(data, overrides) {
  try {
    if (!data || typeof data !== 'object' || data.version !== VERSION) return null;
    // A caller may bring its own variant of a rule set (a team's car); it must be the same kind.
    if (overrides?.rules && overrides.rules.id !== data.rules) return null;
    const rules = overrides?.rules ?? ruleSet(data.rules);
    if (!rules) return null;
    const trackSeed = data.trackSeed ?? data.seed; // states saved before this field existed
    if (!isCount(trackSeed)) return null;
    const testOffset = data.testOffset ?? 0;
    if (!isCount(testOffset)) return null;
    const { evo, spec } = data;
    const sizes = Array.isArray(data.sizes) ? [...data.sizes] : data.sizes; // a copy: migration changes it
    if (!Array.isArray(sizes) || sizes.length < 2 || !sizes.every((s) => Number.isInteger(s) && s > 0)) return null;
    if (sizes[sizes.length - 1] !== 2) return null;
    // States saved before the time-to-wall input existed have one input less; their
    // drivers get it with weight zero and drive exactly as before.
    const migrate = sizes[0] === rules.channels.length - 1 && rules.channels[TTC_INDEX]?.type === 'ttc';
    if (sizes[0] !== rules.channels.length && !migrate) return null;
    const savedSizes = [...sizes];
    if (migrate) sizes[0] = rules.channels.length;
    if (!evo || typeof evo !== 'object' || !spec || typeof spec !== 'object') return null;
    for (const key of Object.keys(EVO_DEFAULTS)) if (!isNumber(evo[key])) return null;
    for (const key of Object.keys(CAR)) if (!isNumber(spec[key])) return null;
    if (!isCount(data.seed) || !isCount(data.gen) || !isCount(data.rngState)) return null;
    if (!isNumber(data.difficulty) || data.difficulty < 0 || data.difficulty > 1) return null;
    const freezeGens = data.freezeGens ?? 0; // states saved before this field existed
    if (!isCount(freezeGens)) return null;
    if (!Array.isArray(data.history) || !Array.isArray(data.tests)) return null;
    if (!Array.isArray(data.genomes) || data.genomes.length !== evo.popSize || evo.popSize < 1) return null;

    const savedLength = genomeLengthFor(rules, savedSizes);
    const load = (text) => {
      const genome = decode(text, savedLength);
      return genome && migrate ? insertInput(genome, savedSizes, TTC_INDEX) : genome;
    };
    const genomes = [];
    for (const text of data.genomes) {
      const genome = load(text);
      if (!genome) return null;
      genomes.push(genome);
    }
    let champion = null;
    if (data.champion !== null) {
      champion = load(data.champion);
      if (!champion) return null;
    }
    let proven = null;
    if (data.proven !== null && data.proven !== undefined) {
      const genome = load(data.proven.genome);
      if (!genome || !isCount(data.proven.passed) || !isCount(data.proven.gen)) return null;
      proven = { genome, passed: data.proven.passed, gen: data.proven.gen };
    }
    const rng = createRng(0);
    rng.state = data.rngState;
    const trainer = {
      seed: data.seed, rules, spec: { ...spec }, sizes: [...sizes], evo: { ...evo }, rng,
      trackSeed,
      lockstep: data.lockstep === true,
      external: overrides?.external === true,
      waiting: data.lockstep === true && data.waiting === true,
      testOffset,
      gen: data.gen,
      difficulty: data.difficulty,
      freezeGens: rules.strategy ? freezeGens : 0,
      raceSeconds: 0,
      trackIndex: 0,
      world: null,
      genomes,
      champion,
      history: data.history.map((h) => ({ ...h })),
      tests: data.tests.map((t) => ({ ...t })),
      proven,
      distance: null,
      cleanRuns: null,
    };
    resetAccumulators(trainer);
    startTrack(trainer);
    return trainer;
  } catch {
    return null;
  }
}
