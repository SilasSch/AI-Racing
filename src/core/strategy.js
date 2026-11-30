// The second net ("pit radio"). It decides once per lap: below how many laps of fuel it
// pits, how much fuel, new tyres or not, and how hard to push.
import { forward } from './net.js';

export const STRATEGY_SIZES = [7, 8, 4];
// The first output names a fuel threshold in laps: pit once the fuel lasts fewer laps than
// 3.5 * output + 2.5. An untrained net (output near 0) pits below 2.5 laps; below an output
// of -0.71 the threshold is under 0 and fuel never calls the car in. The net can still call
// it in for tyres or damage by raising the threshold when wear or damage are high.
// A yes/no output per lap made "pit every lap" a trap: a car that refuels every lap never
// sees a low tank, so evolution never learned when it really has to stop.
export const BOX_LAPS = { scale: 3.5, offset: 2.5 };

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/**
 * What the strategy net sees. Nothing about the track, only the state of car and race.
 * @param {{fuelShare:number, wear:number, damage:number, timeLeftShare:number, lapsOfFuel:number, lastLapRatio:number}} race
 *   lapsOfFuel: laps the fuel lasts at the last lap's consumption (NaN while unknown);
 *   lastLapRatio: last lap time divided by the best lap time (NaN before the first lap)
 */
export function strategyInput(race, out) {
  out[0] = clamp(race.fuelShare, 0, 1);
  out[1] = clamp(race.wear, 0, 1);
  out[2] = clamp(race.damage, 0, 1);
  out[3] = clamp(race.timeLeftShare, 0, 1);
  out[4] = Number.isFinite(race.lapsOfFuel) ? clamp(race.lapsOfFuel / 5, 0, 1) : 1;
  out[5] = Number.isFinite(race.lastLapRatio) ? clamp(race.lastLapRatio - 1, -1, 1) : 0;
  out[6] = 1;
}

/**
 * Runs the strategy net that sits in `genome` from `offset` on.
 * @param {number} lapsOfFuel laps the fuel lasts at the current consumption (NaN: unknown)
 * @returns {{box:boolean, boxBelow:number, fuelTarget:number, tyres:boolean, pace:number}}
 *   boxBelow: the threshold in laps of fuel; fuelTarget: fill level to refuel to, as a share
 *   of the tank; pace in [0, 1]. Without an estimate of the consumption the car stays out.
 */
export function decide(genome, offset, input, scratch, lapsOfFuel) {
  const o = forward(genome, STRATEGY_SIZES, input, scratch, offset);
  const boxBelow = BOX_LAPS.scale * o[0] + BOX_LAPS.offset;
  return { box: lapsOfFuel < boxBelow, boxBelow, fuelTarget: (o[1] + 1) / 2, tyres: o[2] > 0, pace: (o[3] + 1) / 2 };
}
