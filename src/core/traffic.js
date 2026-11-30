// Traffic: cars that see and touch each other. For the sensors another car is only an
// obstacle, a circle around its centre: no identity, no team.

export const CAR_RADIUS = 1.5; // metres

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
