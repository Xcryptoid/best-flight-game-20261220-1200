// The Kestrel herself, drawn as layered vector shapes: a cream-and-teal
// mail plane with a red cheatline, seen from a chase camera slightly above,
// or from inside over the nose. Bank, pitch, prop blur and nav lights animate.
import { clamp } from './random.js';

const CREAM = '#f6ecd7';
const CREAM_SHADE = '#d9c8a6';
const TEAL = '#177e89';
const TEAL_DARK = '#0e5a66';
const RED = '#c93b2e';
const GLASS = '#9fd8e8';

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

// Chase view. (cx, cy) is the aircraft centre, `s` its wingspan in pixels.
export function drawChasePlane(ctx, cx, cy, s, plane, now) {
  const u = s / 100; // one unit = 1% of wingspan
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.92);
  const bob = Math.sin(now * 2.1) * u * 0.35;
  ctx.translate(0, bob - plane.pitch * u * 14);

  // Propeller blur disc at the nose, ahead of the cowling.
  const propR = u * 13.5;
  const blur = ctx.createRadialGradient(0, -u * 30, propR * 0.1, 0, -u * 30, propR);
  blur.addColorStop(0, 'rgba(40,36,32,0.05)');
  blur.addColorStop(0.78, 'rgba(40,36,32,0.07)');
  blur.addColorStop(0.96, 'rgba(40,36,32,0.2)');
  blur.addColorStop(1, 'rgba(40,36,32,0)');
  ctx.fillStyle = blur;
  ctx.beginPath();
  ctx.ellipse(0, -u * 30, propR, propR * 0.94, 0, 0, Math.PI * 2);
  ctx.fill();
  // Two ghost blades sweeping through the disc.
  ctx.strokeStyle = 'rgba(30,28,26,0.4)';
  ctx.lineWidth = u * 1.7;
  for (let i = 0; i < 2; i += 1) {
    const a = plane.propAngle + i * Math.PI;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * propR * 0.16, -u * 30 + Math.sin(a) * propR * 0.15);
    ctx.lineTo(Math.cos(a) * propR * 0.97, -u * 30 + Math.sin(a) * propR * 0.91);
    ctx.stroke();
  }

  // Main wing: swept, slight dihedral, teal tips and red cheatline.
  for (const side of [-1, 1]) {
    const wingGrad = ctx.createLinearGradient(0, -u * 8, side * u * 50, u * 6);
    wingGrad.addColorStop(0, CREAM);
    wingGrad.addColorStop(0.72, CREAM_SHADE);
    wingGrad.addColorStop(1, TEAL);
    poly(ctx, [
      [side * u * 3, -u * 9], [side * u * 49, -u * 15.5], [side * u * 50, -u * 11],
      [side * u * 46, -u * 2.5], [side * u * 4, u * 3.5],
    ], wingGrad);
    // Aileron hinge line and flap split.
    ctx.strokeStyle = 'rgba(70,58,40,0.45)';
    ctx.lineWidth = Math.max(1, u * 0.45);
    ctx.beginPath();
    ctx.moveTo(side * u * 26, -u * 8.6);
    ctx.lineTo(side * u * 46.5, -u * 4.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(side * u * 27, -u * 8.4);
    ctx.lineTo(side * u * 26.4, -u * 1.2);
    ctx.stroke();
    // Roundel on each wing.
    ctx.beginPath();
    ctx.arc(side * u * 36, -u * 8.2, u * 3.6, 0, Math.PI * 2);
    ctx.fillStyle = TEAL;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * u * 36, -u * 8.2, u * 1.9, 0, Math.PI * 2);
    ctx.fillStyle = RED;
    ctx.fill();
    // Wing strut down to the fuselage.
    ctx.strokeStyle = TEAL_DARK;
    ctx.lineWidth = u * 1.1;
    ctx.beginPath();
    ctx.moveTo(side * u * 21, -u * 4);
    ctx.lineTo(side * u * 4.4, u * 7);
    ctx.stroke();
    // Navigation light: red left, green right, blinking strobe at the tip.
    const blink = (now % 1.1) < 0.09;
    ctx.beginPath();
    ctx.arc(side * u * 49.4, -u * 12.6, u * (blink ? 1.7 : 1.05), 0, Math.PI * 2);
    ctx.fillStyle = blink ? '#ffffff' : (side < 0 ? '#ff4030' : '#2fe673');
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = blink ? u * 5 : u * 2.4;
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  // Fuselage: tapered spine from cowling to tail, sunlit from the west.
  const fuseGrad = ctx.createLinearGradient(-u * 7, 0, u * 7, 0);
  fuseGrad.addColorStop(0, '#fff8e6');
  fuseGrad.addColorStop(0.45, CREAM);
  fuseGrad.addColorStop(1, CREAM_SHADE);
  poly(ctx, [
    [-u * 4.6, -u * 31], [u * 4.6, -u * 31], [u * 6.4, -u * 16], [u * 6.8, -u * 2],
    [u * 4.4, u * 14], [u * 2.2, u * 27], [-u * 2.2, u * 27], [-u * 4.4, u * 14],
    [-u * 6.8, -u * 2], [-u * 6.4, -u * 16],
  ], fuseGrad);
  // Cowling band and exhaust stacks.
  poly(ctx, [[-u * 4.8, -u * 31], [u * 4.8, -u * 31], [u * 5.6, -u * 24], [-u * 5.6, -u * 24]], TEAL);
  ctx.fillStyle = '#3a342c';
  ctx.fillRect(-u * 6.4, -u * 22, u * 1.5, u * 4.4);
  ctx.fillRect(u * 4.9, -u * 22, u * 1.5, u * 4.4);
  // Red cheatline running the length of the spine.
  poly(ctx, [[-u * 1.5, -u * 23], [u * 1.5, -u * 23], [u * 1.1, u * 24], [-u * 1.1, u * 24]],
    'rgba(201,59,46,0.85)');

  // Canopy: glasshouse with frame bars and a sky reflection streak.
  const canopyGrad = ctx.createLinearGradient(-u * 5, -u * 20, u * 5, -u * 4);
  canopyGrad.addColorStop(0, '#d8f2fa');
  canopyGrad.addColorStop(0.5, GLASS);
  canopyGrad.addColorStop(1, '#4d8aa8');
  poly(ctx, [
    [-u * 4.7, -u * 19], [u * 4.7, -u * 19], [u * 5.4, -u * 8], [u * 4.2, -u * 2.5],
    [-u * 4.2, -u * 2.5], [-u * 5.4, -u * 8],
  ], canopyGrad);
  ctx.strokeStyle = 'rgba(23,60,70,0.75)';
  ctx.lineWidth = Math.max(1, u * 0.55);
  for (const yy of [-16.5, -12, -7.5]) {
    ctx.beginPath();
    ctx.moveTo(-u * 5.1, u * yy);
    ctx.lineTo(u * 5.1, u * yy);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, -u * 19);
  ctx.lineTo(0, -u * 2.5);
  ctx.stroke();
  poly(ctx, [[-u * 3.9, -u * 18.4], [-u * 1.4, -u * 18.4], [-u * 3.2, -u * 4], [-u * 4.6, -u * 4]],
    'rgba(255,255,255,0.5)');

  // Tailplane and fin with the mail pennant stripe.
  for (const side of [-1, 1]) {
    poly(ctx, [
      [side * u * 1.6, u * 20], [side * u * 16.5, u * 24.5], [side * u * 16, u * 28.5],
      [side * u * 1.8, u * 27],
    ], side < 0 ? CREAM : CREAM_SHADE);
    poly(ctx, [
      [side * u * 12.5, u * 23.4], [side * u * 16.5, u * 24.5], [side * u * 16, u * 28.5],
      [side * u * 12.2, u * 27.4],
    ], TEAL);
  }
  poly(ctx, [[-u * 1.1, u * 26], [0, u * 11], [u * 1.1, u * 26]], TEAL_DARK);
  poly(ctx, [[-u * 0.55, u * 22], [0, u * 14], [u * 0.55, u * 22]], RED);
  // Tail beacon.
  if ((now % 1.4) < 0.14) {
    ctx.beginPath();
    ctx.arc(0, u * 27.6, u * 1.25, 0, Math.PI * 2);
    ctx.fillStyle = '#ff5040';
    ctx.shadowColor = '#ff5040';
    ctx.shadowBlur = u * 4;
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  // Fixed gear with wheel spats, visible below the wing roots.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#4a4238';
    ctx.lineWidth = u * 1.3;
    ctx.beginPath();
    ctx.moveTo(side * u * 4.6, u * 4);
    ctx.lineTo(side * u * 8.6, u * 12.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(side * u * 9.2, u * 14.6, u * 2.1, u * 3.4, side * 0.12, 0, Math.PI * 2);
    ctx.fillStyle = TEAL_DARK;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(side * u * 9.2, u * 15.6, u * 1.25, u * 2.2, side * 0.12, 0, Math.PI * 2);
    ctx.fillStyle = '#221f1c';
    ctx.fill();
  }
  ctx.restore();
}

// Cockpit framing: windshield pillars, nose and prop over the panel.
// The instrument panel itself is drawn by hud.js so gauges stay readable.
export function drawCockpitFrame(ctx, w, h, plane, now) {
  const cx = w / 2;
  const horizonY = h * 0.52 + plane.pitch * h * 0.5;
  // Engine cowling nose below the windscreen centre.
  const noseGrad = ctx.createLinearGradient(cx - w * 0.09, 0, cx + w * 0.09, 0);
  noseGrad.addColorStop(0, TEAL);
  noseGrad.addColorStop(0.5, '#1f97a5');
  noseGrad.addColorStop(1, TEAL_DARK);
  poly(ctx, [
    [cx - w * 0.028, horizonY - h * 0.015], [cx + w * 0.028, horizonY - h * 0.015],
    [cx + w * 0.072, h * 0.8], [cx - w * 0.072, h * 0.8],
  ], noseGrad);
  poly(ctx, [
    [cx - w * 0.007, horizonY - h * 0.015], [cx + w * 0.007, horizonY - h * 0.015],
    [cx + w * 0.014, h * 0.8], [cx - w * 0.014, h * 0.8],
  ], 'rgba(201,59,46,0.8)');
  // Prop blur arc sweeping the top of the nose.
  const propR = w * 0.155;
  ctx.strokeStyle = 'rgba(35,32,30,0.28)';
  ctx.lineWidth = Math.max(2, h * 0.008);
  ctx.beginPath();
  ctx.ellipse(cx, horizonY - h * 0.02, propR, propR * 0.92, 0, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  const a = plane.propAngle;
  ctx.strokeStyle = 'rgba(35,32,30,0.45)';
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(a) * propR * 0.2, horizonY - h * 0.02 + Math.sin(a) * propR * 0.18);
  ctx.lineTo(cx + Math.cos(a) * propR, horizonY - h * 0.02 + Math.sin(a) * propR * 0.92);
  ctx.stroke();
  // Windshield pillars and top rail.
  ctx.fillStyle = '#17323a';
  poly(ctx, [[0, 0], [w * 0.028, 0], [w * 0.085, h * 0.78], [0, h * 0.86]], '#17323a');
  poly(ctx, [[w, 0], [w * 0.972, 0], [w * 0.915, h * 0.78], [w, h * 0.86]], '#17323a');
  poly(ctx, [[0, 0], [w, 0], [w, h * 0.035], [cx + w * 0.2, h * 0.075], [cx - w * 0.2, h * 0.075], [0, h * 0.035]], '#17323a');
  // Glass reflection sheen.
  poly(ctx, [[w * 0.16, h * 0.06], [w * 0.3, h * 0.06], [w * 0.2, h * 0.7], [w * 0.11, h * 0.7]],
    'rgba(255,255,255,0.055)');
  // Yoke, tilting with bank input feel (roll).
  ctx.save();
  ctx.translate(cx, h * 0.94);
  ctx.rotate(clamp(-plane.roll * 0.55, -0.5, 0.5));
  ctx.strokeStyle = '#241d18';
  ctx.lineWidth = h * 0.016;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-w * 0.055, -h * 0.045);
  ctx.quadraticCurveTo(0, h * 0.02, w * 0.055, -h * 0.045);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, h * 0.005);
  ctx.lineTo(0, h * 0.07);
  ctx.stroke();
  ctx.restore();
  void now;
}
