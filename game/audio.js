/* Skyline Courier — sound, synthesised live with WebAudio.
 * No audio files: an engine hum that follows the throttle, a chime for
 * each ring, a thud for landing and noise for a crash. Silent until the
 * player first interacts, so screenshots stay quiet. */
'use strict';

const AudioEngine = (function () {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let windGain = null;
  let muted = false;
  let started = false;

  /** Create the context on the first user gesture; safe to call any time. */
  function ensure() {
    if (started) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineOsc2.frequency.value = 110;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineOsc.connect(filter);
      engineOsc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      engineOsc2.start();

      // Wind: looped noise through a bandpass.
      const len = ctx.sampleRate;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 500;
      band.Q.value = 0.6;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      noise.connect(band);
      band.connect(windGain);
      windGain.connect(ctx.destination);
      noise.start();
      started = true;
    } catch (e) {
      started = false;
    }
  }

  /** Engine hum and wind follow throttle and speed; called every frame. */
  function setEngine(throttle, speed, flying) {
    if (!started || !ctx) return;
    const t = ctx.currentTime;
    const level = muted ? 0 : flying ? 0.05 + throttle * 0.075 : 0.02;
    engineGain.gain.setTargetAtTime(level, t, 0.1);
    engineOsc.frequency.setTargetAtTime(48 + throttle * 70 + speed * 0.25, t, 0.1);
    engineOsc2.frequency.setTargetAtTime(96 + throttle * 140 + speed * 0.5, t, 0.1);
    windGain.gain.setTargetAtTime(muted ? 0 : Math.min(0.09, speed * 0.0009), t, 0.15);
  }

  /** A short two-note chime. */
  function chime() {
    if (!started || !ctx || muted) return;
    const t = ctx.currentTime;
    [660, 990].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, t + i * 0.09);
      gain.gain.linearRampToValueAtTime(0.22, t + i * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.09 + 0.5);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + i * 0.09);
      osc.stop(t + i * 0.09 + 0.55);
    });
  }

  /** A soft thud for a good landing. */
  function thud() {
    if (!started || !ctx || muted) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.25);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.4, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.32);
  }

  /** A burst of filtered noise for a crash. */
  function crash() {
    if (!started || !ctx || muted) return;
    const t = ctx.currentTime;
    const len = ctx.sampleRate * 0.7;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    const gain = ctx.createGain();
    gain.gain.value = 0.5;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);
    setEngine(0, 0, false);
  }

  function setMuted(m) {
    muted = m;
    if (started && ctx) setEngine(0, 0, false);
  }

  function isMuted() {
    return muted;
  }

  return { ensure, setEngine, chime, thud, crash, setMuted, isMuted };
})();
