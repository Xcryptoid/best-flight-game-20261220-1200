// Scene rendering: a hand-rolled 3D projection over canvas 2D. The terrain
// heightfield is drawn as painter-sorted quads; rings, runway, trees, houses,
// clouds and boats are projected into the same camera, so chase and cockpit
// views share one world. Golden-hour light comes from the west-northwest.
import { PALETTE, RINGS, WORLD } from './config.js';
import { clamp, hash2, lerp } from './random.js';
import { CLOUDS, HOUSES, LIGHTHOUSE, TREES, terrainColor, terrainHeight } from './terrain.js';
import { drawChasePlane, drawCockpitFrame } from './aircraft.js';

export function makeCamera(plane, mode, w, h) {
  const chase = mode === 'chase';
  const back = chase ? 52 : 0;
  const up = chase ? 15 : 2.4;
  const pitch = plane.pitch * (chase ? 0.72 : 0.92) - (chase ? 0.055 : 0);
  const fwd = {
    x: Math.sin(plane.heading) * Math.cos(pitch),
    y: Math.sin(pitch),
    z: -Math.cos(plane.heading) * Math.cos(pitch),
  };
  const right = { x: Math.cos(plane.heading), y: 0, z: Math.sin(plane.heading) };
  const upVec = {
    x: -Math.sin(plane.heading) * Math.sin(pitch),
    y: Math.cos(pitch),
    z: Math.cos(plane.heading) * Math.sin(pitch),
  };
  return {
    x: plane.x - Math.sin(plane.heading) * back,
    y: plane.y + up,
    z: plane.z + Math.cos(plane.heading) * back,
    fwd, right, upVec,
    focal: h * 1.02,
    cx: w / 2, cy: h * (chase ? 0.46 : 0.5),
    roll: plane.roll * (chase ? 0.5 : 0.82),
    w, h, mode,
  };
}

export function project(cam, x, y, z) {
  const dx = x - cam.x;
  const dy = y - cam.y;
  const dz = z - cam.z;
  const depth = dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z;
  if (depth < 4) return null;
  let sx = cam.cx + ((dx * cam.right.x + dy * cam.right.y + dz * cam.right.z) / depth) * cam.focal;
  let sy = cam.cy - ((dx * cam.upVec.x + dy * cam.upVec.y + dz * cam.upVec.z) / depth) * cam.focal;
  if (cam.roll !== 0) {
    const cos = Math.cos(-cam.roll);
    const sin = Math.sin(-cam.roll);
    const ox = sx - cam.cx;
    const oy = sy - cam.cy;
    sx = cam.cx + ox * cos - oy * sin;
    sy = cam.cy + ox * sin + oy * cos;
  }
  return { x: sx, y: sy, depth, scale: cam.focal / depth };
}

function drawSky(ctx, cam, w, h, now) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(0.42, PALETTE.skyMid);
  grad.addColorStop(0.68, '#cfe3e2');
  grad.addColorStop(0.82, PALETTE.skyHorizon);
  grad.addColorStop(1, '#e9c493');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  // Sun low in the west-northwest, with a warm halo.
  const sun = project(cam, cam.x - 6200, cam.y + 1500, cam.z - 4600);
  if (sun) {
    const halo = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, h * 0.55);
    halo.addColorStop(0, 'rgba(255,240,200,0.95)');
    halo.addColorStop(0.12, PALETTE.sunGlow);
    halo.addColorStop(1, 'rgba(255,196,96,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, h * 0.032, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.sunCore;
    ctx.fill();
  }
  // High cirrus streaks.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = Math.max(1, h * 0.004);
  for (let i = 0; i < 7; i += 1) {
    const y = h * (0.06 + i * 0.045);
    const x0 = ((hash2(i, 77) * 1.4 + now * 0.002) % 1.4 - 0.2) * w;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.quadraticCurveTo(x0 + w * 0.16, y - h * 0.012, x0 + w * 0.34, y + h * 0.004);
    ctx.stroke();
  }
}

