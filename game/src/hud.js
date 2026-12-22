// HUD and screens: lap counter, position, item slot, minimap, standings,
// countdown, and the title / help / pause / results overlays. Buttons are
// registered as rectangles the input layer hit-tests for mouse play.

import { VIEW_W, VIEW_H, TOTAL_LAPS, ITEMS, TRACKS, DIFFICULTIES } from './config.js';
import { playerOf, formatTime } from './state.js';
import { roundRect } from './render.js';

export const buttons = [];
function button(id, x, y, w, h) { buttons.push({ id, x, y, w, h }); return { x, y, w, h }; }

const INK = '#14202e';
function panel(g, x, y, w, h, alpha = 0.78) {
  g.fillStyle = `rgba(16,26,38,${alpha})`;
  roundRect(g, x, y, w, h, 14); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 1.6;
  roundRect(g, x, y, w, h, 14); g.stroke();
}
function text(g, str, x, y, size, color = '#ffffff', align = 'left', weight = 'bold') {
  g.font = `${weight} ${size}px system-ui, sans-serif`;
  g.textAlign = align; g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(str, x, y);
}

export function drawHud(g, race, ui) {
  buttons.length = 0;
  const player = playerOf(race);
  const lap = Math.min(TOTAL_LAPS, Math.max(1, player.lap));

  // Lap counter + race clock, top-left. The lap counter is the headline.
  panel(g, 18, 16, 238, 86);
  text(g, `LAP ${lap}/${TOTAL_LAPS}`, 36, 44, 34, '#ffd166');
  text(g, `TIME ${formatTime(race.time)}`, 36, 78, 17, '#cfe8f5');
  if (player.bestLap) text(g, `BEST ${formatTime(player.bestLap)}`, 150, 78, 15, '#9fd8c9');

  // Position, top-right, huge.
  panel(g, VIEW_W - 176, 16, 158, 86);
  const suffix = ['st', 'nd', 'rd'][player.position - 1] || 'th';
  text(g, `${player.position}`, VIEW_W - 118, 52, 52, '#ffffff', 'center');
  text(g, suffix, VIEW_W - 72, 66, 22, '#ffd166', 'left');
  text(g, `of ${race.karts.length} karts`, VIEW_W - 97, 88, 14, '#cfe8f5', 'center', 'normal');

  drawStandings(g, race);
  drawMinimap(g, race);
  drawItemSlot(g, race, player);
  drawSpeedo(g, race, player);

  if (race.phase === 'countdown') drawCountdown(g, race);
  if (race.message && race.time < race.messageUntil) {
    g.save();
    g.font = '900 64px system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 10; g.strokeStyle = 'rgba(16,26,38,0.85)';
    g.strokeText(race.message, VIEW_W / 2, 150);
    g.fillStyle = '#ffd166';
    g.fillText(race.message, VIEW_W / 2, 150);
    g.restore();
  }
  if (player.offroad && race.phase === 'racing' && !player.finished) {
    text(g, 'OFF ROAD — slow!', VIEW_W / 2, VIEW_H - 34, 19, '#ffe3a3', 'center');
  }
  if (ui.screen === 'help') drawHelp(g);
  if (ui.screen === 'pause') drawPause(g, race);
}

function drawStandings(g, race) {
  panel(g, 18, 116, 172, 30 + race.karts.length * 25, 0.62);
  text(g, 'STANDINGS', 32, 133, 13, '#9fd8c9');
  race.standings.forEach((kart, i) => {
    const y = 158 + i * 25;
    g.fillStyle = kart.body;
    roundRect(g, 30, y - 8, 16, 16, 4); g.fill();
    const label = `${i + 1}. ${kart.short}${kart.finished ? ' ✓' : ''}`;
    text(g, label, 54, y, 15, kart.isPlayer ? '#ffd166' : '#e8f2f8');
    if (i > 0 && !kart.finished) {
      const gap = (race.standings[0].progress - kart.progress) / 460;
      text(g, `+${gap.toFixed(1)}s`, 178, y, 12, '#9db8c6', 'right', 'normal');
    }
  });
}

