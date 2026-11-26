/* Skyline Courier — terrain, sky, runway and rings.
 * A pseudo-3D chase view: the world is metres (x across, y up, z forward),
 * the camera sits behind the plane and looks along its heading.
 * Everything is drawn with Canvas 2D; no images, no network. */
'use strict';

const Terrain = (function () {
  // The two strips: home (takeoff) and destination (landing).
  const RUNWAYS = [
    { name: 'HOME', x: 0, z0: -60, z1: 560 },
    { name: 'DEST', x: 0, z0: 3600, z1: 4160 },
  ];
  const RUNWAY_HALF_WIDTH = 26;

  // Six rings along the course, gold when next, cyan after that.
  function makeRings() {
    const defs = [
      { x: 0, y: 70, z: 900, r: 28 },
      { x: -50, y: 110, z: 1300, r: 28 },
      { x: 40, y: 90, z: 1700, r: 26 },
      { x: -30, y: 140, z: 2100, r: 26 },
      { x: 60, y: 100, z: 2500, r: 26 },
      { x: 0, y: 80, z: 2900, r: 28 },
    ];
    return defs.map((d) => ({ x: d.x, y: d.y, z: d.z, r: d.r, passed: false, missed: false }));
  }

  /** Ground height: gentle rolling fields in the corridor, mountains outside it. */
  function heightAt(x, z) {
    const ax = Math.abs(x);
    let h = 5 * Math.sin(x * 0.011 + z * 0.004) * Math.sin(z * 0.006 + 1.7) + 3 * Math.sin(x * 0.03 - z * 0.002);
    if (h < 0) h *= 0.4;
    // Flatten the ground under and beside each strip so takeoffs and landings are fair.
    for (const r of RUNWAYS) {
      const dz = z < r.z0 ? r.z0 - z : z > r.z1 ? z - r.z1 : 0;
      const d = Math.sqrt(ax * ax * 0.25 + dz * dz);
      const mask = Math.max(0, 1 - d / 220);
      h *= 1 - mask * mask;
    }
    // Mountains rise beyond the corridor.
    if (ax > 320) {
      const m = (ax - 320) / 130;
      h += m * m * 60 + 18 * Math.sin(x * 0.02 + z * 0.01) * m;
    }
    return Math.max(0, h);
  }

  /** The runway under (x, z), or null. */
  function runwayAt(x, z) {
    for (const r of RUNWAYS) {
      if (Math.abs(x - r.x) < RUNWAY_HALF_WIDTH && z >= r.z0 && z <= r.z1) return r;
    }
    return null;
  }

  /** The river's centreline — a slow S-curve across the fields. */
  function riverX(z) {
    return 190 * Math.sin(z * 0.0016 + 1.3) + 60 * Math.sin(z * 0.0007 + 0.4);
  }

  /** Project a world point to screen space. Null when behind the camera. */
  function project(cam, wx, wy, wz, V) {
    const dx = wx - cam.x;
    const dy = wy - cam.y;
    const dz = wz - cam.z;
    const ch = Math.cos(cam.heading);
    const sh = Math.sin(cam.heading);
    const rx = dx * ch - dz * sh;
    const rz = dx * sh + dz * ch;
    if (rz < 6) return null;
    const s = V.focal / rz;
    return { x: V.cx + rx * s, y: V.horizon - dy * s, s: s, depth: rz };
  }

  /** Mix two rgb colours; t = 0 keeps a, t = 1 is fully b. */
  function mix(a, b, t) {
    const r = Math.round(a[0] + (b[0] - a[0]) * t);
    const g = Math.round(a[1] + (b[1] - a[1]) * t);
    const bl = Math.round(a[2] + (b[2] - a[2]) * t);
    return 'rgb(' + r + ',' + g + ',' + bl + ')';
  }

  const SKY_TOP = [58, 112, 184];
  const SKY_HORIZON = [196, 222, 238];
  const FIELD_A = [106, 156, 74];
  const FIELD_B = [148, 164, 88];
  const FIELD_C = [122, 142, 96];
  const RIVER = [84, 138, 186];

  /** Sky gradient, sun, drifting clouds and three hazy mountain ridges. */
  function drawSky(ctx, V, time, cam) {
    const g = ctx.createLinearGradient(0, 0, 0, V.horizon + 4);
    g.addColorStop(0, 'rgb(52,106,178)');
    g.addColorStop(0.55, 'rgb(120,168,208)');
    g.addColorStop(1, 'rgb(198,224,240)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, V.w, V.horizon + 4);

    // Sun with a soft glow, upper right.
    const sunX = V.w * 0.78;
    const sunY = V.h * 0.14;
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 130);
    glow.addColorStop(0, 'rgba(255,246,200,0.95)');
    glow.addColorStop(0.25, 'rgba(255,236,170,0.55)');
    glow.addColorStop(1, 'rgba(255,236,170,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
    ctx.fillStyle = '#fff7cf';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
    ctx.fill();

    // Clouds drift slowly and slide with the heading.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 9; i++) {
      const base = i * 173.7;
      let cx = (base - cam.heading * 420 + time * (4 + i * 0.7)) % (V.w + 420);
      if (cx < -210) cx += V.w + 420;
      const cy = V.h * (0.06 + (i % 4) * 0.055);
      const s = 0.7 + (i % 3) * 0.35;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 52 * s, 15 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 34 * s, cy + 6 * s, 30 * s, 11 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 36 * s, cy + 6 * s, 32 * s, 12 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Three mountain ridges, far to near, each parallax-shifted by the camera.
    const ridges = [
      { col: 'rgb(168,189,214)', amp: 46, par: 0.12, base: 0 },
      { col: 'rgb(125,156,192)', amp: 64, par: 0.3, base: 14 },
      { col: 'rgb(91,126,166)', amp: 82, par: 0.55, base: 30 },
    ];
    for (const ridge of ridges) {
      ctx.fillStyle = ridge.col;
      ctx.beginPath();
      ctx.moveTo(-4, V.horizon + 2);
      for (let sx = -4; sx <= V.w + 4; sx += 16) {
        const wx = sx + cam.x * ridge.par + cam.z * ridge.par * 0.6;
        const peak = Math.abs(Math.sin(wx * 0.006) * 0.7 + Math.sin(wx * 0.013 + 2.1) * 0.5 + Math.sin(wx * 0.029 + 4.4) * 0.3);
        ctx.lineTo(sx, V.horizon - ridge.base - peak * ridge.amp);
      }
      ctx.lineTo(V.w + 4, V.horizon + 2);
      ctx.closePath();
      ctx.fill();
    }
  }

  /** The ground: perspective field strips with a river, far to near. */
  function drawGround(ctx, cam, V) {
    // Base fill under the horizon: the far field haze, so no gap shows
    // between the farthest strip and the horizon line.
    ctx.fillStyle = 'rgb(122,158,110)';
    ctx.fillRect(0, V.horizon, V.w, V.h - V.horizon);

    const zFar = cam.z + 1500;
    const zNear = cam.z + 24;
    const step = 46;
    const xHalf = 640;
    const xStep = 106;
    for (let z0 = zFar; z0 > zNear; z0 -= step) {
      const z1 = z0 - step;
      const depthT = Math.min(1, (z0 - cam.z) / 1500);
      for (let x0 = -xHalf; x0 < xHalf; x0 += xStep) {
        const x1 = x0 + xStep;
        const mx = (x0 + x1) / 2;
        const mz = (z0 + z1) / 2;
        const a = project(cam, x0, heightAt(x0, z0), z0, V);
        const b = project(cam, x1, heightAt(x1, z0), z0, V);
        const c = project(cam, x1, heightAt(x1, z1), z1, V);
        const d = project(cam, x0, heightAt(x0, z1), z1, V);
        if (!a || !b || !c || !d) continue;
        let col;
        const checker = (Math.floor(mx / 130) + Math.floor(mz / 130)) % 2 === 0;
        col = checker ? FIELD_A : (Math.floor(mx / 260) % 2 === 0 ? FIELD_B : FIELD_C);
        ctx.fillStyle = mix(col, SKY_HORIZON, depthT * 0.55);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.lineTo(d.x, d.y);
        ctx.closePath();
        ctx.fill();
      }
    }
    // The river as its own smooth band, drawn over the fields.
    for (let z0 = zFar; z0 > zNear; z0 -= step) {
      const z1 = z0 - step;
      const depthT = Math.min(1, (z0 - cam.z) / 1500);
      const rx0 = riverX(z0);
      const rx1 = riverX(z1);
      const a = project(cam, rx0 - 13, heightAt(rx0, z0) + 0.3, z0, V);
      const b = project(cam, rx0 + 13, heightAt(rx0, z0) + 0.3, z0, V);
      const c = project(cam, rx1 + 13, heightAt(rx1, z1) + 0.3, z1, V);
      const d = project(cam, rx1 - 13, heightAt(rx1, z1) + 0.3, z1, V);
      if (!a || !b || !c || !d) continue;
      ctx.fillStyle = mix(RIVER, SKY_HORIZON, depthT * 0.5);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.closePath();
      ctx.fill();
    }
  }

  /** A runway: asphalt slab, edge lines, centreline dashes, threshold chevrons. */
  function drawRunway(ctx, cam, V, runway) {
    const hw = RUNWAY_HALF_WIDTH;
    // Clip the near end to just ahead of the camera so a strip the plane
    // is already rolling on still draws instead of vanishing.
    const zNear = Math.max(runway.z0, cam.z + 8);
    if (zNear >= runway.z1) return;
    const corners = [
      project(cam, runway.x - hw, 0.4, zNear, V),
      project(cam, runway.x + hw, 0.4, zNear, V),
      project(cam, runway.x + hw, 0.4, runway.z1, V),
      project(cam, runway.x - hw, 0.4, runway.z1, V),
    ];
    if (corners.some((p) => !p)) return;
    ctx.fillStyle = '#3d4148';
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
    ctx.closePath();
    ctx.fill();
    // Edge lines.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    ctx.lineTo(corners[3].x, corners[3].y);
    ctx.moveTo(corners[1].x, corners[1].y);
    ctx.lineTo(corners[2].x, corners[2].y);
    ctx.stroke();
    // Centreline dashes.
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let z = runway.z0 + 30; z < runway.z1 - 20; z += 60) {
      const p1 = project(cam, runway.x - 1.2, 0.6, z, V);
      const p2 = project(cam, runway.x + 1.2, 0.6, z, V);
      const p3 = project(cam, runway.x + 1.2, 0.6, z + 26, V);
      const p4 = project(cam, runway.x - 1.2, 0.6, z + 26, V);
      if (!p1 || !p2 || !p3 || !p4) continue;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineTo(p3.x, p3.y);
      ctx.lineTo(p4.x, p4.y);
      ctx.closePath();
      ctx.fill();
    }
    // Threshold chevrons at the near end.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    for (let k = -2; k <= 2; k++) {
      const pA = project(cam, runway.x + k * 9 - 3.4, 0.6, runway.z0 + 14, V);
      const pB = project(cam, runway.x + k * 9, 0.6, runway.z0 + 26, V);
      const pC = project(cam, runway.x + k * 9 + 3.4, 0.6, runway.z0 + 14, V);
      if (!pA || !pB || !pC) continue;
      ctx.beginPath();
      ctx.moveTo(pA.x, pA.y);
      ctx.lineTo(pB.x, pB.y);
      ctx.lineTo(pC.x, pC.y);
      ctx.stroke();
    }
  }

  /** The target rings: the next one glows gold, the rest cyan, passed ones green. */
  function drawRings(ctx, cam, V, rings, nextIndex, time) {
    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i];
      const centre = project(cam, ring.x, ring.y, ring.z, V);
      if (!centre) continue;
      const radius = Math.max(3, ring.r * centre.s);
      // A faint guide line from the ring down to the ground.
      const foot = project(cam, ring.x, heightAt(ring.x, ring.z) + 0.5, ring.z, V);
      if (foot) {
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(centre.x, centre.y + radius);
        ctx.lineTo(foot.x, foot.y);
        ctx.stroke();
      }
      let col;
      if (ring.passed) col = '#3ddc84';
      else if (ring.missed) col = '#8a94a6';
      else if (i === nextIndex) col = '#ffc53d';
      else col = '#39c5d8';
      ctx.save();
      ctx.shadowColor = col;
      ctx.shadowBlur = i === nextIndex ? 22 + 8 * Math.sin(time * 4) : 10;
      ctx.strokeStyle = col;
      ctx.lineWidth = i === nextIndex ? 7 : 5;
      ctx.globalAlpha = ring.passed ? 0.45 : ring.missed ? 0.3 : 0.95;
      ctx.beginPath();
      ctx.arc(centre.x, centre.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(centre.x, centre.y, radius * 0.82, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      if (i === nextIndex) {
        ctx.fillStyle = '#fff3c4';
        ctx.font = 'bold 15px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('RING ' + (i + 1) + ' / ' + rings.length, centre.x, centre.y - radius - 12);
      }
    }
  }

  return { RUNWAYS, RUNWAY_HALF_WIDTH, makeRings, heightAt, runwayAt, riverX, project, drawSky, drawGround, drawRunway, drawRings };
})();
