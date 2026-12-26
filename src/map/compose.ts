import type { Edge, Surface, WorldInfo } from "../world/data";
import { StreetMap, type Street as Lane } from "../world/streets";
import { lotPlan, rowPlan, type Parking } from "./bays";
import { GROUNDS, type Edits, type Facade, type Feature, type Mark, type Road, type Street, type Wipe, type Zone } from "./edits";
import { paving, type Paving, type Shift, type Stripe } from "./repave";
import { finish, layout, measure, slabOf, type Profile } from "./section";
import { Shifts } from "./shift";
import { along, boxOf, crossing, meet, project, simplify, sweptBy, triangles, within, type Box, type Pt } from "./shapes";

/** Elementos del mapa. Los generados llevan clave; los añadidos a mano, el identificador de su cambio. */
export interface Barrier { k: number; p: number[]; key: string; id?: string }
export interface Plant { k: number; x: number; z: number; r: number; seed: number; key: string; id?: string }
export interface Thing { k: string; x: number; z: number; a: number; key: string; id?: string }
export interface Car { x: number; z: number; a: number; seed: number; key: string; id?: string }
export interface Scenery { fences: Barrier[]; trees: Plant[]; things: Thing[]; cars: Car[] }
/** El mapa ya con los cambios. */
export interface Composed extends Scenery {
  nodes: [number, number][]; edges: Edge[]; /** Las calles han cambiado respecto a la vez anterior. */ roads: string;
  ground: Paving[]; stripes: Stripe[]; shifts: { box: Box; move: Shift }[];
  /** Edificios con otro aspecto, por su clave. */ dresses: Map<string, Facade>;
  /** Elementos quitados que ya no existen en el mapa: señal de que se ha vuelto a generar con otros datos. */ lost: number;
}

const DM = (v: number) => Math.round(v * 10);
export const keyOf = {
  fence: (k: number, p: number[]) => `m${k}:${p[0]},${p[1]},${p[p.length - 2]},${p[p.length - 1]},${p.length}`,
  tree: (x: number, z: number) => `a:${DM(x)},${DM(z)}`, thing: (k: string, x: number, z: number) => `o${k}:${DM(x)},${DM(z)}`, car: (x: number, z: number) => `c:${DM(x)},${DM(z)}`,
  road: (e: { p: number[] }, k = 1) => `${Math.round(e.p[0] * k)},${Math.round(e.p[1] * k)};${Math.round(e.p[e.p.length - 2] * k)},${Math.round(e.p[e.p.length - 1] * k)};${e.p.length}`,
};
const INK: Record<Mark, [number, number, number]> = { continua: [255, 255, 255], discontinua: [255, 255, 255], cebra: [255, 255, 255], amarilla: [226, 176, 44] };
const RAISED = 12;

/** Rayas de una marca vial. */
function strokes(k: Mark, p: Pt[]): Stripe[] {
  const c = INK[k], bar = (q: { x: number; z: number; dx: number; dz: number }, l: number, w: number): Stripe => ({ c, p: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]): Pt => [q.x + q.dx * i * l - q.dz * j * w, q.z + q.dz * i * l + q.dx * j * w]) });
  // el paso se marca de bordillo a bordillo y las franjas van en el sentido de la marcha
  if (k === "cebra") return along(p, 1).map((q) => bar(q, 0.25, 1.7));
  if (k === "discontinua") return along(p, 6, 1.6).map((q) => bar(q, 1.1, 0.07));
  return along(p, 1.5, 0.75).map((q) => bar(q, 0.76, 0.07));
}

/**
 * Aplica los cambios sobre el mapa generado. No modifica lo que recibe, y lo que no cambia se devuelve tal cual: así quien
 * dibuja sabe qué zonas tiene que rehacer.
 */
export class Composer {
  private lanes = new Map<string, Lane>();
  private profiles = new Map<Lane, Profile>();
  private roadCache = new Map<string, ReturnType<typeof layout>>();
  private shifts: Shifts;

