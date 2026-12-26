import { newId, type Ramp, type Sticker } from "../map/edits";
import { inside, spotOf } from "../map/ramps";
import { project, within, type Pt } from "../map/shapes";
import { Surface } from "../world/data";
import { builtOf, figureOf } from "../world/figures";
import { STICKERS } from "../world/stickers";
import type { World } from "../world/world";
import { cm } from "./doc";

/** Medidas de un vado o de un paso elevado, sin su sitio. */
export type Slope = Omit<Ramp, "id" | "t" | "x" | "z" | "a">;
/** Lo que se coloca en el suelo: qué, y las medidas y el giro elegidos para cada cosa. */
export const stamps = {
  que: "pegatina" as "pegatina" | Ramp["k"], k: "redonda", giro: 0, size: {} as Record<string, [number, number] | undefined>,
  vado: { k: "vado", w: 2.4, d: 1.5, r: 1.2, c: "amarillo", studs: 1, g: 0 } as Slope, elevado: { k: "elevado", w: 7, d: 4, r: 1.2, c: "rojo", zebra: 1 } as Slope,
};
export const sizeFor = (k: string): [number, number] => stamps.size[k] ?? [STICKERS[k].w, STICKERS[k].l];

const paved = (w: World, x: number, z: number) => w.terrain.surface(x, z) !== Surface.Asphalt;
/** Hacia dónde circulan los coches en un punto, como rumbo de una pegatina. */
function heading(w: World, [x, z]: Pt) {
  const n = w.streets.nearest(x, z, 30);
  if (!n) return 0;
  return w.streets.at(n.e, n.s).a + (n.side >= 0 || n.e.o ? Math.PI : 0);
}
/** Un vado, apoyado en el bordillo más cercano y de cara a la acera. */
function dip(w: World, at: Pt, s: Slope): Ramp | null {
  const k = w.kerb(...at, 6);
  if (!k) return null;
  // el plano de suelos va de metro en metro: la acera se busca a varias distancias
  const side = [0.6, 1, 1.4, 1.8].reduce((n, d) => n + +paved(w, k.x + k.nx * d, k.z + k.nz * d) - +paved(w, k.x - k.nx * d, k.z - k.nz * d), 0) >= 0 ? 1 : -1, nx = k.nx * side, nz = k.nz * side;
  // no pasa de lo que mide la acera
  let deep = 1;
  while (deep < s.d && paved(w, k.x + nx * (deep + 0.3), k.z + nz * (deep + 0.3)) && !w.footprints.has(k.x + nx * (deep + 0.2), k.z + nz * (deep + 0.2))) deep += 0.1;
  return { ...s, id: newId(), t: "rampa", x: cm(k.x), z: cm(k.z), a: Math.atan2(nx, nz), d: cm(Math.min(deep, s.d)) };
}
/** Un paso elevado, de bordillo a bordillo de la calle que haya debajo. */
function hump(w: World, [x, z]: Pt, s: Slope): Ramp | null {
  const n = w.streets.nearest(x, z, 14);
  if (!n) return null;
  const o = w.streets.at(n.e, n.s), a = o.a + Math.PI, end = (k: number) => { const half = n.e.w / 2, q = w.kerb(...spotOf({ ...o, a }, half * k, 0), 6), u = q ? inside({ ...o, a }, q.x, q.z)[0] * k : half; return u > 1 ? u : half; };
  const left = end(-1), right = end(1), [cx, cz] = spotOf({ ...o, a }, (right - left) / 2, 0);
  return { ...s, id: newId(), t: "rampa", x: cm(cx), z: cm(cz), a, w: cm(left + right) };
}
/** Lo que se pondría en el suelo en un punto. */
export function stamp(w: World, at: Pt): Sticker | Ramp | null {
  const { que, k, giro } = stamps;
  if (que === "vado") return dip(w, at, stamps.vado);
  if (que === "elevado") return hump(w, at, stamps.elevado);
  const [wide, long] = sizeFor(k), a = heading(w, at) + giro;
  return { id: newId(), t: "pegatina", k, x: cm(at[0]), z: cm(at[1]), a: Math.atan2(Math.sin(a), Math.cos(a)), w: wide, l: long };
}
/** Un vado o un paso que se arrastra sigue pegado a su bordillo o a su calle, con sus medidas. */
export function resit(w: World, f: Ramp, at: Pt): Ramp {
  const { id, t: _, x: __, z: ___, a: ____, ...s } = f, next = f.k === "vado" ? dip(w, at, s) : hump(w, at, s);
  return next ? { ...next, id } : f;
}

/** Sitio de una figura de pared junto a la fachada más cercana, de espaldas a ella. */
export function mount(rings: Iterable<number[][]>, kind: string, scale: number, [x, z]: Pt, reach = 5): { x: number; z: number; a: number } | null {
  if (!figureOf(kind)?.wall) return null;
  let best = reach, hit: { x: number; z: number; nx: number; nz: number; ring: number[] } | null = null;
  for (const b of rings) for (const ring of b) {
    if (Math.abs(ring[0] / 10 - x) > 150 || Math.abs(ring[1] / 10 - z) > 150) continue;
    const n = ring.length / 2, at = (i: number): Pt => [ring[(i % n) * 2] / 10, ring[(i % n) * 2 + 1] / 10];
    for (let i = 0; i < n; i++) { const p = at(i), q = at(i + 1), f = project(x, z, p, q), l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > 0.3 && f.d < best) { best = f.d; hit = { x: f.x, z: f.z, nx: (q[1] - p[1]) / l, nz: -(q[0] - p[0]) / l, ring }; } }
  }
  if (!hit) return null;
  const pts = Array.from({ length: hit.ring.length / 2 }, (_, i): Pt => [hit!.ring[2 * i] / 10, hit!.ring[2 * i + 1] / 10]), out = within(pts, hit.x + hit.nx * 0.15, hit.z + hit.nz * 0.15) ? -1 : 1, nx = hit.nx * out, nz = hit.nz * out, back = (builtOf(kind)?.box.max.z ?? 0) * scale + 0.02;
  return { x: hit.x + nx * back, z: hit.z + nz * back, a: Math.atan2(-nx, -nz) };
}
