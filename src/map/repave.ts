import { Surface, type GroundData } from "../world/data";
import { boxOf, meet, type Box, type Pt } from "./shapes";

/** Diferencia de cota entre la calzada y todo lo demás. */
const RAISE = 0.12;
const low = (cls: Surface) => cls === Surface.Asphalt || cls === Surface.Rail;
const lift = (cls: Surface) => (low(cls) ? 0 : cls === Surface.Water ? RAISE - 0.1 : RAISE);

/** Cambio de firme: qué se pone, sobre qué y dónde. */
export interface Paving {
  /** Sin clase, solo borra las marcas viales. */
  cls?: Surface;
  /** Lo que se apunta en el mapa de clases, si no es `cls`: el descampado es tierra con hierba. */
  floor?: Surface;
  /** Color de la ortofoto que tendría, y modelo de pavimento. */
  color: [number, number, number]; variant: number;
  /** Triángulos con el mismo giro, y el rectángulo que los contiene. */
  pieces: Pt[][]; box: Box;
  /** Clases que puede cubrir; sin lista, todas. */
  over?: Set<Surface>;
  /** Deja las marcas viales que tenga encima. */
  marks?: boolean;
}
/** Marca vial: cuadrilátero y color. */
export interface Stripe { p: Pt[]; c: [number, number, number] }
/** Adónde va lo que había en un punto: a otro sitio, fuera, o se queda (`undefined`). */
export type Shift = (x: number, z: number) => Pt | null | undefined;

export const paving = (p: Omit<Paving, "box">): Paving => ({ ...p, box: boxOf(p.pieces.flat()) });

/** Vértice: x, y, z y los tres colores. */
type Vertex = number[];
interface Bit { v: Vertex[]; cls: Surface; alpha: number; /** Triángulo original que sigue entero. */ whole?: number }

/** Parte un polígono convexo por una recta: a la izquierda, dentro. */
function split(poly: Vertex[], a: Pt, b: Pt): [Vertex[], Vertex[]] {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), side = poly.map((v) => (dx * (v[2] - a[1]) - dz * (v[0] - a[0])) / l), inn: Vertex[] = [], out: Vertex[] = [];
  poly.forEach((v, i) => {
    const j = (i + 1) % poly.length, s = side[i], t = side[j];
    if (s >= -1e-4) inn.push(v);
    if (s <= 1e-4) out.push(v);
    if ((s > 1e-4 && t < -1e-4) || (s < -1e-4 && t > 1e-4)) { const k = s / (s - t), m = v.map((c, n) => c + (poly[j][n] - c) * k); inn.push(m); out.push(m); }
  });
  return [inn, out];
}
const flat = (p: Vertex[]) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][2] - p[i][0] * p[j][2]; return Math.abs(a) / 2; };
/** Separa de un polígono lo que cae en un triángulo. `thin` vale para los bordillos, que en planta no tienen área. */
function carve(poly: Vertex[], piece: Pt[], rest: Vertex[][], thin = false): Vertex[] | null {
  let left = poly;
  const cut: Vertex[][] = [], some = (p: Vertex[]) => p.length > 2 && (thin || flat(p) > 1e-3);
  for (let i = 0; i < piece.length; i++) {
    const [inn, out] = split(left, piece[i], piece[(i + 1) % piece.length]);
    if (!some(inn)) return null;
    if (some(out)) cut.push(out);
    left = inn;
  }
  rest.push(...cut);
  return left;
}
const boxAt = (v: Vertex[]) => boxOf(v.map((p): Pt => [p[0], p[2]]));

/**
 * Rehace el suelo de un sector con los cambios de firme. Los triángulos que no toca ninguno se quedan como estaban, así que
 * el resultado empalma con lo de alrededor; el resto se recorta contra cada pieza y conserva la pendiente del terreno.
 */
