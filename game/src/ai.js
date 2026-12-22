// Rival drivers: each AI kart chases a point on its own racing line ahead of
// it, brakes for curvature it can see coming, drifts the fast corners, and
// uses items with intent. Pure functions of race state — no DOM, sim-testable.

import { pointAt, wrapAngle } from './track.js';
import { ROAD_HALF } from './config.js';

// Returns a control input {throttle, steer, drift, useItem} for one AI kart.
export function aiDrive(race, kart, dt) {
  const track = race.track;
  const speed = Math.hypot(kart.vx, kart.vy);
  // Racing line: swing wide before a bend, clip the inside through it.
  const ahead = pointAt(track, kart.progress + 260);
  const lineOffset = clamp(-ahead.curve * 150, -52, 52) + kart.lineWander;
  kart.lineWander += Math.sin(race.time * 0.35 + kart.wanderPhase) * dt * 6;
  kart.lineWander = clamp(kart.lineWander, -34, 34);

  const lookAhead = 130 + speed * 0.42;
  let target = pointAt(track, kart.progress + lookAhead, lineOffset);
  // Steer around ink slicks and slower karts just ahead.
  for (const slick of race.slicks) {
    const dx = slick.x - kart.x, dy = slick.y - kart.y;
    const d = Math.hypot(dx, dy);
    if (d < 150 && d > 1) {
      const aheadDot = (dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle)) / d;
      if (aheadDot > 0.6) { target = { x: target.x - dy / d * 70, y: target.y + dx / d * 70 }; }
    }
  }
  for (const other of race.karts) {
    if (other === kart || other.finished) continue;
    const dx = other.x - kart.x, dy = other.y - kart.y;
    const d = Math.hypot(dx, dy);
    if (d < 95 && d > 1) {
      const aheadDot = (dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle)) / d;
      if (aheadDot > 0.75) { target = { x: target.x - dy / d * 55, y: target.y + dx / d * 55 }; }
    }
  }

  const want = Math.atan2(target.y - kart.y, target.x - kart.x);
  const err = wrapAngle(want - kart.angle);
  const steer = clamp(err * 2.4, -1, 1);

  // Corner speed from the sharpest curvature in the braking zone.
  let worstCurve = 0;
  for (let d = 120; d <= 520; d += 80) {
    const c = Math.abs(pointAt(track, kart.progress + d).curve);
    if (c > worstCurve) worstCurve = c;
  }
  const cornerSpeed = 470 - worstCurve * 330 * (1.15 - kart.nerve * 0.35);
  const pace = race.difficulty.aiPace * kart.skill * rubberBand(race, kart);
  let throttle = 1;
  if (speed > cornerSpeed * pace && Math.abs(err) > 0.12) throttle = 0.25;
  if (Math.abs(err) > 1.15) throttle = -0.4; // spun around: reverse out of it

  // Drift the committed corners, release for the mini-boost on exit.
  const drift = Math.abs(err) > 0.42 && speed > 300 && kart.nerve > 0.55;

  // Item intent: boost on straights, shield when threatened, slick when
  // leading, orb when someone is in range ahead.
  let useItem = false;
  if (kart.item && race.phase === 'racing') {
    kart.itemTimer -= dt;
    if (kart.itemTimer <= 0) {
      if (kart.item === 'boost' && worstCurve < 0.35) useItem = true;
      else if (kart.item === 'shield') useItem = true;
      else if (kart.item === 'slick' && kart.position <= 3) useItem = true;
      else if (kart.item === 'orb' && kart.position > 1) useItem = true;
      else if (kart.itemTimer < -4) useItem = true; // don't hoard forever
    }
  }
  return { throttle, steer, drift, useItem };
}

// Gentle comeback: rivals far behind the player find a little pace, rivals
// far ahead ease off — races stay undecided until the last lap.
function rubberBand(race, kart) {
  const player = race.karts[0];
  const gap = (kart.progress - player.progress) / race.track.length; // in laps
  return clamp(1 - gap * 0.16, 0.93, 1.07);
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export { ROAD_HALF };