  constructor(private info: WorldInfo, private base: Scenery, readonly streets: StreetMap, private floor: (x: number, z: number) => Surface) {
    for (const e of streets.edges) this.lanes.set(keyOf.road(e, 10), e);
    this.shifts = new Shifts(streets, (key) => this.lanes.get(key));
  }

  /** Olvida lo medido: el mapa original que hay debajo ha cambiado. */
  forget() { this.profiles.clear(); this.roadCache.clear(); }

  lane(key: string) { return this.lanes.get(key); }
  /** Medidas actuales de una calle del mapa. */
  profile(e: Lane) { let p = this.profiles.get(e); if (!p) this.profiles.set(e, (p = measure(this.streets, e, this.floor))); return p; }

  /** Metros que se aparta una calle, hacia su derecha, en cada punto de su perfil. */
  offsets(r: Road, roads: Road[]) { const e = this.lanes.get(r.key), { cum, line } = e ? this.profile(e) : { cum: [], line: [] }; return r.shift && e ? this.shifts.along(r, roads, cum) : line.map(() => 0); }
  /** Eje de una calle del mapa, donde esté ahora. */
  axis(r: Road, roads: Road[]): Pt[] { const m = this.profile(this.lanes.get(r.key)!), off = this.offsets(r, roads); return m.line.map(([x, z], i) => [x + m.right[i][0] * off[i], z + m.right[i][1] * off[i]]); }

