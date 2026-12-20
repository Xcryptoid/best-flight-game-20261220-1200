// Procedural WebAudio: engine hum tied to throttle, ring chime, touchdown
// thump and UI clicks. No audio files, nothing fetched; starts on first input.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.propOsc = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    // Two detuned oscillators through a lowpass read as a piston engine.
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.propOsc = this.ctx.createOscillator();
    this.propOsc.type = 'square';
    const propGain = this.ctx.createGain();
    propGain.gain.value = 0.35;
    this.engineOsc.connect(filter);
    this.propOsc.connect(propGain).connect(filter);
    filter.connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
    this.propOsc.start();
  }

  setEngine(throttle, speed, running) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = running ? 0.25 + throttle * 0.75 : 0;
    this.engineOsc.frequency.setTargetAtTime(38 + rpm * 74, t, 0.08);
    this.propOsc.frequency.setTargetAtTime(76 + rpm * 148, t, 0.08);
    this.engineGain.gain.setTargetAtTime(running ? 0.028 + throttle * 0.05 + speed * 0.0002 : 0, t, 0.1);
  }

  tone(freq, dur, type = 'sine', gain = 0.16, when = 0, slideTo = null) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  ring() { this.tone(880, 0.35, 'sine', 0.18); this.tone(1318, 0.5, 'sine', 0.14, 0.09); }
  click() { this.tone(620, 0.08, 'triangle', 0.1); }
  thump(hard) { this.tone(hard ? 70 : 95, 0.28, 'sine', 0.3, 0, 42); }
  stall() { this.tone(1180, 0.16, 'square', 0.045); }
  win() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.55, 'triangle', 0.16, i * 0.13)); }
  lose() { this.tone(392, 0.7, 'triangle', 0.16, 0, 196); }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
