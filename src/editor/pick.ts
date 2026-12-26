import type { Barrier, Car, Plant, Thing } from "../map/compose";
import { BAYS } from "../map/bays";
import type { Feature, Lot, Road, Row, Stroke, Wipe, Zone } from "../map/edits";
import { near } from "../map/section";
import { areaOf, lengthOf, project, within, type Pt } from "../map/shapes";
import { KINDS } from "../world/fences";
import { SIZES } from "../world/props";
import type { Street as Lane } from "../world/streets";
import type { World } from "../world/world";
import type { Orbit } from "./camera";

/** Lo que se puede señalar: elementos sueltos, zonas añadidas y calles. */
export type Pick =
  | { t: "muro"; o: Barrier } | { t: "arbol"; o: Plant } | { t: "objeto"; o: Thing } | { t: "coche"; o: Car }
  | { t: "zona"; o: Zone | Row | Lot | Stroke | Wipe } | { t: "calle"; o: Lane; /** Calle nueva: su cambio. */ id?: string };
export type Kind = Pick["t"];

export const linePoints = (p: number[]): Pt[] => Array.from({ length: p.length / 2 }, (_, i): Pt => [p[2 * i] / 10, p[2 * i + 1] / 10]);
export const same = (a: Pick | null, b: Pick | null) => !!a && !!b && a.t === b.t && ref(a) === ref(b);
export const ref = (p: Pick) => ("key" in p.o ? p.o.key : p.t === "calle" ? (p.id ?? `calle${p.o.id}`) : (p.o as Feature).id);
/** Alto aproximado de un árbol. */
export const tall = (t: Plant) => SIZES[t.k][1] + t.r * SIZES[t.k][2];

/** Busca lo que hay bajo el cursor, midiendo en píxeles sobre lo que se ve. */
export class Finder {
  constructor(private world: World, private orbit: Orbit) {}

  at(sx: number, sy: number, ground: Pt, w: number, h: number, features: Feature[], lanes: { lane: Lane; id: string }[], kinds: Set<Kind>): Pick | null {
    const { world: { scene, terrain }, orbit } = this, reach = Math.max(25, orbit.dist * 0.7), up = (x: number, z: number, y: number) => orbit.screen(x, terrain.bare(x, z) + y, z, w, h);
    // lo que tapa un edificio no se señala
    const eye = orbit.camera.position, wall = orbit.blocked(sx, sy, w, h, this.world.buildings) + 3, seen = (x: number, z: number) => Math.hypot(x - eye.x, terrain.bare(x, z) - eye.y, z - eye.z) < wall;
    const close = (x: number, z: number) => Math.abs(x - ground[0]) < reach && Math.abs(z - ground[1]) < reach && seen(x, z);
    let best: { d: number; p: Pick } | null = null;
    const offer = (d: number, limit: number, p: Pick) => { if (d < limit && (!best || d < best.d)) best = { d, p }; };
    /** Distancia a lo que va del pie a la copa. */
    const post = (x: number, z: number, y: number) => { const a = up(x, z, 0), b = up(x, z, y); return a && b ? project(sx, sy, a, b).d : Infinity; };
    if (kinds.has("objeto")) for (const o of scene.things) if (close(o.x, o.z)) offer(post(o.x, o.z, o.k === "farola" ? 6 : 1.6) - 3, 11, { t: "objeto", o });
    if (kinds.has("arbol")) for (const o of scene.trees) if (close(o.x, o.z)) { const y = tall(o), a = up(o.x, o.z, y * 0.5), b = up(o.x, o.z, y); if (!a || !b) continue; const side = up(o.x + Math.cos(orbit.yaw) * o.r, o.z - Math.sin(orbit.yaw) * o.r, y * 0.5), wide = side ? Math.hypot(side[0] - a[0], side[1] - a[1]) * 0.7 : 8; offer(Math.max(0, project(sx, sy, a, b).d - wide) + 2, 9, { t: "arbol", o }); }
    if (kinds.has("muro")) for (const o of scene.fences) {
      const p = o.p, high = KINDS[o.k].h;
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
    if (kinds.has("coche")) for (const o of scene.cars) if (close(o.x, o.z) && !o.id) { const dx = o.x - x, dz = o.z - z, s = Math.sin(o.a), c = Math.cos(o.a); if (Math.abs(dx * s + dz * c) < 2.3 && Math.abs(dx * c - dz * s) < 1) offer(6, 9, { t: "coche", o }); }
    if (best) return (best as { p: Pick }).p;
    if (!seen(x, z)) return null;
    // de las zonas gana la más pequeña
    if (kinds.has("zona")) {
      let size = Infinity, hit: Pick | null = null;
      for (const f of features) {
        let a = Infinity;
        if (f.t === "suelo" || f.t === "recinto" || f.t === "borrado") { if (within(f.p, x, z)) a = Math.abs(areaOf(f.p)); }
        else if (f.t === "fila" || f.t === "marca") { const wide = f.t === "fila" ? BAYS[f.k].deep : f.k === "cebra" ? 1.8 : 0.6; if (f.p.some((q, i) => i && project(x, z, f.p[i - 1], q).d < wide)) a = lengthOf(f.p) * wide; }
        else continue;
        if (a < size) { size = a; hit = { t: "zona", o: f }; }
      }
      if (hit) return hit;
    }
    if (kinds.has("calle")) {
      const base = world(this.world).nearest(x, z, 14, (e) => !e.u), extra = lanes.map((l) => ({ ...l, d: near(l.lane, x, z) })).sort((a, b) => a.d - b.d)[0];
      if (extra && extra.d < extra.lane.w / 2 + 3 && (!base || extra.d <= base.d)) return { t: "calle", o: extra.lane, id: extra.id };
      if (base && base.d < base.e.w / 2 + 3) return { t: "calle", o: base.e };
    }
    return null;
  }
}
/** Las calles se eligen siempre sobre las del mapa generado: las cambiadas pueden estar partidas por un cruce nuevo. */
const world = (w: World) => w.composer.streets;
export const isRoad = (f: Feature): f is Road => f.t === "calle";
