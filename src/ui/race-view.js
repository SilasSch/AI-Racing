// The race tab: a race of the four teams, in traffic or as a ghost race, with standings and
// strategy chart.
import { generateTrack } from '../core/generator.js';
import { createRace, stepRace, standings, stintBars, startQualifying, advanceQualifying, raceCandidates } from '../core/race.js';
import { DT, RULES_AUSDAUER } from '../core/rules.js';
import { TEAMS } from '../core/teams.js';
import { createTrackView } from './view-track.js';
import { drawStrategy } from './view-strategy.js';
import { getDrawnTrack } from './draw-mode.js';

const SLICE_MS = 12;
const TABLE_EVERY_MS = 200;
const STATUS = { 'fährt': 'fährt', box: 'in der Box', ziel: 'im Ziel', schaden: 'Ausfall: Schaden', sprit: 'Ausfall: Tank leer', stillstand: 'Ausfall: steht' };
const pct = (v) => `${Math.round(v * 100)} %`;
const metres = (v) => `${Math.round(v).toLocaleString('de-DE')} m`;
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
/** Seeds with the top bit set are never used for training tracks. */
const unseenSeed = () => ((Math.floor(Math.random() * 4294967296) | 0x80000000) >>> 0);

function cell(text, className, title) {
  const td = document.createElement('td');
  if (className) td.className = className;
  if (title) td.title = title;
  td.textContent = text;
  return td;
}

/** A random grid for `n` cars: grid[i] is the slot of entry i. */
function drawGrid(n) {
  const slots = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  return slots;
}

export function teamBadge(team) {
  const badge = document.createElement('span');
  badge.className = `badge ${team.colour}`;
  badge.textContent = team.letter;
  return badge;
}

