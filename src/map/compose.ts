import type { Edge, Surface, WorldInfo } from "../world/data";
import { StreetMap, type Street as Lane } from "../world/streets";
import { inSpace, lotPlan, rowPlan, spotIn, type Parking, type Space } from "./bays";
import { divide, pointsOf, roadKey, sever, Weaver, type Graph, type Part } from "./graph";
import { GROUNDS, type Bare, type Edits, type Facade, type Feature, type Joint, type Mark, type Ramp, type Road, type Split, type Sticker, type Street, type Wipe, type Zone } from "./edits";
import { relief } from "./ramps";
import { paving, type Paving, type Shift, type Stripe } from "./repave";
import { finish, layout, measure, slabOf, type Profile } from "./section";
import { adrift, Shifts } from "./shift";
import { along, boxOf, crossing, meet, lengthOf, oriented, project, simplify, sweptBy, triangles, within, type Box, type Pt } from "./shapes";

/** Elementos del mapa. Los generados llevan clave; los añadidos a mano, el identificador de su cambio. */
export interface Barrier { k: number; p: number[]; key: string; id?: string; /** Alto, si no es el de su tipo. */ h?: number }
export interface Plant { k: number; x: number; z: number; r: number; seed: number; key: string; id?: string }
export interface Thing { k: string; x: number; z: number; a: number; key: string; id?: string; /** Metros sobre el suelo, y cuántas veces su tamaño. */ y?: number; s?: number }
export interface Car { x: number; z: number; a: number; seed: number; key: string; id?: string }
export interface Scenery { fences: Barrier[]; trees: Plant[]; things: Thing[]; cars: Car[] }
/** El mapa ya con los cambios. */
export interface Composed extends Scenery {
  nodes: [number, number][]; edges: Edge[]; /** Las calles han cambiado respecto a la vez anterior. */ roads: string;
  ground: Paving[]; stripes: Stripe[]; shifts: { box: Box; move: Shift }[];
  /** Plazas de los aparcamientos hechos a mano, con el cambio del que salen. */ spaces: (Space & { id: string })[];
  /** Pegatinas, vados y pasos elevados. */ decals: (Sticker | Ramp)[];
  /** Edificios con otro aspecto, por su clave. */ dresses: Map<string, Facade>;
  /** Elementos quitados que ya no existen en el mapa: señal de que se ha vuelto a generar con otros datos. */ lost: number;
}

const DM = (v: number) => Math.round(v * 10);
export const keyOf = {
  fence: (k: number, p: number[]) => `m${k}:${p[0]},${p[1]},${p[p.length - 2]},${p[p.length - 1]},${p.length}`,
  tree: (x: number, z: number) => `a:${DM(x)},${DM(z)}`, thing: (k: string, x: number, z: number) => `o${k}:${DM(x)},${DM(z)}`, car: (x: number, z: number) => `c:${DM(x)},${DM(z)}`,
  road: roadKey,
};
const INK: Record<Mark, [number, number, number]> = { continua: [255, 255, 255], discontinua: [255, 255, 255], cebra: [255, 255, 255], amarilla: [226, 176, 44] };
const RAISED = 12;

