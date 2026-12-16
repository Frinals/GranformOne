/* ============================================================
   audio.js — VICE GRID
   Procedural sound engine using the WebAudio API.
   No audio files: every sound (engine hum, gunshots, skids,
   explosions, UI beeps, siren) is synthesized from oscillators
   and noise buffers, so the game ships with zero assets.
============================================================ */
"use strict";

/**
 * Sound manager. Everything is static — one global AudioContext
 * created on first user gesture (browser autoplay policy).
 */
const AudioMan = {
  ctx: null,
  master: null,
  engineOsc: null,   // continuous engine oscillator (player car)
  engineGain: null,
  noiseBuf: null,    // shared white-noise buffer for shots/explosions
  muted: false,

  /** Must be called from inside a user gesture (the START tap). */
  init() {
    if (this.ctx) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);

      // Pre-render 1 second of white noise, reused by many sounds.
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } catch (e) {
      console.warn("Audio unavailable:", e);
    }
  },

  /** Resume after tab switch / mobile lock. */
  resume() {
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
  },

  now() { return this.ctx ? this.ctx.currentTime : 0; },

  /** Convenience: one synth "blip". */
  tone(freq, dur, type = "square", vol = 0.2, slideTo = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.now();
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  },

  /** Burst of filtered noise (shots, crashes, explosions). */
  noise(dur, vol = 0.3, filterFreq = 1200, q = 0.7) {
    if (!this.ctx || this.muted || !this.noiseBuf) return;
    const t = this.now();
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = filterFreq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + dur + 0.02);
  },

  // ------------- named one-shot sounds -------------
  shoot(kind) {   // kind: pistol | mg
    if (kind === "mg") { this.noise(0.09, 0.25, 1800); this.tone(160, 0.06, "square", 0.12, 60); }
    else               { this.noise(0.12, 0.3, 1400);  this.tone(110, 0.08, "square", 0.15, 50); }
  },
  crash(power) { this.noise(0.25, Math.min(0.5, 0.1 + power * 0.4), 500, 1.5); },
  explosion() {
    this.noise(0.9, 0.7, 260, 0.5);
    this.tone(70, 0.7, "sine", 0.5, 25);
  },
  pickup()  { this.tone(660, 0.09, "square", 0.15); setTimeout(() => this.tone(990, 0.12, "square", 0.15), 80); },
  cash()    { this.tone(880, 0.07, "triangle", 0.2); setTimeout(() => this.tone(1320, 0.14, "triangle", 0.2), 70); },
  hurt()    { this.tone(200, 0.15, "sawtooth", 0.2, 90); },
  skid()    { this.noise(0.15, 0.06, 3000, 2); },
  click()   { this.tone(500, 0.05, "square", 0.1); },
  deny()    { this.tone(180, 0.18, "square", 0.15, 120); },
  heal()    { this.tone(520, 0.1, "sine", 0.18); setTimeout(() => this.tone(780, 0.15, "sine", 0.18), 90); },

  // ------------- continuous engine loop -------------
  startEngine() {
    if (!this.ctx || this.engineOsc) return;
    this.engineOsc = this.ctx.createOscillator();
    this.engineGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = 400;
    this.engineOsc.type = "sawtooth";
    this.engineOsc.frequency.value = 50;
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter); filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
  },
  stopEngine() {
    if (this.engineOsc) { try { this.engineOsc.stop(); } catch (e) {} this.engineOsc = null; this.engineGain = null; }
  },
  /** pitch/volume driven by speed each frame */
  engine(speed01, inCar) {
    if (!this.engineOsc || !this.engineGain || this.muted) return;
    const t = this.now();
    const targetVol = inCar ? 0.05 + speed01 * 0.09 : 0;
    this.engineGain.gain.setTargetAtTime(targetVol, t, 0.1);
    const freq = 45 + speed01 * 130;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.08);
  },

  // ------------- siren -------------
  sirenTimer: 0,
  sirenOsc: null,
  sirenGain: null,
  updateSiren(active, dt) {
    if (!this.ctx) return;
    if (active && !this.sirenOsc) {
      this.sirenOsc = this.ctx.createOscillator();
      this.sirenGain = this.ctx.createGain();
      this.sirenOsc.type = "triangle";
      this.sirenGain.gain.value = 0.03;
      this.sirenOsc.connect(this.sirenGain); this.sirenGain.connect(this.master);
      this.sirenOsc.start();
    }
    if (!active && this.sirenOsc) {
      this.sirenGain.gain.setTargetAtTime(0, this.now(), 0.1);
      const osc = this.sirenOsc; setTimeout(() => { try { osc.stop(); } catch (e) {} }, 300);
      this.sirenOsc = null; this.sirenGain = null;
      return;
    }
    if (active && this.sirenOsc) {
      this.sirenTimer += dt;
      const f = 600 + Math.sin(this.sirenTimer * 8) * 260;
      this.sirenOsc.frequency.setTargetAtTime(f, this.now(), 0.02);
    }
  }
};
