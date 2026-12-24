import * as THREE from "three";
import { clamp, lerp } from "../core/math";
import { type Finish, Shape, type V3 } from "./shape";
import { livery } from "./livery";
import { armoured } from "./armoured";
import { SPECS } from "./specs";

const PAINT: Finish = [0xffffff, 1, 1], PLASTIC: Finish = [0x25272a, 0, 0.12], BLACK: Finish = [0x0d0e10, 0, 0], RUBBER: Finish = [0x17181a, 0, 0], CHROME: Finish = [0xc6cacc, 0, 1], METAL: Finish = [0x8d9193, 0, 0.5];
const LAMP: Finish = [0xf6f3e4, 0, 1], RED: Finish = [0xb5160f, 0, 0.8], AMBER: Finish = [0xe07b14, 0, 0.7], CLEAR: Finish = [0xe8e6df, 0, 0.8], PLATE: Finish = [0xf4f4ee, 0, 0], DARK_GLASS: Finish = [0x26333c, 0, 1], GLASS: Finish = [0x1b272e, 0, 1];
const SEAT: Finish = [0x4a4b50, 0, 0], TRIM: Finish = [0x2e2f33, 0, 0];

/** Ventanillas de un lado, como tramos de 0 a 1 entre el parabrisas y la luneta. */
interface Cabin { cowl: number; roof: [number, number]; back: number; top: number; /** Ancho del techo respecto a la base. */ taper: number; side: [number, number][]; rear?: boolean; /** Sin techo. */ open?: boolean; /** Hasta dónde llega el habitáculo por dentro. */ inside?: number; seats?: number[] }
interface Body {
  /** Extremos, si no son los del vehículo: la cabina de un camión acaba antes que él. */ from?: number; to?: number;
  sill: number; /** Altura de la chapa bajo las ventanillas, de delante a atrás. */ line: [number, number][];
  cabin: Cabin; /** Curva en planta y caída del morro y de la zaga. */ bow: number; rake: [number, number]; round?: number;
  doors: number[]; bumper: Finish; front: "parrilla" | "redondos" | "finos" | "chata" | "autobus" | "doble"; tail: "vertical" | "ancho" | "redondo" | "bajo";
  strip?: boolean; cladding?: boolean; rails?: boolean; spoiler?: boolean; bed?: [number, number]; exhaust?: number;
  /** Color del techo y del marco del parabrisas, si no es el del vehículo; y rotulación policial. */ crown?: Finish; rotulo?: Parameters<typeof livery>[2];
  extra?: (s: Shape, g: Shape, fine: boolean, L: number, W: number) => void;
}

/** El blindado con las puertas de atrás reventadas. */
export const OPEN = "blindado abierto";
/** Coches con maletero que se puede forzar: con portón, o con tapa. Al nombre se le añade `LIFTED` para el modelo con él abierto. */
const HATCH = ["utilitario", "familiar", "todocamino", "furgoneta"], DECK = ["berlina", "taxi", "deportivo", "descapotable"];
export const BOOTS = new Set([...HATCH, ...DECK]), LIFTED = " forzado";

/** Maletero abierto, sobre la carrocería cerrada: el hueco oscuro, lo que hay dentro y la tapa levantada. */
function boot(s: Shape, kind: string, b: Body) {
  const { length: L, width: W } = SPECS[kind], c = b.cabin, y = at(b.line, c.back), w = W * 0.4, VOID: Finish = [0x060606, 0, 0];
  if (HATCH.includes(kind)) {
    const top = c.top - 0.05, z = c.roof[1] + 0.05, rear = Math.max(c.back, L / 2) + 0.07, long = Math.hypot(top - y, rear - z) + 0.3;
    // de la luneta al parachoques, por fuera
    s.grid([-w, w].map((x) => [[top, z + 0.06], [y + 0.02, rear], [y - 0.42, rear]].map(([yy, q]): V3 => [x, yy, q])), VOID, [0, y, 0]);
    s.box(w * 1.1, 0.2, 0.05, -w * 0.3, y - 0.3, rear + 0.01, [0x5b3a26, 0, 0]); s.box(w * 0.5, 0.13, 0.05, w * 0.6, y - 0.33, rear + 0.01, [0x3f5668, 0, 0]);
    const lid = (from: number, to: number, f: Finish, t: number, k = 1) => s.grid([-w * k, w * k].map((x) => [from, to].map((q): V3 => [x, top + 0.05 + q * 0.3 + t, z + q * 0.95])), f, [0, t > 0 ? 0 : 9, z]);
    for (const t of [0.03, -0.03]) { lid(0, long, t > 0 ? PAINT : TRIM, t); lid(0.12, long * 0.58, DARK_GLASS, t * 1.3, 0.86); }
    return;
  }
  const z0 = c.back + 0.06, z1 = L / 2 - 0.08, long = z1 - z0 + 0.1;
  s.grid([-w, w].map((x) => [z0, (z0 + z1) / 2, z1].map((q): V3 => [x, at(b.line, q) + 0.05, q])), VOID, [0, 0, (z0 + z1) / 2]);
  s.box(w * 0.9, 0.05, long * 0.45, -w * 0.35, y + 0.05, (z0 + z1) / 2, [0x5b3a26, 0, 0]);
  for (const t of [0.025, -0.025]) s.grid([-w, w].map((x) => [0, long].map((q): V3 => [x, y + 0.05 + q * 0.94, z0 + q * 0.34 - t])), t > 0 ? TRIM : PAINT, [0, y, t > 0 ? z0 - 9 : z0 + 9]);
}

