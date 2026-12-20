// Renderer: a small software 3D pipeline on Canvas2D. Sky with aurora
// ribbons and stars, a heightfield valley sorted far-to-near, projected
// trees, cabins, gates, thermals and the ice strip, then the ski-plane
// itself in chase view (or its lit cockpit). No images, no libraries.

import { PALETTE, GATES, THERMALS, WORLD } from './config.js';
import { groundHeight, lakeMask, treeAt, CABINS, CAMP_SITES } from './world.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

function mixColor(c1, c2, t) {
  const p = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const a = p(c1), b = p(c2);
  return `rgb(${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))})`;
}

// Camera basis from the plane: behind and above in chase view, at the
// pilot's eyes in cockpit view, always looking where the nose points.
export function makeCamera(plane, view, w, h, time) {
  const fx = Math.sin(plane.heading), fz = -Math.cos(plane.heading);
  const pitch = plane.pitch * 0.72;
  const fwd = { x: fx * Math.cos(pitch), y: Math.sin(pitch), z: fz * Math.cos(pitch) };
  const right = { x: -fz, y: 0, z: fx };
  const up = {
    x: right.y * fwd.z - right.z * fwd.y,
    y: right.z * fwd.x - right.x * fwd.z,
    z: right.x * fwd.y - right.y * fwd.x,
  };
  const shake = plane.shake * 2.4;
  const jx = Math.sin(time * 47) * shake, jy = Math.cos(time * 53) * shake;
  const pos = view === 'cockpit'
    ? { x: plane.x + fx * 2.4, y: plane.y + 1.7, z: plane.z + fz * 2.4 }
    : { x: plane.x - fx * 30, y: plane.y + 10.5, z: plane.z - fz * 30 };
  const focal = h * 1.05;
  return {
    pos, fwd, right, up, w, h,
    project(x, y, z) {
      const dx = x - pos.x, dy = y - pos.y, dz = z - pos.z;
      const cz = dx * fwd.x + dy * fwd.y + dz * fwd.z;
      if (cz < 2) return null;
      const cx = dx * right.x + dy * right.y + dz * right.z;
      const cy = dx * up.x + dy * up.y + dz * up.z;
      return { x: w / 2 + (cx / cz) * focal + jx, y: h / 2 - (cy / cz) * focal + jy, z: cz, s: focal / cz };
    },
  };
}

