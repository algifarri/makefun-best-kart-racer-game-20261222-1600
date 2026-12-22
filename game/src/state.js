// Race simulation: karts, physics, laps, positions, items, hazards.
// DOM-free and deterministic for a given seed, so sim scripts can drive a
// whole grand prix headlessly and screenshot staging replays real racing.

import { TRACKS, RACERS, DIFFICULTIES, TUNING, TOTAL_LAPS } from './config.js';
import { buildTrack, pointAt, nearestOnTrack, makeRng, wrapAngle } from './track.js';
import { aiDrive, clamp } from './ai.js';

export function createRace({ trackIndex = 0, difficultyIndex = 1, seed = 7 } = {}) {
  const trackDef = TRACKS[trackIndex];
  const track = buildTrack(trackDef);
  const rng = makeRng(seed);
  const race = {
    track, trackDef, trackIndex,
    difficulty: DIFFICULTIES[difficultyIndex], difficultyIndex,
    rng, seed,
    phase: 'countdown',           // countdown -> racing -> finished
    countdown: 3.6, time: 0, finishOrder: [], events: [],
    slicks: [], orbs: [], particles: [],
    crates: [], pads: [],
    message: '', messageUntil: 0,
    playerItemRoulette: 0,
  };
  // Item crate rows: four crates across the road at each marked point.
  for (const frac of trackDef.itemRows) {
    for (const lateral of [-57, -19, 19, 57]) {
      const p = pointAt(track, frac * track.length, lateral);
      race.crates.push({ x: p.x, y: p.y, active: true, respawnAt: 0, spin: rng() * 6 });
    }
  }
  for (const frac of trackDef.boostPads) {
    const p = pointAt(track, frac * track.length, 0);
    race.pads.push({ x: p.x, y: p.y, angle: Math.atan2(p.ty, p.tx), s: frac * track.length });
  }
  // The starting grid: two columns behind the finish line, player in P4 so
  // there is a race to win from the first corner.
  const gridOrder = [1, 6, 3, 0, 2, 5, 4, 7];
  race.karts = RACERS.map((def, i) => {
    const slot = gridOrder.indexOf(i);
    const row = Math.floor(slot / 2), col = slot % 2;
    const back = 70 + row * 78;
    const p = pointAt(track, -back, col === 0 ? -44 : 44);
    return {
      ...def, index: i, isPlayer: i === 0,
      x: p.x, y: p.y, angle: Math.atan2(p.ty, p.tx), vx: 0, vy: 0,
      progress: -back - slot * 0.6, lastS: nearestOnTrack(track, p.x, p.y).s,
      trackIndexHint: p.index, lateral: col === 0 ? -44 : 44, offroad: false,
      lap: 1, position: slot + 1, finished: false, finishTime: 0,
      item: null, itemTimer: 0, roulette: 0,
      boostUntil: 0, shieldUntil: 0, spinUntil: 0, invulnUntil: 0,
      drifting: false, driftCharge: 0, driftDir: 0,
      lineWander: (rng() - 0.5) * 40, wanderPhase: rng() * 6.28,
      bestLap: 0, lapStart: 0, lastLapTime: 0, topSpeed: 0, itemsUsed: 0,
    };
  });
  updatePositions(race);
  return race;
}

export function playerOf(race) { return race.karts[0]; }

// One fixed step. `input` drives the player kart; AI karts drive themselves.
export function stepRace(race, input, dt) {
  race.events.length = 0;
  if (race.phase === 'countdown') {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.phase = 'racing';
      race.message = 'GO!'; race.messageUntil = race.time + 1.1;
      race.events.push({ type: 'go' });
      for (const k of race.karts) k.lapStart = 0;
    }
    stepParticles(race, dt);
    return;
  }
  race.time += dt;
  for (const kart of race.karts) {
    if (kart.finished) { coastKart(race, kart, dt); continue; }
    const ctl = kart.isPlayer ? input : aiDrive(race, kart, dt);
    driveKart(race, kart, ctl, dt);
    if (ctl.useItem) useItem(race, kart);
  }
  stepOrbs(race, dt);
  stepCrates(race, dt);
  collideKarts(race);
  updatePositions(race);
  stepParticles(race, dt);
  const player = playerOf(race);
  if (player.finished && race.phase === 'racing') {
    race.phase = 'finished';
    race.events.push({ type: 'playerFinished', position: player.position });
  }
}