/** Rumbo de algo que va con una calle girada: el que tuviera, más lo que gira el suelo bajo él. */
function veer(o: { x: number; z: number; a?: number }, to: Pt, how: Shift): { a?: number } {
  if (o.a === undefined) return {};
  const s = Math.sin(o.a), c = Math.cos(o.a), on = how(o.x + s, o.z + c), by = on ? Math.atan2(on[0] - to[0], on[1] - to[1]) - o.a : 0, turn = Math.atan2(Math.sin(by), Math.cos(by));
  return Math.abs(turn) > 0.02 && Math.abs(turn) < 0.75 ? { a: o.a + turn } : {};
}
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
  private shifts!: Shifts;
  /** Calles y cruces del mapa, con las que se han partido ya en trozos, y de dónde sale cada trozo. */
  private graph: Graph; private parts = new Map<string, Part>(); private splits = "[]";

  constructor(private info: WorldInfo, private base: Scenery, readonly streets: StreetMap, private floor: (x: number, z: number) => Surface, /** Planta de un edificio del mapa, cuando ya se ha cargado. */ private plot: (key: string) => Pt[][] | undefined) {
    this.graph = info;
    this.index();
  }
  private index() {
    this.lanes.clear();
    for (const e of this.streets.edges) if (!e.gone) this.lanes.set(keyOf.road(e, 10), e);
    this.shifts = new Shifts(this.streets, (key) => this.lanes.get(key));
  }
  /** Parte las calles por los cortes hechos a mano. A partir de ahí cada trozo es una calle más. */
  private part(splits: Split[]) {
    const id = JSON.stringify(splits.map((f) => [f.key, f.s]));
    if (id === this.splits) return;
    this.splits = id;
    const { parts, ...graph } = divide(this.info, splits);
    this.graph = graph; this.parts = parts; this.streets.load(graph.nodes, graph.edges); this.index(); this.forget();
  }
  /** Trozos en que queda una calle del mapa con esos cortes. */
  pieces(key: string, cuts: number[]) { const e = this.info.edges.find((o) => roadKey(o) === key); return e ? sever(e, cuts).map(({ p, from, to }) => ({ key: roadKey({ p }), from, to })) : []; }
  /** Quita los cambios hechos a trozos de calle que ya no existen. */
  prune(e: Edits): Edits {
    const splits = e.add.filter((f): f is Split => f.t === "corte"), { parts } = divide(this.info, splits), cut = new Set([...parts.values()].map((p) => p.key)), whole = new Set(this.info.edges.map((o) => roadKey(o)));
    const add = e.add.filter((f) => f.t !== "calle" || parts.has(f.key) || (whole.has(f.key) ? !cut.has(f.key) : !this.parts.has(f.key)));
    return add.length === e.add.length ? e : { ...e, add };
  }
  /** Calle del mapa de la que sale un trozo, y dónde empieza en ella. */
  source(key: string): Part { return this.parts.get(key) ?? { key, from: 0 }; }

  /** Olvida lo medido: el mapa original que hay debajo ha cambiado. */
  forget() { this.profiles.clear(); this.roadCache.clear(); }

  lane(key: string) { return this.lanes.get(key); }
  /** Medidas actuales de una calle del mapa. */
  profile(e: Lane) { let p = this.profiles.get(e); if (!p) this.profiles.set(e, (p = measure(this.streets, e, this.floor))); return p; }

  /** Metros que se aparta una calle, hacia su derecha, en cada punto de su perfil. */
  offsets(r: Road, roads: Road[]) { const e = this.lanes.get(r.key), { cum, line } = e ? this.profile(e) : { cum: [], line: [] }; return adrift(r) && e ? this.shifts.along(r, roads, cum) : line.map(() => 0); }
  /** Eje de una calle del mapa donde esté ahora, punto por punto de su perfil. */
  spine(r: Road, roads: Road[]): Pt[] { const m = this.profile(this.lanes.get(r.key)!), off = this.offsets(r, roads); return m.line.map(([x, z], i) => [x + m.right[i][0] * off[i], z + m.right[i][1] * off[i]]); }
  /** Lo que se ve de ese eje: de donde empieza la calle a donde termina. */
  axis(r: Road, roads: Road[]): Pt[] {
    const p = this.spine(r, roads), { cum } = this.profile(this.lanes.get(r.key)!), [head, tail] = r.ends ?? [0, 0], from = head, to = cum[cum.length - 1] - tail;
    if (!head && !tail) return p;
    const at = (s: number): Pt => { const i = Math.max(1, cum.findIndex((c) => c >= s)), t = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1); return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t]; };
    return [at(from), ...p.filter((_, i) => cum[i] > from + 0.01 && cum[i] < to - 0.01), at(to)];
  }

  compose(edits: Edits): Composed {
    const of = <K extends Feature["t"]>(t: K) => edits.add.filter((f): f is Extract<Feature, { t: K }> => f.t === t);
    this.part(of("corte"));
    const { base, info } = this, drop = new Set(edits.drop), found = new Set<string>();
    const left = <T extends { key: string }>(list: T[]) => (drop.size ? list.filter((o) => { if (!drop.has(o.key)) return true; found.add(o.key); return false; }) : [...list]);
    const out: Composed = { fences: left(base.fences), trees: left(base.trees), things: left(base.things), cars: left(base.cars), nodes: info.nodes, edges: info.edges, roads: "", ground: [], stripes: [], shifts: [], spaces: [], decals: [], dresses: new Map(), lost: 0 };
    out.lost = drop.size - found.size;
    const roads = of("calle"), lanes = of("via"), joints = of("union"), bare = of("plaza"), shut = bare.filter((f) => !f.car);
    /** ¿Puede haber una plaza ahí, o se ha quitado? */
    const open = shut.length ? (x: number, z: number) => !shut.some((s) => inSpace(s, x, z)) : undefined;
    if (roads.length || lanes.length || joints.length || this.parts.size) this.network(out, roads, lanes, joints);

    const barred = out.fences.filter((f) => f.k === RAISED), plans = [...roads, ...lanes].flatMap((r) => { const p = this.road(r, barred, shut, r.t === "calle" && adrift(r) ? this.offsets(r, roads) : undefined); return p ? [{ ...p, id: r.id }] : []; });
    let cars: Car[] = [];
    const park = (id: string, { cars: list, spaces }: { cars: Parking[]; spaces: Space[] }) => { list.forEach((c, i) => cars.push({ ...c, key: `${id}#${i}`, id })); for (const s of spaces) out.spaces.push({ ...s, id }); };
    const clear: Pt[][] = [];
    // las calles van debajo de lo que se pinta encima
    for (const p of plans) { out.ground.push(...p.ground); out.stripes.push(...p.stripes); park(p.id, p); }
    for (const f of edits.add) {
      if (f.t === "suelo" || f.t === "borrado") {
        const g = this.lay(f);
        out.ground.push(g);
        // lo que se puso antes debajo desaparece: las rayas siempre, y los coches si ya no es sitio para ellos
        const covered = (x: number, z: number) => x > g.box.x0 && x < g.box.x1 && z > g.box.z0 && z < g.box.z1 && g.pieces.some((p) => within(p, x, z)), soft = g.cls !== undefined && g.cls !== GROUNDS.asfalto.cls;
        if (!g.back) out.stripes = out.stripes.filter((s) => !covered((s.p[0][0] + s.p[2][0]) / 2, (s.p[0][1] + s.p[2][1]) / 2));
        if (soft) { cars = cars.filter((c) => !covered(c.x, c.z)); out.spaces = out.spaces.filter((c) => !covered(c.x, c.z)); clear.push(...(f.r ? g.pieces : [f.p])); }
      } else if (f.t === "edificio") {
        out.dresses.set(f.key, f);
        const plan = f.gone && this.plot(f.key);
        if (plan) out.ground.push(this.solar(f, plan));
      } else if (f.t === "plaza") { if (!f.car) out.ground.push(...this.vacate(f, shut)); }
      else if (f.t === "fila" || f.t === "recinto") {
        const plan = f.t === "fila" ? rowPlan(f, open) : lotPlan(f, open);
        out.ground.push(...plan.ground); out.stripes.push(...plan.stripes); park(f.id, plan);
        if (f.t === "fila") clear.push(...plan.ground.flatMap((g) => g.pieces)); else clear.push(f.p);
      } else if (f.t === "marca") out.stripes.push(...strokes(f.k, f.p));
      else if (f.t === "muro") out.fences.push({ k: f.k, p: f.p.flatMap(([x, z]) => [Math.round(x * 100) / 10, Math.round(z * 100) / 10]), key: f.id, id: f.id, ...(f.h ? { h: f.h } : {}) });
      else if (f.t === "arbol") out.trees.push({ k: f.k, x: f.x, z: f.z, r: f.r, seed: Math.round(f.x * 7 + f.z * 13), key: f.id, id: f.id });
      else if (f.t === "objeto") out.things.push({ k: f.k, x: f.x, z: f.z, a: f.a, key: f.id, id: f.id, ...(f.y ? { y: f.y } : {}), ...(f.s ? { s: f.s } : {}) });
      else if (f.t === "pegatina" || f.t === "rampa") out.decals.push(f);
    }
    // el relieve va el último: da igual con qué se pinte después
    for (const f of out.decals) if (f.t === "rampa") out.ground.push(this.ease(f));
    for (const plan of plans) {
      out.shifts.push({ box: plan.box, move: plan.parked });
      const inside = (o: { x: number; z: number }) => o.x > plan.box.x0 && o.x < plan.box.x1 && o.z > plan.box.z0 && o.z < plan.box.z1;
      const move = <T extends { x: number; z: number; id?: string }>(list: T[], how: Shift) => list.flatMap((o) => { if (o.id || !inside(o)) return [o]; const to = how(o.x, o.z); return to === undefined ? [o] : to ? [{ ...o, x: to[0], z: to[1], ...veer(o, to, how) }] : []; });
      out.things = move(out.things, plan.things); out.trees = move(out.trees, plan.things); out.cars = move(out.cars, plan.parked);
    }
    if (clear.length) { const zones = clear.map((p) => ({ p, b: boxOf(p) })); out.cars = out.cars.filter((c) => !zones.some(({ p, b }) => c.x > b.x0 && c.x < b.x1 && c.z > b.z0 && c.z < b.z1 && within(p, c.x, c.z))); }
    out.cars.push(...cars);
    if (bare.length) { const zones = bare.map((f) => ({ f, b: boxOf([[f.x, f.z]], Math.max(f.w, f.l)) })); out.cars = out.cars.filter((c) => !zones.some(({ f, b }) => c.x > b.x0 && c.x < b.x1 && c.z > b.z0 && c.z < b.z1 && inSpace(f, c.x, c.z))); }
    // un contenedor, un seto o un árbol puesto a mano sobre una fila de coches se queda con el hueco
    const solid = [...out.things, ...out.trees].filter((t) => t.id && t.k !== "bolardo" && !("y" in t && (t.y ?? 0) > 1.5));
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
      if (f.c) how.color = this.tinted(f.c);
      // el de las pistas pasa por el mismo tono que las de la ortofoto
      g = paving({ ...how, own: !!f.c && f.k !== "pista", variant: f.m ?? how.variant, pieces });
    }
    this.laid.set(f, g);
    return g;
  }
  private eased = new WeakMap<Ramp, Paving>();
  private ease(f: Ramp) { let g = this.eased.get(f); if (!g) this.eased.set(f, (g = relief(f))); return g; }
  private plots = new WeakMap<Feature, Paving>();
  /** Suelo que queda donde había un edificio. */
  private solar(f: Facade, [ring, ...courts]: Pt[][]): Paving {
    let g = this.plots.get(f);
    if (!g) this.plots.set(f, (g = paving({ ...finish(f.gone!, slabOf(this.streets.nearest(ring[0][0], ring[0][1], 60)?.e.n ?? "")), pieces: triangles(ring, courts) })));
    return g;
  }
  /** Borra las rayas de una plaza quitada que no sean también de otra y, si se pide, le cambia el suelo. */
  private vacate(f: Bare, all: Bare[]): Paving[] {
    const rect = (x: number, w: number): Pt[] => oriented([[x - w, -1], [x + w, -1], [x + w, 1], [x - w, 1]].map(([u, v]) => spotIn(f, u, v * (f.l / 2 + 0.25))));
    const pieces = [1, -1].filter((k) => { const [x, z] = spotIn(f, k * f.w, 0); return ((f.side ?? 0) & (k > 0 ? 1 : 2)) > 0 || all.some((o) => o !== f && inSpace(o, x, z)); }).map((k) => rect((k * f.w) / 2, 0.16));
    // lo que tenga pintado dentro se va siempre
    pieces.push(rect(0, Math.max(0.1, f.w / 2 - 0.2)));
    return [paving({ color: [0, 0, 0], variant: 0, pieces }), ...(f.k ? [paving({ ...finish(f.k, slabOf(this.streets.nearest(f.x, f.z, 60)?.e.n ?? "")), pieces: [oriented([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => spotIn(f, (u * f.w) / 2, (v * f.l) / 2)))] })] : [])];
  }
  private tinted(hex: string): [number, number, number] { const n = parseInt(hex.slice(1), 16) || 0; return [n >> 16, (n >> 8) & 255, n & 255]; }

  /** Sección de una calle cambiada o nueva. Se guarda: medir y rehacer cuesta, y en cada retoque solo cambia una. */
  private road(r: Road | Street, gates: Barrier[], shut: Bare[], off?: number[]) {
    const e = r.t === "calle" ? this.lanes.get(r.key) : this.fresh(r);
    if (!e || e.u) return null;
    const zone = boxOf(pointsOf(e), 16), bare = shut.filter((f) => f.x > zone.x0 && f.x < zone.x1 && f.z > zone.z0 && f.z < zone.z1);
    const id = JSON.stringify([r, bare]) + (off ? off.map((v) => v.toFixed(2)).join() : ""), old = this.roadCache.get(id);
    if (old) return old;
    const doors = gates.flatMap((g) => { const m: Pt = [(g.p[0] + g.p[g.p.length - 2]) / 20, (g.p[1] + g.p[g.p.length - 1]) / 20]; return meet({ x0: m[0], z0: m[1], x1: m[0], z1: m[1] }, zone) ? [m] : []; });
    const plan = layout(this.streets, e, { w: r.w ?? e.w, l: r.l, r: r.r, ...(r.t === "calle" ? { gone: r.gone, ends: r.ends, rest: r.rest, carry: r.carry, off, turned: !!r.turn } : {}) }, r.t === "calle" ? this.profile(e) : null, (x, z) => doors.some((g) => Math.hypot(g[0] - x, g[1] - z) < 5.5) || bare.some((s) => inSpace(s, x, z)));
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
  private network(out: Composed, roads: Road[], lanes: Street[], joints: Joint[]) {
    const nodes = this.graph.nodes.map((n): [number, number] => [n[0], n[1]]), edges = [...this.graph.edges], web = new Weaver(nodes, edges);
    out.roads = JSON.stringify([this.splits, roads, lanes, joints]);
    const moved = this.shifts.nodes(roads);
    for (const [n, [x, z]] of moved) nodes[n] = [Math.round(nodes[n][0] + x * 10), Math.round(nodes[n][1] + z * 10)];
    // las calles que llegan a un cruce movido van a buscarlo
    if (moved.size) edges.forEach((e, id) => { if (moved.has(e.a) || moved.has(e.b)) edges[id] = { ...e, p: [...(moved.has(e.a) ? nodes[e.a] : e.p.slice(0, 2)), ...e.p.slice(2, -2), ...(moved.has(e.b) ? nodes[e.b] : e.p.slice(-2))] }; });
    for (const r of roads) {
      const id = this.lanes.get(r.key)?.id;
      if (id === undefined) { out.lost++; continue; }
      let e = { ...edges[id] };
      if (adrift(r) && !r.gone) e.p = [...e.p.slice(0, 2), ...simplify(this.spine(r, roads), 0.05).slice(1, -1).flat().map((v) => Math.round(v * 10)), ...e.p.slice(-2)];
      if (r.ends && !r.gone) { edges[id] = e; web.trim(id, r.ends[0], lengthOf(pointsOf(e, 10)) - r.ends[1]); e = edges[id]; }
      if (r.w) e.w = r.w;
      if (r.r?.bay || r.l?.bay) e.k = 1;
      if (r.one !== undefined) { e.o = Math.abs(r.one); if (r.one < 0) { [e.a, e.b] = [e.b, e.a]; e.p = pointsOf(e).reverse().flat(); } e.l = r.one ? 1 : Math.max(2, e.l); }
      if (r.gone) e.gone = 1;
      edges[id] = e;
    }
    for (const r of lanes) {
      const line = r.p.map(([x, z]): Pt => [x * 10, z * 10]), stops: { s: number; i: number; n: number; q: Pt }[] = [];
      // las puntas se enganchan al cruce o a la calle que tengan al lado
      for (const k of [0, line.length - 1]) {
        const [x, z] = line[k], join = nodes.findIndex((n, id) => Math.hypot(n[0] - x, n[1] - z) < 40 && edges.some((e) => !e.gone && (e.a === id || e.b === id)));
        let n = join;
        if (n < 0) {
          let best = { d: Infinity, id: 0, i: 0, x: 0, z: 0 };
          edges.forEach((e, id) => { if (e.gone || e.u) return; const p = pointsOf(e); for (let i = 1; i < p.length; i++) { const q = project(x, z, p[i - 1], p[i]); if (q.d < e.w * 5 + 20 && q.d < best.d) best = { d: q.d, id, i, x: q.x, z: q.z }; } });
          n = best.d < Infinity ? web.cut(best.id, best.i, best.x, best.z) : web.node(x, z);
        }
        line[k] = [nodes[n][0], nodes[n][1]];
        stops.push({ s: k ? 1e9 : -1, i: k || 1, n, q: line[k] });
      }
      // y en cada calle que atraviesa se hace un cruce
      for (let i = 1; i < line.length; i++) for (let id = 0; id < edges.length; id++) {
        const e = edges[id];
        if (e.gone || e.u) continue;
        const p = pointsOf(e);
        for (let j = 1; j < p.length; j++) {
          const c = crossing(line[i - 1], line[i], p[j - 1], p[j]);
          if (!c) continue;
          const q: Pt = [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * c[0], line[i - 1][1] + (line[i][1] - line[i - 1][1]) * c[0]];
          if (stops.some((s) => Math.hypot(s.q[0] - q[0], s.q[1] - q[1]) < 60)) continue;
          const n = web.cut(id, j, ...q);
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
    for (const j of joints) web.join(j.x * 10, j.z * 10, j.r * 10);
    out.nodes = nodes;
    out.edges = edges;
  }
}