export function repave(d: GroundData, ox: number, oz: number, size: number, bare: (x: number, z: number) => number, ops: Paving[], stripes: Stripe[], shifts: { box: Box; move: Shift }[]): GroundData {
  const raw = new Int16Array(d.vertices), bytes = new Uint8Array(d.vertices), sector: Box = { x0: ox, z0: oz, x1: ox + size, z1: oz + size };
  ops = ops.filter((o) => meet(o.box, sector));
  const vertex = (i: number): Vertex => [raw[i * 6] / 100 + ox, raw[i * 6 + 1] / 100, raw[i * 6 + 2] / 100 + oz, bytes[i * 12 + 8], bytes[i * 12 + 9], bytes[i * 12 + 10]];
  const cls = (i: number) => raw[i * 6 + 3] as Surface;
  let bits: Bit[] = [], flats: Bit[] = [], kerbs: Bit[] = [];
  for (let t = 0; t < d.index.length; t += 3) {
    const i = d.index[t], k = cls(i), bit: Bit = { v: [vertex(i), vertex(d.index[t + 1]), vertex(d.index[t + 2])], cls: k, alpha: bytes[i * 12 + 11], whole: t };
    (k === Surface.Paint ? flats : k === Surface.Kerb ? kerbs : bits).push(bit);
  }
  // las marcas que acompañan a una acera o una fila de coches que se mueve
  if (shifts.length) flats = flats.flatMap((b) => {
    const x = (b.v[0][0] + b.v[1][0] + b.v[2][0]) / 3, z = (b.v[0][2] + b.v[1][2] + b.v[2][2]) / 3;
    for (const s of shifts) {
      if (x < s.box.x0 || x > s.box.x1 || z < s.box.z0 || z > s.box.z1) continue;
      const to = s.move(x, z);
      if (to === undefined) continue;
      if (!to) return [];
      return [{ ...b, whole: undefined, v: b.v.map((p) => { const nx = p[0] + to[0] - x, nz = p[2] + to[1] - z; return [nx, p[1] - bare(p[0], p[2]) + bare(nx, nz), nz, p[3], p[4], p[5]]; }) }];
    }
    return [b];
  });
  const touched: Pt[][] = [];
  for (const op of ops) {
    const near = op.pieces.map((p) => ({ p, b: boxOf(p) })).filter((q) => meet(q.b, sector));
    if (!near.length) continue;
    const zone = boxOf(near.flatMap((q) => q.p));
    // sobre asfalto nuevo siguen valiendo las marcas; bajo una acera o un jardín, no
    if (!op.marks) flats = flats.flatMap((b) => strip(b, near, zone));
    if (op.cls === undefined) continue;
    touched.push(...near.map((q) => q.p));
    const next: Bit[] = [], up = lift(op.cls);
    for (const b of bits) {
      if (b.cls === op.cls && b.alpha === op.variant && op.over) { next.push(b); continue; }
      const box = boxAt(b.v);
      if (!meet(box, zone) || (op.over && !op.over.has(b.cls))) { next.push(b); continue; }
      let left: Vertex[][] = [b.v], hit = false;
      const down = lift(b.cls);
      for (const q of near) {
        if (!meet(box, q.b)) continue;
        const rest: Vertex[][] = [];
        for (const poly of left) {
          const inn = carve(poly, q.p, rest);
          if (!inn) { rest.push(poly); continue; }
          hit = true;
          next.push({ v: inn.map((v) => [v[0], v[1] - down + up, v[2], ...op.color]), cls: op.cls, alpha: op.variant });
        }
        left = rest;
      }
      if (hit) for (const v of left) next.push({ v, cls: b.cls, alpha: b.alpha }); else next.push(b);
    }
    bits = next;
  }
  if (touched.length) { const edge = new Border(touched); kerbs = kerbs.flatMap((k) => edge.clip(k)); kerbs.push(...edge.build(bits, sector)); }
  const lines = stripes.filter((s) => inBox(centre(s.p), sector)), find = lines.length ? finder(bits) : null;
  for (const s of lines) { const on = find!(...centre(s.p)), up = (on ? lift(on.cls) : 0) + 0.05; flats.push({ v: s.p.map(([x, z]) => [x, bare(x, z) + up, z, ...s.c]), cls: Surface.Paint, alpha: 0 }); }
  return pack(d, [...bits, ...flats, ...kerbs], ox, oz);
}
const centre = (p: Pt[]): Pt => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
const inBox = ([x, z]: Pt, b: Box) => x >= b.x0 && x < b.x1 && z >= b.z0 && z < b.z1;

/** Lo que queda de una marca fuera de unas piezas. */
function strip(b: Bit, near: { p: Pt[]; b: Box }[], zone: Box): Bit[] {
  const box = boxAt(b.v);
  if (!meet(box, zone)) return [b];
  let left: Vertex[][] = [b.v], hit = false;
  for (const q of near) {
    if (!meet(box, q.b)) continue;
    const rest: Vertex[][] = [];
    for (const poly of left) if (carve(poly, q.p, rest)) hit = true; else rest.push(poly);
    left = rest;
  }
  return hit ? left.map((v) => ({ v, cls: b.cls, alpha: b.alpha })) : [b];
}

