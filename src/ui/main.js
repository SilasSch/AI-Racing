// Page wiring: the two modes, controls, frame loop, statistics, saving.
import { createTrainer, advance, serialize, restoreTrainer, FREEZE_DRIVER_GENS } from '../core/trainer.js';
import { DT, RULES_FAHREN, RULES_AUSDAUER } from '../core/rules.js';
import { normalizeSeed } from '../core/rng.js';
import { saveState, loadState, clearState } from './storage.js';
import { readTheme, onThemeChange } from './theme.js';
import { createTrackView, leaderOf } from './view-track.js';
import { createNetView } from './view-net.js';
import { createChart } from './view-chart.js';
import { updateGauges } from './gauges.js';
import { initDrawMode } from './draw-mode.js';
import { initProbe } from './probe.js';
import { testReference } from '../core/reference.js';
import { createLeague, advanceLeague, serializeLeague, restoreLeague, trackDifficulty, LEAGUE_POP_SIZE } from '../core/league.js';
import { TEAMS } from '../core/teams.js';
import { initRaceView, teamBadge } from './race-view.js';

const MODES = {
  fahren: {
    key: 'rennlabor:fahren', rules: RULES_FAHREN, name: 'Fahren lernen',
    note: 'Zufallsnetze lernen, eine Strecke zu fahren. Wandkontakt beendet die Fahrt.',
  },
  ausdauer: {
    key: 'rennlabor:ausdauer', rules: RULES_AUSDAUER, name: 'Ausdauer',
    note: 'Reifen, Sprit und Schaden kommen dazu. Ein zweites Netz lernt, wann die Box lohnt.',
  },
  teams: {
    key: 'rennlabor:teams', rules: RULES_AUSDAUER, name: 'Teams',
    note: 'Vier Teams mit verschiedenen Autos trainieren auf denselben Strecken. Im Tab „Rennen“ treten sie gegeneinander an.',
  },
};
const MODE_KEY = 'rennlabor:modus';
const MIN_DRIVER_GENS = 20; // generations "fahren" needs before its drivers may start endurance
const SAVE_EVERY_MS = 3000;
const MAX_FRAME_MS = 100; // a stalled tab must not trigger a catch-up race
const SLICE_MS = 12; // simulation budget per frame at "max"
const $ = (id) => document.getElementById(id);
const fmt1 = (v) => v.toLocaleString('de-DE', { maximumFractionDigits: 1 });

let theme = readTheme();
const getTheme = () => theme;
const trackView = createTrackView($('cv-track'), getTheme);
const netView = createNetView($('cv-net'), getTheme);
const chart = createChart($('chart'), $('chart-tip'), $('test-table'));

const randomSeed = () => Math.floor(Math.random() * 4294967296) >>> 0;

/** A saved state only counts for the mode it was saved in. */
function loadTrainer(name) {
  const restored = restoreTrainer(loadState(MODES[name].key));
  // A lockstep trainer belongs to a league and would wait forever on its own.
  return restored && restored.rules.id === name && !restored.lockstep ? restored : null;
}

const trainers = {
  fahren: loadTrainer('fahren') ?? createTrainer({ seed: randomSeed() }),
  ausdauer: loadTrainer('ausdauer'), // null until the user chooses how endurance starts
};
// The league of four teams, or null until the user chooses how it starts.
let league = restoreLeague(loadState(MODES.teams.key));
let teamIndex = 0; // the team whose cars the track shows
const storedMode = loadState(MODE_KEY);
let mode = Object.hasOwn(MODES, storedMode) ? storedMode : 'fahren';

/** The trainer the page shows: the mode's own, or in team mode the selected team's. */
function currentTrainer() {
  if (mode === 'teams') return league ? league.teams[teamIndex].trainer : null;
  return trainers[mode];
}
let trainer = currentTrainer();

/** The world the track shows: the trainer's own, or in team mode the league's top heat. */
function shownWorld() {
  return mode === 'teams' ? league.heats[0] : trainer.world;
}

/** In the top heat: the selected team's car that is furthest along, the living one first. */
function teamLeader(world) {
  const lineup = league.lineup[0];
  let best = -1, bestAlive = -1;
  world.cars.forEach((car, i) => {
    if (lineup[i].team !== teamIndex) return;
    if (best < 0 || car.progress > world.cars[best].progress) best = i;
    if (car.alive && (bestAlive < 0 || car.progress > world.cars[bestAlive].progress)) bestAlive = i;
  });
  return bestAlive >= 0 ? bestAlive : best;
}

