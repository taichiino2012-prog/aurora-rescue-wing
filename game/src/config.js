// Aurora Rescue Wing — shared constants for the night rescue sortie.
// One sortie, three jobs: thread the aurora gates, drop supply crates to
// two stranded sled teams, then land the ski-plane on the frozen lake.
// Fuel and hull carry across the whole flight, and the hot-spring thermals
// are the only free altitude in the valley.

export const WORLD = {
  // The frozen lake sits south of the peaks; the ice strip runs north-south.
  lake: { x: 0, z: 620, rx: 520, rz: 430 },
  runway: { x: 0, z: 620, length: 560, width: 46, heading: 0 },
  bounds: 2600,          // soft edge: the valley wind pushes you back
  ceiling: 780,          // metres; thin air above this caps the climb
};

export const PLANE = {
  cruise: 52,            // m/s the airframe settles near at full throttle
  stall: 24,             // below this the wing stops holding you up
  maxSpeed: 86,
  climbRate: 13,
  turnRate: 0.62,        // rad/s at full bank, scaled by speed
  fuelMinutes: 6.5,      // a whole sortie of fuel, if you are gentle
};

export const MISSIONS = [
  {
    id: 'gates',
    title: 'JOB 1 · AURORA GATES',
    brief: 'Thread the four aurora gates over the ridge to mark the route.',
  },
  {
    id: 'drops',
    title: 'JOB 2 · SUPPLY DROPS',
    brief: 'Slow down over each sled-team flare and drop a crate with SPACE.',
  },
  {
    id: 'landing',
    title: 'JOB 3 · ICE STRIP',
    brief: 'Line up with the lit ice strip, flare gently, and land on the skis.',
  },
];

// Aurora gates: an S-curve climbing over the north ridge.
export const GATES = [
  { x: -260, y: 300, z: -520, r: 42 },
  { x: 120, y: 360, z: -860, r: 42 },
  { x: 430, y: 330, z: -1180, r: 42 },
  { x: 60, y: 410, z: -1500, r: 46 },
];

// Stranded sled teams: red flares on the snow, waiting for crates.
export const CAMPS = [
  { x: -620, z: -240, name: 'Sled team A' },
  { x: 700, z: 60, name: 'Sled team B' },
];

// Hot springs: steam columns that lift a slow plane for free.
export const THERMALS = [
  { x: -420, z: 180, r: 95, lift: 7.5 },
  { x: 480, z: -420, r: 105, lift: 8.5 },
  { x: -140, z: -1080, r: 90, lift: 7 },
  { x: 820, z: 520, r: 95, lift: 7.5 },
];

export const PALETTE = {
  nightTop: '#04101f',
  nightMid: '#0a2340',
  horizon: '#1c3a57',
  auroraA: 'rgba(64,255,170,',
  auroraB: 'rgba(90,180,255,',
  auroraC: 'rgba(190,110,255,',
  snowHi: '#cfe2f4',
  snowMid: '#93b4d4',
  snowLow: '#5d81a6',
  rock: '#39495e',
  pine: '#122e26',
  ice: '#7fb6d4',
  iceDeep: '#4f86ac',
  rescueOrange: '#ff7a2f',
  rescueCream: '#fff3e0',
  flare: '#ff4b3e',
  lamp: '#ffd98a',
};