/** Clase del suelo en un punto, a partir de los trozos de malla. */
function finder(bits: Bit[], cell = 5) {
  const grid = new Map<number, Bit[]>(), key = (i: number, j: number) => i * 100003 + j;
  for (const b of bits) {
    const q = boxAt(b.v);
    for (let i = Math.floor(q.x0 / cell); i <= Math.floor(q.x1 / cell); i++) for (let j = Math.floor(q.z0 / cell); j <= Math.floor(q.z1 / cell); j++) { const l = grid.get(key(i, j)); if (l) l.push(b); else grid.set(key(i, j), [b]); }
  }
  return (x: number, z: number) => grid.get(key(Math.floor(x / cell), Math.floor(z / cell)))?.find((b) => {
    let pos = false, neg = false;
    for (let i = 0; i < b.v.length; i++) { const p = b.v[i], q = b.v[(i + 1) % b.v.length], c = (q[0] - p[0]) * (z - p[2]) - (q[2] - p[2]) * (x - p[0]); if (c > 1e-6) pos = true; if (c < -1e-6) neg = true; }
    return !(pos && neg);
  });
}

/** Bordillos de la zona cambiada: fuera los que había, y uno nuevo donde el asfalto topa con otra cosa. */
class Border {
  private box: Box;
  private parts: { p: Pt[]; b: Box }[];
  constructor(pieces: Pt[][]) { this.parts = pieces.map((p) => ({ p, b: boxOf(p, 0.08) })); this.box = boxOf(pieces.flat(), 0.08); }

  private covers(x: number, z: number) {
    return x >= this.box.x0 && x <= this.box.x1 && z >= this.box.z0 && z <= this.box.z1 && this.parts.some(({ p, b }) => {
      if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) return false;
      for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (((c[0] - a[0]) * (z - a[1]) - (c[1] - a[1]) * (x - a[0])) / l < -0.06) return false; }
      return true;
    });
  }

  clip(k: Bit): Bit[] {
    if (!meet(boxAt(k.v), this.box)) return [k];
    let left: Vertex[][] = [k.v];
    for (const { p, b } of this.parts) {
      if (!meet(boxAt(k.v), b)) continue;
      const rest: Vertex[][] = [];
      for (const poly of left) if (!carve(poly, p, rest, true)) rest.push(poly);
      left = rest;
    }
    const kept = left.filter((v) => { const x0 = Math.min(...v.map((p) => p[0])), x1 = Math.max(...v.map((p) => p[0])), z0 = Math.min(...v.map((p) => p[2])), z1 = Math.max(...v.map((p) => p[2])), m = v.reduce((s, p) => [s[0] + p[0] / v.length, s[1] + p[2] / v.length], [0, 0]); return Math.hypot(x1 - x0, z1 - z0) > 0.02 && !this.covers(m[0], m[1]); });
    return kept.length === 1 && kept[0] === k.v ? [k] : kept.map((v) => ({ v, cls: k.cls, alpha: k.alpha }));
  }

  build(bits: Bit[], sector: Box): Bit[] {
    const near = bits.filter((b) => meet(boxAt(b.v), this.box)), find = finder(near), out: Bit[] = [];
    // vértices que caen en mitad de un lado: ahí puede cambiar lo que hay enfrente
    const spots = new Map<string, Vertex[]>(), seen = new Set<string>();
    for (const b of near) for (const v of b.v) {
      const id = `${Math.round(v[0] * 100)},${Math.round(v[2] * 100)}`;
      if (seen.has(id)) continue;
      seen.add(id);
      const k = `${Math.floor(v[0] / 2)},${Math.floor(v[2] / 2)}`, l = spots.get(k);
      if (l) l.push(v); else spots.set(k, [v]);
    }
    for (const b of near) {
      if (b.cls !== Surface.Asphalt) continue;
      const mid = b.v.reduce((s, p) => [s[0] + p[0] / b.v.length, s[1] + p[2] / b.v.length], [0, 0]);
      b.v.forEach((p, i) => {
        const q = b.v[(i + 1) % b.v.length], dx = q[0] - p[0], dz = q[2] - p[2], l = Math.hypot(dx, dz);
        if (l < 0.03 || (p[0] === q[0] && (p[0] === sector.x0 || p[0] === sector.x1)) || (p[2] === q[2] && (p[2] === sector.z0 || p[2] === sector.z1))) return;
        let nx = -dz / l, nz = dx / l;
        if ((mid[0] - p[0]) * nx + (mid[1] - p[2]) * nz > 0) { nx = -nx; nz = -nz; }
        const cuts = [0, 1], x0 = Math.min(p[0], q[0]) - 0.02, x1 = Math.max(p[0], q[0]) + 0.02, z0 = Math.min(p[2], q[2]) - 0.02, z1 = Math.max(p[2], q[2]) + 0.02;
        for (let u = Math.floor(x0 / 2); u <= Math.floor(x1 / 2); u++) for (let w = Math.floor(z0 / 2); w <= Math.floor(z1 / 2); w++) for (const v of spots.get(`${u},${w}`) ?? []) {
          const t = ((v[0] - p[0]) * dx + (v[2] - p[2]) * dz) / (l * l);
          if (t > 0.01 && t < 0.99 && Math.abs((v[0] - p[0]) * nx + (v[2] - p[2]) * nz) < 0.02) cuts.push(t);
        }
        cuts.sort((m, n) => m - n);
        let from = -1;
        const at = (t: number, up: number): Vertex => [p[0] + dx * t, p[1] + (q[1] - p[1]) * t + up, p[2] + dz * t, 255, 255, 255];
        const end = (t: number) => { if (from >= 0 && t - from > 1e-3) out.push({ v: [at(from, 0), at(t, 0), at(t, RAISE), at(from, RAISE)], cls: Surface.Kerb, alpha: 0 }); from = -1; };
        for (let c = 1; c < cuts.length; c++) {
          const m = (cuts[c] + cuts[c - 1]) / 2, x = p[0] + dx * m, z = p[2] + dz * m, other = this.covers(x, z) ? find(x + nx * 0.04, z + nz * 0.04) : undefined;
          if (other && !low(other.cls)) { if (from < 0) from = cuts[c - 1]; } else end(cuts[c - 1]);
        }
        end(1);
      });
    }
    return out;
  }
}

