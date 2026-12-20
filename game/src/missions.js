// The mail run itself: thread the eight lantern rings in order, then land
// back on the strip before fuel or daylight (the mission clock) runs out.
import { PLANE, RINGS, WORLD } from './config.js';
import { clamp } from './random.js';

export function freshMission() {
  return {
    state: 'title', // title | flying | paused | help | won | lost
    ringIndex: 0,
    score: 0,
    timeLeft: PLANE.missionSeconds,
    elapsed: 0,
    message: '',
    messageUntil: 0,
    lastRingAt: -10,
    landingGrade: '',
    endReason: '',
    best: 0,
  };
}

export function nextRing(m) {
  return m.ringIndex < RINGS.length ? RINGS[m.ringIndex] : null;
}

export function ringDistance(m, p) {
  const ring = nextRing(m);
  if (!ring) {
    const rw = WORLD.runway;
    return Math.hypot(p.x - rw.x, p.z - rw.z);
  }
  return Math.hypot(p.x - ring.x, p.y - ring.y, p.z - ring.z);
}

// Returns an event string when something judgeable happens this step.
export function stepMission(m, p, touchdown, dt, now) {
  if (m.state !== 'flying') return null;
  m.elapsed += dt;
  m.timeLeft -= dt;

  const ring = nextRing(m);
  if (ring && !p.onGround) {
    const d = Math.hypot(p.x - ring.x, p.y - ring.y, p.z - ring.z);
    if (d < ring.r) {
      const centred = 1 - d / ring.r;
      const points = Math.round(400 + centred * 600);
      m.score += points;
      m.ringIndex += 1;
      m.lastRingAt = now;
      m.message = m.ringIndex >= RINGS.length
        ? 'All mail delivered — bring her home to the strip'
        : `${ring.name} delivered  +${points}`;
      m.messageUntil = now + 3.2;
      return 'ring';
    }
  }

  if (touchdown && touchdown.speed > 4) {
    const verdict = judgeTouchdown(m, p, touchdown);
    if (verdict) return verdict;
  }

  if (p.hull <= 0) return endRun(m, false, 'The Kestrel is bent beyond flying');
  if (m.timeLeft <= 0) return endRun(m, false, 'Daylight ran out over the cove');
  if (p.fuel <= 0 && p.onGround && p.speed < 2) {
    return endRun(m, false, 'Out of fuel, short of home');
  }
  if (Math.hypot(p.x, p.z) > WORLD.bounds) {
    m.message = 'Turn back — the mail route stays over the cove';
    m.messageUntil = now + 2;
  }
  return null;
}

function judgeTouchdown(m, p, td) {
  const hard = td.sink > 6.5 || td.roll > 0.42;
  if (td.water) {
    p.hull = 0;
    return endRun(m, false, 'Ditched in the cove — the mail is soggy');
  }
  if (!td.onStrip) {
    if (td.sink > 4.2 || td.speed > 58) {
      p.hull = Math.max(0, p.hull - 70);
      m.message = 'Rough field landing — hull badly strained';
      m.messageUntil = performance.now() / 1000 + 3;
      if (p.hull <= 0) return endRun(m, false, 'Came down hard in the rough');
      return 'hard';
    }
    m.message = 'Off-strip touchdown — take off again when ready';
    m.messageUntil = performance.now() / 1000 + 3;
    return 'field';
  }
  if (hard) {
    p.hull = Math.max(0, p.hull - (td.sink > 9 ? 100 : 45));
    if (p.hull <= 0) return endRun(m, false, 'Slammed onto the strip');
    m.message = 'Heavy arrival — she will still fly';
    m.messageUntil = performance.now() / 1000 + 3;
    return 'hard';
  }
  // A clean strip landing after the last ring completes the run.
  if (m.ringIndex >= RINGS.length && td.speed < 62) {
    const timeBonus = Math.round(clamp(m.timeLeft, 0, 360) * 4);
    const hullBonus = Math.round(p.hull * 6);
    m.score += 1200 + timeBonus + hullBonus;
    m.landingGrade = td.sink < 1.6 ? 'Greased it on' : td.sink < 3.2 ? 'Firm and tidy' : 'Arrived, eventually';
    return endRun(m, true, `${m.landingGrade} — time +${timeBonus}, hull +${hullBonus}`);
  }
  if (m.ringIndex < RINGS.length && m.elapsed > 20) {
    m.message = 'Back on the strip — the route is not finished yet';
    m.messageUntil = performance.now() / 1000 + 3;
  }
  return 'landing';
}

function endRun(m, won, reason) {
  m.state = won ? 'won' : 'lost';
  m.endReason = reason;
  m.best = Math.max(m.best, m.score);
  return won ? 'won' : 'lost';
}
