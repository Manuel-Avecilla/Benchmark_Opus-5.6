import type { Intersection } from "three";
import type { Barrier, Car, Plant, Thing } from "../map/compose";
import { BAYS } from "../map/bays";
import { isClosed, type Feature, type Joint, type Lot, type Ramp, type Road, type Row, type Split, type Sticker, type Stroke, type Wipe, type Zone } from "../map/edits";
import { outlineOf } from "../map/ramps";
import { near } from "../map/section";
import { areaOf, lengthOf, project, within, type Pt } from "../map/shapes";
import { sizeOf } from "../world/fences";
import { figureOf } from "../world/figures";
import { sizeOf as spaceOf } from "../world/furniture";
import { SIZES } from "../world/props";
import { buildingKey } from "../world/buildings";
import type { Building } from "../world/data";
import { ringsOf, wallsOf } from "../world/reshape";
import type { Street as Lane } from "../world/streets";
import type { World } from "../world/world";
import type { Orbit } from "./camera";

/** Lo que se puede señalar: elementos sueltos, zonas añadidas y calles. */
export type Pick =
  | { t: "muro"; o: Barrier } | { t: "arbol"; o: Plant } | { t: "objeto"; o: Thing } | { t: "coche"; o: Car }
  | { t: "edificio"; o: Building; /** Pared señalada; −1, la cubierta. */ edge: number } | { t: "zona"; o: Zone | Row | Lot | Stroke | Wipe | Sticker | Ramp } | { t: "calle"; o: Lane; /** Calle nueva: su cambio. */ id?: string }
  | { t: "nudo"; o: Split | Joint };
export type Kind = Pick["t"];

export const linePoints = (p: number[]): Pt[] => Array.from({ length: p.length / 2 }, (_, i): Pt => [p[2 * i] / 10, p[2 * i + 1] / 10]);
export const same = (a: Pick | null, b: Pick | null) => !!a && !!b && a.t === b.t && ref(a) === ref(b);
export const ref = (p: Pick) => (p.t === "edificio" ? buildingKey(p.o) : "key" in p.o ? p.o.key : p.t === "calle" ? (p.id ?? `calle${p.o.id}`) : (p.o as Feature).id);
/** Alto aproximado de un árbol. */
export const tall = (t: Plant) => SIZES[t.k][1] + t.r * SIZES[t.k][2];

/** Busca lo que hay bajo el cursor, midiendo en píxeles sobre lo que se ve. */
export class Finder {
  constructor(private world: World, private orbit: Orbit) {}

  /** Edificio al que pertenece un punto de su fachada o de su cubierta. */
  private house({ point: p, face }: Intersection): Pick | null {
    const n = face!.normal, flat = Math.hypot(n.x, n.z) < 0.7;
    // las terrazas vuelan hasta un metro por delante de su pared
    for (const back of flat ? [0] : [0.08, 0.7, 1.2]) {
      const x = p.x - n.x * back, z = p.z - n.z * back, list = this.world.footprints.at(x, z).filter((b) => p.y > (b.b ?? b.g - 3) - 0.3 && p.y < b.t + 16).sort((a, b) => a.t - b.t), b = list.find((o) => p.y <= o.t + 0.2) ?? list[list.length - 1];
      if (!b) continue;
      const sides = edges(b).map((e, i) => ({ i, d: e.party ? Infinity : project(p.x, p.z, e.a, e.b).d })).sort((a, c) => a.d - c.d);
      return { t: "edificio", o: b, edge: flat ? -1 : sides[0].i };
    }
    return null;
  }