function drawMinimap(g, race) {
  const w = 228, h = 158, x = 18, y = VIEW_H - h - 18;
  panel(g, x, y, w, h, 0.66);
  text(g, race.trackDef.name.toUpperCase(), x + 14, y + 18, 12, '#9fd8c9');
  const sx = (w - 28) / 2600, sy = (h - 44) / 1800;
  const ox = x + 14, oy = y + 34;
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 7; g.lineJoin = 'round';
  g.beginPath();
  const s = race.track.samples;
  for (let i = 0; i <= s.length; i += 8) {
    const p = s[i % s.length];
    const px = ox + p.x * sx, py = oy + p.y * sy;
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  }
  g.closePath(); g.stroke();
  g.strokeStyle = '#4a4f5a'; g.lineWidth = 4; g.stroke();
  // Finish tick.
  const f = s[0];
  g.fillStyle = '#ffd166';
  g.fillRect(ox + f.x * sx - 3, oy + f.y * sy - 7, 6, 14);
  for (const kart of race.karts) {
    g.fillStyle = kart.body;
    g.strokeStyle = kart.isPlayer ? '#ffd166' : 'rgba(0,0,0,0.45)';
    g.lineWidth = kart.isPlayer ? 3 : 1.4;
    g.beginPath(); g.arc(ox + kart.x * sx, oy + kart.y * sy, kart.isPlayer ? 6.5 : 5, 0, 7); g.fill(); g.stroke();
  }
}

function drawItemSlot(g, race, player) {
  const x = VIEW_W - 150, y = VIEW_H - 168, w = 132, h = 132;
  panel(g, x, y, w, h, 0.8);
  text(g, 'ITEM  [E]', x + w / 2, y + 20, 13, '#9fd8c9', 'center');
  if (player.roulette > 0) {
    const glyphs = ['»', '◯', '●', '✦'];
    const idx = Math.floor(race.time * 14) % 4;
    text(g, glyphs[idx], x + w / 2, y + 68, 52, '#ffd166', 'center');
    text(g, 'rolling…', x + w / 2, y + 108, 14, '#cfe8f5', 'center', 'normal');
  } else if (player.item) {
    const item = ITEMS[player.item];
    const pulse = 1 + Math.sin(race.time * 6) * 0.06;
    g.save(); g.translate(x + w / 2, y + 64); g.scale(pulse, pulse);
    g.fillStyle = item.color;
    g.beginPath(); g.arc(0, 0, 30, 0, 7); g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.stroke();
    text(g, item.glyph, 0, 2, 34, '#ffffff', 'center');
    g.restore();
    text(g, item.name, x + w / 2, y + 110, 15, '#ffffff', 'center');
  } else {
    text(g, '—', x + w / 2, y + 64, 40, 'rgba(255,255,255,0.35)', 'center');
    text(g, 'grab a ? crate', x + w / 2, y + 108, 14, '#9db8c6', 'center', 'normal');
  }
  if (race.time < player.shieldUntil) text(g, 'SHIELD UP', x + w / 2, y - 14, 14, '#4cc9f0', 'center');
  if (race.time < player.boostUntil) text(g, 'BOOST!', x + w / 2, y - 14, 16, '#ffb703', 'center');
}

function drawSpeedo(g, race, player) {
  const kmh = Math.round(Math.hypot(player.vx, player.vy) * 0.36);
  panel(g, VIEW_W - 330, VIEW_H - 92, 162, 74, 0.7);
  text(g, `${kmh}`, VIEW_W - 272, VIEW_H - 56, 40, '#ffffff', 'center');
  text(g, 'km/h', VIEW_W - 216, VIEW_H - 44, 15, '#9db8c6', 'left', 'normal');
  if (player.drifting) {
    const charged = player.driftCharge > 0.8;
    text(g, charged ? 'DRIFT BOOST READY!' : 'drifting…', VIEW_W - 249, VIEW_H - 104, 15, charged ? '#ffb703' : '#cfe8f5', 'center');
  }
}

function drawCountdown(g, race) {
  const n = Math.ceil(race.countdown - 0.6);
  const label = n >= 1 ? String(n) : 'GO!';
  const frac = 1 - ((race.countdown - 0.6) % 1);
  g.save();
  g.translate(VIEW_W / 2, VIEW_H / 2 - 90);
  const scale = 1 + frac * 0.25;
  g.scale(scale, scale);
  g.font = '900 120px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 16; g.strokeStyle = 'rgba(16,26,38,0.9)';
  g.strokeText(label, 0, 0);
  g.fillStyle = label === 'GO!' ? '#57cc4f' : '#ffd166';
  g.fillText(label, 0, 0);
  g.restore();
  panel(g, VIEW_W / 2 - 330, VIEW_H - 64, 660, 44, 0.72);
  text(g, 'Hold W to launch — release drift for a mini-boost', VIEW_W / 2, VIEW_H - 41, 19, '#ffffff', 'center');
}

// ---- full screens ----------------------------------------------------------

