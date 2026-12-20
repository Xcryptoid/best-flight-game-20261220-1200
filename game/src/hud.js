// Instruments and overlays: compass tape, speed/altitude tapes, mission card,
// target marker, and — in cockpit view — a lit six-pack of round gauges.
import { GAME_SUBTITLE, GAME_TITLE, KEYS_HELP, PALETTE, RINGS } from './config.js';
import { clamp, deg } from './random.js';
import { nextRing, ringDistance } from './missions.js';
import { project } from './render.js';

const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

function panel(ctx, x, y, w, h, radius = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,240,205,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = PALETTE.hud, align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

function drawCompass(ctx, w, plane) {
  const cw = Math.min(w * 0.44, 520);
  const x0 = w / 2 - cw / 2;
  panel(ctx, x0, 14, cw, 40, 10);
  const headingDeg = ((deg(plane.heading) % 360) + 360) % 360;
  const pxPerDeg = cw / 110;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x0 + 4, 16, cw - 8, 36, 8);
  ctx.clip();
  for (let d = -70; d <= 70; d += 5) {
    const bearing = Math.round((headingDeg + d) / 5) * 5;
    const offset = ((bearing - headingDeg + 540) % 360) - 180;
    const x = w / 2 + offset * pxPerDeg;
    const norm = ((bearing % 360) + 360) % 360;
    if (norm % 45 === 0) {
      text(ctx, CARDINALS[norm / 45], x, 34, 17, norm === 0 ? PALETTE.gold : '#eafff4', 'center', 800);
    } else if (norm % 30 === 0) {
      text(ctx, String(norm / 10).padStart(2, '0'), x, 36, 11, 'rgba(220,255,240,0.75)', 'center');
    } else {
      ctx.fillStyle = 'rgba(220,255,240,0.5)';
      ctx.fillRect(x - 0.75, 42, 1.5, 7);
    }
  }
  ctx.restore();
  // Lubber line and digital heading.
  ctx.beginPath();
  ctx.moveTo(w / 2 - 7, 14);
  ctx.lineTo(w / 2 + 7, 14);
  ctx.lineTo(w / 2, 24);
  ctx.closePath();
  ctx.fillStyle = PALETTE.gold;
  ctx.fill();
  text(ctx, `${String(Math.round(headingDeg)).padStart(3, '0')}°`, w / 2, 66, 15, '#eafff4', 'center', 800);
}

function drawTape(ctx, x, y, h, value, step, label, unit, color) {
  const wdt = 74;
  panel(ctx, x, y, wdt, h, 10);
  const pxPerUnit = h / (step * 6);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 3, wdt - 6, h - 6, 8);
  ctx.clip();
  const base = Math.round(value / step) * step;
  for (let v = base - step * 4; v <= base + step * 4; v += step) {
    if (v < 0) continue;
    const ty = y + h / 2 - (v - value) * pxPerUnit;
    ctx.fillStyle = 'rgba(220,255,240,0.55)';
    ctx.fillRect(x + wdt - 16, ty - 0.75, 10, 1.5);
    if (Math.abs(v - value) > step * 0.62) text(ctx, String(v), x + wdt - 22, ty, 13, 'rgba(234,255,244,0.9)', 'right');
  }
  ctx.restore();
  // Current value flag.
  ctx.beginPath();
  ctx.roundRect(x + 6, y + h / 2 - 17, wdt - 12, 34, 7);
  ctx.fillStyle = 'rgba(8,44,40,0.92)';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  text(ctx, String(Math.round(value)), x + wdt / 2, y + h / 2 - 2, 21, '#ffffff', 'center', 800);
  text(ctx, unit, x + wdt / 2, y + h / 2 + 26, 10, color, 'center', 700);
  text(ctx, label, x + wdt / 2, y - 14, 12, 'rgba(234,255,244,0.85)', 'center', 800);
}

