// A reference for how good a driver is: a perfect driver that follows the centerline
// at the limit of this car's grip, power, drag and brakes. A real racing line uses the
// width of the road and is faster, so a learned driver can in places beat this reference.
import { testTracks } from './trainer.js';
import { defaultSeconds } from './rules.js';

const G = 9.81;
const TOP = 80; // m/s; the drag-limited top speed of the standard car is just under it

function acceleration(v, spec, aMax) {
  const drive = Math.min(spec.power / Math.max(v, 5) / spec.mass, spec.traction * aMax);
  return drive - (spec.drag * v * v + spec.rolling) / spec.mass;
}

/** Highest speed at each centerline sample on a flying lap (m/s). */
export function idealProfile(track, spec) {
  const n = track.n, ds = track.length / n, aMax = spec.grip * G;
  const v = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let c = 0;
    for (let k = -2; k <= 2; k++) c = Math.max(c, track.curv[(i + k + n) % n]);
    v[i] = Math.min(TOP, c > 1e-6 ? Math.sqrt(aMax / c) : TOP);
  }
  // Twice round in each direction, so the limits carry over the start line.
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 1; j <= 2 * n; j++) {
      const i = j % n, p = (i - 1 + n) % n;
      v[i] = Math.min(v[i], Math.sqrt(Math.max(0, v[p] * v[p] + 2 * acceleration(v[p], spec, aMax) * ds)));
    }
    for (let j = 2 * n - 1; j >= 0; j--) {
      const i = j % n, nx = (i + 1) % n;
      v[i] = Math.min(v[i], Math.sqrt(v[nx] * v[nx] + 2 * spec.brake * aMax * ds));
    }
  }
  return v;
}

/** Average speed of a perfect flying lap (m/s). */
export function idealLapSpeed(track, spec) {
  const v = idealProfile(track, spec), ds = track.length / track.n;
  let time = 0;
  for (const x of v) time += ds / Math.max(x, 1);
  return track.length / time;
}

/** Distance a perfect driver covers in `seconds` from a standing start at the start line (m). */
export function idealTimedDistance(track, spec, seconds) {
  const cap = idealProfile(track, spec), n = track.n, ds = track.length / n, aMax = spec.grip * G;
  let i = track.start.index, v = 0, time = 0, distance = 0;
  while (time < seconds) {
    const next = Math.min(cap[(i + 1) % n], Math.sqrt(Math.max(0, v * v + 2 * acceleration(v, spec, aMax) * ds)));
    const dt = (2 * ds) / Math.max(v + next, 1e-6);
    if (time + dt > seconds) return distance + ((seconds - time) / dt) * ds;
    time += dt;
    distance += ds;
    v = next;
    i = (i + 1) % n;
  }
  return distance;
}

/** Seconds a perfect driver needs for one lap from a standing start at the start line. */
export function idealStandingLap(track, spec) {
  let lo = 0, hi = 1;
  while (idealTimedDistance(track, spec, hi) < track.length) {
    hi *= 2;
    if (hi > 1e5) return Infinity; // a car that cannot move
  }
  for (let k = 0; k < 50; k++) {
    const mid = (lo + hi) / 2;
    if (idealTimedDistance(track, spec, mid) >= track.length) hi = mid; else lo = mid;
  }
  return hi;
}

const cache = new WeakMap();

/**
 * What a perfect driver would score on the test tracks, in the measure the test uses for
 * the learned driver: distance in the fixed driving time from a standing start (m/s).
 * Only for rule sets without endurance: there, pit stops make the comparison meaningless.
 */
export function testReference(trainer) {
  if (trainer.rules.endurance) return null;
  if (!cache.has(trainer.spec)) {
    const seconds = defaultSeconds(trainer.rules);
    const tracks = testTracks();
    let sum = 0;
    for (const track of tracks) sum += idealTimedDistance(track, trainer.spec, seconds);
    cache.set(trainer.spec, sum / tracks.length / seconds);
  }
  return cache.get(trainer.spec);
}
