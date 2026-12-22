// Rendering: the circuit is painted once into an off-screen world canvas
// (ground, water, road, kerbs, scenery), then each frame draws the camera
// window plus the living layer — crates, slicks, orbs, karts, particles.

import { WORLD_W, WORLD_H, VIEW_W, VIEW_H, ROAD_HALF } from './config.js';
import { nearestOnTrack, makeRng } from './track.js';

export function paintWorld(race) {
  const theme = race.trackDef.theme;
  const c = document.createElement('canvas');
  c.width = WORLD_W; c.height = WORLD_H;
  const g = c.getContext('2d');
  const rng = makeRng(race.seed * 131 + race.trackIndex * 17 + 5);

  // Ground with mown stripes and soft patches.
  g.fillStyle = theme.ground;
  g.fillRect(0, 0, WORLD_W, WORLD_H);
  g.fillStyle = theme.groundDark;
  for (let x = -WORLD_H; x < WORLD_W; x += 190) {
    g.save(); g.translate(x, 0); g.rotate(0.5); g.fillRect(0, -400, 95, WORLD_H + 900); g.restore();
  }
  for (let i = 0; i < 260; i++) {
    g.globalAlpha = 0.05 + rng() * 0.06;
    g.fillStyle = rng() < 0.5 ? '#ffffff' : '#000000';
    g.beginPath(); g.ellipse(rng() * WORLD_W, rng() * WORLD_H, 40 + rng() * 130, 24 + rng() * 70, rng() * 3, 0, 7); g.fill();
  }
  g.globalAlpha = 1;

  // Water / oasis blobs tucked away from the road.
  for (let i = 0; i < 7; i++) {
    const x = 140 + rng() * (WORLD_W - 280), y = 140 + rng() * (WORLD_H - 280);
    if (nearestOnTrack(race.track, x, y).dist < ROAD_HALF + 190) continue;
    blob(g, x, y, 120 + rng() * 150, rng, theme.sand);
    blob(g, x, y, 92 + rng() * 118, rng, theme.water);
    blob(g, x - 18, y - 14, 55 + rng() * 70, rng, theme.waterDeep);
    g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 3;
    for (let w = 0; w < 4; w++) {
      g.beginPath();
      g.arc(x - 50 + rng() * 100, y - 30 + rng() * 60, 16 + rng() * 26, 0.3, 2.4);
      g.stroke();
    }
  }

  drawRoad(g, race);
  drawStartLine(g, race);
  drawBoostPads(g, race);
  drawScenery(g, race, rng);
  drawGrandstand(g, race, rng);
  return c;
}

function blob(g, x, y, r, rng, color) {
  g.fillStyle = color;
  g.beginPath();
  const pts = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const rr = r * (0.72 + rng() * 0.45);
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.72]);
  }
  g.moveTo((pts[0][0] + pts[8][0]) / 2, (pts[0][1] + pts[8][1]) / 2);
  for (let i = 0; i < 9; i++) {
    const p = pts[i], q = pts[(i + 1) % 9];
    g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  }
  g.closePath(); g.fill();
}

function strokeCentreline(g, race, width, style, dash = null) {
  const s = race.track.samples;
  g.strokeStyle = style; g.lineWidth = width;
  g.lineJoin = 'round'; g.lineCap = 'round';
  if (dash) g.setLineDash(dash);
  g.beginPath();
  g.moveTo(s[0].x, s[0].y);
  for (let i = 4; i < s.length; i += 4) g.lineTo(s[i].x, s[i].y);
  g.closePath(); g.stroke();
  g.setLineDash([]);
}

