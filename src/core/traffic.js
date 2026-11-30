// Traffic: cars that see and touch each other. For the sensors another car is only an
// obstacle, a circle around its centre: no identity, no team.

export const CAR_RADIUS = 1.5; // metres
export const RESTITUTION = 0.3; // share of the closing speed that bounces back
// A touch ends only once the cars are this far apart (metres). A car that keeps pushing
// against another bounces off by a few centimetres and meets it again: still the same touch.
export const CONTACT_GAP = 0.5;
export const PIT_EXIT_BEFORE = 60; // metres before the line a coming car holds the pit exit
export const PIT_EXIT_AFTER = 10; // metres after the line
export const PASS_WINDOW = 50; // metres: only cars this close can pass each other
export const PASS_MARGIN = 5; // metres one car must be ahead before the order counts
export const BLOCKED_RANGE = 15; // metres: a car this close straight ahead blocks the road

/**
 * Distance along a ray to the first other car it meets, at most `range`.
 * @param {{state:{x:number,y:number}}[]} others
 * @param {{d:number, hit:object|null}} [out] filled and returned, so a caller can reuse it
 * @returns {{d:number, hit:object|null}} hit: the car met first, or null
 */
export function rayToCars(x, y, angle, range, others, out = { d: 0, hit: null }) {
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const r2 = CAR_RADIUS * CAR_RADIUS;
  let best = range, hit = null;
  for (let k = 0; k < others.length; k++) {
    const other = others[k];
    const mx = x - other.state.x, my = y - other.state.y;
    const c = mx * mx + my * my - r2;
    if (c <= 0) { best = 0; hit = other; break; } // the ray starts inside another car
    const b = mx * dx + my * dy;
    if (b >= 0) continue; // the car lies behind
    const disc = b * b - c;
    if (disc < 0) continue; // the ray passes it
    const t = -b - Math.sqrt(disc);
    if (t < best) { best = t; hit = other; }
  }
  out.d = best;
  out.hit = hit;
  return out;
}

/**
 * Fills `car.near` of every car with the other cars its rays could reach: those within
 * `range` plus a car's radius. Keeps the order of `cars`.
 */
export function nearbyCars(cars, range) {
  const reach = range + CAR_RADIUS;
  const reach2 = reach * reach;
  for (const car of cars) {
    if (car.near) car.near.length = 0;
    else car.near = [];
  }
  for (let p = 0; p < cars.length; p++) {
    const a = cars[p];
    for (let q = p + 1; q < cars.length; q++) {
      const b = cars[q];
      const dx = b.state.x - a.state.x, dy = b.state.y - a.state.y;
      if (dx * dx + dy * dy > reach2) continue;
      a.near.push(b);
      b.near.push(a);
    }
  }
}

/** Speed of `other` in the direction `heading` (m/s). */
export function speedAlong(other, heading) {
  const s = other.state;
  const vxw = s.vx * Math.cos(s.heading) - s.vy * Math.sin(s.heading);
  const vyw = s.vx * Math.sin(s.heading) + s.vy * Math.cos(s.heading);
  return vxw * Math.cos(heading) + vyw * Math.sin(heading);
}

/**
 * Resolves touching cars: pushes each touching pair apart by inverse mass, lets them bounce
 * off each other (momentum is kept) and gives both damage by how hard they met. A touch is
 * counted once, when it begins; it lasts until the cars are CONTACT_GAP apart.
 * `touching[i * n + j]` remembers touching pairs by car id.
 * @param {object[]} cars the cars on the track (alive, not in the pit)
 * @param {number[]} [impacts] if given, the closing speed (m/s) of every new touch is added
 */
