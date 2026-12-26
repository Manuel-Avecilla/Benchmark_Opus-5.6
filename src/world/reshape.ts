import type { Cap, Shape } from "../map/edits";
import { areaOf, boxOf, crossing, grown, simple, within, type Pt } from "../map/shapes";
import type { Building } from "./data";
import { capped, reroof } from "./roofs";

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
  return { t: b.t + by + lift, f: Math.max(1, b.f + Math.round(by / STOREY)), ...(b.b !== undefined ? { b: b.b + lift } : lift ? { sill: b.g + lift } : {}) };
}
/** Naves: sus tejados son de chapa. */
const HALL = 4;
/** Le pone a un edificio el tejado que se ha pedido, con el color y el material que suele llevar. */
function recap(b: Building, rings: Pt[][], c: Cap) {
  delete b.q; delete b.u;
  if (c.k === "plano") { b.flat = 1; b.a = c.h; return; }
  Object.assign(b, capped(rings, c), { open: 1 });
  delete b.x;
  if (c.k === "boveda" || c.k === "sierra" || b.k === HALL) b.m ??= "metal"; else if (b.c[0] <= b.c[2] * 1.22) b.c = [178, 108, 80];
}
/** Lleva puntos de la planta original de un edificio a donde está ahora, y al revés. `mid` es el centro sobre el que gira. */
export function pose(b: Building, { move: [dx, dz] = [0, 0], turn = 0 }: Shape) {
  const q = boxOf(ringsOf(b.from ?? b)[0]), mid: Pt = [(q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2], a = (turn * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const about = ([x, z]: Pt, k: number): Pt => { const u = x - mid[0], v = z - mid[1]; return [mid[0] + u * c - v * s * k, mid[1] + u * s * k + v * c]; };
  return { mid, a, to: ([x, z]: Pt): Pt => { const p = turn ? about([x, z], 1) : [x, z]; return [p[0] + dx, p[1] + dz]; }, back: ([x, z]: Pt): Pt => { const p: Pt = [x - dx, z - dz]; return turn ? about(p, -1) : p; } };
}
/** Lo más separados que van los pilares. */
const SPAN = 5;
/** Pilares bajo el borde de un edificio elevado: en las esquinas y a lo largo de las paredes. */
function stilts(ring: Pt[], bare: (x: number, z: number) => number): number[] {
  const line = grown(ring, -0.4), out: Pt[] = [];
  wallsOf([line]).forEach(({ a, b }) => { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / SPAN)); for (let i = 0; i < n; i++) { const p: Pt = [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]; if (within(ring, ...p) && !out.some((o) => Math.hypot(o[0] - p[0], o[1] - p[1]) < 1.2)) out.push(p); } });
  return out.flatMap(([x, z]) => [x, z, bare(x, z) - 0.3]);
}
/** Un edificio del mapa con otra planta, otro alto o en otro sitio. Conserva su clave, y con ella su aspecto. */
export function reshape(b: Building, key: string, s: Shape, bare: (x: number, z: number) => number): Building {
  const at = pose(b, s), from = ringsOf(b), out: Building = { ...b, ...(s.high || s.lift ? resize(b, s) : {}), key, from: b }, plan = planOf(b, s);
  // el giro de los contornos dice qué cara de la pared da a la calle
  const rings = plan.map((r, i) => (areaOf(r) > 0 === areaOf(from[Math.min(i, from.length - 1)]) > 0 ? r : [...r].reverse()));
  if (s.plan) {
    if (b.p) { const origin = heirs(wallsOf(rings), wallsOf(from)); out.p = origin.map((i) => (i < 0 ? 0 : b.p![i])); }
    if (b.q) Object.assign(out, reroof(b.q, !!b.u, from, rings));
    if (b.x && !Array.from({ length: b.x.length / 2 }, (_, i) => within(rings[0], b.x![2 * i], b.x![2 * i + 1])).every(Boolean)) delete out.x;
  }
  if (s.cap) recap(out, rings, s.cap);
  /** Cambia de sitio una lista en la que cada `size` números empiezan por x y z, en unidades de 1/`k` metros. */
  const shift = (list: number[], size: number, k = 1) => { const all = [...list]; for (let i = 0; i < all.length; i += size) { const p = at.to([all[i] / k, all[i + 1] / k]); all[i] = p[0] * k; all[i + 1] = p[1] * k; } return all; };
  if (s.move || s.turn) {
    if (out.q) out.q = [shift(out.q[0], 3, 10), out.q[1]];
    if (out.u) out.u = shift(out.u, 3);
    if (out.x) out.x = shift(out.x, 2);
    if (out.o) out.o = shift(out.o, 3);
  }
  if (s.turn) out.spin = at.a;
  const here = rings.map((r) => r.map(at.to));
  out.r = here.map((r) => r.flatMap(([x, z]) => [x * 10, z * 10]));
  // el muro baja lo que haga falta para llegar al terreno en su sitio nuevo
  if (b.b === undefined) out.g = Math.min(b.g, ...here[0].map(([x, z]) => bare(x, z) - 0.6));
  if (s.foot && s.lift && s.lift > 0 && b.b === undefined) { out.air = 1; if (s.foot === "pilares") out.o = stilts(here[0], bare); }
  return out;
}
