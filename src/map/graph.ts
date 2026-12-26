import type { Edge } from "../world/data";
import type { Split } from "./edits";
import { lengthOf, project, slice, type Pt } from "./shapes";

/** Calles y cruces, en decímetros. */
export interface Graph { nodes: [number, number][]; edges: Edge[] }
export const pointsOf = (e: { p: number[] }, k = 1): Pt[] => Array.from({ length: e.p.length / 2 }, (_, i): Pt => [e.p[2 * i] / k, e.p[2 * i + 1] / k]);
export const roadKey = (e: { p: number[] }, k = 1) => `${Math.round(e.p[0] * k)},${Math.round(e.p[1] * k)};${Math.round(e.p[e.p.length - 2] * k)},${Math.round(e.p[e.p.length - 1] * k)};${e.p.length}`;
/** Lo mínimo que mide un trozo de calle. */
export const SHORTEST = 4;

/** Trozo de una calle del mapa partida: de cuál sale y dónde empieza en ella. */
export interface Part { key: string; from: number }
/** Trozos en que unos cortes, en metros desde el principio, dejan una calle. */
export function sever(e: { p: number[] }, cuts: number[]): { p: number[]; from: number; to: number }[] {
  const line = pointsOf(e, 10), whole = lengthOf(line), stops = [0, ...cuts.filter((s) => s >= SHORTEST && s <= whole - SHORTEST).sort((a, b) => a - b).filter((s, i, l) => !i || s - l[i - 1] >= SHORTEST), whole];
  return stops.slice(1).map((to, i) => ({ from: stops[i], to, p: slice(line, stops[i], to).flatMap(([x, z]) => [Math.round(x * 10), Math.round(z * 10)]) }));
}
/** Parte las calles del mapa por los cortes hechos a mano. Las enteras se quedan en su sitio de la lista, vacías, y los trozos van al final. */
export function divide(g: Graph, splits: Split[]): Graph & { parts: Map<string, Part> } {
  const parts = new Map<string, Part>();
  if (!splits.length) return { ...g, parts };
  const nodes = [...g.nodes], edges = [...g.edges], cuts = new Map<string, number[]>();
  for (const { key, s } of splits) { const l = cuts.get(key); if (l) l.push(s); else cuts.set(key, [s]); }
  g.edges.forEach((e, id) => {
    const at = cuts.get(roadKey(e)), list = at && sever(e, at);
    if (!list || list.length < 2) return;
    edges[id] = { ...e, gone: 1 };
    let a = e.a;
    list.forEach((s, i) => { const b = i < list.length - 1 ? nodes.push([s.p[s.p.length - 2], s.p[s.p.length - 1]]) - 1 : e.b, part = { ...e, a, b, p: s.p }; parts.set(roadKey(part), { key: roadKey(e), from: s.from }); edges.push(part); a = b; });
  });
  return { nodes, edges, parts };
}

/** Cambia un grafo sobre la marcha sin mover de su sitio lo que ya había en la lista. */
export class Weaver {
  constructor(readonly nodes: [number, number][], readonly edges: Edge[]) {}

  node(x: number, z: number) { return this.nodes.push([Math.round(x), Math.round(z)]) - 1; }
  /** Parte una calle en el tramo `i` y devuelve el cruce nuevo, o el que ya tenga a menos de tres metros. */
  cut(id: number, i: number, x: number, z: number) {
    const { nodes, edges } = this, e = edges[id], p = pointsOf(e), near = [e.a, e.b].find((n) => Math.hypot(nodes[n][0] - x, nodes[n][1] - z) < 30);
    if (near !== undefined) return near;
    const n = this.node(x, z), q: Pt = [nodes[n][0], nodes[n][1]];
    edges[id] = { ...e, gone: 1 };
    edges.push({ ...e, b: n, p: [...p.slice(0, i), q].flat() }, { ...e, a: n, p: [q, ...p.slice(i)].flat() });
    return n;
  }
  /** Deja una calle entre dos distancias, en metros. La punta que se recorta queda suelta. */
  trim(id: number, from: number, to: number) {
    const { edges } = this, e = { ...edges[id] }, line = pointsOf(e, 10), whole = lengthOf(line), p = slice(line, from, to).flat().map((v) => Math.round(v * 10));
    if (p.length < 4) { edges[id] = { ...e, gone: 1 }; return; }
    e.p = p;
    if (from > 0.01) e.a = this.node(p[0], p[1]);
    if (to < whole - 0.01) e.b = this.node(p[p.length - 2], p[p.length - 1]);
    edges[id] = e;
  }
  /** Junta en un cruce las calles que pasan a menos de `r` de un punto. */
  join(x: number, z: number, r: number) {
    const { nodes, edges } = this, met = new Set<number>();
    for (let id = 0, all = edges.length; id < all; id++) {
      const e = edges[id];
      if (e.gone || e.u) continue;
      let best = { d: r, i: 0, x: 0, z: 0 };
      const p = pointsOf(e);
      for (let i = 1; i < p.length; i++) { const q = project(x, z, p[i - 1], p[i]); if (q.d < best.d) best = { ...q, i }; }
      if (best.i) met.add(this.cut(id, best.i, best.x, best.z));
    }
    if (met.size < 2) return;
    // se queda donde esté el cruce con más calles
    const count = (n: number) => edges.filter((e) => !e.gone && (e.a === n || e.b === n)).length, [to] = [...met].sort((a, b) => count(b) - count(a)), at = nodes[to];
    edges.forEach((e, id) => {
      const a = e.a !== to && met.has(e.a), b = e.b !== to && met.has(e.b);
      if (e.gone || (!a && !b)) return;
      const next = { ...e, a: a ? to : e.a, b: b ? to : e.b, p: [...(a ? at : e.p.slice(0, 2)), ...e.p.slice(2, -2), ...(b ? at : e.p.slice(-2))] };
      edges[id] = next.a === next.b && lengthOf(pointsOf(next, 10)) < 8 ? { ...next, gone: 1 } : next;
    });
  }
}
