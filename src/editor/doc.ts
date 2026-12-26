import { keep, newId, parse, type Edits, type Feature } from "../map/edits";
import { boxOf, lengthOf, outside, within, type Pt } from "../map/shapes";
import type { Barrier, Composed } from "../map/compose";
import type { StreetMap, Street as Lane } from "../world/streets";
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
  get count() { return this.now.drop.length + this.now.add.length; }
  get dirty() { return JSON.stringify(this.now) !== JSON.stringify(this.project); }

  set(next: Edits) { this.past.push(this.now); if (this.past.length > MAX) this.past.shift(); this.future = []; this.move(next); }
  undo() { const e = this.past.pop(); if (e) { this.future.push(this.now); this.move(e); } }
  redo() { const e = this.future.pop(); if (e) { this.past.push(this.now); this.move(e); } }
  private move(e: Edits) { this.now = e; this.full = !keep(e, this.project); this.onChange(); }

  get(id: string) { return this.now.add.find((f) => f.id === id); }
  /** Pone un cambio: sustituye al que tenga su identificador, o se añade al final. `drop`: elemento del mapa al que releva. */
  put(f: Feature, drop?: string) {
    const { add } = this.now, i = add.findIndex((o) => o.id === f.id);
    this.set({ v: 1, drop: drop ? [...this.now.drop, drop] : this.now.drop, add: i < 0 ? [...add, f] : add.map((o, k) => (k === i ? f : o)) });
  }
  add(list: Feature[]) { if (list.length) this.set({ ...this.now, add: [...this.now.add, ...list] }); }
  remove(id: string) { this.set({ ...this.now, add: this.now.add.filter((f) => f.id !== id) }); }
  drop(key: string) { this.set({ ...this.now, drop: [...this.now.drop, key] }); }
  /** Trae los cambios de un fichero en lugar de los que hay. Se puede deshacer. */
  async open(file: File) { this.set(parse(JSON.parse(await file.text()))); }
}

export interface Broom { muros: boolean; arboles: boolean; objetos: boolean; coches: boolean; marcas: boolean }

/** Vacía una zona: quita lo suelto y corta los muros por su borde. */
export function sweep(e: Edits, scene: Composed, zone: Pt[], what: Broom): Edits {
  const b = boxOf(zone), drop = [...e.drop], gone = new Set<string>(), fresh: Feature[] = [], inside = (o: { x: number; z: number }) => o.x >= b.x0 && o.x <= b.x1 && o.z >= b.z0 && o.z <= b.z1 && within(zone, o.x, o.z);
  const take = (o: { key: string; id?: string }) => { if (o.id) gone.add(o.id); else drop.push(o.key); };
  if (what.arboles) scene.trees.filter(inside).forEach(take);
  if (what.objetos) scene.things.filter(inside).forEach(take);
  if (what.coches) scene.cars.filter((c) => !c.id && inside(c)).forEach(take);
  /** Lo que queda de una línea, si la zona la toca. */
  const rest = (p: Pt[]) => { const left = outside(p, zone); return Math.abs(left.reduce((s, q) => s + lengthOf(q), 0) - lengthOf(p)) < 0.02 ? null : left; };
  if (what.muros) for (const f of scene.fences) { const left = rest(linePoints(f.p)); if (left) { take(f); for (const p of left) fresh.push({ id: newId(), t: "muro", k: f.k, p: tidy(p) }); } }
  if (what.marcas) {
    for (const f of e.add) if (f.t === "marca") { const left = rest(f.p); if (left) { gone.add(f.id); for (const p of left) fresh.push({ ...f, id: newId(), p: tidy(p) }); } }
    fresh.push({ id: newId(), t: "borrado", p: tidy(zone) });
  }
  return { v: 1, drop, add: [...e.add.filter((f) => !gone.has(f.id)), ...fresh] };
}

/** Deja una zona como salió del mapa: olvida lo quitado y lo añadido en ella. */
export function restore(e: Edits, zone: Pt[], lane: (key: string) => Lane | undefined): Edits {
  const mid = (p: Pt[]): Pt => { const b = boxOf(p); return [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2]; }, inside = (p: Pt[]) => p.some((q) => within(zone, ...q)) || within(zone, ...mid(p));
  const spot = (f: Feature): Pt[] => { if ("p" in f) return f.p; if (f.t !== "calle") return [[f.x, f.z]]; const l = lane(f.key); return l ? [mid(points(l))] : []; };
  // la clave de cada elemento lleva escrito dónde está, en decímetros
  const place = (key: string): Pt[] => { const n = key.slice(key.indexOf(":") + 1).split(",").map((v) => Number(v) / 10); return key[0] === "m" ? [[n[0], n[1]], [n[2], n[3]]] : [[n[0], n[1]]]; };
  return { v: 1, drop: e.drop.filter((k) => !inside(place(k))), add: e.add.filter((f) => !inside(spot(f))) };
}

/** Quita el tramo de un muro entre dos puntos suyos, dados por la distancia recorrida. */
export function gap(e: Edits, f: Barrier, from: number, to: number): Edits {
  const p = linePoints(f.p), a = slice(p, 0, Math.min(from, to)), b = slice(p, Math.max(from, to), Infinity), keepers = [a, b].filter((q) => q.length > 1 && lengthOf(q) > 0.15);
  return { v: 1, drop: f.id ? e.drop : [...e.drop, f.key], add: [...e.add.filter((o) => o.id !== f.id), ...keepers.map((q): Feature => ({ id: newId(), t: "muro", k: f.k, p: tidy(q) }))] };
}
/** Trozo de una línea entre dos distancias. */
export function slice(p: Pt[], from: number, to: number): Pt[] {
  const out: Pt[] = [];
  let s = 0;
  for (let i = 1; i < p.length; i++) {
    const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]), at = (d: number): Pt => [p[i - 1][0] + ((p[i][0] - p[i - 1][0]) * d) / l, p[i - 1][1] + ((p[i][1] - p[i - 1][1]) * d) / l];
    if (l > 1e-6 && s + l > from && s < to) { if (!out.length) out.push(at(Math.max(0, from - s))); out.push(at(Math.min(l, to - s))); }
    s += l;
  }
  return out;
}

/** Tramos seguidos de la misma calle, y si cada uno está dibujado al revés que el de partida. */
export function sameStreet(m: StreetMap, e: Lane) {
  const all = m.edges.filter((o) => o.n === e.n && !o.u), found = new Map<Lane, boolean>([[e, false]]), queue = [e];
  for (let c = queue.shift(); c; c = queue.shift()) for (const o of all) {
    if (found.has(o)) continue;
    const flip = o.a === c.b || o.b === c.a ? false : o.a === c.a || o.b === c.b ? true : null;
    if (flip !== null) { found.set(o, flip !== found.get(c)!); queue.push(o); }
  }
  return found;
}