  compose(edits: Edits): Composed {
    const { base, info } = this, drop = new Set(edits.drop), found = new Set<string>();
    const left = <T extends { key: string }>(list: T[]) => (drop.size ? list.filter((o) => { if (!drop.has(o.key)) return true; found.add(o.key); return false; }) : [...list]);
    const out: Composed = { fences: left(base.fences), trees: left(base.trees), things: left(base.things), cars: left(base.cars), nodes: info.nodes, edges: info.edges, roads: "", ground: [], stripes: [], shifts: [], dresses: new Map(), lost: 0 };
    out.lost = drop.size - found.size;
    const of = <K extends Feature["t"]>(t: K) => edits.add.filter((f): f is Extract<Feature, { t: K }> => f.t === t);
    const roads = of("calle"), lanes = of("via");
    if (roads.length || lanes.length) this.network(out, roads, lanes);

    const barred = out.fences.filter((f) => f.k === RAISED), plans = [...roads, ...lanes].flatMap((r) => { const p = this.road(r, barred, r.t === "calle" && r.shift ? this.offsets(r, roads) : undefined); return p ? [{ ...p, id: r.id }] : []; });
    let cars: Car[] = [];
    const park = (id: string, list: Parking[]) => list.forEach((c, i) => cars.push({ ...c, key: `${id}#${i}`, id }));
    const clear: Pt[][] = [];
    // las calles van debajo de lo que se pinta encima
    for (const p of plans) { out.ground.push(...p.ground); out.stripes.push(...p.stripes); park(p.id, p.cars); }
    for (const f of edits.add) {
      if (f.t === "suelo" || f.t === "borrado") {
        const g = this.lay(f);
        out.ground.push(g);
        // lo que se puso antes debajo desaparece: las rayas siempre, y los coches si ya no es sitio para ellos
        const covered = (x: number, z: number) => x > g.box.x0 && x < g.box.x1 && z > g.box.z0 && z < g.box.z1 && g.pieces.some((p) => within(p, x, z)), soft = g.cls !== undefined && g.cls !== GROUNDS.asfalto.cls;
        if (!g.back) out.stripes = out.stripes.filter((s) => !covered((s.p[0][0] + s.p[2][0]) / 2, (s.p[0][1] + s.p[2][1]) / 2));
        if (soft) { cars = cars.filter((c) => !covered(c.x, c.z)); clear.push(...(f.r ? g.pieces : [f.p])); }
      } else if (f.t === "edificio") out.dresses.set(f.key, f);
      else if (f.t === "fila" || f.t === "recinto") {
        const plan = f.t === "fila" ? rowPlan(f) : lotPlan(f);
        out.ground.push(...plan.ground); out.stripes.push(...plan.stripes); park(f.id, plan.cars);
        if (f.t === "fila") clear.push(...plan.ground.flatMap((g) => g.pieces)); else clear.push(f.p);
      } else if (f.t === "marca") out.stripes.push(...strokes(f.k, f.p));
      else if (f.t === "muro") out.fences.push({ k: f.k, p: f.p.flatMap(([x, z]) => [Math.round(x * 100) / 10, Math.round(z * 100) / 10]), key: f.id, id: f.id });
      else if (f.t === "arbol") out.trees.push({ k: f.k, x: f.x, z: f.z, r: f.r, seed: Math.round(f.x * 7 + f.z * 13), key: f.id, id: f.id });
      else if (f.t === "objeto") out.things.push({ k: f.k, x: f.x, z: f.z, a: f.a, key: f.id, id: f.id });
    }
    for (const plan of plans) {
      out.shifts.push({ box: plan.box, move: plan.parked });
      const inside = (o: { x: number; z: number }) => o.x > plan.box.x0 && o.x < plan.box.x1 && o.z > plan.box.z0 && o.z < plan.box.z1;
      const move = <T extends { x: number; z: number; id?: string }>(list: T[], how: Shift) => list.flatMap((o) => { if (o.id || !inside(o)) return [o]; const to = how(o.x, o.z); return to === undefined ? [o] : to ? [{ ...o, x: to[0], z: to[1] }] : []; });
      out.things = move(out.things, plan.things); out.trees = move(out.trees, plan.things); out.cars = move(out.cars, plan.parked);
    }
    if (clear.length) { const zones = clear.map((p) => ({ p, b: boxOf(p) })); out.cars = out.cars.filter((c) => !zones.some(({ p, b }) => c.x > b.x0 && c.x < b.x1 && c.z > b.z0 && c.z < b.z1 && within(p, c.x, c.z))); }
    out.cars.push(...cars);
    // un contenedor, un seto o un árbol puesto a mano sobre una fila de coches se queda con el hueco
    const solid = [...out.things, ...out.trees].filter((t) => t.id && t.k !== "bolardo");
    if (solid.length) out.cars = out.cars.filter((c) => !solid.some((t) => { const dx = t.x - c.x, dz = t.z - c.z; if (Math.abs(dx) > 4 || Math.abs(dz) > 4) return false; const s = Math.sin(c.a), k = Math.cos(c.a); return Math.abs(dx * s + dz * k) < 2.9 && Math.abs(dx * k - dz * s) < 1.7; }));
    return out;
  }

  private laid = new WeakMap<Feature, Paving>();
  /** Firme de una zona o de una pincelada. Los cambios no se modifican nunca, así que cada uno se calcula una vez. */
  private lay(f: Zone | Wipe): Paving {
    let g = this.laid.get(f);
    if (g) return g;
    const pieces = f.r ? sweptBy(f.p, f.r, f.t === "suelo" ? f.a : undefined) : triangles(f.p);
    if (f.t === "borrado" || f.k === "original") g = paving({ color: [0, 0, 0], variant: 0, back: f.t === "suelo", pieces });
    else {
      const how = finish(f.k, slabOf(this.streets.nearest(f.p[0][0], f.p[0][1], 60)?.e.n ?? ""));
      if (f.k === "pista" && f.c) how.color = this.tinted(f.c);
      g = paving({ ...how, variant: f.m ?? how.variant, pieces });
    }
    this.laid.set(f, g);
    return g;
  }
  private tinted(hex: string): [number, number, number] { const n = parseInt(hex.slice(1), 16) || 0; return [n >> 16, (n >> 8) & 255, n & 255]; }

