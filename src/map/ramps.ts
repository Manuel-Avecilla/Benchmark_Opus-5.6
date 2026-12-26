import type { Ramp, Sticker } from "./edits";
import { paving, type Paving } from "./repave";
import { boxOf, oriented, type Pt } from "./shapes";

/** Lo que baja el bordillo en un vado, y lo que sube la calzada en un paso elevado: casi hasta la acera. */
const SINK = 0.11, TABLE = 0.1;
/** Lo que se mete un vado en la calzada: ahí no toca nada, pero así alcanza un bordillo que haga algo de curva. */
const REACH = 0.5;
/** Punto a `u` metros a la derecha y `v` hacia delante de una pieza girada, como en los muebles. */
export const spotOf = ({ x, z, a }: { x: number; z: number; a: number }, u: number, v: number): Pt => { const c = Math.cos(a), s = Math.sin(a); return [x + c * u + s * v, z - s * u + c * v]; };
/** Y al revés: dónde cae un punto respecto a la pieza. */
export const inside = ({ x, z, a }: { x: number; z: number; a: number }, px: number, pz: number): Pt => { const c = Math.cos(a), s = Math.sin(a), dx = px - x, dz = pz - z; return [dx * c - dz * s, dx * s + dz * c]; };

/** Lo que sube el suelo en un punto; en un vado, baja. */
export function liftOf(r: Ramp) {
  const half = r.w / 2;
  return r.k === "vado"
    ? (x: number, z: number) => { const [u, v] = inside(r, x, z); return v < -REACH - 0.01 ? 0 : -SINK * Math.max(0, 1 - Math.max(0, Math.abs(u) - half) / r.r - Math.max(0, v) / r.d); }
    : (x: number, z: number) => { const [u, v] = inside(r, x, z); return Math.abs(u) > half + REACH ? 0 : TABLE * Math.min(1, Math.max(0, (r.d / 2 + r.r - Math.abs(v)) / r.r)); };
}
/** Contorno de lo que ocupa. */
export function edgeOf(r: Ramp): Pt[] {
  const half = r.w / 2;
  return (r.k === "vado" ? [[-half - r.r, 0], [half + r.r, 0], [half, r.d], [-half, r.d]] : [[-half, -r.d / 2 - r.r], [half, -r.d / 2 - r.r], [half, r.d / 2 + r.r], [-half, r.d / 2 + r.r]]).map(([u, v]) => spotOf(r, u, v));
}
/** Relieve de un vado o de un paso elevado: en cada trozo la pendiente es la misma. */
export function relief(r: Ramp): Paving {
  const h = r.w / 2, o = h + r.r, d = r.d / 2, e = d + r.r, w = h + REACH;
  const parts: Pt[][] = r.k === "vado"
    ? [[[-h, -REACH], [h, -REACH], [h, 0], [-h, 0]], [[-h, 0], [h, 0], [h, r.d], [-h, r.d]], ...[-1, 1].flatMap((k): Pt[][] => [[[k * h, -REACH], [k * o, -REACH], [k * o, 0], [k * h, 0]], [[k * h, 0], [k * o, 0], [k * h, r.d]]])]
    : [[[-w, -d], [w, -d], [w, d], [-w, d]], ...[-1, 1].map((k): Pt[] => [[-w, k * d], [w, k * d], [w, k * e], [-w, k * e]])];
  return paving({ color: [0, 0, 0], variant: 0, pieces: parts.map((p) => oriented(p.map(([u, v]) => spotOf(r, u, v)))), tilt: { road: r.k === "elevado", at: liftOf(r), kerb: r.k === "vado" && r.c === "amarillo" ? [232, 186, 74] : undefined } });
}
/** Lo que alcanza, con lo que lleva alrededor. */
export const reachOf = (r: Ramp) => boxOf(edgeOf(r), 0.5 + (r.k === "vado" ? r.g ?? 0 : 0));
/** Contorno en el suelo de una pegatina, un vado o un paso elevado. */
export const outlineOf = (d: Ramp | Sticker): Pt[] => (d.t === "rampa" ? edgeOf(d) : [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => spotOf(d, (u * d.w) / 2, (v * d.l) / 2)));
