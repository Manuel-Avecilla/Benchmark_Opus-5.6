import { keep, newId, parse, type Edits, type Feature } from "../map/edits";
import { figureKind, type Figure } from "../map/figures";
import { BAYS } from "../map/bays";
import { along, boxOf, lengthOf, meet, mitres, outside, simplify, slice, sweptBy, within, type Pt } from "../map/shapes";
import type { Barrier, Car, Composer } from "../map/compose";
import { vacate } from "./parking";
import type { World } from "../world/world";
import type { StreetMap, Street as Lane } from "../world/streets";
import { outlineOf } from "../map/ramps";
import { points } from "../map/section";
import { linePoints } from "./pick";

const MAX = 200;
export const cm = (v: number) => Math.round(v * 100) / 100;
export const tidy = (p: Pt[]): Pt[] => p.map(([x, z]) => [cm(x), cm(z)]);

/** Los cambios y su historia. Cada versión es un objeto nuevo: deshacer es volver a la anterior. */
export class Doc {
  private past: Edits[] = []; private future: Edits[] = [];
  /** El navegador no ha podido guardar el borrador. */
  full = false;
  onChange: () => void = () => {};

  constructor(public now: Edits, readonly project: Edits) {}

  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
  get count() { return this.now.drop.length + this.now.add.length + (this.now.figures?.length ?? 0); }
  get dirty() { return JSON.stringify(this.now) !== JSON.stringify(this.project); }

  set(next: Edits) { this.past.push(this.now); if (this.past.length > MAX) this.past.shift(); this.future = []; this.move(next); }
  undo() { const e = this.past.pop(); if (e) { this.future.push(this.now); this.move(e); } }
  redo() { const e = this.future.pop(); if (e) { this.past.push(this.now); this.move(e); } }
  private move(e: Edits) { this.now = e; this.full = !keep(e, this.project); this.onChange(); }

  get(id: string) { return this.now.add.find((f) => f.id === id); }
  /** Pone un cambio: sustituye al que tenga su identificador, o se añade al final. `drop`: elemento del mapa al que releva. */
  put(f: Feature, drop?: string) {
    const { add } = this.now, i = add.findIndex((o) => o.id === f.id);
    this.set({ ...this.now, drop: drop ? [...this.now.drop, drop] : this.now.drop, add: i < 0 ? [...add, f] : add.map((o, k) => (k === i ? f : o)) });
  }
  /** Pone varios cambios de una vez, cada uno en el sitio del que tenga su identificador. Un edificio al que ya no le queda nada cambiado se quita. */
  merge(list: Feature[]) { const next = new Map(list.map((f) => [f.id, f])), add = this.now.add.map((o) => { const f = next.get(o.id); next.delete(o.id); return f ?? o; }); this.set({ ...this.now, add: [...add, ...next.values()].filter((f) => f.t !== "edificio" || Object.keys(f).length > 3) }); }
  add(list: Feature[]) { if (list.length) this.set({ ...this.now, add: [...this.now.add, ...list] }); }
  remove(id: string) { this.set({ ...this.now, add: this.now.add.filter((f) => f.id !== id) }); }
  drop(key: string) { this.set({ ...this.now, drop: [...this.now.drop, key] }); }
  /** Guarda figuras: cada una sustituye a la que tenga su identificador. */
  shape(list: Figure[]) { const next = new Map(list.map((f) => [f.id, f])), old = (this.now.figures ?? []).map((o) => { const f = next.get(o.id); next.delete(o.id); return f ?? o; }); this.set({ ...this.now, figures: [...old, ...next.values()] }); }
  /** Quita una figura y, si no queda otra igual en el juego, también las que haya colocadas. */
  unshape(id: string, stays: boolean) {
    const { figures: old = [], ...rest } = this.now, figures = old.filter((f) => f.id !== id), kind = figureKind(id);
    this.set({ ...rest, ...(figures.length ? { figures } : {}), add: stays ? rest.add : rest.add.filter((f) => !(f.t === "objeto" && f.k === kind)) });
  }
  /** Trae los cambios de un fichero en lugar de los que hay. Se puede deshacer. */
  async open(file: File) { this.set(parse(JSON.parse(await file.text()))); }
}

export interface Broom { muros: boolean; arboles: boolean; objetos: boolean; coches: boolean; marcas: boolean; /** Suelo cambiado a mano. */ suelo: boolean }
/** Un contorno o, con `r`, la pasada de una goma redonda. */
export interface Area { p: Pt[]; r?: number }

