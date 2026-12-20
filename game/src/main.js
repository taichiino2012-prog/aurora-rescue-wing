// Aurora Rescue Wing — main loop and mission logic.
// Thread four aurora gates, drop supply crates to two sled teams, land
// on the ice strip. Fuel, hull and the clock run the whole sortie, and
// the hot-spring thermals are the only free altitude in the valley.

import { GATES } from './config.js';
import { CAMP_SITES, groundHeight, windAt } from './world.js';
import { makePlane, stepPlane } from './flight.js';
import { renderScene } from './render.js';
import { drawHud, drawStart, drawHelp, drawDebrief } from './hud.js';
import { makeAudio } from './audio.js';
import { makeInput } from './input.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const audio = makeAudio();

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

let plane = makePlane();
let state = freshState();
let view = 'chase';
let mode = 'start';           // start | flying | paused | help | done
let helpReturn = 'start';
let lastWarn = 0;

function freshState() {
  return {
    mission: 0,
    gateIndex: 0,
    campsServed: [false, false],
    cratesAboard: 3,
    crates: [],
    score: 0,
    elapsed: 0,
    message: '',
    messageUntil: 0,
    target: GATES[0],
    started: false,
    won: false,
    resultLine: '',
    gatesDone: 0,
    dropsDone: 0,
    fuelLeft: 1,
    hullLeft: 1,
  };
}

function say(message, seconds = 3.4) {
  state.message = message;
  state.messageUntil = state.elapsed + seconds;
  statusEl.textContent = message;
}

function currentTarget() {
  if (state.mission === 0) return GATES[state.gateIndex] || null;
  if (state.mission === 1) {
    const i = state.campsServed.findIndex((s) => !s);
    return i >= 0 ? CAMP_SITES[i] : null;
  }
  if (state.mission === 2) return { x: 0, z: 620 };
  return null;
}

function startSortie() {
  plane = makePlane();
  state = freshState();
  state.started = true;
  mode = 'flying';
  audio.start();
  say('Aurora gates first — follow the green ring over the ridge.', 4.5);
}

function finish(won, line) {
  mode = 'done';
  state.won = won;
  state.resultLine = line;
  state.gatesDone = Math.min(state.gateIndex, 4);
  state.dropsDone = state.campsServed.filter(Boolean).length;
  state.fuelLeft = plane.fuel;
  state.hullLeft = plane.hull;
  if (won) {
    state.score += Math.round(plane.fuel * 400 + plane.hull * 400);
    audio.fanfare();
  }
  statusEl.textContent = line;
}

function dropCrate() {
  if (mode !== 'flying' || plane.grounded) return;
  if (state.cratesAboard <= 0) { say('No crates left aboard!'); return; }
  if (state.mission !== 1) { say('Save the crates for the sled teams — gates first.'); return; }
  state.cratesAboard -= 1;
  const fx = Math.sin(plane.heading), fz = -Math.cos(plane.heading);
  state.crates.push({
    x: plane.x, y: plane.y - 3, z: plane.z,
    vx: fx * plane.speed * 0.82, vz: fz * plane.speed * 0.82,
    vy: plane.vy - 1, landed: false, sway: Math.random() * 6,
  });
  audio.drop();
  say(`Crate away! ${state.cratesAboard} left aboard.`);
}

