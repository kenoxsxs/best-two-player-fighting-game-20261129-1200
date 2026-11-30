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
    this.muted = false;
    this.volume = 0.5;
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
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(this.ctx.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : this.volume;
    return this.muted;
  }

  adjustVolume(d) {
    this.volume = Math.max(0, Math.min(1, this.volume + d));
    if (this.master && !this.muted) this.master.gain.value = this.volume;
    return this.volume;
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
    this.taiko();
    this.thump(120, 28, 0.7, 0.7);
    this.noiseBurst(0.5, 400, 0.4);
    this.pluck(110, 0.5, 0.2);
  }

  // Pedang beradu: dering logam tajam (square + harmonik tinggi).
  clash() {
    this.ensure();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1244, t);
    osc.frequency.exponentialRampToValueAtTime(880, t + 0.12);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.2);
    this.noiseBurst(0.06, 5200, 0.2, 'highpass');
  }

  // Parry: denting logam bersih + nada tinggi singkat.
  parry() {
    this.ensure();
    this.clash();
    this.pluck(1568, 0.2, 0.12);
  }

  // Taiko: drum dalam (sine drop + noise rendah) untuk K.O. / ronde.
  taiko() {
    this.ensure();
    this.thump(150, 40, 0.35, 0.6);
    this.noiseBurst(0.12, 300, 0.25);
  }

  // Shakuhachi: seruling bambu — sine dengan vibrato + napas noise.
  shakuhachi(freq = 440, dur = 0.9, gain = 0.12) {
    this.ensure();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 5.5;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 6;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(gain, t + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    lfo.start(t);
    osc.stop(t + dur + 0.02);
    lfo.stop(t + dur + 0.02);
    this.noiseBurst(dur * 0.6, 2400, 0.02, 'bandpass');
  }

  // Angin latar: noise berfilter yang sangat pelan (ambience).
  startWind() {
    this.ensure();
    if (!this.ctx || this.windSrc) return;
    const len = Math.floor(this.ctx.sampleRate * 2);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02; // brown-ish
      data[i] = last * 3;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.value = 400;
    const g = this.ctx.createGain();
    g.gain.value = 0.05;
    src.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    src.start();
    this.windSrc = src;
  }

  roundStart() {
    this.ensure();
    this.pluck(440, 0.12, 0.25);
    setTimeout(() => this.pluck(587.33, 0.16, 0.25), 120);
    // Frasa shakuhachi singkat di awal ronde.
    this.shakuhachi(523.25, 0.8, 0.08);
    setTimeout(() => this.shakuhachi(392, 0.9, 0.07), 350);
  }

  // Quiet pentatonic loop: one step every 240 ms, a pluck on some steps.
  // Taiko pelan tiap 8 langkah; angin latar jalan terus di bawahnya.
  startMusic() {
    this.ensure();
    this.startWind();
    if (!this.ctx || this.musicTimer) return;
    this.musicTimer = setInterval(() => {
      if (!this.ctx) return;
      const idx = this.melody[this.step % this.melody.length];
      if (idx >= 0) this.pluck(this.scale[idx % this.scale.length], 0.5, 0.05);
      if (this.step % 4 === 0) this.thump(90, 50, 0.08, 0.05);
      if (this.step % 32 === 24) this.thump(150, 45, 0.3, 0.12); // taiko pelan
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