/** Place of car `i` in its heat, as in a race: retired cars behind, then by distance. */
function heatPlace(world, i) {
  const out = (car) => !car.alive && car.endReason !== 'zeit';
  const me = world.cars[i];
  let place = 1;
  for (const car of world.cars) {
    if (car === me) continue;
    if (out(car) < out(me) || (out(car) === out(me) && car.progress > me.progress)) place++;
  }
  return place;
}

// Read-only view of the top heat for the browser smoke test.
window.__rennlaborHeat = () => (league ? league.heats[0].cars.map((car, i) => ({
  team: TEAMS[league.lineup[0][i].team].id, alive: car.alive, progress: car.progress,
})) : null);
let running = false;
let speed = '1';
let carry = 0; // simulated seconds not yet turned into steps
let lastFrame = 0;
let lastSave = 0;
let seedTyped = false;
let dirty = true;
let override = null; // a view that temporarily takes over the track canvas (test drive)

/** The car to use for test drives: the one with the best result on unknown tracks. */
export function getChampion() {
  if (!trainer) return null;
  const proven = trainer.proven;
  const genome = proven?.genome ?? trainer.champion;
  if (!genome) return null;
  // Say which car this is. It is usually not the car the "Teststrecken" tile is showing.
  const label = proven
    ? `Auto aus Generation ${proven.gen} (bisher bestes Testergebnis: ${proven.passed} von 20)`
    : `Bestes Auto aus Generation ${trainer.gen} (noch nicht getestet)`;
  return {
    genome, label, modeName: mode === 'teams' ? `Teams, ${TEAMS[teamIndex].name}` : MODES[mode].name,
    sizes: trainer.sizes, rules: trainer.rules, spec: trainer.spec, difficulty: trainer.difficulty,
  };
}

function save() {
  lastSave = performance.now();
  if (mode === 'teams') {
    if (league) saveState(MODES.teams.key, serializeLeague(league));
  } else if (trainer) {
    saveState(MODES[mode].key, serialize(trainer));
  }
}

/** Advances training by `steps`: one trainer, or in team mode the whole league in lockstep. */
function step(steps) {
  return mode === 'teams' ? advanceLeague(league, steps) : advance(trainer, steps);
}

function setRunning(next) {
  running = Boolean(next && trainer);
  const begun = trainer && (trainer.gen > 0 || shownWorld().steps > 0);
  $('btn-start').textContent = running ? 'Pause' : begun ? 'Weiter' : 'Start';
  $('btn-start').disabled = !trainer;
  if (!running) save();
  dirty = true;
}

function setSpeed(next) {
  speed = next;
  for (const s of ['1', '4', '16', 'max']) $(`speed-${s}`).setAttribute('aria-pressed', String(s === speed));
  carry = 0;
}

/** Options for the learning curve: pit stops in endurance modes, the perfect driver in "fahren". */
function chartOpts() {
  return { endurance: mode !== 'fahren', reference: mode === 'fahren' && trainer ? testReference(trainer) : null };
}

/** The net canvas describes the net it shows: inputs depend on the mode. */
function describeNet() {
  const inputs = (trainer?.sizes ?? [MODES[mode].rules.channels.length])[0];
  $('cv-net').setAttribute('aria-label', `Neuronales Netz des führenden Autos: ${inputs} Eingaben, zwei Zwischenschichten, 2 Ausgaben`);
}

function updateStats() {
  describeNet();
  // In team mode the league's numbers: a team loaded from a stage 3 state may already be a
  // generation ahead and wait.
  const teams = mode === 'teams' && league;
  $('stat-gen').textContent = String(teams ? league.gen : trainer ? trainer.gen : 0);
  const level = Math.round((teams ? league.difficulty : trainer ? trainer.difficulty : 0) * 10);
  $('stat-diff').textContent = String(level);
  const meter = $('diff-meter');
  if (meter.children.length !== 10) meter.replaceChildren(...Array.from({ length: 10 }, () => document.createElement('i')));
  [...meter.children].forEach((bar, i) => bar.classList.toggle('on', i < level));
  const test = trainer?.tests.at(-1);
  $('stat-test').textContent = test ? String(test.passed) : '–';
  const reference = mode === 'fahren' && trainer ? testReference(trainer) : null;
  $('stat-ref').hidden = !(reference && test);
  if (reference && test) $('stat-ref').textContent = `Tempo ${Math.round((test.meanSpeed / reference) * 100)} % der Referenz`;
  const last = trainer?.history.at(-1);
  $('stat-stops').textContent = last && Number.isFinite(last.stops) ? fmt1(last.stops) : '–';
  $('btn-probe').disabled = !getChampion();
  document.dispatchEvent(new CustomEvent('rennlabor:champion'));
}

