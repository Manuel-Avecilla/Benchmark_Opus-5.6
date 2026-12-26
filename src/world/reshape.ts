import type { Shape } from "../map/edits";
import { areaOf, crossing, grown, project, simple, triangles, within, type Pt } from "../map/shapes";
import type { Building } from "./data";

/** Pared de un edificio: extremos en metros. */
export interface Wall { a: Pt; b: Pt }
export const ringsOf = (b: Building): Pt[][] => b.r.map((r) => Array.from({ length: r.length / 2 }, (_, i): Pt => [r[2 * i] / 10, r[2 * i + 1] / 10]));
export const wallsOf = (rings: Pt[][]): Wall[] => rings.flatMap((r) => r.map((a, i) => ({ a, b: r[(i + 1) % r.length] })));

/** De qué pared de antes sale cada una de ahora: la que está en la misma línea y mira al mismo lado. −1, de ninguna. */
export function heirs(now: Wall[], old: Wall[]): number[] {
  const dir = ({ a, b }: Wall) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, l]; };
  const all = old.map((w) => ({ w, d: dir(w) })), found = now.map((w) => {
    const [x, z, l] = dir(w);
    let best = 0.05, hit = -1;
    all.forEach(({ w: o, d: [u, v, m] }, i) => {
      if (x * u + z * v < 0.995) return;
      const off = (p: Pt) => Math.abs((p[0] - o.a[0]) * v - (p[1] - o.a[1]) * u), at = (p: Pt) => (p[0] - o.a[0]) * u + (p[1] - o.a[1]) * v;
      if (off(w.a) > 0.08 || off(w.b) > 0.08) return;
      const shared = Math.min(m, at(w.b)) - Math.max(0, at(w.a));
      if (shared / Math.max(l, 0.1) > best) { best = shared / Math.max(l, 0.1); hit = i; }
    });
    return hit;
  });
  // si no se han añadido ni quitado esquinas, cada pared sigue siendo la misma aunque haya girado
  return now.length === old.length ? found.map((i, k) => (i < 0 ? k : i)) : found;
}

const EAVES = 0.35;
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

/** Tejado a cuatro aguas sobre un contorno: la altura crece con la distancia al alero. El mismo que hace tools/buildings.py. */
function hipped([ring, ...courts]: Pt[][], slope: number): Roof {
  const eave = grown(ring, EAVES), out = new Tiles(), n = eave.length, side = areaOf(eave) < 0 ? -1 : 1;
  const depth = (i: number) => { const a = eave[i], b = eave[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return (p: Pt) => (((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l) * side; };
  const depths = eave.map((_, i) => depth(i)), convex = eave.every((_, i) => depths[i](eave[(i + 2) % n]) > -0.02);
  // en una planta convexa cada faldón es la parte más cercana a su alero
  if (convex && !courts.length) { depths.forEach((d, i) => { const face = depths.reduce((p, o, k) => (k === i || p.length < 3 ? p : half(p, (q) => o(q) - d(q) + (k < i ? -1e-6 : 0))), eave); if (face.length > 2) out.add(face, (p) => Math.max(0, d(p)) * slope); }); return out.roof; }
  const away = (p: Pt) => { let best = Infinity; for (let i = 0; i < n; i++) best = Math.min(best, project(p[0], p[1], eave[i], eave[(i + 1) % n]).d); return best * slope; };
  const cut = (t: Pt[]) => {
    const l = t.map((p, i) => Math.hypot(t[(i + 1) % 3][0] - p[0], t[(i + 1) % 3][1] - p[1])), k = l.indexOf(Math.max(...l));
    if (l[k] < 0.9) { out.add(t, away); return; }
    const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    cut([a, m, c]); cut([m, b, c]);
  };
  // el tejado vuela también sobre los patios, salvo que sean tan pequeños que los taparía
  triangles(eave, courts.map((c) => { const q = grown(c, -EAVES); return simple(q, 1) && Math.abs(areaOf(q)) < Math.abs(areaOf(c)) ? q : c; })).forEach(cut);
  return out.roof;
}

/** Tejado a dos aguas con la cumbrera a media casa, y los hastiales que cierran lo que asoma sobre el alero. */
function saddle([ring, ...courts]: Pt[][], [x, z]: Pt, slope: number): { q: Roof; u: number[] } {
  const t = (p: Pt) => p[0] * x + p[1] * z, all = ring.map(t), low = Math.min(...all), high = Math.max(...all), mid = (low + high) / 2, h = (p: Pt) => slope * Math.max(0, Math.min(t(p) - low, high - t(p)));
  const q = new Tiles(), u: number[] = [];
  for (const s of triangles(ring, courts)) for (const k of [1, -1]) { const p = half(s, (o) => (t(o) - mid) * k); if (p.length > 2) q.add(p, h); }
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], s = t(a) - mid, e = t(b) - mid, k = s / (s - e), stops = s * e < 0 ? [a, [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k] as Pt, b] : [a, b];
    for (let j = 1; j < stops.length; j++) { const p = stops[j - 1], r = stops[j]; if (Math.max(h(p), h(r)) > 0.1) u.push(p[0], p[1], h(p), r[0], r[1], h(r)); }
  });
  return { q: q.roof, u };
}
/** Hacia dónde cae el agua en un tejado a dos aguas: lo que dice su faldón mayor. */
function fall([v, index]: Roof): Pt {
  let best = 0, way: Pt = [1, 0];
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => v.slice(3 * index[i + k], 3 * index[i + k] + 3)), ux = b[0] - a[0], uz = b[1] - a[1], uh = b[2] - a[2], vx = c[0] - a[0], vz = c[1] - a[1], vh = c[2] - a[2], det = ux * vz - uz * vx, gx = uh * vz - vh * uz, gz = vh * ux - uh * vx, l = Math.hypot(gx, gz);
    if (Math.abs(det) > best && l > 1e-6) { best = Math.abs(det); way = [gx / l, gz / l]; }
  }
  return way;
}
const peak = ([v]: Roof) => v.reduce((m, h, i) => (i % 3 === 2 ? Math.max(m, h) : m), 0);
/** El tejado de un edificio sobre otra planta, del mismo tipo y con la misma pendiente. */
function reroof(q: Roof, gables: boolean, old: Pt[][], now: Pt[][]): Pick<Building, "q" | "u"> {
  const way = fall(q), over = (rings: Pt[][], slope: number) => (gables ? saddle(rings, way, slope) : { q: hipped(rings, slope) });
  return over(now, peak(q) / (peak(over(old, 1).q) || 1));
}

