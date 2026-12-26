import { newId, type Edits, type Joint, type Road, type Split, type Street } from "../map/edits";
import type { Composer } from "../map/compose";
import { pointsOf, SHORTEST } from "../map/graph";
import { clamp } from "../core/math";
import { crossing, lengthOf, project, slice, type Pt } from "../map/shapes";
import type { Street as Lane, StreetMap } from "../world/streets";
import { cm, tidy } from "./doc";

const cutsOf = (e: Edits, key: string) => e.add.flatMap((f) => (f.t === "corte" && f.key === key ? [f.s] : []));
const roadOf = (e: Edits, key: string) => e.add.find((f): f is Road => f.t === "calle" && f.key === key);
/** ¿Tiene algún cambio esta calle, o solo su clave? */
const plain = (f: Road) => Object.keys(f).length <= 3;
/** Una calle con otros recortes en las puntas. */
export function trimmed(f: Road, ends: [number, number]): Road { const { ends: _, ...rest } = f, [a, b] = ends.map((v) => (v < 0.05 ? 0 : cm(v))) as [number, number]; return a || b ? { ...rest, ends: [a, b] } : rest; }

/** Parte una calle del mapa a `s` metros de su principio. Cada mitad se queda con los cambios que ya tuviera. */
export function split(e: Edits, c: Composer, key: string, s: number, at: Pt): { edits: Edits; keys: [string, string] } | null {
  const { key: whole, from } = c.source(key), old = cutsOf(e, whole), cut = cm(from + s), parts = c.pieces(whole, [...old, cut]), i = parts.findIndex((p) => Math.abs(p.from - cut) < 0.02);
  if (i < 1 || parts.length !== c.pieces(whole, old).length + 1) return null;
  const f = roadOf(e, key), pair = [parts[i - 1], parts[i]], mark: Split = { id: newId(), t: "corte", key: whole, s: cut, x: cm(at[0]), z: cm(at[1]) };
  const halves = f ? pair.map((p, k): Road => { const { shift, turn, ends, ...rest } = f, half: Road = { ...rest, id: newId(), key: p.key, ...(shift ? { shift: shift.map(([q, v]) => [cm(q - (p.from - from)), v]) } : {}), ...(turn ? { turn: turn.map((o) => ({ ...o, s: cm(o.s - (p.from - from)) })) } : {}) }; return trimmed(half, k ? [0, ends?.[1] ?? 0] : [ends?.[0] ?? 0, 0]); }).filter((o) => !plain(o)) : [];
  return { edits: { ...e, add: [...e.add.filter((o) => o !== f), mark, ...halves] }, keys: [pair[0].key, pair[1].key] };
}
/** Vuelve a juntar las dos partes de una calle. Se queda como estuviera la primera, o la segunda si esa no se ha tocado. */
export function heal(e: Edits, c: Composer, mark: Split): Edits {
  const cuts = cutsOf(e, mark.key), parts = c.pieces(mark.key, cuts), i = parts.findIndex((p) => Math.abs(p.from - mark.s) < 0.02), left = e.add.filter((f) => f !== mark);
  if (i < 1) return { ...e, add: left };
  const [a, b] = [roadOf(e, parts[i - 1].key), roadOf(e, parts[i].key)], own = a ?? b, one = c.pieces(mark.key, cuts.filter((s) => s !== mark.s)).find((p) => p.from <= mark.s && p.to >= mark.s);
  const next = own && one && !own.gone ? [trimmed({ ...own, key: one.key, ...(own === b && own.shift ? { shift: own.shift.map(([q, v]): Pt => [cm(q + mark.s - one.from), v]) } : {}), ...(own === b && own.turn ? { turn: own.turn.map((o) => ({ ...o, s: cm(o.s + mark.s - one.from) })) } : {}) }, [a?.ends?.[0] ?? 0, b?.ends?.[1] ?? 0])].filter((f) => !plain(f)) : [];
  return { ...e, add: [...left.filter((f) => f !== a && f !== b), ...next] };
}
/** Las dos mitades de una calle nueva, partida a `s` metros. */
export function halve(f: Street, s: number): [Street, Street] | null {
  if (s < SHORTEST || s > lengthOf(f.p) - SHORTEST) return null;
  return [{ ...f, p: tidy(slice(f.p, 0, s)) }, { ...f, id: newId(), p: tidy(slice(f.p, s, Infinity)) }];
}

