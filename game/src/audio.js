// TINTA DUEL — audio: every sound is synthesized with the WebAudio API.
// Own design. No audio files. A hit is a noise burst plus a low thump; a
// block is a short metallic click; a KO is a deep boom; a jump is a soft
// whoosh. The music is a quiet pentatonic pluck loop (a tiny step
// sequencer) that starts on the first user gesture.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicOn = true;
    this.musicTimer = null;
    this.step = 0;
    // Pentatonic scale (A minor pentatonic): A C D E G, two octaves.
    this.scale = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33];
    this.melody = [0, -1, 2, -1, 4, 3, -1, 2, 5, 4, -1, 3, 2, -1, 1, -1];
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
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  // A short burst of filtered noise.
  noiseBurst(dur, filterFreq, gain, type = 'lowpass') {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = type;
    flt.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    src.start(t);
  }

  // A sine thump that drops in pitch.
  thump(from, to, dur, gain) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  // A short pluck (triangle) at a frequency.
  pluck(freq, dur, gain) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  hit(heavy) {
    this.ensure();
    this.noiseBurst(heavy ? 0.14 : 0.08, heavy ? 900 : 1600, heavy ? 0.5 : 0.32);
    this.thump(heavy ? 160 : 200, 55, heavy ? 0.2 : 0.12, heavy ? 0.5 : 0.35);
  }

  block() {
    this.ensure();
    this.noiseBurst(0.05, 3200, 0.22, 'highpass');
    this.pluck(740, 0.06, 0.12);
  }

  whiff() {
    this.ensure();
    this.noiseBurst(0.09, 700, 0.1, 'bandpass');
  }

  jump() {
    this.ensure();
    this.noiseBurst(0.12, 1200, 0.08, 'bandpass');
  }

  ko() {
    this.ensure();
    this.thump(120, 28, 0.7, 0.7);
    this.noiseBurst(0.5, 400, 0.4);
    this.pluck(110, 0.5, 0.2);
  }

  roundStart() {
    this.ensure();
    this.pluck(440, 0.12, 0.25);
    setTimeout(() => this.pluck(587.33, 0.16, 0.25), 120);
  }

  // Quiet pentatonic loop: one step every 240 ms, a pluck on some steps.
  startMusic() {
    this.ensure();
    if (!this.ctx || this.musicTimer) return;
    this.musicTimer = setInterval(() => {
      if (!this.musicOn || !this.ctx) return;
      const idx = this.melody[this.step % this.melody.length];
      if (idx >= 0) this.pluck(this.scale[idx % this.scale.length], 0.5, 0.05);
      if (this.step % 4 === 0) this.thump(90, 50, 0.08, 0.05);
      this.step++;
    }, 240);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}