export function drawTitle(g, ui, race) {
  buttons.length = 0;
  // Dim the live grid behind the title so the track sells itself.
  g.fillStyle = 'rgba(10,22,34,0.45)';
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(g, VIEW_W / 2 - 430, 54, 860, 612, 0.88);
  text(g, 'COMET COVE', VIEW_W / 2, 118, 66, '#ffd166', 'center');
  text(g, 'G R A N D   P R I X', VIEW_W / 2, 166, 30, '#4cc9f0', 'center');
  text(g, '8 karts · 3 laps · items, drifts and one very smug rival named Sable.', VIEW_W / 2, 204, 17, '#cfe8f5', 'center', 'normal');

  text(g, 'TRACK', VIEW_W / 2 - 380, 246, 14, '#9fd8c9');
  TRACKS.forEach((track, i) => {
    const x = VIEW_W / 2 - 380 + i * 392, y = 262, w = 368, h = 86;
    const b = button(`track:${i}`, x, y, w, h);
    g.fillStyle = ui.trackIndex === i ? 'rgba(255,183,3,0.92)' : 'rgba(255,255,255,0.1)';
    roundRect(g, b.x, b.y, b.w, b.h, 14); g.fill();
    const ink = ui.trackIndex === i ? INK : '#ffffff';
    text(g, track.name, x + 22, y + 30, 25, ink);
    wrapText(g, track.tagline, x + 22, y + 58, w - 40, 15, ui.trackIndex === i ? '#4a3a10' : '#cfe8f5');
  });

  text(g, 'DIFFICULTY', VIEW_W / 2 - 380, 382, 14, '#9fd8c9');
  DIFFICULTIES.forEach((diff, i) => {
    const x = VIEW_W / 2 - 380 + i * 262, y = 398, w = 238, h = 72;
    const b = button(`diff:${i}`, x, y, w, h);
    g.fillStyle = ui.difficultyIndex === i ? 'rgba(76,201,240,0.92)' : 'rgba(255,255,255,0.1)';
    roundRect(g, b.x, b.y, b.w, b.h, 14); g.fill();
    const ink = ui.difficultyIndex === i ? INK : '#ffffff';
    text(g, diff.name, x + 20, y + 26, 22, ink);
    text(g, diff.blurb, x + 20, y + 52, 13, ui.difficultyIndex === i ? '#173a4a' : '#cfe8f5', 'left', 'normal');
  });

  const start = button('start', VIEW_W / 2 - 190, 500, 380, 72);
  g.fillStyle = '#57cc4f';
  roundRect(g, start.x, start.y, start.w, start.h, 18); g.fill();
  g.strokeStyle = '#d9ffd2'; g.lineWidth = 3;
  roundRect(g, start.x, start.y, start.w, start.h, 18); g.stroke();
  text(g, '🏁  START RACE', VIEW_W / 2, 537, 30, '#0e2a10', 'center');
  text(g, 'W/↑ drive · A D steer · SPACE drift · E item · H help · M mute', VIEW_W / 2, 606, 16, '#cfe8f5', 'center', 'normal');
  text(g, 'Mouse: click buttons, hold left/right side of the road to steer.', VIEW_W / 2, 634, 15, '#9db8c6', 'center', 'normal');
}

export function drawHelp(g) {
  panel(g, VIEW_W / 2 - 360, 92, 720, 536, 0.94);
  text(g, 'HOW TO RACE', VIEW_W / 2, 140, 36, '#ffd166', 'center');
  const lines = [
    ['Drive', 'W / ↑ accelerate, S / ↓ brake & reverse'],
    ['Steer', 'A D or ← → (or hold mouse on a side of the screen)'],
    ['Drift', 'Hold SPACE / SHIFT while steering — release for a mini-boost'],
    ['Item', 'E or F uses what the ? crates gave you'],
    ['Comet Boost »', 'Burst of speed. Best saved for straights.'],
    ['Bubble Shield ◯', 'Blocks one hit, then pops.'],
    ['Ink Slick ●', 'Dropped behind you; spins whoever touches it.'],
    ['Seeker Orb ✦', 'Homes onto the kart ahead and spins it exactly once.'],
    ['Boost pads', 'The gold chevrons on the road launch you forward.'],
    ['Shortcuts', 'Grass is slow, but a brave line across it can still win.'],
    ['Pause / mute', 'P or Esc pauses · M mutes · R restarts the race'],
  ];
  lines.forEach(([k, v], i) => {
    const y = 190 + i * 38;
    text(g, k, VIEW_W / 2 - 320, y, 17, '#4cc9f0');
    text(g, v, VIEW_W / 2 - 110, y, 16, '#e8f2f8', 'left', 'normal');
  });
  const b = button('closeHelp', VIEW_W / 2 - 110, 548, 220, 52);
  g.fillStyle = '#57cc4f'; roundRect(g, b.x, b.y, b.w, b.h, 14); g.fill();
  text(g, 'BACK TO RACE', VIEW_W / 2, 575, 19, '#0e2a10', 'center');
}

