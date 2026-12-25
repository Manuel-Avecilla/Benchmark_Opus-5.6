import { clamp, damp } from "./math";

/** Voz de un vehículo. Todo sintetizado: armónicos del escape, aspereza de la combustión y pitido propios. */
export interface Voice {
  /** Hercios al ralentí y a tope. */ hz: [number, number]; gears: number;
  /** Peso de cada armónico: los graves dan cuerpo; los agudos, nervio. */ tone: number[];
  /** Ruido de escape, brillo del filtro y volumen. */ rough: number; bright: number; volume: number;
  /** Notas del claxon, forma de onda y duración del toque de quien se impacienta. */ horn: [number[], OscillatorType, number];
}

const car = (o: Partial<Voice>): Voice => ({ hz: [38, 165], gears: 5, tone: [0.5, 1, 0.45, 0.6, 0.2, 0.25, 0.1], rough: 0.3, bright: 1, volume: 1, horn: [[392, 494], "square", 0.45], ...o });
const VOICES: Record<string, Voice> = {
  utilitario: car({ hz: [42, 185], tone: [0.3, 1, 0.3, 0.7, 0.2, 0.3, 0.1], horn: [[440, 554], "square", 0.3] }),
  berlina: car({}),
  familiar: car({ hz: [36, 150], rough: 0.4, horn: [[370, 466], "square", 0.5] }),
  // seis cilindros: grave y lleno
  todocamino: car({ hz: [32, 135], tone: [0.7, 0.6, 1, 0.4, 0.3, 0.5, 0.1], rough: 0.45, bright: 0.85, volume: 1.15, horn: [[330, 415], "sawtooth", 0.5] }),
  deportivo: car({ hz: [46, 270], gears: 6, tone: [0.6, 0.7, 0.9, 1, 0.7, 0.8, 0.6, 0.5, 0.3], rough: 0.25, bright: 1.9, volume: 1.25, horn: [[466, 587], "sawtooth", 0.35] }),
  descapotable: car({ hz: [42, 220], tone: [0.5, 1, 0.8, 0.7, 0.5, 0.4, 0.2], bright: 1.4, horn: [[494, 622], "square", 0.35] }),
  // refrigerado por aire: traqueteo y poco más
  clasico: car({ hz: [30, 118], gears: 4, tone: [1, 0.35, 0.7, 0.2, 0.55, 0.15, 0.4], rough: 0.75, bright: 0.8, volume: 0.95, horn: [[349], "sawtooth", 0.25] }),
  // diésel: picado y áspero
  taxi: car({ hz: [31, 125], tone: [1, 0.8, 0.7, 0.5, 0.6, 0.35, 0.4], rough: 0.7, bright: 1.1, horn: [[415, 523], "square", 0.6] }),
  furgoneta: car({ hz: [29, 112], tone: [1, 0.8, 0.8, 0.6, 0.6, 0.4, 0.4], rough: 0.85, bright: 1, volume: 1.1, horn: [[349, 440], "sawtooth", 0.5] }),
  camioneta: car({ hz: [28, 118], tone: [1, 0.7, 0.9, 0.4, 0.5, 0.4, 0.2], rough: 0.7, bright: 0.9, volume: 1.2, horn: [[311, 392], "sawtooth", 0.6] }),
  camion: car({ hz: [22, 72], gears: 8, tone: [1, 0.9, 0.7, 0.7, 0.5, 0.5, 0.4], rough: 1, bright: 0.75, volume: 1.5, horn: [[185, 233, 277], "sawtooth", 0.9] }),
  autobus: car({ hz: [24, 78], gears: 4, tone: [1, 0.6, 0.8, 0.5, 0.4, 0.3, 0.3], rough: 0.8, bright: 0.65, volume: 1.4, horn: [[233, 294], "sawtooth", 0.8] }),
  policia: car({ hz: [40, 195], tone: [0.5, 1, 0.6, 0.7, 0.4, 0.4, 0.2], bright: 1.3, volume: 1.1, horn: [[415, 523], "square", 0.4] }),
  furgon: car({ hz: [27, 104], tone: [1, 0.8, 0.8, 0.6, 0.6, 0.4, 0.4], rough: 0.9, volume: 1.25, horn: [[294, 370], "sawtooth", 0.6] }),
  blindado: car({ hz: [24, 84], gears: 6, tone: [1, 0.9, 0.8, 0.6, 0.6, 0.4, 0.3], rough: 0.95, bright: 0.8, volume: 1.4, horn: [[262, 330], "sawtooth", 0.8] }),
  // dos tiempos: una chicharra
  ciclomotor: car({ hz: [88, 340], gears: 1, tone: [0.7, 0.5, 1, 0.3, 0.8, 0.2, 0.6, 0.2, 0.4], rough: 0.55, bright: 1.9, volume: 0.65, horn: [[620], "square", 0.25] }),
  escuter: car({ hz: [58, 165], gears: 1, tone: [1, 0.6, 0.5, 0.35, 0.2], rough: 0.4, bright: 0.9, volume: 0.75, horn: [[587], "square", 0.25] }),
  moto: car({ hz: [62, 400], gears: 6, tone: [0.5, 0.9, 0.7, 1, 0.6, 0.7, 0.5, 0.4], rough: 0.2, bright: 2.2, volume: 1.05, horn: [[523, 659], "square", 0.3] }),
};
VOICES.pepemoto = VOICES.pacomoto = VOICES.damamoto = VOICES.escuter;
export const voiceOf = (kind: string) => VOICES[kind] ?? VOICES.berlina;

