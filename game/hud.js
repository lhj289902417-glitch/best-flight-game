/* Skyline Courier — HUD and instruments.
 * Everything the pilot reads: compass strip, digital speed and altitude,
 * fuel and throttle bars, an artificial horizon, airspeed and altimeter
 * dials, score, messages, and the menu / pause / end screens. */
'use strict';

const Hud = (function () {
  /** A round bezel with a soft glow, the base of every dial. */
  function bezel(ctx, x, y, r) {
    ctx.save();
    ctx.shadowColor = 'rgba(120,200,255,0.55)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#141a24';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#8fb8d8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r - 4, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(143,184,216,0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  /** Artificial horizon: sky and ground roll with the plane, pitch shifts them. */
  function drawAttitude(ctx, x, y, r, roll, pitch) {
    bezel(ctx, x, y, r);
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r - 5, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(x, y);
    ctx.rotate(-roll);
    const pitchPx = Math.max(-r, Math.min(r, pitch * r * 1.6));
    ctx.fillStyle = '#3f7fc4';
    ctx.fillRect(-r - 4, -r - 4 + pitchPx, r * 2 + 8, r + 4 - pitchPx);
    ctx.fillStyle = '#7a5a34';
    ctx.fillRect(-r - 4, pitchPx, r * 2 + 8, r + 4 - pitchPx);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r, pitchPx);
    ctx.lineTo(r, pitchPx);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    for (const off of [-0.5, 0.5]) {
      ctx.beginPath();
      ctx.moveTo(-r * 0.45, pitchPx + off * r * 0.7);
      ctx.lineTo(r * 0.45, pitchPx + off * r * 0.7);
      ctx.stroke();
    }
    ctx.restore();
    // Fixed aircraft symbol: it never rolls.
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.55, y);
    ctx.lineTo(x - r * 0.12, y);
    ctx.moveTo(x + r * 0.12, y);
    ctx.lineTo(x + r * 0.55, y);
    ctx.moveTo(x, y - 3);
    ctx.lineTo(x, y + 3);
    ctx.stroke();
    ctx.fillStyle = '#cfe6ff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ATTITUDE', x, y + r + 16);
  }

  /** A round dial with ticks and a needle. value is 0..max. */
  function drawDial(ctx, x, y, r, value, max, label, unit) {
    bezel(ctx, x, y, r);
    ctx.fillStyle = '#dfe9f5';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i <= 10; i++) {
      const a = -Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
      const major = i % 5 === 0;
      const r1 = r - (major ? 12 : 8);
      const r2 = r - 5;
      ctx.strokeStyle = major ? '#e8f2ff' : 'rgba(232,242,255,0.55)';
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
      ctx.lineTo(x + Math.cos(a) * r2, y + Math.sin(a) * r2);
      ctx.stroke();
      if (major) {
        ctx.fillText(String(Math.round((max * i) / 10)), x + Math.cos(a) * (r - 22), y + Math.sin(a) * (r - 22) + 4);
      }
    }
    const frac = Math.max(0, Math.min(1, value / max));
    const angle = -Math.PI * 0.75 + frac * Math.PI * 1.5;
    ctx.strokeStyle = '#ff5d3d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * (r - 14), y + Math.sin(angle) * (r - 14));
    ctx.stroke();
    ctx.fillStyle = '#e8f2ff';
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cfe6ff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(label, x, y + r + 16);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = '#9fc4e8';
    ctx.fillText(unit, x, y + r + 30);
  }

  /** Heading compass strip across the top centre. */
  function drawCompass(ctx, V, headingDeg) {
    const cx = V.cx;
    const top = 14;
    const w = 420;
    const h = 34;
    ctx.fillStyle = 'rgba(10,16,28,0.55)';
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, top, w, h, 8);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, top, w, h, 8);
    ctx.clip();
    const pxPerDeg = 3.2;
    let hdg = ((headingDeg % 360) + 360) % 360;
    for (let d = -60; d <= 60; d += 5) {
      const deg = Math.round(hdg + d);
      const norm = ((deg % 360) + 360) % 360;
      const x = cx + d * pxPerDeg;
      const major = norm % 30 === 0;
      ctx.strokeStyle = major ? '#e8f2ff' : 'rgba(232,242,255,0.4)';
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(x, top + (major ? 8 : 14));
      ctx.lineTo(x, top + 22);
      ctx.stroke();
      if (major) {
        const names = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
        ctx.fillStyle = '#e8f2ff';
        ctx.font = 'bold 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(names[norm] || String(norm), x, top + 32 - 4);
      }
    }
    ctx.restore();
    // Centre caret and digital heading.
    ctx.fillStyle = '#ffc53d';
    ctx.beginPath();
    ctx.moveTo(cx - 7, top + h + 2);
    ctx.lineTo(cx + 7, top + h + 2);
    ctx.lineTo(cx, top + h + 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e8f2ff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.round(hdg)).padStart(3, '0') + '°', cx, top + h + 26);
  }

  /** A labelled bar (fuel, throttle). */
  function drawBar(ctx, x, y, w, frac, label, col) {
    ctx.fillStyle = 'rgba(10,16,28,0.55)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, 16, 5);
    ctx.fill();
    ctx.fillStyle = col;
    const inner = Math.max(0, Math.min(1, frac)) * (w - 4);
    if (inner > 2) {
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 2, inner, 12, 4);
      ctx.fill();
    }
    ctx.fillStyle = '#e8f2ff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x, y - 6);
  }

  /** A dark translucent panel behind a block of text. */
  function panel(ctx, x, y, w, h) {
    ctx.fillStyle = 'rgba(10,16,28,0.55)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
  }

  /** The in-flight HUD. panelTop is set in cockpit view; null in chase view. */
  function draw(ctx, S, V, panelTop) {
    const p = S.plane;
    const speedKts = Math.round(p.speed * 1.94);
    const altFt = Math.round((p.y - Terrain.heightAt(p.x, p.z)) * 3.28 + Terrain.heightAt(p.x, p.z) * 3.28);
    const headingDeg = ((-p.heading * 180) / Math.PI % 360 + 360) % 360;

    // Top-left: score, rings, best.
    panel(ctx, 14, 12, 208, 78);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffc53d';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('SCORE ' + S.score, 26, 38);
    ctx.fillStyle = '#e8f2ff';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText('RINGS  ' + S.ringsPassed + ' / ' + S.rings.length, 26, 60);
    ctx.fillStyle = '#9fc4e8';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('BEST  ' + S.best, 26, 78);

    drawCompass(ctx, V, headingDeg);

    // Top-right: fuel, throttle, speed, altitude.
    panel(ctx, V.w - 222, 12, 208, 78);
    drawBar(ctx, V.w - 210, 44, 184, p.fuel / 100, 'FUEL', p.fuel < 25 ? '#ff5d3d' : '#3ddc84');
    drawBar(ctx, V.w - 210, 72, 184, p.throttle, 'THROTTLE', '#39c5d8');
    ctx.fillStyle = '#e8f2ff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(speedKts + ' kt', V.w - 26, 38);
    ctx.fillStyle = '#9fc4e8';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('ALT ' + altFt + ' ft', V.w - 26, 60);

    // Bottom instruments: on the cockpit panel, or floating in chase view.
    const gy = panelTop ? panelTop + (V.h - panelTop) / 2 - 6 : V.h - 96;
    drawAttitude(ctx, 92, gy, 52, p.roll, p.pitch);
    drawDial(ctx, V.w - 190, gy, 52, p.speed, 110, 'AIRSPEED', 'm/s ' + Math.round(p.speed));
    drawDial(ctx, V.w - 76, gy, 52, Math.min(300, p.y), 300, 'ALTITUDE', Math.round(p.y) + ' m');

    // Stall warning.
    if (p.stalled && S.mode === 'flying' && Math.floor(S.time * 3) % 2 === 0) {
      ctx.fillStyle = '#ff5d3d';
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('STALL — LOWER THE NOSE, ADD POWER', V.cx, V.h * 0.3);
    }

    // Centre message.
    if (S.message && S.messageTimer > 0) {
      ctx.fillStyle = 'rgba(10,16,28,0.6)';
      const tw = ctx.measureText(S.message).width;
      ctx.beginPath();
      ctx.roundRect(V.cx - tw / 2 - 18, V.h * 0.2 - 26, tw + 36, 38, 10);
      ctx.fill();
      ctx.fillStyle = '#fff3c4';
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(S.message, V.cx, V.h * 0.2);
    }

    // Low fuel warning.
    if (p.fuel < 25 && p.fuel > 0 && S.mode === 'flying') {
      ctx.fillStyle = '#ff9d3d';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('LOW FUEL — FLY THROUGH A RING TO TOP UP', V.cx, V.h * 0.86);
    }
  }

  /** A full-screen dim with a centred card. */
  function overlay(ctx, V, title, lines, accent) {
    ctx.fillStyle = 'rgba(8,12,24,0.55)';
    ctx.fillRect(0, 0, V.w, V.h);
    const cw = 620;
    const ch = 150 + lines.length * 30;
    const x = V.cx - cw / 2;
    const y = V.h * 0.5 - ch / 2;
    ctx.fillStyle = 'rgba(12,18,32,0.88)';
    ctx.beginPath();
    ctx.roundRect(x, y, cw, ch, 16);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, V.cx, y + 62);
    ctx.fillStyle = '#e8f2ff';
    ctx.font = '17px system-ui, sans-serif';
    lines.forEach((line, i) => {
      ctx.fillText(line, V.cx, y + 104 + i * 30);
    });
  }

  function drawMenu(ctx, V, best) {
    ctx.fillStyle = 'rgba(8,12,24,0.45)';
    ctx.fillRect(0, 0, V.w, V.h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffc53d';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('SKYLINE COURIER', V.cx, V.h * 0.3);
    ctx.fillStyle = '#e8f2ff';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Fly the mail run: six rings, one mountain valley, and a strip to land on.', V.cx, V.h * 0.3 + 40);
    ctx.fillStyle = '#9fc4e8';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('W / S — throttle      ↑ / ↓ — climb and descend      ← / → — bank and turn', V.cx, V.h * 0.3 + 84);
    ctx.fillText('C — cockpit view      P — pause      M — mute      R — fly again', V.cx, V.h * 0.3 + 110);
    ctx.fillText('Mind your speed: too slow and the wing stalls. Too steep a bank and you sink.', V.cx, V.h * 0.3 + 136);
    ctx.fillText('Rings top up your fuel. Land gently on the far strip to finish the run.', V.cx, V.h * 0.3 + 162);
    if (best > 0) {
      ctx.fillStyle = '#ffc53d';
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.fillText('BEST SCORE  ' + best, V.cx, V.h * 0.3 + 196);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    const pulse = 0.65 + 0.35 * Math.sin(Date.now() / 350);
    ctx.globalAlpha = pulse;
    ctx.fillText('CLICK OR PRESS ENTER TO FLY', V.cx, V.h * 0.3 + 244);
    ctx.globalAlpha = 1;
  }

  function drawPaused(ctx, V) {
    overlay(ctx, V, 'PAUSED', ['Press P or click to keep flying.', 'C switches between chase and cockpit view.'], '#39c5d8');
  }

  function drawCrashed(ctx, V, reason, score, best) {
    overlay(ctx, V, 'CRASHED', [reason, 'Score ' + score + '   ·   Best ' + best, 'Press R to fly again.'], '#ff5d3d');
  }

  function drawLanded(ctx, V, score, best) {
    overlay(ctx, V, 'DELIVERED!', ['You landed the mail run on the far strip.', 'Score ' + score + '   ·   Best ' + best, 'Press R to fly another run.'], '#3ddc84');
  }

  return { draw, drawMenu, drawPaused, drawCrashed, drawLanded };
})();
