// WebAudio synth: engine hum that follows your speed, pickup arpeggios,
// boost whoosh, shield pops, spins, countdown beeps and a finish fanfare.
// No audio files — every sound is oscillators and filtered noise.

export class KartAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // Two detuned saws through a lowpass = little kart engine.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 500;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    this.engineOsc2.start();
  }

  setEngine(speedFrac, boosting, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const base = 55 + speedFrac * 165 + (boosting ? 45 : 0);
    this.engineOsc.frequency.setTargetAtTime(base, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(base * 0.5 + 2, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(380 + speedFrac * 1400, t, 0.08);
    this.engineGain.gain.setTargetAtTime(this.muted || !racing ? 0 : 0.05 + speedFrac * 0.05, t, 0.1);
  }

  tone(freq, dur, type = 'sine', vol = 0.22, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  noise(dur, vol = 0.18, fromHz = 400, toHz = 2400, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(fromHz, t);
    filter.frequency.exponentialRampToValueAtTime(toHz, t + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter); filter.connect(gain); gain.connect(this.master);
    src.start(t);
  }

  click() { this.tone(660, 0.07, 'triangle', 0.16); }
  countBeep(final) { this.tone(final ? 880 : 440, final ? 0.42 : 0.16, 'square', 0.16); }
  pickup() { [660, 880, 1320].forEach((f, i) => this.tone(f, 0.12, 'triangle', 0.2, null, i * 0.06)); }
  itemReady() { this.tone(1175, 0.14, 'triangle', 0.2); this.tone(1568, 0.18, 'triangle', 0.18, null, 0.07); }
  boost() { this.noise(0.55, 0.22, 500, 3200); this.tone(220, 0.5, 'sawtooth', 0.1, 660); }
  shieldUp() { this.tone(520, 0.3, 'sine', 0.2, 1040); }
  shieldPop() { this.noise(0.22, 0.24, 1800, 500); this.tone(990, 0.2, 'sine', 0.18, 440); }
  slick() { this.tone(300, 0.25, 'sine', 0.16, 120); }
  orbLaunch() { this.tone(740, 0.4, 'sine', 0.18, 1480); this.noise(0.3, 0.1, 900, 2600); }
  spin() { this.tone(880, 0.55, 'triangle', 0.2, 220); this.noise(0.4, 0.12, 1400, 300); }
  bump() { this.noise(0.1, 0.14, 300, 140); }
  driftBoost() { this.noise(0.35, 0.16, 700, 2600); }
  finalLap() { [784, 988, 1175].forEach((f, i) => this.tone(f, 0.16, 'square', 0.13, null, i * 0.11)); }
  fanfare(won) {
    const notes = won ? [523, 659, 784, 1047, 784, 1047] : [392, 523, 659, 784];
    notes.forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.22, null, i * 0.16));
    if (won) this.noise(0.8, 0.07, 3000, 5000, 0.2);
  }
}
