import type { Road } from "./edits";
import type { Street as Lane, StreetMap } from "../world/streets";
import type { Pt } from "./shapes";

/** Desplazamiento de una calle: metros recorridos y metros hacia su derecha. Entre dos puntos pasa de uno a otro poco a poco. */
export type Stops = [number, number][];
/** Lo más que se puede apartar una calle de su sitio, y lo que tarda en volver a él. */
export const FARTHEST = 8;
/** Lo más que se aparta al girarla, y lo más que gira. */
export const SWUNG = 20, STEEPEST = 40;
/** Giro de una calle o de una parte: metros recorridos hasta el eje de giro, grados y largo de lo que gira. Sin largo, gira entera. */
export interface Turn { s: number; a: number; l?: number }
const BLEND = 14, LOCAL = 18;
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

/** Desplazamiento a `s` metros del principio. */
export function offsetAt(stops: Stops | undefined, s: number) {
  if (!stops?.length) return 0;
  const i = stops.findIndex((q) => q[0] >= s);
  if (i <= 0) return stops[i < 0 ? stops.length - 1 : 0][1];
  const [a, b] = [stops[i - 1], stops[i]];
  return a[1] + (b[1] - a[1]) * ease((s - a[0]) / (b[0] - a[0] || 1));
}
const rise = (a: number) => Math.tan((a * Math.PI) / 180);
/** Lo que aparta un giro a la calle en un punto. Fuera de la parte que gira, vuelve poco a poco a su sitio. */
function swing({ s: at, a, l }: Turn, s: number) {
  const d = s - at, half = l === undefined ? Infinity : l / 2, k = rise(a);
  if (Math.abs(d) <= half) return Math.min(SWUNG, Math.max(-SWUNG, d * k));
  const edge = Math.sign(d) * half * k;
  return edge * (1 - ease((Math.abs(d) - half) / Math.max(6, Math.abs(edge) * 2.5)));
}
export const swung = (turns: Turn[] | undefined, s: number) => (turns ?? []).reduce((v, t) => v + swing(t, s), 0);
/** Lo más que puede girar una parte de una calle sin salirse de lo que se puede apartar. `len`: largo de la calle. */
export const steepest = ({ s, l }: Omit<Turn, "a">, len: number) => Math.min(STEEPEST, Math.floor((Math.atan(SWUNG / Math.max(1, l === undefined ? Math.max(s, len - s) : l / 2)) * 180) / Math.PI));
/** Giro que se cambiaría desde un punto: el de la calle entera, o el de la parte en la que está. */
export const turnAt = (r: Pick<Road, "turn">, s: number, part: boolean) => r.turn?.find((t) => (part ? t.l !== undefined && Math.abs(t.s - s) <= t.l / 2 : t.l === undefined));
/** ¿Se ha movido o girado? */
export const adrift = (r: Pick<Road, "shift" | "turn">) => !!(r.shift?.length || r.turn?.length);
const displaced = (r: Road, s: number) => offsetAt(r.shift, s) + swung(r.turn, s);
/** Lleva la calle a `v` metros en un punto: toda ella o, si no, solo lo que tiene cerca. */
export function moveTo(stops: Stops | undefined, s: number, v: number, whole: boolean): Stops {
  const old: Stops = stops?.length ? stops : [[s, 0]], by = v - offsetAt(old, s);
  if (whole) return old.map(([q, o]) => [q, o + by]);
  const near = (q: number) => Math.abs(q - s) < LOCAL - 1e-6, edge = [s - LOCAL, s + LOCAL].filter((q) => !old.some(([o]) => o === q));
  return ([...old.filter(([q]) => !near(q)), ...edge.map((q): [number, number] => [q, offsetAt(old, q)]), [s, v]] as Stops).sort((a, b) => a[0] - b[0]);
}

/** Punta de una calle: hacia dónde sale del cruce y cuál es su derecha. */
interface Tip { out: Pt; right: Pt }
function tip(e: Lane, end: boolean): Tip {
  const p = e.p, n = p.length, [ax, az, bx, bz] = end ? p.slice(n - 4) : p, l = Math.hypot(bx - ax, bz - az) || 1, u: Pt = [(bx - ax) / l, (bz - az) / l];
  return { out: end ? [-u[0], -u[1]] : u, right: [-u[1], u[0]] };
}

