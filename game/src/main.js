// Comet Cove Grand Prix — boot, game loop, camera, screen flow.
// An original kart racer: 8 karts, 3 laps, two circuits, drift boosts,
// position-weighted items and rivals who brake late and mean it.

import { VIEW_W, VIEW_H } from './config.js';
import { createRace, stepRace, playerOf, burst } from './state.js';
import { paintWorld, drawScene } from './render.js';
import { drawHud, drawTitle, drawResults } from './hud.js';
import { Input } from './input.js';
import { KartAudio } from './audio.js';
import { stageShot, followCamera } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const g = canvas.getContext('2d');
const status = document.getElementById('status');
const audio = new KartAudio();

const ui = { screen: 'title', trackIndex: 0, difficultyIndex: 1, returnTo: 'title' };
let race = createRace({ trackIndex: 0, difficultyIndex: 1, seed: 7 });
let world = paintWorld(race);
let camera = followCamera(race);
let lastCountdownShown = 4;
let resultsAt = 0;

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
let frozen = null;
if (shotName) {
  const staged = stageShot(shotName, Number(params.get('seed') || 7));
  if (staged) {
    race = staged.race;
    world = paintWorld(race);
    camera = staged.camera;
    ui.screen = staged.screen;
    frozen = staged;
  }
}

function newRace() {
  race = createRace({
    trackIndex: ui.trackIndex,
    difficultyIndex: ui.difficultyIndex,
    seed: 7 + Math.floor(Math.random() * 100000),
  });
  world = paintWorld(race);
  camera = followCamera(race);
  lastCountdownShown = 4;
  ui.screen = 'race';
  status.textContent = `${race.trackDef.name}, 3 laps. Countdown started.`;
}

function handleAction(action, id) {
  audio.ensure();
  if (action === 'button') {
    audio.click();
    if (id.startsWith('track:')) {
      ui.trackIndex = Number(id.split(':')[1]);
      race = createRace({ trackIndex: ui.trackIndex, difficultyIndex: ui.difficultyIndex, seed: 7 });
      world = paintWorld(race);
      camera = followCamera(race);
    } else if (id.startsWith('diff:')) ui.difficultyIndex = Number(id.split(':')[1]);
    else if (id === 'start' || id === 'again') newRace();
    else if (id === 'resume') ui.screen = 'race';
    else if (id === 'restart') newRace();
    else if (id === 'title') { ui.screen = 'title'; race = createRace({ trackIndex: ui.trackIndex, difficultyIndex: ui.difficultyIndex, seed: 7 }); world = paintWorld(race); camera = followCamera(race); }
    else if (id === 'closeHelp') ui.screen = ui.returnTo;
    return;
  }
  if (action === 'pauseToggle') {
    if (ui.screen === 'race') ui.screen = 'pause';
    else if (ui.screen === 'pause') ui.screen = 'race';
    else if (ui.screen === 'help') ui.screen = ui.returnTo;
  }
  if (action === 'helpToggle') {
    if (ui.screen === 'help') ui.screen = ui.returnTo;
    else { ui.returnTo = ui.screen; ui.screen = 'help'; }
  }
  if (action === 'muteToggle') { audio.muted = !audio.muted; status.textContent = audio.muted ? 'Sound off.' : 'Sound on.'; }
  if (action === 'restart' && (ui.screen === 'race' || ui.screen === 'pause' || ui.screen === 'results')) newRace();
  if (action === 'confirm' && ui.screen === 'title') newRace();
}

const input = new Input(canvas, handleAction);

function playEvents() {
  for (const ev of race.events) {
    const mine = ev.kart === 0;
    if (ev.type === 'go') audio.countBeep(true);
    else if (ev.type === 'pickup' && mine) audio.pickup();
    else if (ev.type === 'itemReady' && mine) audio.itemReady();
    else if (ev.type === 'itemUsed' && mine) {
      if (ev.item === 'boost') audio.boost();
      else if (ev.item === 'shield') audio.shieldUp();
      else if (ev.item === 'slick') audio.slick();
      else if (ev.item === 'orb') audio.orbLaunch();
    } else if (ev.type === 'padBoost' && mine) audio.boost();
    else if (ev.type === 'driftBoost' && mine) audio.driftBoost();
    else if (ev.type === 'spin' && mine) audio.spin();
    else if (ev.type === 'shieldPop' && mine) audio.shieldPop();
    else if (ev.type === 'bump' && (ev.a === 0 || ev.b === 0)) audio.bump();
    else if (ev.type === 'finalLap') audio.finalLap();
    else if (ev.type === 'playerFinished') {
      audio.fanfare(ev.position === 1);
      resultsAt = performance.now() + 1600;
      const p = playerOf(race);
      const colors = ['#ffd166', '#ff5964', '#4cc9f0', '#57cc4f'];
      colors.forEach((c, i) => burst(race, p.x + (i - 1.5) * 80, p.y - 70, c, 20));
      status.textContent = `You finished ${ev.position} of ${race.karts.length}.`;
    }
  }
}

let last = performance.now();
let accumulator = 0;
const STEP = 1 / 60;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;

  if (!frozen && (ui.screen === 'race')) {
    accumulator += dt;
    let guard = 0;
    while (accumulator >= STEP && guard++ < 6) {
      stepRace(race, input.controls(), STEP);
      playEvents();
      accumulator -= STEP;
    }
    if (race.phase === 'countdown') {
      const shown = Math.ceil(race.countdown - 0.6);
      if (shown !== lastCountdownShown && shown >= 1 && shown <= 3) {
        lastCountdownShown = shown;
        audio.countBeep(false);
      }
    }
    if (race.phase === 'finished' && resultsAt && now > resultsAt) {
      ui.screen = 'results';
      resultsAt = 0;
    }
    // Camera: smooth follow with speed lookahead, gentle zoom-out at pace.
    const target = followCamera(race);
    const p = playerOf(race);
    const speed = Math.hypot(p.vx, p.vy);
    target.zoom = race.phase === 'countdown' ? 0.94 : 1.06 - Math.min(0.16, speed / 4200);
    camera.x += (target.x - camera.x) * Math.min(1, dt * 5);
    camera.y += (target.y - camera.y) * Math.min(1, dt * 5);
    camera.zoom += (target.zoom - camera.zoom) * Math.min(1, dt * 2.5);
    audio.setEngine(Math.min(1, speed / 560), race.time < p.boostUntil, race.phase === 'racing');
  } else {
    audio.setEngine(0, false, false);
    if (ui.screen === 'title') {
      // Slow orbit over the grid behind the title panel.
      const start = race.track.samples[0];
      camera.x = start.x + Math.cos(now / 9000) * 130;
      camera.y = start.y + Math.sin(now / 9000) * 90;
      camera.zoom = 0.9;
    }
  }

  drawScene(g, race, world, camera);
  if (ui.screen === 'title') drawTitle(g, ui, race);
  else if (ui.screen === 'results') { drawHud(g, race, { screen: 'race' }); drawResults(g, race, ui); }
  else drawHud(g, race, ui);
}
requestAnimationFrame(frame);
