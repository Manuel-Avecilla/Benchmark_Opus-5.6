import type { Cap } from "../map/edits";
import { areaOf, grown, project, simple, triangles, type Pt } from "../map/shapes";
import type { Building } from "./data";

/** Faldones: vértices (x, z en dm; alto sobre el alero en cm) e índices. */
type Roof = [number[], number[]];
class Tiles {
  private v: number[] = []; private index: number[] = [];
  add(poly: Pt[], h: (p: Pt) => number) { const n = this.v.length / 3; for (const p of poly) this.v.push(p[0] * 10, p[1] * 10, h(p) * 100); for (let i = 1; i + 1 < poly.length; i++) this.index.push(n, n + i, n + i + 1); }
  get roof(): Roof { return [this.v, this.index]; }
}
/** Parte de un polígono convexo en la que `f`, lineal, no es negativa. */
function half(p: Pt[], f: (q: Pt) => number): Pt[] {
  return p.flatMap((a, i) => { const b = p[(i + 1) % p.length], s = f(a), t = f(b), out: Pt[] = s >= 0 ? [a] : []; if ((s > 0 && t < 0) || (s < 0 && t > 0)) { const k = s / (s - t); out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); } return out; });
}
/** Línea quebrada: puntos [recorrido, alto]. */
const height = (line: Pt[], t: number) => { const i = Math.max(1, line.findIndex((q) => q[0] >= t)), [a, b] = t > line[line.length - 1][0] ? [line[line.length - 1], line[line.length - 1]] : [line[i - 1], line[i]]; return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0] || 1))); };
/** Contorno que cubre el tejado: vuela también sobre los patios, salvo que sean tan pequeños que los taparía. */
const eaves = ([ring, ...courts]: Pt[][], v: number): Pt[][] => (v ? [grown(ring, v), ...courts.map((c) => { const q = grown(c, -v); return simple(q, 1) && Math.abs(areaOf(q)) < Math.abs(areaOf(c)) ? q : c; })] : [ring, ...courts]);

const EAVES = 0.35;
/** Tejado con faldones a todos los lados: el alto depende de la distancia al alero. Con una sola pendiente, el mismo que hace tools/buildings.py. */
function hipped(rings: Pt[][], line: Pt[], over = EAVES): Roof {
  const [eave, ...courts] = eaves(rings, over), out = new Tiles(), n = eave.length, side = areaOf(eave) < 0 ? -1 : 1, breaks = line.slice(1, -1).map((q) => q[0]), last = line[line.length - 1], slope = last[1] / last[0], up = (d: number) => (breaks.length ? height(line, d) : d * slope);
  const depth = (i: number) => { const a = eave[i], b = eave[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return (p: Pt) => (((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l) * side; };
  const depths = eave.map((_, i) => depth(i)), convex = eave.every((_, i) => depths[i](eave[(i + 2) % n]) > -0.02);
  // en una planta convexa cada faldón es la parte más cercana a su alero
  if (convex && !courts.length) {
    depths.forEach((d, i) => {
      const face = depths.reduce((p, o, k) => (k === i || p.length < 3 ? p : half(p, (q) => o(q) - d(q) + (k < i ? -1e-6 : 0))), eave), stops = [-1e3, ...breaks, 1e3];
      for (let k = 1; k < stops.length; k++) { const part = breaks.length ? half(half(face, (p) => d(p) - stops[k - 1]), (p) => stops[k] - d(p)) : face; if (part.length > 2) out.add(part, (p) => up(Math.max(0, d(p)))); }
    });
    return out.roof;
  }
  const away = (p: Pt) => { let best = Infinity; for (let i = 0; i < n; i++) best = Math.min(best, project(p[0], p[1], eave[i], eave[(i + 1) % n]).d); return up(best); };
  const cut = (t: Pt[]) => {
    const l = t.map((p, i) => Math.hypot(t[(i + 1) % 3][0] - p[0], t[(i + 1) % 3][1] - p[1])), k = l.indexOf(Math.max(...l));
    if (l[k] < 0.9) { out.add(t, away); return; }
    const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    cut([a, m, c]); cut([m, b, c]);
  };
  triangles(eave, courts).forEach(cut);
  return out.roof;
}

/** Tejado que repite el mismo perfil de lado a lado, y los muros que cierran lo que asoma sobre el alero. El perfil va de 0 a 1 en la dirección `way`. */
function extruded(rings: Pt[][], [x, z]: Pt, profile: (span: number) => Pt[], high: number, over = 0): { q: Roof; u: number[] } {
  const t = (p: Pt) => p[0] * x + p[1] * z, eave = eaves(rings, over), all = eave[0].map(t), low = Math.min(...all), span = Math.max(...all) - low || 1, line = profile(span), at = (p: Pt) => (t(p) - low) / span, h = (p: Pt) => height(line, at(p)) * high;
  const q = new Tiles(), u: number[] = [];
  for (const s of triangles(eave[0], eave.slice(1))) for (let k = 1; k < line.length; k++) { const p = half(half(s, (o) => at(o) - line[k - 1][0]), (o) => line[k][0] - at(o)); if (p.length > 2) q.add(p, h); }
  for (const ring of rings) ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], s = at(a), e = at(b), stops = [a, ...line.map((l) => (l[0] - s) / (e - s)).filter((k) => k > 1e-4 && k < 1 - 1e-4).sort((m, n) => m - n).map((k): Pt => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]), b];
    for (let j = 1; j < stops.length; j++) { const p = stops[j - 1], r = stops[j]; if (Math.max(h(p), h(r)) > 0.1) u.push(p[0], p[1], h(p), r[0], r[1], h(r)); }
  });
  return { q: q.roof, u };
}
const ridged = (s: number) => (): Pt[] => [[0, 0], [s, 1], [1, 0]];

