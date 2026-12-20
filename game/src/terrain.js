// The cove itself: an analytic heightfield of islands, a mainland ridge behind
// the strip, and a flattened apron around the runway. Everything is a pure
// function of (x, z), so physics, rendering and collision always agree.
import { WORLD } from './config.js';
import { clamp, hash2, lerp, mulberry32, smoothstep } from './random.js';

// Island peaks: centre, radius, height. The mail route threads between them.
const ISLANDS = [
  { x: -1150, z: -2600, r: 1250, h: 330 },
  { x: 1150, z: -2400, r: 1050, h: 250 },
  { x: -500, z: -4300, r: 1500, h: 470 },
  { x: 1500, z: -4600, r: 1300, h: 420 },
  { x: 2600, z: -1300, r: 900, h: 210 },
  { x: -2700, z: -1100, r: 1000, h: 240 },
  { x: 300, z: -6400, r: 1900, h: 560 },
  { x: -3400, z: -4200, r: 1400, h: 380 },
  { x: 3600, z: -4200, r: 1500, h: 400 },
  { x: -900, z: -900, r: 620, h: 95 }, // harbour headland west of the strip
  { x: 980, z: -650, r: 560, h: 80 }, // village hill east of the strip
];

function ridgeNoise(x, z) {
  // Layered directional sine ridges: cheap, smooth, deterministic relief.
  return (
    Math.sin(x * 0.0016 + z * 0.0009) * 26 +
    Math.sin(x * -0.0007 + z * 0.0021 + 1.7) * 20 +
    Math.sin((x + z) * 0.0042) * 7 +
    Math.sin(x * 0.011 - z * 0.006) * 2.4
  );
}

export function terrainHeight(x, z) {
  let h = -26; // seabed
  for (const isl of ISLANDS) {
    const dx = x - isl.x;
    const dz = z - isl.z;
    const d2 = (dx * dx + dz * dz) / (isl.r * isl.r);
    if (d2 < 4) h += isl.h * Math.exp(-d2 * 1.55);
  }
  // Mainland rising to the south (behind the runway) and far north backdrop.
  h += smoothstep(500, 3400, z) * 430;
  h += smoothstep(-6800, -9800, z) * 520;
  h += ridgeNoise(x, z) * smoothstep(-4, 60, h);
  // Flatten an apron around the runway so the strip sits on level ground.
  const rw = WORLD.runway;
  const dx = Math.abs(x - rw.x);
  const dz = Math.abs(z - rw.z);
  const flat = smoothstep(rw.width * 3.4, rw.width * 1.15, dx) *
    smoothstep(rw.length * 0.78, rw.length * 0.56, dz);
  h = lerp(h, rw.elevation, clamp(flat, 0, 1));
  // A beach shelf keeps the coast readable where land meets water.
  if (h > -3 && h < 5) h = lerp(h, 2.5, 0.35);
  return h;
}

export function isOnRunway(x, z) {
  const rw = WORLD.runway;
  return Math.abs(x - rw.x) <= rw.width / 2 && Math.abs(z - rw.z) <= rw.length / 2;
}

// Colour one terrain quad from its mean height, slope and a stable hash tint.
// Sun comes from the west-northwest, low: west faces glow, east faces cool.
export function terrainColor(x, z, h, slopeX, slopeZ) {
  const tint = 0.965 + hash2(Math.round(x / 110), Math.round(z / 110)) * 0.07;
  let r; let g; let b;
  if (h < -14) { r = 13; g = 74; b = 104; } // deep sea
  else if (h < -2) { r = 24; g = 112; b = 138; } // shallow sea
  else if (h < 4) { r = 46; g = 158; b = 164; } // reef turquoise
  else if (h < 11) { r = 232; g = 207; b = 150; } // sand
  else if (h < 70) { r = 96; g = 158; b = 76; } // meadow
  else if (h < 190) { r = 58; g = 112; b = 62; } // forest
  else if (h < 300) { r = 88; g = 108; b = 74; } // high pasture / scrub
  else if (h < 410) { r = 122; g = 112; b = 100; } // rock
  else { r = 240; g = 246; b = 248; } // snow
  const steep = clamp(Math.hypot(slopeX, slopeZ) * 1.6, 0, 1);
  if (h >= 11 && steep > 0.45) { // cliff faces read as bare rock
    const t = (steep - 0.45) * 1.4;
    r = lerp(r, 128, t); g = lerp(g, 116, t); b = lerp(b, 102, t);
  }
  const sun = clamp(0.82 - slopeX * 0.55 + slopeZ * 0.22, 0.55, 1.22);
  const k = tint * (h < 4 ? 1 : sun);
  return `rgb(${Math.round(clamp(r * k, 0, 255))},${Math.round(clamp(g * k, 0, 255))},${Math.round(clamp(b * k, 0, 255))})`;
}

// Seeded pines on forested slopes.
export const TREES = (() => {
  const rng = mulberry32(20261220);
  const trees = [];
  for (let i = 0; i < 5200 && trees.length < 1500; i += 1) {
    const x = (rng() - 0.5) * 11000;
    const z = -rng() * 8000 + 900;
    const h = terrainHeight(x, z);
    if (h > 16 && h < 260 && !isOnRunway(x, z)) {
      trees.push({ x, z, h, s: 0.75 + rng() * 0.8, tone: rng() });
    }
  }
  return trees;
})();

// Village houses clustered by the harbour and east of the strip, plus hangars.
export const HOUSES = (() => {
  const rng = mulberry32(77120);
  const houses = [];
  const clusters = [
    { x: 330, z: -520, n: 26, spread: 260 },
    { x: -430, z: -780, n: 18, spread: 200 },
    { x: 760, z: -1500, n: 14, spread: 220 },
  ];
  const roofs = ['#b5523c', '#8c4a3a', '#c96f4a', '#6e7f8c', '#a03d34'];
  const walls = ['#f2e4c8', '#e8d8b8', '#f6efe0', '#dcc7a4', '#efe0cc'];
  for (const c of clusters) {
    for (let i = 0; i < c.n; i += 1) {
      const x = c.x + (rng() - 0.5) * c.spread * 2;
      const z = c.z + (rng() - 0.5) * c.spread * 2;
      const h = terrainHeight(x, z);
      if (h > 5 && h < 90 && !isOnRunway(x, z)) {
        houses.push({
          x, z, h, w: 16 + rng() * 14, d: 13 + rng() * 10, ht: 9 + rng() * 7,
          roof: roofs[(rng() * roofs.length) | 0],
          wall: walls[(rng() * walls.length) | 0],
          lit: rng() > 0.35,
        });
      }
    }
  }
  return houses;
})();

// Drifting cloud billboards at cruising height, warm-lit from the west.
export const CLOUDS = (() => {
  const rng = mulberry32(4451);
  const clouds = [];
  for (let i = 0; i < 110; i += 1) {
    clouds.push({
      x: (rng() - 0.5) * 15000,
      y: 620 + rng() * 520,
      z: -rng() * 11000 + 1800,
      s: 130 + rng() * 260,
      puffs: 4 + ((rng() * 4) | 0),
      seed: rng() * 100,
    });
  }
  return clouds;
})();

// The lighthouse on the harbour point, west of the final approach.
export const LIGHTHOUSE = { x: -560, z: -1150 };
LIGHTHOUSE.h = terrainHeight(LIGHTHOUSE.x, LIGHTHOUSE.z);
