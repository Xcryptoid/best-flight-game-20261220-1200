// Deterministic screenshot scenes behind ?shot=cover|cockpit|coast|landing.
// Each stages the real plane, mission and particles mid-flight and renders
// the ordinary scene — no compositing, the same frame every time.
import { rad } from './random.js';

const SCENES = {
  // Cover: banking over the harbour toward the first gold ring, strip below.
  cover: {
    cameraMode: 'chase', ringIndex: 0, score: 0, timeLeft: 342,
    plane: { x: 130, y: 300, z: -660, heading: rad(-13), pitch: rad(2), roll: rad(-19),
      speed: 59, throttle: 0.82, fuel: 398, hull: 100 },
    message: '',
  },
  // Cockpit: six lit gauges, nose toward Lantern Peak ring.
  cockpit: {
    cameraMode: 'cockpit', ringIndex: 4, score: 3420, timeLeft: 238,
    plane: { x: 1180, y: 530, z: -4340, heading: rad(139), pitch: rad(2), roll: rad(11),
      speed: 63, throttle: 0.78, fuel: 286, hull: 96 },
    message: 'Gull Rock delivered  +880',
  },
  // Coast: banking over the ferry crossing, village and strip far ahead.
  coast: {
    cameraMode: 'chase', ringIndex: 5, score: 4310, timeLeft: 207,
    plane: { x: 2020, y: 455, z: -3080, heading: rad(168), pitch: rad(1), roll: rad(18),
      speed: 66, throttle: 0.86, fuel: 331, hull: 100 },
    message: '',
  },
  // Landing: all rings done, lined up on the strip with edge lights lit.
  landing: {
    cameraMode: 'chase', ringIndex: 8, score: 6480, timeLeft: 118,
    plane: { x: 285, y: 128, z: 1010, heading: rad(-13), pitch: rad(-4), roll: rad(-6),
      speed: 39, throttle: 0.28, fuel: 142, hull: 92 },
    message: 'All mail delivered — bring her home to the strip',
  },
};

export function stageShot(name, state) {
  const scene = SCENES[name] ?? SCENES.cover;
  Object.assign(state.plane, scene.plane, {
    onGround: false, verticalSpeed: scene.plane.pitch * scene.plane.speed,
    propAngle: 0.7, shake: 0, stalled: false, gearDown: true,
    altitudeAgl: scene.plane.y - 10,
  });
  Object.assign(state.mission, {
    state: 'flying', ringIndex: scene.ringIndex, score: scene.score,
    timeLeft: scene.timeLeft, elapsed: 360 - scene.timeLeft,
    message: scene.message, messageUntil: 1e9, best: 0,
  });
  state.cameraMode = scene.cameraMode;
  // A short vapour trail curling off each wingtip.
  state.particles.length = 0;
  const p = state.plane;
  const backX = -Math.sin(p.heading);
  const backZ = Math.cos(p.heading);
  const rightX = Math.cos(p.heading);
  const rightZ = Math.sin(p.heading);
  for (let i = 0; i < 26; i += 1) {
    const t = i / 26;
    for (const side of [-1, 1]) {
      state.particles.push({
        x: p.x + backX * (14 + t * 150) + rightX * side * (11 - t * 3),
        y: p.y - 1 - t * 9 + Math.sin(t * 9 + side) * 1.6,
        z: p.z + backZ * (14 + t * 150) + rightZ * side * (11 - t * 3),
        size: 1.3 + t * 3.4,
        alpha: 0.13 * (1 - t),
      });
    }
  }
  return state;
}
