// Flight model: a forgiving arcade simulation with real-feeling couplings —
// throttle drives speed, pitch trades speed for climb, bank turns the nose,
// and below stall speed the wing stops holding the aeroplane up.
import { PLANE, WORLD } from './config.js';
import { clamp, rad, wrapAngle } from './random.js';
import { isOnRunway, terrainHeight } from './terrain.js';

export function freshPlane() {
  const rw = WORLD.runway;
  return {
    x: rw.x, y: rw.elevation + 2.2, z: rw.z + rw.length / 2 - 90, // threshold, facing north
    heading: 0, pitch: 0, roll: 0,
    speed: 0, throttle: 0, verticalSpeed: 0,
    onGround: true, gearDown: true,
    fuel: PLANE.fuelSeconds, hull: 100,
    propAngle: 0, shake: 0, stalled: false,
  };
}

// Advance the aeroplane. `ctl` carries normalised inputs in [-1, 1]:
// pitch (nose up +), roll (bank right +), rudder, throttleDelta, brake.
export function stepPlane(p, ctl, dt) {
  p.throttle = clamp(p.throttle + ctl.throttleDelta * dt, 0, 1);
  if (p.fuel > 0) p.fuel = Math.max(0, p.fuel - dt * (0.25 + p.throttle * 1.15));
  const engine = p.fuel > 0 ? p.throttle : 0;

  // Control authority grows with airspeed; on the ground the rudder steers.
  const authority = clamp(p.speed / 46, 0.12, 1);
  const targetRoll = p.onGround ? 0 : ctl.roll * rad(58);
  p.roll += (targetRoll - p.roll) * Math.min(1, dt * 3.2);
  if (!p.onGround) {
    p.pitch = clamp(p.pitch + ctl.pitch * rad(34) * authority * dt, rad(-38), rad(34));
    // Hands-off, the nose settles toward level flight.
    if (Math.abs(ctl.pitch) < 0.05) p.pitch += (0 - p.pitch) * dt * 0.55;
    p.heading = wrapAngle(p.heading + Math.sin(p.roll) * 0.62 * authority * dt
      + ctl.rudder * rad(9) * dt);
  } else {
    p.heading = wrapAngle(p.heading + ctl.rudder * rad(16) * clamp(p.speed / 22, 0, 1) * dt);
    p.pitch += ((p.speed > PLANE.rotateSpeed && ctl.pitch > 0.25 ? rad(11) : 0) - p.pitch)
      * Math.min(1, dt * 2.4);
  }

  // Energy: engine thrust against drag, gravity along the flight path.
  const thrust = engine * 15.5;
  const drag = 0.00155 * p.speed * p.speed + Math.abs(p.roll) * 1.1;
  const gravityAlongPath = p.onGround ? 0 : Math.sin(p.pitch) * 9.8;
  let accel = thrust - drag - gravityAlongPath;
  if (p.onGround) {
    accel -= 1.1; // rolling resistance
    if (ctl.brake) accel -= 9;
  }
  p.speed = clamp(p.speed + accel * dt, 0, PLANE.maxSpeed + 18);

  p.stalled = !p.onGround && p.speed < PLANE.stallSpeed;
  const liftSink = p.stalled ? (PLANE.stallSpeed - p.speed) * 0.55
    : Math.max(0, 44 - p.speed) * 0.07; // slow flight mushes downward
  p.verticalSpeed = p.onGround ? 0 : Math.sin(p.pitch) * p.speed - liftSink;
  if (p.stalled) p.pitch += (rad(-16) - p.pitch) * dt * 1.6; // nose drops

  const fwdX = Math.sin(p.heading);
  const fwdZ = -Math.cos(p.heading);
  const groundSpeed = p.onGround ? p.speed : p.speed * Math.cos(p.pitch);
  p.x += fwdX * groundSpeed * dt;
  p.z += fwdZ * groundSpeed * dt;
  p.y += p.verticalSpeed * dt;
  p.propAngle += dt * (4 + engine * 46);
  p.shake = p.stalled ? 1 : Math.max(0, p.shake - dt * 2);

  // Ground contact: runway and flat apron are landable, everything else bites.
  const groundY = terrainHeight(p.x, p.z);
  const floor = Math.max(groundY, WORLD.seaLevel) + 2.2;
  let touchdown = null;
  if (p.y <= floor) {
    const sink = -p.verticalSpeed;
    const onStrip = isOnRunway(p.x, p.z);
    touchdown = { sink, onStrip, speed: p.speed, roll: Math.abs(p.roll), water: groundY < 1 };
    p.y = floor;
    p.verticalSpeed = 0;
    p.onGround = true;
    p.pitch = Math.min(p.pitch, rad(6));
  } else if (p.y > floor + 1.5) {
    p.onGround = false;
  }
  if (p.onGround && p.speed > PLANE.rotateSpeed && ctl.pitch > 0.25) {
    p.onGround = false; // rotated off the strip
    p.y += 1.2;
  }
  p.altitudeAgl = Math.max(0, p.y - Math.max(groundY, WORLD.seaLevel));
  return touchdown;
}