function driveKart(race, kart, ctl, dt) {
  const T = TUNING;
  const now = race.time;
  const spinning = now < kart.spinUntil;
  const boosting = now < kart.boostUntil;
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  let fwd = kart.vx * fx + kart.vy * fy;
  let lat = kart.vx * -fy + kart.vy * fx;

  // Steering only bites while rolling; drift sharpens it and loosens grip.
  const wantDrift = ctl.drift && Math.abs(ctl.steer) > 0.25 && fwd > 240 && !spinning;
  if (wantDrift && !kart.drifting) { kart.drifting = true; kart.driftDir = Math.sign(ctl.steer); kart.driftCharge = 0; }
  if (kart.drifting) {
    if (!ctl.drift || fwd < 150) {
      // Release: charged drift pays out as a mini-boost.
      if (kart.driftCharge > 0.8) {
        kart.boostUntil = Math.max(kart.boostUntil, now + 0.4 + kart.driftCharge * 0.25);
        race.events.push({ type: 'driftBoost', kart: kart.index });
      }
      kart.drifting = false; kart.driftCharge = 0;
    } else {
      kart.driftCharge = Math.min(1.4, kart.driftCharge + dt);
      if (Math.random() < 0.6) spawnParticle(race, kart.x - fx * 24, kart.y - fy * 24, -kart.vx * 0.15, -kart.vy * 0.15, 0.4, kart.driftCharge > 0.55 ? '#ffb703' : '#e8f4ff', 5);
    }
  }
  if (!spinning) {
    const speedFactor = clamp(Math.abs(fwd) / 190, 0, 1) * (1 - clamp(Math.abs(fwd) / 900, 0, 0.35));
    const rate = kart.drifting ? T.driftSteer : T.steerRate;
    kart.angle += ctl.steer * rate * speedFactor * dt * Math.sign(fwd || 1);
  } else {
    kart.angle += dt * 11; // one full, readable spin
  }

  let maxFwd = boosting ? T.boostSpeed : kart.offroad ? T.offroadSpeed : T.maxSpeed;
  if (!kart.isPlayer && !boosting) maxFwd *= race.difficulty.aiPace * kart.skill;
  if (spinning) {
    fwd *= Math.exp(-2.6 * dt);
  } else if (ctl.throttle > 0 && fwd < maxFwd) {
    const headroom = clamp(1 - fwd / (maxFwd * 1.12), 0, 1);
    fwd += T.accel * ctl.throttle * (0.35 + headroom) * dt * (boosting ? 1.5 : 1);
  } else if (ctl.throttle < 0) {
    if (fwd > 30) fwd -= T.brake * dt;
    else fwd = Math.max(-T.reverseSpeed, fwd + T.accel * 0.55 * ctl.throttle * dt);
  }
  if (boosting) {
    fwd = Math.min(T.boostSpeed, fwd + 520 * dt);
    spawnParticle(race, kart.x - fx * 30, kart.y - fy * 30, -fx * 260 + (race.rng() - 0.5) * 60, -fy * 260 + (race.rng() - 0.5) * 60, 0.32, race.rng() < 0.5 ? '#ffb703' : '#ff5964', 8);
  }
  // Drag toward the surface limit (grass and sand are slow, road is fast).
  if (fwd > maxFwd && !boosting) fwd -= (fwd - maxFwd) * Math.min(1, 2.2 * dt);
  fwd *= Math.exp(-0.12 * dt);
  lat *= Math.exp(-(kart.drifting ? T.driftGrip : T.grip) * dt);

  const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
  kart.vx = nfx * fwd + -nfy * lat;
  kart.vy = nfy * fwd + nfx * lat;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.topSpeed = Math.max(kart.topSpeed, Math.abs(fwd));

  // Progress along the centreline: unwrap arc distance so laps accumulate.
  const near = nearestOnTrack(race.track, kart.x, kart.y, kart.trackIndexHint);
  kart.trackIndexHint = near.index;
  kart.lateral = near.lateral;
  kart.offroad = near.dist > race.track.roadHalf - 6;
  let delta = near.s - kart.lastS;
  const L = race.track.length;
  if (delta > L / 2) delta -= L;
  if (delta < -L / 2) delta += L;
  // Only count plausible movement, so a shortcut across the infield earns
  // exactly the ground it covers — no more, no teleporting up the order.
  delta = clamp(delta, -40, 40);
  kart.progress += delta;
  kart.lastS = near.s;

  const lapNow = Math.floor(kart.progress / L) + 1;
  if (lapNow > kart.lap && kart.progress > 0) {
    kart.lastLapTime = now - kart.lapStart;
    if (!kart.bestLap || kart.lastLapTime < kart.bestLap) kart.bestLap = kart.lastLapTime;
    kart.lapStart = now;
    kart.lap = lapNow;
    if (kart.isPlayer && lapNow === TOTAL_LAPS) { race.message = 'FINAL LAP!'; race.messageUntil = now + 1.6; race.events.push({ type: 'finalLap' }); }
    if (kart.isPlayer && lapNow > 1 && lapNow < TOTAL_LAPS) { race.message = `LAP ${lapNow}`; race.messageUntil = now + 1.2; }
  }
  if (!kart.finished && kart.finishTime === 0 && kart.progress >= TOTAL_LAPS * L) {
    kart.finished = true;
    kart.finishTime = now;
    race.finishOrder.push(kart.index);
    race.events.push({ type: 'kartFinished', kart: kart.index, place: race.finishOrder.length });
  }
  checkPickups(race, kart);

  // Anti-stuck rescue: a kart that has barely moved for a while (spun into a
  // pack, facing a kerb) is pointed back down the road with a gentle shove,
  // so no racer — human or AI — ever sits out the grand prix.
  if (Math.hypot(kart.vx, kart.vy) < 28 && now > 4 && !kart.finished) {
    kart.stuckTime = (kart.stuckTime || 0) + dt;
    if (kart.stuckTime > 2.6) {
      const ahead = pointAt(race.track, kart.progress + 220, 0);
      kart.angle = Math.atan2(ahead.y - kart.y, ahead.x - kart.x);
      kart.vx = Math.cos(kart.angle) * 190;
      kart.vy = Math.sin(kart.angle) * 190;
      kart.spinUntil = Math.min(kart.spinUntil, now);
      kart.stuckTime = 0;
      race.events.push({ type: 'rescue', kart: kart.index });
    }
  } else {
    kart.stuckTime = 0;
  }
}

