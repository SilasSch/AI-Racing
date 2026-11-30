// Sensor channels -> net input. The net never sees position, progress or the track ahead.
import { castRay } from './track.js';
import { rayToCars, speedAlong } from './traffic.js';

const seen = { d: 0, hit: null }; // reused: sensing runs for every car in every step

const RAD = Math.PI / 180;
const TTC_SECONDS = 4; // time to the wall is reported up to this many seconds

/**
 * Fills `out` with one value per channel of `rules.channels`, each in [-1, 1].
 * `cond` and `factors` (condition of the car, and its grip/power/mass factors) are only
 * there in endurance rule sets; without them the car counts as fresh, empty and at full pace.
 * `others`: other cars on the track. Rays then end at whatever is nearer, wall or car.
 */
export function sense(track, car, rules, spec, out, cond, factors, others) {
  const channels = rules.channels;
  const traffic = others && others.length > 0;
  let ahead = -1; // distance straight ahead, once a ray at 0° has measured it
  let aheadCar = null; // the car straight ahead, if a car is nearer than the wall
  for (let i = 0; i < channels.length; i++) {
    const ch = channels[i];
    switch (ch.type) {
      case 'ray': {
        const angle = car.heading + ch.angle * RAD;
        let d = castRay(track, car.x, car.y, angle, rules.rayRange);
        let hit = null;
        if (traffic) {
          rayToCars(car.x, car.y, angle, d, others, seen);
          if (seen.hit) { d = seen.d; hit = seen.hit; }
        }
        if (ch.angle === 0) { ahead = d; aheadCar = hit; }
        // Square root: a metre more or less matters most close to a wall,
        // so that is where the signal gets its resolution.
        out[i] = Math.sqrt(d / rules.rayRange);
        break;
      }
      case 'speed':
        out[i] = Math.min(1, car.vx / 80);
        break;
      case 'slip':
        out[i] = Math.max(-1, Math.min(1, car.vy / 20));
        break;
      case 'steer':
        out[i] = car.steer / spec.maxSteer;
        break;
      case 'ttc': {
        if (ahead < 0) {
          ahead = castRay(track, car.x, car.y, car.heading, rules.rayRange);
          if (traffic) {
            rayToCars(car.x, car.y, car.heading, ahead, others, seen);
            if (seen.hit) { ahead = seen.d; aheadCar = seen.hit; }
          }
        }
        if (aheadCar) {
          // Like a radar: what counts is how fast the gap closes.
          const closing = car.vx - speedAlong(aheadCar, car.heading);
          out[i] = closing > 0 ? Math.min(1, ahead / (closing > 1 ? closing : 1) / TTC_SECONDS) : 1;
        } else {
          out[i] = Math.min(1, ahead / (car.vx > 1 ? car.vx : 1) / TTC_SECONDS);
        }
        break;
      }
      case 'grip':
        out[i] = factors ? factors.grip : 1;
        break;
      case 'fuel':
        out[i] = cond ? cond.fuel / rules.endurance.tank : 0;
        break;
      case 'pace':
        out[i] = cond ? cond.pace : 1;
        break;
      default:
        out[i] = 0;
    }
  }
}