/** Vacía una zona: quita lo suelto, corta los muros por su borde y abre las filas de aparcamiento. */
export function sweep(e: Edits, world: World, zone: Area, what: Broom): Edits {
  const { scene } = world, drop = [...e.drop], gone = new Set<string>(), fresh: Feature[] = [], p = tidy(zone.p), mark = zone.r ? { p, r: zone.r } : { p };
  /** La zona en piezas, algo más ancha para lo que ocupa más que un punto. */
  const reach = (more: number) => { const polys = zone.r ? sweptBy(p, zone.r + more) : [p], b = boxOf(polys.flat()); return { polys, b, has: (x: number, z: number) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && polys.some((q) => within(q, x, z)) }; };
  const area = reach(0), wide = reach(0.3), long = reach(0.9);
  const take = (o: { key: string; id?: string }) => { if (o.id) gone.add(o.id); else drop.push(o.key); };
  if (what.arboles) scene.trees.filter((o) => wide.has(o.x, o.z)).forEach(take);
  if (what.objetos) scene.things.filter((o) => wide.has(o.x, o.z)).forEach(take);
  /** Lo que queda de una línea, si la zona la toca. */
  const rest = (line: Pt[]) => { if (!meet(boxOf(line), area.b)) return null; const left = area.polys.reduce((l, q) => l.flatMap((o) => outside(o, q)), [line]); return Math.abs(left.reduce((n, q) => n + lengthOf(q), 0) - lengthOf(line)) < 0.02 ? null : left; };
  if (what.coches) {
    scene.cars.filter((c) => !c.id && long.has(c.x, c.z)).forEach(take);
    for (const f of e.add) {
      if (f.t === "recinto" && !zone.r && area.has(...middle(f.p))) gone.add(f.id);
      if (f.t !== "fila") continue;
      // las plazas tocadas salen de la fila, que puede quedar partida
      const { deep, step } = BAYS[f.k], hit = along(f.p, step).filter((q) => long.has(q.x - (q.dz * deep * f.side) / 2, q.z + (q.dx * deep * f.side) / 2));
      if (!hit.length) continue;
      let left: Pt[][] = [], from = 0;
      for (const q of hit) { left.push(slice(f.p, from, q.s - step / 2)); from = q.s + step / 2; }
      left = [...left, slice(f.p, from, Infinity)].filter((q) => q.length > 1 && lengthOf(q) > step * 0.9);
      gone.add(f.id); for (const q of left) fresh.push({ ...f, id: newId(), p: tidy(q) });
    }
    // en las calles y en las explanadas se quitan plaza a plaza
    const rows = new Set(e.add.flatMap((f) => (f.t === "fila" ? [f.id] : [])));
    for (const s of scene.spaces) if (!rows.has(s.id) && !gone.has(s.id) && long.has(s.x, s.z)) fresh.push(vacate(s));
  }
  if (what.muros) for (const f of scene.fences) { const left = rest(linePoints(f.p)); if (left) { take(f); for (const q of left) fresh.push({ id: newId(), t: "muro", k: f.k, ...(f.h ? { h: f.h } : {}), p: tidy(q) }); } }
  if (what.marcas) {
    for (const f of e.add) if (f.t === "marca") { const left = rest(f.p); if (left) { gone.add(f.id); for (const q of left) fresh.push({ ...f, id: newId(), p: tidy(q) }); } } else if (f.t === "pegatina" && wide.has(f.x, f.z)) gone.add(f.id);
    if (world.painted(area.b, area.has)) fresh.push({ id: newId(), t: "borrado", ...mark });
  }
  if (what.suelo) for (const f of e.add) if (f.t === "rampa" && outlineOf(f).some((q) => wide.has(...q))) gone.add(f.id);
  if (what.suelo && scene.ground.some((g) => (g.cls !== undefined || g.back) && meet(g.box, area.b))) fresh.push({ id: newId(), t: "suelo", k: "original", ...mark });
  return drop.length === e.drop.length && !gone.size && !fresh.length ? e : { ...e, drop, add: [...e.add.filter((f) => !gone.has(f.id)), ...fresh] };
}
const middle = (p: Pt[]): Pt => { const b = boxOf(p); return [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2]; };