/** Hacia dónde cae el agua en un tejado a dos aguas: lo que dice su faldón mayor. */
export function fall([v, index]: Roof): Pt {
  let best = 0, way: Pt = [1, 0];
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => v.slice(3 * index[i + k], 3 * index[i + k] + 3)), ux = b[0] - a[0], uz = b[1] - a[1], uh = b[2] - a[2], vx = c[0] - a[0], vz = c[1] - a[1], vh = c[2] - a[2], det = ux * vz - uz * vx, gx = uh * vz - vh * uz, gz = vh * ux - uh * vx, l = Math.hypot(gx, gz);
    if (Math.abs(det) > best && l > 1e-6) { best = Math.abs(det); way = [gx / l, gz / l]; }
  }
  return way;
}
/** Lo que sube un tejado sobre el alero, en metros. */
export const peakOf = ([v]: Roof) => v.reduce((m, h, i) => (i % 3 === 2 ? Math.max(m, h) : m), 0) / 100;
/** El tejado de un edificio sobre otra planta, del mismo tipo y con la misma pendiente. */
export function reroof(q: Roof, gables: boolean, old: Pt[][], now: Pt[][]): Pick<Building, "q" | "u"> {
  const high = peakOf(q), way = fall(q), wide = (r: Pt[][]) => { const t = r[0].map((p) => p[0] * way[0] + p[1] * way[1]); return Math.max(...t) - Math.min(...t); };
  if (gables) return extruded(now, way, ridged(0.5), (high * wide(now)) / (wide(old) || 1));
  return { q: hipped(now, [[0, 0], [1, high / (peakOf(hipped(old, [[0, 0], [1, 1]])) || 1)]]) };
}

const RAD = Math.PI / 180;
/** Dirección en la que cae el agua si no se dice otra: hacia la pared más larga. En grados. */
export function across([ring]: Pt[][]): number {
  let best = 0, a = 0;
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > best + 0.01) { best = l; a = Math.atan2(q[1] - p[1], q[0] - p[0]) / RAD + 90; } });
  return Math.round((((a % 360) + 360) % 360) * 10) / 10;
}
const PROFILES: Partial<Record<Cap["k"], (c: Cap) => (span: number) => Pt[]>> = {
  una: () => () => [[0, 0], [1, 1]],
  dos: ({ s = 0.5 }) => ridged(s),
  boveda: () => () => Array.from({ length: 15 }, (_, i): Pt => { const a = (i / 14) * Math.PI; return [(1 - Math.cos(a)) / 2, Math.sin(a)]; }),
  // cada diente sube poco a poco y baja casi a plomo
  sierra: () => (span) => { const n = Math.max(2, Math.round(span / 6)), e = 0.05 / span; return [[0, 0], ...Array.from({ length: n }, (_, i): Pt[] => [[(i + 1) / n - e, 1], [(i + 1) / n, 0]]).flat()] as Pt[]; },
};
/** El tejado que se ha pedido para una planta. */
export function capped(rings: Pt[][], c: Cap): Pick<Building, "q" | "u"> {
  const { a = across(rings), v = EAVES } = c, profile = PROFILES[c.k];
  if (profile) return extruded(rings, [Math.cos(a * RAD), Math.sin(a * RAD)], profile(c), c.h, v);
  const deep = peakOf(hipped(rings, [[0, 0], [1, 1]], v)) || 1, knee = Math.min(deep * 0.4, 1.4), line: Pt[] = c.k === "mansarda" ? [[0, 0], [knee, c.h * 0.78], [deep, c.h]] : [[0, 0], [deep, c.h]], rise = height(line, v);
  // el muro llega hasta el tejado, que en el alero queda más bajo
  return { q: hipped(rings, line, v), ...(rise > 0.12 ? { u: rings.flatMap((r) => r.flatMap((p, i) => { const o = r[(i + 1) % r.length]; return [p[0], p[1], rise, o[0], o[1], rise]; })) } : {}) };
}
