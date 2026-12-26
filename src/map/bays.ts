import { random } from "../core/math";
import { along, boxOf, hash, ribbon, triangles, within, type Pt } from "./shapes";
import { GROUNDS, type Bay, type Lot, type Row } from "./edits";
import { paving, type Paving, type Stripe } from "./repave";

/** Lo que ocupa cada forma de aparcar: fondo desde el bordillo y paso entre plazas (m), y giro del morro. */
export const BAYS: Record<Exclude<Bay, "no">, { name: string; deep: number; step: number; skew: number }> = {
  linea: { name: "En línea", deep: 2.2, step: 5.7, skew: 0 }, bateria: { name: "En batería", deep: 4.8, step: 2.5, skew: 0 }, angulo: { name: "En ángulo", deep: 4.6, step: 3, skew: 0.6 },
};
/** Plaza, ocupada o no: centro, rumbo de su lado largo, ancho y fondo. */
export interface Space { x: number; z: number; a: number; w: number; l: number }
/** ¿Cae un punto en una plaza? */
export const inSpace = (s: Space, x: number, z: number) => { const dx = x - s.x, dz = z - s.z, k = Math.cos(s.a), n = Math.sin(s.a); return Math.abs(dx * n + dz * k) <= s.l / 2 && Math.abs(dx * k - dz * n) <= s.w / 2; };
/** Punto de una plaza: metros a su derecha y hacia el fondo. */
export const spotIn = (s: Space, right: number, ahead: number): Pt => [s.x + Math.cos(s.a) * right + Math.sin(s.a) * ahead, s.z - Math.sin(s.a) * right + Math.cos(s.a) * ahead];
/** Plaza con coche: posición, rumbo y semilla del modelo. */
export interface Parking { x: number; z: number; a: number; seed: number }
const WHITE: [number, number, number] = [255, 255, 255], AISLE = 16, CAR = 5, WIDE = 2.5;

/**
 * Plazas a lo largo de una línea, que va por el lado de la calzada; se abren hacia `side` hasta el bordillo.
 * Devuelve las plazas, sus rayas y los coches: cuáles están ocupadas depende solo de `name`. `free` dice si puede haber plaza en un punto.
 */
export function bayRow(p: Pt[], side: number, kind: Exclude<Bay, "no">, full: number, name: string, free: (x: number, z: number) => boolean = () => true, flow = side) {
  const { deep, step, skew } = BAYS[kind], cars: Parking[] = [], stripes: Stripe[] = [], spaces: Space[] = [], rnd = random(hash(name));
  const spots = along(p, step), taken: Pt[] = [];
  let last = -9;
  spots.forEach((q, i) => {
    const nx = -q.dz * side, nz = q.dx * side, x = q.x + nx * (deep / 2), z = q.z + nz * (deep / 2), used = rnd() < full, turn = rnd() < 0.75, seed = Math.floor(rnd() * 32000), slip = (rnd() - 0.5) * 0.3;
    // por dentro de una curva las plazas se echarían unas encima de otras
    if (!free(x, z) || taken.some((o) => Math.hypot(o[0] - x, o[1] - z) < step * 0.88)) return;
    taken.push([x, z]);
    spaces.push(kind === "linea" ? { x, z, a: Math.atan2(q.dx, q.dz), w: deep, l: step } : { x, z, a: Math.atan2(nx, nz), w: step, l: deep });
    // hacia dónde mira el morro: en línea, con el tráfico de ese lado; si no, hacia la acera, girado en los de ángulo
    const c = Math.cos(skew), s = Math.sin(skew) * flow, fx = kind === "linea" ? q.dx * flow : nx * c + q.dx * s, fz = kind === "linea" ? q.dz * flow : nz * c + q.dz * s, flip = kind === "bateria" && !turn ? -1 : 1;
    if (used) cars.push({ x: x + fx * slip, z: z + fz * slip, a: Math.atan2(-fx * flip, -fz * flip), seed });
    if (kind === "linea") return;
    const line = (at: number) => { const ux = q.x + q.dx * at, uz = q.z + q.dz * at, lean = (Math.tan(skew) * flow * deep) / 2, w = 0.06, b = [ux + nx * 0.15 - q.dx * lean, uz + nz * 0.15 - q.dz * lean], e = [ux + nx * (deep - 0.15) + q.dx * lean, uz + nz * (deep - 0.15) + q.dz * lean]; stripes.push({ p: [[b[0] - q.dx * w, b[1] - q.dz * w], [e[0] - q.dx * w, e[1] - q.dz * w], [e[0] + q.dx * w, e[1] + q.dz * w], [b[0] + q.dx * w, b[1] + q.dz * w]], c: WHITE }); };
    line(step / 2);
    if (last !== i - 1) line(-step / 2);
    last = i;
  });
  return { cars, stripes, spaces };
}