const SEDAN: Body = {
  sill: 0.23, line: [[-2.25, 0.7], [-1.9, 0.77], [-0.98, 0.88], [0, 0.9], [1.35, 0.94], [2, 0.94], [2.25, 0.9]], bow: 0.12, rake: [0.1, -0.05],
  cabin: { cowl: -0.98, roof: [-0.22, 0.95], back: 1.55, top: 1.43, taper: 0.8, side: [[0.1, 0.45], [0.49, 0.8]], rear: true, seats: [0.05, 0.95] },
  doors: [-0.82, 0.12, 0.98], bumper: PAINT, front: "parrilla", tail: "ancho", strip: true, exhaust: -0.5,
};
const VAN: Body = {
  sill: 0.26, line: [[-2.37, 0.84], [-2.15, 0.98], [-1.72, 1.06], [2.37, 1.06]], bow: 0.12, rake: [0.12, -0.02],
  cabin: { cowl: -1.75, roof: [-1.02, 2.22], back: 2.33, top: 2.02, taper: 0.9, side: [[0.06, 0.25]], rear: true, inside: -0.35, seats: [-0.72] },
  doors: [-1.62, -0.6, 0.62], bumper: PLASTIC, front: "chata", tail: "vertical", strip: true, exhaust: 0.6,
  extra: (s, _g, fine, _L, W) => { if (fine) { const n = s.size; s.box(0.03, 0.035, 1.75, W / 2 - 0.01, 1.1, 1.3, PLASTIC); s.mirror(n); s.box(0.015, 1.5, 0.02, 0, 1.1, 2.4, BLACK); } },
};
/** Puente de luces azul. Los destellos los pone `police.ts`. */
function lightbar(s: Shape, fine: boolean, y: number, z: number) {
  const BLUE: Finish = [0x2a62c8, 0, 1];
  s.box(1.26, 0.035, 0.26, 0, y + 0.06, z, PLASTIC); s.box(0.22, 0.09, 0.22, 0, y + 0.12, z, [0xb9c4d2, 0, 1], 0, 0.94);
  for (const x of [-0.37, 0.37]) { s.box(0.52, 0.1, 0.25, x, y + 0.125, z, BLUE, 0, 0.94); if (fine) for (const k of [-0.13, 0, 0.13]) s.box(0.012, 0.102, 0.256, x + k, y + 0.125, z, [0x173a80, 0, 1], 0, 0.94); }
  for (const x of [-0.5, 0.5]) s.box(0.06, 0.08, 0.16, x, y + 0.02, z, PLASTIC);
}
const BODIES: Record<string, Body> = {
  utilitario: {
    sill: 0.23, line: [[-1.87, 0.7], [-1.5, 0.8], [-0.95, 0.9], [0, 0.92], [1.5, 0.98], [1.87, 0.94]], bow: 0.14, rake: [0.12, -0.05],
    cabin: { cowl: -0.98, roof: [-0.3, 1.3], back: 1.74, top: 1.45, taper: 0.8, side: [[0.1, 0.5], [0.54, 0.84]], rear: true, seats: [0.12, 0.85] },
    doors: [-0.78, 0.3], bumper: PLASTIC, front: "parrilla", tail: "vertical", strip: true, exhaust: 0.45,
  },
  berlina: SEDAN,
  taxi: {
    ...SEDAN, extra: (s, _g, fine, _L, W) => {
      s.box(0.42, 0.13, 0.14, 0, 1.53, 0.1, [0x2f8f4e, 0, 0.4], 0, 0.8); s.box(0.26, 0.07, 0.15, 0, 1.53, 0.1, PLATE);
      // banda diagonal en las puertas traseras
      if (fine) { const n = s.size; s.grid([0, 1].map((k) => [0.36, 0.5, 0.68, 0.8].map((y): V3 => [W / 2 + 0.012 - Math.abs(y - 0.55) ** 2 * 0.25, y, 0.3 + k * 0.17 + (y - 0.36) * 0.8])), [0xe3b21c, 0, 0.6], [0, 0.5, 0.4]); s.mirror(n); }
    },
  },
  familiar: {
    ...SEDAN, line: [[-2.3, 0.7], [-1.95, 0.77], [-1.02, 0.88], [0, 0.9], [2.1, 0.96], [2.3, 0.92]], rake: [0.1, -0.05],
    cabin: { cowl: -1.02, roof: [-0.26, 1.85], back: 2.18, top: 1.46, taper: 0.81, side: [[0.08, 0.34], [0.37, 0.62], [0.65, 0.92]], rear: true, seats: [0, 0.9] },
    doors: [-0.84, 0.08, 0.95], tail: "vertical", rails: true,
  },
  todocamino: {
    sill: 0.36, line: [[-2.25, 0.92], [-1.95, 1], [-1, 1.07], [0, 1.09], [1.9, 1.14], [2.25, 1.08]], bow: 0.1, rake: [0.07, -0.04],
    cabin: { cowl: -1.02, roof: [-0.34, 1.65], back: 2.08, top: 1.72, taper: 0.84, side: [[0.09, 0.38], [0.41, 0.68], [0.71, 0.91]], rear: true, seats: [0, 0.9] },
    doors: [-0.84, 0.06, 0.92], bumper: PLASTIC, front: "parrilla", tail: "vertical", cladding: true, rails: true, exhaust: 0.55,
  },
  deportivo: {
    sill: 0.18, line: [[-2.12, 0.54], [-1.75, 0.64], [-1.3, 0.72], [-0.7, 0.76], [0.3, 0.78], [1.3, 0.86], [2.12, 0.8]], bow: 0.2, rake: [0.2, -0.04], round: 0.2,
    cabin: { cowl: -0.78, roof: [0.1, 0.62], back: 1.6, top: 1.17, taper: 0.76, side: [[0.14, 0.62]], rear: true, inside: 0.75, seats: [0.2] },
    doors: [-0.55, 0.62], bumper: PAINT, front: "finos", tail: "bajo", spoiler: true, exhaust: 0.35,
  },
  descapotable: {
    sill: 0.2, line: [[-2.05, 0.64], [-1.7, 0.72], [-0.75, 0.82], [0, 0.82], [1.1, 0.86], [2.05, 0.8]], bow: 0.16, rake: [0.12, -0.04],
    cabin: { cowl: -0.78, roof: [-0.16, 0.8], back: 0.98, top: 1.28, taper: 0.84, side: [], open: true, seats: [0.12] },
    doors: [-0.62, 0.42], bumper: PAINT, front: "redondos", tail: "redondo", exhaust: -0.42,
    extra: (s) => { s.box(1.2, 0.14, 0.42, 0, 0.9, 1.05, [0x2c2320, 0, 0], 0, 0.86); },
  },
  clasico: {
    sill: 0.24, line: [[-1.65, 0.58], [-1.45, 0.72], [-0.85, 0.82], [0, 0.85], [0.9, 0.86], [1.4, 0.76], [1.65, 0.58]], bow: 0.12, rake: [0.12, -0.12], round: 0.26,
    cabin: { cowl: -0.82, roof: [-0.42, 0.6], back: 1.1, top: 1.4, taper: 0.82, side: [[0.1, 0.55], [0.6, 0.86]], rear: true, seats: [0.12, 0.72] },
    doors: [-0.62, 0.26], bumper: CHROME, front: "redondos", tail: "redondo", exhaust: -0.3,
  },
  furgoneta: VAN,
  // monovolumen compacto: morro corto, parabrisas muy tendido y techo blanco
  policia: {
    sill: 0.24, line: [[-2.2, 0.8], [-1.95, 0.89], [-1.18, 1], [0, 1.01], [1.4, 1.05], [2.2, 1.03]], bow: 0.16, rake: [0.12, -0.04], round: 0.17,
    cabin: { cowl: -1.24, roof: [-0.12, 1.62], back: 2.04, top: 1.6, taper: 0.8, side: [[0.07, 0.165], [0.19, 0.47], [0.495, 0.75], [0.785, 0.9]], rear: true, seats: [0, 0.95] },
    doors: [-0.8, 0.14, 1], bumper: PAINT, front: "doble", tail: "vertical", exhaust: -0.5, crown: [0xf2f1ec, 0, 1],
    rotulo: { stripe: [-0.42, 0], top: 0.93, foot: 0.33, text: [0.3, 0.66], size: 0.125, number: -0.87, bonnet: 0.34 },
    extra: (s, _g, fine) => lightbar(s, fine, 1.61, 0.1),
  },
  furgon: { ...VAN, rotulo: { stripe: [-0.4, 0], top: 0.98, foot: 0.36, text: [0.34, 0.72], size: 0.14, number: -0.95, bonnet: 0.36 }, extra: (s, g, fine, L, W) => { VAN.extra!(s, g, fine, L, W); lightbar(s, fine, 2.04, -0.7); } },
  camioneta: {
    sill: 0.38, line: [[-2.52, 0.9], [-2.2, 0.99], [-1.3, 1.06], [0.4, 1.08], [0.55, 1.04], [2.52, 1.04]], bow: 0.1, rake: [0.07, -0.01],
    cabin: { cowl: -1.32, roof: [-0.66, 0.2], back: 0.42, top: 1.7, taper: 0.84, side: [[0.14, 0.62], [0.68, 0.88]], rear: true, inside: 0.38, seats: [-0.42] },
    doors: [-1.12, -0.1], bumper: CHROME, front: "parrilla", tail: "vertical", cladding: true, bed: [0.56, 2.42], exhaust: 0.6,
  },
  camion: {
    to: -1.28, sill: 0.42, line: [[-3.25, 1.12], [-3.1, 1.22], [-1.28, 1.24]], bow: 0.12, rake: [0.05, 0],
    cabin: { cowl: -3.12, roof: [-2.8, -1.36], back: -1.32, top: 2.25, taper: 0.93, side: [[0.1, 0.72]], inside: -1.34, seats: [-2.25] },
    doors: [-2.98, -1.62], bumper: PLASTIC, front: "chata", tail: "vertical",
    extra: (s, _g, fine, _L, W) => {
      const BOX: Finish = [0xe9e8e2, 0, 0.35];
      s.box(W + 0.02, 2.15, 4.4, 0, 1.92, 1.04, BOX); s.box(0.9, 0.2, 4.6, 0, 0.7, 0.9, PLASTIC); s.box(W - 0.1, 0.12, 0.1, 0, 0.55, 3.18, PLASTIC);
      for (const x of [-0.85, 0.85]) s.box(0.24, 0.13, 0.05, x, 0.62, 3.24, RED);
      if (!fine) return;
      s.box(W + 0.04, 0.07, 4.44, 0, 0.88, 1.04, METAL); s.box(W + 0.04, 0.07, 4.44, 0, 2.96, 1.04, METAL);
      for (const x of [-W / 2 - 0.005, W / 2 + 0.005]) for (const z of [-1.13, 3.21]) s.box(0.05, 2.1, 0.07, x, 1.92, z, METAL);
      // portón trasero, faldón y aletas
      s.box(0.02, 2, 0.02, 0, 1.92, 3.255, BLACK); for (const x of [-0.12, 0.12]) { s.tube([x, 1, 3.28], [x, 2.85, 3.28], 0.02, METAL, 5); s.box(0.14, 0.05, 0.05, x, 1.5, 3.29, METAL); }
      for (const x of [-0.92, 0.92]) { s.box(0.32, 0.04, 1.05, x, 0.86, 1.95, PLASTIC); s.box(0.32, 0.4, 0.03, x, 0.55, 2.52, RUBBER); s.box(0.05, 0.32, 1.6, x, 0.62, 0.4, METAL); }
      s.box(0.5, 0.12, 0.02, 0, 0.7, 3.25, PLATE);
    },
  },
  autobus: {
    sill: 0.3, line: [[-5.2, 1.02], [-5.1, 1.06], [5.2, 1.06]], bow: 0.12, rake: [0.03, 0], round: 0.06,
    cabin: { cowl: -5.17, roof: [-5.05, 5.1], back: 5.18, top: 2.98, taper: 0.97, side: [[0.02, 0.12], [0.13, 0.27], [0.28, 0.42], [0.43, 0.57], [0.58, 0.71], [0.72, 0.85], [0.86, 0.97]], rear: true, seats: [] },
    doors: [], bumper: PLASTIC, front: "autobus", tail: "vertical",
    extra: (s, _g, fine, _L, W) => {
      s.box(W * 0.6, 0.2, 2.6, 0, 3.06, 1.4, [0xe4e3dc, 0, 0.2], 0, 0.9);
      s.box(1.5, 0.24, 0.05, 0, 2.78, -5.2, BLACK); for (let i = 0; i < 9; i++) s.box(0.08, 0.1, 0.02, -0.52 + i * 0.13, 2.78, -5.235, [0xffb52e, 0, 1]);
      // puertas en el lado de la acera
      for (const z of [-4.35, 0.15]) {
        s.box(0.03, 0.72, 1.3, W / 2 + 0.005, 0.74, z, PLASTIC); s.box(0.04, 0.12, 1.3, W / 2 - 0.02, 2.62, z, PLASTIC);
        for (const k of [-0.62, 0, 0.62]) s.box(0.045, 1.62, 0.06, W / 2 - 0.02, 1.85, z + k, PLASTIC);
        for (const k of [-0.31, 0.31]) s.box(0.02, 0.54, 0.5, W / 2 + 0.02, 0.76, z + k, DARK_GLASS);
      }
      for (const x of [-1, 1]) s.box(0.02, 0.22, 10, x * (W / 2 + 0.004), 0.82, 0, [0xf0efe9, 0, 0.8]);
      if (!fine) return;
      for (let z = -2.9; z < 4.6; z += 0.92) for (const x of [-0.92, -0.46, 0.92, ...(z > 1.2 ? [0.46] : [])]) { s.box(0.42, 0.08, 0.42, x, 1, z, [0x355a86, 0, 0]); s.box(0.42, 0.62, 0.07, x, 1.32, z + 0.22, [0x355a86, 0, 0], 0.12); }
      for (const z of [-3.4, -0.5, 2.2]) for (const x of [-0.3, 0.3]) s.tube([x, 0.55, z], [x, 2.85, z], 0.018, [0xe3b21c, 0, 0.5], 5);
      for (const x of [-1, 1]) { s.tube([x * 1.2, 2.55, -5.1], [x * 1.38, 2.5, -5.35], 0.02, PLASTIC, 5); s.box(0.14, 0.42, 0.08, x * 1.4, 2.25, -5.38, PLASTIC); }
    },
  },
};