function drawPause(g, race) {
  g.fillStyle = 'rgba(10,22,34,0.55)';
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(g, VIEW_W / 2 - 240, 200, 480, 320, 0.94);
  text(g, 'PAUSED', VIEW_W / 2, 262, 44, '#ffd166', 'center');
  text(g, `${race.trackDef.name} · lap ${Math.min(TOTAL_LAPS, playerOf(race).lap)}/${TOTAL_LAPS}`, VIEW_W / 2, 306, 17, '#cfe8f5', 'center', 'normal');
  const items = [['resume', 'RESUME  (P)'], ['restart', 'RESTART RACE  (R)'], ['title', 'QUIT TO TITLE']];
  items.forEach(([id, label], i) => {
    const b = button(id, VIEW_W / 2 - 170, 340 + i * 56, 340, 46);
    g.fillStyle = i === 0 ? '#57cc4f' : 'rgba(255,255,255,0.12)';
    roundRect(g, b.x, b.y, b.w, b.h, 12); g.fill();
    text(g, label, VIEW_W / 2, 363 + i * 56, 19, i === 0 ? '#0e2a10' : '#ffffff', 'center');
  });
}

export function drawResults(g, race, ui) {
  buttons.length = 0;
  const player = playerOf(race);
  g.fillStyle = 'rgba(10,22,34,0.5)';
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(g, VIEW_W / 2 - 400, 66, 800, 588, 0.92);
  const won = player.position === 1;
  text(g, won ? '🏆 YOU WIN!' : `FINISHED ${player.position}${['st', 'nd', 'rd'][player.position - 1] || 'th'}`,
    VIEW_W / 2, 126, 54, won ? '#ffd166' : '#ffffff', 'center');
  text(g, won ? 'Comet Cove champion — Sable is furious.' : 'The trophy went elsewhere. One more race?',
    VIEW_W / 2, 168, 18, '#cfe8f5', 'center', 'normal');
  race.standings.forEach((kart, i) => {
    const y = 216 + i * 42;
    if (kart.isPlayer) { g.fillStyle = 'rgba(255,209,102,0.18)'; roundRect(g, VIEW_W / 2 - 340, y - 19, 680, 38, 10); g.fill(); }
    g.fillStyle = kart.body;
    roundRect(g, VIEW_W / 2 - 320, y - 11, 26, 22, 6); g.fill();
    text(g, `${i + 1}.`, VIEW_W / 2 - 272, y, 20, '#ffd166');
    text(g, kart.name, VIEW_W / 2 - 232, y, 20, kart.isPlayer ? '#ffd166' : '#ffffff');
    const detail = kart.finished ? formatTime(kart.finishTime) : `lap ${Math.min(TOTAL_LAPS, kart.lap)}`;
    text(g, detail, VIEW_W / 2 + 320, y, 18, '#cfe8f5', 'right', 'normal');
  });
  const stats = `Your time ${formatTime(player.finishTime)} · best lap ${formatTime(player.bestLap)} · top speed ${Math.round(player.topSpeed * 0.36)} km/h · items used ${player.itemsUsed}`;
  text(g, stats, VIEW_W / 2, 566, 16, '#9fd8c9', 'center', 'normal');
  const again = button('again', VIEW_W / 2 - 330, 592, 310, 50);
  g.fillStyle = '#57cc4f'; roundRect(g, again.x, again.y, again.w, again.h, 14); g.fill();
  text(g, 'RACE AGAIN  (R)', VIEW_W / 2 - 175, 618, 20, '#0e2a10', 'center');
  const title = button('title', VIEW_W / 2 + 20, 592, 310, 50);
  g.fillStyle = 'rgba(255,255,255,0.14)'; roundRect(g, title.x, title.y, title.w, title.h, 14); g.fill();
  text(g, 'CHANGE TRACK', VIEW_W / 2 + 175, 618, 20, '#ffffff', 'center');
}

function wrapText(g, str, x, y, maxW, size, color) {
  g.font = `normal ${size}px system-ui, sans-serif`;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (g.measureText(line + word).width > maxW && line) {
      text(g, line.trim(), x, yy, size, color, 'left', 'normal');
      line = ''; yy += size + 5;
    }
    line += word + ' ';
  }
  if (line.trim()) text(g, line.trim(), x, yy, size, color, 'left', 'normal');
}
