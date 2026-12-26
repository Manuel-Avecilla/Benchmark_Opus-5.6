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

/** Trozo de una línea entre dos distancias. */
export function slice(p: Pt[], from: number, to: number): Pt[] {
  const out: Pt[] = [];
  let s = 0;
  for (let i = 1; i < p.length; i++) {
    const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]), at = (d: number): Pt => [p[i - 1][0] + ((p[i][0] - p[i - 1][0]) * d) / l, p[i - 1][1] + ((p[i][1] - p[i - 1][1]) * d) / l];
    if (l > 1e-6 && s + l > from && s < to) { if (!out.length) out.push(at(Math.max(0, from - s))); out.push(at(Math.min(l, to - s))); }
    s += l;
  }
  return out;
}

/** Corta un polígono en triángulos, todos con el mismo giro. */
export function triangles(p: Pt[], holes: Pt[][] = []): Pt[][] {
  const clean = (r: Pt[]) => r.filter((q, i) => { const o = r[(i + 1) % r.length]; return Math.hypot(q[0] - o[0], q[1] - o[1]) > 1e-3; }), rings = [clean(p), ...holes.map(clean)], all = rings.flat();
  if (rings[0].length < 3) return [];
  const [ring, ...inner] = rings.map((r) => r.map(([x, z]) => new Vector2(x, z)));
  return ShapeUtils.triangulateShape(ring, inner).map((t) => oriented(t.map((i) => all[i]))).filter((t) => Math.abs(areaOf(t)) > 1e-4);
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
/** Cuadrado de medio lado `r`, girado. */
export const square = ([x, z]: Pt, r: number, a: number): Pt[] => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]): Pt => [x + (Math.cos(a) * i - Math.sin(a) * j) * r, z + (Math.sin(a) * i + Math.cos(a) * j) * r]);
/** Rectángulo entre dos esquinas opuestas, con los lados en la dirección `a`. */
export function rectangle(p: Pt, q: Pt, a: number): Pt[] {
  const c = Math.cos(a), s = Math.sin(a), u = (q[0] - p[0]) * c + (q[1] - p[1]) * s, v = (q[1] - p[1]) * c - (q[0] - p[0]) * s;
  return [p, [p[0] + c * u, p[1] + s * u], q, [p[0] - s * v, p[1] + c * v]];
}
/** Contorno convexo de unos puntos. */
function hull(points: Pt[]): Pt[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (list: Pt[]) => { const out: Pt[] = []; for (const q of list) { while (out.length > 1) { const [a, b] = [out[out.length - 2], out[out.length - 1]]; if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 1e-7) break; out.pop(); } out.push(q); } return out.slice(0, -1); };
  return oriented([...half(p), ...half(p.reverse())]);
}
/** Piezas convexas que cubre un pincel de radio `r` al recorrer una línea: redondo o, con `a`, cuadrado y girado ese ángulo. */
export function sweptBy(p: Pt[], r: number, a?: number): Pt[][] {
  if (a !== undefined) return p.length < 2 ? [oriented(square(p[0], r, a))] : p.slice(1).map((q, i) => hull([...square(p[i], r, a), ...square(q, r, a)]));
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

/** ¿Es un contorno sin cruces consigo mismo y con algo dentro? */
export function simple(p: Pt[], least = 3) {
  if (p.length < 3 || Math.abs(areaOf(p)) < least) return false;
  for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length; j++) if ((i || j < p.length - 1) && crossing(p[i], p[i + 1], p[j], p[(j + 1) % p.length])) return false;
  return true;
}

/** Contorno agrandado `d` metros hacia fuera, con las esquinas en punta. */
export function grown(p: Pt[], d: number): Pt[] {
  const out = areaOf(p) < 0 ? 1 : -1, n = p.length;
  const dir = (i: number): Pt => { const a = p[(i + n) % n], b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(-(b[1] - a[1]) / l) * out, ((b[0] - a[0]) / l) * out]; };
  return p.map((q, i) => { const a = dir(i - 1), b = dir(i), k = d / Math.max(0.3, 1 + a[0] * b[0] + a[1] * b[1]); return [q[0] + (a[0] + b[0]) * k, q[1] + (a[1] + b[1]) * k]; });
}

/**
 * Parte un contorno por una línea que entra por un lado y sale por otro. Las puntas que se quedan cortas se alargan hasta
 * la pared. Devuelve los dos trozos, con el giro del original, o nada si la línea no lo atraviesa una sola vez.
 */
export function slash(ring: Pt[], line: Pt[]): [Pt[], Pt[]] | null {
  const n = ring.length, reach = (from: Pt, to: Pt): Pt => {
    const l = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1, u: Pt = [(to[0] - from[0]) / l, (to[1] - from[1]) / l], far: Pt = [to[0] + u[0] * 500, to[1] + u[1] * 500];
    let d = 0.3;
    if (within(ring, ...to)) { let best = Infinity; ring.forEach((q, i) => { const c = crossing(to, far, q, ring[(i + 1) % n]); if (c && c[0] * 500 > 0.02) best = Math.min(best, c[0] * 500); }); if (best < Infinity) d = best + 0.05; }
    return [to[0] + u[0] * d, to[1] + u[1] * d];
  };
  if (line.length < 2) return null;
  const p = [reach(line[1], line[0]), ...line.slice(1, -1), reach(line[line.length - 2], line[line.length - 1])], cuts: { at: Pt; i: number; s: number; k: number; u: number }[] = [];
  for (let i = 1; i < p.length; i++) for (let k = 0; k < n; k++) { const c = crossing(p[i - 1], p[i], ring[k], ring[(k + 1) % n]); if (c) cuts.push({ at: [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * c[0], p[i - 1][1] + (p[i][1] - p[i - 1][1]) * c[0]], i, s: i + c[0], k, u: c[1] }); }
  cuts.sort((a, b) => a.s - b.s);
  // una línea que pasa por una esquina toca las dos paredes que la forman
  const own = cuts.filter((c, i) => !i || Math.hypot(c.at[0] - cuts[i - 1].at[0], c.at[1] - cuts[i - 1].at[1]) > 0.03);
  if (own.length !== 2) return null;
  const [a, b] = own, path = p.slice(a.i, b.i);
  // en una planta en L se puede ir de una pared a otra por fuera
  const next = path[0] ?? b.at;
  if (!within(ring, (a.at[0] + next[0]) / 2, (a.at[1] + next[1]) / 2)) return null;
  const walk = (from: typeof a, to: typeof a) => { const out: Pt[] = []; let k = from.k, left = from.k === to.k && to.u > from.u ? 0 : ((to.k - from.k + n) % n) || n; for (; left > 0; left--) { k = (k + 1) % n; out.push(ring[k]); } return out; };
  const clean = (q: Pt[]) => q.filter((o, i) => { const e = q[(i + 1) % q.length]; return Math.hypot(o[0] - e[0], o[1] - e[1]) > 0.04; });
  const parts: [Pt[], Pt[]] = [clean([a.at, ...walk(a, b), b.at, ...[...path].reverse()]), clean([b.at, ...walk(b, a), a.at, ...path])];
  return parts.every((q) => simple(q, 0.05)) ? parts : null;
}