function bar(ctx, x, y, w, frac, color, label, valueText) {
  text(ctx, label, x, y, 11, 'rgba(234,255,244,0.8)', 'left', 700);
  text(ctx, valueText, x + w, y, 11, '#ffffff', 'right', 700);
  ctx.beginPath();
  ctx.roundRect(x, y + 9, w, 8, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(x, y + 9, Math.max(4, w * clamp(frac, 0, 1)), 8, 4);
  ctx.fillStyle = color;
  ctx.fill();
}

function drawMissionCard(ctx, w, h, state, top = false) {
  const { plane, mission } = state;
  const cw = 252;
  const ch = 168;
  const x = 18;
  const y = top ? 92 : h - ch - 18;
  panel(ctx, x, y, cw, ch, 14);
  const ring = nextRing(mission);
  text(ctx, 'LANTERN MAIL RUN', x + 16, y + 22, 12, PALETTE.gold, 'left', 800);
  text(ctx, ring ? `Ring ${mission.ringIndex + 1} of ${RINGS.length} — ${ring.name}` : 'Return to the strip',
    x + 16, y + 46, 15, '#ffffff', 'left', 700);
  const dist = ringDistance(mission, plane);
  text(ctx, `${(dist / 1000).toFixed(2)} km   Score ${mission.score}`,
    x + 16, y + 68, 13, PALETTE.hud, 'left', 600);
  // Ring progress pips.
  for (let i = 0; i < RINGS.length; i += 1) {
    ctx.beginPath();
    ctx.arc(x + 22 + i * 27, y + 90, 8, 0, Math.PI * 2);
    ctx.fillStyle = i < mission.ringIndex ? PALETTE.gold
      : i === mission.ringIndex ? 'rgba(255,201,77,0.35)' : 'rgba(255,255,255,0.14)';
    ctx.fill();
    ctx.strokeStyle = i === mission.ringIndex ? PALETTE.gold : 'rgba(255,255,255,0.3)';
    ctx.stroke();
  }
  const mins = Math.max(0, Math.floor(mission.timeLeft / 60));
  const secs = Math.max(0, Math.floor(mission.timeLeft % 60));
  bar(ctx, x + 16, y + 112, cw - 32, mission.timeLeft / 360,
    mission.timeLeft < 60 ? PALETTE.danger : PALETTE.teal, 'DAYLIGHT',
    `${mins}:${String(secs).padStart(2, '0')}`);
  bar(ctx, x + 16, y + 140, (cw - 44) / 2, plane.fuel / 420,
    plane.fuel < 70 ? PALETTE.danger : '#ffb340', 'FUEL', `${Math.round(plane.fuel)}s`);
  bar(ctx, x + 28 + (cw - 44) / 2, y + 140, (cw - 44) / 2, plane.hull / 100,
    plane.hull < 40 ? PALETTE.danger : '#7ee787', 'HULL', `${Math.round(plane.hull)}%`);
  void w;
}

function drawThrottle(ctx, w, h, plane) {
  const x = w - 118;
  const y = h - 196;
  panel(ctx, x, y, 100, 178, 14);
  text(ctx, 'THROTTLE', x + 50, y + 20, 11, 'rgba(234,255,244,0.8)', 'center', 800);
  const trackH = 104;
  ctx.beginPath();
  ctx.roundRect(x + 40, y + 36, 20, trackH, 9);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fill();
  const fillH = trackH * plane.throttle;
  const grad = ctx.createLinearGradient(0, y + 36 + trackH, 0, y + 36);
  grad.addColorStop(0, '#37e0c8');
  grad.addColorStop(0.75, '#ffc94d');
  grad.addColorStop(1, '#ff7a4d');
  ctx.beginPath();
  ctx.roundRect(x + 40, y + 36 + trackH - fillH, 20, Math.max(6, fillH), 9);
  ctx.fillStyle = grad;
  ctx.fill();
  text(ctx, `${Math.round(plane.throttle * 100)}%`, x + 50, y + 158, 17, '#ffffff', 'center', 800);
  const vsi = plane.verticalSpeed * 196.85; // ft/min
  text(ctx, `${vsi >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(vsi))} fpm`,
    x + 50, y + 178 - 8, 11, vsi < -700 ? PALETTE.danger : PALETTE.hud, 'center', 700);
}

function drawTargetMarker(ctx, w, h, state, cam, now) {
  const ring = nextRing(state.mission);
  const target = ring ?? { x: 0, y: 60, z: -200 };
  const p = project(cam, target.x, target.y, target.z);
  let mx;
  let my;
  let onScreen = false;
  if (p && p.x > 30 && p.x < w - 30 && p.y > 70 && p.y < h - 30) {
    mx = p.x; my = p.y; onScreen = true;
  } else {
    // Edge-of-screen direction cue.
    const dx = target.x - state.plane.x;
    const dz = target.z - state.plane.z;
    const bearing = Math.atan2(dx, -dz);
    let rel = bearing - state.plane.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    mx = clamp(w / 2 + Math.sin(rel) * w * 0.42, 56, w - 56);
    my = clamp(h * 0.42 - Math.cos(rel) * h * 0.2, 96, h - 120);
  }
  const pulse = 1 + Math.sin(now * 5) * 0.12;
  const s = 17 * pulse;
  ctx.save();
  ctx.translate(mx, my);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 3;
  ctx.shadowColor = '#ffb340';
  ctx.shadowBlur = 12;
  ctx.strokeRect(-s / 2, -s / 2, s, s);
  ctx.restore();
  if (onScreen) {
    const dist = ringDistance(state.mission, state.plane);
    text(ctx, `${(dist / 1000).toFixed(1)} km`, mx, my + 30, 13, '#ffe9b0', 'center', 800);
  }
}

// One round gauge with ticks, needle and a lit glass highlight.
function gauge(ctx, cx, cy, r, frac, label, value, accent = '#ffc94d') {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#10181d';
  ctx.fill();
  ctx.strokeStyle = '#3d4a52';
  ctx.lineWidth = r * 0.09;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.88, 0, Math.PI * 2);
  ctx.fillStyle = '#18242c';
  ctx.fill();
  for (let i = 0; i <= 10; i += 1) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    const inner = i % 5 === 0 ? 0.68 : 0.76;
    ctx.strokeStyle = i >= 9 ? PALETTE.danger : 'rgba(240,255,248,0.85)';
    ctx.lineWidth = Math.max(1, r * 0.045);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * inner, cy + Math.sin(a) * r * inner);
    ctx.lineTo(cx + Math.cos(a) * r * 0.84, cy + Math.sin(a) * r * 0.84);
    ctx.stroke();
  }
  const na = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = accent;
  ctx.lineWidth = Math.max(2, r * 0.07);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(na) * r * 0.18, cy - Math.sin(na) * r * 0.18);
  ctx.lineTo(cx + Math.cos(na) * r * 0.72, cy + Math.sin(na) * r * 0.72);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.13, 0, Math.PI * 2);
  ctx.fillStyle = '#e8e2d2';
  ctx.fill();
  text(ctx, label, cx, cy + r * 0.52, Math.max(9, r * 0.24), 'rgba(220,255,240,0.8)', 'center', 800);
  text(ctx, value, cx, cy - r * 0.42, Math.max(10, r * 0.3), '#ffffff', 'center', 800);
  // Glass sheen.
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.34, cy - r * 0.48, r * 0.42, r * 0.2, -0.6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.fill();
}

