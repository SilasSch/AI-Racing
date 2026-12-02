// A league: one trainer per team. All teams drive the same tracks for the same time on the
// same difficulty, generation by generation in lockstep, so their results can be compared.
// They drive together: each track is raced in heats of eight, two cars of every team, in
// traffic. Each team still scores, selects and evolves its own cars.
import { createRng, hashSeed, normalizeSeed } from './rng.js';
import {
  createTrainer, beginGeneration, serialize, restoreTrainer, recordRun, endTrack, pickSeconds,
  trainingTrackSeed, CLEAN_NEEDED, DIFFICULTY_STEP,
} from './trainer.js';
import { generateTrack } from './generator.js';
import { createTrafficWorld, stepWorld } from './world.js';
import { TEAMS, teamRules } from './teams.js';

const VERSION = 2; // 1: stage 3, every team drove alone
export const HEAT_SIZE = 8;
// Difficulty of the three tracks of a generation, as shares of the top, once the league has
// reached the top of the curriculum. On easy tracks pitting every lap loses clearly, so the
// pit radio learns to stop only when it pays; on hard tracks alone it hardly ever learned that.
export const MIXED_SHARES = [1 / 3, 2 / 3, 1];
// Four populations share one thread. With 40 cars per team a league generation takes about
// 27 s in traffic (npm run bench), so 60 generations take about 27 minutes. That is over the
// 20 s the stage 4 design first asked for; the owner chose to keep 40 cars.
export const LEAGUE_POP_SIZE = 40;

/**
 * @param {{seed?:unknown, evo?:object, freezeDriverGens?:number,
 *   driver?:{genome:Float32Array, sizes:number[], difficulty:number}}} [opts]
 *   driver: every car of every team starts from this driver net (widened where a team's net
 *   is larger); without it all teams start from random nets.
 * @returns the league, or null if the driver does not fit
 */
export function createLeague(opts = {}) {
  const seed = normalizeSeed(opts.seed ?? 1);
  const driver = opts.driver;
  const teams = [];
  for (let i = 0; i < TEAMS.length; i++) {
    const team = TEAMS[i];
    const trainer = createTrainer({
      seed: hashSeed(6, seed, i), // each team mutates on its own
      trackSeed: seed, // but all drive the same tracks
      lockstep: true,
      rules: teamRules(team),
      spec: team.spec,
      hidden: team.hidden,
      evo: { popSize: LEAGUE_POP_SIZE, ...(opts.evo ?? {}) },
      drivers: driver ? { genomes: [driver.genome], sizes: driver.sizes, difficulty: driver.difficulty } : undefined,
      freezeDriverGens: driver ? opts.freezeDriverGens : 0,
      testOffset: i, // one team tests per generation instead of all four at once
      external: true, // the league builds the worlds: heats in traffic
    });
    if (!trainer) return null;
    teams.push({ team, trainer });
  }
  return startLeague({ seed, gen: 0, difficulty: driver ? driver.difficulty : 0, teams });
}

function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/**
 * Who drives in which heat on track `trackIndex` of generation `gen`, and from which grid
 * slot. Heat 0 is the top heat: cars 0 and 1 of every team, the unchanged best of the last
 * generation. The others are drawn anew for every track. Each heat draws its grid.
 * @returns {{team:number, index:number, slot:number}[][]}
 */
export function heatsFor(league, gen, trackIndex) {
  const perHeat = HEAT_SIZE / league.teams.length; // cars of each team in one heat
  const order = league.teams.map(({ trainer }, t) => {
    const count = trainer.genomes.length;
    const rest = [];
    for (let i = perHeat; i < count; i++) rest.push(i);
    shuffle(rest, createRng(hashSeed(8, league.seed, gen, trackIndex, t)));
    const top = [];
    for (let i = 0; i < perHeat && i < count; i++) top.push(i);
    return top.concat(rest);
  });
  const longest = Math.max(...order.map((list) => list.length));
  const heats = [];
  for (let h = 0; h * perHeat < longest; h++) {
    const heat = [];
    order.forEach((list, team) => {
      for (let k = h * perHeat; k < (h + 1) * perHeat && k < list.length; k++) heat.push({ team, index: list[k], slot: 0 });
    });
    const slots = shuffle(heat.map((_, i) => i), createRng(hashSeed(9, league.seed, gen, trackIndex, h)));
    heat.forEach((car, i) => { car.slot = slots[i]; });
    heats.push(heat);
  }
  return heats;
}

/**
 * Difficulty of track `trackIndex` of the running generation. Below the top of the curriculum
 * every track has the league's difficulty, so the curriculum rises only when the drivers are
 * ready; at the top the tracks are mixed (MIXED_SHARES).
 */
export function trackDifficulty(league, trackIndex) {
  return league.difficulty >= 1 ? MIXED_SHARES[trackIndex] : league.difficulty;
}

/** Builds the heats of the league's current track. */
function startHeats(league) {
  const seed = trainingTrackSeed(league.seed, league.gen, league.trackIndex);
  const track = generateTrack(seed, trackDifficulty(league, league.trackIndex));
  const seconds = pickSeconds(league.teams[0].trainer.rules, league.seed, league.gen);
  league.track = track;
  league.lineup = heatsFor(league, league.gen, league.trackIndex);
  league.heats = league.lineup.map((heat) => createTrafficWorld(track, heat.map(({ team, index }) => {
    const { trainer } = league.teams[team];
    return { genome: trainer.genomes[index], sizes: trainer.sizes, rules: trainer.rules, spec: trainer.spec };
  }), { seconds, grid: heat.map((car) => car.slot) }));
}

