/* Skyline Courier — flight model.
 * One small propeller plane: throttle, pitch, bank, lift, stall, fuel.
 * All speeds are metres per second, angles radians, distances metres.
 * No dependencies; Terrain is read through the object passed to update(). */
'use strict';

const Flight = (function () {
  const STALL_SPEED = 30; // below this the wing stops flying
  const MAX_SPEED = 98; // flat out, full throttle, level
  const LIFTOFF_SPEED = 34; // wheels leave the home strip above this
  const LAND_SPEED_MAX = 55; // touchdown faster than this is a crash
  const SINK_HARD = 8; // vertical speed harder than this on touchdown is a crash
  const FUEL_MAX = 100;
  const FUEL_PER_RING = 8;

  /** A fresh plane sitting at the start of the home strip. */
  function createStart() {
    return {
      x: 0,
      y: 1.2, // wheels on the strip
      z: 0,
      heading: 0, // 0 = due north, along +z
      pitch: 0,
      roll: 0,
      speed: 0,
      throttle: 0,
      fuel: FUEL_MAX,
      verticalSpeed: 0,
      onGround: true,
      stalled: false,
      gearDown: true,
    };
  }

  /** Clamp helper. */
  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  /**
   * Advance the plane one step. `input` carries the held keys
   * {throttleUp, throttleDown, pitchUp, pitchDown, bankLeft, bankRight}.
   * Returns events the game loop turns into sounds and messages:
   * {ringPassed, landed, crashed, crashReason, liftedOff}.
   */
  function update(p, input, dt, terrain, rings) {
    const ev = { ringPassed: -1, ringMissed: -1, landed: false, crashed: false, crashReason: '', liftedOff: false };

    // Throttle lever, and fuel.
    if (p.fuel > 0) {
      if (input.throttleUp) p.throttle = clamp(p.throttle + 0.55 * dt, 0, 1);
      if (input.throttleDown) p.throttle = clamp(p.throttle - 0.55 * dt, 0, 1);
    } else {
      p.throttle = 0;
    }
    p.fuel = Math.max(0, p.fuel - (0.22 + p.throttle * 0.85) * dt);

    // Stall: below stall speed the wing gives up and the nose drops.
    p.stalled = p.speed < STALL_SPEED && !p.onGround;
    const authority = p.stalled ? 0.45 : 1;

    // Pitch and bank chase their targets; a stalled wing answers slowly.
    const pitchTarget = p.stalled
      ? -0.12
      : (input.pitchUp ? 0.34 : 0) + (input.pitchDown ? -0.3 : 0);
    const rollTarget = (input.bankLeft ? -0.8 : 0) + (input.bankRight ? 0.8 : 0);
    p.pitch += (pitchTarget - p.pitch) * Math.min(1, 3.2 * authority * dt);
    p.roll += (rollTarget - p.roll) * Math.min(1, 3.6 * authority * dt);

    // Speed: thrust from the propeller, drag that grows with speed squared,
    // and gravity trading speed for height along the flight path. At idle
    // the plane still glides; at full throttle it tops out near 95 m/s.
    const thrust = p.throttle * 11;
    const drag = 0.0012 * p.speed * p.speed;
    p.speed += (thrust - drag) * dt;
    p.speed -= Math.sin(p.pitch) * 9.8 * dt;
    if (p.onGround) p.speed -= 1.5 * dt; // rolling resistance
    p.speed = clamp(p.speed, 0, 112);

    // A banked turn swings the heading: banking right (positive roll) turns
    // toward +x, banking left toward -x; a steep bank costs height.
    const turnRate = Math.sin(p.roll) * 0.55 * (p.speed / 55);
    p.heading += turnRate * dt;

    // Climb and sink.
    let sink = 2.0;
    if (p.stalled) sink += (STALL_SPEED - p.speed) * 0.9;
    if (Math.abs(p.roll) > 0.7) sink += (Math.abs(p.roll) - 0.7) * 18;
    if (p.onGround) sink = 0;
    p.verticalSpeed = Math.sin(p.pitch) * p.speed - sink;
    if (p.onGround) p.verticalSpeed = 0;

    const prevZ = p.z;
    p.z += Math.cos(p.heading) * p.speed * dt;
    p.x += Math.sin(p.heading) * p.speed * dt;
    if (!p.onGround) p.y += p.verticalSpeed * dt;

    // Liftoff from the home strip: leave the ground with a little clearance
    // so the same frame's ground check cannot touch the plane straight back down.
    if (p.onGround && p.speed > LIFTOFF_SPEED && p.pitch > 0.06) {
      p.onGround = false;
      p.y = terrain.heightAt(p.x, p.z) + 2.5;
      ev.liftedOff = true;
    }

    // Rings: crossing a ring's plane inside its circle scores; flying 60 m
    // past one without crossing it misses it, and the run moves on.
    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i];
      if (ring.passed || ring.missed) continue;
      if (prevZ < ring.z && p.z >= ring.z) {
        const dx = p.x - ring.x;
        const dy = p.y - ring.y;
        if (Math.sqrt(dx * dx + dy * dy) < ring.r) {
          ring.passed = true;
          p.fuel = Math.min(FUEL_MAX, p.fuel + FUEL_PER_RING);
          ev.ringPassed = i;
        }
      } else if (p.z > ring.z + 60) {
        ring.missed = true;
        ev.ringMissed = i;
      }
    }

    // Ground contact: only while actually descending, so a liftoff is never
    // undone by the same frame's check.
    const ground = terrain.heightAt(p.x, p.z);
    if (!p.onGround && p.verticalSpeed < 0 && p.y <= ground + 1.2) {
      const runway = terrain.runwayAt(p.x, p.z);
      const gentle = p.speed < LAND_SPEED_MAX && p.verticalSpeed > -SINK_HARD && Math.abs(p.roll) < 0.4;
      if (runway && gentle) {
        p.onGround = true;
        p.y = ground + 1.2;
        p.pitch = 0;
        p.roll *= 0.4;
        if (runway.name === 'DEST') ev.landed = true;
      } else if (runway && !gentle && p.speed >= LAND_SPEED_MAX) {
        ev.crashed = true;
        ev.crashReason = 'Too fast for the runway — you overshot the strip.';
      } else if (runway && !gentle) {
        ev.crashed = true;
        ev.crashReason = 'Hard landing — you came down too steeply.';
      } else if (p.y <= ground + 1.2 && Math.abs(p.x) > 320) {
        ev.crashed = true;
        ev.crashReason = 'You flew into the mountains.';
      } else {
        ev.crashed = true;
        ev.crashReason = p.stalled
          ? 'Stalled into the ground — keep your speed up.'
          : 'You hit the ground.';
      }
    }
    if (p.onGround) {
      p.y = terrain.heightAt(p.x, p.z) + 1.2;
      // Rolling out with the throttle closed bleeds speed; on the takeoff
      // roll the engine is doing the pushing, so this stays out of its way.
      if (p.throttle < 0.3 && p.speed > 0) p.speed = Math.max(0, p.speed - 9 * dt);
    }

    // Fuel out over rough ground ends the sortie on the ground.
    if (p.fuel <= 0 && p.speed < 8 && !p.onGround && p.y <= ground + 6) {
      ev.crashed = true;
      ev.crashReason = 'Out of fuel — you glided down short of the strip.';
    }

    return ev;
  }

  return { STALL_SPEED, MAX_SPEED, FUEL_MAX, createStart, update, clamp };
})();
