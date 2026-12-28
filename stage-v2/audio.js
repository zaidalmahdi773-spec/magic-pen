'use strict';

// Lightweight procedural Web Audio synthesizer for "وادي الحبر".
// Pure browser audio, zero external assets, safe if AudioContext is unavailable.

const AudioFx = (function () {
  let ctx = null;
  let muted = false;
  let noiseBuf = null;
  let lastBrushT = 0;
  // Noise is cosmetic only; keep it on its own deterministic stream.
  const noiseRng = new Rng(0x51ee7);

  function ensure() {
    if (muted) return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      try {
        ctx = new AC();
      } catch (e) {
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      try { ctx.resume(); } catch (e) { /* ignore */ }
    }
    if (!noiseBuf && ctx) {
      const len = Math.floor(ctx.sampleRate * 0.5);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = noiseRng.next() * 2 - 1;
    }
    return ctx;
  }

  function tone(freqA, freqB, dur, type, vol, delay = 0) {
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(Math.max(30, freqA), t0);
    if (freqB !== freqA) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqB), t0 + dur);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.015, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, freq, q, vol, type = 'bandpass', delay = 0) {
    const c = ensure();
    if (!c || !noiseBuf) return;
    const t0 = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const filter = c.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t0);
    filter.Q.setValueAtTime(q, t0);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(c.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  function unlock() {
    ensure();
  }

  function setMuted(next) {
    muted = Boolean(next);
    return muted;
  }

  function toggleMute() {
    muted = !muted;
    if (!muted) {
      ensure();
      tone(520, 680, 0.09, 'triangle', 0.06);
    }
    return muted;
  }

  function isMuted() { return muted; }

  function play(name, param = 1) {
    if (muted) return;
    switch (name) {
      case 'brush': {
        const c = ensure();
        if (!c) return;
        const now = c.currentTime * 1000;
        if (now - lastBrushT < 55) return;
        lastBrushT = now;
        const speed = Math.min(2.2, Math.max(0.4, param));
        noise(0.055, 1300 + speed * 700, 1.4, 0.022 + speed * 0.012, 'bandpass');
        break;
      }
      case 'jump':
        tone(220, 440, 0.11, 'triangle', 0.06);
        break;
      case 'doubleJump':
        tone(340, 680, 0.13, 'sine', 0.06);
        tone(520, 880, 0.1, 'triangle', 0.04, 0.03);
        break;
      case 'land':
        noise(0.07, 260, 0.9, Math.min(0.08, 0.03 + param * 0.03), 'lowpass');
        break;
      case 'dash':
        noise(0.16, 900, 0.9, 0.08, 'bandpass');
        tone(420, 140, 0.14, 'sawtooth', 0.025);
        break;
      case 'swing':
        noise(0.11, 1400 + param * 260, 1.2, 0.055, 'bandpass');
        break;
      case 'hit':
        noise(0.07, 680, 0.8, 0.075, 'bandpass');
        tone(170, 72, 0.09, 'square', 0.045);
        break;
      case 'hitHeavy':
        noise(0.13, 420, 0.7, 0.11, 'lowpass');
        tone(130, 48, 0.16, 'sawtooth', 0.065);
        break;
      case 'hurt':
        tone(220, 92, 0.18, 'sawtooth', 0.08);
        noise(0.12, 360, 0.9, 0.08, 'lowpass');
        break;
      case 'kill':
        tone(320, 110, 0.16, 'triangle', 0.06);
        tone(540, 820, 0.12, 'sine', 0.04, 0.04);
        break;
      case 'parry':
        tone(880, 1320, 0.14, 'triangle', 0.075);
        tone(1320, 1760, 0.1, 'sine', 0.045, 0.02);
        break;
      case 'bridge':
        tone(280, 420, 0.18, 'triangle', 0.07);
        noise(0.16, 1100, 1.6, 0.05, 'bandpass');
        break;
      case 'wall':
        tone(140, 65, 0.16, 'triangle', 0.1);
        noise(0.14, 300, 0.8, 0.09, 'lowpass');
        break;
      case 'shield':
        tone(392, 587, 0.22, 'sine', 0.07);
        tone(587, 784, 0.26, 'triangle', 0.05, 0.06);
        break;
      case 'reflect':
        tone(740, 1480, 0.18, 'sine', 0.085);
        tone(1108, 1760, 0.15, 'triangle', 0.055, 0.03);
        break;
      case 'gold':
        tone(880, 1320, 0.2, 'sine', 0.07);
        tone(1320, 1980, 0.26, 'triangle', 0.05, 0.05);
        tone(1980, 2640, 0.18, 'sine', 0.03, 0.1);
        break;
      case 'rock':
        noise(0.22, 240, 0.6, 0.12, 'lowpass');
        tone(110, 42, 0.24, 'sawtooth', 0.09);
        break;
      case 'slash':
        noise(0.18, 2200, 1.1, 0.095, 'highpass');
        tone(900, 220, 0.16, 'sawtooth', 0.045);
        break;
      case 'strike':
        noise(0.28, 1800, 0.6, 0.11, 'bandpass');
        tone(240, 52, 0.28, 'sawtooth', 0.08);
        tone(1100, 280, 0.12, 'square', 0.04, 0.02);
        break;
      case 'pickup':
        tone(587, 880, 0.12, 'sine', 0.065);
        tone(880, 1174, 0.15, 'triangle', 0.05, 0.055);
        break;
      case 'checkpoint':
        tone(440, 440, 0.12, 'triangle', 0.07);
        tone(554, 554, 0.12, 'triangle', 0.07, 0.09);
        tone(659, 880, 0.24, 'triangle', 0.075, 0.18);
        break;
      case 'slam':
        noise(0.32, 180, 0.7, 0.13, 'lowpass');
        tone(95, 36, 0.3, 'sawtooth', 0.09);
        break;
      case 'enrage':
        tone(120, 240, 0.35, 'sawtooth', 0.07);
        tone(180, 90, 0.35, 'triangle', 0.07, 0.1);
        break;
      case 'lowInk':
        tone(210, 155, 0.12, 'triangle', 0.05);
        break;
      case 'summon':
        tone(150, 300, 0.24, 'sawtooth', 0.06);
        tone(300, 210, 0.26, 'triangle', 0.05, 0.12);
        break;
      case 'gate':
        tone(330, 440, 0.2, 'triangle', 0.07);
        tone(440, 554, 0.22, 'triangle', 0.07, 0.14);
        tone(659, 880, 0.38, 'sine', 0.08, 0.28);
        break;
      case 'win':
        tone(523, 523, 0.16, 'triangle', 0.08);
        tone(659, 659, 0.16, 'triangle', 0.08, 0.12);
        tone(784, 784, 0.16, 'triangle', 0.08, 0.24);
        tone(1046, 1046, 0.45, 'sine', 0.09, 0.36);
        break;
      case 'spin':
        noise(0.26, 1200, 0.9, 0.09, 'bandpass');
        tone(320, 740, 0.22, 'triangle', 0.06);
        break;
      case 'crate':
        noise(0.11, 520, 0.9, 0.08, 'lowpass');
        tone(160, 80, 0.1, 'triangle', 0.055);
        break;
      default:
        break;
    }
  }

  return Object.freeze({ unlock, play, setMuted, toggleMute, isMuted });
})();