const tar = (pieces: Pt[][]): Paving => paving({ cls: GROUNDS.asfalto.cls, color: GROUNDS.asfalto.color, variant: 0, pieces });

/** Fila suelta: la línea marcada es el bordillo. */
export function rowPlan(r: Row, free?: (x: number, z: number) => boolean) {
  const { deep } = BAYS[r.k], back = [...r.p].reverse();
  // desde el bordillo hacia fuera: del revés, para que el fondo de la plaza quede pegado a él
  const edge: Pt[] = offset(back, -r.side * deep);
  return { ground: [tar(ribbon(r.p, r.side > 0 ? 0 : -deep, r.side > 0 ? deep : 0))], ...bayRow(edge, r.side, r.k, r.full, r.id, free) };
}
/** Línea paralela, a la derecha de la marcha si la distancia es positiva. */
export function offset(p: Pt[], d: number): Pt[] {
  return p.map((q, i) => {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [q[0] - ((b[1] - a[1]) / l) * d, q[1] + ((b[0] - a[0]) / l) * d];
  });
}

/** Explanada: filas dobles con calles de seis metros, en la dirección y con el arranque en que caben más coches. */
export function lotPlan(l: Lot, free: (x: number, z: number) => boolean = () => true) {
  const sides = l.p.map((q, i) => { const o = l.p[(i + 1) % l.p.length]; return { dx: o[0] - q[0], dz: o[1] - q[1], l: Math.hypot(o[0] - q[0], o[1] - q[1]) }; }).sort((a, b) => b.l - a.l), first = sides[0];
  type Spot = { x: number; z: number; face: number; run: number; at: number };
  let best: Spot[] = [], axis: Pt = [1, 0];
  for (const turn of [0, 1]) {
    const u: Pt = turn ? [-first.dz / first.l, first.dx / first.l] : [first.dx / first.l, first.dz / first.l], v: Pt = [-u[1], u[0]];
    const local = l.p.map(([x, z]): Pt => [x * u[0] + z * u[1], x * v[0] + z * v[1]]), b = boxOf(local);
    for (let shift = 0; shift < AISLE; shift += 2) {
      const spots: Spot[] = [];
      let run = 0;
      for (let k = -1; k * AISLE < b.z1 - b.z0; k++) for (const [o, face] of [[0, -1], [11, 1]]) {
        const row = b.z0 + k * AISLE + o + shift + CAR / 2;
        let line: Spot[] = [];
        const end = () => { if (line.length > 2) { spots.push(...line); run++; } line = []; };
        for (let s = b.x0 + 0.4 + WIDE / 2; s < b.x1 - 0.4; s += WIDE) {
          if ([[-1.2, -2.4], [1.2, -2.4], [1.2, 2.4], [-1.2, 2.4], [0, 0]].every(([i, j]) => within(local, s + i, row + j))) line.push({ x: s * u[0] + row * v[0], z: s * u[1] + row * v[1], face, run, at: s }); else end();
        }
        end();
      }
      if (spots.length > best.length) { best = spots; axis = u; }
    }
  }
  const rnd = random(hash(l.id)), n: Pt = [-axis[1], axis[0]], cars: Parking[] = [], stripes: Stripe[] = [], spaces: Space[] = [], open = best.map((s) => free(s.x, s.z));
  const line = (x: number, z: number) => stripes.push({ p: [[-0.06, -2.4], [0.06, -2.4], [0.06, 2.4], [-0.06, 2.4]].map(([i, j]): Pt => [x + axis[0] * i + n[0] * j, z + axis[1] * i + n[1] * j]), c: WHITE });
  best.forEach((s, i) => {
    const used = rnd() < l.full, face = rnd() < 0.7 ? s.face : -s.face, seed = Math.floor(rnd() * 32000);
    if (!open[i]) return;
    spaces.push({ x: s.x, z: s.z, a: Math.atan2(n[0], n[1]), w: WIDE, l: CAR });
    if (used) cars.push({ x: s.x, z: s.z, a: Math.atan2(-n[0] * face, -n[1] * face), seed });
    line(s.x + axis[0] * 1.25, s.z + axis[1] * 1.25);
    if (best[i - 1]?.run !== s.run || !open[i - 1]) line(s.x - axis[0] * 1.25, s.z - axis[1] * 1.25);
  });
  return { ground: [tar(triangles(l.p))], cars, stripes, spaces };
}
