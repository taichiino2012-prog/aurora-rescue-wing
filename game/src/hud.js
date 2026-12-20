// HUD: compass tape, speed and altitude tapes, objective banner with a
// direction arrow, circular valley minimap, fuel/hull/thermal bars and
// the start, help, pause and debrief overlays. Everything is drawn in
// the same lit-instrument style as the cockpit.

import { MISSIONS, GATES, THERMALS, WORLD, PALETTE } from './config.js';
import { headingDeg, altitudeAgl } from './flight.js';
import { CAMP_SITES } from './world.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function panel(ctx, x, y, w, h, alpha = 0.55) {
  ctx.fillStyle = `rgba(6,18,32,${alpha})`;
  ctx.strokeStyle = 'rgba(127,216,255,0.45)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill(); ctx.stroke();
}

function text(ctx, str, x, y, size, color = '#e8f4ff', align = 'left', weight = 600) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}

function compassTape(ctx, plane, w) {
  const cx = w / 2, y = 16, tapeW = Math.min(460, w * 0.44);
  panel(ctx, cx - tapeW / 2, y, tapeW, 40);
  const hdg = headingDeg(plane);
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const x = cx + (d - (hdg - Math.round(hdg / 5) * 5)) * (tapeW / 130);
    if (x < cx - tapeW / 2 + 6 || x > cx + tapeW / 2 - 6) continue;
    ctx.strokeStyle = 'rgba(200,230,255,0.75)';
    ctx.lineWidth = deg % 45 === 0 ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y + 30);
    ctx.lineTo(x, y + (deg % 45 === 0 ? 18 : 24));
    ctx.stroke();
    if (names[deg]) text(ctx, names[deg], x, y + 15, 13, deg === 0 ? '#ffd98a' : '#cfe8fa', 'center', 700);
  }
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.moveTo(cx - 7, y + 40); ctx.lineTo(cx + 7, y + 40); ctx.lineTo(cx, y + 50);
  ctx.closePath(); ctx.fill();
  text(ctx, `${String(Math.round(hdg)).padStart(3, '0')}°`, cx, y + 68, 15, '#ffd98a', 'center', 700);
}

function tape(ctx, x, y, h, value, step, fmt, label, danger) {
  panel(ctx, x, y, 74, h);
  const mid = y + h / 2;
  const base = Math.round(value / step) * step;
  for (let i = -4; i <= 4; i++) {
    const v = base + i * step;
    if (v < 0) continue;
    const ty = mid - (v - value) * (h / (step * 7));
    if (ty < y + 14 || ty > y + h - 8 || Math.abs(ty - mid) < 17) continue;
    text(ctx, fmt(v), x + 37, ty + 4, 12.5, '#9fc6e4', 'center');
  }
  ctx.strokeStyle = danger ? '#ff5a4e' : '#ffd98a';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 5, mid - 13, 64, 26);
  text(ctx, fmt(value), x + 37, mid + 5, 16, danger ? '#ff8a7e' : '#ffffff', 'center', 700);
  text(ctx, label, x + 37, y - 8, 11, '#7fa3c4', 'center', 700);
}

function objectiveBanner(ctx, plane, state, w) {
  const mission = MISSIONS[state.mission];
  if (!mission) return;
  const bw = Math.min(560, w * 0.58);
  panel(ctx, w / 2 - bw / 2, 94, bw, 62, 0.62);
  text(ctx, mission.title, w / 2, 118, 17, '#8dffc9', 'center', 800);
  let detail = mission.brief;
  if (state.mission === 0) detail = `Gate ${Math.min(state.gateIndex + 1, 4)} of 4 — ${mission.brief}`;
  if (state.mission === 1) {
    const left = state.campsServed.filter((s) => !s).length;
    detail = `${left} sled team${left === 1 ? '' : 's'} still waiting · crates aboard: ${state.cratesAboard}`;
  }
  text(ctx, detail, w / 2, 142, 13.5, '#d9ecfb', 'center');
  // Arrow toward the current target, with distance.
  const target = state.target;
  if (target) {
    const dx = target.x - plane.x, dz = target.z - plane.z;
    const dist = Math.hypot(dx, dz);
    const bearing = Math.atan2(dx, -dz);
    let rel = bearing - plane.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const ax = w / 2 + bw / 2 - 44, ay = 121;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(rel);
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.moveTo(0, -15); ctx.lineTo(9, 9); ctx.lineTo(0, 3); ctx.lineTo(-9, 9);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    text(ctx, dist > 950 ? `${(dist / 1000).toFixed(1)}km` : `${Math.round(dist)}m`,
      ax, ay + 30, 12, '#ffd98a', 'center', 700);
  }
}

