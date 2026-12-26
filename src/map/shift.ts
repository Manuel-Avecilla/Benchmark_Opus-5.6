import type { Road } from "./edits";
import type { Street as Lane, StreetMap } from "../world/streets";
import type { Pt } from "./shapes";

/** Desplazamiento de una calle: metros recorridos y metros hacia su derecha. Entre dos puntos pasa de uno a otro poco a poco. */
export type Stops = [number, number][];
/** Lo más que se puede apartar una calle de su sitio, y lo que tarda en volver a él. */
export const FARTHEST = 8;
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
  private end(e: Lane, stops: Stops, end: boolean, moved: Map<Lane, Stops>, loose: Loose): { v: number; shared: boolean } {
    const own = offsetAt(stops, end ? e.len : 0);
    if (loose(e, end)) return { v: own, shared: false };
    const node = end ? e.b : e.a, t = tip(e, end);
    let next: { e: Lane; end: boolean; t: Tip } | null = null, best = -0.8;
    for (const o of this.at.get(node) ?? []) if (o !== e) for (const k of [false, true]) if ((k ? o.b : o.a) === node && !loose(o, k)) { const q = tip(o, k), d = q.out[0] * t.out[0] + q.out[1] * t.out[1]; if (d < best) { best = d; next = { e: o, end: k, t: q }; } }
    if (!next) return { v: own, shared: false };
    const theirs = moved.get(next.e);
    if (!theirs) return { v: 0, shared: false };
    const v = offsetAt(theirs, next.end ? next.e.len : 0);
    return { v: (own + v * (next.t.right[0] * t.right[0] + next.t.right[1] * t.right[1])) / 2, shared: true };
  }
  private moved(roads: Road[]) { return new Map(roads.flatMap((r) => { const e = r.shift?.length && !r.gone ? this.lane(r.key) : undefined; return e ? [[e, r.shift!] as [Lane, Stops]] : []; })); }

  /** Puntas que se han recortado: ya no llegan al cruce. */
  private loose(roads: Road[]): Loose { const cut = new Map(roads.flatMap((r) => { const e = r.ends && !r.gone ? this.lane(r.key) : undefined; return e ? [[e, r.ends!] as const] : []; })); return (e, end) => (cut.get(e)?.[end ? 1 : 0] ?? 0) > 0; }

  /** Desplazamiento de una calle en cada distancia recorrida de la lista. */
  along(r: Road, roads: Road[], s: number[]): number[] {
    const all = [...roads.filter((o) => o.key !== r.key), r], moved = this.moved(all), loose = this.loose(all), e = this.lane(r.key), stops = e && moved.get(e);
    if (!stops) return s.map(() => 0);
    const a = this.end(e, stops, false, moved, loose).v, b = this.end(e, stops, true, moved, loose).v, blend = Math.min(BLEND, e.len * 0.4);
    return s.map((q) => { const v = offsetAt(stops, q); return a + (b + (v - b) * ease((e.len - q) / blend) - a) * ease(q / blend); });
  }
  /** Cruces que se mueven, y cuánto. */
  nodes(roads: Road[]): Map<number, Pt> {
    const out = new Map<number, Pt>(), moved = this.moved(roads), loose = this.loose(roads);
    for (const [e, stops] of moved) for (const end of [false, true]) {
      if (loose(e, end)) continue;
      const { v, shared } = this.end(e, stops, end, moved, loose), n = end ? e.b : e.a, { right } = tip(e, end), was = out.get(n) ?? [0, 0], k = shared ? v / 2 : v;
      if (v) out.set(n, [was[0] + right[0] * k, was[1] + right[1] * k]);
    }
    return out;
  }
}
