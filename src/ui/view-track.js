// Top view of a track with its cars. The track is painted once into a buffer;
// each frame only adds the cars.
import { castRay } from '../core/track.js';
import { rayToCars } from '../core/traffic.js';
import { fitCanvas } from './theme.js';

const RAD = Math.PI / 180;

export function createTrackView(canvas, getTheme) {
  const ctx = canvas.getContext('2d');
  const buffer = document.createElement('canvas');
  let track = null;
  let view = { scale: 1, ox: 0, oy: 0 };
  let fixedBounds = null;

  const sx = (x) => view.ox + x * view.scale;
  const sy = (y) => view.oy + y * view.scale;

  function layout() {
    const b = fixedBounds ?? track?.bounds;
    if (!b) return;
    const pad = 14 * (canvas.width / Math.max(1, canvas.clientWidth));
    const w = b.maxX - b.minX, h = b.maxY - b.minY;
    const scale = Math.min((canvas.width - 2 * pad) / w, (canvas.height - 2 * pad) / h);
    view = {
      scale,
      ox: (canvas.width - w * scale) / 2 - b.minX * scale,
      oy: (canvas.height - h * scale) / 2 - b.minY * scale,
    };
  }

  function path(target) {
    target.beginPath();
    for (let i = 0; i < track.n; i++) {
      if (i === 0) target.moveTo(sx(track.xs[i]), sy(track.ys[i]));
      else target.lineTo(sx(track.xs[i]), sy(track.ys[i]));
    }
    target.closePath();
  }

  function paintBuffer() {
    buffer.width = canvas.width;
    buffer.height = canvas.height;
    const b = buffer.getContext('2d');
    const theme = getTheme();
    b.fillStyle = theme.infield;
    b.fillRect(0, 0, buffer.width, buffer.height);
    if (!track) return;
    const road = 2 * track.halfWidth * view.scale;
    b.lineJoin = 'round';
    b.lineCap = 'round';
    path(b);
    b.strokeStyle = theme.kerb;
    b.lineWidth = road + Math.max(2, 2.4 * view.scale);
    b.stroke();
    b.strokeStyle = theme.asphalt;
    b.lineWidth = road;
    b.stroke();
    // start / finish line across the road
    const s = track.start;
    const nx = -Math.sin(s.heading), ny = Math.cos(s.heading);
    b.beginPath();
    b.moveTo(sx(s.x + nx * track.halfWidth), sy(s.y + ny * track.halfWidth));
    b.lineTo(sx(s.x - nx * track.halfWidth), sy(s.y - ny * track.halfWidth));
    b.strokeStyle = theme.surface;
    b.lineWidth = Math.max(2, 1.6 * view.scale);
    b.lineCap = 'butt';
    b.stroke();
  }

  /** A letter above a car, light on a dark outline so it reads on the road and beside it. */
  function label(at, letter, size, ratio, theme) {
    const x = sx(at.x), y = sy(at.y) - size * 1.9;
    ctx.font = `700 ${11 * ratio}px "Barlow Semi Condensed", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3 * ratio;
    ctx.strokeStyle = theme.asphalt;
    ctx.strokeText(letter, x, y);
    ctx.fillStyle = theme.car;
    ctx.fillText(letter, x, y);
  }

  function drawCar(state, colour, size) {
    ctx.save();
    ctx.translate(sx(state.x), sy(state.y));
    ctx.rotate(state.heading);
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.roundRect(-size, -size * 0.5, size * 2, size, size * 0.3);
    ctx.fill();
    ctx.restore();
  }

  return {
    /** Fixed world rectangle instead of fitting to the track (used by the drawing view). */
    setBounds(bounds) { fixedBounds = bounds; fitCanvas(canvas); layout(); paintBuffer(); },
    setTrack(next) { track = next; fitCanvas(canvas); layout(); paintBuffer(); },
    get track() { return track; },
    /** Repaint the buffer, e.g. after a resize or theme change. */
    refresh() { fitCanvas(canvas); layout(); paintBuffer(); },
    toWorld(px, py) {
      const ratio = canvas.width / Math.max(1, canvas.clientWidth);
      return { x: (px * ratio - view.ox) / view.scale, y: (py * ratio - view.oy) / view.scale };
    },
    toScreen(x, y) { return { x: sx(x), y: sy(y) }; },
    /**
     * Draws the track and one marker per entry: a car in its team colour with its letter.
     * @param {{state:{x:number,y:number,heading:number}, pit:boolean, out:boolean, colour:string, letter:string}[]} markers
     */
    drawMarkers(markers) {
      if (fitCanvas(canvas)) { layout(); paintBuffer(); }
      ctx.drawImage(buffer, 0, 0);
      if (!track) return;
      const theme = getTheme();
      const ratio = canvas.width / Math.max(1, canvas.clientWidth);
      const size = Math.max(4.5 * ratio, 3 * view.scale);
      const start = track.start;
      const side = track.halfWidth + 6;
      markers.forEach((m, i) => {
        const at = m.pit
          ? { x: start.x + Math.sin(start.heading) * side - Math.cos(start.heading) * i * 5, y: start.y - Math.cos(start.heading) * side - Math.sin(start.heading) * i * 5, heading: start.heading }
          : m.state;
        // 'ink' teams are drawn light: the road is dark in both themes
        const colour = m.colour === 'ink' ? theme.car : theme[m.colour];
        ctx.globalAlpha = m.out ? 0.45 : 1;
        drawCar(at, colour, size);
        label(at, m.letter, size, ratio, theme);
        ctx.globalAlpha = 1;
      });
    },
    get context() { return ctx; },
    get scale() { return view.scale; },
    /**
     * @param {object|null} world cars to draw
     * @param {number} leader index of the highlighted car, or -1
     * @param {{rays?: boolean, teams?: {colour:string, letter:string, dim:boolean}[]}} [opts]
     *   teams: per car its team colour and letter; `dim` cars are drawn half transparent
     */
    draw(world, leader, opts = {}) {
      if (fitCanvas(canvas)) { layout(); paintBuffer(); }
      ctx.drawImage(buffer, 0, 0);
      if (!world) return;
      const theme = getTheme();
      const ratio = canvas.width / Math.max(1, canvas.clientWidth);
      const size = Math.max(3.2 * ratio, 2.4 * view.scale);
      const cars = world.cars;
      // Cars in the pit stand in a row beside the start line, off the road.
      const start = world.track.start;
      const side = world.track.halfWidth + 5;
      const pitSpot = (i) => {
        const back = (i % 10) * 3.2;
        return {
          x: start.x + Math.sin(start.heading) * side - Math.cos(start.heading) * back,
          y: start.y - Math.cos(start.heading) * side - Math.sin(start.heading) * back,
          heading: start.heading,
        };
      };
      const place = (i) => (cars[i].pit ? pitSpot(i) : cars[i].state);
      const teams = opts.teams;
      const big = Math.max(4.5 * ratio, 3 * view.scale); // team cars carry a letter: draw them as in a race
      const colourOf = (i) => {
        const c = teams[i].colour;
        return c === 'ink' ? theme.car : theme[c]; // 'ink' teams are drawn light: the road is dark
      };
      for (let i = 0; i < cars.length; i++) {
        if (i === leader || cars[i].alive || cars[i].pit) continue;
        ctx.globalAlpha = teams ? 0.35 : 1;
        drawCar(cars[i].state, teams ? colourOf(i) : theme['car-out'], teams ? big * 0.8 : size * 0.8);
      }
      for (let i = 0; i < cars.length; i++) {
        if (i === leader || !(cars[i].alive || cars[i].pit)) continue;
        if (teams) {
          ctx.globalAlpha = teams[i].dim ? 0.5 : 1;
          drawCar(place(i), colourOf(i), big);
          label(place(i), teams[i].letter, big, ratio, theme);
        } else {
          drawCar(place(i), theme.car, size);
        }
      }
      ctx.globalAlpha = 1;
      if (leader >= 0 && cars[leader]) {
        const car = place(leader);
        if (opts.rays !== false && world.track.field && !cars[leader].pit) {
          // In traffic a ray ends at whatever is nearer, wall or car, as the car senses it.
          const others = world.traffic ? cars.filter((o, i) => i !== leader && o.alive && !o.pit) : null;
          ctx.strokeStyle = theme.ray;
          ctx.globalAlpha = 0.55;
          ctx.lineWidth = Math.max(1, ratio);
          ctx.beginPath();
          for (const ch of world.rules.channels) {
            if (ch.type !== 'ray') continue;
            const angle = car.heading + ch.angle * RAD;
            let d = castRay(world.track, car.x, car.y, angle, world.rules.rayRange);
            if (others && others.length) d = rayToCars(car.x, car.y, angle, d, others).d;
            ctx.moveTo(sx(car.x), sy(car.y));
            ctx.lineTo(sx(car.x + Math.cos(angle) * d), sy(car.y + Math.sin(angle) * d));
          }
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        if (teams) {
          drawCar(car, colourOf(leader), big * 1.3);
          label(car, teams[leader].letter, big * 1.3, ratio, theme);
        } else {
          drawCar(car, theme['lead-car'], size * 1.3);
        }
      }
    },
  };
}

/** The living car that is furthest along; if none lives, the one that got furthest. */
export function leaderOf(world) {
  let best = -1, bestAlive = -1;
  const cars = world.cars;
  for (let i = 0; i < cars.length; i++) {
    if (best < 0 || cars[i].progress > cars[best].progress) best = i;
    if (cars[i].alive && (bestAlive < 0 || cars[i].progress > cars[bestAlive].progress)) bestAlive = i;
  }
  return bestAlive >= 0 ? bestAlive : best;
}