function minimap(ctx, plane, state, w, h) {
  const r = Math.min(92, w * 0.085);
  const cx = w - r - 22, cy = h - r - 22;
  ctx.fillStyle = 'rgba(6,18,32,0.62)';
  ctx.strokeStyle = 'rgba(127,216,255,0.5)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r - 2, 0, Math.PI * 2); ctx.clip();
  const scale = r / 2100;
  const px = (x) => cx + (x - plane.x) * scale;
  const pz = (z) => cy + (z - plane.z) * scale;
  // Lake and strip.
  ctx.fillStyle = 'rgba(120,190,225,0.75)';
  ctx.beginPath();
  ctx.ellipse(px(WORLD.lake.x), pz(WORLD.lake.z), WORLD.lake.rx * scale, WORLD.lake.rz * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px(0) - 1.6, pz(WORLD.runway.z - 280), 3.2, 560 * scale);
  // Thermals, gates, camps.
  ctx.fillStyle = 'rgba(140,240,255,0.9)';
  for (const t of THERMALS) {
    ctx.beginPath(); ctx.arc(px(t.x), pz(t.z), 4, 0, Math.PI * 2); ctx.fill();
  }
  GATES.forEach((g, i) => {
    ctx.strokeStyle = i < state.gateIndex ? 'rgba(120,255,190,0.4)' : '#5affb9';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(px(g.x), pz(g.z), 5, 0, Math.PI * 2); ctx.stroke();
  });
  CAMP_SITES.forEach((c, i) => {
    ctx.fillStyle = state.campsServed[i] ? '#37e08b' : '#ff5a4e';
    ctx.beginPath(); ctx.arc(px(c.x), pz(c.z), 4.4, 0, Math.PI * 2); ctx.fill();
  });
  ctx.restore();
  // Own ship, heading up the map.
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.heading);
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  text(ctx, 'N', cx, cy - r + 15, 12, '#cfe8fa', 'center', 700);
  text(ctx, 'VALLEY', cx, cy + r - 7, 10, '#7fa3c4', 'center', 700);
}

function bars(ctx, plane, state, h) {
  const x = 22, y = h - 104, bw = 196;
  panel(ctx, x - 8, y - 34, bw + 16, 118);
  const bar = (label, frac, color, yy, note) => {
    text(ctx, label, x, yy + 4, 11.5, '#9fc6e4', 'left', 700);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x + 52, yy - 8, bw - 52, 11);
    ctx.fillStyle = color;
    ctx.fillRect(x + 52, yy - 8, (bw - 52) * clamp(frac, 0, 1), 11);
    if (note) text(ctx, note, x + bw, yy - 14, 11, color, 'right', 700);
  };
  bar('FUEL', plane.fuel, plane.fuel < 0.18 ? '#ff5a4e' : '#ffd98a', y,
    plane.fuel <= 0 ? 'GLIDING' : '');
  bar('HULL', plane.hull, plane.hull < 0.4 ? '#ff5a4e' : '#8dffc9', y + 28);
  bar('THR', plane.throttle, '#7fd8ff', y + 56,
    plane.lift > 0.6 ? `THERMAL +${plane.lift.toFixed(1)}` : '');
  text(ctx, `SCORE ${state.score}`, x, y - 16, 13, '#ffd98a', 'left', 800);
}

