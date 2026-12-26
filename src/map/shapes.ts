import { ShapeUtils, Vector2 } from "three";

/** Geometría en planta que comparten el motor de cambios y el editor. Puntos en metros: x al este, z al sur. */
export type Pt = [number, number];
export interface Box { x0: number; z0: number; x1: number; z1: number }

export const boxOf = (points: Pt[], pad = 0): Box => {
  const b = { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity };
  for (const [x, z] of points) { b.x0 = Math.min(b.x0, x); b.z0 = Math.min(b.z0, z); b.x1 = Math.max(b.x1, x); b.z1 = Math.max(b.z1, z); }
  return { x0: b.x0 - pad, z0: b.z0 - pad, x1: b.x1 + pad, z1: b.z1 + pad };
};
export const meet = (a: Box, b: Box) => a.x0 <= b.x1 && b.x0 <= a.x1 && a.z0 <= b.z1 && b.z0 <= a.z1;

export function areaOf(p: Pt[]) {
  let a = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1];
  return a / 2;
}

export function within(p: Pt[], x: number, z: number) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
  return c;
}

/** Punto más cercano de un tramo: fracción recorrida y distancia. */
export function project(x: number, z: number, a: Pt, b: Pt) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return { t, x: a[0] + dx * t, z: a[1] + dz * t, d: Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) };
}

export const lengthOf = (p: Pt[]) => p.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);

/** Corta un polígono en triángulos, todos con el mismo giro. */
export function triangles(p: Pt[]): Pt[][] {
  const ring = p.filter((q, i) => { const o = p[(i + 1) % p.length]; return Math.hypot(q[0] - o[0], q[1] - o[1]) > 1e-3; });
  if (ring.length < 3) return [];
  return ShapeUtils.triangulateShape(ring.map(([x, z]) => new Vector2(x, z)), []).map((t) => oriented(t.map((i) => ring[i]))).filter((t) => Math.abs(areaOf(t)) > 1e-4);
}
export const oriented = (p: Pt[]): Pt[] => (areaOf(p) < 0 ? [...p].reverse() : p);

/** Trozos de una polilínea que quedan fuera de un polígono. */
export function outside(line: Pt[], poly: Pt[]): Pt[][] {
  const out: Pt[][] = [];
  let run: Pt[] = [];
  const close = () => { if (run.length > 1 && lengthOf(run) > 0.15) out.push(run); run = []; };
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], cuts = [0, 1];
    for (let k = 0, j = poly.length - 1; k < poly.length; j = k++) { const t = crossing(a, b, poly[j], poly[k]); if (t) cuts.push(t[0]); }
    cuts.sort((m, n) => m - n);
    for (let k = 1; k < cuts.length; k++) {
      if (cuts[k] - cuts[k - 1] < 1e-6) continue;
      const at = (t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], m = at((cuts[k] + cuts[k - 1]) / 2);
      if (within(poly, ...m)) { close(); continue; }
      if (!run.length) run.push(at(cuts[k - 1]));
      run.push(at(cuts[k]));
    }
  }
  close();
  return out;
}

/** Cruce de dos tramos: fracción en cada uno. */
export function crossing(a: Pt, b: Pt, c: Pt, d: Pt): [number, number] | null {
  const dx = b[0] - a[0], dz = b[1] - a[1], ex = d[0] - c[0], ez = d[1] - c[1], det = dx * ez - dz * ex;
  if (Math.abs(det) < 1e-9) return null;
  const qx = c[0] - a[0], qz = c[1] - a[1], t = (qx * ez - qz * ex) / det, u = (qx * dz - qz * dx) / det;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null;
}

/** Punto y dirección cada `step` metros. */
export function along(p: Pt[], step: number, from = step / 2) {
  const out: { x: number; z: number; dx: number; dz: number; s: number }[] = [];
  let s0 = 0, next = from;
  for (let i = 1; i < p.length; i++) {
    const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    if (l < 1e-6) continue;
    const dx = (p[i][0] - p[i - 1][0]) / l, dz = (p[i][1] - p[i - 1][1]) / l;
    for (; next <= s0 + l + 1e-6; next += step) out.push({ x: p[i - 1][0] + dx * (next - s0), z: p[i - 1][1] + dz * (next - s0), dx, dz, s: next });
    s0 += l;
  }
  return out;
}

/** Dirección que reparte la esquina entre los dos tramos que se tocan en cada punto; su largo compensa el ángulo. Apunta a la derecha de la marcha. */
export function mitres(p: Pt[]): Pt[] {
  const dir = (i: number): Pt => { const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; };
  return p.map((_, i) => {
    const a = dir(Math.max(0, i - 1)), b = dir(Math.min(p.length - 2, i)), x = a[0] + b[0], z = a[1] + b[1], l = Math.hypot(x, z);
    if (l < 1e-6) return a;
    const k = 1 / Math.max(0.6, (a[0] * x + a[1] * z) / l);
    return [(x / l) * k, (z / l) * k];
  });
}

/** Cinta a un lado de una línea, entre dos distancias: piezas convexas. Las distancias crecen hacia la derecha de la marcha. */
export function ribbon(p: Pt[], from: number, to: number): Pt[][] {
  const n = mitres(p), at = (i: number, d: number): Pt => [p[i][0] + n[i][0] * d, p[i][1] + n[i][1] * d], out: Pt[][] = [];
  for (let i = 1; i < p.length; i++) out.push(...quad(at(i - 1, from), at(i, from), at(i, to), at(i - 1, to)));
  return out;
}
/** Dos triángulos por cuadrilátero: así no importa que en una curva cerrada se cruce consigo mismo. */
export const quad = (a: Pt, b: Pt, c: Pt, d: Pt): Pt[][] => [[a, b, c], [a, c, d]].map((t) => oriented(t as Pt[])).filter((t) => areaOf(t) > 1e-4);

/** Número repetible a partir de un texto. */
export function hash(text: string) { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return h >>> 0; }

const disc = ([x, z]: Pt, r: number): Pt[] => Array.from({ length: 12 }, (_, i): Pt => [x + Math.cos((i * Math.PI) / 6) * r, z + Math.sin((i * Math.PI) / 6) * r]);
/** Piezas convexas que cubre un pincel redondo de radio `r` al recorrer una línea. */
export function sweptBy(p: Pt[], r: number): Pt[][] {
  const out: Pt[][] = [disc(p[0], r)];
  let run: Pt[] = [p[0]];
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], c = p[i + 1];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-3) continue;
    run.push(b);
    // en un giro fuerte se corta la cinta y un disco redondea la esquina
    const turn = c ? Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]))) : Math.PI;
    if (turn > 0.6) { out.push(...ribbon(run, -r, r), disc(b, r)); run = [b]; }
  }
  if (run.length > 1) out.push(...ribbon(run, -r, r), disc(run[run.length - 1], r));
  return out;
}

/** Quita de un trazo a mano alzada los puntos que apenas lo cambian (Douglas-Peucker). */
export function simplify(p: Pt[], slack: number): Pt[] {
  if (p.length < 3) return p;
  let far = 0, at = 0;
  for (let i = 1; i < p.length - 1; i++) { const { d } = project(p[i][0], p[i][1], p[0], p[p.length - 1]); if (d > far) { far = d; at = i; } }
  return far <= slack ? [p[0], p[p.length - 1]] : [...simplify(p.slice(0, at + 1), slack).slice(0, -1), ...simplify(p.slice(at), slack)];
}