function coastKart(race, kart, dt) {
  // Finished karts roll on under AI so the results backdrop stays alive.
  const ctl = aiDrive(race, kart, dt);
  ctl.throttle = Math.min(ctl.throttle, 0.55);
  const keep = kart.finished;
  kart.finished = false;
  driveKart(race, kart, ctl, dt);
  kart.finished = keep;
}

function checkPickups(race, kart) {
  const now = race.time;
  for (const crate of race.crates) {
    if (!crate.active || kart.item || kart.roulette > 0) continue;
    if (Math.hypot(crate.x - kart.x, crate.y - kart.y) < 44) {
      crate.active = false;
      crate.respawnAt = now + 6;
      kart.roulette = 0.85;
      race.events.push({ type: 'pickup', kart: kart.index });
    }
  }
  if (kart.roulette > 0) {
    kart.roulette -= 1 / 60;
    if (kart.roulette <= 0) {
      kart.item = rollItem(race, kart);
      kart.itemTimer = 0.7 + race.rng() * 2.4;
      race.events.push({ type: 'itemReady', kart: kart.index, item: kart.item });
    }
  }
  for (const pad of race.pads) {
    if (Math.hypot(pad.x - kart.x, pad.y - kart.y) < 52 && now >= kart.boostUntil - 0.2) {
      if (kart.boostUntil < now + 0.9) {
        kart.boostUntil = now + 0.55;
        race.events.push({ type: 'padBoost', kart: kart.index });
      }
    }
  }
  for (let i = race.slicks.length - 1; i >= 0; i--) {
    const slick = race.slicks[i];
    if (slick.owner === kart.index && now - slick.born < 1.2) continue;
    if (Math.hypot(slick.x - kart.x, slick.y - kart.y) < 40) {
      race.slicks.splice(i, 1);
      hitKart(race, kart, 'slick');
    }
  }
}

// Position-weighted roulette: 1st defends, 8th gets the comeback tools.
export function rollItem(race, kart) {
  const r = race.rng();
  const pos = kart.position;
  if (pos === 1) return r < 0.55 ? 'shield' : r < 0.85 ? 'slick' : 'boost';
  if (pos <= 3) return r < 0.3 ? 'shield' : r < 0.55 ? 'slick' : r < 0.8 ? 'boost' : 'orb';
  if (pos <= 5) return r < 0.4 ? 'boost' : r < 0.65 ? 'orb' : r < 0.85 ? 'shield' : 'slick';
  return r < 0.5 ? 'boost' : r < 0.85 ? 'orb' : 'shield';
}