function syncInputs() {
  // In team mode the seed is the league's: each team's own seed is derived from it.
  const shownSeed = mode === 'teams' ? league?.seed : trainer?.seed;
  if (!seedTyped) $('seed').value = shownSeed === undefined ? '' : String(shownSeed);
  const evo = trainer?.evo ?? { rate: 0.1, sigma: 0.15 };
  $('mut-rate').value = String(evo.rate);
  $('mut-sigma').value = String(evo.sigma);
  $('mut-rate').disabled = $('mut-sigma').disabled = !trainer;
  $('mut-rate-value').textContent = `${Math.round(evo.rate * 100)} %`;
  $('mut-sigma-value').textContent = evo.sigma.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** The line beside the mode switch: what this mode is, or which phase of learning runs. */
function modeNote() {
  if (mode !== 'fahren' && trainer && trainer.freezeGens > 0) {
    return trainer.gen < trainer.freezeGens
      ? `Phase 1 von 2: Nur der Boxenfunk lernt. Der Fahrer ist bis Generation ${trainer.freezeGens} eingefroren, alle Autos fahren gleich.`
      : 'Phase 2 von 2: Fahrer und Boxenfunk lernen gemeinsam.';
  }
  return MODES[mode].note;
}

/** The driver that endurance starts from: the car with the best test result in "fahren". */
function bestDriver() {
  const source = trainers.fahren;
  const genome = source.proven?.genome ?? source.champion;
  if (!genome) return null;
  const which = source.proven
    ? `das Auto mit dem besten Testergebnis aus „Fahren lernen“ (Generation ${source.proven.gen}, ${source.proven.passed} von 20)`
    : `das beste Auto aus Generation ${source.gen} von „Fahren lernen“`;
  return { genome, which, sizes: source.sizes, difficulty: source.difficulty };
}

function onGeneration() {
  updateStats();
  $('mode-note').textContent = modeNote();
  chart.update(trainer.history, trainer.tests, chartOpts());
  renderLeague();
  document.dispatchEvent(new CustomEvent('rennlabor:league'));
  // A league state is about seven times as large as a single trainer's: save it less often.
  if (performance.now() - lastSave > (mode === 'teams' ? 4 : 1) * SAVE_EVERY_MS) save();
}

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

function statusText(world, leader) {
  if (trainer.gen === 0 && world.steps === 0 && !running) {
    return mode !== 'fahren'
      ? '<strong>Die Autos stehen am Start.</strong> Jedes hat einen Fahrer und einen Boxenfunk, der noch nichts weiß.'
      : '<strong>60 Zufallsnetze stehen am Start.</strong> Nach dem Start scheitern fast alle sofort. Genau daraus wird gelernt.';
  }
  let alive = 0;
  for (const car of world.cars) if (car.alive) alive++;
  const car = leader >= 0 ? world.cars[leader] : null;
  const kmh = car ? Math.round(car.state.vx * 3.6) : 0;
  const head = `Generation <strong>${trainer.gen + 1}</strong> · Strecke ${trainer.trackIndex + 1} von ${trainer.rules.tracksPerGen}`;
  if (mode === 'teams') {
    const place = car ? `Platz <strong>${heatPlace(world, leader)}</strong> von ${world.cars.length}` : 'kein Auto';
    const what = car ? ` · Runde ${car.laps + 1}, ${car.pit ? 'in der Box' : `${kmh} km/h`}` : '';
    const level = Math.round(trackDifficulty(league, league.trackIndex) * 10);
    const track = `Generation <strong>${league.gen + 1}</strong> · Strecke ${league.trackIndex + 1} von ${trainer.rules.tracksPerGen}, Schwierigkeit ${level}/10`;
    return `Spitzengruppe · ${track} · Rennzeit ${clock(world.time)} von ${clock(world.maxSteps * DT)} · Team <strong>${TEAMS[teamIndex].name}</strong>: ${place}${what}`;
  }
  if (mode !== 'fahren') {
    const lead = car ? ` · Führender: Runde ${car.laps + 1}, ${car.stops} ${car.stops === 1 ? 'Stopp' : 'Stopps'}, ${car.pit ? 'in der Box' : `${kmh} km/h`}` : '';
    return `${head} · Rennzeit ${clock(world.time)} von ${clock(trainer.raceSeconds)} · <strong>${alive}</strong> von ${world.cars.length} im Rennen${lead}`;
  }
  return `${head} · <strong>${alive}</strong> von ${world.cars.length} Autos unterwegs · Führender ${kmh} km/h`;
}

function draw() {
  if (override) {
    override.draw();
    return;
  }
  if (!trainer) {
    if (trackView.track !== null) trackView.setTrack(null);
    trackView.draw(null, -1);
    const channels = MODES[mode].rules.channels;
    netView.draw([channels.length, 16, 16, 2], null, null, null, channels);
    $('status').innerHTML = `Wähle unten, womit <strong>${MODES[mode].name}</strong> beginnt.`;
    return;
  }
  const world = shownWorld();
  if (trackView.track !== world.track) trackView.setTrack(world.track);
  const teams = mode === 'teams';
  const leader = teams ? teamLeader(world) : leaderOf(world);
  trackView.draw(world, leader, teams ? {
    teams: league.lineup[0].map(({ team }) => ({ colour: TEAMS[team].colour, letter: TEAMS[team].letter, dim: team !== teamIndex })),
  } : {});
  const car = world.cars[leader];
  netView.draw(car?.sizes ?? trainer.sizes, car?.genome ?? null, car?.input ?? null, car?.scratch ?? null, trainer.rules.channels);
  if (mode !== 'fahren') {
    $('gauges-title').textContent = teams ? `Führendes Auto von ${TEAMS[teamIndex].name}` : 'Führendes Auto';
    updateGauges(car ?? null, trainer.rules);
  }
  $('status').innerHTML = statusText(world, leader);
}

function frame(now) {
  const delta = Math.min(MAX_FRAME_MS, now - lastFrame);
  lastFrame = now;
  if (override) {
    override.step(delta, speed);
    dirty = true;
  } else if (running && trainer) {
    if (speed === 'max') {
      const start = performance.now();
      // The league steps all 160 cars of the four teams at once, so it gets smaller bites.
      const bite = mode === 'teams' ? 10 : 40;
      while (performance.now() - start < SLICE_MS) if (step(bite)) onGeneration();
    } else {
      carry += (delta / 1000) * Number(speed);
      const steps = Math.floor(carry / DT);
      carry -= steps * DT;
      if (steps > 0 && step(steps)) onGeneration();
    }
    dirty = true;
  }
  if (dirty) {
    dirty = false;
    draw();
  }
  requestAnimationFrame(frame);
}

/** The seed for a new run: what was typed, or a random one. null if the typing is no number. */
function pickSeed() {
  const raw = $('seed').value.trim();
  if (!seedTyped || raw === '') return randomSeed();
  if (/^\d+$/.test(raw)) return normalizeSeed(raw);
  $('seed-hint').hidden = false;
  return null;
}

/** Brings every mode-dependent part of the page in line with `mode` and `trainer`. */
function refresh() {
  const endurance = mode !== 'fahren';
  const teams = mode === 'teams';
  for (const name of Object.keys(MODES)) $(`mode-${name}`).setAttribute('aria-pressed', String(name === mode));
  $('team-picker').hidden = !(teams && league);
  $('league').hidden = !(teams && league);
  $('explain-teams').hidden = !teams;
  renderTeamPicker();
  renderLeague();
  $('mode-note').textContent = modeNote();
  $('start-choice').hidden = !(endurance && !trainer);
  $('speed-16').hidden = !endurance;
  if (!endurance && speed === '16') setSpeed('4');
  $('gauges').hidden = !(endurance && trainer);
  $('tile-stops').hidden = !endurance;
  $('tiles').classList.toggle('four', endurance);
  $('explain-ausdauer').hidden = mode !== 'ausdauer';
  $('explain-fahren').hidden = endurance;
  if (endurance && !trainer) {
    const best = bestDriver();
    const enough = trainers.fahren.gen >= MIN_DRIVER_GENS && best !== null;
    $('btn-from-drivers').disabled = !enough;
    const cars = teams ? `Alle ${LEAGUE_POP_SIZE} Autos jedes der vier Teams` : 'Alle 60 Autos';
    $('choice-title').textContent = `Womit soll „${MODES[mode].name}“ beginnen?`;
    $('drivers-why').textContent = enough
      ? `${cars} bekommen ${best.which} als Fahrer. ${FREEZE_DRIVER_GENS} Generationen lang lernt nur der Boxenfunk, danach beide.`
      : `Dafür braucht „Fahren lernen“ mindestens ${MIN_DRIVER_GENS} Generationen. Bisher sind es ${trainers.fahren.gen}.`;
    $('zero-why').textContent = teams
      ? `Vier mal ${LEAGUE_POP_SIZE} Zufallsnetze. Sie müssen Fahren und Boxenstrategie zugleich lernen, das dauert deutlich länger.`
      : '60 Zufallsnetze. Sie müssen Fahren und Boxenstrategie zugleich lernen, das dauert deutlich länger.';
  }
  syncInputs();
  updateStats();
  chart.update(trainer?.history ?? [], trainer?.tests ?? [], chartOpts());
  setRunning(false);
  trackView.refresh();
  dirty = true;
}

function setMode(next) {
  if (next === mode) return;
  override?.stop();
  save();
  mode = next;
  trainer = currentTrainer();
  carry = 0;
  seedTyped = false;
  $('seed-hint').hidden = true;
  $('start-note').hidden = true;
  saveState(MODE_KEY, mode);
  refresh();
}

function startEndurance(fromDrivers) {
  const seed = pickSeed();
  if (seed === null) return;
  $('seed-hint').hidden = true;
  seedTyped = false;
  let next = null;
  if (fromDrivers) {
    // One proven driver for every car and a frozen phase: then the cars differ only in
    // strategy, and the strategy net gets a clean signal (measured in docs/stufe-2-nachweis.md).
    const best = bestDriver();
    next = best && createTrainer({
      seed, rules: RULES_AUSDAUER, freezeDriverGens: FREEZE_DRIVER_GENS,
      drivers: { genomes: [best.genome], sizes: best.sizes, difficulty: best.difficulty },
    });
    $('start-note').hidden = Boolean(next); // tell the user if the driver did not fit
  } else {
    $('start-note').hidden = true;
  }
  trainers.ausdauer = next ?? createTrainer({ seed, rules: RULES_AUSDAUER });
  trainer = trainers.ausdauer;
  refresh();
}

/** Starts the league of four teams: from the best driver of "fahren", or from random nets. */
function startLeague(fromDrivers) {
  const seed = pickSeed();
  if (seed === null) return;
  $('seed-hint').hidden = true;
  seedTyped = false;
  let next = null;
  if (fromDrivers) {
    const best = bestDriver();
    next = best && createLeague({ seed, freezeDriverGens: FREEZE_DRIVER_GENS, driver: { genome: best.genome, sizes: best.sizes, difficulty: best.difficulty } });
    $('start-note').hidden = Boolean(next);
  } else {
    $('start-note').hidden = true;
  }
  league = next ?? createLeague({ seed });
  teamIndex = 0;
  trainer = currentTrainer();
  raceView.abort();
  refresh();
  document.dispatchEvent(new CustomEvent('rennlabor:league'));
}

function renderTeamPicker() {
  const picker = $('team-picker');
  if (picker.children.length !== TEAMS.length) {
    picker.replaceChildren(...TEAMS.map((team, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.id = `team-${team.id}`;
      button.title = team.blurb;
      button.append(teamBadge(team), document.createTextNode(team.name));
      button.addEventListener('click', () => {
        if (!league) return;
        override?.stop();
        teamIndex = i;
        trainer = currentTrainer();
        renderTeamPicker();
        syncInputs();
        updateStats();
        chart.update(trainer.history, trainer.tests, chartOpts());
        dirty = true;
      });
      return button;
    }));
    $('team-blurbs').textContent = TEAMS.map((team) => `${team.name}: ${team.blurb}`).join(' ');
  }
  [...picker.children].forEach((button, i) => button.setAttribute('aria-pressed', String(i === teamIndex)));
}

/** The league table: what each team's best car did in the last generation. */
function renderLeague() {
  const table = $('league-table');
  if (!league) { table.replaceChildren(); return; }
  const head = document.createElement('tr');
  for (const h of ['Team', 'km/h', 'Stopps', 'Überholt', 'Kontakte', 'Ausfälle', 'Test']) {
    const th = document.createElement('th');
    th.textContent = h;
    head.append(th);
  }
  const thead = document.createElement('thead');
  thead.append(head);
  const body = document.createElement('tbody');
  for (const { team, trainer: t } of league.teams) {
    const last = t.history.at(-1);
    const test = t.tests.at(-1);
    const tr = document.createElement('tr');
    const name = document.createElement('td');
    const wrap = document.createElement('span');
    wrap.className = 'name';
    wrap.append(teamBadge(team), document.createTextNode(team.name));
    name.append(wrap);
    // generations from before traffic have no counts
    const count = (v) => (Number.isFinite(v) ? fmt1(v) : '–');
    const cells = last
      ? [String(Math.round(last.best * 3.6)), fmt1(last.stops), count(last.overtakes), count(last.contacts), `${last.retired}/3`, test ? `${test.passed}/20` : '–']
      : ['–', '–', '–', '–', '–', '–'];
    tr.append(name, ...cells.map((text) => { const td = document.createElement('td'); td.textContent = text; return td; }));
    body.append(tr);
  }
  table.replaceChildren(thead, body);
}

function reset() {
  if (mode === 'teams') {
    // The league starts over with the choice of how to begin.
    override?.stop();
    raceView.abort();
    league = null;
    trainer = null;
    clearState(MODES.teams.key);
    refresh();
    document.dispatchEvent(new CustomEvent('rennlabor:league'));
    return;
  }
  if (mode === 'ausdauer') {
    // Endurance starts over with the choice of how to begin; the seed is read when choosing.
    override?.stop();
    trainers.ausdauer = null;
    trainer = null;
    clearState(MODES.ausdauer.key);
    refresh();
    return;
  }
  const seed = pickSeed();
  if (seed === null) return;
  $('seed-hint').hidden = true;
  seedTyped = false;
  override?.stop();
  trainers.fahren = createTrainer({ seed });
  trainer = trainers.fahren;
  carry = 0;
  refresh();
}

function showView() {
  const views = ['training', 'rennen', 'zeichnen'];
  const asked = window.location.hash.slice(1);
  const view = views.includes(asked) ? asked : 'training';
  for (const name of views) {
    $(`view-${name}`).hidden = name !== view;
    if (name === view) $(`tab-${name}`).setAttribute('aria-current', 'page');
    else $(`tab-${name}`).removeAttribute('aria-current');
  }
  if (view !== 'training') {
    setRunning(false);
    override?.stop();
  }
  document.dispatchEvent(new CustomEvent('rennlabor:view', { detail: view }));
  trackView.refresh();
  chart.resize();
  dirty = true;
}

// --- wiring ---
$('btn-start').addEventListener('click', () => {
  override?.stop();
  setRunning(!running);
});
for (const s of ['1', '4', '16', 'max']) $(`speed-${s}`).addEventListener('click', () => setSpeed(s));
for (const name of Object.keys(MODES)) $(`mode-${name}`).addEventListener('click', () => setMode(name));
$('btn-from-drivers').addEventListener('click', () => (mode === 'teams' ? startLeague(true) : startEndurance(true)));
$('btn-from-zero').addEventListener('click', () => (mode === 'teams' ? startLeague(false) : startEndurance(false)));
$('btn-reset').addEventListener('click', reset);
$('seed').addEventListener('input', () => { seedTyped = true; $('seed-hint').hidden = true; });
/** The trainers a slider applies to: in team mode all four, so the teams keep differing only by car and net. */
const tunedTrainers = () => (mode === 'teams' ? (league ? league.teams.map((t) => t.trainer) : []) : trainer ? [trainer] : []);
$('mut-rate').addEventListener('input', (e) => { for (const t of tunedTrainers()) t.evo.rate = Number(e.target.value); syncInputs(); });
$('mut-sigma').addEventListener('input', (e) => { for (const t of tunedTrainers()) t.evo.sigma = Number(e.target.value); syncInputs(); });

window.addEventListener('hashchange', showView);
window.addEventListener('resize', () => { trackView.refresh(); chart.resize(); dirty = true; });
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
window.addEventListener('pagehide', save);
onThemeChange(() => { theme = readTheme(); trackView.refresh(); dirty = true; document.dispatchEvent(new CustomEvent('rennlabor:theme')); });
document.fonts?.ready.then(() => { dirty = true; });

initProbe({
  trackView, netView, getTheme, getChampion,
  pause: () => setRunning(false),
  takeOver: (view) => { override = view; dirty = true; },
  release: () => { override = null; dirty = true; },
});
initDrawMode({ getTheme, getChampion, getSpeed: () => speed });
const raceView = initRaceView({ getTheme, getLeague: () => league });

refresh();
showView();
requestAnimationFrame((now) => { lastFrame = now; requestAnimationFrame(frame); });