function stepCrates(dt, time) {
  const wind = windAt(time);
  for (const crate of state.crates) {
    if (crate.landed) continue;
    crate.sway += dt * 1.7;
    // Parachute: fall settles near 6 m/s, forward speed washes out,
    // and the valley wind takes the crate sideways.
    crate.vy += (-6 - crate.vy) * Math.min(1, dt * 1.4);
    crate.vx += (wind.x * 1.6 - crate.vx) * Math.min(1, dt * 0.55);
    crate.vz += (wind.z * 1.6 - crate.vz) * Math.min(1, dt * 0.55);
    crate.x += (crate.vx + Math.sin(crate.sway) * 1.6) * dt;
    crate.z += crate.vz * dt;
    crate.y += crate.vy * dt;
    const ground = groundHeight(crate.x, crate.z);
    if (crate.y <= ground + 1.2) {
      crate.y = ground + 1.2;
      crate.landed = true;
      let best = -1, bestDist = 1e9;
      CAMP_SITES.forEach((camp, i) => {
        if (state.campsServed[i]) return;
        const d = Math.hypot(crate.x - camp.x, crate.z - camp.z);
        if (d < bestDist) { bestDist = d; best = i; }
      });
      if (best >= 0 && bestDist < 95) {
        state.campsServed[best] = true;
        const points = Math.round(600 - bestDist * 3.4);
        state.score += Math.max(220, points);
        audio.delivered();
        if (state.campsServed.every(Boolean)) {
          state.mission = 2;
          say('Both sled teams supplied! Now bring her home to the ice strip.', 5);
        } else {
          say(`${CAMP_SITES[best].name} supplied — ${Math.round(bestDist)}m from the tents. One to go!`, 4.5);
        }
      } else {
        say(`Crate down ${Math.round(bestDist)}m from the nearest team — too far. Slow down and lead the flare less.`, 4.5);
        if (state.cratesAboard === 0 && !state.campsServed.every(Boolean)) {
          finish(false, 'Out of crates with a sled team still waiting in the cold.');
        }
      }
    }
  }
}

function stepMissions(dt) {
  if (state.mission === 0) {
    const gate = GATES[state.gateIndex];
    if (gate) {
      const d = Math.hypot(plane.x - gate.x, plane.y - gate.y, plane.z - gate.z);
      if (d < gate.r) {
        state.gateIndex += 1;
        state.score += 350;
        audio.gate();
        if (state.gateIndex >= GATES.length) {
          state.mission = 1;
          say('Route marked! Red flares below — drop a crate to each sled team.', 5);
        } else {
          say(`Gate ${state.gateIndex} threaded. Next ring ahead.`);
        }
      }
    }
  }
  state.target = currentTarget();
  void dt;
}

function handleEvents(events) {
  for (const e of events) {
    if (e.type === 'touchdown') {
      audio.thud();
      if (state.mission === 2 && e.strip) {
        state.score += 800;
        finish(true, 'Touchdown on the ice strip — skis hissing, aurora overhead. Everyone is safe tonight.');
      } else if (e.strip) {
        finish(false, 'You landed on the strip, but the job was not finished.');
      } else {
        finish(false, 'Down on the ice away from the strip. The rescue waits for another night.');
      }
    } else if (e.type === 'bounce') {
      audio.thud();
      say('Rough bounce off the snow — hull damaged. Gentler, wings level!', 4);
      if (e.hull <= 0) finish(false, 'The airframe gave up after one bounce too many.');
    } else if (e.type === 'crash') {
      audio.thud();
      say('Hard impact! The ski-plane is bent but still flying.', 4);
      if (e.hull <= 0) finish(false, 'Too much damage — the valley keeps the ski-plane tonight.');
    }
  }
}

const input = makeInput(canvas, (action) => {
  if (action === 'start' || (action === 'pointer' && mode === 'start')) {
    if (mode === 'start' || mode === 'done') startSortie();
  } else if (action === 'drop') {
    dropCrate();
  } else if (action === 'camera') {
    view = view === 'chase' ? 'cockpit' : 'chase';
    say(view === 'cockpit' ? 'Cockpit view — gauges lit.' : 'Chase view.', 1.8);
  } else if (action === 'pause') {
    if (mode === 'flying') mode = 'paused';
    else if (mode === 'paused') mode = 'flying';
  } else if (action === 'mute') {
    say(audio.toggleMute() ? 'Sound muted.' : 'Sound on.', 1.6);
  } else if (action === 'help') {
    if (mode === 'help') mode = helpReturn;
    else { helpReturn = mode; mode = 'help'; }
  } else if (action === 'pointer') {
    audio.start();
  }
});

