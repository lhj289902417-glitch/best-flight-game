/* Skyline Courier — boot, input, main loop and the render pipeline.
 * The game runs on one 1280x800 canvas, scaled by CSS to the window.
 * ?shot=takeoff|rings|landing|cockpit poses the game for a screenshot:
 * the scene is rendered once, frozen, with the plane, terrain, runway,
 * rings, instruments and HUD all in frame. */
'use strict';

(function () {
  const W = 1280;
  const H = 800;
  const V = { w: W, h: H, cx: W / 2, horizon: Math.round(H * 0.42), focal: 650 };

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    document.getElementById('fallback').style.display = 'block';
    return;
  }

  function loadBest() {
    try {
      return Number(window.localStorage.getItem('skyline-courier-best') || 0) || 0;
    } catch (e) {
      return 0;
    }
  }

  function saveBest(v) {
    try {
      window.localStorage.setItem('skyline-courier-best', String(v));
    } catch (e) {
      /* storage unavailable (file:// in some browsers); the game plays on */
    }
  }

  const S = {
    mode: 'menu', // menu | flying | paused | crashed | landed
    view: 'chase', // chase | cockpit
    time: 0,
    score: 0,
    ringsPassed: 0,
    rings: Terrain.makeRings(),
    plane: Flight.createStart(),
    best: loadBest(),
    message: '',
    messageTimer: 0,
    crashReason: '',
    shot: null, // frozen screenshot pose, when set
  };

  const keys = {};
  const input = {
    throttleUp: false,
    throttleDown: false,
    pitchUp: false,
    pitchDown: false,
    bankLeft: false,
    bankRight: false,
  };

  function readInput() {
    input.throttleUp = !!keys.KeyW;
    input.throttleDown = !!keys.KeyS;
    input.pitchUp = !!keys.ArrowUp;
    input.pitchDown = !!keys.ArrowDown;
    input.bankLeft = !!keys.ArrowLeft;
    input.bankRight = !!keys.ArrowRight;
  }

  function startRun() {
    S.plane = Flight.createStart();
    S.rings = Terrain.makeRings();
    S.score = 0;
    S.ringsPassed = 0;
    S.message = 'Full throttle, lift off past 34 m/s — follow the rings.';
    S.messageTimer = 6;
    S.crashReason = '';
    S.mode = 'flying';
    AudioEngine.ensure();
  }

  function endRun(crashed, reason) {
    if (crashed) {
      S.mode = 'crashed';
      S.crashReason = reason;
      AudioEngine.crash();
    } else {
      S.mode = 'landed';
      AudioEngine.thud();
    }
    if (S.score > S.best) {
      S.best = S.score;
      saveBest(S.best);
    }
  }

  function showMessage(text, seconds) {
    S.message = text;
    S.messageTimer = seconds;
  }

  window.addEventListener('keydown', function (e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys[e.code] = true;
    AudioEngine.ensure();
    if (e.code === 'Enter' && S.mode === 'menu') startRun();
    if (e.code === 'KeyR' && (S.mode === 'crashed' || S.mode === 'landed' || S.mode === 'paused')) startRun();
    if (e.code === 'KeyP' && (S.mode === 'flying' || S.mode === 'paused')) {
      S.mode = S.mode === 'flying' ? 'paused' : 'flying';
    }
    if (e.code === 'KeyC' && S.mode !== 'menu') S.view = S.view === 'chase' ? 'cockpit' : 'chase';
    if (e.code === 'KeyM') AudioEngine.setMuted(!AudioEngine.isMuted());
  });
  window.addEventListener('keyup', function (e) {
    keys[e.code] = false;
  });

  canvas.addEventListener('mousedown', function () {
    AudioEngine.ensure();
    if (S.mode === 'menu') startRun();
    else if (S.mode === 'paused') S.mode = 'flying';
    else if (S.mode === 'crashed' || S.mode === 'landed') startRun();
    else if (S.mode === 'flying') S.view = S.view === 'chase' ? 'cockpit' : 'chase';
  });

  /** Camera behind the plane, looking along its heading (chase view). */
  function chaseCamera(p) {
    const back = 30;
    return {
      x: p.x - Math.sin(p.heading) * back,
      y: p.y + 7,
      z: p.z - Math.cos(p.heading) * back,
      heading: p.heading,
    };
  }

  /** Camera at the pilot's eyes (cockpit view). */
  function cockpitCamera(p) {
    return { x: p.x, y: p.y + 1.6, z: p.z + 2, heading: p.heading };
  }

  function render() {
    const p = S.plane;
    // The menu is a scenic backdrop: the valley from mid-flight, rings ahead.
    const cam = S.mode === 'menu'
      ? { x: -40, y: 128, z: 1120, heading: 0.06 }
      : S.view === 'cockpit' ? cockpitCamera(p) : chaseCamera(p);

    Terrain.drawSky(ctx, V, S.time, cam);
    Terrain.drawGround(ctx, cam, V);
    const runways = Terrain.RUNWAYS.slice().sort(function (a, b) {
      return (b.z0 + b.z1) / 2 - (a.z0 + a.z1) / 2;
    });
    runways.forEach(function (r) {
      Terrain.drawRunway(ctx, cam, V, r);
    });
    // In the menu backdrop no ring is "next": all read cyan, no label over the title.
    const nextIndex = S.mode === 'menu'
      ? S.rings.length
      : S.rings.findIndex(function (r) {
          return !r.passed && !r.missed;
        });
    Terrain.drawRings(ctx, cam, V, S.rings, nextIndex < 0 ? S.rings.length : nextIndex, S.time);

    let panelTop = null;
    if (S.view === 'cockpit') {
      panelTop = Plane.drawCockpit(ctx, V, p, S.time);
    } else {
      Plane.drawShadow(ctx, cam, V, p);
      if (S.mode !== 'menu' || p.speed > 1) Plane.drawChase(ctx, V, p, S.time);
      else Plane.drawChase(ctx, V, p, S.time);
    }

    if (S.mode !== 'menu') Hud.draw(ctx, S, V, panelTop);
    if (S.mode === 'menu') Hud.drawMenu(ctx, V, S.best);
    if (S.mode === 'paused') Hud.drawPaused(ctx, V);
    if (S.mode === 'crashed') Hud.drawCrashed(ctx, V, S.crashReason, S.score, S.best);
    if (S.mode === 'landed') Hud.drawLanded(ctx, V, S.score, S.best);
  }

  function update(dt) {
    S.time += dt;
    if (S.messageTimer > 0) S.messageTimer -= dt;
    if (S.mode !== 'flying') return;
    readInput();
    const ev = Flight.update(S.plane, input, dt, Terrain, S.rings);
    if (ev.liftedOff) showMessage('Airborne! Steer for the gold ring.', 4);
    if (ev.ringPassed >= 0) {
      S.ringsPassed++;
      S.score += 100;
      AudioEngine.chime();
      const left = S.rings.length - S.ringsPassed - S.rings.filter(function (r) { return r.missed; }).length;
      showMessage(
        left > 0 ? 'Ring ' + S.ringsPassed + ' of ' + S.rings.length + ' — +100, fuel topped up.' : 'Last ring! Land on the far strip.',
        4
      );
    }
    if (ev.ringMissed >= 0) {
      showMessage('Ring missed — on to the next one.', 3);
    }
    if (ev.landed) {
      const bonus = 500 + Math.round(S.plane.fuel) * 5;
      S.score += bonus;
      showMessage('Landed! +' + bonus + ' for the delivery.', 4);
      endRun(false, '');
    } else if (ev.crashed) {
      endRun(true, ev.crashReason);
    }
    AudioEngine.setEngine(S.plane.throttle, S.plane.speed, S.mode === 'flying');
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (!S.shot) update(dt);
    render();
    requestAnimationFrame(frame);
  }

  /** Screenshot poses from ?shot= : a frozen mid-flight scene. */
  function applyShot() {
    const params = new URLSearchParams(window.location.search);
    const shot = params.get('shot');
    if (!shot) return;
    S.shot = shot;
    S.mode = 'flying';
    const p = S.plane;
    p.onGround = false;
    if (shot === 'takeoff') {
      p.x = 0; p.y = 1.2; p.z = 150; p.heading = 0; p.pitch = 0.08; p.roll = 0;
      p.speed = 38; p.throttle = 0.9; p.fuel = 96; p.onGround = true;
      S.score = 0;
      showMessage('Full throttle — lift off past 34 m/s.', 99);
    } else if (shot === 'rings') {
      p.x = -40; p.y = 112; p.z = 1180; p.heading = 0.06; p.pitch = 0.02; p.roll = -0.12;
      p.speed = 62; p.throttle = 0.72; p.fuel = 78;
      S.rings[0].passed = true;
      S.ringsPassed = 1;
      S.score = 100;
      showMessage('Ring 1 of 6 — +100, fuel topped up.', 99);
    } else if (shot === 'landing') {
      p.x = 4; p.y = 55; p.z = 3300; p.heading = 0; p.pitch = -0.07; p.roll = 0;
      p.speed = 48; p.throttle = 0.42; p.fuel = 52;
      S.rings.forEach(function (r) { r.passed = true; });
      S.ringsPassed = 6;
      S.score = 600;
      showMessage('Final approach — gentle on the far strip.', 99);
    } else if (shot === 'cockpit') {
      S.view = 'cockpit';
      p.x = -30; p.y = 128; p.z = 1150; p.heading = 0.04; p.pitch = 0.03; p.roll = -0.08;
      p.speed = 66; p.throttle = 0.78; p.fuel = 81;
      S.rings[0].passed = true;
      S.ringsPassed = 1;
      S.score = 100;
      showMessage('Ring 1 of 6 — +100, fuel topped up.', 99);
    }
    S.messageTimer = 99;
  }

  applyShot();
  render(); // paint one frame immediately so a screenshot never catches a blank canvas
  requestAnimationFrame(frame);
})();