function drawRoad(g, race) {
  const theme = race.trackDef.theme;
  // Sandy apron, kerbs, asphalt, edge lines, centre dashes.
  strokeCentreline(g, race, ROAD_HALF * 2 + 52, theme.sand);
  strokeCentreline(g, race, ROAD_HALF * 2 + 26, theme.kerbB);
  strokeCentreline(g, race, ROAD_HALF * 2 + 26, theme.kerbA, [46, 46]);
  strokeCentreline(g, race, ROAD_HALF * 2, theme.road);
  // Asphalt speckle.
  const rng = makeRng(99);
  g.fillStyle = 'rgba(255,255,255,0.06)';
  for (let i = 0; i < race.track.samples.length; i += 2) {
    const p = race.track.samples[i];
    const lat = (rng() - 0.5) * ROAD_HALF * 1.7;
    g.fillRect(p.x - p.ty * lat, p.y + p.tx * lat, 3, 3);
  }
  // Edge lines follow the road borders.
  for (const side of [-1, 1]) {
    g.strokeStyle = theme.roadEdge; g.lineWidth = 5; g.lineJoin = 'round';
    g.beginPath();
    const s = race.track.samples;
    for (let i = 0; i <= s.length; i += 4) {
      const p = s[i % s.length];
      const x = p.x - p.ty * side * (ROAD_HALF - 7), y = p.y + p.tx * side * (ROAD_HALF - 7);
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath(); g.stroke();
  }
  strokeCentreline(g, race, 6, 'rgba(255,255,255,0.55)', [34, 42]);
}

function drawStartLine(g, race) {
  const p = race.track.samples[0];
  const angle = Math.atan2(p.ty, p.tx);
  g.save();
  g.translate(p.x, p.y); g.rotate(angle);
  const sq = 16, rows = 3, cols = Math.floor((ROAD_HALF * 2) / sq);
  for (let r = 0; r < rows; r++) {
    for (let cIdx = 0; cIdx < cols; cIdx++) {
      g.fillStyle = (r + cIdx) % 2 ? '#14161a' : '#f7f3e8';
      g.fillRect(-rows * sq / 2 + r * sq, -ROAD_HALF + cIdx * sq, sq, sq);
    }
  }
  // Grid slots behind the line.
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 4;
  for (let slot = 0; slot < 8; slot++) {
    const row = Math.floor(slot / 2), col = slot % 2;
    const x = -(70 + row * 78), y = col === 0 ? -44 : 44;
    g.strokeRect(x - 30, y - 24, 60, 48);
  }
  g.restore();
  // Start gantry: two posts and a banner naming the circuit.
  const nx = -p.ty, ny = p.tx;
  for (const side of [-1, 1]) {
    g.fillStyle = '#274156';
    g.beginPath(); g.arc(p.x + nx * side * (ROAD_HALF + 26), p.y + ny * side * (ROAD_HALF + 26), 13, 0, 7); g.fill();
    g.fillStyle = '#ffb703';
    g.beginPath(); g.arc(p.x + nx * side * (ROAD_HALF + 26), p.y + ny * side * (ROAD_HALF + 26), 7, 0, 7); g.fill();
  }
}

function drawBoostPads(g, race) {
  for (const pad of race.pads) {
    g.save(); g.translate(pad.x, pad.y); g.rotate(pad.angle);
    g.fillStyle = 'rgba(255,183,3,0.28)';
    roundRect(g, -46, -58, 92, 116, 14); g.fill();
    g.fillStyle = '#ffb703';
    for (let i = 0; i < 3; i++) {
      const x = -30 + i * 28;
      g.beginPath();
      g.moveTo(x, -40); g.lineTo(x + 22, 0); g.lineTo(x, 40); g.lineTo(x + 12, 0);
      g.closePath(); g.fill();
    }
    g.restore();
  }
}

function drawScenery(g, race, rng) {
  const theme = race.trackDef.theme;
  let placed = 0, guard = 0;
  while (placed < 150 && guard++ < 1400) {
    const x = 50 + rng() * (WORLD_W - 100), y = 50 + rng() * (WORLD_H - 100);
    if (nearestOnTrack(race.track, x, y).dist < ROAD_HALF + 42) continue;
    const kind = rng();
    if (kind < 0.55) drawTree(g, x, y, 0.8 + rng() * 0.9, theme, rng);
    else if (kind < 0.72) drawRock(g, x, y, 0.7 + rng(), theme);
    else if (kind < 0.86) drawTent(g, x, y, rng);
    else drawFlowers(g, x, y, rng);
    placed++;
  }
  // Tyre stacks on corner outsides.
  const s = race.track.samples;
  for (let i = 0; i < s.length; i += 26) {
    const p = s[i];
    if (Math.abs(p.curve) < 0.34) continue;
    const side = p.curve > 0 ? 1 : -1;
    const x = p.x - p.ty * side * (ROAD_HALF + 34), y = p.y + p.tx * side * (ROAD_HALF + 34);
    for (let t = 0; t < 3; t++) {
      g.fillStyle = t % 2 ? '#f7f3e8' : '#e5484d';
      g.beginPath(); g.arc(x + (t - 1) * 17 * p.tx, y + (t - 1) * 17 * p.ty, 11, 0, 7); g.fill();
      g.fillStyle = '#2b2f36';
      g.beginPath(); g.arc(x + (t - 1) * 17 * p.tx, y + (t - 1) * 17 * p.ty, 5, 0, 7); g.fill();
    }
  }
}

function drawTree(g, x, y, scale, theme, rng) {
  g.fillStyle = 'rgba(0,0,0,0.18)';
  g.beginPath(); g.ellipse(x + 8 * scale, y + 10 * scale, 26 * scale, 12 * scale, 0, 0, 7); g.fill();
  g.fillStyle = '#7a4a2b';
  g.fillRect(x - 4 * scale, y - 4 * scale, 8 * scale, 14 * scale);
  for (const [dx, dy, r, col] of [[0, -16, 26, theme.tree], [-17, -4, 19, theme.tree], [17, -4, 19, theme.treeTop], [0, -8, 20, theme.treeTop]]) {
    g.fillStyle = col;
    g.beginPath(); g.arc(x + dx * scale, y + dy * scale, r * scale, 0, 7); g.fill();
  }
  g.fillStyle = 'rgba(255,255,255,0.25)';
  g.beginPath(); g.arc(x - 8 * scale, y - 20 * scale, 8 * scale, 0, 7); g.fill();
  if (rng() < 0.4) {
    g.fillStyle = '#ff8fab';
    for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(x + (rng() - 0.5) * 44 * scale, y - 12 * scale + (rng() - 0.5) * 30 * scale, 3.4 * scale, 0, 7); g.fill(); }
  }
}

