// Traffic: cars that see and touch each other. For the sensors another car is only an
// obstacle, a circle around its centre: no identity, no team.

export const CAR_RADIUS = 1.5; // metres
export const RESTITUTION = 0.3; // share of the closing speed that bounces back

/**
 * Distance along a ray to the first other car it meets, at most `range`.
 * @param {{state:{x:number,y:number}}[]} others
 * @returns {{d:number, hit:object|null}} hit: the car met first, or null
 */
export function rayToCars(x, y, angle, range, others) {
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const r2 = CAR_RADIUS * CAR_RADIUS;
  let best = range, hit = null;
  for (const other of others) {
    const mx = x - other.state.x, my = y - other.state.y;
    const c = mx * mx + my * my - r2;
    if (c <= 0) return { d: 0, hit: other }; // the ray starts inside another car
    const b = mx * dx + my * dy;
    if (b >= 0) continue; // the car lies behind
    const disc = b * b - c;
    if (disc < 0) continue; // the ray passes it
    const t = -b - Math.sqrt(disc);
    if (t < best) { best = t; hit = other; }
  }
  return { d: best, hit };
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
 * counted once, when it begins. `touching[i * n + j]` remembers touching pairs by car id.
 * @param {object[]} cars the cars on the track (alive, not in the pit)
 */
export function resolveContacts(cars, touching, n) {
  const reach = 2 * CAR_RADIUS;
  for (let p = 0; p < cars.length; p++) {
    const a = cars[p];
    for (let q = p + 1; q < cars.length; q++) {
      const b = cars[q];
      const key = Math.min(a.id, b.id) * n + Math.max(a.id, b.id);
      const dx = b.state.x - a.state.x, dy = b.state.y - a.state.y;
      const dist = Math.hypot(dx, dy);
      if (dist >= reach) { touching[key] = 0; continue; }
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
      if (fresh) { a.contacts++; b.contacts++; }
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
