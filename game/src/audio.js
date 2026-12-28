// All sound is synthesised with WebAudio — no audio files, so the game
// stays fully offline. Granite rumble, stone clacks, brush swishes and
// a soft scoring chime.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.rumbleGain = null;
    this.rumbleFilter = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return true;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    this.ctx = new AudioCtor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.ctx.destination);
    return true;
  }

  noiseBuffer(seconds = 2) {
    const rate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, rate * seconds, rate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      // Slightly brown noise: closer to granite on pebbled ice.
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 3.2;
    }
    return buffer;
  }

  startRumble() {
    if (this.muted || !this.ensure() || this.rumbleGain) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer(3);
    source.loop = true;
    this.rumbleFilter = this.ctx.createBiquadFilter();
    this.rumbleFilter.type = "lowpass";
    this.rumbleFilter.frequency.value = 420;
    this.rumbleGain = this.ctx.createGain();
    this.rumbleGain.gain.value = 0;
    source.connect(this.rumbleFilter).connect(this.rumbleGain).connect(this.master);
    source.start();
    this.rumbleSource = source;
  }

  setRumble(level) {
    if (!this.rumbleGain || !this.ctx) return;
    const target = this.muted ? 0 : Math.min(0.5, level);
    this.rumbleGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    if (this.rumbleFilter) {
      this.rumbleFilter.frequency.setTargetAtTime(
        300 + level * 900,
        this.ctx.currentTime,
        0.1,
      );
    }
  }

  stopRumble() {
    if (!this.rumbleGain || !this.ctx) return;
    const gain = this.rumbleGain;
    const source = this.rumbleSource;
    gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
    window.setTimeout(() => {
      try { source.stop(); } catch { /* already stopped */ }
    }, 450);
    this.rumbleGain = null;
    this.rumbleSource = null;
  }

  clack(impact) {
    if (this.muted || !this.ensure()) return;
    const t = this.ctx.currentTime;
    const strength = Math.min(1, impact / 320);
    // Two short resonant pings: granite on granite.
    for (const [freq, gainScale] of [[1180, 0.5], [2470, 0.28]]) {
      const osc = this.ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq * (0.96 + Math.random() * 0.08), t);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.22 * strength * gainScale * 2, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.18);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer(0.15);
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1900;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.3 * strength, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    noise.connect(filter).connect(gain).connect(this.master);
    noise.start(t);
  }

  swish() {
    if (this.muted || !this.ensure()) return;
    const t = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer(0.4);
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 0.8;
    filter.frequency.setValueAtTime(700, t);
    filter.frequency.linearRampToValueAtTime(1500, t + 0.18);
    filter.frequency.linearRampToValueAtTime(650, t + 0.36);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.16, t + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    noise.connect(filter).connect(gain).connect(this.master);
    noise.start(t);
  }

  release() {
    if (this.muted || !this.ensure()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(120, t + 0.14);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  chime(good) {
    if (this.muted || !this.ensure()) return;
    const notes = good ? [523.25, 659.25, 783.99] : [392, 329.63, 261.63];
    notes.forEach((freq, i) => {
      const t = this.ctx.currentTime + i * 0.13;
      const osc = this.ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.75);
    });
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) this.setRumble(0);
    return this.muted;
  }
}