function drawCockpitPanel(ctx, w, h, state) {
  const { plane } = state;
  const panelY = h * 0.735;
  const grad = ctx.createLinearGradient(0, panelY, 0, h);
  grad.addColorStop(0, '#22313a');
  grad.addColorStop(0.12, '#16222a');
  grad.addColorStop(1, '#0c1419');
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, panelY + h * 0.05);
  ctx.quadraticCurveTo(w / 2, panelY - h * 0.045, w, panelY + h * 0.05);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,130,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, panelY + h * 0.05);
  ctx.quadraticCurveTo(w / 2, panelY - h * 0.045, w, panelY + h * 0.05);
  ctx.stroke();
  const r = Math.min(w, h) * 0.072;
  const cy = panelY + h * 0.135;
  const xs = [0.16, 0.305, 0.45, 0.595, 0.74, 0.875].map((f) => w * f);
  const knots = plane.speed * 1.94384;
  const feet = plane.y * 3.28084;
  gauge(ctx, xs[0], cy, r, knots / 200, 'KNOTS', String(Math.round(knots)), '#7ee7ff');
  // Attitude ball in the second slot.
  const ax = xs[1];
  ctx.save();
  ctx.beginPath();
  ctx.arc(ax, cy, r * 0.92, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(ax, cy);
  ctx.rotate(plane.roll);
  const pitchPx = plane.pitch * r * 1.5;
  ctx.fillStyle = '#3d7ea6';
  ctx.fillRect(-r * 1.4, -r * 1.4 + pitchPx, r * 2.8, r * 1.4);
  ctx.fillStyle = '#7a5a38';
  ctx.fillRect(-r * 1.4, pitchPx, r * 2.8, r * 1.4);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-r * 1.4, pitchPx - 1.2, r * 2.8, 2.4);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(ax, cy, r * 0.92, 0, Math.PI * 2);
  ctx.strokeStyle = '#3d4a52';
  ctx.lineWidth = r * 0.09;
  ctx.stroke();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = Math.max(2, r * 0.07);
  ctx.beginPath();
  ctx.moveTo(ax - r * 0.55, cy);
  ctx.lineTo(ax - r * 0.16, cy);
  ctx.lineTo(ax, cy + r * 0.14);
  ctx.lineTo(ax + r * 0.16, cy);
  ctx.lineTo(ax + r * 0.55, cy);
  ctx.stroke();
  text(ctx, 'ATTITUDE', ax, cy + r * 0.62, Math.max(9, r * 0.22), 'rgba(220,255,240,0.85)', 'center', 800);
  gauge(ctx, xs[2], cy, r, (feet % 1000) / 1000, 'ALT FT', String(Math.round(feet)), '#bff3d8');
  const headingDeg = ((deg(plane.heading) % 360) + 360) % 360;
  gauge(ctx, xs[3], cy, r, headingDeg / 360, 'HEADING', `${String(Math.round(headingDeg)).padStart(3, '0')}°`, '#ffc94d');
  gauge(ctx, xs[4], cy, r, 0.5 + clamp(plane.verticalSpeed / 16, -0.5, 0.5), 'VSI', `${plane.verticalSpeed >= 0 ? '+' : ''}${Math.round(plane.verticalSpeed * 196.85)}`, '#ff9d7a');
  gauge(ctx, xs[5], cy, r, plane.fuel / 420, 'FUEL', `${Math.round(plane.fuel)}s`,
    plane.fuel < 70 ? PALETTE.danger : '#ffb340');
  // Annunciator lamps.
  const lamps = [
    ['STALL', plane.stalled, PALETTE.danger],
    ['GEAR', plane.gearDown, '#7ee787'],
    ['MAIL', state.mission.ringIndex < RINGS.length, PALETTE.gold],
  ];
  lamps.forEach(([label, on, color], i) => {
    const lx = w * 0.5 + (i - 1) * w * 0.085;
    const ly = panelY + h * 0.028;
    ctx.beginPath();
    ctx.roundRect(lx - 34, ly - 11, 68, 22, 6);
    ctx.fillStyle = on ? color : 'rgba(255,255,255,0.08)';
    ctx.globalAlpha = on ? 0.92 : 1;
    ctx.fill();
    ctx.globalAlpha = 1;
    text(ctx, label, lx, ly + 0.5, 11, on ? '#14202a' : 'rgba(220,255,240,0.4)', 'center', 800);
  });
}