  at(sx: number, sy: number, ground: Pt, w: number, h: number, features: Feature[], lanes: { lane: Lane; id: string }[], kinds: Set<Kind>): Pick | null {
    const { world: { scene, terrain }, orbit } = this, reach = Math.max(25, orbit.dist * 0.7), up = (x: number, z: number, y: number) => orbit.screen(x, terrain.bare(x, z) + y, z, w, h);
    // lo que tapa un edificio no se señala
    const eye = orbit.camera.position, front = orbit.blocked(sx, sy, w, h, this.world.buildings), wall = (front?.distance ?? Infinity) + 3, seen = (x: number, z: number) => Math.hypot(x - eye.x, terrain.bare(x, z) - eye.y, z - eye.z) < wall;
    const close = (x: number, z: number) => Math.abs(x - ground[0]) < reach && Math.abs(z - ground[1]) < reach && seen(x, z);
    let best: { d: number; p: Pick } | null = null;
    const offer = (d: number, limit: number, p: Pick) => { if (d < limit && (!best || d < best.d)) best = { d, p }; };
    /** Distancia a lo que va del pie a la copa. */
    const post = (x: number, z: number, y: number) => { const a = up(x, z, 0), b = up(x, z, y); return a && b ? project(sx, sy, a, b).d : Infinity; };
    if (kinds.has("objeto")) for (const o of scene.things) if (close(o.x, o.z)) {
      offer(post(o.x, o.z, o.k === "farola" ? 6 : 1.6) - 3, 11, { t: "objeto", o });
      // una figura, o algo agrandado o en alto, se señala en cualquier punto de su bulto
      if (figureOf(o.k) || o.y || o.s) { const c = corners(o).map(([x, z, y]) => up(x, z, y)); if (c.every((q) => !!q) && SIDES.some((s) => within(s.map((i) => c[i]!), sx, sy))) offer(3, 11, { t: "objeto", o }); }
    }
    if (kinds.has("arbol")) for (const o of scene.trees) if (close(o.x, o.z)) { const y = tall(o), a = up(o.x, o.z, y * 0.5), b = up(o.x, o.z, y); if (!a || !b) continue; const side = up(o.x + Math.cos(orbit.yaw) * o.r, o.z - Math.sin(orbit.yaw) * o.r, y * 0.5), wide = side ? Math.hypot(side[0] - a[0], side[1] - a[1]) * 0.7 : 8; offer(Math.max(0, project(sx, sy, a, b).d - wide) + 2, 9, { t: "arbol", o }); }
    if (kinds.has("muro")) for (const o of scene.fences) {
      const p = o.p, high = sizeOf(o).h;
      for (let i = 2; i < p.length; i += 2) {
        const ax = p[i - 2] / 10, az = p[i - 1] / 10, bx = p[i] / 10, bz = p[i + 1] / 10;
        if (Math.max(ax, bx) < ground[0] - reach || Math.min(ax, bx) > ground[0] + reach || Math.max(az, bz) < ground[1] - reach || Math.min(az, bz) > ground[1] + reach) continue;
        const a = up(ax, az, 0), b = up(bx, bz, 0), c = up(bx, bz, high), d = up(ax, az, high);
        if (!a || !b || !c || !d) continue;
        if (!seen((ax + bx) / 2, (az + bz) / 2) && !seen(ground[0], ground[1])) continue;
        offer(within([a, b, c, d], sx, sy) ? 0.5 : Math.min(project(sx, sy, a, b).d, project(sx, sy, d, c).d), 8, { t: "muro", o });
      }
    }
    const [x, z] = ground;
    if (kinds.has("coche")) for (const o of scene.cars) if (close(o.x, o.z)) { const dx = o.x - x, dz = o.z - z, s = Math.sin(o.a), c = Math.cos(o.a); if (Math.abs(dx * s + dz * c) < 2.3 && Math.abs(dx * c - dz * s) < 1) offer(6, 9, { t: "coche", o }); }
    if (kinds.has("nudo")) for (const o of features) if ((o.t === "corte" || o.t === "union") && close(o.x, o.z)) { const q = up(o.x, o.z, 0.15); if (q) offer(Math.hypot(q[0] - sx, q[1] - sy), 13, { t: "nudo", o }); }
    if (best) return (best as { p: Pick }).p;
    if (front && kinds.has("edificio") && front.distance < Math.hypot(x - eye.x, terrain.bare(x, z) - eye.y, z - eye.z) - 0.2) return this.house(front);
    if (!seen(x, z)) return null;
    // de las zonas gana la más pequeña
    if (kinds.has("zona")) {
      let size = Infinity, hit: Pick | null = null;
      for (const f of features) {
        let a = Infinity;
        if (f.t === "pegatina" || f.t === "rampa") { const p = outlineOf(f); if (within(p, x, z)) a = Math.abs(areaOf(p)); }
        else if (isClosed(f)) { if (within((f as Zone).p, x, z)) a = Math.abs(areaOf((f as Zone).p)); }
        else if (f.t === "suelo" || f.t === "borrado") { const r = f.r!; if (f.p.some((q, i) => project(x, z, f.p[Math.max(0, i - 1)], q).d < r)) a = r * r * 3 + lengthOf(f.p) * r * 2; }
        else if (f.t === "fila" || f.t === "marca") { const wide = f.t === "fila" ? BAYS[f.k].deep : f.k === "cebra" ? 1.8 : 0.6; if (f.p.some((q, i) => i && project(x, z, f.p[i - 1], q).d < wide)) a = lengthOf(f.p) * wide; }
        if (a < size) { size = a; hit = { t: "zona", o: f as Zone }; }
      }
      if (hit) return hit;
    }
    if (kinds.has("calle")) {
      const base = world(this.world).nearest(x, z, 14, (e) => !e.u), extra = lanes.map((l) => ({ ...l, d: near(l.lane, x, z) })).sort((a, b) => a.d - b.d)[0];
      if (extra && extra.d < extra.lane.w / 2 + 3 && (!base || extra.d <= base.d)) return { t: "calle", o: extra.lane, id: extra.id };
      if (base && base.d < base.e.w / 2 + 3) return { t: "calle", o: base.e };
    }
    if (kinds.has("edificio")) { const [b] = this.world.ruins(x, z); if (b) return { t: "edificio", o: b, edge: -1 }; }
    return null;
  }
}
/** Las ocho esquinas de lo que ocupa un mueble: x, z y altura sobre el terreno; primero las de abajo. */
export function corners({ k, x, z, a, y = 0, s = 1 }: { k: string; x: number; z: number; a: number; y?: number; s?: number }): [number, number, number][] {
  const o = spaceOf(k), sn = Math.sin(a), c = Math.cos(a);
  return [0, 1].flatMap((t) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]): [number, number, number] => { const u = (i * o.w * s) / 2, v = (j * o.d * s) / 2; return [x + c * u + sn * v, z - sn * u + c * v, y + (o.y + t * o.h) * s]; }));
}
const SIDES = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
/** Paredes de un edificio, numeradas como las guarda el mapa: extremos en metros. */
export function edges(b: Building) {
  return wallsOf(ringsOf(b)).map((e, i) => ({ ...e, party: b.p?.[i] === 1 }));
}
/** Paredes que miran hacia el mismo lado que otra. */
export function facing(b: Building, edge: number) {
  const all = edges(b), dir = (e: (typeof all)[number]) => { const l = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) || 1; return [(e.b[0] - e.a[0]) / l, (e.b[1] - e.a[1]) / l]; }, [x, z] = dir(all[edge]);
  return all.flatMap((e, i) => { const [u, v] = dir(e); return !e.party && u * x + v * z > 0.93 ? [i] : []; });
}
/** Las calles se eligen siempre sobre las del mapa generado: las cambiadas pueden estar partidas por un cruce nuevo. */
const world = (w: World) => w.composer.streets;
export const isRoad = (f: Feature): f is Road => f.t === "calle";
