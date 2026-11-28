// Four teams. They differ in their car and in the size of the driver net, nothing else:
// no team has rules of its own, and what strategy each ends up with is left to evolution.
import { CAR } from './car.js';
import { ENDURANCE } from './endurance.js';
import { RULES_AUSDAUER } from './rules.js';

const GT_SPEC = { ...CAR, power: 260000, mass: 1150 };
const GT_ENDURANCE = { ...ENDURANCE, burn: ENDURANCE.burn * 0.8, damagePerSpeed: ENDURANCE.damagePerSpeed * 0.6 };

/**
 * colour: a CSS token name. Three checked hues and neutral ink; four hues cannot be told
 * apart reliably, so every team also carries its letter.
 */
export const TEAMS = [
  {
    id: 'prototyp', name: 'Prototyp', letter: 'P', colour: 'series-1',
    blurb: 'Viel Leistung und Haftung, durstig, die Reifen verschleißen schnell.',
    spec: { ...CAR, power: 420000, grip: 1.6 },
    endurance: { ...ENDURANCE, burn: ENDURANCE.burn * 1.3, wearBase: ENDURANCE.wearBase * 1.5, wearLoad: ENDURANCE.wearLoad * 1.5 },
    hidden: [16, 16],
  },
  {
    id: 'gt', name: 'GT', letter: 'G', colour: 'series-2',
    blurb: 'Weniger Leistung, schwer, sparsam und robust gegen Wandkontakt.',
    spec: GT_SPEC,
    endurance: GT_ENDURANCE,
    hidden: [16, 16],
  },
  {
    id: 'leichtbau', name: 'Leichtbau', letter: 'L', colour: 'series-3',
    blurb: 'Leicht, viel Haftung, aber ein kleiner Tank.',
    spec: { ...CAR, power: 280000, mass: 850, grip: 1.55 },
    endurance: { ...ENDURANCE, tank: 80 },
    hidden: [16, 16],
  },
  {
    id: 'zwilling', name: 'Zwilling', letter: 'Z', colour: 'ink',
    blurb: 'Dasselbe Auto wie GT, aber ein doppelt so breites Fahrer-Netz.',
    spec: { ...GT_SPEC },
    endurance: { ...GT_ENDURANCE },
    hidden: [32, 32],
  },
];

const rulesByTeam = new Map();

/** The endurance rule set with this team's wear and fuel values. Same id, same inputs. */
export function teamRules(team) {
  if (!rulesByTeam.has(team.id)) rulesByTeam.set(team.id, { ...RULES_AUSDAUER, endurance: team.endurance });
  return rulesByTeam.get(team.id);
}
