// The valley: a snow heightfield with a frozen lake, pine forest, cabins
// and hot springs. Everything is a pure function of position, so the
// terrain, the collision height and the minimap always agree.

import { WORLD, THERMALS, CAMPS } from './config.js';

// Deterministic hash noise: same valley every flight, no stored map.
function hash(ix, iz) {
  let n = (ix * 374761393 + iz * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x, z, scale) {
  const gx = x / scale, gz = z / scale;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = gx - ix, fz = gz - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz);
  const c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

function ridge(x, z, scale) {
  return 1 - Math.abs(smoothNoise(x, z, scale) * 2 - 1);
}

// How strongly the frozen lake flattens the ground at a point (0..1).
export function lakeMask(x, z) {
  const dx = (x - WORLD.lake.x) / WORLD.lake.rx;
  const dz = (z - WORLD.lake.z) / WORLD.lake.rz;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d >= 1.25) return 0;
  if (d <= 0.82) return 1;
  const t = (1.25 - d) / 0.43;
  return t * t * (3 - 2 * t);
}

// Terrain height in metres. Peaks north and west, a shoulder east,
// the lake basin carved flat in the south.
export function groundHeight(x, z) {
  const north = Math.max(0, (-z - 300) / 1500);
  const west = Math.max(0, (-x - 500) / 1600);
  const east = Math.max(0, (x - 800) / 1700);
  let h = 26
    + ridge(x, z, 900) * 150
    + ridge(x + 4000, z - 2000, 420) * 90
    + smoothNoise(x, z, 160) * 26
    + north * north * 520
    + west * west * 380
    + east * east * 300;
  const lake = lakeMask(x, z);
  if (lake > 0) h = h * (1 - lake) + 8 * lake;
  // Hot-spring aprons are scoured flat and dark.
  for (const t of THERMALS) {
    const d = Math.hypot(x - t.x, z - t.z);
    if (d < t.r * 0.9) {
      const k = 1 - d / (t.r * 0.9);
      h = h * (1 - k * 0.55) + 30 * k * 0.55;
    }
  }
  return h;
}

export function isIce(x, z) {
  return lakeMask(x, z) > 0.86;
}

// The ice strip: a rectangle on the lake, heading north.
export function onRunway(x, z) {
  return Math.abs(x - WORLD.runway.x) < WORLD.runway.width / 2
    && Math.abs(z - WORLD.runway.z) < WORLD.runway.length / 2;
}

// Pine trees live on the lower slopes, never on ice or bare rock.
export function treeAt(cellX, cellZ) {
  const r = hash(cellX * 3 + 11, cellZ * 7 + 5);
  if (r > 0.42) return null;
  const x = cellX * 46 + hash(cellX, cellZ) * 34;
  const z = cellZ * 46 + hash(cellZ, cellX + 99) * 34;
  const h = groundHeight(x, z);
  if (h > 300 || isIce(x, z) || onRunway(x, z)) return null;
  return { x, z, y: h, size: 9 + r * 16, lean: hash(cellX + 31, cellZ) - 0.5 };
}

// Cabins with lit windows, dotted around the lake shore and the valley.
export const CABINS = [
  { x: -430, z: 430, rot: 0.5 }, { x: 390, z: 830, rot: -0.4 },
  { x: -520, z: 760, rot: 0.2 }, { x: 560, z: 300, rot: 0.9 },
  { x: -240, z: -60, rot: -0.7 }, { x: 300, z: -260, rot: 0.3 },
  { x: -760, z: -520, rot: 0.1 }, { x: 880, z: -180, rot: -0.9 },
].map((c) => ({ ...c, y: groundHeight(c.x, c.z) }));

// Sled camps get their ground height once, here.
export const CAMP_SITES = CAMPS.map((c) => ({ ...c, y: groundHeight(c.x, c.z) }));

// Lift from a hot-spring thermal at a point, 0 outside the columns.
export function thermalLift(x, y, z) {
  let lift = 0;
  for (const t of THERMALS) {
    const d = Math.hypot(x - t.x, z - t.z);
    if (d < t.r) {
      const core = 1 - (d / t.r) * (d / t.r);
      const fade = Math.max(0, 1 - Math.max(0, y - 460) / 260);
      lift = Math.max(lift, t.lift * core * fade);
    }
  }
  return lift;
}

// Valley wind: a slow breathing crosswind with gusts, same for the
// plane, the falling crates and the drifting snow.
export function windAt(time) {
  const gust = Math.sin(time * 0.23) + Math.sin(time * 0.71 + 1.7) * 0.6;
  return { x: 3.2 + gust * 1.6, z: -1.1 + Math.cos(time * 0.17) * 0.8 };
}
