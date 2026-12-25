import { EngineVoice, voiceOf } from "./engine";
import { clamp, damp, wrap } from "./math";

export interface Place { x: number; z: number }
/** Capas de un disparo: chasquido, cuerpo, golpe grave, cola y mecanismo. */
interface Shot { volume: number; crack: number; body: [hz: number, length: number]; thump: [hz: number, length: number]; tail: number; rack?: number }
const SHOTS: Record<string, Shot> = {
  pistola: { volume: 0.62, crack: 2600, body: [1500, 0.09], thump: [210, 0.07], tail: 0.25 },
  subfusil: { volume: 0.42, crack: 4200, body: [2800, 0.045], thump: [320, 0.035], tail: 0.1 },
  escopeta: { volume: 1, crack: 1500, body: [700, 0.26], thump: [110, 0.2], tail: 0.75, rack: 0.38 },
  fusil: { volume: 0.7, crack: 3200, body: [1080, 0.15], thump: [150, 0.12], tail: 0.55 },
  lanzacohetes: { volume: 0.8, crack: 700, body: [420, 0.6], thump: [70, 0.35], tail: 0.95 },
};

/** Tramo que se repite, en segundos: una décima más tarde que el corte del fichero, por el desfase del descodificador. */
const LOOP = { from: 18.004, length: 25.2692917 }, MUSIC = 0.2;
/** El tema de la pausa se repite entero; muy bajo, de fondo. */
const REST = { from: 0.104, length: 116 }, AMBIENT = 0.08;

/** Efectos sintetizados con Web Audio: no hace falta descargar ningún sonido. */
export class Sound {
  private ctx: BaseAudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private own!: EngineVoice; private around: EngineVoice[] = [];
  private squeal!: GainNode; private squealHz!: BiquadFilterNode; private gravel!: GainNode; private wind!: GainNode; private whine!: { o: OscillatorNode; g: GainNode };
  private horn: { g: GainNode; os: OscillatorNode[] } | null = null;
  private sirens: { o: OscillatorNode; g: GainNode; pan: StereoPannerNode }[] = [];
  private alarms: { g: GainNode; pan: StereoPannerNode }[] = [];
  /** Música de las persecuciones: suena la entrada una vez y luego repite el tramo `LOOP`, preparado con `tools/loop.py`. */
  private theme: AudioBuffer | null = null; private tune: { s: AudioBufferSourceNode; g: GainNode; f: BiquadFilterNode; level: number; quiet: number } | null = null;
  /** Música de la pausa: se pide la primera vez y sigue por donde iba. */
  private calm: Promise<AudioBuffer | null> | null = null; private bed: { s: AudioBufferSourceNode; g: GainNode; since: number } | null = null; private resting = false; private spot = 0;
  private ear = { x: 0, z: 0, yaw: 0 }; private slip = 0; private bird = 3; private click0 = 0; private last = 0;