type Loose = (e: Lane, end: boolean) => boolean;
/** Calles desplazadas de lado, y cómo se encuentran en los cruces. */
export class Shifts {
  private at = new Map<number, Lane[]>();
  constructor(streets: StreetMap, private lane: (key: string) => Lane | undefined) { for (const e of streets.edges) if (!e.gone) for (const n of new Set([e.a, e.b])) { const l = this.at.get(n); if (l) l.push(e); else this.at.set(n, [e]); } }

  /**
   * Lo que se aparta una punta. Si la calle sigue al otro lado del cruce y esa parte no se ha movido, la punta se queda en
   * su sitio; si también se ha movido, se encuentran a medias. Donde la calle acaba en otra, la boca se corre con ella.
   */
  private end(e: Lane, r: Road, end: boolean, moved: Map<Lane, Road>, loose: Loose): { v: number; shared: boolean } {
    const own = displaced(r, end ? e.len : 0);
    if (loose(e, end)) return { v: own, shared: false };
    const node = end ? e.b : e.a, t = tip(e, end);
    let next: { e: Lane; end: boolean; t: Tip } | null = null, best = -0.8;
    for (const o of this.at.get(node) ?? []) if (o !== e) for (const k of [false, true]) if ((k ? o.b : o.a) === node && !loose(o, k)) { const q = tip(o, k), d = q.out[0] * t.out[0] + q.out[1] * t.out[1]; if (d < best) { best = d; next = { e: o, end: k, t: q }; } }
    if (!next) return { v: own, shared: false };
    const theirs = moved.get(next.e);
    if (!theirs) return { v: 0, shared: false };
    const v = displaced(theirs, next.end ? next.e.len : 0);
    return { v: (own + v * (next.t.right[0] * t.right[0] + next.t.right[1] * t.right[1])) / 2, shared: true };
  }
  private moved(roads: Road[]) { return new Map(roads.flatMap((r) => { const e = adrift(r) && !r.gone ? this.lane(r.key) : undefined; return e ? [[e, r] as [Lane, Road]] : []; })); }

  /** Puntas que se han recortado: ya no llegan al cruce. */
  private loose(roads: Road[]): Loose { const cut = new Map(roads.flatMap((r) => { const e = r.ends && !r.gone ? this.lane(r.key) : undefined; return e ? [[e, r.ends!] as const] : []; })); return (e, end) => (cut.get(e)?.[end ? 1 : 0] ?? 0) > 0; }

  /** Desplazamiento de una calle en cada distancia recorrida de la lista. */
  along(r: Road, roads: Road[], s: number[]): number[] {
    const all = [...roads.filter((o) => o.key !== r.key), r], moved = this.moved(all), loose = this.loose(all), e = this.lane(r.key);
    if (!e || !moved.has(e)) return s.map(() => 0);
    const a = this.end(e, r, false, moved, loose).v, b = this.end(e, r, true, moved, loose).v;
    // cuanto más lejos queda del cruce, más tarda en llegar a él
    const [near, far] = [displaced(r, 0) - a, displaced(r, e.len) - b].map((d) => Math.min(Math.max(BLEND, Math.abs(d) * 1.75), e.len * 0.4));
    return s.map((q) => { const v = displaced(r, q); return a + (b + (v - b) * ease((e.len - q) / far) - a) * ease(q / near); });
  }
  /** Cruces que se mueven, y cuánto. */
  nodes(roads: Road[]): Map<number, Pt> {
    const out = new Map<number, Pt>(), moved = this.moved(roads), loose = this.loose(roads);
    for (const [e, r] of moved) for (const end of [false, true]) {
      if (loose(e, end)) continue;
      const { v, shared } = this.end(e, r, end, moved, loose), n = end ? e.b : e.a, { right } = tip(e, end), was = out.get(n) ?? [0, 0], k = shared ? v / 2 : v;
      if (v) out.set(n, [was[0] + right[0] * k, was[1] + right[1] * k]);
    }
    return out;
  }
}
