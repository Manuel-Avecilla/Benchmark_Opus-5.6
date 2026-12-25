import * as THREE from "three";
import type { Sound } from "../core/audio";
import type { Gps } from "../ui/gps";
import type { Interiors } from "../world/interiors";
import { Surface } from "../world/data";
import { findRoute } from "../world/route";
import { toWorld, type Venue, type VenueId, VENUES } from "../world/venues";
import type { World } from "../world/world";
import { finished } from "./fleet";
import { type Hold, type Humans, type Look, randomLook } from "./humans";
import type { Loot } from "./loot";
import { dress, type Player } from "./player";
import { Shape } from "./shape";
import type { Traffic } from "./traffic";
import { Vehicle } from "./vehicle";

/** Los que contratan, y la moto que dan. */
const FIRMS: Partial<Record<VenueId, string>> = { pepepizza: "pepemoto", pacoburger: "pacomoto", damas: "damamoto" };
/** Entregas por turno, y lo que se paga por cada una y por cada cien metros. A ojo. */
const STOPS = 4, EACH = 15, PER_100 = 3;
/** Metros del local a los que quedan los clientes, y entre uno y otro. */
const NEAR = 130, FAR = 650, APART = 90;
/** Metros a los que se entrega, a los que vale dejar la moto y a los que se saca el pedido de la caja. */
const HAND = 2.4, PARK = 4, CARRY = 45;
const HOME = /^(residential|living_street|tertiary|unclassified)$/;

interface Spot { x: number; z: number; a: number }
export interface Stop extends Spot { street: string; look: Look; done: boolean; /** Ya se ha metido en casa. */ gone: boolean }
interface Offer { v: Venue; stops: Stop[]; pay: number }
interface Round extends Offer { bike: Vehicle; bay: Spot; ridden: boolean }

/** Trabajo de repartidor: uniforme, moto, entregas señaladas en el mapa y paga al devolver la moto. */
export class Courier {
  readonly group = new THREE.Group();
  job: Round | null = null;
  /** Aviso que se enseña un momento. */
  note = ""; private noted = 0;
  private offered: Offer | null = null;
  private led: Spot | null = null;
  private boxes: Record<string, THREE.InstancedMesh>; private beacon: THREE.Mesh;
  private m = new THREE.Matrix4(); private clock = 0;
  readonly hold: Hold = { grip: "carry", aim: 0, pitch: 0, kick: 0, swing: 0, reload: 0 };

