// Skyline Run — flight game for make.fun best-flight-game-20261126-0057 (kyleweb3 entry).
// Vanilla JS, no libraries, no network. World units are metres-ish; 1 unit ~ 3 m.
export const WORLD = { CELL: 40, N: 200, HALF: 4000 };

export const RUNWAY = { x: 0, z0: -200, z1: 620, width: 64, h: 30 };

// Rings along the course (x, z, height above ground, radius). The plane takes off
// from the runway heading +Z and weaves through them in order.
export const RINGS = [
  { x: 0, z: 1000, agl: 115, r: 55 },
  { x: 550, z: 1750, agl: 115, r: 55 },
  { x: -650, z: 2500, agl: 115, r: 55 },
  { x: 350, z: 3150, agl: 115, r: 55 },
  { x: -350, z: 3650, agl: 120, r: 50 },
  { x: 0, z: 3950, agl: 130, r: 60 },
];

export const PLANE = {
  startX: 0,
  startZ: 0,
  startY: RUNWAY.h + 2,
  maxSpeed: 280, // units / s at full throttle
  minSpeed: 60,
  cruiseThrottle: 0.7,
  pitchMax: 0.42, // rad
  rollMax: 1.05, // rad
  turnRate: 0.62, // rad / s at full bank
};

export const VIEW_DIST = 1500;
export const FOV_DEG = 70;
