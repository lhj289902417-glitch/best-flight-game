/* Skyline Courier — the aircraft itself.
 * A hand-drawn propeller courier plane: cream fuselage, orange stripes,
 * red and green navigation lights, a spinning prop disc. Chase view shows
 * the plane from behind and above; cockpit view shows the nose and panel. */
'use strict';

const Plane = (function () {
  const CREAM = '#f6ead2';
  const ORANGE = '#e8722a';
  const DARK = '#2c3242';
  const CANOPY = '#274b63';

  /** Soft shadow of the plane on the ground below it. */
  function drawShadow(ctx, cam, V, p) {
    const ground = Terrain.heightAt(p.x, p.z);
    const foot = Terrain.project(cam, p.x, ground + 0.6, p.z + 6, V);
    if (!foot) return;
    const size = Math.max(6, 2600 / Math.max(20, p.y - ground));
    ctx.fillStyle = 'rgba(20,30,20,0.28)';
    ctx.beginPath();
    ctx.ellipse(foot.x, foot.y, size, size * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  /** The plane in chase view, centred near the middle of the screen. */
  function drawChase(ctx, V, p, time) {
    const px = V.cx + p.roll * 46;
    const py = V.h * 0.58 - p.pitch * 90;
    const scale = 1 + Math.max(0, Math.min(0.25, (p.speed - 40) * 0.004));
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(p.roll * 0.9);
    ctx.scale(scale, scale);
    ctx.lineJoin = 'round';

    // Main wings, seen from behind and slightly above.
    ctx.fillStyle = ORANGE;
    ctx.beginPath();
    ctx.moveTo(-118, 6);
    ctx.quadraticCurveTo(-118, -12, -96, -14);
    ctx.lineTo(-16, -8);
    ctx.lineTo(16, -8);
    ctx.lineTo(96, -14);
    ctx.quadraticCurveTo(118, -12, 118, 6);
    ctx.lineTo(96, 12);
    ctx.lineTo(-96, 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.moveTo(-104, 2);
    ctx.lineTo(-14, -4);
    ctx.lineTo(14, -4);
    ctx.lineTo(104, 2);
    ctx.lineTo(96, 10);
    ctx.lineTo(-96, 10);
    ctx.closePath();
    ctx.fill();

    // Tailplane and fin.
    ctx.fillStyle = ORANGE;
    ctx.beginPath();
    ctx.moveTo(-34, 52);
    ctx.lineTo(-30, 34);
    ctx.lineTo(30, 34);
    ctx.lineTo(34, 52);
    ctx.lineTo(0, 58);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = DARK;
    ctx.beginPath();
    ctx.moveTo(-4, 58);
    ctx.lineTo(-9, 26);
    ctx.lineTo(0, 16);
    ctx.lineTo(9, 26);
    ctx.lineTo(4, 58);
    ctx.closePath();
    ctx.fill();

    // Fuselage, tapering toward the nose at the top of the screen.
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.moveTo(-15, 58);
    ctx.quadraticCurveTo(-19, 10, -11, -34);
    ctx.quadraticCurveTo(-8, -52, 0, -54);
    ctx.quadraticCurveTo(8, -52, 11, -34);
    ctx.quadraticCurveTo(19, 10, 15, 58);
    ctx.quadraticCurveTo(0, 64, -15, 58);
    ctx.closePath();
    ctx.fill();
    // Orange cheatline along the fuselage.
    ctx.fillStyle = ORANGE;
    ctx.beginPath();
    ctx.moveTo(-13, 44);
    ctx.quadraticCurveTo(-15, 8, -9, -30);
    ctx.lineTo(-4, -30);
    ctx.quadraticCurveTo(-9, 8, -7, 44);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(13, 44);
    ctx.quadraticCurveTo(15, 8, 9, -30);
    ctx.lineTo(4, -30);
    ctx.quadraticCurveTo(9, 8, 7, 44);
    ctx.closePath();
    ctx.fill();

    // Canopy.
    ctx.fillStyle = CANOPY;
    ctx.beginPath();
    ctx.ellipse(0, -18, 8.5, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.ellipse(-2.5, -24, 3, 6, -0.3, 0, Math.PI * 2);
    ctx.fill();

    // Propeller disc at the nose, spinning.
    const propAngle = time * 28;
    ctx.save();
    ctx.translate(0, -56);
    ctx.rotate(propAngle);
    ctx.fillStyle = 'rgba(60,60,70,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 4, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#c9402e';
    ctx.beginPath();
    ctx.arc(0, -56, 5, 0, Math.PI * 2);
    ctx.fill();

    // Navigation lights: red left, green right, glowing.
    ctx.save();
    ctx.shadowBlur = 14;
    ctx.shadowColor = '#ff3b30';
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath();
    ctx.arc(-116, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = '#34d17b';
    ctx.fillStyle = '#34d17b';
    ctx.beginPath();
    ctx.arc(116, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  /** Cockpit view: nose, glareshield, pillars and the instrument panel. */
  function drawCockpit(ctx, V, p, time) {
    // Nose cone, low centre, peeking above the panel.
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.moveTo(V.cx - 150, V.h);
    ctx.quadraticCurveTo(V.cx - 90, V.h * 0.76, V.cx, V.h * 0.68);
    ctx.quadraticCurveTo(V.cx + 90, V.h * 0.76, V.cx + 150, V.h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = ORANGE;
    ctx.beginPath();
    ctx.moveTo(V.cx - 150, V.h);
    ctx.quadraticCurveTo(V.cx - 90, V.h * 0.8, V.cx, V.h * 0.74);
    ctx.quadraticCurveTo(V.cx + 90, V.h * 0.8, V.cx + 150, V.h);
    ctx.closePath();
    ctx.fill();
    // Spinning prop, seen over the nose.
    const propAngle = time * 28;
    ctx.save();
    ctx.translate(V.cx, V.h * 0.64);
    ctx.rotate(propAngle);
    ctx.fillStyle = 'rgba(60,60,70,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 5, 44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Windscreen pillars.
    ctx.fillStyle = '#20242e';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(V.w * 0.055, 0);
    ctx.lineTo(V.w * 0.16, V.h * 0.72);
    ctx.lineTo(V.w * 0.11, V.h * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(V.w, 0);
    ctx.lineTo(V.w * 0.945, 0);
    ctx.lineTo(V.w * 0.84, V.h * 0.72);
    ctx.lineTo(V.w * 0.89, V.h * 0.72);
    ctx.closePath();
    ctx.fill();

    // Glareshield and instrument panel.
    const panelTop = V.h * 0.72;
    const grad = ctx.createLinearGradient(0, panelTop, 0, V.h);
    grad.addColorStop(0, '#2a2f3a');
    grad.addColorStop(1, '#171a21');
    ctx.fillStyle = grad;
    ctx.fillRect(0, panelTop, V.w, V.h - panelTop);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, panelTop, V.w, 3);
    // Panel screws and a row of small indicator lights.
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    for (const sx of [18, V.w - 18]) {
      ctx.beginPath();
      ctx.arc(sx, panelTop + 14, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    const lights = ['#3ddc84', '#ffc53d', '#39c5d8'];
    lights.forEach(function (col, i) {
      ctx.save();
      ctx.shadowColor = col;
      ctx.shadowBlur = 8;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(V.cx - 24 + i * 24, panelTop + 16, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
    return panelTop;
  }

  return { drawShadow, drawChase, drawCockpit };
})();
