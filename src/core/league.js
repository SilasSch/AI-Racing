// A league: one trainer per team. All teams drive the same tracks for the same time on the
// same difficulty, generation by generation in lockstep, so their results can be compared.
import { hashSeed, normalizeSeed } from './rng.js';
import { createTrainer, advance, beginGeneration, serialize, restoreTrainer, CLEAN_NEEDED, DIFFICULTY_STEP } from './trainer.js';
import { TEAMS, teamRules } from './teams.js';

const VERSION = 1;
// Four populations share one thread. 40 cars per team keep a league generation at about
// 15 s, so 80 generations fit the half hour the design allows (60 cars took 22 s).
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
    });
    if (!trainer) return null;
    teams.push({ team, trainer });
  }
  return { seed, gen: 0, difficulty: driver ? driver.difficulty : 0, teams };
}

function finishLeagueGeneration(league) {
  let clean = 0;
  for (const { trainer } of league.teams) {
    const stats = trainer.history[trainer.history.length - 1];
    if (stats.eliteClean !== null && stats.eliteClean >= CLEAN_NEEDED) clean++;
  }
  // The difficulty is shared: it rises once at least half of the teams are ready for it.
  if (clean * 2 >= league.teams.length) {
    league.difficulty = Math.min(1, Math.round((league.difficulty + DIFFICULTY_STEP) * 10) / 10);
  }
  league.gen++;
  for (const { trainer } of league.teams) beginGeneration(trainer, league.difficulty);
}

/**
 * Gives every team up to `maxSteps` simulation steps. A team that finishes its generation
 * waits for the others; once all have finished, the league moves on together.
 * @returns {boolean} true if a league generation was completed during this call
 */
export function advanceLeague(league, maxSteps) {
  let waiting = 0;
  for (const { trainer } of league.teams) {
    if (!trainer.waiting) advance(trainer, maxSteps);
    if (trainer.waiting) waiting++;
  }
  if (waiting < league.teams.length) return false;
  finishLeagueGeneration(league);
  return true;
}

export function runLeagueGeneration(league) {
  while (!advanceLeague(league, 4096)) { /* keep going */ }
}

/** JSON-safe snapshot. Teams caught mid-generation resume at the start of that generation. */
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

/** @returns a league, or null if the data is damaged or does not describe these four teams. Never throws. */
export function restoreLeague(data) {
  try {
    if (!data || typeof data !== 'object' || data.version !== VERSION) return null;
    if (!isCount(data.seed) || !isCount(data.gen)) return null;
    if (typeof data.difficulty !== 'number' || !(data.difficulty >= 0 && data.difficulty <= 1)) return null;
    if (!Array.isArray(data.teams) || data.teams.length !== TEAMS.length) return null;
    const teams = [];
    for (let i = 0; i < TEAMS.length; i++) {
      const team = TEAMS[i];
      const entry = data.teams[i];
      if (!entry || entry.id !== team.id) return null;
      const trainer = restoreTrainer(entry.trainer, { rules: teamRules(team) });
      if (!trainer || !trainer.lockstep || trainer.trackSeed !== data.seed) return null;
      // A team is either in the league's generation, or has finished it and waits.
      const finished = trainer.gen === data.gen + 1 && trainer.waiting;
      const running = trainer.gen === data.gen && !trainer.waiting;
      if (!finished && !running) return null;
      if (running && trainer.difficulty !== data.difficulty) return null;
      teams.push({ team, trainer });
    }
    return { seed: data.seed, gen: data.gen, difficulty: data.difficulty, teams };
  } catch {
    return null;
  }
}