  constructor(private world: World, private traffic: Traffic, private interiors: Interiors, private loot: Loot, private gps: Gps, private sound: Sound) {
    const make = (draw: (s: Shape) => void) => { const s = new Shape(); draw(s); const m = new THREE.InstancedMesh(s.build(), finished(false), STOPS + 1); m.frustumCulled = false; m.castShadow = true; m.count = 0; this.group.add(m); return m; };
    this.boxes = {
      pepepizza: make((s) => { for (const y of [0, 0.055]) { s.box(0.4, 0.045, 0.4, 0, y, 0, [0xefe6d2, 0, 0.1]); s.box(0.404, 0.014, 0.404, 0, y, 0, [0xb8202c, 0, 0.1]); } s.tube([0, 0.077, 0], [0, 0.08, 0], 0.13, [0xb8202c, 0, 0.1], 18); }),
      damas: make((s) => { for (const y of [0, 0.055]) { s.box(0.4, 0.045, 0.4, 0, y, 0, [0xf4f4f1, 0, 0.1]); s.box(0.404, 0.014, 0.404, 0, y, 0, [0x15528f, 0, 0.1]); } for (const [x, z, c] of [[-0.06, -0.06, 0xd42b38], [0.06, 0.06, 0xd42b38], [0.06, -0.06, 0x15528f], [-0.06, 0.06, 0x15528f]]) s.box(0.12, 0.004, 0.12, x, 0.079, z, [c, 0, 0.1]); }),
      pacoburger: make((s) => { s.box(0.26, 0.3, 0.17, 0, 0.12, 0, [0xc99a62, 0, 0.1]); s.box(0.262, 0.1, 0.172, 0, 0.12, 0, [0xe2502a, 0, 0.1]); s.box(0.262, 0.03, 0.172, 0, 0.255, 0, [0xb5854f, 0, 0.1]); }),
    };
    const ring = new THREE.CylinderGeometry(1.15, 1.15, 1.3, 28, 1, true).translate(0, 0.65, 0), p = ring.attributes.position, c = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) c.set([1, 0.62, 0.1, p.getY(i) > 0.6 ? 0 : 0.75], i * 4);
    ring.setAttribute("color", new THREE.BufferAttribute(c, 4));
    this.beacon = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false })); this.beacon.visible = false; this.beacon.renderOrder = 2;
    this.group.add(this.beacon);
  }

  hires(v: Venue) { return !!FIRMS[v.id]; }
  /** Turno que ofrece un local. No cambia hasta que se acepta. */
  offer(v: Venue) {
    if (this.offered?.v !== v) this.offered = this.plan(v);
    return this.offered;
  }

  /** Clientes en aceras reales de calles con nombre, delante de una fachada, en el orden de un paseo corto. */
  private plan(v: Venue): Offer | null {
    const { streets, walls, terrain } = this.world, from = toWorld(v, ...v.order), roads = streets.near(from.x, from.z, FAR).filter((e) => e.n && HOME.test(e.c) && e.len > 30), away = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
    for (let turn = 0; turn < 12 && roads.length; turn++) {
      const found: Stop[] = [];
      for (let k = 0; k < 400 && found.length < STOPS; k++) {
        const e = roads[Math.floor(Math.random() * roads.length)], s = 8 + Math.random() * (e.len - 16), side = Math.random() < 0.5 ? -1 : 1, off = e.w / 2 + 1.5, p = streets.at(e, s, side * off), q = streets.at(e, s, side * (off + 12)), d = away(p, from);
        if (d < NEAR || d > FAR || !streets.inside(p.x, p.z) || found.some((o) => away(o, p) < APART || o.street === e.n) || terrain.surface(p.x, p.z) === Surface.Asphalt || walls.push({ ...p }, 0.45, terrain.height(p.x, p.z)) || walls.ray(p.x, p.z, q.x, q.z) === 1 || this.traffic.parked.near(p.x, p.z, 2.6).length) continue;
        // espera de cara a la calle
        found.push({ x: p.x, z: p.z, a: Math.atan2(q.x - p.x, q.z - p.z), street: e.n!, look: randomLook(Math.floor(Math.random() * 1e6)), done: false, gone: false });
      }
      if (found.length < STOPS) continue;
      const stops: Stop[] = []; let at: { x: number; z: number } = from, metres = 0, ok = true;
      while (found.length) { found.sort((a, b) => away(a, at) - away(b, at)); stops.push((at = found.shift()!) as Stop); }
      for (const [a, b] of [from, ...stops].map((a, i) => [a, stops[i] ?? from])) { const r = findRoute(streets, { ...a, heading: 0 }, b, true); if (!r) { ok = false; break; } metres += r.len; }
      if (ok) return { v, stops, pay: STOPS * EACH + Math.round((metres / 100) * PER_100) };
    }
    return null;
  }

  /** Hueco para la moto junto a la puerta: llano, sin muros ni coches y con paso libre. */
  private bay(v: Venue, spare = false): Spot | null {
    const { walls, terrain, streets } = this.world, k = v.fronts[1].doors.length ? 1 : 0, [a, b] = v.fronts[k].doors[0], mid = (a + b) / 2, at = (out: number, along: number) => (k ? toWorld(v, -out, mid + along) : toWorld(v, mid + along, -out)), door = at(1.2, 0), h = terrain.height(door.x, door.z), tip = at(1.2, 1), a0 = Math.atan2(-(tip.x - door.x), -(tip.z - door.z));
    for (let far = 2; far < 14; far += 0.5) for (const along of [far, -far]) for (const out of [1.6, 2.4, 3.4, 4.6, 6]) {
      const p = at(out, along);
      if (!streets.inside(p.x, p.z) || Math.abs(terrain.height(p.x, p.z) - h) > 0.7 || walls.push({ ...p }, 1.15, h) || walls.ray(door.x, door.z, p.x, p.z) < 1 || this.traffic.parked.near(p.x, p.z, 3).length || this.traffic.cars.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 1.4 + c.spec.length / 2)) continue;
      return { ...p, a: a0 };
    }
    return spare ? null : { ...door, a: a0 };
  }

  /** Acepta el turno: uniforme puesto y moto en la puerta. */
  start(v: Venue, me: { x: number; z: number; heading: number }) {
    const offer = this.offer(v);
    if (!offer || this.job) return false;
    // la de un turno anterior que siga por ahí se retira
    const { cars } = this.traffic, kind = FIRMS[v.id]!, old = cars.findIndex((c) => c.kind === kind && !c.driver && !c.wreck);
    if (old >= 0) cars.splice(old, 1);
    const bay = this.bay(v)!, bike = new Vehicle(kind, 0, bay.x, bay.z, bay.a);
    bike.kept = true; bike.settle(this.world, 0); cars.push(bike);
    this.job = { ...offer, bike, bay, ridden: false }; this.offered = this.led = null;
    const { top, sleeve, legs, shoes, extra, parts } = this.interiors.staff(v); dress({ top, sleeve, legs, shoes, extra, parts });
    this.guide(me, false); this.say("Coge la moto de la puerta y lleva los pedidos");
    return true;
  }

  /** Se acaba el turno, cobrando o no. */
  private end(why = "") {
    const j = this.job;
    if (!j) return;
    j.bike.kept = false; j.bike.keys = false; this.job = this.led = null; this.gps.clear(); dress();
    for (const m of Object.values(this.boxes)) m.count = 0;
    this.beacon.visible = false; this.say(why);
  }
  quit() { this.end("Has dejado el reparto: no cobras"); }
  /** Ha atracado el local para el que trabaja. */
  fired(v: Venue) { if (this.offered?.v === v) this.offered = null; if (this.job?.v === v) this.end("Estás despedido"); }
  reset() { this.end(); this.offered = null; this.noted = 0; this.note = ""; }
  private say(text: string) { this.note = text; this.noted = text ? 5 : 0; }

  /** Lo que toca ahora: el primer cliente sin atender, o el sitio de la moto. */
  get goal(): Spot | null { const j = this.job; return j && (j.stops.find((s) => !s.done) ?? j.bay); }
  get left() { return this.job?.stops.filter((s) => !s.done).length ?? 0; }
  /** Cliente al alcance de la mano. */
  client(p: { x: number; z: number }) { return this.job?.stops.find((s) => !s.done && Math.hypot(s.x - p.x, s.z - p.z) < HAND) ?? null; }
  /** Línea del marcador. */
  get status() { const j = this.job; return !j ? "" : !this.left ? "Devuelve la moto" : j.ridden ? `Entregas ${STOPS - this.left} de ${STOPS}` : "Coge la moto"; }

  deliver(p: { x: number; z: number; heading: number }) {
    const s = this.client(p);
    if (!s) return false;
    s.done = true; this.sound.chime(); this.guide(p, false);
    this.say(this.left ? `Entregado. ${this.left === 1 ? "Queda una entrega" : `Quedan ${this.left} entregas`}` : "Todo entregado: devuelve la moto para cobrar");
    return true;
  }

  private guide(me: { x: number; z: number; heading: number }, driving: boolean) { const g = this.goal; if (!g) return; this.gps.set(g.x, g.z, me, driving); this.led = g; }

  update(dt: number, p: Player, car: Vehicle | null) {
    if ((this.noted -= dt) <= 0) this.note = "";
    const j = this.job;
    if ((this.idle -= dt) <= 0) { this.idle = 2; this.restock(p); }
    if (!j) return;
    const { bike, bay } = j;
    if (bike.wreck || !this.traffic.cars.includes(bike)) { this.end("Sin moto no hay paga"); return; }
    if (car === bike && !j.ridden) { j.ridden = true; this.say(""); }
    for (const s of j.stops) if (s.done && !s.gone && Math.hypot(s.x - p.x, s.z - p.z) > 25) s.gone = true;
    // si pasa de largo, el GPS vuelve a marcarle la entrega
    const g = this.goal!;
    if (!this.gps.target && Math.hypot(g.x - p.x, g.z - p.z) > 40 && this.led === g && (this.wait += dt) > 4) { this.wait = 0; this.guide(car ?? p, !!car); }
    if (this.left || car === bike || bike.speed > 0.5 || Math.hypot(bike.x - bay.x, bike.z - bay.z) > PARK || Math.hypot(p.x - bay.x, p.z - bay.z) > 9 || p.out) return;
    const { pay } = j;
    this.end(`Turno terminado: cobras ${pay} €`); this.loot.gain(pay);
  }
  private wait = 0; private idle = 0;
  /** Cada local tiene su moto de reparto aparcada a la puerta. Se repone cuando no hay nadie delante. */
  private restock(p: { x: number; z: number }) {
    const { cars } = this.traffic;
    for (const v of VENUES) {
      const kind = FIRMS[v.id], d = Math.hypot(v.corner[0] - p.x, v.corner[1] - p.z);
      if (!kind || d < 70 || d > 150 || cars.some((c) => c.kind === kind)) continue;
      const at = this.bay(v, true);
      if (!at) continue;
      const bike = new Vehicle(kind, 0, at.x, at.z, at.a).shut();
      bike.settle(this.world, 0); cars.push(bike);
    }
  }

  /** Va a pie, con las manos libres y cerca del cliente: lleva el pedido en brazos. */
  carrying(p: { x: number; z: number }, free: boolean) { const j = this.job, g = this.goal; return !!j && free && this.left > 0 && j.ridden && Math.hypot(g!.x - p.x, g!.z - p.z) < CARRY; }

  draw(dt: number, h: Humans, eye: { x: number; z: number }, p: { x: number; y: number; z: number; heading: number }, carrying: boolean) {
    const j = this.job;
    if (!j) return;
    const { terrain } = this.world, box = this.boxes[j.v.id], g = this.goal!; let n = 0;
    const put = (x: number, y: number, z: number, a: number) => { box.setMatrixAt(n++, this.m.makeRotationY(a).setPosition(x - Math.sin(a) * 0.4, y + 1.0, z - Math.cos(a) * 0.4)); };
    if (carrying) put(p.x, p.y, p.z, p.heading);
    for (const s of j.stops) {
      if (s.gone || Math.hypot(s.x - eye.x, s.z - eye.z) > 70) continue;
      const y = terrain.height(s.x, s.z), a = Math.hypot(s.x - p.x, s.z - p.z) < 12 ? Math.atan2(-(p.x - s.x), -(p.z - s.z)) : s.a;
      h.draw(s.x, y, s.z, a, s.look, "walk", 0, 0, 0, s.done ? this.hold : undefined);
      if (s.done) put(s.x, y, s.z, a);
    }
    box.count = n; box.instanceMatrix.needsUpdate = true;
    this.clock += dt; this.beacon.visible = true;
    const k = 1 + Math.sin(this.clock * 3) * 0.05; this.beacon.scale.set(k, 1, k); this.beacon.position.set(g.x, terrain.height(g.x, g.z), g.z);
  }
}
