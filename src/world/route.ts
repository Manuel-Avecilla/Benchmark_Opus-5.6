import type { Street, StreetMap } from "./streets";

export type Turn = "left" | "right" | "round" | "back";
/** Maniobra: a cuántos metros del inicio, hacia dónde y por qué calle se sigue. `exit`, salida de la rotonda. */
export interface Step { at: number; turn: Turn; street: string; exit?: number }
/** Recorrido por las calles: puntos x, z y metros acumulados en cada uno. */
export interface Route { p: number[]; cum: number[]; len: number; steps: Step[] }
interface Leg { e: Street; dir: 1 | -1; s0: number; s1: number }

/** Rotondas: aristas de sentido único que vuelven a su principio en pocos metros. */
const rings = new WeakMap<Street[], Set<number>>();
function ringsOf(m: StreetMap) {
  let set = rings.get(m.edges);
  if (set) return set;
  rings.set(m.edges, (set = new Set()));
  for (const e of m.edges) {
    if (e.gone || !e.o || e.len > 160 || set.has(e.id)) continue;
    // el camino más corto de vuelta, solo por sentidos únicos
    const best = new Map([[e.b, e.len]]), from = new Map<number, Street>(), todo = [e.b];
    while (todo.length) {
      todo.sort((a, b) => best.get(b)! - best.get(a)!);
      const n = todo.pop()!;
      if (n === e.a) break;
      for (const id of m.out[n]) { const q = m.edges[id], d = best.get(n)! + q.len; if (!q.o || d > 240 || d >= (best.get(q.b) ?? Infinity)) continue; best.set(q.b, d); from.set(q.b, q); todo.push(q.b); }
    }
    if (!best.has(e.a)) continue;
    const loop = [e]; for (let n = e.a; n !== e.b;) { const q = from.get(n)!; loop.unshift(q); n = q.a; }
    // redonda: el área, frente al perímetro, se parece a la de un círculo
    let area = 0, len = 0;
    for (const q of loop) { len += q.len; for (let i = 0; i + 3 < q.p.length; i += 2) area += q.p[i] * q.p[i + 3] - q.p[i + 2] * q.p[i + 1]; }
    if ((4 * Math.PI * Math.abs(area / 2)) / (len * len) > 0.7) for (const q of loop) set.add(q.id);
  }
  return set;
}

/** Camino más corto entre dos puntos. Al volante respeta los sentidos y evita empezar dando la vuelta; a pie, no. */
export function findRoute(m: StreetMap, from: { x: number; z: number; heading: number }, to: { x: number; z: number }, driving: boolean): Route | null {
  const calm = (e: Street) => !/motorway|trunk/.test(e.c);
  const snap = (x: number, z: number, ok: (e: Street) => boolean) => m.nearest(x, z, 60, ok) ?? m.nearest(x, z, 200, ok) ?? m.nearest(x, z, 500, ok);
  const a = snap(from.x, from.z, driving ? () => true : calm), b = snap(to.x, to.z, calm);
  if (!a || !b) return null;
  return search(m, a, b, from, driving) ?? (driving ? search(m, a, b, from, false) : null);
}

