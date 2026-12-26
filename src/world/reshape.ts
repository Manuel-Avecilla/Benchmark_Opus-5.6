import type { Cap, Shape } from "../map/edits";
import { areaOf, crossing, simple, within, type Pt } from "../map/shapes";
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
  return { t: b.t + by + lift, f: Math.max(1, b.f + Math.round(by / STOREY)), ...(b.b === undefined ? {} : { b: b.b + lift }) };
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
  if (s.cap) recap(out, rings, s.cap);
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
