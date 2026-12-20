// Kestrel Cove — Lantern Mail Run. Entry point: wires input, physics,
// mission, rendering, HUD and sound into one fixed-step game loop.
import { SoundBank } from './audio.js';
import { drawEnd, drawHelp, drawHud, drawPause, drawTitle } from './hud.js';
import { Input } from './input.js';
import { freshMission, stepMission } from './missions.js';
import { freshPlane, stepPlane } from './physics.js';
import { renderScene } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const ctx = canvas.getContext('2d');

const state = {
  plane: freshPlane(),
  mission: freshMission(),
  cameraMode: 'chase',
  particles: [],
};
const sound = new SoundBank();
let best = 0;
try {
  best = Number(localStorage.getItem('kestrel-cove-best') ?? 0) || 0;
} catch { best = 0; }
state.mission.best = best;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

function resetRun(startFlying) {
  const keepBest = state.mission.best;
  state.plane = freshPlane();
  state.mission = freshMission();
  state.mission.best = keepBest;
  state.particles.length = 0;
  state.mission.state = startFlying ? 'flying' : 'title';
  statusEl.textContent = startFlying
    ? 'On the runway. Full throttle with W, rotate at 70 knots.'
    : 'Kestrel Cove title screen.';
}

function announce(text) {
  statusEl.textContent = text;
}

const input = new Input(canvas, (action) => {
  sound.ensure();
  const m = state.mission;
  if (action === 'pointer' || action === 'confirm') {
    if (m.state === 'title') { resetRun(true); sound.click(); }
    else if (m.state === 'won' || m.state === 'lost') { resetRun(true); sound.click(); }
  } else if (action === 'pause') {
    if (m.state === 'flying') m.state = 'paused';
    else if (m.state === 'paused' || m.state === 'help') m.state = 'flying';
  } else if (action === 'help') {
    if (m.state === 'help') m.state = 'flying';
    else if (m.state === 'flying' || m.state === 'paused' || m.state === 'title') {
      state.returnTo = m.state === 'title' ? 'title' : 'flying';
      m.state = 'help';
    }
  } else if (action === 'camera') {
    state.cameraMode = state.cameraMode === 'chase' ? 'cockpit' : 'chase';
    announce(state.cameraMode === 'cockpit' ? 'Cockpit camera.' : 'Chase camera.');
  } else if (action === 'mute') {
    announce(sound.toggleMute() ? 'Sound muted.' : 'Sound on.');
  } else if (action === 'restart') {
    resetRun(true);
    sound.click();
  }
});

// Help returns to wherever it was opened from.
const baseOnAction = input.onAction;
input.onAction = (action) => {
  if ((action === 'help' || action === 'pause') && state.mission.state === 'help'
    && state.returnTo === 'title') {
    state.mission.state = 'title';
    return;
  }
  baseOnAction(action);
};

function emitParticles(dt) {
  const p = state.plane;
  if (!p.onGround && p.speed > 40) {
    const backX = -Math.sin(p.heading);
    const backZ = Math.cos(p.heading);
    const rightX = Math.cos(p.heading);
    const rightZ = Math.sin(p.heading);
    for (const side of [-1, 1]) {
      state.particles.push({
        x: p.x + backX * 12 + rightX * side * 11,
        y: p.y - 1,
        z: p.z + backZ * 12 + rightZ * side * 11,
        size: 2.4, alpha: 0.3, life: 1.6,
      });
    }
  }
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const pt = state.particles[i];
    pt.life = (pt.life ?? 1.6) - dt;
    pt.size += dt * 5;
    pt.alpha = Math.max(0, 0.3 * (pt.life / 1.6));
    pt.y -= dt * 2;
    if (pt.life <= 0) state.particles.splice(i, 1);
  }
  if (state.particles.length > 420) {
    state.particles.splice(0, state.particles.length - 420);
  }
}

let stallBeepAt = 0;
function step(dt, now) {
  const m = state.mission;
  if (m.state !== 'flying') {
    sound.setEngine(0, 0, false);
    return;
  }
  const ctl = input.controls();
  const touchdown = stepPlane(state.plane, ctl, dt);
  if (touchdown && touchdown.speed > 4) sound.thump(touchdown.sink > 5);
  const event = stepMission(m, state.plane, touchdown, dt, now);
  if (event === 'ring') {
    sound.ring();
    announce(m.message);
  } else if (event === 'won') {
    sound.win();
    announce(`Mail delivered. Score ${m.score}.`);
    try { localStorage.setItem('kestrel-cove-best', String(m.best)); } catch { /* private mode */ }
  } else if (event === 'lost') {
    sound.lose();
    announce(m.endReason);
  } else if (event === 'hard') {
    sound.thump(true);
  }
  if (state.plane.stalled && now > stallBeepAt) {
    sound.stall();
    stallBeepAt = now + 0.8;
  }
  emitParticles(dt);
  sound.setEngine(state.plane.throttle, state.plane.speed, true);
}

function draw(now) {
  const w = canvas.width;
  const h = canvas.height;
  const cam = renderScene(ctx, w, h, state, now);
  drawHud(ctx, w, h, state, cam, now);
  const m = state.mission;
  if (m.state === 'title') drawTitle(ctx, w, h, m.best);
  else if (m.state === 'paused') drawPause(ctx, w, h);
  else if (m.state === 'help') drawHelp(ctx, w, h);
  else if (m.state === 'won' || m.state === 'lost') drawEnd(ctx, w, h, m);
}

// Screenshot mode: stage one deterministic scene and hold it.
const params = new URLSearchParams(window.location.search);
if (params.has('shot')) {
  stageShot(params.get('shot'), state);
  const fixedNow = 12.34;
  const render = () => draw(fixedNow);
  render();
  window.addEventListener('resize', render);
} else {
  // Title backdrop: the plane parked on the strip, world alive behind panel.
  state.plane.throttle = 0.12;
  let last = performance.now() / 1000;
  let accumulator = 0;
  const STEP = 1 / 120;
  function frame() {
    const now = performance.now() / 1000;
    accumulator += Math.min(0.1, now - last);
    last = now;
    while (accumulator >= STEP) {
      step(STEP, now);
      accumulator -= STEP;
    }
    draw(now);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