export function resolveContacts(cars, touching, n, impacts) {
  const reach = 2 * CAR_RADIUS;
  for (let p = 0; p < cars.length; p++) {
    const a = cars[p];
    for (let q = p + 1; q < cars.length; q++) {
      const b = cars[q];
      const key = Math.min(a.id, b.id) * n + Math.max(a.id, b.id);
      const dx = b.state.x - a.state.x, dy = b.state.y - a.state.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= reach * reach) {
        const free = reach + CONTACT_GAP;
        if (d2 > free * free) touching[key] = 0;
        continue;
      }
      const dist = Math.sqrt(d2);
      let nx, ny;
      if (dist < 1e-6) { // on top of each other: part them sideways to a's heading
        nx = -Math.sin(a.state.heading); ny = Math.cos(a.state.heading);
      } else {
        nx = dx / dist; ny = dy / dist;
      }
      const wa = 1 / (a.spec.mass + a.cond.fuel), wb = 1 / (b.spec.mass + b.cond.fuel);
      const push = (reach - dist) / (wa + wb);
      a.state.x -= nx * push * wa; a.state.y -= ny * push * wa;
      b.state.x += nx * push * wb; b.state.y += ny * push * wb;
      a.pushed = true; // may now be in the wall
      b.pushed = true;

      const va = worldVelocity(a.state), vb = worldVelocity(b.state);
      const closing = (vb.x - va.x) * nx + (vb.y - va.y) * ny; // < 0: moving towards each other
      const fresh = touching[key] === 0;
      if (closing < 0) {
        const j = (-(1 + RESTITUTION) * closing) / (wa + wb);
        va.x -= j * wa * nx; va.y -= j * wa * ny;
        vb.x += j * wb * nx; vb.y += j * wb * ny;
        setVelocity(a.state, va);
        setVelocity(b.state, vb);
        damage(a, -closing, fresh);
        damage(b, -closing, fresh);
      }
      if (fresh) {
        a.contacts++;
        b.contacts++;
        if (impacts) impacts.push(closing < 0 ? -closing : 0);
      }
      touching[key] = 1;
    }
  }
}

function damage(car, impact, fresh) {
  const e = car.rules.endurance;
  // The base damage of a contact counts once per touch, the impact part whenever they meet.
  const d = car.cond.damage + (fresh ? e.damageBase : 0) + e.damagePerSpeed * impact;
  car.cond.damage = d < 1 ? d : 1;
}

function worldVelocity(s) {
  const c = Math.cos(s.heading), si = Math.sin(s.heading);
  return { x: s.vx * c - s.vy * si, y: s.vx * si + s.vy * c };
}

function setVelocity(s, v) {
  const c = Math.cos(s.heading), si = Math.sin(s.heading);
  s.vx = v.x * c + v.y * si;
  s.vy = -v.x * si + v.y * c;
}

const blockedRay = { d: 0, hit: null };

/**
 * Whether another car stands in the road straight ahead of `car`, within 15 m. A car that
 * waits behind another one (on the grid, in a queue) is not stuck; the stall rule spares it.
 * Uses `car.near`, the cars around it at the start of the step; without traffic: false.
 */
export function blockedAhead(car) {
  if (!car.near || car.near.length === 0) return false;
  const s = car.state;
  return rayToCars(s.x, s.y, s.heading, BLOCKED_RANGE, car.near, blockedRay).hit !== null;
}

/**
 * The pit exit light: green when no other car on track is in the 60 m before the line or
 * the 10 m after it. Cars in the pit and retired cars do not count.
 */
export function pitExitClear(world, car) {
  const track = world.track;
  const n = track.n;
  for (const other of world.cars) {
    if (other === car || !other.alive || other.pit) continue;
    const at = ((((other.index - track.start.index) % n) + n) % n) * world.spacing;
    if (at <= PIT_EXIT_AFTER || track.length - at <= PIT_EXIT_BEFORE) return false;
  }
  return true;
}

/**
 * Counts passes on track. For each pair the order is the sign of their distance along the
 * track, folded into half a lap; it is known only while they are less than 50 m apart and
 * changes only once one is more than 5 m ahead, so running side by side counts nothing.
 * A change of a known order is a pass. A pair with a car in the pit or retired forgets it.
 */
export function trackOvertakes(world) {
  const cars = world.cars;
  const n = cars.length;
  const lap = world.track.length;
  const order = world.traffic.order;
  for (let i = 0; i < n; i++) {
    const a = cars[i];
    const aOn = a.alive && !a.pit;
    for (let j = i + 1; j < n; j++) {
      const b = cars[j];
      const key = i * n + j;
      if (!aOn || !b.alive || b.pit) { order[key] = 0; continue; }
      const d = a.progress - b.progress;
      const r = d - lap * Math.round(d / lap);
      const gap = r < 0 ? -r : r;
      if (gap >= PASS_WINDOW) { order[key] = 0; continue; }
      if (gap <= PASS_MARGIN) continue;
      const side = r > 0 ? 1 : -1;
      if (order[key] === -side) {
        const ahead = side > 0 ? a : b, behind = side > 0 ? b : a;
        ahead.overtakes++;
        behind.overtaken++;
      }
      order[key] = side;
    }
  }
}