const at = (line: [number, number][], z: number) => {
  for (let i = 1; i < line.length; i++) if (z <= line[i][0]) return lerp(line[i - 1][1], line[i][1], clamp((z - line[i - 1][0]) / (line[i][0] - line[i - 1][0]), 0, 1));
  return line[line.length - 1][1];
};

/**
 * Carrocería por secciones transversales: se modela el lado derecho y se repite. `fine` da el modelo de cerca, con
 * pasos de rueda, interior y cristales aparte; sin él, el mismo volumen en unos 200 triángulos.
 */
export function carModel(kind: string, fine: boolean): { body: THREE.BufferGeometry; glass: THREE.BufferGeometry | null } {
  const lifted = kind.endsWith(LIFTED);
  if (lifted) kind = kind.slice(0, -LIFTED.length);
  if (kind.startsWith("blindado")) return armoured(fine, kind === OPEN);
  const spec = SPECS[kind], b = BODIES[kind], CROWN = b.crown ?? PAINT, c = b.cabin, s = new Shape(), g = new Shape(), W = spec.width, L = spec.length / 2;
  const zF = b.from ?? -L, zB = b.to ?? L, mid = (zF + zB) / 2, core: V3 = [0, 0.6, mid], R = spec.wheel + 0.07, round = b.round ?? 0.14;
  const axles = [-spec.axle, spec.axle].filter((z) => z - R > zF && z + R < zB + 0.05);
  // las esquinas se cierran en los últimos 45 cm
  const half = (z: number) => { const e = clamp(1 - Math.min(z - zF, zB - z) / 0.45, 0, 1); return (W / 2) * (1 - round * e ** 2.6 - 0.025 * e); };
  const skin = (z: number, y: number) => half(z) * (1 - 0.16 * (y - 0.32 - b.sill) ** 2);
  const bottom = (z: number, arch: number | undefined) => (arch === undefined ? b.sill : spec.wheel + Math.sqrt(Math.max(0, R * R - (z - arch) ** 2)));
  const ring = (z: number, arch?: number): V3[] => {
    const y0 = bottom(z, arch), y1 = at(b.line, z), edge = y1 - 0.045;
    const low = (fine ? [0, 0.3, 0.6, 0.85, 1] : [0, 1]).map((t): V3 => { const y = lerp(y0, edge, t); return [skin(z, y), y, z]; }), w = skin(z, edge), crown = clamp(Math.min(z - zF, zB - z) / 0.2, 0, 1);
    return [...low, [w * 0.975, y1 - 0.012, z], [w * 0.92, y1, z], ...(fine ? [[w * 0.5, y1 + 0.018 * crown, z] as V3] : []), [0, y1 + (fine ? 0.026 * crown : 0), z]];
  };
  // columnas: los extremos, los puntos de la línea, los bordes del habitáculo y los arcos de las ruedas
  const cols: [number, number?][] = [];
  const cut = (z: number) => z > zF && z < zB && !axles.some((a) => fine && Math.abs(z - a) <= R + 0.02);
  const ends = fine ? [0, 0.05, 0.13, 0.26, 0.45] : [0, 0.3];
  for (const z of new Set([...ends.flatMap((e) => [zF + e, zB - e]), ...b.line.map((p) => p[0]), c.cowl, c.back, ...(b.bed ?? [])])) if (z === zF || z === zB || cut(z)) cols.push([z]);
  if (fine) for (const a of axles) { cols.push([a - R - 0.004], [a + R + 0.004]); for (let k = 0; k <= 8; k++) cols.push([a - R * Math.cos((k * Math.PI) / 8), a]); }
  cols.sort((p, q) => p[0] - q[0]);
  const rows = cols.map(([z, a]) => ring(z, a)), shoulder = rows[0].length - (fine ? 3 : 2);
  const hollow = (z: number) => (z >= c.cowl - 0.001 && z < c.back - 0.001) || (!!b.bed && z >= b.bed[0] - 0.001 && z < b.bed[1] - 0.001);
  s.grid(rows, PAINT, core, false, (i, j) => j >= shoulder && hollow(cols[i][0]) && hollow(cols[i + 1][0] - 0.01));
  // tapas delantera y trasera
  const across = fine ? [0, 0.35, 0.7, 1] : [0, 1];
  for (const row of [rows[0], rows[rows.length - 1]]) s.grid(row.slice(0, shoulder + 1).map((p) => across.map((k): V3 => [p[0] * k, p[1], p[2]])), PAINT, core);

  /** Parche pegado a la tapa: tramos de ancho (0 centro, 1 esquina) y de altura. */
  const patch = (end: number, x0: number, x1: number, y0: number, y1: number, f: Finish, lift = 0.006) => {
    const z = end < 0 ? zF : zB, xs = fine ? [0, 0.5, 1] : [0, 1];
    s.grid(xs.map((k) => [y0, y1].map((y): V3 => [skin(z, y) * lerp(x0, x1, k), y, z + end * lift])), f, core);
  };
  /** Banda que recorre el costado a una altura, separada de la chapa. */
  const band = (zs: number[], y0: number, y1: number, f: Finish, lift = 0.008) => s.grid(zs.map((z) => [y0, (y0 + y1) / 2, y1].map((y): V3 => [skin(z, y) + lift, y, z])), f, core);
  const nose = at(b.line, zF), tailTop = at(b.line, zB);

  // parachoques: rodea la esquina con un perfil redondeado
  const wrap = (end: number, y0: number, y1: number, f: Finish, out: number) => {
    const z = end < 0 ? zF : zB, reach = Math.min(0.36, ...axles.map((a) => Math.abs(z - a) - R - 0.01).filter((d) => d > 0)), path: [number, number][] = [...(fine ? [0, 0.35, 0.7] : [0]).map((k): [number, number] => [k, 0]), [0.97, 0], [1, 0.03], ...(fine ? [[1, 0.13] as [number, number]] : []), [1, reach]];
    s.grid(path.map(([k, back], i) => [[0, y0], [1, y0 + 0.04], [1, y1 - 0.05], [0, y1]].map(([o, y]): V3 => {
      const zz = z - end * back, x = skin(zz, y) * k, corner = i >= path.length - (fine ? 3 : 2);
      return [x + (corner ? o * out : 0), y, zz + (corner && back > 0.04 ? 0 : end * o * out)];
    })), f, core);
  };
  const low = b.sill + 0.03, high = b.sill + (b.front === "autobus" ? 0.28 : 0.27);
  wrap(-1, low, high, b.bumper, 0.045);
  if (b.to === undefined) wrap(1, low, high + 0.02, b.bumper, 0.045);

  // frontal
  const y = nose - 0.05, lampLow = b.front === "finos" ? y - 0.1 : b.front === "chata" ? y - 0.26 : y - 0.17;
  if (b.front === "redondos") {
    s.disc(0.125, W * 0.355, y - 0.13, zF - 0.02, CHROME, "z", -1, fine ? 14 : 8); s.disc(0.1, W * 0.355, y - 0.13, zF - 0.028, LAMP, "z", -1, fine ? 14 : 8);
    if (fine) { s.tube([W * 0.355, y - 0.13, zF + 0.1], [W * 0.355, y - 0.13, zF - 0.02], 0.125, PAINT, 14); s.disc(0.035, W * 0.43, y - 0.3, zF - 0.012, AMBER, "z", -1); patch(-1, 0, 0.42, y - 0.2, y - 0.17, CHROME); if (kind === "descapotable") patch(-1, 0, 0.5, y - 0.27, y - 0.09, PLASTIC, 0.004); }
  } else if (b.front === "doble") {
    // faro alargado arriba, óptica principal debajo, dos filetes cromados y toma de aire en el paragolpes
    patch(-1, 0.48, 0.98, y - 0.085, y - 0.01, LAMP, 0.012); patch(-1, 0, 0.6, low + 0.02, low + 0.19, BLACK, 0.053);
    if (fine) {
      patch(-1, 0, 0.5, y - 0.1, y, BLACK); for (const yy of [y - 0.09, y - 0.035]) patch(-1, 0, 0.52, yy, yy + 0.02, CHROME, 0.02); band([zF + 0.004, zF + 0.06, zF + 0.16, zF + 0.27], y - 0.07, y - 0.015, LAMP);
      patch(-1, 0.52, 0.94, y - 0.27, y - 0.115, PLASTIC, 0.008); patch(-1, 0.55, 0.91, y - 0.26, y - 0.125, LAMP, 0.014); s.disc(0.05, skin(zF, y) * 0.66, y - 0.192, zF - 0.02, CHROME, "z", -1);
      patch(-1, 0.68, 0.9, low + 0.03, low + 0.14, BLACK, 0.053); s.disc(0.036, skin(zF, low) * 0.79, low + 0.085, zF - 0.06, LAMP, "z", -1); patch(-1, 0.3, 0.44, low + 0.2, low + 0.222, LAMP, 0.055);
    }
  } else {
    const inner = b.front === "autobus" ? 0.62 : b.front === "chata" ? 0.62 : 0.56;
    if (fine) patch(-1, inner - 0.03, 0.99, lampLow - 0.02, y + 0.015, PLASTIC, 0.004);
    patch(-1, inner, fine ? 0.86 : 0.97, lampLow, y, LAMP, 0.01);
    if (fine) { patch(-1, 0.875, 0.975, lampLow, y, AMBER, 0.01); band([zF + 0.004, zF + 0.06, zF + 0.14], lampLow, y - 0.01, b.front === "finos" ? LAMP : AMBER); s.disc(Math.min(0.065, (y - lampLow) * 0.42), skin(zF, y) * (inner + 0.86) / 2, (lampLow + y) / 2, zF - 0.014, CHROME, "z", -1); }
    const gy = b.front === "chata" ? y - 0.2 : b.front === "finos" ? low + 0.02 : y - 0.14, gh = b.front === "finos" ? 0.12 : b.front === "autobus" ? 0.02 : 0.13;
    patch(-1, 0, inner - 0.07, gy, gy + gh, BLACK, b.front === "finos" ? 0.052 : 0.006);
    if (fine && b.front !== "autobus" && b.front !== "finos") { for (let k = 0; k < 4; k++) patch(-1, 0, inner - 0.08, gy + 0.012 + k * gh * 0.25, gy + 0.024 + k * gh * 0.25, b.front === "chata" ? PLASTIC : METAL, 0.014); }
  }
  // zaga
  if (b.to === undefined) {
    const top = tailTop - 0.05;
    if (b.tail === "redondo") { for (const [x, f] of [[0.4, RED], [0.28, AMBER]] as const) if (fine || f === RED) { s.disc(0.075, W * x, top - 0.13, zB + 0.014, f, "z", 1); } if (fine) s.disc(0.09, W * 0.4, top - 0.13, zB + 0.008, CHROME, "z", 1); }
    else if (b.tail === "vertical") {
      const up = top + (b.front === "autobus" ? 0.02 : 0), h = b.front === "chata" || b.bed || b.front === "autobus" ? 0.4 : 0.3;
      patch(1, 0.8, 0.98, up - h, up, RED, 0.01);
      if (fine) { patch(1, 0.81, 0.97, up - h * 0.55, up - h * 0.36, AMBER, 0.016); patch(1, 0.81, 0.97, up - h * 0.36, up - h * 0.2, CLEAR, 0.016); band([zB - 0.1, zB - 0.004], up - h, up, RED); }
    } else {
      const h = b.tail === "bajo" ? 0.1 : 0.16, w = b.tail === "bajo" ? 0.45 : 0.56;
      patch(1, w, 0.97, top - h, top, RED, 0.01);
      if (fine) { patch(1, w, w + 0.12, top - h, top, CLEAR, 0.016); band([zB - 0.16, zB - 0.004], top - h, top, RED); if (b.tail === "bajo") patch(1, 0, w, top - h, top, BLACK, 0.006); }
    }
  }

  // habitáculo
  const wb = (z: number) => skin(z, at(b.line, z) - 0.045) * 0.92, y0 = (u: number) => at(b.line, lerp(c.cowl, c.back, u)), roof = c.top - 0.04;
  const wide = (u: number, t: number) => { const z = lerp(c.cowl, c.back, u); return wb(clamp(z, zF + 0.2, zB - 0.2)) * lerp(1, c.taper, t ** 1.35); };
  const shellAt = (u: number, t: number, k: number, inset = 0): V3 => {
    const bow = 0.075 * (1 - k * k), z = lerp(lerp(c.cowl, c.roof[0], t), lerp(c.back, c.roof[1], t), u) + (u === 0 ? -bow + inset : u === 1 ? bow * 0.6 - inset : 0);
    return [Math.max(0, wide(u, t) * k - (u > 0 && u < 1 ? inset : 0)), lerp(y0(u), roof, t), z];
  };
  const hub: V3 = [0, (at(b.line, c.cowl) + c.top) / 2, (c.cowl + c.back) / 2];
  const glass = fine ? g : s, pane = fine ? GLASS : DARK_GLASS, T = [0.05, 0.89];
  /** Cara delantera o trasera: marco de chapa y cristal. */
  const face = (u: number, windowed: boolean, frame: Finish) => {
    const cell = (k0: number, k1: number, t0: number, t1: number, f: Finish, into: Shape, inset = 0) => { const ks = fine && k0 === 0 ? [0, 0.5, 1] : [0, 1]; into.grid(ks.map((k) => [t0, t1].map((t) => shellAt(u, t, lerp(k0, k1, k), inset))), f, hub); };
    if (!windowed) { cell(0, 1, 0, 1, PAINT, s); return; }
    cell(0, 0.9, T[0], T[1], pane, glass, 0.012); cell(0.9, 1, 0, 1, frame, s); cell(0, 0.9, T[1], 1, frame, s); cell(0, 0.9, 0, T[0], fine ? BLACK : frame, s);
  };
  face(0, true, CROWN);
  if (!c.open) {
    face(1, !!c.rear, PAINT);
    const side = (u0: number, u1: number, t0: number, t1: number, f: Finish, into: Shape, inset = 0) => { const ts = t1 - t0 > 0.5 && fine ? [t0, (t0 + t1) / 2, t1] : [t0, t1]; into.grid([u0, u1].map((u) => ts.map((t) => { const p = shellAt(clamp(u, 0.0001, 0.9999), t, 1, inset); return p; })), f, hub); };
    let last = 0;
    for (const [i, [a, z]] of c.side.entries()) {
      side(last, a, T[0], T[1], i && a - last < 0.06 ? BLACK : i ? PAINT : CROWN, s); side(a, z, T[0], T[1], pane, glass, 0.012); last = z;
    }
    side(last, 1, T[0], T[1], PAINT, s); side(0, 1, T[1], 1, CROWN, s); side(0, 1, 0, T[0], fine ? BLACK : PAINT, s);
    const ks = fine ? [0, 0.5, 0.85, 1] : [0, 1], us = fine ? [0, 0.12, 0.5, 0.88, 1] : [0, 1];
    const cap = us.map((u) => ks.map((k): V3 => { const p = shellAt(u === 0 || u === 1 ? u : u, 1, k), e = u === 0 ? 0 : u === 1 ? 0 : 1; return [p[0], roof + 0.05 * (1 - k ** 4) * e, p[2]]; }));
    s.grid(cap, CROWN, [0, 0, hub[2]]);
    if (fine) s.grid([0, 1].map((u) => [0, 1].map((k): V3 => { const p = shellAt(u, 1, k * 0.99); return [p[0], roof - 0.01, p[2]]; })), [0x8b8880, 0, 0], [0, 0, hub[2]], true);
  }

  if (!fine) {
    for (const z of [-spec.axle, spec.axle]) { s.disc(spec.wheel + 0.03, W / 2 + 0.02, spec.wheel, z, RUBBER, "x", 1, 9); s.disc(spec.wheel * 0.58, W / 2 + 0.03, spec.wheel, z, METAL, "x", 1, 6); }
    if (b.bed || c.open) { const [a, z] = b.bed ?? [c.cowl, c.back]; s.grid([a, z].map((q) => [0, wb(q)].map((x): V3 => [x, at(b.line, q) - 0.06, q])), TRIM, [0, 0, (a + z) / 2]); }
  } else {
    // huecos de las ruedas
    for (const a of axles) {
      const arc = Array.from({ length: 9 }, (_, k) => { const t = (k * Math.PI) / 8, z = a - R * Math.cos(t), yy = spec.wheel + R * Math.sin(t); return [z, yy, skin(z, yy)]; });
      s.grid(arc.map(([z, yy, x]) => [x, W / 2 - 0.36].map((q): V3 => [q, yy, z])), BLACK, [W / 2 - 0.2, spec.wheel, a], true);
      s.add(new THREE.CircleGeometry(R, 12, 0, Math.PI).rotateY(Math.PI / 2).translate(W / 2 - 0.35, spec.wheel, a), BLACK);
      const lip = b.cladding ? 0.075 : 0.022;
      s.grid(arc.map(([z, yy]) => [0, 1].map((o): V3 => { const zz = a + ((z - a) * (R + o * lip)) / R, y2 = spec.wheel + ((yy - spec.wheel) * (R + o * lip)) / R; return [skin(z, yy) + 0.012 * (1 - o * 0.4), y2, zz]; })), b.cladding ? PLASTIC : PAINT, core);
    }
    // interior: suelo, costados, salpicadero, volante y asientos
    const z1 = c.inside ?? c.back - 0.05, z0 = c.cowl + 0.02, floor = b.sill + (kind === "autobus" ? 0.2 : 0.08), wall = (z: number) => wb(clamp(z, zF + 0.3, zB - 0.3)) - 0.01;
    s.grid([z0, z1].map((z) => [[0, floor], [wall(z), floor], [wall(z), at(b.line, z) + 0.01]].map(([x, yy]): V3 => [x, yy, z])), TRIM, [0, 1, (z0 + z1) / 2], true);
    for (const z of [z0, z1]) s.grid([0, wall(z)].map((x) => [floor, z === z1 && c.inside !== undefined && !c.open ? roof - 0.05 : at(b.line, z) + 0.01].map((yy): V3 => [x, yy, z])), TRIM, [0, 1, (z0 + z1) / 2], true);
    const sx = Math.abs(spec.seat[0]), dash = at(b.line, c.cowl), hip = spec.seat[1] + 0.42;
    s.grid([0, wall(z0) - 0.02].map((x) => [[dash - 0.32, 0.36], [dash - 0.04, 0.34], [dash + 0.02, 0.2], [dash + 0.01, 0]].map(([yy, z]): V3 => [x, yy, z0 + z])), PLASTIC, [0, dash - 0.4, z0 - 0.4]);
    for (const [i, z] of (c.seats ?? []).entries()) {
      const w = i ? sx * 1.15 : 0.46;
      s.box(w, 0.16, 0.48, sx, hip - 0.13, z - 0.06, SEAT, -0.08, 0.92); s.box(w, 0.6, 0.13, sx, hip + 0.24, z + 0.24, SEAT, 0.2, 0.86); s.box(0.24, 0.17, 0.08, sx, hip + 0.64, z + 0.34, SEAT, 0.2, 0.85);
    }
    // costados: juntas de las puertas, tiradores, moldura y retrovisor
    for (const [i, z] of b.doors.entries()) {
      const top = at(b.line, z) - 0.05, foot = Math.max(low + 0.05, axles.some((a) => Math.abs(z - a) < R + 0.05) ? spec.wheel + R + 0.05 : 0);
      s.grid([-0.007, 0.007].map((o) => [0, 0.35, 0.7, 1].map((t): V3 => { const yy = lerp(foot, top, t); return [skin(z, yy) + 0.004, yy, z + o]; })), BLACK, core);
      if (i) { const zz = z - 0.13; s.box(0.035, 0.035, 0.15, skin(zz, top - 0.08) + 0.012, top - 0.08, zz, b.bumper === CHROME ? CHROME : PLASTIC); }
    }
    const [aF, aB] = [-spec.axle + R + 0.03, spec.axle - R - 0.03];
    if (b.doors.length > 1) band([aF, 0, aB > 0 && zB > aB ? aB : zB - 0.02], low, low + (b.cladding ? 0.13 : 0.05), PLASTIC);
    if (b.strip) band([aF, 0, aB], 0.5, 0.55, PLASTIC, 0.014);
    if (kind !== "autobus") {
      const z = lerp(c.cowl, c.roof[0], 0.28) + 0.12, yy = at(b.line, c.cowl) + (kind === "camion" ? 0.35 : 0.1), x = wide(0.05, 0.15);
      s.tube([x - 0.04, yy - 0.03, z], [x + 0.13, yy, z], 0.018, PLASTIC, 5); s.box(0.17, kind === "camion" ? 0.34 : 0.125, 0.09, x + 0.17, yy + 0.02, z, b.cladding || b.bumper !== PAINT ? PLASTIC : PAINT, 0, 0.86); s.box(0.145, 0.1, 0.01, x + 0.17, yy + 0.02, z + 0.047, CHROME);
    }
    if (b.rails) { s.tube([wide(0.3, 1) * 0.92, c.top + 0.05, c.roof[0] + 0.3], [wide(0.7, 1) * 0.92, c.top + 0.05, c.roof[1] - 0.2], 0.018, METAL, 5); for (const z of [c.roof[0] + 0.32, c.roof[1] - 0.22]) s.box(0.03, 0.07, 0.06, wide(0.4, 1) * 0.92, c.top + 0.01, z, METAL); }
    if (b.bed) {
      const [a, z] = b.bed;
      s.grid([a, z].map((q) => [[0, 0.62], [wb(q), 0.62], [wb(q), at(b.line, q)]].map(([x, yy]): V3 => [x, yy, q])), PLASTIC, [0, 1.2, (a + z) / 2], true);
      for (const q of [a, z]) s.grid([0, wb(q)].map((x) => [0.62, at(b.line, q)].map((yy): V3 => [x, yy, q])), PLASTIC, [0, 1, (a + z) / 2], true);
      s.tube([0.72, 1.05, a + 0.12], [0.62, 1.62, a + 0.1], 0.03, CHROME, 6); s.tube([0, 1.62, a + 0.1], [0.62, 1.62, a + 0.1], 0.03, CHROME, 6);
    }
  }
  s.mirror(0); if (g.size) g.mirror(0);

  // piezas centrales o de un solo lado
  if (fine) {
    const plate = (z: number, end: number, yy: number) => {
      s.box(0.5, 0.11, 0.012, 0, yy, z, PLATE); s.box(0.045, 0.11, 0.004, -0.225 * -end, yy, z + end * 0.008, [0x1f4fa0, 0, 0]);
      for (let k = 0; k < 7; k++) s.box(0.034, 0.066, 0.004, (-0.15 + k * 0.05 + (k > 3 ? 0.03 : 0)) * end, yy, z + end * 0.008, BLACK);
    };
    // el arco del morro y de la zaga adelanta el centro: la placa se separa lo justo
    plate(zF - (b.front === "doble" ? 0.085 : 0.055), -1, low + 0.13);
    if (b.to === undefined) plate(zB + (b.tail === "vertical" || kind === "berlina" || kind === "taxi" ? 0.016 : 0.055), 1, b.tail === "vertical" || kind === "berlina" || kind === "taxi" ? tailTop - 0.3 : low + 0.14);
    if (kind !== "autobus") {
      const wheelZ = spec.seat[2] - 0.46, wy = spec.seat[1] + 0.83;
      s.add(new THREE.TorusGeometry(0.18, 0.018, 5, 14).rotateX(-0.45).translate(spec.seat[0], wy, wheelZ), BLACK); s.tube([spec.seat[0], wy, wheelZ], [spec.seat[0], wy - 0.12, wheelZ - 0.26], 0.03, BLACK, 5); s.box(0.32, 0.04, 0.02, spec.seat[0], wy, wheelZ, BLACK, -0.45);
    } else { s.add(new THREE.TorusGeometry(0.23, 0.02, 5, 14).rotateX(-1).translate(spec.seat[0], spec.seat[1] + 0.8, spec.seat[2] - 0.45), BLACK); s.box(0.5, 0.7, 0.1, spec.seat[0], spec.seat[1] + 0.68, spec.seat[2] + 0.24, SEAT); }
    // limpiaparabrisas, sobre el cristal
    for (const x of [-0.42, 0.12]) { const w = W * 0.24, p = shellAt(0, 0.07, Math.abs(x) / (W / 2)), q = shellAt(0, 0.16, Math.abs(x + w) / (W / 2)); s.tube([x, p[1], p[2] - 0.015], [x + w, q[1], q[2] - 0.015], 0.008, BLACK, 4); }
    if (b.exhaust) s.tube([b.exhaust, b.sill + 0.01, zB - 0.25], [b.exhaust, b.sill + 0.01, zB + 0.05], 0.035, METAL, 8);
    if (b.spoiler) { s.box(W * 0.78, 0.035, 0.24, 0, tailTop + 0.2, zB - 0.16, PAINT, 0.1); for (const x of [-0.5, 0.5]) s.box(0.04, 0.2, 0.12, x, tailTop + 0.09, zB - 0.16, PLASTIC); }
    if (!c.open && kind !== "autobus") s.tube([-W * 0.25, c.top, c.roof[1] - 0.12], [-W * 0.25, c.top + 0.26, c.roof[1] + 0.08], 0.006, BLACK, 4);
    // junta del capó
    if (b.front !== "chata" && b.front !== "autobus") { const z = zF + 0.2; s.grid([-1, -0.5, 0, 0.5, 1].map((k) => [0, 0.012].map((o): V3 => [skin(z, nose) * 0.86 * k, at(b.line, z + o) + [0.032, 0.026, 0.009][Math.abs(k) * 2], z + o])), BLACK, core); }
  }
  if (b.rotulo) {
    // altura del capó en cada punto, igual que la sección de la carrocería
    const hood = (x: number, z: number) => { const y1 = at(b.line, z), w = skin(z, y1 - 0.045), k = Math.abs(x) / w, crown = clamp(Math.min(z - zF, zB - z) / 0.2, 0, 1); return y1 + (k < 0.5 ? lerp(0.026, 0.018, k * 2) : lerp(0.018, 0, (k - 0.5) / 0.42)) * crown; };
    livery(s, { skin, hood, fine, nose: zF, tail: zB }, b.rotulo);
  }
  // curva en planta y caída del frontal y de la zaga
  const shape = (x: number, yy: number, z: number) => {
    const f = clamp((mid - 0.35 * (mid - zF) - z) / (0.65 * (mid - zF)), 0, 1) ** 2, r = b.to === undefined ? clamp((z - mid - 0.35 * (zB - mid)) / (0.65 * (zB - mid)), 0, 1) ** 2 : 0, flat = Math.max(0, 1 - (2 * x / W) ** 2), rise = clamp((yy - b.sill - 0.2) / 0.5, -0.4, 1.4);
    return z - b.bow * f * flat + b.rake[0] * f * rise + b.bow * 0.6 * r * flat + b.rake[1] * r * rise;
  };
  s.warp(shape); g.warp(shape);
  b.extra?.(s, g, fine, L, W);
  if (lifted) boot(s, kind, b);
  return { body: s.build(), glass: fine ? g.build() : null };
}