function drawSky(ctx, cam, plane, time) {
  const { w, h } = cam;
  const horizonY = h * (0.5 + plane.pitch * 0.55);
  const grad = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, 1));
  grad.addColorStop(0, PALETTE.nightTop);
  grad.addColorStop(0.55, PALETTE.nightMid);
  grad.addColorStop(1, PALETTE.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Stars drift with heading; the moon hangs over the east shoulder.
  ctx.fillStyle = 'rgba(230,242,255,0.85)';
  for (let i = 0; i < 190; i++) {
    const seed = Math.sin(i * 127.1) * 43758.5;
    const sx = ((seed - Math.floor(seed)) * 2 - plane.heading / Math.PI) % 2;
    const x = ((sx + 2) % 2) / 2 * w * 1.4 - w * 0.2;
    const y = ((Math.sin(i * 311.7) * 12543.2) % 1 + 1) % 1 * horizonY * 0.92;
    const tw = 0.45 + 0.55 * Math.abs(Math.sin(time * 0.7 + i));
    ctx.globalAlpha = tw * clamp(1 - y / horizonY, 0.15, 1);
    ctx.fillRect(x, y, i % 7 === 0 ? 2.2 : 1.3, i % 7 === 0 ? 2.2 : 1.3);
  }
  ctx.globalAlpha = 1;
  const moonX = w * (0.78 - Math.sin(plane.heading) * 0.12);
  const moonY = h * 0.14;
  const glow = ctx.createRadialGradient(moonX, moonY, 4, moonX, moonY, 90);
  glow.addColorStop(0, 'rgba(220,238,255,0.5)');
  glow.addColorStop(1, 'rgba(220,238,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(moonX - 90, moonY - 90, 180, 180);
  ctx.fillStyle = '#eaf4ff';
  ctx.beginPath(); ctx.arc(moonX, moonY, 21, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(170,196,222,0.55)';
  ctx.beginPath(); ctx.arc(moonX - 7, moonY - 4, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(moonX + 6, moonY + 8, 3.2, 0, Math.PI * 2); ctx.fill();

  // Aurora ribbons: three glowing curtains waving over the ridge.
  const ribbons = [
    { base: 0.08, amp: 40, col: PALETTE.auroraA, a: 0.26, speed: 0.11 },
    { base: 0.16, amp: 48, col: PALETTE.auroraB, a: 0.19, speed: 0.08 },
    { base: 0.23, amp: 34, col: PALETTE.auroraC, a: 0.12, speed: 0.14 },
  ];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const r of ribbons) {
    for (let layer = 0; layer < 3; layer++) {
      ctx.beginPath();
      for (let x = -40; x <= w + 40; x += 24) {
        const u = x / w;
        const y = h * r.base
          + Math.sin(u * 5.2 + time * r.speed + layer) * r.amp
          + Math.sin(u * 11 + time * r.speed * 1.7) * r.amp * 0.35
          + layer * 16;
        if (x === -40) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      for (let x = w + 40; x >= -40; x -= 24) {
        const u = x / w;
        const y = h * r.base + h * 0.16
          + Math.sin(u * 5.2 + time * r.speed + layer) * r.amp * 0.7
          + layer * 16;
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      const fade = ctx.createLinearGradient(0, h * r.base - 30, 0, h * r.base + h * 0.2);
      fade.addColorStop(0, `${r.col}${r.a / (layer + 1)})`);
      fade.addColorStop(1, `${r.col}0)`);
      ctx.fillStyle = fade;
      ctx.fill();
    }
    // Vertical rays shimmering inside the curtain.
    ctx.strokeStyle = `${r.col}${r.a * 0.5})`;
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 46; i++) {
      const u = i / 46;
      const x = u * w + Math.sin(time * 0.3 + i * 1.7) * 6;
      const top = h * r.base + Math.sin(u * 5.2 + time * r.speed) * r.amp;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x + 9, top + h * 0.15);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function terrainColor(x, z, hgt, slope) {
  const lake = lakeMask(x, z);
  if (lake > 0.86) {
    const crack = Math.sin(x * 0.05 + Math.sin(z * 0.04) * 3) > 0.93;
    return crack ? PALETTE.iceDeep : PALETTE.ice;
  }
  let col;
  if (hgt > 380) col = PALETTE.snowHi;
  else if (hgt > 210) col = PALETTE.snowMid;
  else if (hgt > 90) col = PALETTE.snowLow;
  else col = mixColor(PALETTE.snowLow, PALETTE.pine, 0.35);
  if (slope > 0.85) col = mixColor(col, PALETTE.rock, clamp((slope - 0.85) * 0.9, 0, 0.75));
  if (lake > 0) col = mixColor(col, PALETTE.ice, lake * 0.8);
  return col;
}

function drawTerrain(ctx, cam) {
  const step = 64, radius = 1850;
  const cx = Math.round(cam.pos.x / step) * step;
  const cz = Math.round(cam.pos.z / step) * step;
  const quads = [];
  for (let gz = cz - radius; gz < cz + radius; gz += step) {
    for (let gx = cx - radius; gx < cx + radius; gx += step) {
      const mx = gx + step / 2, mz = gz + step / 2;
      const dist = Math.hypot(mx - cam.pos.x, mz - cam.pos.z);
      if (dist > radius) continue;
      // Skip quads clearly behind the camera.
      const behind = (mx - cam.pos.x) * cam.fwd.x + (mz - cam.pos.z) * cam.fwd.z;
      if (behind < -step * 2) continue;
      quads.push({ gx, gz, dist });
    }
  }
  quads.sort((a, b) => b.dist - a.dist);
  for (const q of quads) {
    const corners = [
      [q.gx, q.gz], [q.gx + step, q.gz],
      [q.gx + step, q.gz + step], [q.gx, q.gz + step],
    ];
    const pts = [];
    let ok = true;
    for (const [x, z] of corners) {
      const p = cam.project(x, groundHeight(x, z), z);
      if (!p) { ok = false; break; }
      pts.push(p);
    }
    if (!ok) continue;
    const mx = q.gx + step / 2, mz = q.gz + step / 2;
    const hMid = groundHeight(mx, mz);
    const slope = Math.abs(groundHeight(mx + 30, mz) - groundHeight(mx - 30, mz)) / 60
      + Math.abs(groundHeight(mx, mz + 30) - groundHeight(mx, mz - 30)) / 60;
    const fog = clamp((q.dist - 650) / 1400, 0, 0.62);
    // Moonlight shading: east-facing slopes catch the light, west
    // slopes fall into blue shadow, so the relief reads at night.
    const shade = clamp(0.5 + (groundHeight(mx - 34, mz) - groundHeight(mx + 34, mz)) / 90, 0, 1);
    const lit = shade > 0.5
      ? mixColor(terrainColor(mx, mz, hMid, slope), '#eaf4ff', (shade - 0.5) * 0.55)
      : mixColor(terrainColor(mx, mz, hMid, slope), '#16283e', (0.5 - shade) * 0.8);
    ctx.fillStyle = mixColor(lit, PALETTE.horizon, fog);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fill();
    // Moonlit sparkle on near snow.
    if (q.dist < 420 && ((q.gx / step + q.gz / step) % 5 === 0)) {
      ctx.fillStyle = 'rgba(255,255,255,0.20)';
      ctx.fillRect(pts[0].x, pts[0].y, 2, 2);
    }
  }
}

function drawRunway(ctx, cam, time) {
  const { x, z, length, width } = WORLD.runway;
  // Draw the strip in slices so the part behind the camera (when you
  // are sitting on it) never takes the whole runway with it.
  ctx.fillStyle = 'rgba(34,68,96,0.92)';
  for (let d = -length / 2; d < length / 2; d += 40) {
    const corners = [
      [x - width / 2, z + d], [x + width / 2, z + d],
      [x + width / 2, z + d + 40], [x - width / 2, z + d + 40],
    ].map(([px, pz]) => cam.project(px, groundHeight(px, pz) + 0.6, pz));
    if (corners.some((p) => !p)) continue;
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    corners.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.closePath(); ctx.fill();
    // Ploughed snow banks along both edges.
    ctx.strokeStyle = 'rgba(225,240,252,0.85)';
    ctx.lineWidth = Math.max(1, 1.4 * corners[0].s);
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y); ctx.lineTo(corners[3].x, corners[3].y);
    ctx.moveTo(corners[1].x, corners[1].y); ctx.lineTo(corners[2].x, corners[2].y);
    ctx.stroke();
  }
  // Centreline dashes and threshold bars.
  ctx.strokeStyle = 'rgba(240,250,255,0.92)';
  for (let d = -length / 2 + 24; d < length / 2 - 20; d += 52) {
    const a = cam.project(x, 9.4, z + d);
    const b = cam.project(x, 9.4, z + d + 26);
    if (!a || !b) continue;
    ctx.lineWidth = Math.max(1, 1.6 * a.s);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  // Edge lamps, amber, with a sequenced flash running down the strip.
  for (let d = -length / 2; d <= length / 2; d += 56) {
    for (const side of [-1, 1]) {
      const p = cam.project(x + side * (width / 2 + 4), 10.6, z + d);
      if (!p) continue;
      const seq = (Math.floor(time * 2.2) + Math.round((d + length / 2) / 56)) % 8 === 0;
      const r = clamp(2.6 * p.s, 1.2, 7);
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4);
      glow.addColorStop(0, seq ? 'rgba(255,190,90,0.95)' : 'rgba(255,190,90,0.45)');
      glow.addColorStop(1, 'rgba(255,190,90,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = PALETTE.lamp;
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2); ctx.fill();
    }
  }
  // PAPI-style boxes beside the threshold.
  for (let i = 0; i < 4; i++) {
    const p = cam.project(x - width / 2 - 16 - i * 7, 10.4, z + length / 2 - 90);
    if (!p) continue;
    ctx.fillStyle = i < 2 ? '#ff5a4e' : '#ffffff';
    const s = clamp(3.4 * p.s, 2, 10);
    ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
  }
}

function drawTreesAndCabins(ctx, cam, time) {
  const items = [];
  const cell = 46, range = 950;
  const c0x = Math.floor((cam.pos.x - range) / cell), c1x = Math.floor((cam.pos.x + range) / cell);
  const c0z = Math.floor((cam.pos.z - range) / cell), c1z = Math.floor((cam.pos.z + range) / cell);
  for (let iz = c0z; iz <= c1z; iz++) {
    for (let ix = c0x; ix <= c1x; ix++) {
      const t = treeAt(ix, iz);
      if (t) items.push({ kind: 'tree', ...t });
    }
  }
  for (const c of CABINS) items.push({ kind: 'cabin', ...c });
  for (const item of items) {
    item.dist = Math.hypot(item.x - cam.pos.x, item.z - cam.pos.z);
  }
  items.sort((a, b) => b.dist - a.dist);
  for (const item of items) {
    if (item.dist > 1150) continue;
    const base = cam.project(item.x, item.y, item.z);
    if (!base) continue;
    const fog = clamp((item.dist - 450) / 800, 0, 0.8);
    if (item.kind === 'tree') {
      const top = cam.project(item.x + item.lean * 3, item.y + item.size, item.z);
      if (!top) continue;
      const halfW = Math.max(1.2, item.size * 0.30 * base.s);
      ctx.fillStyle = mixColor(PALETTE.pine, PALETTE.horizon, fog);
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(base.x - halfW, base.y);
      ctx.lineTo(base.x + halfW, base.y);
      ctx.closePath(); ctx.fill();
      // Snow cap.
      ctx.fillStyle = mixColor(PALETTE.snowHi, PALETTE.horizon, fog);
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(top.x - halfW * 0.34, top.y + (base.y - top.y) * 0.3);
      ctx.lineTo(top.x + halfW * 0.34, top.y + (base.y - top.y) * 0.3);
      ctx.closePath(); ctx.fill();
    } else {
      const s = clamp(9 * base.s, 2, 60);
      ctx.fillStyle = mixColor('#5a3d28', PALETTE.horizon, fog);
      ctx.fillRect(base.x - s, base.y - s * 0.72, s * 2, s * 0.72);
      ctx.fillStyle = mixColor('#e8f2fb', PALETTE.horizon, fog);
      ctx.beginPath();
      ctx.moveTo(base.x - s * 1.18, base.y - s * 0.72);
      ctx.lineTo(base.x, base.y - s * 1.28);
      ctx.lineTo(base.x + s * 1.18, base.y - s * 0.72);
      ctx.closePath(); ctx.fill();
      // Lit window and chimney smoke.
      ctx.fillStyle = `rgba(255,205,120,${0.95 - fog})`;
      ctx.fillRect(base.x - s * 0.34, base.y - s * 0.52, s * 0.3, s * 0.3);
      ctx.fillRect(base.x + s * 0.22, base.y - s * 0.52, s * 0.3, s * 0.3);
      ctx.fillStyle = `rgba(220,235,250,${0.35 - fog * 0.3})`;
      for (let i = 0; i < 3; i++) {
        const puff = (time * 0.35 + i / 3) % 1;
        ctx.beginPath();
        ctx.arc(base.x + s * 0.55 + puff * s * 0.7, base.y - s * 1.25 - puff * s * 1.1,
          s * (0.16 + puff * 0.3), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawGates(ctx, cam, state, time) {
  GATES.forEach((gate, i) => {
    const done = i < state.gateIndex;
    const active = state.mission === 0 && i === state.gateIndex;
    const pulse = active ? 1 + Math.sin(time * 4) * 0.045 : 1;
    const r = gate.r * pulse;
    // Ring faces the route direction (roughly south, toward the pilot).
    ctx.beginPath();
    let started = false;
    for (let a = 0; a <= Math.PI * 2 + 0.01; a += Math.PI / 22) {
      const p = cam.project(gate.x + Math.cos(a) * r, gate.y + Math.sin(a) * r, gate.z);
      if (!p) { started = false; continue; }
      if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
    }
    ctx.strokeStyle = done ? 'rgba(120,255,190,0.35)'
      : active ? 'rgba(90,255,185,0.98)' : 'rgba(140,220,255,0.55)';
    ctx.lineWidth = active ? 5 : 3;
    ctx.shadowColor = 'rgba(64,255,170,0.9)';
    ctx.shadowBlur = active ? 18 : 6;
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Orbiting sparkles on the active gate.
    if (active) {
      for (let k = 0; k < 8; k++) {
        const a = time * 1.6 + k * Math.PI / 4;
        const p = cam.project(gate.x + Math.cos(a) * r, gate.y + Math.sin(a) * r, gate.z);
        if (!p) continue;
        ctx.fillStyle = '#d8ffe9';
        ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill();
      }
    }
  });
}

function drawThermals(ctx, cam, time) {
  for (const t of THERMALS) {
    const baseY = groundHeight(t.x, t.z);
    // Steam pool.
    const pool = cam.project(t.x, baseY + 2, t.z);
    if (pool) {
      const r = clamp(t.r * 0.55 * pool.s, 4, 220);
      const g = ctx.createRadialGradient(pool.x, pool.y, 0, pool.x, pool.y, r);
      g.addColorStop(0, 'rgba(190,240,255,0.55)');
      g.addColorStop(1, 'rgba(190,240,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(pool.x, pool.y, r, r * 0.34, 0, 0, Math.PI * 2); ctx.fill();
    }
    // Rising spiral of steam wisps — the visible updraft.
    for (let i = 0; i < 26; i++) {
      const rise = ((time * 0.055 + i / 26) % 1);
      const ang = rise * Math.PI * 5 + i;
      const rad = t.r * (0.25 + rise * 0.55);
      const p = cam.project(
        t.x + Math.cos(ang) * rad,
        baseY + 8 + rise * 330,
        t.z + Math.sin(ang) * rad,
      );
      if (!p) continue;
      const s = clamp((4 + rise * 13) * p.s, 1.2, 26);
      ctx.fillStyle = `rgba(225,245,255,${0.20 * (1 - rise)})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// Drop sight: where a crate released now would roughly land, given
// parachute descent and the valley wind. Turns the drop job from
// guesswork into a skill the pilot can actually learn.
function drawDropSight(ctx, cam, plane, state, time) {
  if (state.mission !== 1 || plane.grounded) return;
  const agl = Math.max(0, plane.y - groundHeight(plane.x, plane.z));
  const fallTime = agl / 6.5;
  const fx = Math.sin(plane.heading), fz = -Math.cos(plane.heading);
  // Forward speed washes out under the canopy; wind takes over.
  const carry = plane.speed * 0.82 * Math.min(fallTime, 3.2);
  const driftX = 3.2 * 1.6 * Math.max(0, fallTime - 1.5);
  const lx = plane.x + fx * carry + driftX;
  const lz = plane.z + fz * carry - 1.1 * 1.6 * Math.max(0, fallTime - 1.5);
  const p = cam.project(lx, groundHeight(lx, lz) + 1.5, lz);
  if (!p) return;
  const s = clamp(9 * p.s, 5, 44) * (1 + Math.sin(time * 5) * 0.08);
  ctx.strokeStyle = 'rgba(255,217,138,0.95)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, s, s * 0.36, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(p.x - s * 0.5, p.y); ctx.lineTo(p.x + s * 0.5, p.y);
  ctx.moveTo(p.x, p.y - s * 0.3); ctx.lineTo(p.x, p.y + s * 0.3);
  ctx.stroke();
}

function drawCamps(ctx, cam, state, time) {
  CAMP_SITES.forEach((camp, i) => {
    const served = state.campsServed[i];
    const base = cam.project(camp.x, camp.y, camp.z);
    if (!base) return;
    const s = clamp(10 * base.s, 2, 54);
    // Tents and sleds.
    for (const off of [-1.5, 0, 1.5]) {
      ctx.fillStyle = served ? '#2e7d5b' : '#b8432f';
      ctx.beginPath();
      ctx.moveTo(base.x + off * s, base.y - s * 0.85);
      ctx.lineTo(base.x + off * s - s * 0.8, base.y);
      ctx.lineTo(base.x + off * s + s * 0.8, base.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,240,210,0.9)';
      ctx.fillRect(base.x + off * s - s * 0.12, base.y - s * 0.4, s * 0.24, s * 0.4);
    }
    // Flare column: red light and smoke until the crate lands.
    if (!served) {
      const flicker = 0.75 + Math.sin(time * 9 + i * 3) * 0.25;
      const top = cam.project(camp.x, camp.y + 130, camp.z);
      if (top) {
        const beam = ctx.createLinearGradient(base.x, base.y, top.x, top.y);
        beam.addColorStop(0, `rgba(255,75,62,${0.55 * flicker})`);
        beam.addColorStop(1, 'rgba(255,75,62,0)');
        ctx.strokeStyle = beam;
        ctx.lineWidth = clamp(3.2 * base.s, 1.5, 9);
        ctx.beginPath(); ctx.moveTo(base.x, base.y - s * 0.4); ctx.lineTo(top.x, top.y); ctx.stroke();
      }
      const glow = ctx.createRadialGradient(base.x, base.y, 0, base.x, base.y, s * 3.4);
      glow.addColorStop(0, `rgba(255,90,70,${0.6 * flicker})`);
      glow.addColorStop(1, 'rgba(255,90,70,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(base.x, base.y, s * 3.4, 0, Math.PI * 2); ctx.fill();
    }
    // Drop target ring.
    ctx.strokeStyle = served ? 'rgba(110,255,180,0.8)' : 'rgba(255,120,90,0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(base.x, base.y, s * 4.6, s * 1.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  });
}

function drawCrates(ctx, cam, crates) {
  for (const crate of crates) {
    const p = cam.project(crate.x, crate.y, crate.z);
    if (!p) continue;
    const s = clamp(3.4 * p.s, 2, 34);
    if (!crate.landed) {
      // Parachute canopy and lines.
      ctx.fillStyle = PALETTE.rescueOrange;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - s * 2.1, s * 1.9, s * 0.85, 0, Math.PI, 0);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = PALETTE.rescueCream;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - s * 2.1, s * 0.8, s * 0.85, 0, Math.PI, 0);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 1.2;
      for (const off of [-1.8, -0.6, 0.6, 1.8]) {
        ctx.beginPath();
        ctx.moveTo(p.x + off * s, p.y - s * 2.1);
        ctx.lineTo(p.x, p.y - s * 0.5);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#8a5a33';
    ctx.fillRect(p.x - s * 0.7, p.y - s * 0.5, s * 1.4, s * 1.1);
    ctx.fillStyle = '#ff4b3e';
    ctx.fillRect(p.x - s * 0.14, p.y - s * 0.42, s * 0.28, s * 0.94);
    ctx.fillRect(p.x - s * 0.5, p.y - s * 0.08, s, s * 0.28);
  }
}

function drawSnowfall(ctx, cam, plane, time) {
  ctx.fillStyle = 'rgba(240,248,255,0.75)';
  for (let i = 0; i < 130; i++) {
    const seed = Math.sin(i * 91.7) * 24634.6;
    const frac = seed - Math.floor(seed);
    const x = ((frac * 1.3 + time * 0.012 * (1 + frac)) % 1.2 - 0.1) * cam.w;
    const fall = ((frac * 7 + time * (0.05 + frac * 0.09)) % 1) * cam.h;
    const streak = clamp(plane.speed / 9, 1, 9) * frac;
    ctx.globalAlpha = 0.25 + frac * 0.6;
    ctx.fillRect(x, fall, 1.6, 1.6 + streak);
  }
  ctx.globalAlpha = 1;
}

// The ski-plane from behind: orange rescue livery, high wing, skis,
// a blurred prop disc, blinking nav lights and a searchlight cone.
function drawPlaneChase(ctx, cam, plane, time) {
  const { w, h } = cam;
  const cx = w / 2, cy = h * 0.56 - plane.pitch * h * 0.10;
  const scale = Math.min(w, h) / 620;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.bank * 0.82);
  ctx.scale(scale, scale);

  // Searchlight cone raking the snow ahead.
  const beam = ctx.createLinearGradient(0, 6, 0, 190);
  beam.addColorStop(0, 'rgba(255,240,190,0.34)');
  beam.addColorStop(1, 'rgba(255,240,190,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(-6, 4); ctx.lineTo(6, 4); ctx.lineTo(120, 205); ctx.lineTo(-120, 205);
  ctx.closePath(); ctx.fill();

  // Main wing with rescue tips.
  ctx.fillStyle = PALETTE.rescueCream;
  ctx.beginPath();
  ctx.moveTo(-178, -16); ctx.lineTo(-30, -30); ctx.lineTo(30, -30); ctx.lineTo(178, -16);
  ctx.lineTo(172, -2); ctx.lineTo(28, -12); ctx.lineTo(-28, -12); ctx.lineTo(-172, -2);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = PALETTE.rescueOrange;
  ctx.fillRect(-178, -17, 34, 15);
  ctx.fillRect(144, -17, 34, 15);
  // Wing struts.
  ctx.strokeStyle = '#33465e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-96, -8); ctx.lineTo(-24, 34);
  ctx.moveTo(96, -8); ctx.lineTo(24, 34);
  ctx.stroke();

  // Fuselage tapering to the tail.
  const body = ctx.createLinearGradient(-34, 0, 34, 0);
  body.addColorStop(0, '#c7531d');
  body.addColorStop(0.5, PALETTE.rescueOrange);
  body.addColorStop(1, '#c7531d');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-26, -26);
  ctx.quadraticCurveTo(-34, 22, -15, 44);
  ctx.quadraticCurveTo(0, 56, 15, 44);
  ctx.quadraticCurveTo(34, 22, 26, -26);
  ctx.quadraticCurveTo(0, -38, -26, -26);
  ctx.closePath(); ctx.fill();
  // Cream cheatline and rescue cross on the flank.
  ctx.fillStyle = PALETTE.rescueCream;
  ctx.fillRect(-27, 8, 54, 9);
  ctx.fillStyle = '#ff4b3e';
  ctx.fillRect(-4, 20, 8, 24);
  ctx.fillRect(-12, 28, 24, 8);

  // Cabin glass with a warm instrument glow.
  ctx.fillStyle = '#10283e';
  ctx.beginPath();
  ctx.moveTo(-21, -24);
  ctx.quadraticCurveTo(0, -40, 21, -24);
  ctx.lineTo(18, -4);
  ctx.quadraticCurveTo(0, -12, -18, -4);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(140,230,255,0.35)';
  ctx.beginPath();
  ctx.moveTo(-16, -23);
  ctx.quadraticCurveTo(-4, -33, 4, -30);
  ctx.lineTo(-2, -12);
  ctx.quadraticCurveTo(-11, -14, -14, -8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,205,120,0.85)';
  ctx.fillRect(-11, -7, 22, 3);

  // Tailplane and fin above the fuselage line.
  ctx.fillStyle = PALETTE.rescueCream;
  ctx.beginPath();
  ctx.moveTo(-64, 46); ctx.lineTo(64, 46); ctx.lineTo(56, 56); ctx.lineTo(-56, 56);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = PALETTE.rescueOrange;
  ctx.beginPath();
  ctx.moveTo(-5, 52); ctx.lineTo(5, 52); ctx.lineTo(3, 16); ctx.lineTo(-3, 16);
  ctx.closePath(); ctx.fill();

  // Ski undercarriage.
  ctx.strokeStyle = '#22344a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-18, 38); ctx.lineTo(-34, 66);
  ctx.moveTo(18, 38); ctx.lineTo(34, 66);
  ctx.moveTo(0, 48); ctx.lineTo(0, 68);
  ctx.stroke();
  ctx.fillStyle = '#e8f2fb';
  for (const sx of [-34, 34]) {
    ctx.beginPath();
    ctx.moveTo(sx - 26, 70);
    ctx.quadraticCurveTo(sx + 30, 66, sx + 34, 58);
    ctx.lineTo(sx + 26, 74);
    ctx.lineTo(sx - 22, 76);
    ctx.closePath(); ctx.fill();
  }

  // Propeller disc, faint blades, spinner.
  ctx.fillStyle = 'rgba(200,225,245,0.13)';
  ctx.beginPath(); ctx.ellipse(0, -34, 52, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(30,44,62,0.55)';
  ctx.lineWidth = 5;
  const pa = plane.propPhase;
  ctx.beginPath();
  ctx.moveTo(Math.cos(pa) * -50, -34 + Math.sin(pa) * 11);
  ctx.lineTo(Math.cos(pa) * 50, -34 - Math.sin(pa) * 11);
  ctx.stroke();
  ctx.fillStyle = '#22344a';
  ctx.beginPath(); ctx.ellipse(0, -34, 9, 6, 0, 0, Math.PI * 2); ctx.fill();

  // Nav lights: red left, green right, white strobe.
  const strobe = (time * 1.4) % 1 < 0.07;
  ctx.fillStyle = '#ff4b3e';
  ctx.beginPath(); ctx.arc(-176, -9, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#37e08b';
  ctx.beginPath(); ctx.arc(176, -9, 4.5, 0, Math.PI * 2); ctx.fill();
  if (strobe) {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.arc(0, 56, 5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// Cockpit: glareshield, lit gauges, a yoke that follows the stick.
function drawCockpit(ctx, cam, plane, state) {
  const { w, h } = cam;
  const dashY = h * 0.74;
  ctx.fillStyle = '#101c2a';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, dashY + 30);
  ctx.quadraticCurveTo(w / 2, dashY - 46, w, dashY + 30);
  ctx.lineTo(w, h);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1b2c40';
  ctx.beginPath();
  ctx.moveTo(w * 0.16, h);
  ctx.lineTo(w * 0.20, dashY + 6);
  ctx.quadraticCurveTo(w / 2, dashY - 26, w * 0.80, dashY + 6);
  ctx.lineTo(w * 0.84, h);
  ctx.closePath(); ctx.fill();
  // Windshield pillars.
  ctx.fillStyle = '#0b1622';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(w * 0.055, 0); ctx.lineTo(w * 0.13, dashY + 24); ctx.lineTo(0, dashY + 60);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w, 0); ctx.lineTo(w * 0.945, 0); ctx.lineTo(w * 0.87, dashY + 24); ctx.lineTo(w, dashY + 60);
  ctx.closePath(); ctx.fill();
  // Nose cowling and prop arc.
  ctx.fillStyle = PALETTE.rescueOrange;
  ctx.beginPath();
  ctx.ellipse(w / 2, dashY + 16, w * 0.085, 26, 0, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(210,232,250,0.28)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.ellipse(w / 2, dashY - 6, w * 0.16, 34, 0, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();

  const gauge = (gx, gy, r, label, frac, text, danger) => {
    ctx.fillStyle = '#0a141f';
    ctx.beginPath(); ctx.arc(gx, gy, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = danger ? '#ff5a4e' : '#7fd8ff';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(gx, gy, r - 2, Math.PI * 0.75, Math.PI * 0.75 + frac * Math.PI * 1.5); ctx.stroke();
    const ang = Math.PI * 0.75 + frac * Math.PI * 1.5;
    ctx.strokeStyle = '#ffd98a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + Math.cos(ang) * (r - 8), gy + Math.sin(ang) * (r - 8));
    ctx.stroke();
    ctx.fillStyle = '#cfe8fa';
    ctx.font = `600 ${Math.max(10, r * 0.34)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(text, gx, gy + r * 0.52);
    ctx.fillStyle = '#7fa3c4';
    ctx.font = `600 ${Math.max(8, r * 0.24)}px system-ui, sans-serif`;
    ctx.fillText(label, gx, gy - r * 0.42);
  };
  const gy = dashY + h * 0.115, r = Math.min(w, h) * 0.052;
  gauge(w * 0.30, gy, r, 'SPEED', clamp(plane.speed / 90, 0, 1),
    `${Math.round(plane.speed * 1.94)}kt`, plane.stalled);
  gauge(w * 0.415, gy, r, 'ALT', clamp(plane.y / 800, 0, 1),
    `${Math.round(plane.y * 3.28)}ft`, false);
  gauge(w * 0.585, gy, r, 'V/S', clamp((plane.vy + 15) / 30, 0, 1),
    `${plane.vy >= 0 ? '+' : ''}${Math.round(plane.vy * 197)}`, plane.vy < -8);
  gauge(w * 0.70, gy, r, 'FUEL', plane.fuel, `${Math.round(plane.fuel * 100)}%`, plane.fuel < 0.18);
  // Artificial horizon in the middle.
  const hx = w / 2, hy = gy, hr = r * 1.12;
  ctx.save();
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.clip();
  ctx.translate(hx, hy);
  ctx.rotate(-plane.bank);
  ctx.fillStyle = '#1d4e79';
  ctx.fillRect(-hr * 1.6, -hr * 1.6 + plane.pitch * hr * 1.5, hr * 3.2, hr * 1.6);
  ctx.fillStyle = '#6d4a2a';
  ctx.fillRect(-hr * 1.6, plane.pitch * hr * 1.5, hr * 3.2, hr * 1.6);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-hr * 1.6, plane.pitch * hr * 1.5 - 1.5, hr * 3.2, 3);
  ctx.restore();
  ctx.strokeStyle = '#ffd98a';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.62, hy); ctx.lineTo(hx - hr * 0.2, hy);
  ctx.moveTo(hx + hr * 0.2, hy); ctx.lineTo(hx + hr * 0.62, hy);
  ctx.stroke();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath(); ctx.arc(hx, hy, 3.4, 0, Math.PI * 2); ctx.fill();
  // Yoke.
  ctx.save();
  ctx.translate(w / 2, h * 0.965);
  ctx.rotate(-plane.bank * 0.9);
  ctx.strokeStyle = '#0a141f';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(-w * 0.075, 0);
  ctx.quadraticCurveTo(0, -h * 0.035, w * 0.075, 0);
  ctx.stroke();
  ctx.restore();
  void state;
}

export function renderScene(ctx, plane, state, view, time) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  const cam = makeCamera(plane, view, w, h, time);
  drawSky(ctx, cam, plane, time);
  drawTerrain(ctx, cam);
  drawRunway(ctx, cam, time);
  drawTreesAndCabins(ctx, cam, time);
  drawThermals(ctx, cam, time);
  drawCamps(ctx, cam, state, time);
  drawDropSight(ctx, cam, plane, state, time);
  drawCrates(ctx, cam, state.crates);
  drawGates(ctx, cam, state, time);
  drawSnowfall(ctx, cam, plane, time);
  if (view === 'cockpit') drawCockpit(ctx, cam, plane, state);
  else drawPlaneChase(ctx, cam, plane, time);
  return cam;
}