  start(ctx?: BaseAudioContext) {
    if (this.ctx) { if (this.ctx instanceof AudioContext) void this.ctx.resume(); return; }
    const c = (this.ctx = ctx ?? new AudioContext()), press = c.createDynamicsCompressor();
    // el compresor evita que varias explosiones a la vez saturen
    press.threshold.value = -14; press.ratio.value = 6; press.attack.value = 0.002; press.release.value = 0.18; const last = c.createGain(); last.gain.value = 0.8; press.connect(last); last.connect(c.destination);
    if (!ctx) void this.fetch("persecucion").then((b) => { this.theme = b; });
    this.master = c.createGain(); this.master.gain.value = 0.55; this.master.connect(press);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.own = new EngineVoice(c, this.master, this.noise); this.around = [0, 1, 2].map(() => new EngineVoice(c, this.master, this.noise));
    // chirrido: ruido por dos resonancias muy estrechas que tiemblan
    [this.squeal, this.squealHz] = this.loop("bandpass", 1150, 14);
    const second = c.createBiquadFilter(), shake = c.createOscillator(), depth = c.createGain(); second.type = "peaking"; second.frequency.value = 2350; second.Q.value = 9; second.gain.value = 16;
    this.squealHz.disconnect(); this.squealHz.connect(second); second.connect(this.squeal); shake.frequency.value = 23; depth.gain.value = 55; shake.connect(depth); depth.connect(this.squealHz.frequency); shake.start();
    [this.gravel] = this.loop("bandpass", 420, 0.7); [this.wind] = this.loop("lowpass", 380, 0.6); this.wind.gain.value = 0.03;
    const o = c.createOscillator(), g = c.createGain(); o.type = "triangle"; g.gain.value = 0; o.connect(g); g.connect(this.master); o.start(); this.whine = { o, g };
    this.sirens = [0, 1].map((i) => {
      const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), pan = c.createStereoPanner(), sweep = c.createOscillator(), depth = c.createGain();
      // una sube y baja despacio; la otra, deprisa: dos coches no suenan igual
      o.type = "square"; o.frequency.value = i ? 980 : 900; sweep.type = i ? "triangle" : "sine"; sweep.frequency.value = i ? 3.1 : 0.32; depth.gain.value = i ? 330 : 360; f.type = "bandpass"; f.frequency.value = 1300; f.Q.value = 0.8; g.gain.value = 0;
      sweep.connect(depth); depth.connect(o.frequency); o.connect(f); f.connect(g); g.connect(pan); pan.connect(this.master); o.start(); sweep.start();
      return { o, g, pan };
    });
    // alarmas: una ulula y la otra da bocinazos
    this.alarms = [0, 1].map((i) => {
      const o = c.createOscillator(), f = c.createBiquadFilter(), gate = c.createGain(), beat = c.createOscillator(), depth = c.createGain(), g = c.createGain(), pan = c.createStereoPanner();
      o.type = "square"; o.frequency.value = i ? 415 : 1150; f.type = "bandpass"; f.frequency.value = i ? 900 : 1700; f.Q.value = 0.7; g.gain.value = 0;
      beat.type = i ? "square" : "sawtooth"; beat.frequency.value = i ? 1.43 : 2.6; depth.gain.value = i ? 0.5 : 420; gate.gain.value = i ? 0.5 : 1;
      beat.connect(depth); depth.connect(i ? gate.gain : o.frequency); o.connect(f); f.connect(gate); gate.connect(g); g.connect(pan); pan.connect(this.master); o.start(); beat.start();
      return { g, pan };
    });
  }

  private fetch(name: string): Promise<AudioBuffer | null> {
    return fetch(`${import.meta.env.BASE_URL}music/${name}.mp3`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((b) => this.ctx!.decodeAudioData(b)).catch((e) => { console.warn(`Sin música (${name}):`, e); return null; });
  }

  /** Música de ambiente con el juego en pausa: entra y sale poco a poco. */
  async ambient(on: boolean) {
    const c = this.ctx;
    this.resting = on;
    if (!c) return;
    if (!on) {
      if (!this.bed) return;
      const { s, g, since } = this.bed; this.bed = null;
      this.spot = (this.spot + c.currentTime - since) % REST.length;
      g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(0, c.currentTime, 0.18); s.stop(c.currentTime + 1.5);
      return;
    }
    const b = await (this.calm ??= this.fetch("pausa"));
    if (!b) this.calm = null;
    if (!b || !this.resting || this.bed) return;
    const s = c.createBufferSource(), g = c.createGain();
    s.buffer = b; s.loop = true; s.loopStart = REST.from; s.loopEnd = REST.from + REST.length;
    g.gain.value = 0; g.gain.setTargetAtTime(AMBIENT, c.currentTime, 0.7); s.connect(g); g.connect(c.destination); s.start(0, this.spot);
    this.bed = { s, g, since: c.currentTime };
  }

  /** Volumen de la música de persecución: 0 la apaga poco a poco; `lost`, cuando le han perdido la pista, suena más lejana. */
  chase(on: boolean, lost: boolean, dt: number) {
    const c = this.ctx;
    if (!c || !this.theme) return;
    if (on && !this.tune) {
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.theme; s.loop = true; s.loopStart = LOOP.from; s.loopEnd = LOOP.from + LOOP.length; f.type = "lowpass"; f.frequency.value = 18000; f.Q.value = 0.3; g.gain.value = 0;
      s.connect(f); f.connect(g); g.connect(c.destination); s.start();
      this.tune = { s, g, f, level: 0, quiet: 0 };
    }
    const m = this.tune;
    if (!m) return;
    const level = on ? (lost ? 0.6 : 1) * MUSIC : 0;
    if (level !== m.level) { m.level = level; m.g.gain.setTargetAtTime(level, c.currentTime, on ? 0.6 : 1.1); m.f.frequency.setTargetAtTime(lost ? 1500 : 18000, c.currentTime, 0.5); }
    // apagada del todo, la próxima persecución vuelve a empezar por el principio
    m.quiet = level ? 0 : m.quiet + dt;
    if (m.quiet > 6) { m.s.stop(); m.g.disconnect(); this.tune = null; }
  }

  private loop(type: BiquadFilterType, hz: number, q: number): [GainNode, BiquadFilterNode] {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.value = hz; f.Q.value = q; g.gain.value = 0;
    s.connect(f); f.connect(g); g.connect(this.master); s.start(0, Math.random());
    return [g, f];
  }

  /** Dónde está quien escucha y hacia dónde mira. */
  listen(x: number, z: number, yaw: number) { this.ear = { x, z, yaw }; }
  /** Volumen y lado por el que llega un sonido; sin sitio, el del propio jugador. */
  private from(p?: Place, reach = 26) {
    if (!p) return { k: 1, pan: 0, away: 0 };
    const dx = p.x - this.ear.x, dz = p.z - this.ear.z, away = Math.hypot(dx, dz), side = Math.sin(wrap(Math.atan2(-dx, -dz) - this.ear.yaw));
    return { k: 1 / (1 + (away / reach) ** 1.6), pan: -side * clamp(away / 8, 0, 0.8), away };
  }

  /** Ruido filtrado que se apaga: la base de casi todos los golpes. */
  private burst(volume: number, hz: number, length: number, o: { type?: BiquadFilterType; q?: number; delay?: number; to?: number; pan?: number; attack?: number } = {}) {
    if (!this.ctx || volume < 0.002) return;
    // cuanto más estrecho el filtro, menos ruido pasa: se compensa para que `volume` signifique siempre lo mismo
    if (o.type !== "highpass") volume *= Math.min(3.2, Math.sqrt(9000 / hz));
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + (o.delay ?? 0), a = o.attack ?? 0;
    s.buffer = this.noise; f.type = o.type ?? "lowpass"; f.Q.value = o.q ?? 0.8; f.frequency.setValueAtTime(hz, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + length);
    if (a) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(volume, t + a); } else g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + length);
    s.connect(f); f.connect(g); this.out(g, o.pan); s.start(t, Math.random() * 0.9, length);
  }
  /** Nota que se desliza de una frecuencia a otra. */
  private tone(volume: number, hz: number, to: number, length: number, o: { type?: OscillatorType; delay?: number; pan?: number; attack?: number } = {}) {
    if (!this.ctx || volume < 0.002) return;
    const c = this.ctx, s = c.createOscillator(), g = c.createGain(), t = c.currentTime + (o.delay ?? 0), a = o.attack ?? 0.002;
    s.type = o.type ?? "sine"; s.frequency.setValueAtTime(hz, t); s.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + length);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(volume, t + a); g.gain.exponentialRampToValueAtTime(0.0005, t + length);
    s.connect(g); this.out(g, o.pan); s.start(t); s.stop(t + length + 0.02);
  }
  private out(g: GainNode, pan = 0) { if (!pan) { g.connect(this.master); return; } const p = this.ctx!.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.master); }

  /** Motor del jugador. `kind` nulo: va a pie. `slip`: cuánto patinan las ruedas; `loose`, si es sobre tierra o hierba. */
  drive(kind: string | null, share: number, speed: number, gas: number, slip: number, loose: boolean, dt: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, motor = kind && kind !== "bicicleta" && kind !== "patinete";
    if (motor) this.own.run(kind, share, gas, 1, 0, dt); else this.own.mute();
    this.slip = damp(this.slip, motor ? slip : 0, slip > this.slip ? 16 : 9, dt);
    const s = clamp((this.slip - 1.6) / 6, 0, 1);
    this.squeal.gain.setTargetAtTime(loose ? 0 : s ** 0.7 * 1.5, t, 0.03); this.squealHz.frequency.setTargetAtTime(880 + s * 420 + clamp(speed, 0, 40) * 7, t, 0.06);
    this.gravel.gain.setTargetAtTime(motor && loose ? clamp(speed / 30, 0, 0.35) + s * 0.4 : s * 0.12, t, 0.05);
    this.wind.gain.setTargetAtTime(0.03 + (kind ? clamp((speed - 8) / 45, 0, 1) * 0.3 : 0), t, 0.2);
    // patinete: zumbido eléctrico; bicicleta: carraca cuando no se pedalea
    this.whine.o.frequency.setTargetAtTime(180 + speed * 75, t, 0.05); this.whine.g.gain.setTargetAtTime(kind === "patinete" ? 0.012 + gas * 0.03 : 0, t, 0.06);
    if (kind === "bicicleta" && gas <= 0 && speed > 1.5 && (this.click0 -= dt * speed * 3.2) < 0) { this.click0 = 1; this.burst(0.05, 5200, 0.012, { type: "highpass" }); }
  }
  /** Motores más próximos del tráfico. */
  traffic(list: { kind: string; share: number; gas: number; x: number; z: number }[], dt: number) { if (this.ctx) this.around.forEach((v, i) => { const c = list[i]; if (!c) { v.mute(); return; } const { k, pan } = this.from(c, 9); v.run(c.kind, c.share, c.gas, k * 0.8, pan, dt); }); }
  /** Sirenas más próximas. */
  siren(list: Place[]) { if (this.ctx) this.sirens.forEach(({ g, pan }, i) => { const p = list[i] && this.from(list[i], 30), t = this.ctx!.currentTime; g.gain.setTargetAtTime(p ? p.k * 0.16 : 0, t, 0.12); if (p) pan.pan.setTargetAtTime(p.pan, t, 0.1); }); }

  /** Alarma más próxima de cada clase. */
  alarm(list: (Place | undefined)[]) { if (this.ctx) this.alarms.forEach(({ g, pan }, i) => { const at = list[i], p = at && this.from(at, 16), t = this.ctx!.currentTime; g.gain.setTargetAtTime(p ? p.k * 0.17 : 0, t, 0.04); if (p) pan.pan.setTargetAtTime(p.pan, t, 0.1); }); }

  setHorn(kind: string | null) {
    if (!this.ctx || !!this.horn === !!kind) return;
    const t = this.ctx.currentTime;
    if (!kind) { this.horn!.g.gain.setTargetAtTime(0, t, 0.015); for (const o of this.horn!.os) o.stop(t + 0.12); this.horn = null; return; }
    const [notes, type] = voiceOf(kind).horn, g = this.ctx.createGain(), f = this.ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 2600;
    g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(0.13 / notes.length ** 0.5, t, 0.012); f.connect(g); g.connect(this.master);
    this.horn = { g, os: notes.map((hz) => { const o = this.ctx!.createOscillator(); o.type = type; o.frequency.value = hz; o.connect(f); o.start(); return o; }) };
  }
  /** Bocinazo de otro conductor: uno largo o dos cortos. */
  honk(kind: string, at: Place) {
    const [notes, type, length] = voiceOf(kind).horn, { k, pan } = this.from(at, 22), twice = Math.random() < 0.5;
    for (const hz of notes) for (const delay of twice ? [0, length * 0.75] : [0]) this.tone((0.11 * k) / notes.length ** 0.5, hz, hz * 0.995, twice ? length * 0.6 : length * 1.4, { type, pan, delay, attack: 0.015 });
  }
  bell() { for (const [hz, delay] of [[2100, 0], [2650, 0.01], [2100, 0.16], [2650, 0.17]]) this.tone(0.09, hz, hz * 0.999, 0.5, { delay }); }

  shot(id: string, at?: Place) {
    const s = SHOTS[id], { k, pan, away } = this.from(at, 34), v = s.volume * k * 0.9, far = clamp(1 - away / 90, 0.25, 1), j = 0.94 + Math.random() * 0.12;
    this.burst(v * 0.9 * far, s.crack * j, 0.025, { type: "highpass", pan });
    this.burst(v * 1.1, s.body[0] * j * far * 1.6, s.body[1], { to: s.body[0] * 0.35, pan });
    this.tone(v * 1.1, s.thump[0] * j, s.thump[0] * 0.3, s.thump[1] * 1.6, { pan });
    this.burst(v * 0.3, 620 * far, 0.25 + s.tail, { to: 160, pan, delay: 0.02 });
    if (at) return;
    if (s.rack) for (const [delay, hz] of [[s.rack, 1500], [s.rack + 0.14, 2300]]) this.burst(0.3, hz, 0.05, { type: "bandpass", q: 3, delay });
    // el casquillo cae y rebota
    else if (id !== "lanzacohetes") for (const [delay, n] of [[0.42, 1], [0.53, 0.5]]) this.tone(0.02 * n, 4300 * j, 3900, 0.07, { delay: delay + Math.random() * 0.1 });
  }
  /** Descarga: chasquido y crepitar eléctrico que se apaga. */
  zap(at?: Place) {
    const { k, pan } = this.from(at, 16);
    this.burst(0.5 * k, 2200, 0.05, { type: "highpass", pan });
    for (let i = 0; i < 26; i++) { const delay = 0.03 + i * 0.034 + Math.random() * 0.012, v = 0.24 * k * (1 - i / 32); this.burst(v, 3000 + Math.random() * 2600, 0.014, { type: "highpass", delay, pan }); this.tone(v * 0.45, 150 + Math.random() * 40, 95, 0.026, { type: "square", delay, pan }); }
  }
  /** Grilletes que se cierran, uno y otro, y un acorde seco. */
  cuffs() {
    for (const from of [0.05, 0.55]) { for (let i = 0; i < 6; i++) this.burst(0.3, 3400 + i * 130, 0.018, { type: "bandpass", q: 6, delay: from + i * 0.035 }); this.tone(0.14, 1900, 1500, 0.09, { type: "triangle", delay: from + 0.23 }); }
    for (const hz of [98, 147, 196]) this.tone(0.3, hz, hz * 0.98, 1.6, { type: "sawtooth", delay: 1, attack: 0.02 });
  }
  /** Cambio de cargador, repartido en lo que dura la recarga. */
  reload(id: string, length: number) {
    if (id === "escopeta") { for (let i = 0; i < 4; i++) this.burst(0.2, 1300 + i * 60, 0.045, { type: "bandpass", q: 4, delay: 0.2 + i * length * 0.17 }); this.rack(length * 0.86); return; }
    if (id === "lanzacohetes") { this.burst(0.25, 500, 0.3, { type: "bandpass", q: 1.5, delay: length * 0.35, to: 900 }); this.tone(0.2, 170, 90, 0.12, { delay: length * 0.6 }); this.rack(length * 0.8); return; }
    this.burst(0.2, 1900, 0.04, { type: "bandpass", q: 4, delay: 0.1 }); this.burst(0.1, 900, 0.07, { delay: 0.14 });
    this.burst(0.3, 1200, 0.05, { type: "bandpass", q: 3, delay: length * 0.55 }); this.tone(0.1, 240, 120, 0.05, { delay: length * 0.55 });
    this.rack(length * 0.8);
  }
  private rack(delay: number) { this.burst(0.24, 1700, 0.06, { type: "bandpass", q: 3, delay }); this.burst(0.28, 2500, 0.04, { type: "bandpass", q: 3, delay: delay + 0.1 }); }

  /** Se oye más sorda cuanto más lejos. */
  explosion(away: number) {
    const k = 1 / (1 + away / 28);
    this.burst(1.2 * k, 2400 * k + 300, 0.18); this.burst(1.6 * k, 260 + 900 * k, 1.1, { to: 90 }); this.tone(1.4 * k, 95, 24, 0.9);
    this.burst(0.5 * k, 420, 1.9, { to: 70, delay: 0.12 });
    for (let i = 0; i < 7; i++) this.burst(0.12 * k * Math.random(), 1400 + Math.random() * 2600, 0.05, { type: "bandpass", q: 4, delay: 0.35 + Math.random() * 1.1 });
  }
  /** Choque: chapa que se arruga y, si es fuerte, cristales. */
  crash(force: number, at?: Place) {
    const { k, pan } = this.from(at), v = clamp(force / 14, 0.08, 0.9) * k;
    this.burst(v, 500 + force * 90, 0.3, { to: 180, pan }); this.tone(v * 0.7, 120, 45, 0.16, { pan });
    this.burst(v * 0.45, 900 + Math.random() * 500, 0.22, { type: "bandpass", q: 7, pan, delay: 0.015 });
    if (force > 9) for (let i = 0; i < 9; i++) this.tone(0.035 * k, 2800 + Math.random() * 4200, 2600, 0.05 + Math.random() * 0.1, { delay: 0.05 + Math.random() * 0.35, pan });
  }
  /** Luna que estalla y cristales que caen. */
  glass(at?: Place) {
    const { k, pan } = this.from(at, 18);
    this.burst(0.7 * k, 2600, 0.09, { type: "highpass", pan }); this.burst(0.5 * k, 900, 0.08, { pan });
    for (let i = 0; i < 22; i++) this.tone(0.05 * k * (1 - i / 30), 2600 + Math.random() * 4800, 2400, 0.04 + Math.random() * 0.12, { delay: 0.03 + (i / 22) * 0.55 + Math.random() * 0.05, pan });
  }
  /** Ganzúa hurgando en la cerradura. */
  scrape() { this.burst(0.09, 3000 + Math.random() * 2200, 0.02 + Math.random() * 0.03, { type: "bandpass", q: 6 }); if (Math.random() < 0.4) this.tone(0.03, 2400 + Math.random() * 900, 2000, 0.04, { type: "triangle" }); }
  unlock() { this.burst(0.3, 1600, 0.04, { type: "bandpass", q: 4 }); this.tone(0.14, 520, 260, 0.06, { type: "triangle", delay: 0.02 }); }
  boot() { this.unlock(); this.burst(0.3, 500, 0.12, { delay: 0.08 }); this.burst(0.1, 1200, 0.5, { type: "bandpass", q: 5, to: 2100, delay: 0.14, attack: 0.05 }); }
  /** Cables que se tocan al hacer el puente. */
  spark() { for (let i = 0; i < 4; i++) { const delay = i * 0.028; this.burst(0.16, 3600 + Math.random() * 2400, 0.012, { type: "highpass", delay }); this.tone(0.06, 130, 90, 0.022, { type: "square", delay }); } }
  /** Motor de arranque: gira a trompicones hasta que prende. */
  starter(pitch: number) { for (let i = 0; i < 7; i++) { const delay = i * 0.09; this.tone(0.2, 118 * pitch * (1 + i * 0.03), 84 * pitch, 0.085, { type: "sawtooth", delay, attack: 0.012 }); this.burst(0.12, 900, 0.07, { type: "bandpass", q: 2, delay }); } this.burst(0.5, 260, 0.3, { delay: 0.64, to: 120 }); }
  /** Impacto de bala. */
  impact(what: "chapa" | "muro" | "cuerpo", at: Place) {
    const { k, pan } = this.from(at, 14), now = this.ctx?.currentTime ?? 0;
    if (now - this.last < 0.03) return;
    this.last = now;
    if (what === "chapa") { this.tone(0.12 * k, 1500 + Math.random() * 1500, 700, 0.12, { type: "triangle", pan }); this.burst(0.25 * k, 3200, 0.04, { type: "bandpass", q: 3, pan }); }
    else if (what === "cuerpo") this.burst(0.4 * k, 420, 0.09, { pan });
    else { this.burst(0.22 * k, 1500, 0.07, { type: "bandpass", q: 1.2, pan }); if (Math.random() < 0.25) this.tone(0.05 * k, 3300, 1100, 0.28, { pan, attack: 0.01 }); }
  }
  /** Golpe cuerpo a cuerpo: puño o madera. */
  thud(wood = false, at?: Place) {
    const { k, pan } = this.from(at, 12), j = 0.9 + Math.random() * 0.2;
    this.burst(0.5 * k, 380 * j, 0.11, { pan }); this.tone(0.45 * k, 140 * j, 55, 0.1, { pan }); this.burst(0.2 * k, 1900 * j, 0.025, { type: "bandpass", q: 1.5, pan });
    if (wood) this.tone(0.3 * k, 620 * j, 480, 0.09, { type: "triangle", pan });
  }
  /** Quejido corto: una vocal cerrada, más aguda o más grave según la persona. */
  grunt(pitch: number, at?: Place) {
    if (!this.ctx) return;
    const { k, pan } = this.from(at, 12);
    if (k < 0.05) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), hz = (105 + pitch * 115) * (0.94 + Math.random() * 0.12), end = 0.16 + Math.random() * 0.12;
    o.type = "sawtooth"; o.frequency.setValueAtTime(hz * 1.25, t); o.frequency.exponentialRampToValueAtTime(hz * 0.72, t + end);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.001, 1.8 * k), t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + end);
    for (const [f0, q] of [[620 + pitch * 160, 7], [1080 + pitch * 200, 9], [2500, 9]]) { const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = f0; f.Q.value = q; o.connect(f); f.connect(g); }
    this.out(g, pan); o.start(t); o.stop(t + end + 0.02);
  }
  swing(heavy = false, at?: Place) { const { k, pan } = this.from(at, 10); this.burst((heavy ? 0.17 : 0.1) * k, heavy ? 500 : 800, heavy ? 0.22 : 0.14, { type: "bandpass", q: 1.1, to: heavy ? 1300 : 1700, attack: 0.05, pan }); }
  /** Billetes al bolsillo. */
  cash() { for (let i = 0; i < 5; i++) this.burst(0.13, 4200 + Math.random() * 1800, 0.03, { type: "bandpass", q: 1.4, delay: i * 0.035 }); this.tone(0.1, 1560, 1550, 0.22, { delay: 0.12 }); this.tone(0.1, 2090, 2080, 0.34, { delay: 0.19 }); }
  /** Campanilla de la puerta de un local. */
  chime() { for (const [hz, delay] of [[1318, 0], [1047, 0.18]]) this.tone(0.07, hz, hz * 0.998, 0.7, { delay }); }
  bite(drink: boolean) { if (drink) for (let i = 0; i < 4; i++) this.burst(0.08, 700 + i * 120, 0.07, { type: "bandpass", q: 5, delay: i * 0.08 }); else for (let i = 0; i < 3; i++) this.burst(0.2, 1500 + Math.random() * 900, 0.05, { type: "bandpass", q: 2, delay: i * 0.13 }); }
  click() { this.burst(0.14, 3800, 0.025, { type: "bandpass", q: 2 }); }
  /** Portazo: el de un vehículo grande es más hueco; a las motos se les pone la pata. */
  door(kind?: string) {
    if (kind && ["bicicleta", "patinete", "moto", "escuter", "pepemoto", "pacomoto", "damamoto", "ciclomotor"].includes(kind)) { this.burst(0.18, 2200, 0.04, { type: "bandpass", q: 4 }); this.tone(0.06, 900, 700, 0.06, { type: "triangle" }); return; }
    const big = kind && ["camion", "autobus", "furgoneta", "furgon", "blindado"].includes(kind) ? 0.7 : 1;
    this.burst(0.16, 1800, 0.03, { type: "bandpass", q: 3 }); this.burst(0.42, 420 * big, 0.14, { delay: 0.06 }); this.tone(0.35, 130 * big, 55, 0.13, { delay: 0.06 });
  }
  /** Pisada: seca en la acera, blanda en la hierba y la tierra. */
  step(soft: boolean, run: boolean) { const v = run ? 2.6 : 1.7, j = 0.85 + Math.random() * 0.3; if (soft) this.burst(0.06 * v, 900 * j, 0.09, { type: "bandpass", q: 0.7 }); else { this.burst(0.07 * v, 700 * j, 0.05); this.burst(0.025 * v, 2600 * j, 0.02, { type: "bandpass", q: 1.5 }); } }
  land(force: number) { this.burst(0.12 + force * 0.25, 380, 0.12); }
  /** Bandada que levanta el vuelo. */
  flutter(at: Place) { const { k, pan } = this.from(at, 12); for (let i = 0; i < 12; i++) this.burst(0.16 * k * (1 - i / 14), 750 + Math.random() * 500, 0.045, { type: "bandpass", q: 1, delay: i * 0.055 + Math.random() * 0.03, pan }); }
  coo(at: Place) { const { k, pan } = this.from(at, 7); for (const [hz, delay, l] of [[290, 0, 0.16], [330, 0.2, 0.3], [285, 0.54, 0.2]]) this.tone(0.06 * k, hz, hz * 0.93, l, { delay, pan, attack: 0.05 }); }
  /** Pájaros sueltos de día y grillos de noche. */
  ambience(dt: number, night: number) {
    if (!this.ctx || (this.bird -= dt) > 0) return;
    const pan = (Math.random() * 2 - 1) * 0.8 || 0.1;
    if (night > 0.6) { this.bird = 0.7 + Math.random() * 0.5; for (let i = 0; i < 3; i++) this.tone(0.008, 4300, 4250, 0.035, { delay: i * 0.055, pan: 0.5, attack: 0.008 }); return; }
    this.bird = 2.5 + Math.random() * 7;
    const hz = 2600 + Math.random() * 1700, n = 2 + Math.floor(Math.random() * 4), up = Math.random() < 0.5 ? 1.3 : 0.75;
    for (let i = 0; i < n; i++) this.tone(0.013, hz * (1 + Math.random() * 0.12), hz * up, 0.07 + Math.random() * 0.05, { delay: i * (0.1 + Math.random() * 0.05), pan, attack: 0.012 });
  }
  /** Golpe grave que acompaña a la pantalla de eliminado. */
  defeat() { this.tone(0.8, 82, 38, 2.4, { type: "sawtooth", attack: 0.01 }); this.tone(0.5, 123, 57, 2.4, { type: "triangle", attack: 0.01 }); this.burst(0.7, 300, 1.4, { to: 60 }); }

  silence() { this.drive(null, 0, 0, 0, 0, false, 0.2); this.setHorn(null); if (this.ctx) for (const v of this.around) v.mute(); this.siren([]); this.alarm([]); this.chase(false, false, 0); this.tune?.g.gain.setTargetAtTime(0, this.ctx!.currentTime, 0.15); }
}