export function initRaceView({ getTheme, getLeague }) {
  const $ = (id) => document.getElementById(id);
  const view = createTrackView($('cv-race'), getTheme);
  const message = $('race-msg');
  const button = $('btn-race');
  const secondsInput = $('race-seconds');
  let race = null;
  let source = 'new'; // 'new' | 'drawn'
  let traffic = true; // with traffic, or a ghost race
  let speed = '16';
  let carry = 0;
  let lastFrame = 0;
  let lastTable = 0;
  let visible = false;
  let finished = false;
  let qualifying = null; // a qualifying in progress: { q, teams, track, seconds }

  /** The cars the teams field, or the reason there is no race yet. */
  function lineup() {
    const league = getLeague();
    if (!league || league.gen < 1) return { reason: 'Für ein Rennen braucht es trainierte Teams. Starte im Tab „Training“ den Modus „Teams“ und lass mindestens eine Generation laufen.' };
    const teams = league.teams.map(({ team, trainer }) => ({
      team, candidates: raceCandidates(trainer), sizes: trainer.sizes, rules: trainer.rules, spec: trainer.spec,
    }));
    if (teams.some((t) => !t.candidates.length)) return { reason: 'Noch hat nicht jedes Team ein bestes Auto. Lass das Training eine Generation weiterlaufen.' };
    return { teams, difficulty: league.difficulty };
  }

  function renderTable() {
    const table = $('standings');
    const head = document.createElement('tr');
    for (const h of ['Platz', 'Team', 'Runden', 'Abstand', 'Stint', 'Sprit', 'Reifen', 'Schaden', 'Stopps', 'Überholt', 'Kontakte', 'Status']) {
      const th = document.createElement('th');
      th.textContent = h;
      if (h === 'Team') th.className = 'left';
      if (h === 'Überholt') th.title = 'Überholmanöver auf der Strecke; im Tooltip jeder Zeile, wie oft das Auto überholt wurde';
      head.append(th);
    }
    const thead = document.createElement('thead');
    thead.append(head);
    const body = document.createElement('tbody');
    const rows = race ? standings(race) : TEAMS.map((team) => ({ team, placeholder: true }));
    for (const row of rows) {
      const tr = document.createElement('tr');
      const name = document.createElement('td');
      const wrap = document.createElement('span');
      wrap.className = 'name';
      wrap.append(teamBadge(row.team), document.createTextNode(row.team.name));
      name.append(wrap);
      if (row.placeholder) {
        tr.append(cell('–'), name, ...Array.from({ length: 10 }, () => cell('–')));
      } else {
        if (row.retired) tr.className = 'out';
        tr.append(
          cell(String(row.position)), name, cell(String(row.laps)), cell(row.position === 1 ? '–' : metres(row.gap)),
          cell(String(row.stint)), cell(pct(row.fuel)), cell(pct(row.tyres)), cell(pct(row.damage)), cell(String(row.stops)),
          cell(String(row.overtakes), '', `überholt worden: ${row.overtaken}`), cell(String(row.contacts)),
          cell(STATUS[row.status] ?? row.status),
        );
      }
      body.append(tr);
    }
    table.replaceChildren(thead, body);
    const seconds = race ? race.seconds : Number(secondsInput.value);
    const bars = race ? stintBars(race) : TEAMS.map((team) => ({ team, stints: [], stops: [], out: null }));
    drawStrategy($('strategy'), bars, seconds, race ? race.time : 0);
  }

  function paint() {
    if (!visible) return;
    if (!race) { view.drawMarkers([]); return; }
    view.drawMarkers(race.entries.map((e) => ({
      state: e.car.state, pit: Boolean(e.car.pit), out: !e.car.alive && e.car.endReason !== 'zeit', colour: e.team.colour, letter: e.team.letter,
    })));
  }

  function refresh() {
    const drawn = getDrawnTrack();
    $('race-track-drawn').disabled = !drawn || Boolean(race && !finished) || Boolean(qualifying);
    $('race-track-new').disabled = Boolean(race && !finished) || Boolean(qualifying);
    if (!drawn && source === 'drawn') source = 'new';
    $('race-track-new').setAttribute('aria-pressed', String(source === 'new'));
    $('race-track-drawn').setAttribute('aria-pressed', String(source === 'drawn'));
    for (const [id, on] of [['race-traffic-on', true], ['race-traffic-off', false]]) {
      $(id).setAttribute('aria-pressed', String(traffic === on));
      $(id).disabled = Boolean(race && !finished) || Boolean(qualifying);
    }
    $('race-track-drawn').title = drawn ? '' : 'Zeichne zuerst im Tab „Strecke zeichnen“ eine gültige Strecke.';
    const seconds = Number(secondsInput.value);
    $('race-seconds-value').textContent = `${clock(seconds)} min`;
    const [min, max] = RULES_AUSDAUER.raceSeconds;
    $('race-seconds-hint').textContent = seconds > max ? 'länger als im Training (dort knapp 7 bis gut 9 Minuten)' : seconds < min ? 'kürzer als im Training (dort knapp 7 bis gut 9 Minuten)' : '';
    secondsInput.disabled = Boolean(race && !finished) || Boolean(qualifying);
    for (const s of ['1', '4', '16', 'max']) $(`race-speed-${s}`).setAttribute('aria-pressed', String(s === speed));
    const ready = lineup();
    const runningNow = Boolean(race && !finished) || Boolean(qualifying);
    button.textContent = runningNow ? 'Abbrechen' : 'Rennen starten';
    button.disabled = !runningNow && !ready.teams;
    if (!race && !qualifying) message.textContent = ready.reason ?? `Bereit: vier Autos ${traffic ? 'mit Verkehr' : 'als Geisterrennen'}, ${source === 'drawn' ? 'deine gezeichnete Strecke' : 'eine neue Zufallsstrecke'}, ${clock(seconds)} Minuten.`;
  }

  function stop() {
    qualifying = null;
    race = null;
    finished = false;
    view.setTrack(null);
    renderTable();
    refresh();
    paint();
  }

  function finish() {
    finished = true;
    const rows = standings(race);
    const winner = rows[0];
    const outs = rows.filter((r) => r.retired).map((r) => `${r.team.name} (${STATUS[r.status].replace('Ausfall: ', '')})`);
    const where = source === 'drawn' ? 'auf deiner gezeichneten Strecke' : 'auf einer neuen Zufallsstrecke';
    const grid = race.grid ? ` Startaufstellung: ${race.grid.map((e) => e.team.name).join(', ')}.` : '';
    message.textContent = `Rennen beendet ${where}${race.traffic ? ', mit Verkehr' : ', als Geisterrennen'}. ${winner.retired ? 'Kein Auto kam ins Ziel.' : `Sieger: ${winner.team.name} mit ${metres(winner.distance)} und ${winner.stops} ${winner.stops === 1 ? 'Stopp' : 'Stopps'}.`}${outs.length ? ` Ausgefallen: ${outs.join(', ')}.` : ''}${grid}`;
    renderTable();
    refresh();
  }

  function begin() {
    const ready = lineup();
    if (!ready.teams || qualifying) { refresh(); return; }
    const drawn = getDrawnTrack();
    if (source === 'drawn' && !drawn) { source = 'new'; }
    const track = source === 'drawn' ? drawn : generateTrack(unseenSeed(), ready.difficulty);
    const seconds = Number(secondsInput.value);
    // Qualifying first. It takes a few seconds of computing, so it runs in slices between
    // frames, shows its progress and can be dropped at any time.
    const qualiTracks = [generateTrack(unseenSeed(), ready.difficulty), generateTrack(unseenSeed(), ready.difficulty)];
    qualifying = { q: startQualifying(ready.teams, qualiTracks, seconds), teams: ready.teams, track, seconds };
    refresh();
    requestAnimationFrame(qualifyFrame);
  }

  function qualifyFrame() {
    if (!qualifying) return;
    const { q, teams, track, seconds } = qualifying;
    const start0 = performance.now();
    while (!q.done && performance.now() - start0 < SLICE_MS) advanceQualifying(q, 400);
    if (!q.done) {
      message.textContent = `Qualifying: Jedes Team lässt seine besten Autos auf zwei anderen unbekannten Strecken fahren. ${Math.round(q.progress * 100)} %`;
      requestAnimationFrame(qualifyFrame);
      return;
    }
    qualifying = null;
    const entries = teams.map((t, i) => ({ team: t.team, sizes: t.sizes, rules: t.rules, spec: t.spec, genome: q.picks[i].genome }));
    start(track, entries, seconds);
  }

  function start(track, entries, seconds) {
    const grid = traffic ? drawGrid(entries.length) : null;
    race = createRace(track, entries, seconds, { traffic, grid });
    // for the result: the entries from pole position backwards
    race.grid = grid ? race.entries.map((entry, i) => ({ team: entry.team, slot: grid[i] })).sort((a, b) => a.slot - b.slot) : null;
    finished = false;
    carry = 0;
    view.setTrack(track);
    message.textContent = 'Das Rennen läuft.';
    renderTable();
    refresh();
    lastFrame = performance.now();
    requestAnimationFrame(frame);
  }

  function frame(now) {
    if (!race || finished || !visible) return;
    const delta = Math.min(100, now - lastFrame);
    lastFrame = now;
    if (speed === 'max') {
      const start = performance.now();
      while (!race.done && performance.now() - start < SLICE_MS) stepRace(race);
    } else {
      carry += (delta / 1000) * Number(speed);
      let steps = Math.floor(carry / DT);
      carry -= steps * DT;
      while (steps-- > 0 && !race.done) stepRace(race);
    }
    paint();
    if (race.done) { finish(); paint(); return; }
    if (now - lastTable > TABLE_EVERY_MS) {
      lastTable = now;
      renderTable();
      message.textContent = `Das Rennen läuft: ${clock(race.time)} von ${clock(race.seconds)}.`;
    }
    requestAnimationFrame(frame);
  }

  button.addEventListener('click', () => { if ((race && !finished) || qualifying) stop(); else begin(); });
  $('race-track-new').addEventListener('click', () => { source = 'new'; if (finished) stop(); else refresh(); });
  $('race-track-drawn').addEventListener('click', () => { if (getDrawnTrack()) source = 'drawn'; if (finished) stop(); else refresh(); });
  for (const [id, on] of [['race-traffic-on', true], ['race-traffic-off', false]]) {
    $(id).addEventListener('click', () => { traffic = on; if (finished) stop(); else refresh(); });
  }
  secondsInput.addEventListener('input', () => { if (finished) stop(); else { refresh(); if (!race) renderTable(); } });
  for (const s of ['1', '4', '16', 'max']) $(`race-speed-${s}`).addEventListener('click', () => { speed = s; carry = 0; refresh(); });

  document.addEventListener('rennlabor:view', (event) => {
    const now = event.detail === 'rennen';
    if (visible && !now && ((race && !finished) || qualifying)) stop(); // leaving the tab ends a running race or qualifying
    visible = now;
    if (!visible) return;
    view.refresh();
    renderTable();
    refresh();
    paint();
  });
  document.addEventListener('rennlabor:league', () => { if (visible && !race) refresh(); });
  document.addEventListener('rennlabor:theme', () => { if (visible) { view.refresh(); paint(); } });
  window.addEventListener('resize', () => { if (visible) { view.refresh(); renderTable(); paint(); } });

  // Read-only view of the race for the browser smoke test: the cars themselves, not the table.
  window.__rennlaborRace = () => (race ? race.entries.map((e) => ({
    id: e.team.id, name: e.team.name, progress: e.car.progress, laps: e.car.laps, stops: e.car.stops,
    stints: e.car.stints.length, retired: !e.car.alive && e.car.endReason !== 'zeit',
    overtakes: e.car.overtakes ?? 0, overtaken: e.car.overtaken ?? 0, contacts: e.car.contacts ?? 0,
  })) : null);

  return {
    /** Ends a running race, e.g. when the league it draws from is reset. */
    abort() { if (race || qualifying) stop(); },
  };
}