function drawRock(g, x, y, scale, theme) {
  g.fillStyle = 'rgba(0,0,0,0.16)';
  g.beginPath(); g.ellipse(x + 6, y + 9 * scale, 22 * scale, 9 * scale, 0, 0, 7); g.fill();
  g.fillStyle = theme.rock;
  g.beginPath();
  g.moveTo(x - 20 * scale, y + 8 * scale); g.lineTo(x - 8 * scale, y - 14 * scale);
  g.lineTo(x + 10 * scale, y - 18 * scale); g.lineTo(x + 22 * scale, y + 6 * scale);
  g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.28)';
  g.beginPath();
  g.moveTo(x - 8 * scale, y - 14 * scale); g.lineTo(x + 10 * scale, y - 18 * scale); g.lineTo(x + 4 * scale, y - 2 * scale);
  g.closePath(); g.fill();
}

function drawTent(g, x, y, rng) {
  const colors = ['#e5484d', '#3a86ff', '#ffb703', '#7b5ea7'];
  const col = colors[Math.floor(rng() * colors.length)];
  g.fillStyle = 'rgba(0,0,0,0.16)';
  g.beginPath(); g.ellipse(x + 6, y + 14, 34, 12, 0, 0, 7); g.fill();
  g.fillStyle = '#f7f3e8';
  g.beginPath(); g.moveTo(x - 34, y + 14); g.lineTo(x, y - 30); g.lineTo(x + 34, y + 14); g.closePath(); g.fill();
  g.fillStyle = col;
  g.beginPath(); g.moveTo(x - 17, y - 8); g.lineTo(x, y - 30); g.lineTo(x + 17, y - 8); g.lineTo(x + 8, y - 8); g.lineTo(x, y - 19); g.lineTo(x - 8, y - 8); g.closePath(); g.fill();
  g.fillStyle = '#274156';
  g.beginPath(); g.moveTo(x - 9, y + 14); g.lineTo(x, y - 4); g.lineTo(x + 9, y + 14); g.closePath(); g.fill();
}

function drawFlowers(g, x, y, rng) {
  const colors = ['#ff8fab', '#ffd166', '#ffffff', '#c77dff'];
  for (let i = 0; i < 14; i++) {
    g.fillStyle = colors[Math.floor(rng() * colors.length)];
    g.beginPath(); g.arc(x + (rng() - 0.5) * 70, y + (rng() - 0.5) * 46, 3.6, 0, 7); g.fill();
  }
}

function drawGrandstand(g, race, rng) {
  const p = race.track.samples[0];
  const nx = -p.ty, ny = p.tx;
  // Stand on whichever side has room inside the world.
  let side = 1;
  const testX = p.x + nx * (ROAD_HALF + 130), testY = p.y + ny * (ROAD_HALF + 130);
  if (testX < 130 || testX > WORLD_W - 130 || testY < 110 || testY > WORLD_H - 110) side = -1;
  const cx = p.x + nx * side * (ROAD_HALF + 118), cy = p.y + ny * side * (ROAD_HALF + 118);
  const angle = Math.atan2(p.ty, p.tx);
  g.save(); g.translate(cx, cy); g.rotate(angle);
  g.fillStyle = 'rgba(0,0,0,0.2)';
  roundRect(g, -128, -38, 266, 92, 12); g.fill();
  g.fillStyle = '#274156';
  roundRect(g, -136, -52, 272, 96, 12); g.fill();
  g.fillStyle = '#35597a';
  roundRect(g, -136, -52, 272, 26, 12); g.fill();
  const crowd = ['#ffd166', '#ff8fab', '#4cc9f0', '#f7f3e8', '#57cc4f', '#ff5964'];
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 26; i++) {
      g.fillStyle = crowd[Math.floor(rng() * crowd.length)];
      g.beginPath(); g.arc(-122 + i * 9.6 + (row % 2) * 4, -12 + row * 17, 4.4, 0, 7); g.fill();
    }
  }
  g.fillStyle = '#ffb703';
  g.font = 'bold 17px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText(race.trackDef.name.toUpperCase() + ' GP', 0, -34);
  g.restore();
}