/** Vuelve al formato de los ficheros de sector. Lo intacto reutiliza sus vértices. */
function pack(d: GroundData, bits: Bit[], ox: number, oz: number): GroundData {
  const fresh = bits.filter((b) => b.whole === undefined), extra = fresh.reduce((n, b) => n + b.v.length, 0), count = d.count + extra;
  const vertices = new ArrayBuffer(count * 12), raw = new Int16Array(vertices), bytes = new Uint8Array(vertices), index: number[] = [];
  bytes.set(new Uint8Array(d.vertices));
  let n = d.count;
  for (const b of bits) {
    if (b.whole !== undefined) { index.push(d.index[b.whole], d.index[b.whole + 1], d.index[b.whole + 2]); continue; }
    b.v.forEach((v, i) => {
      const o = (n + i) * 6, c = (n + i) * 12 + 8;
      raw[o] = Math.round((v[0] - ox) * 100); raw[o + 1] = Math.round(v[1] * 100); raw[o + 2] = Math.round((v[2] - oz) * 100); raw[o + 3] = b.cls;
      for (let k = 0; k < 3; k++) bytes[c + k] = v[3 + k];
      bytes[c + 3] = b.alpha;
    });
    // la cara, hacia arriba
    const up = b.cls === Surface.Kerb || turn(b.v) < 0;
    for (let i = 1; i + 1 < b.v.length; i++) index.push(n, n + (up ? i : i + 1), n + (up ? i + 1 : i));
    n += b.v.length;
  }
  return { vertices, count, index: count < 65536 ? new Uint16Array(index) : new Uint32Array(index) };
}
const turn = (v: Vertex[]) => { let a = 0; for (let i = 0, j = v.length - 1; i < v.length; j = i++) a += v[j][0] * v[i][2] - v[i][0] * v[j][2]; return a; };

/** Apunta los cambios en una zona cuadrada del mapa de clases de un metro. */
export function rasterize(map: { get: (c: number, r: number) => Surface; set: (c: number, r: number, v: Surface) => void }, x0: number, z0: number, size: number, ops: Paving[]) {
  for (const op of ops) {
    const cls = op.floor ?? op.cls;
    if (cls === undefined) continue;
    for (const p of op.pieces) {
      const b = boxOf(p);
      for (let r = Math.max(0, Math.floor(b.z0 - z0)); r <= Math.min(size - 1, Math.floor(b.z1 - z0)); r++) for (let c = Math.max(0, Math.floor(b.x0 - x0)); c <= Math.min(size - 1, Math.floor(b.x1 - x0)); c++) {
        const x = x0 + c + 0.5, z = z0 + r + 0.5;
        if (op.over && !op.over.has(plain(map.get(c, r)))) continue;
        if (p.every((a, k) => { const q = p[(k + 1) % p.length]; return (q[0] - a[0]) * (z - a[1]) - (q[1] - a[1]) * (x - a[0]) >= -1e-6; })) map.set(c, r, cls);
      }
    }
  }
}
/** En la malla, el descampado es tierra. */
const plain = (s: Surface) => (s === Surface.Wild ? Surface.Base : s);