function startLeague(league) {
  league.trackIndex = 0; // track of the running generation
  startHeats(league);
  return league;
}

/**
 * The difficulty all teams share. It rises one step once at least half of the teams are
 * ready for it: their previous champion was clean on the majority of this generation's tracks.
 * @param {number} current
 * @param {{eliteClean:number|null}[]} stats each team's statistics of the generation just driven
 */
export function sharedDifficulty(current, stats) {
  let ready = 0;
  for (const s of stats) if (s.eliteClean !== null && s.eliteClean >= CLEAN_NEEDED) ready++;
  if (ready * 2 < stats.length) return current;
  return Math.min(1, Math.round((current + DIFFICULTY_STEP) * 10) / 10);
}

function finishLeagueGeneration(league) {
  league.difficulty = sharedDifficulty(league.difficulty, league.teams.map(({ trainer }) => trainer.history[trainer.history.length - 1]));
  league.gen++;
  for (const { trainer } of league.teams) beginGeneration(trainer, league.difficulty);
}

/**
 * Gives every heat still running up to `maxSteps` simulation steps. Once all heats of a
 * track are done, every car's run goes to its team, and the next track starts; after the
 * last track the league moves on to the next generation together.
 * A team that has already finished the generation (a stage 3 state, saved while it waited)
 * drives along as traffic without being scored again.
 * @returns {boolean} true if a league generation was completed during this call
 */
export function advanceLeague(league, maxSteps) {
  let running = 0;
  for (const world of league.heats) {
    for (let k = 0; k < maxSteps && !world.done; k++) stepWorld(world);
    if (!world.done) running++;
  }
  if (running) return false;
  league.lineup.forEach((heat, h) => {
    const cars = league.heats[h].cars;
    heat.forEach(({ team, index }, i) => {
      const { trainer } = league.teams[team];
      if (!trainer.waiting) recordRun(trainer, index, cars[i], league.track);
    });
  });
  for (const { trainer } of league.teams) if (!trainer.waiting) endTrack(trainer);
  if (league.teams.every(({ trainer }) => trainer.waiting)) {
    finishLeagueGeneration(league);
    startLeague(league);
    return true;
  }
  league.trackIndex++;
  startHeats(league);
  return false;
}

export function runLeagueGeneration(league) {
  while (!advanceLeague(league, 4096)) { /* keep going */ }
}

/** JSON-safe snapshot. The running heats are not kept: a generation resumes at its start. */
export function serializeLeague(league) {
  return {
    version: VERSION,
    seed: league.seed,
    gen: league.gen,
    difficulty: league.difficulty,
    teams: league.teams.map(({ team, trainer }) => ({ id: team.id, trainer: serialize(trainer) })),
  };
}

const isCount = (v) => Number.isInteger(v) && v >= 0;

/**
 * Loads version 2 and the stage 3 version 1, in which a team could have finished the
 * generation and be waiting for the others.
 * @returns a league, or null if the data is damaged or does not describe these four teams. Never throws.
 */
export function restoreLeague(data) {
  try {
    if (!data || typeof data !== 'object' || (data.version !== 1 && data.version !== VERSION)) return null;
    if (!isCount(data.seed) || !isCount(data.gen)) return null;
    if (typeof data.difficulty !== 'number' || !(data.difficulty >= 0 && data.difficulty <= 1)) return null;
    if (!Array.isArray(data.teams) || data.teams.length !== TEAMS.length) return null;
    const teams = [];
    for (let i = 0; i < TEAMS.length; i++) {
      const team = TEAMS[i];
      const entry = data.teams[i];
      if (!entry || entry.id !== team.id) return null;
      const trainer = restoreTrainer(entry.trainer, { rules: teamRules(team), external: true });
      if (!trainer || !trainer.lockstep || trainer.trackSeed !== data.seed) return null;
      // The car and the net size come from the code, not from storage: a state saved with
      // other values (an older tuning, or an edited one) would run a car no team has.
      const keys = Object.keys(team.spec);
      if (Object.keys(trainer.spec).length !== keys.length || keys.some((k) => trainer.spec[k] !== team.spec[k])) return null;
      const hidden = trainer.sizes.slice(1, -1);
      if (hidden.length !== team.hidden.length || hidden.some((n, k) => n !== team.hidden[k])) return null;
      // A team is either in the league's generation, or has finished it and waits.
      const finished = trainer.gen === data.gen + 1 && trainer.waiting;
      const running = trainer.gen === data.gen && !trainer.waiting;
      if (!finished && !running) return null;
      if (running && trainer.difficulty !== data.difficulty) return null;
      teams.push({ team, trainer });
    }
    const league = { seed: data.seed, gen: data.gen, difficulty: data.difficulty, teams };
    if (teams.every(({ trainer }) => trainer.waiting)) finishLeagueGeneration(league);
    return startLeague(league);
  } catch {
    return null;
  }
}