// Screenshot staging: ?shot=cover|cockpit|drop|landed places the plane
// in a representative moment so the maker's screenshots are real renders
// of the game's own code.
const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  state.started = true;
  mode = 'flying';
  if (shot === 'cover') {
    plane = { ...makePlane(), x: -420, y: 300, z: -40, heading: 0.04, pitch: 0.05, bank: -0.34, speed: 54, throttle: 0.8 };
    state.elapsed = 42;
    say('Gate 1 of 4 — thread the aurora ring over the ridge.', 99);
  } else if (shot === 'cockpit') {
    view = 'cockpit';
    plane = { ...makePlane(), x: 14, y: 118, z: 1030, heading: -0.02, pitch: -0.07, bank: 0.08, speed: 44, throttle: 0.55 };
    state.mission = 2;
    state.gateIndex = 4;
    state.campsServed = [true, true];
    state.score = 2140;
    state.elapsed = 348;
    say('Ice strip ahead — line up with the amber lamps.', 99);
  } else if (shot === 'drop') {
    plane = { ...makePlane(), x: -850, y: 272, z: -30, heading: 0.82, pitch: -0.04, bank: 0.3, speed: 38, throttle: 0.5 };
    state.mission = 1;
    state.gateIndex = 4;
    state.cratesAboard = 2;
    state.elapsed = 210;
    state.crates.push({
      x: -712, y: 208, z: -158, vx: 8, vz: -9, vy: -6, landed: false, sway: 1.2,
    });
    say('Crate away — drifting down to Sled team A.', 99);
  } else if (shot === 'landed') {
    plane = { ...makePlane(), x: 0, y: 10.2, z: 700, heading: 0, pitch: 0.01, bank: 0, speed: 9, throttle: 0.1, grounded: true };
    state.mission = 2;
    state.gateIndex = 4;
    state.campsServed = [true, true];
    state.score = 2840;
    state.elapsed = 402;
    say('Touchdown on the ice strip — everyone is safe tonight.', 99);
  }
  state.target = currentTarget();
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const time = now / 1000;

  if (mode === 'flying' && !shot) {
    state.elapsed += dt;
    const controls = input.read();
    const events = stepPlane(plane, controls, dt, state.elapsed);
    handleEvents(events);
    stepCrates(dt, state.elapsed);
    stepMissions(dt);
    if (plane.stalled && state.elapsed - lastWarn > 1.1) {
      lastWarn = state.elapsed;
      audio.warn();
    }
    if (plane.fuel <= 0 && plane.y - groundHeight(plane.x, plane.z) < 26 && !plane.grounded) {
      // A dead-stick arrival is still a landing if it is gentle; the
      // ground-contact code decides. Nothing extra to do here.
    }
  } else if (mode === 'start') {
    // Attract mode: drift slowly over the lake so the title sits on a
    // living valley, aurora and all.
    plane.heading = Math.sin(time * 0.05) * 0.35;
    plane.x = Math.sin(time * 0.045) * 260;
    plane.z = 980 - (time * 14) % 500;
    plane.y = 265 + Math.sin(time * 0.3) * 12;
    plane.bank = Math.sin(time * 0.05 + 0.6) * 0.22;
    plane.propPhase += dt * 34;
    state.elapsed = time;
  }

  audio.update(plane, mode === 'flying');
  renderScene(ctx, plane, state, view, shot ? 1234.5 : time);
  if (mode !== 'start') drawHud(ctx, plane, state, shot ? state.elapsed : state.elapsed);
  if (mode === 'start') drawStart(ctx, state);
  if (mode === 'help') drawHelp(ctx);
  if (mode === 'paused') drawHelp(ctx);
  if (mode === 'done') drawDebrief(ctx, state);
}
requestAnimationFrame(frame);
