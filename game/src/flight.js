// Flight model: throttle, bank, pitch, stall, thermals and ground
// contact for a little ski-plane. Forgiving, but speed is a budget —
// steep banks bleed it, slow flight stalls, and the thermals are the
// only free way back up.

import { PLANE, WORLD } from './config.js';
import { groundHeight, onRunway, isIce, thermalLift, windAt } from './world.js';

export function makePlane() {
  return {
    x: 0, y: 240, z: 1180,       // south of the lake, flying north
    heading: 0, pitch: 0, bank: 0,
    speed: 46, throttle: 0.72,
    vy: 0, fuel: 1, hull: 1,
    stalled: false, lift: 0, grounded: false,
    propPhase: 0, shake: 0,
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// input: { pitch, roll, throttleDelta } each roughly -1..1.
// Returns events: 'touchdown' | 'crash' | 'splashdown' details for main.
export function stepPlane(p, input, dt, time) {
  const events = [];
  if (p.grounded) {
    p.speed = Math.max(0, p.speed - dt * 9);
    p.propPhase += dt * (4 + p.throttle * 30);
    return events;
  }

  // Throttle spools; an empty tank is a glider whether you like it or not.
  p.throttle = clamp(p.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  const power = p.fuel > 0 ? p.throttle : 0;
  p.fuel = Math.max(0, p.fuel - dt * (0.25 + power * 0.95) / (PLANE.fuelMinutes * 60));

  // Bank rolls toward the stick and self-levels a little; pitch follows.
  const bankTarget = input.roll * 1.05;
  p.bank += (bankTarget - p.bank) * Math.min(1, dt * 3.4);
  if (Math.abs(input.roll) < 0.05) p.bank *= Math.pow(0.55, dt);
  const pitchTarget = input.pitch * 0.52;
  p.pitch += (pitchTarget - p.pitch) * Math.min(1, dt * 2.6);

  // Turn rate comes from bank, but only while the wing is flying.
  const flying = clamp((p.speed - PLANE.stall * 0.6) / PLANE.stall, 0, 1);
  p.heading += Math.sin(p.bank) * PLANE.turnRate * flying * dt
    * clamp(46 / Math.max(p.speed, 20), 0.62, 1.25);

  // Speed: engine pulls toward cruise, gravity trades height for speed,
  // steep banks and hard pitch bleed energy.
  const thrust = power * 15;
  const drag = (p.speed - 18) * 0.16 + Math.abs(Math.sin(p.bank)) * 5.5;
  const gravityTrade = -Math.sin(p.pitch) * 17;
  p.speed = clamp(p.speed + (thrust - drag + gravityTrade) * dt, 8, PLANE.maxSpeed);

  p.stalled = p.speed < PLANE.stall;
  const sink = p.stalled ? (PLANE.stall - p.speed) * 0.85 : 0;
  p.lift = thermalLift(p.x, p.y, p.z);

  const wind = windAt(time);
  const climb = Math.sin(p.pitch) * p.speed * 0.62
    * clamp(p.speed / PLANE.cruise, 0.35, 1.15);
  p.vy = clamp(climb - sink + p.lift, -26, PLANE.climbRate + 9);
  if (p.y > WORLD.ceiling) p.vy = Math.min(p.vy, 0);

  const fx = Math.sin(p.heading), fz = -Math.cos(p.heading);
  p.x += (fx * p.speed * Math.cos(p.pitch) + wind.x * 0.35) * dt;
  p.z += (fz * p.speed * Math.cos(p.pitch) + wind.z * 0.35) * dt;
  p.y += p.vy * dt;
  p.propPhase += dt * (6 + power * 46);
  p.shake = p.stalled ? Math.min(1, p.shake + dt * 3) : Math.max(0, p.shake - dt * 2);

  // Soft valley edge: a warning shove back toward the lake.
  const dist = Math.hypot(p.x, p.z);
  if (dist > WORLD.bounds) {
    const back = Math.atan2(-p.x, p.z);
    let diff = back - p.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    p.heading += diff * dt * 0.35;
  }

  // Ground contact: skis forgive a gentle arrival on ice or snow,
  // a fast or steep one bends the airframe.
  const ground = groundHeight(p.x, p.z);
  if (p.y <= ground + 2.2) {
    p.y = ground + 2.2;
    const gentle = p.vy > -4.2 && Math.abs(p.bank) < 0.38 && p.speed < 58;
    const strip = onRunway(p.x, p.z);
    if (gentle && (strip || isIce(p.x, p.z) || p.speed < 34)) {
      p.grounded = true;
      events.push({ type: 'touchdown', strip, speed: p.speed, vy: p.vy });
    } else if (gentle) {
      p.hull = Math.max(0, p.hull - 0.34);
      p.speed *= 0.72;
      p.y = ground + 14;
      p.vy = 3;
      events.push({ type: 'bounce', hull: p.hull });
    } else {
      p.hull = Math.max(0, p.hull - 0.62);
      p.speed *= 0.45;
      p.y = ground + 20;
      p.pitch = Math.max(p.pitch, 0.08);
      events.push({ type: 'crash', hull: p.hull });
    }
  }
  return events;
}

export function headingDeg(p) {
  const deg = (p.heading * 180 / Math.PI) % 360;
  return (deg + 360) % 360;
}

export function altitudeAgl(p) {
  return Math.max(0, p.y - groundHeight(p.x, p.z));
}