export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// ---- live layer -----------------------------------------------------------

export function drawScene(g, race, world, camera) {
  g.fillStyle = race.trackDef.theme.sky;
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  // Keep the camera inside the painted world so edges never show bare sky.
  const halfW = VIEW_W / 2 / camera.zoom, halfH = VIEW_H / 2 / camera.zoom;
  camera = {
    zoom: camera.zoom,
    x: Math.min(WORLD_W - halfW, Math.max(halfW, camera.x)),
    y: Math.min(WORLD_H - halfH, Math.max(halfH, camera.y)),
  };
  g.save();
  g.translate(VIEW_W / 2, VIEW_H / 2);
  g.scale(camera.zoom, camera.zoom);
  g.translate(-camera.x, -camera.y);
  g.drawImage(world, 0, 0);
  drawSlicks(g, race);
  drawCrates(g, race);
  drawOrbs(g, race);
  const order = [...race.karts].sort((a, b) => a.y - b.y);
  for (const kart of order) drawKart(g, race, kart);
  drawParticles(g, race);
  g.restore();
}

function drawCrates(g, race) {
  for (const crate of race.crates) {
    if (!crate.active) continue;
    const bob = Math.sin(race.time * 3 + crate.spin) * 4;
    g.save(); g.translate(crate.x, crate.y + bob);
    g.fillStyle = 'rgba(0,0,0,0.22)';
    g.beginPath(); g.ellipse(0, 20 - bob, 22, 8, 0, 0, 7); g.fill();
    const pulse = 1 + Math.sin(race.time * 4 + crate.spin) * 0.07;
    g.scale(pulse, pulse);
    const grad = g.createLinearGradient(-20, -20, 20, 20);
    grad.addColorStop(0, '#ffe66d'); grad.addColorStop(0.5, '#ffb703'); grad.addColorStop(1, '#fb8500');
    g.fillStyle = grad;
    roundRect(g, -21, -21, 42, 42, 9); g.fill();
    g.strokeStyle = '#fff3d6'; g.lineWidth = 3;
    roundRect(g, -21, -21, 42, 42, 9); g.stroke();
    g.fillStyle = '#7a4a00';
    g.font = 'bold 27px system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('?', 0, 2);
    g.restore();
  }
}

