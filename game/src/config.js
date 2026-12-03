// Cinder Coast — tuning and content tables.
// All units are metres, seconds and kilograms unless a name says otherwise.

export const WORLD = {
  trackHalfWidth: 7.4,
  shoulderWidth: 2.2,
  wallOffset: 2.6,          // from the road edge: where the barrier stops a car
  roadSegments: 1500,       // samples around the lap
  laps: 3,
  rivals: 5,
  gravity: 9.81,
};

// Player-selectable cars. handling scales steering response, grip scales cornering.
export const CAR_CATALOG = [
  {
    id: 'comet', name: 'VX-9 COMET', klass: 'SUPERCAR', colour: 0xf26a10, accent: 0x14171b,
    topSpeed: 88, accel: 14.2, brake: 26, grip: 1.10, handling: 0.94, mass: 1430,
    length: 4.46, width: 1.96, height: 1.08, roof: 0.42, spoiler: 'wing', stats: [0.94, 0.86, 0.80],
    blurb: 'Mid-engine precision. Rewards a late brake and an early throttle.',
  },
  {
    id: 'grizzly', name: 'GRIZZLY RS', klass: 'MUSCLE', colour: 0x1f6fd0, accent: 0x0e1116,
    topSpeed: 82, accel: 12.4, brake: 22, grip: 0.97, handling: 0.86, mass: 1740,
    length: 4.86, width: 2.02, height: 1.34, roof: 0.52, spoiler: 'lip', stats: [0.82, 0.74, 0.94],
    blurb: 'Big torque, big weight. Lean on it, and it leans back.',
  },
  {
    id: 'kite', name: 'KITE R', klass: 'RALLY', colour: 0x12a876, accent: 0x0e1116,
    topSpeed: 80, accel: 13.6, brake: 24, grip: 1.04, handling: 1.08, mass: 1320,
    length: 4.18, width: 1.88, height: 1.30, roof: 0.50, spoiler: 'roofwing', stats: [0.86, 0.90, 0.76],
    blurb: 'Short wheelbase, huge grip. The loose stuff doesn\'t slow it down.',
  },
];

export const RIVAL_LIVERIES = [
  { name: 'HALVORSEN', colour: 0xe8e9ec, accent: 0xcf2b23 },
  { name: 'MERCER', colour: 0x1db9c9, accent: 0x0d1116 },
  { name: 'OKONKWO', colour: 0xf0c419, accent: 0x161a1f },
  { name: 'VOSS', colour: 0xb4322f, accent: 0xf2f2f2 },
  { name: 'TANAKA', colour: 0x6d5bd0, accent: 0x0e1116 },
  { name: 'DRAKE', colour: 0x3f4a57, accent: 0xff7a18 },
];

export const SURFACE = {
  asphalt: { grip: 1.0, drag: 0.0, rumble: 0 },
  kerb: { grip: 0.94, drag: 0.04, rumble: 1 },
  grass: { grip: 0.58, drag: 0.55, rumble: 0.4 },
  gravel: { grip: 0.64, drag: 0.34, rumble: 0.7 },
};

export const PHYSICS = {
  drag: 0.00072,          // quadratic air drag per m/s^2
  roll: 0.22,             // rolling resistance m/s^2
  lateralGrip: 9.4,       // how fast lateral speed is scrubbed, m/s^2 at full grip
  handbrakeGrip: 0.24,    // multiplier while the handbrake is held
  steerRate: 3.4,         // steering input smoothing
  maxSteer: 0.52,         // radians at the road wheels
  wheelbase: 2.72,
  speedSteer: 0.85,       // how quickly steering authority falls with speed
  bodyRadius: 1.24,
  wallBounce: 0.32,
};

export const DAMAGE = {
  max: 100,
  // damage from an impact speed (m/s) scaled by the other car's mass
  impactScale: 2.35,
  scrapeScale: 0.55,
  detachAt: 26,           // panel health lost before a panel comes off
  wheelDetachAt: 62,
  wreckAt: 100,
  performanceLoss: 0.55,  // fraction of power lost at 100 damage
  smokeAt: 42,
  fireAt: 88,
};

export const START = { x: 0, z: 55 }; // the finish line sits on the long straight

export const LIVERIES = [
  { id: 'ember', name: 'EMBER', paint: 0xff7a18, accent: 0x15181d },
  { id: 'glacier', name: 'GLACIER', paint: 0xdfe7ee, accent: 0x1b232c },
  { id: 'midnight', name: 'MIDNIGHT', paint: 0x22324f, accent: 0xffb23f },
];

export const TRACK = {
  name: 'CINDER COAST',
  subtitle: 'COASTAL CLASH',
  lengthLabel: '2.1 KM',
  // A closed coastal loop: long start straight, climbing right-hand complex,
  // a crest, a lighthouse hairpin, then the downhill run home.
  points: [
    [0, -120, 0], [0, 20, 0], [0, 150, 1],
    [34, 214, 5], [108, 240, 12], [170, 210, 20],
    [186, 140, 26], [150, 76, 23], [186, 16, 17],
    [256, -8, 12], [320, -54, 8], [346, 10, 9],
    [330, 76, 12], [270, 106, 15], [206, 86, 12],
    [156, 36, 8], [110, -24, 4], [70, -84, 1], [34, -140, 0],
  ],
};