/** Rueda de radio y ancho unidad. */
export function wheelModel(rim: "llanta" | "chapa" | "moto" | "radios") {
  const s = new Shape(), thin = rim === "radios", N = 18, turn = (profile: [number, number][], f: Finish, inward = false) => s.grid(Array.from({ length: N + 1 }, (_, i) => profile.map(([x, r]): V3 => [x, Math.sin((i / N) * 2 * Math.PI) * r, Math.cos((i / N) * 2 * Math.PI) * r])), f, [0, 0, 0], inward);
  const edge = thin ? 0.9 : rim === "moto" ? 0.72 : 0.66;
  turn([[-0.44, edge], [-0.5, (edge + 1) / 2], [-0.4, 0.985], [0, 1], [0.4, 0.985], [0.5, (edge + 1) / 2], [0.44, edge]], RUBBER);
  for (const x of [-1, 1]) {
    if (!thin) turn([[x * 0.44, edge], [x * 0.46, edge - 0.05], [x * 0.2, edge - 0.09]], METAL, true);
    if (rim === "chapa") { turn([[x * 0.2, edge - 0.09], [x * 0.34, 0.36], [x * 0.3, 0.22], [x * 0.46, 0.18], [x * 0.48, 0.001]], [0xb4b7b6, 0, 0.5]); for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; s.disc(0.05, x * 0.345, Math.sin(a) * 0.46, Math.cos(a) * 0.46, BLACK, "x", x, 6); } }
    else if (rim === "llanta") { s.disc(edge - 0.08, x * 0.12, 0, 0, BLACK, "x", x, 14); s.tube([x * 0.1, 0, 0], [x * 0.4, 0, 0], 0.17, METAL, 10); }
  }
  if (rim === "llanta" || rim === "moto") for (let k = 0; k < 5; k++) { const g = new THREE.BoxGeometry(rim === "moto" ? 0.35 : 0.72, edge - 0.08, 0.13).translate(0, (edge + 0.06) / 2, 0).rotateX((k * 2 * Math.PI) / 5); s.add(g, METAL); }
  if (rim === "moto") { s.tube([-0.4, 0, 0], [0.4, 0, 0], 0.16, METAL, 8); s.disc(0.42, 0.42, 0, 0, CHROME, "x", 1, 14); s.disc(0.42, 0.42, 0, 0, CHROME, "x", -1, 14); }
  if (thin) { turn([[-0.4, 0.9], [0, 0.86], [0.4, 0.9]], METAL, true); s.tube([-0.7, 0, 0], [0.7, 0, 0], 0.09, METAL, 6); for (let k = 0; k < 7; k++) s.add(new THREE.BoxGeometry(0.1, 1.78, 0.012).rotateX((k * Math.PI) / 7), METAL); }
  return s.build();
}