function drawSlicks(g, race) {
  for (const slick of race.slicks) {
    g.save(); g.translate(slick.x, slick.y);
    g.fillStyle = 'rgba(18,18,28,0.88)';
    g.beginPath(); g.ellipse(0, 0, 34, 25, slick.born, 0, 7); g.fill();
    g.fillStyle = 'rgba(120,90,200,0.55)';
    g.beginPath(); g.ellipse(-9, -6, 15, 8, 0.4, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.beginPath(); g.ellipse(8, 4, 7, 3.4, 0.4, 0, 7); g.fill();
    g.restore();
  }
}

function drawOrbs(g, race) {
  for (const orb of race.orbs) {
    const glow = g.createRadialGradient(orb.x, orb.y, 2, orb.x, orb.y, 30);
    glow.addColorStop(0, 'rgba(255,214,255,0.95)');
    glow.addColorStop(0.4, 'rgba(255,89,100,0.75)');
    glow.addColorStop(1, 'rgba(255,89,100,0)');
    g.fillStyle = glow;
    g.beginPath(); g.arc(orb.x, orb.y, 30, 0, 7); g.fill();
    g.fillStyle = '#fff0f3';
    g.beginPath(); g.arc(orb.x, orb.y, 9, 0, 7); g.fill();
  }
}

function drawParticles(g, race) {
  for (const p of race.particles) {
    g.globalAlpha = Math.max(0, p.life / p.maxLife);
    g.fillStyle = p.color;
    g.beginPath(); g.arc(p.x, p.y, p.size, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
}

export function drawKart(g, race, kart) {
  const now = race.time;
  g.save();
  g.translate(kart.x, kart.y);
  // Shadow stays put while the kart hops a little under boost.
  g.fillStyle = 'rgba(0,0,0,0.28)';
  g.beginPath(); g.ellipse(4, 9, 30, 17, kart.angle, 0, 7); g.fill();
  g.rotate(kart.angle);
  const hop = now < kart.boostUntil ? Math.sin(now * 30 + kart.index) * 1.6 : 0;
  g.translate(0, hop);

  // Wheels with steering angle on the fronts.
  g.fillStyle = '#1c1f24';
  for (const [wx, wy] of [[17, -21], [17, 21], [-18, -22], [-18, 22]]) {
    g.save(); g.translate(wx, wy);
    g.fillRect(-9, -5.5, 18, 11);
    g.fillStyle = '#454b54'; g.fillRect(-3, -5.5, 6, 11);
    g.fillStyle = '#1c1f24';
    g.restore();
  }
  // Body: nose, side pods, seat, spoiler.
  g.fillStyle = kart.trim;
  roundRect(g, -26, -17, 52, 34, 12); g.fill();
  g.fillStyle = kart.body;
  roundRect(g, -24, -15, 50, 30, 11); g.fill();
  g.beginPath();
  g.moveTo(26, -9); g.quadraticCurveTo(40, 0, 26, 9); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.beginPath(); g.moveTo(8, -15); g.lineTo(20, -15); g.lineTo(28, 0); g.lineTo(20, 15); g.lineTo(8, 15); g.lineTo(15, 0); g.closePath(); g.fill();
  g.fillStyle = kart.trim;
  roundRect(g, -30, -20, 9, 40, 4); g.fill();           // rear spoiler
  g.fillStyle = '#22262d';
  roundRect(g, -16, -11, 24, 22, 8); g.fill();          // seat
  // Driver: suit shoulders, arms to the wheel, helmet with visor stripe.
  g.fillStyle = kart.trim;
  g.beginPath(); g.arc(-4, -10, 7, 0, 7); g.arc(-4, 10, 7, 0, 7); g.fill();
  g.strokeStyle = kart.trim; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-4, -10); g.lineTo(9, -6); g.moveTo(-4, 10); g.lineTo(9, 6); g.stroke();
  g.strokeStyle = '#22262d'; g.lineWidth = 3.4;
  g.beginPath(); g.arc(11, 0, 6.5, 0, 7); g.stroke();   // steering wheel
  g.fillStyle = kart.helmet;
  g.beginPath(); g.arc(-4, 0, 11.5, 0, 7); g.fill();
  g.fillStyle = kart.body;
  g.beginPath(); g.arc(-4, 0, 11.5, -0.65, 0.65); g.lineTo(-4, 0); g.closePath(); g.fill();
  g.fillStyle = '#1c2b3a';
  roundRect(g, 2, -7, 6, 14, 3); g.fill();              // visor
  g.fillStyle = 'rgba(255,255,255,0.75)';
  g.beginPath(); g.arc(-8, -5, 3.6, 0, 7); g.fill();
  g.restore();

  // Shield bubble + player marker + name plate.
  if (now < kart.shieldUntil) {
    const r = 44 + Math.sin(now * 6 + kart.index) * 3;
    g.strokeStyle = 'rgba(76,201,240,0.9)'; g.lineWidth = 3.5;
    g.fillStyle = 'rgba(76,201,240,0.16)';
    g.beginPath(); g.arc(kart.x, kart.y, r, 0, 7); g.fill(); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 2.4;
    g.beginPath(); g.arc(kart.x, kart.y, r - 5, -2.4, -1.5); g.stroke();
  }
  if (kart.isPlayer) {
    const bounce = Math.sin(now * 5) * 4;
    g.fillStyle = '#ffd166';
    g.strokeStyle = '#7a4a00'; g.lineWidth = 2;
    g.beginPath();
    g.moveTo(kart.x - 11, kart.y - 58 + bounce);
    g.lineTo(kart.x + 11, kart.y - 58 + bounce);
    g.lineTo(kart.x, kart.y - 42 + bounce);
    g.closePath(); g.fill(); g.stroke();
  }
  g.font = 'bold 13px system-ui, sans-serif';
  g.textAlign = 'center';
  const label = `${kart.position} ${kart.short}`;
  const w = g.measureText(label).width + 12;
  g.fillStyle = kart.isPlayer ? 'rgba(11,110,99,0.88)' : 'rgba(20,26,34,0.72)';
  roundRect(g, kart.x - w / 2, kart.y + 30, w, 19, 9); g.fill();
  g.fillStyle = '#ffffff';
  g.textBaseline = 'middle';
  g.fillText(label, kart.x, kart.y + 40);
}