export function useItem(race, kart) {
  if (!kart.item || race.phase !== 'racing' || kart.finished) return false;
  const item = kart.item;
  kart.item = null;
  kart.itemsUsed++;
  const now = race.time;
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  if (item === 'boost') kart.boostUntil = Math.max(kart.boostUntil, now + 1.35);
  else if (item === 'shield') kart.shieldUntil = now + 9;
  else if (item === 'slick') race.slicks.push({ x: kart.x - fx * 52, y: kart.y - fy * 52, owner: kart.index, born: now });
  else if (item === 'orb') {
    const target = race.karts
      .filter((k) => k !== kart && !k.finished && k.progress > kart.progress)
      .sort((a, b) => a.progress - b.progress)[0] || null;
    race.orbs.push({ x: kart.x + fx * 40, y: kart.y + fy * 40, vx: fx * 520, vy: fy * 520, owner: kart.index, target: target ? target.index : -1, born: now });
  }
  race.events.push({ type: 'itemUsed', kart: kart.index, item });
  return true;
}

// A hit spins a kart exactly once; a shield pops instead, and brief
// invulnerability after any hit stops chain-spins.
export function hitKart(race, kart, source) {
  const now = race.time;
  if (now < kart.invulnUntil || now < kart.spinUntil || kart.finished) return 'ignored';
  if (now < kart.shieldUntil) {
    kart.shieldUntil = 0;
    kart.invulnUntil = now + 1.4;
    race.events.push({ type: 'shieldPop', kart: kart.index, source });
    burst(race, kart.x, kart.y, '#4cc9f0', 16);
    return 'shielded';
  }
  kart.spinUntil = now + 1.05;
  kart.invulnUntil = now + 2.2;
  kart.boostUntil = Math.min(kart.boostUntil, now);
  kart.drifting = false;
  race.events.push({ type: 'spin', kart: kart.index, source });
  burst(race, kart.x, kart.y, '#ffd166', 12);
  return 'spun';
}

function stepOrbs(race, dt) {
  const now = race.time;
  for (let i = race.orbs.length - 1; i >= 0; i--) {
    const orb = race.orbs[i];
    const target = race.karts[orb.target];
    if (target && !target.finished) {
      const want = Math.atan2(target.y - orb.y, target.x - orb.x);
      const cur = Math.atan2(orb.vy, orb.vx);
      const turn = clamp(wrapAngle(want - cur), -3.4 * dt, 3.4 * dt);
      const speed = Math.min(760, Math.hypot(orb.vx, orb.vy) + 300 * dt);
      orb.vx = Math.cos(cur + turn) * speed;
      orb.vy = Math.sin(cur + turn) * speed;
    }
    orb.x += orb.vx * dt;
    orb.y += orb.vy * dt;
    spawnParticle(race, orb.x, orb.y, 0, 0, 0.3, '#ff8fab', 6);
    let dead = now - orb.born > 6;
    for (const kart of race.karts) {
      if (kart.index === orb.owner || kart.finished) continue;
      if (Math.hypot(kart.x - orb.x, kart.y - orb.y) < 42) {
        hitKart(race, kart, 'orb');
        dead = true;
        break;
      }
    }
    if (dead) race.orbs.splice(i, 1);
  }
}

function stepCrates(race, dt) {
  for (const crate of race.crates) {
    crate.spin += dt * 2.2;
    if (!crate.active && race.time >= crate.respawnAt) crate.active = true;
  }
  race.slicks = race.slicks.filter((s) => race.time - s.born < 25);
}

function collideKarts(race) {
  const karts = race.karts;
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = TUNING.kartRadius * 1.72;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2, ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
        if (rel < 0) {
          a.vx += ux * rel * 0.55; a.vy += uy * rel * 0.55;
          b.vx -= ux * rel * 0.55; b.vy -= uy * rel * 0.55;
          race.events.push({ type: 'bump', a: a.index, b: b.index });
        }
      }
    }
  }
}

export function updatePositions(race) {
  const order = [...race.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  order.forEach((kart, i) => { kart.position = i + 1; });
  race.standings = order;
  return order;
}

export function spawnParticle(race, x, y, vx, vy, life, color, size) {
  if (race.particles.length > 420) return;
  race.particles.push({ x, y, vx, vy, life, maxLife: life, color, size });
}

export function burst(race, x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const a = race.rng() * Math.PI * 2, sp = 60 + race.rng() * 220;
    spawnParticle(race, x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.5 + race.rng() * 0.4, color, 5);
  }
}

function stepParticles(race, dt) {
  for (let i = race.particles.length - 1; i >= 0; i--) {
    const p = race.particles[i];
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= Math.exp(-2 * dt); p.vy *= Math.exp(-2 * dt);
    if (p.life <= 0) race.particles.splice(i, 1);
  }
}

export function formatTime(sec) {
  if (!sec || sec < 0) return '--:--.-';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
