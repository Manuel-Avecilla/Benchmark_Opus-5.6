import { clamp } from "./math";

/** Efectos sintetizados con Web Audio: no hace falta descargar ningún sonido. */
export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private engine!: { a: OscillatorNode; b: OscillatorNode; f: BiquadFilterNode; g: GainNode };
  private skid!: GainNode;
  private horn!: GainNode;
  private noise!: AudioBuffer;

  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext());
    this.master = c.createGain(); this.master.gain.value = 0.5; this.master.connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const a = c.createOscillator(), b = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    a.type = "sawtooth"; b.type = "square"; f.type = "lowpass"; g.gain.value = 0;
    a.connect(f); b.connect(f); f.connect(g); g.connect(this.master); a.start(); b.start();
    this.engine = { a, b, f, g };
    this.skid = this.loop("bandpass", 1700, 3);
    const wind = this.loop("lowpass", 380, 0.6); wind.gain.value = 0.035;
    this.horn = c.createGain(); this.horn.gain.value = 0; this.horn.connect(this.master);
    for (const hz of [392, 494]) { const o = c.createOscillator(); o.type = "square"; o.frequency.value = hz; o.connect(this.horn); o.start(); }
  }

  private loop(type: BiquadFilterType, hz: number, q: number) {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.value = hz; f.Q.value = q; g.gain.value = 0;
    s.connect(f); f.connect(g); g.connect(this.master); s.start();
    return g;
  }

  /** rpm en 0..1; `on` si el jugador conduce. */
  drive(on: boolean, rpm: number, load: number, slide: number, bike: boolean) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, hz = (bike ? 75 : 42) + rpm * (bike ? 190 : 120);
    this.engine.a.frequency.setTargetAtTime(hz, t, 0.05);
    this.engine.b.frequency.setTargetAtTime(hz / 2, t, 0.05);
    this.engine.f.frequency.setTargetAtTime(240 + rpm * 900 + load * 500, t, 0.08);
    this.engine.g.gain.setTargetAtTime(on ? 0.09 + load * 0.07 : 0, t, 0.08);
    this.skid.gain.setTargetAtTime(on ? clamp((slide - 2.5) * 0.07, 0, 0.3) : 0, t, 0.05);
  }
  setHorn(on: boolean) { if (this.ctx) this.horn.gain.setTargetAtTime(on ? 0.07 : 0, this.ctx.currentTime, 0.01); }

  private burst(volume: number, hz: number, length: number) {
    if (!this.ctx) return;
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
    s.buffer = this.noise; f.type = "lowpass"; f.frequency.value = hz;
    g.gain.setValueAtTime(volume, t); g.gain.exponentialRampToValueAtTime(0.001, t + length);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random() * 0.5, length);
  }
  crash(force: number) { this.burst(clamp(force / 14, 0.08, 0.9), 500 + force * 90, 0.35); }
  bell() {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    for (const [hz, at] of [[2100, 0], [2650, 0.01], [2100, 0.16], [2650, 0.17]]) {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.value = hz; g.gain.setValueAtTime(0.09, t + at); g.gain.exponentialRampToValueAtTime(0.001, t + at + 0.5);
      o.connect(g); g.connect(this.master); o.start(t + at); o.stop(t + at + 0.5);
    }
  }
  /** Volumen, tono y duración del disparo. */
  shot(volume: number, hz: number, length: number) { this.burst(volume, hz, length); this.burst(volume * 0.8, hz * 0.22, length * 1.7); }
  /** Se oye más sorda cuanto más lejos. */
  explosion(away: number) { const k = 1 / (1 + away / 28); this.burst(1.5 * k, 260 + 900 * k, 0.95); this.burst(1.3 * k, 120, 0.99); }
  swing() { this.burst(0.09, 900, 0.13); }
  thud() { this.burst(0.5, 260, 0.13); }
  click() { this.burst(0.12, 3800, 0.03); }
  door() { this.burst(0.3, 420, 0.12); }
  step() { this.burst(0.07, 700, 0.06); }
  silence() { this.drive(false, 0, 0, 0, false); this.setHorn(false); }
}
