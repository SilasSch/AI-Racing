// Strategy chart: one row per team over the race time. Each bar is a stint,
// each gap a pit stop, a cross marks a retirement.

const ROW = 30, BAR = 16, LEFT = 104, RIGHT = 14, TOP = 6, AXIS = 22;
/** m:ss, rounded to whole seconds first so it never shows 60 seconds. */
export const clock = (seconds) => {
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

/**
 * @param {SVGElement} svg
 * @param {{team:object, stints:{start:number,end:number}[], stops:number[], out:number|null}[]} bars
 * @param {number} seconds race length
 * @param {number} now current race time
 */
export function drawStrategy(svg, bars, seconds, now) {
  const width = Math.max(300, svg.parentElement.clientWidth);
  const height = TOP + bars.length * ROW + AXIS;
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('width', width);
  svg.setAttribute('height', height);
  const x0 = LEFT, x1 = width - RIGHT;
  const x = (t) => x0 + ((x1 - x0) * Math.min(seconds, Math.max(0, t))) / seconds;
  const out = [];
  const step = seconds > 600 ? 120 : 60;
  for (let t = 0; t <= seconds + 1e-6; t += step) {
    out.push(`<line class="tick" x1="${x(t).toFixed(1)}" x2="${x(t).toFixed(1)}" y1="${TOP}" y2="${TOP + bars.length * ROW}"/>`);
    out.push(`<text x="${x(t).toFixed(1)}" y="${height - 6}" text-anchor="middle">${clock(t)}</text>`);
  }
  bars.forEach((bar, row) => {
    const y = TOP + row * ROW + (ROW - BAR) / 2;
    const team = bar.team;
    out.push(`<g class="team-row" data-team="${team.id}">`);
    out.push(`<text class="label" x="0" y="${(y + BAR / 2 + 4).toFixed(1)}">${team.letter} · ${team.name}</text>`);
    out.push(`<rect class="lane" x="${x0}" y="${y}" width="${x1 - x0}" height="${BAR}" rx="2"/>`);
    bar.stints.forEach((stint, i) => {
      const w = Math.max(1, x(stint.end) - x(stint.start));
      out.push(`<rect class="stint ${team.colour}" x="${x(stint.start).toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="${BAR}" rx="2"><title>${team.name}, Stint ${i + 1}: ${clock(stint.start)} bis ${clock(stint.end)}, ${Math.round(stint.end - stint.start)} s</title></rect>`);
    });
    if (bar.out !== null) {
      const cx = x(bar.out), cy = y + BAR / 2;
      out.push(`<path class="out" d="M${(cx + 4).toFixed(1)} ${cy - 5}l10 10m0 -10l-10 10"><title>${team.name}: ausgefallen bei ${clock(bar.out)}</title></path>`);
    }
    out.push('</g>');
  });
  if (now > 0 && now < seconds) out.push(`<line class="now" x1="${x(now).toFixed(1)}" x2="${x(now).toFixed(1)}" y1="${TOP - 2}" y2="${TOP + bars.length * ROW + 2}"/>`);
  svg.innerHTML = out.join('');
}