/** Contornos que tendría un edificio, en su sitio original. */
export const planOf = (b: Building, s: Shape): Pt[][] => s.plan ?? ringsOf(b.from ?? b);
/** ¿Se puede levantar un edificio con esa planta? */
export const sound = (plan: Pt[][]) => plan.every((r) => simple(r)) && plan.slice(1).every((c) => c.every((q) => within(plan[0], ...q)) && !wallsOf([c]).some((w) => wallsOf([plan[0]]).some((o) => crossing(w.a, w.b, o.a, o.b))));

/** Alto de una planta de pisos. */
const STOREY = 3;
/** Lo más bajo que se deja un edificio. */
export const LOWEST = 2.2;
/** Un edificio con más o menos alto. Gana o pierde plantas de tres metros; lo que no llega a una se lo queda el bajo. */
function resize(b: Building, { high = 0, lift = 0 }: Shape): Partial<Building> {
  const base = b.b ?? b.g, by = Math.max(high, (b.b === undefined ? LOWEST : 0.3) - (b.t - base));
  return { t: b.t + by + lift, f: Math.max(1, b.f + Math.round(by / STOREY)), ...(b.b === undefined ? {} : { b: b.b + lift }) };
}
/** Un edificio del mapa con otra planta, otro alto o en otro sitio. Conserva su clave, y con ella su aspecto. */
export function reshape(b: Building, key: string, s: Shape, bare: (x: number, z: number) => number): Building {
  const [dx, dz] = s.move ?? [0, 0], from = ringsOf(b), out: Building = { ...b, ...(s.high || s.lift ? resize(b, s) : {}), key, from: b }, plan = planOf(b, s);
  // el giro de los contornos dice qué cara de la pared da a la calle
  const rings = plan.map((r, i) => (areaOf(r) > 0 === areaOf(from[Math.min(i, from.length - 1)]) > 0 ? r : [...r].reverse()));
  if (s.plan) {
    if (b.p) { const origin = heirs(wallsOf(rings), wallsOf(from)); out.p = origin.map((i) => (i < 0 ? 0 : b.p![i])); }
    if (b.q) Object.assign(out, reroof(b.q, !!b.u, from, rings));
    if (b.x && !Array.from({ length: b.x.length / 2 }, (_, i) => within(rings[0], b.x![2 * i], b.x![2 * i + 1])).every(Boolean)) delete out.x;
  }
  const shift = (list: number[], size: number, k = 1, at = [0, 1]) => list.map((v, i) => (at.includes(i % size) ? v + (at.indexOf(i % size) % 2 ? dz : dx) * k : v));
  if (dx || dz) {
    if (out.q) out.q = [shift(out.q[0], 3, 10), out.q[1]];
    if (out.u) out.u = shift(out.u, 6, 1, [0, 1, 3, 4]);
    if (out.x) out.x = shift(out.x, 2);
    if (out.o) out.o = shift(out.o, 3);
  }
  out.r = rings.map((r) => r.flatMap(([x, z]) => [(x + dx) * 10, (z + dz) * 10]));
  // el muro baja lo que haga falta para llegar al terreno en su sitio nuevo
  if (b.b === undefined) out.g = Math.min(b.g, ...rings[0].map(([x, z]) => bare(x + dx, z + dz) - 0.6));
  return out;
}