export function drawHud(ctx, w, h, state, cam, now) {
  const { plane, mission, cameraMode } = state;
  drawCompass(ctx, w, plane);
  if (cameraMode === 'chase') {
    const tapeH = Math.min(h * 0.42, 330);
    drawTape(ctx, 18, h * 0.3, tapeH, plane.speed * 1.94384, 20, 'SPEED', 'KNOTS', '#7ee7ff');
    drawTape(ctx, w - 92, h * 0.3, tapeH, plane.y * 3.28084, 200, 'ALTITUDE', 'FEET', '#bff3d8');
    drawThrottle(ctx, w, h, plane);
  } else {
    drawCockpitPanel(ctx, w, h, state);
  }
  drawMissionCard(ctx, w, h, state, cameraMode === 'cockpit');
  if (mission.state === 'flying' || mission.state === 'title') {
    drawTargetMarker(ctx, w, h, state, cam, now);
  }
  // Centre flight-path marker.
  ctx.strokeStyle = 'rgba(191,243,216,0.85)';
  ctx.lineWidth = 2;
  const fx = w / 2;
  const fy = h * 0.46;
  ctx.beginPath();
  ctx.arc(fx, fy, 9, 0, Math.PI * 2);
  ctx.moveTo(fx - 22, fy);
  ctx.lineTo(fx - 11, fy);
  ctx.moveTo(fx + 11, fy);
  ctx.lineTo(fx + 22, fy);
  ctx.moveTo(fx, fy - 9);
  ctx.lineTo(fx, fy - 17);
  ctx.stroke();
  if (plane.stalled && mission.state === 'flying' && (now % 0.7) < 0.45) {
    text(ctx, 'STALL — NOSE DOWN, ADD POWER', w / 2, h * 0.3, 26, PALETTE.danger, 'center', 900);
  }
  if (mission.message && now < mission.messageUntil) {
    const tw = ctx.measureText(mission.message).width;
    panel(ctx, w / 2 - Math.max(230, tw / 2 + 60), h * 0.16, Math.max(460, tw + 120), 46, 23);
    text(ctx, mission.message, w / 2, h * 0.16 + 23, 19, '#ffe9b0', 'center', 800);
  }
  if (plane.onGround && mission.state === 'flying' && plane.speed < 30) {
    text(ctx, 'W — full throttle · rotate at 70 kt with ↑ · follow the gold ring',
      w / 2, h - 34, 16, 'rgba(255,255,255,0.92)', 'center', 700);
  }
}

