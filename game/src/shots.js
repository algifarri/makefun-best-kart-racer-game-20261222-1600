// Screenshot staging: each shot is reached by actually simulating the race
// (the player kart is driven by the same AI brain as the rivals), then
// freezing a moment that shows the game at its most complete.

import { createRace, stepRace, playerOf, burst } from './state.js';
import { aiDrive } from './ai.js';
import { pointAt } from './track.js';
import { TOTAL_LAPS } from './config.js';

const DT = 1 / 60;

function autopilot(race) {
  const ctl = aiDrive(race, playerOf(race), DT);
  ctl.useItem = false; // staging decides when items fire
  return ctl;
}

function runSeconds(race, seconds) {
  const steps = Math.floor(seconds / DT);
  for (let i = 0; i < steps; i++) stepRace(race, autopilot(race), DT);
}

export function stageShot(name, seed = 7) {
  if (name === 'grid') {
    const race = createRace({ seed });
    race.countdown = 3.35; // "3" on screen, whole grid + start line in frame
    return { race, camera: gridCamera(race), screen: 'race' };
  }
  if (name === 'race') {
    const race = createRace({ seed });
    race.countdown = 0.01;
    // Race until lap 2 with crates and rivals in frame, mid-pack battle.
    for (let t = 0; t < 150; t += DT) {
      stepRace(race, autopilot(race), DT);
      const p = playerOf(race);
      const crateNear = race.crates.some((c) => c.active && Math.hypot(c.x - p.x, c.y - p.y) < 520);
      const rivalNear = race.karts.some((k) => !k.isPlayer && Math.hypot(k.x - p.x, k.y - p.y) < 460);
      const speed = Math.hypot(p.vx, p.vy);
      if (race.time > 13 && p.lap === 2 && p.position <= 5 && speed > 270 && crateNear && rivalNear) break;
    }
    const p = playerOf(race);
    p.item = 'boost'; p.roulette = 0;
    p.boostUntil = race.time + 1.2; // comet flames on
    race.message = 'LAP 2'; race.messageUntil = race.time + 2;
    return { race, camera: followCamera(race), screen: 'race' };
  }
  if (name === 'item') {
    const race = createRace({ seed: seed + 3 });
    race.countdown = 0.01;
    // Hunt for a live battle: mid-pack, a rival just ahead, full speed.
    for (let t = 0; t < 120; t += DT) {
      stepRace(race, autopilot(race), DT);
      const p0 = playerOf(race);
      const rivalAhead = race.karts.some((k) => !k.isPlayer && k.progress > p0.progress && Math.hypot(k.x - p0.x, k.y - p0.y) < 430);
      const crateNear = race.crates.some((c) => c.active && Math.hypot(c.x - p0.x, c.y - p0.y) < 560);
      if (race.time > 15 && p0.position >= 2 && p0.position <= 5 && Math.hypot(p0.vx, p0.vy) > 260 && rivalAhead && crateNear) break;
    }
    const p = playerOf(race);
    // Stage an item battle around the player through real item mechanics:
    // shield up, an orb in flight at the kart ahead, a slick dropped behind.
    p.item = 'orb'; p.roulette = 0;
    p.shieldUntil = race.time + 9;
    const ahead = race.standings.find((k) => !k.isPlayer && k.progress > p.progress) || race.karts[1];
    race.orbs.push({
      x: p.x + Math.cos(p.angle) * 115, y: p.y + Math.sin(p.angle) * 115,
      vx: Math.cos(p.angle) * 620, vy: Math.sin(p.angle) * 620,
      owner: 0, target: ahead.index, born: race.time,
    });
    race.slicks.push({
      x: p.x - Math.cos(p.angle) * 130, y: p.y - Math.sin(p.angle) * 130,
      owner: 0, born: race.time - 2,
    });
    const rival = race.karts.find((k) => !k.isPlayer && Math.hypot(k.x - p.x, k.y - p.y) < 700) || race.karts[2];
    rival.boostUntil = race.time + 1.4;
    runSeconds(race, 0.12);
    p.item = 'orb'; p.shieldUntil = race.time + 9;
    return { race, camera: followCamera(race), screen: 'race' };
  }
  if (name === 'finish') {
    const race = createRace({ seed: seed + 5 });
    race.countdown = 0.01;
    runSeconds(race, 20);
    // Fast-forward the field to the last stretch: player leading into the
    // final metres, rivals strung out behind, then drive over the line.
    const L = race.track.length;
    const gaps = [0, -210, -330, -470, -620, -780, -950, -1120];
    const order = [...race.karts].sort((a, b) => (a.isPlayer ? -1 : b.isPlayer ? 1 : b.progress - a.progress));
    order.forEach((kart, i) => {
      const s = TOTAL_LAPS * L + gaps[i] - 130;
      const pt = pointAt(race.track, s, (i % 2 ? 40 : -40));
      kart.x = pt.x; kart.y = pt.y;
      kart.angle = Math.atan2(pt.ty, pt.tx);
      kart.vx = pt.tx * 430; kart.vy = pt.ty * 430;
      kart.progress = s;
      kart.lastS = ((s % L) + L) % L;
      kart.trackIndexHint = pt.index;
      kart.lap = TOTAL_LAPS;
      kart.finished = false;
      kart.item = null; kart.roulette = 0;
    });
    race.finishOrder = [];
    for (let t = 0; t < 4 && !playerOf(race).finished; t += DT) {
      stepRace(race, autopilot(race), DT);
    }
    const p = playerOf(race);
    race.phase = 'racing'; // keep HUD up; banner tells the story
    race.message = '🏆 YOU WIN!';
    race.messageUntil = race.time + 5;
    const colors = ['#ffd166', '#ff5964', '#4cc9f0', '#57cc4f', '#ff8fab'];
    for (let i = 0; i < 5; i++) {
      burst(race, p.x + (i - 2) * 90, p.y - 60 - (i % 2) * 70, colors[i], 22);
    }
    return { race, camera: followCamera(race), screen: 'race' };
  }
  return null;
}

export function followCamera(race) {
  const p = playerOf(race);
  return {
    x: p.x + p.vx * 0.22,
    y: p.y + p.vy * 0.22,
    zoom: 1.02,
  };
}

function gridCamera(race) {
  const xs = race.karts.map((k) => k.x), ys = race.karts.map((k) => k.y);
  const start = race.track.samples[0];
  return {
    x: (Math.min(...xs) + Math.max(...xs) + start.x) / 3 + 40,
    y: (Math.min(...ys) + Math.max(...ys) + start.y) / 3,
    zoom: 0.94,
  };
}