/** Pie de un punto sobre una línea, y metros recorridos hasta él. */
export function foot(p: Pt[], at: Pt) {
  let best = { d: Infinity, x: 0, z: 0, s: 0 }, s = 0;
  for (let i = 1; i < p.length; i++) { const q = project(at[0], at[1], p[i - 1], p[i]), l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (q.d < best.d) best = { d: q.d, x: q.x, z: q.z, s: s + l * q.t }; s += l; }
  return best;
}
/** Gira una calle nueva `a` grados alrededor del punto que está a `s` metros o, con `l`, solo ese largo. */
export function twirl(f: Street, s: number, a: number, l?: number): Street {
  const all = lengthOf(f.p), [x, z] = slice(f.p, clamp(s, 0.01, all - 0.01), Infinity)[0], sn = Math.sin((a * Math.PI) / 180), c = Math.cos((a * Math.PI) / 180), round = ([u, v]: Pt): Pt => [x + (u - x) * c - (v - z) * sn, z + (u - x) * sn + (v - z) * c];
  if (l === undefined || l >= all) return { ...f, p: f.p.map(round) };
  const from = Math.max(0, s - l / 2), to = Math.min(all, s + l / 2), head = from > 1 ? slice(f.p, 0, from).slice(0, -1) : [], tail = to < all - 1 ? slice(f.p, to, Infinity).slice(1) : [];
  return { ...f, p: [...head, ...slice(f.p, from, to).map(round), ...tail] };
}

/** Sitio de una calle elegido para unirla con otra. */
export interface Hook { e: Lane; at: Pt; /** Cruce o punta a la que se ha ajustado. */ node?: number }
/** La calle que hay bajo un punto. Cerca de una punta suelta o de un cruce se queda en él. */
export function hook(m: StreetMap, [x, z]: Pt, slack: number): Hook | null {
  const n = m.nearest(x, z, 20, (e) => !e.u && !e.gone);
  if (!n || n.d > n.e.w / 2 + 3) return null;
  const { e } = n, spot = m.at(e, n.s), ends = [e.a, e.b].map((node) => ({ node, ...m.joints.get(node)! })).filter((j) => Math.hypot(j.x - spot.x, j.z - spot.z) < (j.n < 2 ? Math.max(6, slack) : Math.max(3, slack / 2))).sort((a, b) => Math.hypot(a.x - spot.x, a.z - spot.z) - Math.hypot(b.x - spot.x, b.z - spot.z))[0];
  return ends ? { e, at: [ends.x, ends.z], node: ends.node } : { e, at: [spot.x, spot.z] };
}
/** Une dos calles: si se tocan, con un cruce; si no, con un tramo nuevo entre las dos. */
export function link(a: Hook, b: Hook): Joint | Street | string {
  if (a.e.id === b.e.id) return "Elige un punto de otra calle";
  const joined = [a.e.a, a.e.b].filter((n) => n === b.e.a || n === b.e.b), far = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  if (joined.length && (a.node === b.node || far(a.at, b.at) < 5)) return "Esas dos calles ya están unidas ahí";
  const p = pointsOf(a.e), q = pointsOf(b.e);
  for (let i = 1; i < p.length; i++) for (let k = 1; k < q.length; k++) {
    const c = crossing(p[i - 1], p[i], q[k - 1], q[k]);
    if (!c) continue;
    const x: Pt = [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * c[0], p[i - 1][1] + (p[i][1] - p[i - 1][1]) * c[0]];
    if (far(x, a.at) >= 14 || far(x, b.at) >= 14) continue;
    return joined.length ? "Esas dos calles ya están unidas ahí" : { id: newId(), t: "union", x: cm(x[0]), z: cm(x[1]), r: 1.5 };
  }
  const gap = far(a.at, b.at);
  if (gap < 4.2) return { id: newId(), t: "union", x: cm((a.at[0] + b.at[0]) / 2), z: cm((a.at[1] + b.at[1]) / 2), r: cm(gap / 2 + 0.6) };
  const side = { bay: "no" as const, walk: 1.5 };
  return { id: newId(), t: "via", p: tidy([a.at, b.at]), w: Math.min(a.e.w, b.e.w), l: side, r: { ...side }, one: 0, n: a.e.n };
}
