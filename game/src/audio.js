// audio.js — every sound is synthesised live with WebAudio. No audio files.
// One job: engine hum that follows the throttle, wind that follows speed,
// and small honest chimes/thuds for rings, crates and touchdowns.

export class PostAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.started = false;
  }

  // Browsers insist on a user gesture; the first key/click starts the engine.
  ensure() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass, pitch tracks throttle.
    this.engineOsc = ctx.createOscillator(); this.engineOsc.type = "sawtooth";
    this.engineOsc2 = ctx.createOscillator(); this.engineOsc2.type = "square";
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = "lowpass"; this.engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain).connect(this.master);
    this.engineOsc.start(); this.engineOsc2.start();

    // Wind: looped filtered noise, gain tracks airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.04 * w) / 1.04; data[i] = last * 3.2; }
    this.windSrc = ctx.createBufferSource();
    this.windSrc.buffer = buffer; this.windSrc.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = "bandpass"; this.windFilter.frequency.value = 700; this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    this.windSrc.connect(this.windFilter).connect(this.windGain).connect(this.master);
    this.windSrc.start();
    this.started = true;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  update(plane, flying) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const rpm = flying && plane.fuel > 0 ? 52 + plane.throttle * 96 : 0;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineOsc2.frequency.setTargetAtTime(rpm * 0.5 + 1.5, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(240 + plane.throttle * 900, t, 0.1);
    this.engineGain.gain.setTargetAtTime(flying && plane.fuel > 0 ? 0.05 + plane.throttle * 0.075 : 0, t, 0.12);
    this.windGain.gain.setTargetAtTime(flying ? Math.min(0.16, plane.speed / 900) : 0, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(420 + plane.speed * 7, t, 0.2);
  }

  tone(freq, dur = 0.16, type = "sine", gain = 0.16, when = 0, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  noiseBurst(dur = 0.25, gain = 0.2, freq = 300) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buffer;
    const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(f).connect(g).connect(this.master);
    src.start();
  }

  ring()      { this.tone(880, 0.18, "sine", 0.16); this.tone(1318, 0.26, "sine", 0.14, 0.07); }
  delivered() { [659, 880, 1108].forEach((f, i) => this.tone(f, 0.2, "triangle", 0.15, i * 0.09)); }
  drop()      { this.tone(520, 0.5, "sine", 0.1, 0, 180); }
  missed()    { this.tone(220, 0.3, "triangle", 0.12, 0, 160); }
  stall()     { this.tone(1180, 0.12, "square", 0.05); }
  touchdown(smooth) { this.noiseBurst(0.18, smooth ? 0.08 : 0.2, 500); if (smooth) this.delivered(); }
  crash()     { this.noiseBurst(0.7, 0.34, 220); this.tone(90, 0.7, "sawtooth", 0.14, 0, 42); }
  click()     { this.tone(740, 0.07, "triangle", 0.1); }
  win()       { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.34, "triangle", 0.15, i * 0.13)); }
}