function search(m: StreetMap, a: { e: Street; s: number }, b: { e: Street; s: number }, from: { heading: number }, driving: boolean): Route | null {
  const can = (e: Street, dir: number) => dir > 0 || !driving || !e.o;
  const cost = new Map<number, number>(), via = new Map<number, { leg: Leg; from: number } | null>(), done = new Set<number>(), heap: [number, number][] = [];
  const push = (v: [number, number]) => { let i = heap.push(v) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; for (let i = 0; ;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[i], heap[c]] = [heap[c], heap[i]]; i = c; } } return top; };
  // END es la llegada, que no es un cruce
  const END = -1, first = new Map<number, Leg>();
  const relax = (n: number, d: number, leg: Leg, prev: number) => { if (d >= (cost.get(n) ?? Infinity)) return; cost.set(n, d); if (prev === -2) { via.set(n, null); first.set(n, leg); } else { via.set(n, { leg, from: prev }); first.delete(n); } push([d, n]); };
  for (const dir of [1, -1] as const) {
    if (!can(a.e, dir)) continue;
    const h = m.at(a.e, a.s).a + (dir < 0 ? Math.PI : 0), turn = driving && Math.cos(h - from.heading) < -0.2 ? 90 : 0, end = dir > 0 ? a.e.len : 0;
    if (a.e === b.e && (b.s - a.s) * dir >= 0) relax(END, turn + Math.abs(b.s - a.s), { e: a.e, dir, s0: a.s, s1: b.s }, -2);
    relax(dir > 0 ? a.e.b : a.e.a, turn + Math.abs(end - a.s), { e: a.e, dir, s0: a.s, s1: end }, -2);
  }
  // a pie también se recorren al revés las de sentido único
  const into = driving ? null : reverse(m);
  while (heap.length) {
    const [d, n] = pop();
    if (n === END) break;
    if (done.has(n)) continue;
    done.add(n);
    const last = first.get(n)?.e ?? via.get(n)?.leg.e;
    for (const id of into ? new Set([...m.out[n], ...into[n]]) : m.out[n]) {
      const e = m.edges[id];
      for (const dir of [1, -1] as const) {
        if ((dir > 0 ? e.a : e.b) !== n || !can(e, dir) || (e === last && driving)) continue;
        const k = e.c === "service" ? 1.4 : 1, s0 = dir > 0 ? 0 : e.len;
        if (e === b.e) relax(END, d + Math.abs(b.s - s0) * k, { e, dir, s0, s1: b.s }, n);
        relax(dir > 0 ? e.b : e.a, d + e.len * k, { e, dir, s0, s1: e.len - s0 }, n);
      }
    }
  }
  if (!cost.has(END)) return null;
  const legs: Leg[] = [];
  for (let n = END; ;) { const v = via.get(n); if (!v) { legs.unshift(first.get(n)!); break; } legs.unshift(v.leg); n = v.from; }
  return build(m, legs);
}

const reversed = new WeakMap<Street[], number[][]>();
function reverse(m: StreetMap) {
  let r = reversed.get(m.edges);
  if (!r) { reversed.set(m.edges, (r = m.out.map(() => []))); for (const e of m.edges) if (e.o && e.len >= 0.5 && !e.gone) r[e.b].push(e.id); }
  return r;
}

function build(m: StreetMap, legs: Leg[]): Route {
  const p: number[] = [], cum: number[] = [], steps: Step[] = [], ring = ringsOf(m);
  const add = (x: number, z: number) => { const n = p.length, d = n ? Math.hypot(x - p[n - 2], z - p[n - 1]) : 0; if (n && d < 0.05) return; p.push(x, z); cum.push((cum[cum.length - 1] ?? 0) + d); };
  let round: Step | null = null;
  legs.forEach((g, i) => {
    const { e, dir, s0, s1 } = g, start = m.at(e, s0), prev = legs[i - 1];
    add(start.x, start.z);
    if (prev) {
      const at = cum[cum.length - 1], inside = ring.has(e.id), node = dir > 0 ? e.a : e.b, name = e.n || legs.slice(i).find((l) => l.e.n)?.e.n || "";
      if (inside && !ring.has(prev.e.id)) steps.push((round = { at, turn: "round", street: "", exit: 0 }));
      else if (round) {
        // cada calle que sale de la rotonda cuenta como salida
        if (m.out[node].some((id) => !ring.has(id) && !(m.edges[id].o && m.edges[id].b === node))) round.exit!++;
        if (!inside) { round.street = name; round = null; }
      } else {
        const way = (l: Leg, s: number) => m.at(l.e, Math.min(l.e.len, Math.max(0, s))).a + (l.dir < 0 ? Math.PI : 0), t = way(g, s0 + dir * 6) - way(prev, prev.s1 - prev.dir * 6), a = Math.atan2(Math.sin(t), Math.cos(t));
        if (Math.abs(a) > 2.7) steps.push({ at, turn: "back", street: name });
        else if (Math.abs(a) > 0.6 && m.out[node].length > 1) steps.push({ at, turn: a > 0 ? "left" : "right", street: name });
      }
    }
    for (let k = dir > 0 ? 0 : e.cum.length - 1; k >= 0 && k < e.cum.length; k += dir) if ((e.cum[k] - s0) * dir > 0 && (s1 - e.cum[k]) * dir > 0) add(e.p[2 * k], e.p[2 * k + 1]);
    const end = m.at(e, s1); add(end.x, end.z);
  });
  return { p, cum, len: cum[cum.length - 1] ?? 0, steps };
}
