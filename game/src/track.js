// Track geometry: a closed Catmull-Rom loop through the control points,
// sampled into a centreline with arc lengths, tangents and curvature.
// Everything race-related (laps, positions, AI lines, minimap) reads this.

import { ROAD_HALF } from './config.js';

const SAMPLES_PER_SEGMENT = 48;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(def) {
  const pts = def.points;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let j = 0; j < SAMPLES_PER_SEGMENT; j++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, j / SAMPLES_PER_SEGMENT);
      samples.push({ x, y, s: 0, tx: 0, ty: 0, curve: 0 });
    }
  }
  const m = samples.length;
  let length = 0;
  for (let i = 0; i < m; i++) {
    const a = samples[i], b = samples[(i + 1) % m];
    a.s = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  for (let i = 0; i < m; i++) {
    const prev = samples[(i - 1 + m) % m], next = samples[(i + 1) % m], cur = samples[i];
    let tx = next.x - prev.x, ty = next.y - prev.y;
    const d = Math.hypot(tx, ty) || 1;
    cur.tx = tx / d; cur.ty = ty / d;
    // Curvature: heading change over a short window, for AI braking + drift hints.
    const far = samples[(i + 14) % m];
    const a1 = Math.atan2(cur.ty, cur.tx);
    const a2 = Math.atan2(far.y - cur.y, far.x - cur.x);
    let diff = a2 - a1;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    cur.curve = diff;
  }
  return { def, samples, length, roadHalf: ROAD_HALF };
}

// Point at arc distance s (wraps), shifted sideways by `lateral` px.
export function pointAt(track, s, lateral = 0) {
  const L = track.length;
  let d = ((s % L) + L) % L;
  const samples = track.samples, m = samples.length;
  // Binary search for the segment containing d.
  let lo = 0, hi = m - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].s <= d) lo = mid; else hi = mid - 1;
  }
  const a = samples[lo], b = samples[(lo + 1) % m];
  const segLen = ((b.s - a.s) + L) % L || 1;
  const t = (d - a.s) / segLen;
  const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
  const tx = a.tx + (b.tx - a.tx) * t, ty = a.ty + (b.ty - a.ty) * t;
  const td = Math.hypot(tx, ty) || 1;
  const ux = tx / td, uy = ty / td;
  return { x: x - uy * lateral, y: y + ux * lateral, tx: ux, ty: uy, index: lo, curve: a.curve };
}

// Nearest centreline sample to (x, y), searching a window around `hint` so a
// kart on a parallel straight never snaps to the wrong leg of the circuit.
export function nearestOnTrack(track, x, y, hint = -1) {
  const samples = track.samples, m = samples.length;
  let best = 0, bestD = Infinity;
  if (hint < 0) {
    for (let i = 0; i < m; i += 4) {
      const dx = samples[i].x - x, dy = samples[i].y - y, d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    hint = best;
  }
  for (let k = -70; k <= 70; k++) {
    const i = ((hint + k) % m + m) % m;
    const dx = samples[i].x - x, dy = samples[i].y - y, d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  const p = samples[best];
  // Signed lateral offset: positive = left of travel direction.
  const lateral = (x - p.x) * -p.ty + (y - p.y) * p.tx;
  return { index: best, s: p.s, dist: Math.sqrt(bestD), lateral, curve: p.curve };
}

// Seeded RNG so scenery, item roulette and screenshot staging are stable.
export function makeRng(seed) {
  let a = seed >>> 0 || 1;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