/** Altura de vueltas, de 0 a 1, según la marcha que toca a cada velocidad. */
export function revs(v: Voice, share: number) {
  const s = clamp(share, 0, 1), g = v.gears, top = (i: number) => ((i + 1) / g) ** 1.25;
  if (g === 1) return 0.12 + 0.88 * s;
  let i = 0;
  while (i < g - 1 && s > top(i)) i++;
  const low = i ? top(i - 1) : 0, f = (s - low) / (top(i) - low);
  return i ? 0.45 + 0.5 * f : 0.08 + 0.87 * f;
}

/** Un motor sonando: dos osciladores con el timbre del vehículo y ruido de escape modulado por la combustión. */
export class EngineVoice {
  private a: OscillatorNode; private b: OscillatorNode; private filter: BiquadFilterNode; private puff: GainNode; private beat: GainNode; private gain: GainNode; private pan: StereoPannerNode;
  private kind = ""; private rpm = 0; private load = 0;
  private static waves = new WeakMap<BaseAudioContext, Map<string, PeriodicWave>>();

  constructor(private ctx: BaseAudioContext, out: AudioNode, noise: AudioBuffer) {
    const c = ctx, hiss = c.createBufferSource(), band = c.createBiquadFilter();
    this.a = c.createOscillator(); this.b = c.createOscillator(); this.filter = c.createBiquadFilter(); this.puff = c.createGain(); this.beat = c.createGain(); this.gain = c.createGain(); this.pan = c.createStereoPanner();
    this.filter.type = "lowpass"; this.filter.Q.value = 1.4; band.type = "bandpass"; band.frequency.value = 480; band.Q.value = 0.6; this.gain.gain.value = this.puff.gain.value = this.beat.gain.value = 0;
    hiss.buffer = noise; hiss.loop = true;
    this.a.connect(this.filter); this.b.connect(this.filter);
    // cada explosión del motor abre un instante el ruido del escape
    hiss.connect(band); band.connect(this.puff); this.b.connect(this.beat); this.beat.connect(this.puff.gain); this.puff.connect(this.filter);
    this.filter.connect(this.gain); this.gain.connect(this.pan); this.pan.connect(out);
    this.a.start(); this.b.start(); hiss.start();
  }

  private wear(kind: string) {
    if (kind === this.kind) return;
    this.kind = kind;
    let all = EngineVoice.waves.get(this.ctx);
    if (!all) EngineVoice.waves.set(this.ctx, (all = new Map()));
    let w = all.get(kind);
    if (!w) { const t = voiceOf(kind).tone; w = this.ctx.createPeriodicWave(new Float32Array(t.length + 1), new Float32Array([0, ...t])); all.set(kind, w); }
    this.a.setPeriodicWave(w); this.b.setPeriodicWave(w);
  }

  /** `share`: velocidad respecto a la punta; `gas` de 0 a 1; `level` y `pan`, cómo se oye desde donde está el jugador. */
  run(kind: string, share: number, gas: number, level: number, pan: number, dt: number) {
    const v = voiceOf(kind), t = this.ctx.currentTime, goal = revs(v, share);
    if (kind !== this.kind) this.rpm = goal;
    this.wear(kind);
    // al cambiar de marcha las vueltas caen, y el motor afloja un momento
    const shift = this.rpm - goal > 0.2; this.rpm = damp(this.rpm, goal, shift ? 11 : 7, dt); this.load = damp(this.load, shift ? 0 : gas, 12, dt);
    const hz = v.hz[0] + (v.hz[1] - v.hz[0]) * this.rpm;
    this.a.frequency.setTargetAtTime(hz, t, 0.03); this.b.frequency.setTargetAtTime(hz * 0.503, t, 0.03);
    this.filter.frequency.setTargetAtTime((230 + this.rpm * 1000 + this.load * 750) * v.bright, t, 0.05);
    this.puff.gain.setTargetAtTime(v.rough * (0.35 + this.load * 0.5), t, 0.05); this.beat.gain.setTargetAtTime(v.rough * 0.9, t, 0.05);
    this.gain.gain.setTargetAtTime(level * v.volume * (0.075 + this.rpm * 0.035 + this.load * 0.06), t, 0.06); this.pan.pan.setTargetAtTime(pan, t, 0.05);
  }
  mute() { this.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08); }
}