export function drawHud(ctx, plane, state, time) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  compassTape(ctx, plane, w);
  objectiveBanner(ctx, plane, state, w);
  tape(ctx, 22, h * 0.30, h * 0.34, plane.speed * 1.94, 20,
    (v) => `${Math.round(v)}`, 'KNOTS', plane.stalled);
  tape(ctx, w - 96, h * 0.30, h * 0.34, plane.y * 3.28, 200,
    (v) => `${Math.round(v)}`, 'FEET', altitudeAgl(plane) < 45 && !plane.grounded);
  text(ctx, `AGL ${Math.round(altitudeAgl(plane))}m`, w - 59, h * 0.30 + h * 0.34 + 24,
    12.5, altitudeAgl(plane) < 45 ? '#ff8a7e' : '#9fc6e4', 'center', 700);
  text(ctx, `V/S ${plane.vy >= 0 ? '+' : ''}${plane.vy.toFixed(1)} m/s`, 59,
    h * 0.30 + h * 0.34 + 24, 12.5, plane.vy < -8 ? '#ff8a7e' : '#9fc6e4', 'center', 700);
  bars(ctx, plane, state, h);
  minimap(ctx, plane, state, w, h);

  // Warnings and transient messages.
  if (plane.stalled && !plane.grounded && Math.floor(time * 2.4) % 2 === 0) {
    text(ctx, '⚠ STALL — NOSE DOWN, ADD POWER', w / 2, h * 0.24, 24, '#ff6a5e', 'center', 800);
  } else if (altitudeAgl(plane) < 38 && plane.vy < -3 && !plane.grounded) {
    text(ctx, '⚠ TERRAIN', w / 2, h * 0.24, 24, '#ffb35e', 'center', 800);
  }
  if (state.message && time < state.messageUntil) {
    const a = clamp((state.messageUntil - time) / 0.6, 0, 1);
    ctx.globalAlpha = a;
    panel(ctx, w / 2 - 260, h * 0.665, 520, 44, 0.66);
    text(ctx, state.message, w / 2, h * 0.665 + 29, 17, '#ffe9b8', 'center', 700);
    ctx.globalAlpha = 1;
  }
  text(ctx, `${Math.floor(state.elapsed / 60)}:${String(Math.floor(state.elapsed % 60)).padStart(2, '0')}`,
    w - 24, 34, 16, '#cfe8fa', 'right', 700);
}

function overlay(ctx, title, lines, accent = '#8dffc9') {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  ctx.fillStyle = 'rgba(3,10,20,0.58)';
  ctx.fillRect(0, 0, w, h);
  const bw = Math.min(680, w * 0.86);
  const bh = 120 + lines.length * 30;
  panel(ctx, w / 2 - bw / 2, h / 2 - bh / 2, bw, bh, 0.88);
  text(ctx, title, w / 2, h / 2 - bh / 2 + 58, 34, accent, 'center', 800);
  lines.forEach((line, i) => {
    text(ctx, line, w / 2, h / 2 - bh / 2 + 102 + i * 30, 16.5, '#d9ecfb', 'center');
  });
}

export function drawStart(ctx, state) {
  overlay(ctx, 'AURORA RESCUE WING', [
    'One night sortie over a frozen valley, under the aurora.',
    '1 · Thread the four aurora gates over the ridge',
    '2 · Drop supply crates to the two stranded sled teams (SPACE)',
    '3 · Land the ski-plane on the lit ice strip',
    'Ride the hot-spring thermals for free altitude — fuel is finite.',
    '',
    state.started ? 'Press ENTER to fly again' : 'Press ENTER or click to take off',
    'Arrows / WASD fly · Shift/Ctrl throttle · C camera · H help',
  ]);
}

export function drawHelp(ctx) {
  overlay(ctx, 'HOW TO FLY', [
    '↑ ↓ or W S — pitch        ← → or A D — bank and turn',
    'Shift / Ctrl — throttle up / down (or R / F)',
    'SPACE — drop a supply crate (slow down first!)',
    'C — chase / cockpit camera      P — pause      M — mute',
    'Mouse drag also steers. Thermals over the hot springs',
    'lift you for free; steep banks and slow flight cost speed.',
    'Land gently, wings level, on the ice strip to finish.',
    '',
    'Press H to close',
  ], '#7fd8ff');
}

export function drawDebrief(ctx, state) {
  const lines = [
    state.resultLine,
    `Gates threaded: ${state.gatesDone} of 4 · Crates delivered: ${state.dropsDone} of 2`,
    `Time ${Math.floor(state.elapsed / 60)}:${String(Math.floor(state.elapsed % 60)).padStart(2, '0')} · Fuel left ${Math.round(state.fuelLeft * 100)}% · Hull ${Math.round(state.hullLeft * 100)}%`,
    `Final score: ${state.score}`,
    '',
    'Press ENTER to fly the sortie again',
  ];
  overlay(ctx, state.won ? 'RESCUE COMPLETE ✦' : 'SORTIE OVER', lines,
    state.won ? '#8dffc9' : '#ffb35e');
}

export { PALETTE };