function overlayPanel(ctx, w, h, pw, ph) {
  ctx.fillStyle = 'rgba(8,22,30,0.42)';
  ctx.fillRect(0, 0, w, h);
  const x = w / 2 - pw / 2;
  const y = h / 2 - ph / 2;
  ctx.beginPath();
  ctx.roundRect(x, y, pw, ph, 20);
  const grad = ctx.createLinearGradient(x, y, x, y + ph);
  grad.addColorStop(0, 'rgba(16,44,54,0.94)');
  grad.addColorStop(1, 'rgba(10,30,40,0.94)');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,201,77,0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  return { x, y };
}

export function drawTitle(ctx, w, h, best) {
  const { x, y } = overlayPanel(ctx, w, h, Math.min(w * 0.62, 640), Math.min(h * 0.66, 430));
  const cx = w / 2;
  text(ctx, '✦  LANTERN MAIL  ✦', cx, y + 52, 15, PALETTE.teal, 'center', 800);
  text(ctx, GAME_TITLE, cx, y + 104, 58, '#fff6e0', 'center', 900);
  text(ctx, GAME_SUBTITLE, cx, y + 146, 24, PALETTE.gold, 'center', 700);
  text(ctx, 'Thread eight lantern rings over the cove, then land her home',
    cx, y + 190, 16, 'rgba(234,255,244,0.9)', 'center', 600);
  text(ctx, 'before the daylight and the fuel run out.', cx, y + 214, 16,
    'rgba(234,255,244,0.9)', 'center', 600);
  // Start button.
  const bw = 240;
  const bh = 54;
  ctx.beginPath();
  ctx.roundRect(cx - bw / 2, y + 244, bw, bh, 27);
  const grad = ctx.createLinearGradient(cx - bw / 2, 0, cx + bw / 2, 0);
  grad.addColorStop(0, '#e8a33d');
  grad.addColorStop(1, '#ffc94d');
  ctx.fillStyle = grad;
  ctx.fill();
  text(ctx, '▶  TAKE OFF', cx, y + 244 + bh / 2, 21, '#2a1c08', 'center', 900);
  text(ctx, 'Enter or click · W throttle · arrows / mouse fly · C camera · H help',
    cx, y + 336, 14, 'rgba(234,255,244,0.8)', 'center', 600);
  if (best > 0) text(ctx, `Best run ${best}`, cx, y + 366, 14, PALETTE.gold, 'center', 700);
  void x;
}