  /** Sección de una calle cambiada o nueva. Se guarda: medir y rehacer cuesta, y en cada retoque solo cambia una. */
  private road(r: Road | Street, gates: Barrier[], off?: number[]) {
    const id = JSON.stringify(r) + (off ? off.map((v) => v.toFixed(2)).join() : ""), old = this.roadCache.get(id);
    if (old) return old;
    const e = r.t === "calle" ? this.lanes.get(r.key) : this.fresh(r);
    if (!e || e.u) return null;
    const zone = boxOf(Array.from({ length: e.p.length / 2 }, (_, i): Pt => [e.p[2 * i], e.p[2 * i + 1]]), 16);
    const doors = gates.flatMap((g) => { const m: Pt = [(g.p[0] + g.p[g.p.length - 2]) / 20, (g.p[1] + g.p[g.p.length - 1]) / 20]; return meet({ x0: m[0], z0: m[1], x1: m[0], z1: m[1] }, zone) ? [m] : []; });
    const plan = layout(this.streets, e, { w: r.w ?? e.w, l: r.l, r: r.r, ...(r.t === "calle" ? { gone: r.gone, carry: r.carry, off } : {}) }, r.t === "calle" ? this.profile(e) : null, (x, z) => doors.some((g) => Math.hypot(g[0] - x, g[1] - z) < 5.5));
    if (this.roadCache.size > 400) this.roadCache.clear();
    this.roadCache.set(id, plan);
    return plan;
  }
  /** Una calle nueva con la forma de las del grafo, para medir y dibujar con lo mismo. */
  fresh(r: Street): Lane {
    const p = r.p.flat(), cum = [0];
    for (let i = 2; i < p.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]));
    return { a: -1, b: -1, p, w: r.w, o: Math.abs(r.one), c: "residential", n: r.n, l: r.one ? 1 : 2, u: 0, cum, len: cum[cum.length - 1], id: -1 };
  }

  /** Grafo de tráfico con las calles cambiadas, quitadas y nuevas. Las posiciones de la lista no se mueven: una calle quitada se queda vacía. */
  private network(out: Composed, roads: Road[], lanes: Street[]) {
    const nodes = this.info.nodes.map((n): [number, number] => [n[0], n[1]]), edges = [...this.info.edges];
    out.roads = JSON.stringify([roads, lanes]);
    const moved = this.shifts.nodes(roads);
    for (const [n, [x, z]] of moved) nodes[n] = [Math.round(nodes[n][0] + x * 10), Math.round(nodes[n][1] + z * 10)];
    // las calles que llegan a un cruce movido van a buscarlo
    if (moved.size) edges.forEach((e, id) => { if (moved.has(e.a) || moved.has(e.b)) edges[id] = { ...e, p: [...(moved.has(e.a) ? nodes[e.a] : e.p.slice(0, 2)), ...e.p.slice(2, -2), ...(moved.has(e.b) ? nodes[e.b] : e.p.slice(-2))] }; });
    for (const r of roads) {
      const id = this.lanes.get(r.key)?.id;
      if (id === undefined) { out.lost++; continue; }
      const e = { ...edges[id] };
      if (r.shift && !r.gone) e.p = [...e.p.slice(0, 2), ...simplify(this.axis(r, roads), 0.05).slice(1, -1).flat().map((v) => Math.round(v * 10)), ...e.p.slice(-2)];
      if (r.w) e.w = r.w;
      if (r.r?.bay || r.l?.bay) e.k = 1;
      if (r.one !== undefined) { e.o = Math.abs(r.one); if (r.one < 0) { [e.a, e.b] = [e.b, e.a]; e.p = Array.from({ length: e.p.length / 2 }, (_, i) => e.p.slice(e.p.length - 2 * i - 2, e.p.length - 2 * i)).flat(); } e.l = r.one ? 1 : Math.max(2, e.l); }
      if (r.gone) e.gone = 1;
      edges[id] = e;
    }
    const pts = (e: Edge): Pt[] => Array.from({ length: e.p.length / 2 }, (_, i): Pt => [e.p[2 * i], e.p[2 * i + 1]]);
    const node = (x: number, z: number) => nodes.push([Math.round(x), Math.round(z)]) - 1;
    /** Parte una calle en el tramo `i`, y devuelve el cruce nuevo. La primera mitad conserva su sitio en la lista si se pide. */
    const cut = (id: number, i: number, x: number, z: number) => {
      const e = edges[id], p = pts(e), near = [e.a, e.b].find((n) => Math.hypot(nodes[n][0] - x, nodes[n][1] - z) < 30);
      if (near !== undefined) return near;
      const n = node(x, z), q: Pt = [nodes[n][0], nodes[n][1]];
      edges[id] = { ...e, gone: 1 };
      edges.push({ ...e, b: n, p: [...p.slice(0, i), q].flat() }, { ...e, a: n, p: [q, ...p.slice(i)].flat() });
      return n;
    };
    for (const r of lanes) {
      const line = r.p.map(([x, z]): Pt => [x * 10, z * 10]), stops: { s: number; i: number; n: number; q: Pt }[] = [];
      // las puntas se enganchan al cruce o a la calle que tengan al lado
      for (const k of [0, line.length - 1]) {
        const [x, z] = line[k], join = nodes.findIndex((n, id) => Math.hypot(n[0] - x, n[1] - z) < 40 && edges.some((e) => !e.gone && (e.a === id || e.b === id)));
        let n = join;
        if (n < 0) {
          let best = { d: Infinity, id: 0, i: 0, x: 0, z: 0 };
          edges.forEach((e, id) => { if (e.gone || e.u) return; const p = pts(e); for (let i = 1; i < p.length; i++) { const q = project(x, z, p[i - 1], p[i]); if (q.d < e.w * 5 + 20 && q.d < best.d) best = { d: q.d, id, i, x: q.x, z: q.z }; } });
          n = best.d < Infinity ? cut(best.id, best.i, best.x, best.z) : node(x, z);
        }
        line[k] = [nodes[n][0], nodes[n][1]];
        stops.push({ s: k ? 1e9 : -1, i: k || 1, n, q: line[k] });
      }
      // y en cada calle que atraviesa se hace un cruce
      for (let i = 1; i < line.length; i++) for (let id = 0; id < edges.length; id++) {
        const e = edges[id];
        if (e.gone || e.u) continue;
        const p = pts(e);
        for (let j = 1; j < p.length; j++) {
          const c = crossing(line[i - 1], line[i], p[j - 1], p[j]);
          if (!c) continue;
          const q: Pt = [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * c[0], line[i - 1][1] + (line[i][1] - line[i - 1][1]) * c[0]];
          if (stops.some((s) => Math.hypot(s.q[0] - q[0], s.q[1] - q[1]) < 60)) continue;
          const n = cut(id, j, ...q);
          stops.push({ s: i - 1 + c[0], i, n, q: [nodes[n][0], nodes[n][1]] });
          break;
        }
      }
      stops.sort((a, b) => a.s - b.s);
      for (let k = 1; k < stops.length; k++) {
        const a = stops[k - 1], b = stops[k];
        if (a.n === b.n) continue;
        const mid = line.filter((_, i) => i > a.s && i < b.s && i > 0 && i < line.length - 1), p = [a.q, ...mid, b.q], turn = r.one < 0;
        edges.push({ a: turn ? b.n : a.n, b: turn ? a.n : b.n, p: (turn ? [...p].reverse() : p).flat(), w: r.w, o: Math.abs(r.one), c: "residential", n: r.n, l: r.one ? 1 : 2, u: 0, k: r.l.bay || r.r.bay ? 1 : undefined });
      }
    }
    out.nodes = nodes;
    out.edges = edges;
  }
}