function drawClouds(ctx, cam, now) {
  const sorted = [];
  for (const c of CLOUDS) {
    const drift = (now * 6 + c.seed * 40) % 400;
    const p = project(cam, c.x + drift, c.y, c.z);
    if (p && p.depth < 13000) sorted.push({ c, p });
  }
  sorted.sort((a, b) => b.p.depth - a.p.depth);
  for (const { c, p } of sorted) {
    const s = c.s * p.scale;
    if (s < 6) continue;
    const alpha = clamp(0.85 - p.depth / 14000, 0.16, 0.62);
    for (let i = 0; i < c.puffs; i += 1) {
      const t = i / Math.max(1, c.puffs - 1) - 0.5;
      const px = p.x + t * s * 1.5;
      const py = p.y + Math.sin(c.seed + i * 2.3) * s * 0.12;
      const r = s * (0.55 - Math.abs(t) * 0.26);
      const g = ctx.createRadialGradient(px - r * 0.3, py - r * 0.45, r * 0.1, px, py, r);
      g.addColorStop(0, `rgba(255,252,246,${alpha})`);
      g.addColorStop(0.7, `rgba(246,232,216,${alpha * 0.85})`);
      g.addColorStop(1, 'rgba(230,214,196,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(px, py, r * 1.45, r * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawTerrain(ctx, cam) {
  const step = cam.y > 900 ? 180 : 108;
  const extent = 5600;
  const n = Math.floor((extent * 2) / step);
  const originX = Math.round((cam.x - extent) / step) * step;
  const originZ = Math.round((cam.z - extent) / step) * step;
  // Cache projected vertices and heights on the grid.
  const verts = new Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j += 1) {
    for (let i = 0; i <= n; i += 1) {
      const x = originX + i * step;
      const z = originZ + j * step;
      const hgt = terrainHeight(x, z);
      verts[j * (n + 1) + i] = { x, z, h: hgt, p: project(cam, x, Math.max(hgt, -2), z) };
    }
  }
  const quads = [];
  for (let j = 0; j < n; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const a = verts[j * (n + 1) + i];
      const b = verts[j * (n + 1) + i + 1];
      const c = verts[(j + 1) * (n + 1) + i + 1];
      const d = verts[(j + 1) * (n + 1) + i];
      if (!a.p || !b.p || !c.p || !d.p) continue;
      const depth = (a.p.depth + b.p.depth + c.p.depth + d.p.depth) / 4;
      if (depth > 12500) continue;
      quads.push({ a, b, c, d, depth });
    }
  }
  quads.sort((p, q) => q.depth - p.depth);
  for (const q of quads) {
    const hMean = (q.a.h + q.b.h + q.c.h + q.d.h) / 4;
    const slopeX = ((q.b.h + q.c.h) - (q.a.h + q.d.h)) / (2 * step);
    const slopeZ = ((q.d.h + q.c.h) - (q.a.h + q.b.h)) / (2 * step);
    ctx.fillStyle = terrainColor(q.a.x, q.a.z, hMean, slopeX, slopeZ);
    ctx.beginPath();
    ctx.moveTo(q.a.p.x, q.a.p.y);
    ctx.lineTo(q.b.p.x, q.b.p.y);
    ctx.lineTo(q.c.p.x, q.c.p.y);
    ctx.lineTo(q.d.p.x, q.d.p.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // Sun glitter on open water.
    if (hMean < -6 && q.depth < 5200 && hash2(q.a.x / step | 0, q.a.z / step | 0) > 0.72) {
      const mx = (q.a.p.x + q.c.p.x) / 2;
      const my = (q.a.p.y + q.c.p.y) / 2;
      ctx.strokeStyle = 'rgba(255,226,170,0.38)';
      ctx.lineWidth = Math.max(1, 2.2 * q.a.p.scale);
      ctx.beginPath();
      ctx.moveTo(mx - 34 * q.a.p.scale, my);
      ctx.lineTo(mx + 34 * q.a.p.scale, my);
      ctx.stroke();
    }
  }
}

function quad(ctx, cam, pts, fill) {
  const ps = pts.map(([x, y, z]) => project(cam, x, y, z));
  if (ps.some((p) => !p)) return null;
  ctx.beginPath();
  ctx.moveTo(ps[0].x, ps[0].y);
  for (let i = 1; i < ps.length; i += 1) ctx.lineTo(ps[i].x, ps[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  return ps;
}

function drawRunway(ctx, cam, now) {
  const rw = WORLD.runway;
  const hw = rw.width / 2;
  const hl = rw.length / 2;
  const y = rw.elevation + 0.4;
  // Apron and strip.
  quad(ctx, cam, [[-hw - 46, y - 0.2, -hl - 60], [hw + 46, y - 0.2, -hl - 60],
    [hw + 46, y - 0.2, hl + 60], [-hw - 46, y - 0.2, hl + 60]], '#9aa08e');
  quad(ctx, cam, [[-hw, y, -hl], [hw, y, -hl], [hw, y, hl], [-hw, y, hl]], '#3c4148');
  // Threshold piano keys at both ends.
  for (const endZ of [-hl + 26, hl - 26]) {
    for (let i = -3; i <= 3; i += 1) {
      if (i === 0) continue;
      const x = i * 8.4;
      quad(ctx, cam, [[x - 2.6, y + 0.15, endZ - 22], [x + 2.6, y + 0.15, endZ - 22],
        [x + 2.6, y + 0.15, endZ + 22], [x - 2.6, y + 0.15, endZ + 22]], '#eef0ea');
    }
  }
  // Centreline dashes and edge lines.
  for (let z = -hl + 80; z < hl - 60; z += 74) {
    quad(ctx, cam, [[-1.5, y + 0.15, z], [1.5, y + 0.15, z],
      [1.5, y + 0.15, z + 38], [-1.5, y + 0.15, z + 38]], '#f4f6f0');
  }
  for (const side of [-1, 1]) {
    quad(ctx, cam, [[side * (hw - 2.4), y + 0.12, -hl], [side * (hw - 0.8), y + 0.12, -hl],
      [side * (hw - 0.8), y + 0.12, hl], [side * (hw - 2.4), y + 0.12, hl]], '#e8e4d2');
  }
  // Runway numbers, painted as bold bars readable on approach (09-style blocks).
  // Edge lights: warm dots marching down both sides, brighter at dusk angle.
  for (let z = -hl; z <= hl; z += 82) {
    for (const side of [-1, 1]) {
      const p = project(cam, side * (hw + 5), y + 1.2, z);
      if (!p) continue;
      const r = clamp(2.6 * p.scale, 1, 6);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd98a';
      ctx.shadowColor = '#ffbe55';
      ctx.shadowBlur = r * 3;
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }
  // PAPI glidepath lights beside the north threshold.
  for (let i = 0; i < 4; i += 1) {
    const p = project(cam, -hw - 16 - i * 7, y + 1.4, -hl + 150);
    if (!p) continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, clamp(3 * p.scale, 1.2, 7), 0, Math.PI * 2);
    ctx.fillStyle = i < 2 ? '#ffffff' : '#ff4030';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 10;
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  // Hangars east of the strip with curved roofs and lit doors.
  for (let i = 0; i < 3; i += 1) {
    const hx = hw + 105;
    const hz = -260 + i * 215;
    const base = project(cam, hx, y, hz);
    if (!base) continue;
    const s = base.scale;
    const wpx = 96 * s;
    const hpx = 34 * s;
    ctx.fillStyle = i === 1 ? '#7d8b93' : '#93a3a8';
    ctx.fillRect(base.x - wpx / 2, base.y - hpx, wpx, hpx);
    ctx.beginPath();
    ctx.ellipse(base.x, base.y - hpx, wpx / 2, hpx * 0.55, 0, Math.PI, 0);
    ctx.fillStyle = '#5d6d75';
    ctx.fill();
    ctx.fillStyle = 'rgba(255,205,120,0.9)';
    ctx.fillRect(base.x - wpx * 0.32, base.y - hpx * 0.72, wpx * 0.64, hpx * 0.72);
    ctx.strokeStyle = 'rgba(40,50,56,0.6)';
    ctx.lineWidth = Math.max(1, s * 1.4);
    for (let k = -2; k <= 2; k += 1) {
      ctx.beginPath();
      ctx.moveTo(base.x + k * wpx * 0.16, base.y - hpx * 0.72);
      ctx.lineTo(base.x + k * wpx * 0.16, base.y);
      ctx.stroke();
    }
  }
  // Windsock, rippling in the sea breeze.
  const sockBase = project(cam, -hw - 52, y, hl - 190);
  if (sockBase) {
    const s = sockBase.scale;
    const topY = sockBase.y - 26 * s;
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = Math.max(1, 1.6 * s);
    ctx.beginPath();
    ctx.moveTo(sockBase.x, sockBase.y);
    ctx.lineTo(sockBase.x, topY);
    ctx.stroke();
    const wave = Math.sin(now * 5) * 3 * s;
    ctx.beginPath();
    ctx.moveTo(sockBase.x, topY);
    ctx.lineTo(sockBase.x + 30 * s, topY + 3 * s + wave);
    ctx.lineTo(sockBase.x + 30 * s, topY + 9 * s + wave);
    ctx.lineTo(sockBase.x, topY + 8 * s);
    ctx.closePath();
    ctx.fillStyle = '#e8641e';
    ctx.fill();
  }
}

function drawRing(ctx, cam, ring, index, active, done, now) {
  // Ring plane faces the incoming leg: normal points from previous point.
  const prev = index === 0 ? { x: 0, y: 200, z: 300 } : RINGS[index - 1];
  let nx = ring.x - prev.x;
  let nz = ring.z - prev.z;
  const nl = Math.hypot(nx, nz) || 1;
  nx /= nl; nz /= nl;
  const sideX = -nz;
  const sideZ = nx;
  const pts = [];
  for (let i = 0; i <= 44; i += 1) {
    const a = (i / 44) * Math.PI * 2;
    const px = ring.x + Math.cos(a) * sideX * ring.r;
    const py = ring.y + Math.sin(a) * ring.r;
    const pz = ring.z + Math.cos(a) * sideZ * ring.r;
    pts.push(project(cam, px, py, pz));
  }
  if (pts.some((p) => !p)) return;
  const pulse = active ? 1 + Math.sin(now * 4.2) * 0.06 : 1;
  const centre = project(cam, ring.x, ring.y, ring.z);
  const width = clamp(ring.r * 0.075 * (centre ? centre.scale : 0.01), 2, 26) * pulse;
  const strokeRing = (style, wdt) => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const p of pts) ctx.lineTo(p.x, p.y);
    ctx.strokeStyle = style;
    ctx.lineWidth = wdt;
    ctx.stroke();
  };
  if (done) {
    strokeRing('rgba(120,220,170,0.35)', width * 0.7);
    return;
  }
  if (active) {
    strokeRing('rgba(255,170,40,0.28)', width * 3.1);
    strokeRing(PALETTE.gold, width);
    strokeRing('#fff2cf', width * 0.42);
  } else {
    strokeRing('rgba(55,224,200,0.16)', width * 2.2);
    strokeRing('rgba(55,224,200,0.75)', width * 0.8);
  }
  // Lantern orbs strung around the rim — the cove's signature.
  for (let i = 0; i < 12; i += 1) {
    const p = pts[Math.floor((i / 12) * 44)];
    const flicker = 0.85 + Math.sin(now * 6 + i * 1.7 + index) * 0.15;
    const r = clamp(width * 0.85 * flicker, 1.4, 11);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fillStyle = active ? '#ffe9b0' : '#b8fff2';
    ctx.shadowColor = active ? '#ffb340' : '#37e0c8';
    ctx.shadowBlur = r * 3.2;
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  // Chevrons inside the active ring pointing the way through.
  if (active && centre) {
    const s = clamp(ring.r * 0.34 * centre.scale, 6, 90);
    ctx.strokeStyle = 'rgba(255,240,200,0.85)';
    ctx.lineWidth = clamp(width * 0.5, 2, 9);
    ctx.lineCap = 'round';
    for (const off of [-0.45, 0.45]) {
      ctx.beginPath();
      ctx.moveTo(centre.x - s * 0.5, centre.y + off * s * 2 - s * 0.32);
      ctx.lineTo(centre.x, centre.y + off * s * 2 + s * 0.32);
      ctx.lineTo(centre.x + s * 0.5, centre.y + off * s * 2 - s * 0.32);
      ctx.stroke();
    }
  }
}

function drawTreesAndHouses(ctx, cam) {
  const items = [];
  for (const t of TREES) {
    const d = Math.hypot(t.x - cam.x, t.z - cam.z);
    if (d > 3000) continue;
    const p = project(cam, t.x, t.h, t.z);
    if (p) items.push({ kind: 'tree', p, t });
  }
  for (const hs of HOUSES) {
    const d = Math.hypot(hs.x - cam.x, hs.z - cam.z);
    if (d > 4200) continue;
    const p = project(cam, hs.x, hs.h, hs.z);
    if (p) items.push({ kind: 'house', p, hs });
  }
  items.sort((a, b) => b.p.depth - a.p.depth);
  for (const item of items) {
    const { p } = item;
    if (item.kind === 'tree') {
      const s = item.t.s * p.scale;
      const hgt = 30 * s;
      if (hgt < 2) continue;
      ctx.fillStyle = '#5a4230';
      ctx.fillRect(p.x - 1.4 * s, p.y - hgt * 0.22, 2.8 * s, hgt * 0.22);
      const greens = ['#2c5c34', '#356b3c', '#40784a'];
      for (let tier = 0; tier < 3; tier += 1) {
        const tw = (15 - tier * 3.6) * s;
        const ty = p.y - hgt * (0.2 + tier * 0.27);
        ctx.beginPath();
        ctx.moveTo(p.x - tw / 2, ty);
        ctx.lineTo(p.x, ty - hgt * 0.42);
        ctx.lineTo(p.x + tw / 2, ty);
        ctx.closePath();
        ctx.fillStyle = greens[Math.min(2, tier + (item.t.tone > 0.6 ? 1 : 0))];
        ctx.fill();
      }
    } else {
      const hs = item.hs;
      const s = p.scale;
      const wpx = hs.w * s;
      const hpx = hs.ht * s;
      if (wpx < 2) continue;
      ctx.fillStyle = hs.wall;
      ctx.fillRect(p.x - wpx / 2, p.y - hpx, wpx, hpx);
      ctx.beginPath();
      ctx.moveTo(p.x - wpx * 0.62, p.y - hpx);
      ctx.lineTo(p.x, p.y - hpx - hs.ht * 0.62 * s);
      ctx.lineTo(p.x + wpx * 0.62, p.y - hpx);
      ctx.closePath();
      ctx.fillStyle = hs.roof;
      ctx.fill();
      if (hs.lit && wpx > 7) {
        ctx.fillStyle = 'rgba(255,206,110,0.95)';
        const ww = Math.max(1.4, wpx * 0.16);
        ctx.fillRect(p.x - wpx * 0.3, p.y - hpx * 0.68, ww, ww * 1.25);
        ctx.fillRect(p.x + wpx * 0.14, p.y - hpx * 0.68, ww, ww * 1.25);
      }
    }
  }
}

function drawLighthouse(ctx, cam, now) {
  const lh = LIGHTHOUSE;
  const base = project(cam, lh.x, lh.h, lh.z);
  if (!base) return;
  const s = base.scale;
  const hgt = 78 * s;
  const wBot = 15 * s;
  const wTop = 9.5 * s;
  // Rotating beam first, so the tower occludes its root.
  const lampY = base.y - hgt;
  const beamA = now * 0.45;
  const beamLen = 520 * s;
  const bx = base.x + Math.cos(beamA) * beamLen;
  const by = lampY + Math.sin(beamA) * beamLen * 0.16;
  const beamGrad = ctx.createLinearGradient(base.x, lampY, bx, by);
  beamGrad.addColorStop(0, 'rgba(255,240,190,0.5)');
  beamGrad.addColorStop(1, 'rgba(255,240,190,0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(base.x, lampY);
  ctx.lineTo(bx, by - 26 * s);
  ctx.lineTo(bx, by + 26 * s);
  ctx.closePath();
  ctx.fill();
  // Striped tower.
  for (let i = 0; i < 5; i += 1) {
    const t0 = i / 5;
    const t1 = (i + 1) / 5;
    const y0 = base.y - hgt * t0;
    const y1 = base.y - hgt * t1;
    const w0 = lerp(wBot, wTop, t0);
    const w1 = lerp(wBot, wTop, t1);
    ctx.beginPath();
    ctx.moveTo(base.x - w0 / 2, y0);
    ctx.lineTo(base.x + w0 / 2, y0);
    ctx.lineTo(base.x + w1 / 2, y1);
    ctx.lineTo(base.x - w1 / 2, y1);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? '#f2ede2' : '#c93b2e';
    ctx.fill();
  }
  ctx.fillStyle = '#26323a';
  ctx.fillRect(base.x - wTop * 0.72, lampY - 9 * s, wTop * 1.44, 9 * s);
  ctx.beginPath();
  ctx.moveTo(base.x - wTop * 0.85, lampY - 9 * s);
  ctx.lineTo(base.x, lampY - 24 * s);
  ctx.lineTo(base.x + wTop * 0.85, lampY - 9 * s);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(base.x, lampY - 4.5 * s, Math.max(1.6, 4.6 * s), 0, Math.PI * 2);
  ctx.fillStyle = '#fff3c4';
  ctx.shadowColor = '#ffdf8a';
  ctx.shadowBlur = 18 * s;
  ctx.fill();
  ctx.shadowBlur = 0;
}

const BOATS = [
  { x: -820, z: -1900, a: 0.6 }, { x: 640, z: -2050, a: -0.4 },
  { x: -300, z: -3100, a: 1.2 }, { x: 1550, z: -2900, a: 0.2 },
  { x: 240, z: -1250, a: -1.0 }, { x: -1650, z: -3400, a: 0.9 },
];

function drawBoatsAndBirds(ctx, cam, now) {
  for (const b of BOATS) {
    const drift = Math.sin(now * 0.05 + b.x) * 60;
    const p = project(cam, b.x + drift, 1, b.z);
    if (!p || p.depth > 6000) continue;
    const s = p.scale;
    // Wake.
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = Math.max(1, 2 * s);
    ctx.beginPath();
    ctx.moveTo(p.x - Math.sin(b.a) * 90 * s, p.y + 6 * s);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    // Hull and sail.
    ctx.beginPath();
    ctx.moveTo(p.x - 26 * s, p.y);
    ctx.lineTo(p.x + 26 * s, p.y);
    ctx.lineTo(p.x + 16 * s, p.y + 9 * s);
    ctx.lineTo(p.x - 16 * s, p.y + 9 * s);
    ctx.closePath();
    ctx.fillStyle = '#7a4a34';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 52 * s);
    ctx.lineTo(p.x, p.y - 2 * s);
    ctx.lineTo(p.x + 30 * s, p.y - 2 * s);
    ctx.closePath();
    ctx.fillStyle = '#fbf6ea';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(p.x - 2 * s, p.y - 44 * s);
    ctx.lineTo(p.x - 2 * s, p.y - 2 * s);
    ctx.lineTo(p.x - 22 * s, p.y - 2 * s);
    ctx.closePath();
    ctx.fillStyle = '#e8dcc2';
    ctx.fill();
  }
  // Gulls wheeling over the harbour.
  ctx.strokeStyle = 'rgba(40,52,60,0.75)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 9; i += 1) {
    const a = now * 0.14 + i * 0.9;
    const gx = -420 + Math.cos(a) * (260 + i * 36);
    const gz = -1500 + Math.sin(a) * (260 + i * 36);
    const p = project(cam, gx, 240 + Math.sin(now + i) * 18, gz);
    if (!p || p.depth > 4200) continue;
    const s = clamp(9 * p.scale, 2, 13);
    const flap = Math.sin(now * 7 + i * 2) * s * 0.45;
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y - flap);
    ctx.quadraticCurveTo(p.x - s * 0.3, p.y + s * 0.25, p.x, p.y);
    ctx.quadraticCurveTo(p.x + s * 0.3, p.y + s * 0.25, p.x + s, p.y - flap);
    ctx.stroke();
  }
}

// Golden-hour lens flare: a chain of soft discs from the sun through the
// frame centre, plus a warm wash when the nose points near the sun. It sells
// the low western light without touching the world geometry.
function drawGoldenFlare(ctx, cam, w, h) {
  const sun = project(cam, cam.x - 6200, cam.y + 1500, cam.z - 4600);
  if (!sun || sun.x < -w * 0.3 || sun.x > w * 1.3 || sun.y < -h * 0.3 || sun.y > h * 1.3) return;
  const dx = w / 2 - sun.x;
  const dy = h / 2 - sun.y;
  const ghosts = [
    { t: 0.35, r: 0.045, color: 'rgba(255,214,140,0.16)' },
    { t: 0.62, r: 0.028, color: 'rgba(140,220,255,0.13)' },
    { t: 0.9, r: 0.06, color: 'rgba(255,180,120,0.10)' },
    { t: 1.25, r: 0.035, color: 'rgba(170,255,220,0.10)' },
    { t: 1.6, r: 0.08, color: 'rgba(255,205,150,0.07)' },
  ];
  for (const ghost of ghosts) {
    const gx = sun.x + dx * ghost.t * 2 * 0.5 + dx * ghost.t * 0.5;
    const gy = sun.y + dy * ghost.t * 1.5;
    const gr = h * ghost.r;
    const grad = ctx.createRadialGradient(gx, gy, gr * 0.2, gx, gy, gr);
    grad.addColorStop(0, ghost.color);
    grad.addColorStop(0.8, ghost.color);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(gx, gy, gr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ghost.color;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
}

// Wingtip ribbons: when the Kestrel banks hard at speed, each tip trails a
// tapering ribbon of condensed air, drawn as a fading quad strip in world
// space so it curls correctly behind the turn.
function drawWingtipRibbons(ctx, cam, plane, now) {
  const strength = clamp((Math.abs(plane.roll) - 0.16) * 2.4, 0, 1)
    * clamp((plane.speed - 38) / 30, 0, 1);
  if (strength <= 0.02 || plane.onGround) return;
  const backX = -Math.sin(plane.heading);
  const backZ = Math.cos(plane.heading);
  const rightX = Math.cos(plane.heading);
  const rightZ = Math.sin(plane.heading);
  for (const side of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 14; i += 1) {
      const t = i / 14;
      const curl = Math.sin(t * 7 - now * 6 + side * 1.3) * 2.2 * t;
      const p = project(cam,
        plane.x + backX * (10 + t * 165) + rightX * side * (11.5 - t * 4),
        plane.y - 0.6 - t * 11 + curl,
        plane.z + backZ * (10 + t * 165) + rightZ * side * (11.5 - t * 4));
      if (p) pts.push({ p, t });
    }
    for (let i = 1; i < pts.length; i += 1) {
      const a = pts[i - 1];
      const b = pts[i];
      ctx.strokeStyle = `rgba(255,252,244,${(1 - b.t) * 0.4 * strength})`;
      ctx.lineWidth = clamp((1.1 + b.t * 5.5) * b.p.scale, 0.6, 13);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.p.x, a.p.y);
      ctx.lineTo(b.p.x, b.p.y);
      ctx.stroke();
    }
  }
}

export function renderScene(ctx, w, h, state, now) {
  const { plane, mission, cameraMode, particles } = state;
  const cam = makeCamera(plane, cameraMode, w, h);
  drawSky(ctx, cam, w, h, now);
  drawClouds(ctx, cam, now);
  drawTerrain(ctx, cam);
  drawRunway(ctx, cam, now);
  drawBoatsAndBirds(ctx, cam, now);
  drawTreesAndHouses(ctx, cam);
  drawLighthouse(ctx, cam, now);
  for (let i = RINGS.length - 1; i >= 0; i -= 1) {
    drawRing(ctx, cam, RINGS[i], i, i === mission.ringIndex, i < mission.ringIndex, now);
  }
  // Aircraft ground shadow, a soft ellipse that tightens as she descends.
  const groundY = Math.max(terrainHeight(plane.x, plane.z), 0);
  const shadow = project(cam, plane.x + 14, groundY + 1.5, plane.z + 8);
  if (shadow && plane.altitudeAgl < 700) {
    const s = clamp(30 * shadow.scale, 3, 90) * (1 + plane.altitudeAgl / 500);
    ctx.beginPath();
    ctx.ellipse(shadow.x, shadow.y, s, s * 0.26, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(18,30,34,${clamp(0.34 - plane.altitudeAgl / 2600, 0.05, 0.34)})`;
    ctx.fill();
  }
  // Wingtip vapour and exhaust particles.
  for (const pt of particles) {
    const p = project(cam, pt.x, pt.y, pt.z);
    if (!p) continue;
    const r = clamp(pt.size * p.scale, 1, 26);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,252,246,${pt.alpha})`;
    ctx.fill();
  }
  drawWingtipRibbons(ctx, cam, plane, now);
  if (cameraMode === 'chase') {
    const span = Math.min(w, h) * 0.7;
    drawChasePlane(ctx, w / 2, h * 0.58, span, plane, now);
  } else {
    drawCockpitFrame(ctx, w, h, plane, now);
  }
  drawGoldenFlare(ctx, cam, w, h);
  return cam;
}