export function drawPause(ctx, w, h) {
  const { y } = overlayPanel(ctx, w, h, 420, 240);
  text(ctx, 'PAUSED', w / 2, y + 64, 40, '#fff6e0', 'center', 900);
  text(ctx, 'P or Esc to resume · R to restart', w / 2, y + 122, 16, PALETTE.hud, 'center', 600);
  text(ctx, 'H for the full control list', w / 2, y + 152, 16, PALETTE.hud, 'center', 600);
}

export function drawHelp(ctx, w, h) {
  const ph = Math.min(h * 0.82, 560);
  const { x, y } = overlayPanel(ctx, w, h, Math.min(w * 0.6, 600), ph);
  text(ctx, 'HOW TO FLY', w / 2, y + 48, 32, '#fff6e0', 'center', 900);
  text(ctx, 'Take off north, thread the gold ring, follow the marker through all eight,',
    w / 2, y + 88, 15, PALETTE.hud, 'center', 600);
  text(ctx, 'then land gently back on the strip. Centre hits score most.',
    w / 2, y + 112, 15, PALETTE.hud, 'center', 600);
  KEYS_HELP.forEach(([key, action], i) => {
    const ly = y + 152 + i * 34;
    text(ctx, key, x + 70, ly, 15, PALETTE.gold, 'left', 800);
    text(ctx, action, x + 300, ly, 15, '#eafff4', 'left', 600);
  });
  text(ctx, 'H or Esc to close', w / 2, y + ph - 34, 14, 'rgba(234,255,244,0.75)', 'center', 600);
}

export function drawEnd(ctx, w, h, mission) {
  const won = mission.state === 'won';
  const { y } = overlayPanel(ctx, w, h, Math.min(w * 0.6, 620), 380);
  text(ctx, won ? 'MAIL DELIVERED' : 'RUN OVER', w / 2, y + 66, 44,
    won ? '#ffe9b0' : '#ffb0a4', 'center', 900);
  text(ctx, mission.endReason, w / 2, y + 116, 17, '#eafff4', 'center', 600);
  text(ctx, `Rings ${mission.ringIndex} of ${RINGS.length}`, w / 2, y + 162, 17, PALETTE.hud, 'center', 700);
  text(ctx, `SCORE  ${mission.score}`, w / 2, y + 212, 34, PALETTE.gold, 'center', 900);
  if (mission.best > 0) {
    text(ctx, `Best ${mission.best}`, w / 2, y + 252, 15, 'rgba(234,255,244,0.85)', 'center', 600);
  }
  const bw = 260;
  ctx.beginPath();
  ctx.roundRect(w / 2 - bw / 2, y + 282, bw, 52, 26);
  ctx.fillStyle = PALETTE.gold;
  ctx.fill();
  text(ctx, 'FLY AGAIN  (R)', w / 2, y + 308, 19, '#2a1c08', 'center', 900);
}