/** Coches que forman fila con otro: los de al lado si están en batería, o los de delante y detrás si están en línea. */
export function carRow(cars: Car[], from: Car): Car[] {
  const near = cars.filter((c) => !c.id && Math.hypot(c.x - from.x, c.z - from.z) < 120);
  const alike = near.filter((c) => c !== from && Math.abs(Math.sin(c.a - from.a)) < 0.35), gap = (a: Car, b: Car) => Math.hypot(a.x - b.x, a.z - b.z), s = Math.sin(from.a), k = Math.cos(from.a);
  // la fila va hacia la plaza pegada, si la hay al costado; en los aparcamientos en ángulo no cae justo al lado
  const beside = alike.filter((c) => gap(c, from) < 4.2 && Math.abs((c.x - from.x) * k - (c.z - from.z) * s) > 1.8).sort((m, n) => gap(m, from) - gap(n, from))[0], reach = beside ? 8.6 : 18;
  const way: Pt = beside ? [(beside.x - from.x) / gap(beside, from), (beside.z - from.z) / gap(beside, from)] : [s, k], row = new Map<Car, Pt>([[from, way]]), queue = [from];
  for (let c = queue.shift(); c; c = queue.shift()) {
    const [ux, uz] = row.get(c)!;
    for (const o of near) {
      const dx = o.x - c.x, dz = o.z - c.z, along = Math.abs(dx * ux + dz * uz), off = Math.abs(dz * ux - dx * uz);
      // de una plaza a la siguiente, saltando hasta dos vacías y siguiendo la curva
      if (row.has(o) || along > reach || off > 0.45 + along * 0.12 || Math.abs(Math.sin(o.a - c.a)) > 0.35) continue;
      const l = Math.hypot(dx, dz) * Math.sign(dx * ux + dz * uz) || 1;
      row.set(o, l > 0 && l < 7 ? [dx / l, dz / l] : [ux, uz]); queue.push(o);
    }
  }
  return [...row.keys()];
}
/** Quita una fila entera de coches del mapa y las rayas de sus plazas. */
export function clearRow(e: Edits, world: World, row: Car[]): Edits {
  const [c] = row, s = Math.sin(c.a), k = Math.cos(c.a), far = (o: Car, x: number, z: number) => (o.x - c.x) * x + (o.z - c.z) * z, across = Math.max(...row.map((o) => Math.abs(far(o, k, -s)))), ahead = Math.max(...row.map((o) => Math.abs(far(o, s, k)))), side = across >= ahead || row.length < 2;
  const [ux, uz] = side ? [k, -s] : [s, k], line = [...row].sort((a, b) => far(a, ux, uz) - far(b, ux, uz)), half = side ? 2.6 : 1.3, end = side ? 1.5 : 2.9;
  const p: Pt[] = line.map((o) => [o.x, o.z]), a = p[0], b = p[p.length - 1];
  const spine: Pt[] = [[a[0] - ux * end, a[1] - uz * end], ...simplify(p, 0.4), [b[0] + ux * end, b[1] + uz * end]], n = mitres(spine), edge = (d: number) => spine.map(([x, z], i): Pt => [x + n[i][0] * d, z + n[i][1] * d]), zone = tidy([...edge(-half), ...edge(half).reverse()]);
  const next = sweep({ ...e, drop: [...e.drop, ...row.map((o) => o.key)] }, world, { p: zone }, { muros: false, arboles: false, objetos: false, coches: false, marcas: true, suelo: false });
  return next;
}

/** Deja una zona como salió del mapa: olvida lo quitado y lo añadido en ella. */
export function restore(e: Edits, zone: Pt[], composer: Composer): Edits {
  const inside = (p: Pt[]) => p.some((q) => within(zone, ...q)) || (p.length > 0 && within(zone, ...middle(p)));
  // la clave de cada elemento lleva escrito dónde está, en decímetros
  const place = (key: string): Pt[] => { const n = key.slice(key.indexOf(":") + 1).split(",").map((v) => Number(v) / 10); return key[0] === "m" ? [[n[0], n[1]], [n[2], n[3]]] : [[n[0], n[1]]]; };
  const spot = (f: Feature): Pt[] => { if ("p" in f) return f.p; if (f.t === "edificio") return place(f.key); if (f.t !== "calle") return [[f.x, f.z]]; const l = composer.lane(f.key); return l ? [middle(points(l))] : []; };
  return composer.prune({ ...e, drop: e.drop.filter((k) => !inside(place(k))), add: e.add.filter((f) => !inside(spot(f))) });
}

/** Quita el tramo de un muro entre dos puntos suyos, dados por la distancia recorrida. */
export function gap(e: Edits, f: Barrier, from: number, to: number): Edits {
  const p = linePoints(f.p), a = slice(p, 0, Math.min(from, to)), b = slice(p, Math.max(from, to), Infinity), keepers = [a, b].filter((q) => q.length > 1 && lengthOf(q) > 0.15);
  return { ...e, drop: f.id ? e.drop : [...e.drop, f.key], add: [...e.add.filter((o) => o.id !== f.id), ...keepers.map((q): Feature => ({ id: newId(), t: "muro", k: f.k, ...(f.h ? { h: f.h } : {}), p: tidy(q) }))] };
}
/** Tramos seguidos de la misma calle, y si cada uno está dibujado al revés que el de partida. */
export function sameStreet(m: StreetMap, e: Lane) {
  const all = m.edges.filter((o) => o.n === e.n && !o.u && !o.gone), found = new Map<Lane, boolean>([[e, false]]), queue = [e];
  for (let c = queue.shift(); c; c = queue.shift()) for (const o of all) {
    if (found.has(o)) continue;
    const flip = o.a === c.b || o.b === c.a ? false : o.a === c.a || o.b === c.b ? true : null;
    if (flip !== null) { found.set(o, flip !== found.get(c)!); queue.push(o); }
  }
  return found;
}
