import * as THREE from "three";
import { finished } from "../actors/fleet";
import { type Hold, type Humans, type Look, randomLook } from "../actors/humans";
import { Shape, type V3 } from "../actors/shape";
import type { Walls } from "./collision";
import { type Bake, burger, cup, fill, frame, DISPLAY, paco, pepe, pizza, planks, Prints, tiles, TEXT, words } from "./prints";
import { beibi } from "./beibi";
import { damas } from "./damas";
import { lacaka } from "./lacaka";
import { lili } from "./lili";
import { menos } from "./menos";
import { menos2 } from "./menos2";
import { mercao } from "./mercao";
import { axis, type Facing, panes, toWorld, type Venue, venueAt, type VenueId, VENUES, WAY } from "./venues";

/** Hasta dónde se dibuja un interior: lo que alcanza a verse por el escaparate. */
const SEEN = 90, PEOPLE = 40;
interface Guest { x: number; z: number; to: Facing; look: Look; stands: boolean }

/** Lo que se va montando de un local, en sus ejes. */
export class Room {
  readonly solid = new Shape(); readonly outside = new Shape(); readonly glass = new Shape();
  readonly prints: Prints; readonly guests: Guest[] = [];
  readonly bake: Bake;

  constructor(readonly v: Venue, private walls: Walls, lamps: [number, number][]) {
    const h = v.ceiling - 0.25;
    // luz propia, fija: ni el sol ni la noche cambian lo que se ve dentro
    this.bake = (p, n) => {
      if (n[1] < -0.5 && p[1] > 2.2) return 0.86;
      let k = 0.5 + 0.1 * n[1] + 0.07 * Math.abs(n[0]);
      for (const [x, z] of lamps) { const dx = x - p[0], dy = h - p[1], dz = z - p[2], d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2) || 1; k += (0.75 * Math.max(0, (n[0] * dx + n[1] * dy + n[2] * dz) / d)) / (1 + 0.3 * d2); }
      return Math.min(1.12, k);
    };
    this.prints = new Prints(this.bake);
  }

  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: number, to = this.solid) { to.box(x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, [c, 0, 0.1]); }
  /** Barrera de la altura de un mueble: corta el paso, pero no la cámara. */
  block(x0: number, x1: number, z0: number, z1: number, h = 1.1) {
    const c = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => toWorld(this.v, x, z));
    c.forEach((p, i) => { const q = c[(i + 1) % 4]; this.walls.add(p.x, p.z, q.x, q.z, this.v.level - 1, this.v.level + h, this.v.level + h); });
  }
  wall(x0: number, z0: number, x1: number, z1: number) { const p = toWorld(this.v, x0, z0), q = toWorld(this.v, x1, z1); this.walls.add(p.x, p.z, q.x, q.z); }

  /** Panel vertical que mira a un lado: centro, base y tamaño. */
  panel(to: Facing, x: number, y: number, z: number, w: number, h: number, cell: number[], glow?: number) {
    const [dx, dz] = WAY[to], u: V3 = [dz * w, 0, -dx * w];
    this.prints.quad([x - u[0] / 2, y, z - u[2] / 2], u, [0, h, 0], cell, glow);
  }
  table(x: number, z: number, w: number, d: number, top: number, leg: number) {
    this.box(x - w / 2, x + w / 2, 0.71, 0.75, z - d / 2, z + d / 2, top); this.box(x - 0.05, x + 0.05, 0.03, 0.71, z - 0.05, z + 0.05, leg); this.box(x - 0.24, x + 0.24, 0, 0.03, z - 0.24, z + 0.24, leg);
    this.block(x - w / 2, x + w / 2, z - d / 2, z + d / 2);
  }
  /** Silla con el respaldo a la espalda de quien se sienta mirando a `to`. */
  chair(x: number, z: number, to: Facing, seat: number, back: number, leg: number, oval = false) {
    const [dx, dz] = WAY[to], s = this.solid, at = (f: number, r: number): [number, number] => [x + dx * f - dz * r, z + dz * f + dx * r];
    this.box(x - 0.2, x + 0.2, 0.42, 0.46, z - 0.2, z + 0.2, seat);
    for (const f of [-0.17, 0.17]) for (const r of [-0.17, 0.17]) { const [px, pz] = at(f, r); s.tube([px, 0, pz], [px, f < 0 ? 0.78 : 0.42, pz], 0.016, [leg, 0, 0], 4); }
    const [bx, bz] = at(-0.19, 0), wide = 0.42;
    if (oval) s.blob(dx ? 0.03 : wide / 2 + 0.02, 0.13, dz ? 0.03 : wide / 2 + 0.02, bx, 0.8, bz, [back, 0, 0.2], 0, 12);
    else this.box(bx - (dx ? 0.02 : wide / 2), bx + (dx ? 0.02 : wide / 2), 0.66, 0.86, bz - (dz ? 0.02 : wide / 2), bz + (dz ? 0.02 : wide / 2), back);
  }
  /** Banco corrido tapizado, con el respaldo detrás. */
  bench(x0: number, x1: number, z0: number, z1: number, to: Facing, base: number, pad: number, high = 1.05) {
    const [dx, dz] = WAY[to];
    this.box(x0, x1, 0, 0.36, z0, z1, base); this.box(x0, x1, 0.36, 0.47, z0, z1, pad);
    const b = [dx > 0 ? x0 : dx < 0 ? x1 - 0.12 : x0, dx > 0 ? x0 + 0.12 : x1, dz > 0 ? z0 : dz < 0 ? z1 - 0.12 : z0, dz > 0 ? z0 + 0.12 : z1];
    this.box(b[0], b[1], 0.36, high, b[2], b[3], pad); this.block(x0, x1, z0, z1);
  }
  guest(x: number, z: number, to: Facing, seed: number, stands = false, wear: Partial<Look> = {}) { this.guests.push({ x, z, to, look: { ...randomLook(seed), ...wear }, stands }); }
  /** Tapa opaca hasta el techo: para también la cámara. */
  mass(x0: number, x1: number, z0: number, z1: number) { this.wall(x0, z0, x1, z0); this.wall(x1, z0, x1, z1); this.wall(x1, z1, x0, z1); this.wall(x0, z1, x0, z0); }
  tray(x: number, z: number, what: "pizza" | "burger", color: number) {
    const s = this.solid;
    if (what === "pizza") { s.tube([x, 0.755, z], [x, 0.775, z], 0.19, [0xe8e4da, 0, 0], 14); s.tube([x, 0.775, z], [x, 0.795, z], 0.17, [0xc98a3c, 0, 0], 14); s.tube([x, 0.795, z], [x, 0.8, z], 0.145, [0xeab94a, 0, 0], 14); for (let i = 0; i < 5; i++) s.tube([x + Math.cos(i * 1.26) * 0.09, 0.8, z + Math.sin(i * 1.26) * 0.09], [x + Math.cos(i * 1.26) * 0.09, 0.806, z + Math.sin(i * 1.26) * 0.09], 0.028, [0xb33222, 0, 0], 8); }
    else { this.box(x - 0.2, x + 0.2, 0.75, 0.77, z - 0.14, z + 0.14, 0x2c2a29); s.blob(0.07, 0.05, 0.07, x - 0.07, 0.82, z, [0xd98a35, 0, 0]); this.box(x + 0.03, x + 0.12, 0.77, 0.84, z - 0.05, z + 0.05, color); for (let i = 0; i < 5; i++) this.box(x + 0.035 + i * 0.017, x + 0.045 + i * 0.017, 0.8, 0.88 + (i % 2) * 0.02, z - 0.02, z + 0.02, 0xf0c04a); }
    s.tube([x + 0.17, 0.75, z + 0.19], [x + 0.17, 0.89, z + 0.19], 0.032, [0xf3efe6, 0, 0], 8, 0.04); s.tube([x + 0.17, 0.89, z + 0.19], [x + 0.18, 0.97, z + 0.19], 0.005, [color, 0, 0], 4);
  }

  /** Suelo, paredes, techo, escaparates, puertas y rótulos: igual en todos los locales. */
  shell(floor: number[], back: number[], side: number[], ceil: number, frameColor: number, wood?: number) {
    const { v, solid } = this, [X, Z] = v.size, H = v.ceiling, S = v.sill ?? 0.34;
    this.prints.quad([0, 0, Z], [X, 0, 0], [0, 0, -Z], floor);
    this.panel("-z", X / 2, 0, Z, X, H, back); this.panel("-x", X, 0, Z / 2, Z, H, side);
    this.box(0, X, H, H + 0.05, 0, Z, ceil);
    this.wall(0, Z, X, Z); this.wall(X, 0, X, Z);
    for (const k of [0, 1] as const) {
      const at = (s0: number, s1: number, y0: number, y1: number, d0: number, d1: number, c: number, to = solid) => (k ? this.box(d0, d1, y0, y1, s0, s1, c, to) : this.box(s0, s1, y0, y1, d0, d1, c, to));
      const cut = (a: number, b: number) => (k ? this.wall(0.15, a, 0.15, b) : this.wall(a, 0.15, b, 0.15)), L = v.size[k];
      let from = 0;
      for (const [a, b] of [...v.fronts[k].doors, [L, L]]) { if (a > from) cut(from, a); from = b; }
      for (const [a, b] of v.fronts[k].doors) for (const s of [a, b]) { cut(s, s); this.wall(...(k ? [0, s, 0.3, s] : [s, 0, s, 0.3]) as [number, number, number, number]); }
      for (const [a, b] of v.fronts[k].piers) at(Math.max(a, 0.03), b, 0, H, 0.03, 0.32, 0xe9e2d6);
      at(0.03, L, v.sign[0], H, 0.03, 0.3, 0xe9e2d6);
      for (const [a, b] of panes(v, k)) {
        at(a, b, 0, S, 0.03, 0.26, v.sill ? 0xe9e2d6 : frameColor); at(a, b, S - 0.02, S + 0.02, -0.03, 0.28, v.sill ? 0xdedcd6 : frameColor);
        at(a, b, S + 0.02, v.sign[0], 0.14, 0.16, 0xa9cbd6, this.glass);
        const n = Math.max(1, Math.round((b - a) / 1.6));
        for (let i = 0; i <= n; i++) { const s = a + ((b - a) * i) / n; at(Math.max(a, s - 0.035), Math.min(b, s + 0.035), S, v.sign[0], 0.1, 0.2, frameColor); }
        at(a, b, v.sign[0] - 0.08, v.sign[0], 0.08, 0.22, frameColor);
      }
      for (const [a, b] of v.fronts[k].doors) {
        for (const s of [a + 0.03, b - 0.03]) { at(s - 0.04, s + 0.04, 0, v.sign[0], 0.06, 0.24, frameColor); at(s - 0.02, s + 0.02, 0.05, 2.15, 0.26, 1.08, 0xa9cbd6, this.glass); at(s - 0.025, s + 0.025, 0.02, 0.1, 0.26, 1.08, frameColor); at(s - 0.025, s + 0.025, 2.12, 2.18, 0.26, 1.08, frameColor); at(s - 0.03, s + 0.03, 0.85, 1.35, 0.94, 0.97, 0xd9d9d6); }
        at(a, b, 2.18, 2.26, 0.08, 0.22, frameColor); at(a, b, 2.26, v.sign[0], 0.14, 0.16, 0xa9cbd6, this.glass);
        // felpudo y escalón
        at(a + 0.15, b - 0.15, 0, 0.012, 0.3, 1.25, 0x2f2f31); at(a, b, -0.6, 0.005, -0.25, 0.05, 0xb9b2a4, this.outside);
      }
      if (wood !== undefined) at(0, L, v.sign[0] - 0.02, v.sign[1], -0.12, 0, wood, this.outside);
    }
  }
  /** Rótulo sobre la fachada: a cuántos metros de la esquina va su centro. */
  sign(k: 0 | 1, s: number, w: number, y: number, h: number, cell: number[], out = 0.14) { this.panel(k ? "-x" : "-z", k ? -out : s, y, k ? s : -out, w, h, cell, 1); }
  /** Cartel pegado al cristal, que se lee desde la calle. */
  poster(k: 0 | 1, s: number, y: number, w: number, h: number, cell: number[]) { this.panel(k ? "-x" : "-z", k ? 0.12 : s, y, k ? s : 0.12, w, h, cell, 0.95); }
  downlights(list: [number, number][]) { for (const [x, z] of list) this.solid.tube([x, this.v.ceiling - 0.012, z], [x, this.v.ceiling + 0.02, z], 0.09, [0xfffbe8, 0, 1], 10); }
}

/** PepePizza: rojo, madera clara, bancos de polipiel crema con celosía y mural oscuro al fondo. */
function pepepizza(v: Venue, walls: Walls) {
  const lamps: [number, number][] = [1.5, 4, 6.5, 9, 12.6].flatMap((x): [number, number][] => [[x, 1.7], [x, 4.1], [x, 6.6]]), r = new Room(v, walls, lamps), p = r.prints, [X, Z] = v.size;
  const RED = 0xb8202c, WOOD = 0xc9ae8c, CREAM = 0xe6dccb, OAK = 0xd9a75e, WHITE = 0xe9eeee, PALE = 0xcdbda6;
  const floor = p.cell(1008, 576, planks("#a98d70", 150, 24, 7));
  const mural = p.cell(1000, 210, (g, w, h) => {
    fill("#3d3b3d")(g, w, h); g.strokeStyle = "rgba(225,218,205,.32)"; g.lineWidth = 2;
    // la Giralda, el puente de Triana y un pizzero lanzando la masa, a tiza
    const line = (...q: number[]) => { g.beginPath(); for (let i = 0; i < q.length; i += 2) g.lineTo(q[i], q[i + 1]); g.stroke(); };
    line(90, 150, 90, 60, 130, 60, 130, 150); line(97, 60, 97, 38, 123, 38, 123, 60); line(103, 38, 110, 16, 117, 38); for (const y of [72, 92, 112]) line(104, y + 12, 104, y, 116, y, 116, y + 12);
    for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(270 + i * 90, 150, 42, Math.PI, 0); g.stroke(); g.beginPath(); g.arc(315 + i * 90, 122, 13, 0, 7); g.stroke(); } line(215, 105, 500, 105);
    g.beginPath(); g.arc(660, 88, 17, 0, 7); g.stroke(); line(640, 70, 634, 46, 686, 46, 680, 70); line(660, 106, 660, 150); line(660, 116, 628, 84); line(660, 116, 698, 80); g.beginPath(); g.ellipse(664, 28, 62, 9, 0.05, 0, 7); g.stroke();
    words(g, "Pepe amasa desde 1981", 850, 80, 27, "rgba(235,228,214,.55)", TEXT); g.save(); g.beginPath(); g.rect(0, h * 0.7, w, h * 0.3); g.clip(); g.translate(0, h * 0.7); planks("#bca488", 160, 21, 3)(g, w, h * 0.3); g.restore();
  });
  const side = p.cell(480, 180, (g, w, h) => { fill("#b51f2b")(g, w, h); g.fillStyle = "#d9d0c2"; g.fillRect(0, h * 0.86, w, h * 0.14); });
  r.shell(floor, mural, side, 0xd8c8ab, 0x6f7376);
  // techo de fibra con juntas, lamas de madera y aparatos de aire
  for (let x = 1.4; x < X; x += 1.4) r.box(x - 0.02, x + 0.02, 2.935, 2.95, 0, Z, 0x4b4d50);
  for (let i = 0; i < 9; i++) r.box(1.2 + i * 0.62, 1.28 + i * 0.62, 2.62, 2.8, 2.6, 5.1, OAK);
  for (const [x, z] of [[4.6, 1.6], [9, 6.2]]) { r.box(x - 0.45, x + 0.45, 2.86, 2.95, z - 0.45, z + 0.45, 0xf2f2ee); r.box(x - 0.26, x + 0.26, 2.85, 2.87, z - 0.26, z + 0.26, 0x8f9496); }
  r.downlights(lamps);
  // pilar con sus tres cuadros
  const art = [p.cell(120, 120, frame("#d9a75e", "#efe6d6", (g, w, h) => pizza(g, w / 2, h / 2, w * 0.36))), p.cell(120, 120, frame("#d9a75e", "#7c1d1b", (g, w, h) => { g.save(); g.translate(w / 2, h * 0.86); g.rotate(-0.5); g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, w * 0.7, -1.9, -1.2); g.clip(); pizza(g, 0, -w * 0.02, w * 0.72); g.restore(); })), p.cell(120, 120, frame("#d9a75e", "#dfe7d9", (g, w, h) => { cup(g, w * 0.36, h * 0.55, w * 0.24, "#b8202c"); cup(g, w * 0.66, h * 0.55, w * 0.24, "#e0a024"); }))];
  r.box(6.1, 6.7, 0, 2.95, 4.9, 5.5, 0xd8d2c8); r.box(6.07, 6.73, 0, 1.05, 4.87, 5.53, WOOD); r.block(6.07, 6.73, 4.87, 5.53, 3);
  art.forEach((c, i) => { r.panel("-z", 6.4, 1.16 + i * 0.57, 4.88, 0.5, 0.5, c); r.panel("-x", 6.08, 1.16 + i * 0.57, 5.2, 0.5, 0.5, c); });
  // reservados con celosía por delante
  for (const [i, x] of [1.4, 3.7, 7.1].entries()) {
    r.bench(x, x + 0.62, 5.7, 7.6, "+x", WOOD, CREAM); r.bench(x + 1.55, x + 2.17, 5.7, 7.6, "-x", WOOD, CREAM); r.table(x + 1.085, 6.7, 0.7, 1.5, PALE, 0x5a5148);
    r.box(x - 0.06, x + 2.23, 0, 1.02, 5.56, 5.66, WOOD);
    for (let k = 0; k < 6; k++) r.solid.tube([x + k * 0.42, 1.02, 5.61], [x + k * 0.42, 2.4, 5.61], 0.016, [OAK, 0, 0], 5);
    for (const y of [1.35, 1.7, 2.05, 2.36]) r.solid.tube([x - 0.05, y, 5.61], [x + 2.2, y, 5.61], 0.016, [OAK, 0, 0], 5);
    if (i !== 1) { r.guest(x + 0.38, 6.35, "+x", 31 + i); r.guest(x + 1.8, 6.6, "-x", 44 + i * 3); r.tray(x + 1.08, 6.45, "pizza", RED); }
  }
  // mesas junto al escaparate, con sillas blancas de respaldo ovalado
  for (const [i, x] of [1.9, 4.7, 7.5].entries()) {
    r.table(x, 1.35, 1.25, 0.75, PALE, 0x5a5148);
    for (const dx of [-0.32, 0.32]) { r.chair(x + dx, 0.72, "+z", WHITE, WHITE, OAK, true); r.chair(x + dx, 1.98, "-z", WHITE, WHITE, OAK, true); }
    if (i) { r.guest(x - 0.32, 0.76, "+z", 71 + i); if (i > 1) r.guest(x + 0.32, 1.94, "-z", 83); r.tray(x - 0.2, 1.35, "pizza", RED); }
    r.solid.tube([x, 2.15, 1.35], [x, 2.95, 1.35], 0.008, [0x333333, 0, 0], 4); r.solid.tube([x, 1.98, 1.35], [x, 2.16, 1.35], 0.2, [0x5fae3e, 0, 0.4], 16);
  }
  // mostrador rojo, caja, visera y cocina con horno
  r.box(10.4, 11, 0, 1.02, 2.4, Z, WOOD); r.box(10.32, 11.05, 1.02, 1.1, 2.4, Z, RED); r.box(10.36, 10.4, 0.12, 0.5, 2.4, Z, RED); r.block(10.32, 11.05, 2.4, Z);
  r.box(10.3, 11.1, 2.4, 2.95, 2.4, Z, RED); r.box(10.4, 11, 0, 2.95, 7.4, Z, RED); r.box(10.4, 11, 0, 2.95, 2.4, 2.55, RED);
  r.box(10.55, 10.85, 1.1, 1.4, 4.9, 5.25, 0x2a2c2e); r.box(10.5, 10.95, 1.1, 1.16, 3.1, 3.5, 0xf2efe6);
  const menu = (title: string, body: (g: CanvasRenderingContext2D, w: number, h: number) => void) => p.cell(250, 136, (g, w, h) => { fill("#171516")(g, w, h); g.fillStyle = "#b8202c"; g.fillRect(0, 0, w, 28); words(g, title, w / 2, 15, 17, "#fff"); body(g, w, h); });
  const line = (g: CanvasRenderingContext2D, y: number, a: string, b: string) => { g.textAlign = "left"; words(g, a, 14, y, 19, "#f1e7d6", TEXT); g.textAlign = "right"; words(g, b, 236, y, 19, "#f2b134", TEXT); g.textAlign = "center"; };
  [menu("LA DE PEPE", (g) => { pizza(g, 66, 82, 46); words(g, "9 €", 180, 74, 38, "#f2b134"); words(g, "masa fina, queso y chorizo", 180, 112, 14, "#fff", TEXT, 130); }), menu("PIZZAS", (g) => { line(g, 48, "Margarita", "9 €"); line(g, 72, "Cuatro quesos", "9 €"); line(g, 96, "Serranita", "9 €"); line(g, 120, "Barbacoa", "9 €"); }), menu("BEBIDA", (g, w) => { cup(g, 62, 84, 34, "#b8202c"); words(g, "2 €", 170, 70, 36, "#f2b134"); words(g, "refresco bien frío", w * 0.68, 112, 17, "#fff", TEXT); })].forEach((c, i) => { r.box(11.02, 11.06, 2.42, 2.48, 2.5, 7.4, RED); r.panel("-x", 10.28, 2.42, 3.4 + i * 1.6, 0.92, 0.5, c, 1); });
  r.panel("-x", 13.98, 1.3, 3.6, 1.6, 0.8, p.cell(220, 110, (g, w, h) => { fill("#b51f2b")(g, w, h); pepe(g, 52, 55, 42); words(g, "mi pepe", 150, 56, 24, "#fff"); }));
  r.box(13.1, 14, 0, 0.92, 2, 7.8, 0xb9bdbf); r.box(13.05, 14, 0.92, 0.96, 2, 7.8, 0xd5d8d9); r.box(13.15, 14, 0.96, 1.62, 5, 6.9, 0x8f9496); r.box(13.12, 13.16, 1.08, 1.5, 5.15, 6.75, 0x1c1c1e); r.box(13.11, 13.13, 1.14, 1.2, 5.2, 6.7, 0xff8a2a); r.box(13.3, 14, 0, 2.05, 0.4, 1.7, 0xc5c9cb);
  for (let i = 0; i < 7; i++) r.box(13.3, 13.72, 0.97 + i * 0.045, 1.01 + i * 0.045, 2.3, 2.72, i % 2 ? 0xefe6d2 : RED);
  r.block(13.05, 14, 0.4, 8, 2);
  // extintor, papelera, sillas rojas apiladas y pared del local vecino
  r.solid.tube([9.98, 1.1, 7.86], [9.98, 1.55, 7.86], 0.075, [0xc4161c, 0, 0.5], 10); r.box(9.6, 10.2, 0, 1.15, 0.5, 1.1, WOOD); r.box(9.58, 10.22, 0.78, 0.98, 0.48, 1.12, 0x2b2b2b); r.block(9.6, 10.2, 0.5, 1.1);
  for (let i = 0; i < 4; i++) r.chair(9.5, 6.4 + i * 0.05 + 0.3, "-z", RED, RED, RED);
  r.block(9.25, 9.75, 6.45, 7.1);
  // rótulos, carteles y teléfono inventado
  const logo = p.cell(560, 128, (g, w, h) => { fill("#b51f2b")(g, w, h); g.save(); g.translate(w / 2, h / 2 + 4); g.rotate(-0.03); g.lineJoin = "round"; g.font = '400 76px "Bowlby One", Impact, sans-serif'; g.strokeStyle = "#5e0f16"; g.lineWidth = 16; g.strokeText("pepepizza", 3, 5); g.fillStyle = "#fff"; g.fillText("pepepizza", 0, 0); g.restore(); g.fillStyle = "#5fae3e"; g.beginPath(); g.ellipse(352, 20, 17, 7, -0.6, 0, 7); g.fill(); });
  const red = p.cell(64, 64, fill("#b51f2b")), badge = p.cell(128, 128, (g, w) => { fill("#b51f2b")(g, w, w); pepe(g, 64, 64, 60); }), call = p.cell(400, 100, (g, w, h) => { fill("#b51f2b")(g, w, h); words(g, "a domicilio y en moto", w / 2, 32, 30, "#fff", TEXT); words(g, "PREGUNTA POR PEPE", w / 2, 70, 25, "#fff"); });
  const band = (k: 0 | 1, a: number, b: number) => { r.sign(k, (a + b) / 2, b - a, v.sign[0], 0.7, red, 0.1); };
  band(0, 1.2, 4.2); band(0, 5.3, 8.5); band(0, 9.9, 12.2); band(1, 1.5, 6.2);
  r.sign(0, 2.7, 2.6, 2.63, 0.65, call, 0.12); r.sign(0, 6.9, 2.8, 2.63, 0.64, logo, 0.12); r.sign(0, 11, 0.95, 2.5, 0.95, badge, 0.13); r.sign(1, 3.85, 3, 2.61, 0.686, logo, 0.12);
  const offer = p.cell(150, 220, (g, w, h) => { fill("#8e1a22")(g, w, h); words(g, "MEDIANAS", w / 2, 24, 19, "#fff"); words(g, "9 €", w / 2, 66, 44, "#fff"); pizza(g, w / 2, 142, 54); g.fillStyle = "#f3efe6"; g.fillRect(0, h - 22, w, 22); words(g, "masa fina de Montequinto", w / 2, h - 10, 14, "#8e1a22", TEXT); }), here = p.cell(128, 128, (g, w) => { fill("#2d6b33")(g, w, w); g.fillStyle = "#e0862a"; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fill(); words(g, "PEPE", 64, 50, 27, "#fff1c9"); words(g, "somos de Quinto", 64, 82, 17, "#fff", TEXT); });
  r.poster(1, 2.2, 0.75, 0.85, 1.25, offer); r.poster(1, 5.5, 1.15, 0.62, 0.62, here); r.poster(0, 6, 0.95, 0.75, 1.1, offer); r.poster(0, 7.9, 0.95, 0.75, 1.1, offer);
  return { r, shirt: 0xb8202c, cap: 0x8e1a22 };
}

/** PacoBurger: madera, naranja y negro; pantallas sobre la barra, reservados grises y tótems con dibujos. */
function pacoburger(v: Venue, walls: Walls) {
  const lamps: [number, number][] = [1.4, 4.2, 7, 9.8].flatMap((x) => [1.8, 4.8, 7.8, 10.8, 14.6].map((z): [number, number] => [x, z])), r = new Room(v, walls, lamps), p = r.prints, [X, Z] = v.size;
  const ORANGE = 0xe2502a, WALNUT = 0x8a5a34, OAK = 0xc48a4c, BLACK = 0x26231f, GREY = 0x9c9a96;
  const floor = p.cell(798, 1218, tiles("#b9b5ae", "rgba(90,86,80,.55)", 42)), wood = planks("#a87443", 210, 26, 5);
  const back = p.cell(560, 150, (g, w, h) => { fill("#e9e6df")(g, w, h); g.fillStyle = "rgba(120,120,120,.35)"; for (let x = 0; x < w; x += 12) g.fillRect(x, 0, 1, h); for (let y = 0; y < h; y += 12) g.fillRect(0, y, w, 1); });
  const side = p.cell(900, 158, (g, w, h) => { fill("#ece5d8")(g, w, h); g.save(); g.beginPath(); g.rect(0, h * 0.42, w * 0.78, h * 0.58); g.clip(); wood(g, w, h); g.restore(); g.fillStyle = "#e2502a"; g.fillRect(w * 0.78, 0, w * 0.22, h);
    words(g, "A LA PLANCHA Y SIN PRISA", w * 0.36, h * 0.22, 33, "#8a3a1c"); });
  r.shell(floor, back, side, 0xf1efe9, 0xb4b7b8, 0x6a4228);
  // techo: marco de lamas, focos y lámparas negras de campana
  r.box(2.6, 8.4, 2.8, 3.05, 1, 1.2, WALNUT); r.box(2.6, 8.4, 2.8, 3.05, 6.2, 6.4, WALNUT); r.box(2.6, 2.8, 2.8, 3.05, 1, 6.4, WALNUT); r.box(8.2, 8.4, 2.8, 3.05, 1, 6.4, WALNUT); for (let i = 0; i < 17; i++) r.box(2.8, 8.2, 2.94, 3.0, 1.35 + i * 0.29, 1.45 + i * 0.29, 0x744826);
  for (const z of [2.4, 5]) r.box(4.4, 6.6, 2.74, 2.8, z - 0.05, z + 0.05, 0xfff2cf);
  r.downlights(lamps.filter(([x, z]) => z > 6.5 || x > 8.4 || x < 2));
  for (const [x, z] of [[9.95, 1.9], [9.95, 4.6], [9.95, 7.3], [9.95, 10]]) { r.solid.tube([x, 2, z], [x, 3.05, z], 0.01, [BLACK, 0, 0], 4); r.solid.tube([x, 1.84, z], [x, 2.02, z], 0.24, [BLACK, 0, 0.4], 16, 0.07); r.solid.tube([x, 1.835, z], [x, 1.842, z], 0.21, [0xffe9b0, 0, 0], 14); }
  // reservados contra la pared, separados por bastidores negros y naranjas
  for (const [i, z] of [0.6, 3.3, 6, 8.7].entries()) {
    r.bench(8.75, X - 0.02, z, z + 0.62, "+z", WALNUT, GREY, 1.1); r.bench(8.75, X - 0.02, z + 1.93, z + 2.55, "-z", WALNUT, GREY, 1.1); r.table(10.05, z + 1.275, 2.2, 0.7, OAK, BLACK);
    r.box(8.66, 8.74, 0, 1.1, z - 0.02, z + 0.62, WALNUT); r.box(8.66, 8.74, 0, 1.1, z + 1.93, z + 2.57, WALNUT);
    const y = 2.35; for (const q of [z + 0.02, z + 0.56]) r.box(8.66, 8.74, 1.1, y, q - 0.04, q + 0.04, q === z + 0.02 ? BLACK : ORANGE); r.box(8.66, 8.74, y - 0.06, y, z - 0.02, z + 0.6, BLACK); for (let k = 0; k < 7; k++) r.box(8.68, 8.72, 1.6 + k * 0.1, 1.64 + k * 0.1, z, z + 0.58, ORANGE);
    if (i !== 2) { r.guest(9.5, z + 0.4, "+z", 101 + i); r.guest(9.6, z + 2.15, "-z", 111 + i * 2); r.tray(9.5, z + 1.12, "burger", ORANGE); r.tray(10.4, z + 1.35, "burger", ORANGE); if (!i) r.guest(10.5, z + 2.15, "-z", 120); }
  }
  // mesas de roble con sillas negras
  for (const [i, z] of [1.7, 4.4, 10].entries()) {
    r.table(3.7, z, 1.5, 0.8, OAK, BLACK);
    for (const dx of [-0.38, 0.38]) { r.chair(3.7 + dx, z - 0.68, "+z", OAK, OAK, BLACK); r.chair(3.7 + dx, z + 0.68, "-z", OAK, OAK, BLACK); }
    if (i < 2) { r.guest(3.32, z - 0.64, "+z", 131 + i); r.guest(4.08, z + 0.64, "-z", 141 + i); r.tray(3.5, z - 0.1, "burger", ORANGE); r.tray(4, z + 0.12, "burger", ORANGE); }
  }
  // barra alta mirando a la calle
  r.box(0.32, 0.78, 1.02, 1.07, 9.2, 12.4, OAK); for (const z of [9.3, 12.3]) r.box(0.34, 0.4, 0, 1.02, z - 0.03, z + 0.03, BLACK); for (const z of [9.8, 10.8, 11.8]) { r.solid.tube([1.08, 0, z], [1.08, 0.7, z], 0.025, [BLACK, 0, 0], 6); r.solid.tube([1.08, 0.7, z], [1.08, 0.75, z], 0.17, [ORANGE, 0, 0.2], 14); r.solid.tube([1.08, 0, z], [1.08, 0.02, z], 0.2, [BLACK, 0, 0], 12); } r.block(0.3, 1.25, 9.2, 12.4);
  // tótems con dibujos
  const totem = [p.cell(110, 270, (g, w, h) => { fill("#f4f1ea")(g, w, h); burger(g, w / 2, h * 0.5, 42); words(g, "LA GORDA", w / 2, h * 0.75, 18, "#8a3a1c"); }), p.cell(110, 270, (g, w, h) => { fill("#f4f1ea")(g, w, h); words(g, "RECIÉN", w / 2, 40, 20, "#7a3f8f"); words(g, "PICÁ", w / 2, 64, 20, "#7a3f8f"); g.strokeStyle = "#9a5fae"; for (let k = 1; k < 7; k++) { g.lineWidth = 4; g.beginPath(); g.arc(w / 2, 168, k * 7, 0, 7); g.stroke(); } })];
  for (const [i, z] of [3.05, 8.6].entries()) { r.box(3.35, 4.05, 0.35, 2.2, z - 0.06, z + 0.06, 0x4a3328); r.solid.tube([3.7, 0, z], [3.7, 3.05, z], 0.03, [GREY, 0, 0.4], 8); r.panel("-z", 3.7, 0.4, z - 0.07, 0.7, 1.75, totem[i]); r.panel("+z", 3.7, 0.4, z + 0.07, 0.7, 1.75, totem[1 - i]); r.block(3.35, 4.05, z - 0.08, z + 0.08, 2.2); }
  // columnas naranjas, barra, cajas y pantallas
  for (const [x, z] of [[2.7, 12.95], [X - 0.45, 12.95]]) { r.box(x, x + 0.45, 0, 3.05, z, z + 0.45, ORANGE); r.block(x, x + 0.45, z, z + 0.45, 3); }
  r.box(3.15, 10.95, 0, 1, 13.05, 13.6, 0x8d8f8f); r.box(3.15, 10.95, 0.08, 0.92, 13.01, 13.06, OAK); r.box(3.1, 11, 1, 1.05, 12.98, 13.65, 0xe7e4dc); r.block(3.1, 11, 12.98, 13.65);
  // paso a la cocina, cerrado con una pared de madera
  r.box(0.3, 2.7, 0, 3.05, 13.15, 13.3, WALNUT); r.block(0.1, 2.7, 13.1, 13.35, 3);
  for (const x of [4.6, 6.6, 8.6]) { r.box(x - 0.16, x + 0.16, 1.12, 1.38, 13.3, 13.35, 0x1d1e20); r.box(x - 0.03, x + 0.03, 1.05, 1.15, 13.32, 13.38, 0x1d1e20); }
  r.box(3.15, 10.95, 2.05, 3.05, 13.35, 13.5, WALNUT);
  const screen = (draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) => p.cell(300, 160, draw);
  const dish = (g: CanvasRenderingContext2D, x: number, y: number, n: string) => { burger(g, x, y, 21); words(g, n, x, y + 28, 15, "#4a2a18", TEXT); };
  [screen((g, w, h) => { fill("#f5f0e4")(g, w, h); g.fillStyle = "#e2502a"; g.fillRect(0, 0, w, 24); words(g, "HAMBURGUESAS · 7 €", w / 2, 13, 16, "#fff"); [["La Paco", 52], ["Doble", 150], ["Con pringá", 248]].forEach(([n, x]) => dish(g, x as number, 52, n as string)); [["Picante", 100], ["Serranito", 200]].forEach(([n, x]) => dish(g, x as number, 116, n as string)); }),
    screen((g, w, h) => { fill("#1d1613")(g, w, h); burger(g, 86, 86, 60); words(g, "LA GORDA", 218, 56, 24, "#fff"); words(g, "7 €", 218, 104, 42, "#f2b134"); }),
    screen((g, w, h) => { fill("#fbe3b0")(g, w, h); ["#e2502a", "#3d8f57", "#7a3f8f"].forEach((c, i) => cup(g, 50 + i * 62, 92, 36, c)); words(g, "2 €", 246, 68, 36, "#e2502a"); words(g, "refrescos", 246, 110, 22, "#4a2a18", TEXT); }),
    screen((g, w, h) => { fill("#e2502a")(g, w, h); words(g, "MENÚ", w / 2, 34, 28, "#fff"); words(g, "de la peña", w / 2, 66, 24, "#ffe2a8", TEXT); burger(g, 92, 118, 32); cup(g, 206, 118, 26, "#1f6b4a"); })].forEach((c, i) => r.panel("-z", 9.95 - i * 1.93, 2.0, 13.33, 1.86, 0.98, c, 1));
  const order = p.cell(190, 44, (g, w, h) => { fill("#8a5a34")(g, w, h); g.fillStyle = "#f6ead0"; g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, 20); g.fill(); paco(g, 24, 22, 17); words(g, "PIDE AQUÍ", 110, 23, 20, "#8a3a1c"); });
  r.panel("-z", v.order[0], 1.72, 13.32, 1.15, 0.27, order, 1);
  // cocina: planchas, campana, estantes y freidora
  r.box(3.2, 10.9, 0, 0.92, 16.4, Z, 0xaab0b2); r.box(3.2, 10.9, 0.92, 0.96, 16.35, Z, 0xd0d4d5); r.box(4, 8, 2.1, 2.6, 16.3, Z, 0xc2c7c9); r.box(8.4, 10.8, 1.5, 1.54, 16.9, Z, 0xc2c7c9); for (let i = 0; i < 9; i++) r.box(8.5 + i * 0.25, 8.62 + i * 0.25, 1.54, 1.72 + (i % 3) * 0.05, 17, 17.15, [0xc4342a, 0xf2c14a, 0xf3efe6][i % 3]); for (let i = 0; i < 6; i++) r.solid.blob(0.07, 0.025, 0.07, 4.6 + i * 0.5, 0.98, 16.75, [0x5b2f1c, 0, 0]);
  r.block(3.2, 10.9, 16.3, Z, 2);
  // quioscos para pedir y papelera
  const kiosk = p.cell(100, 170, (g, w, h) => { fill("#f5f0e4")(g, w, h); paco(g, 50, 40, 28); words(g, "Toca", 50, 88, 20, "#8a3a1c"); burger(g, 50, 128, 24); });
  for (const z of [4.3, 5.4]) { r.box(0.42, 0.55, 0, 1.95, z - 0.32, z + 0.32, BLACK); r.panel("+x", 0.56, 0.95, z, 0.56, 0.95, kiosk, 1); r.block(0.35, 0.6, z - 0.32, z + 0.32, 2); }
  r.box(2.6, 3.2, 0, 1.2, 6.9, 7.5, WALNUT); r.box(2.58, 3.22, 0.85, 1.02, 6.88, 7.52, BLACK); r.block(2.6, 3.2, 6.9, 7.5);
  // rótulos sobre madera, con el canto rojo por debajo
  const wide = p.cell(560, 76, (g, w, h) => { g.clearRect(0, 0, w, h); words(g, "PACO BURGER", w / 2, h / 2 + 3, 62, "#fff"); }), motto = p.cell(620, 62, (g, w, h) => { g.clearRect(0, 0, w, h); words(g, "A LA PLANCHA DESDE 1979", w / 2, h / 2 + 2, 42, "#fff", DISPLAY, w - 12); }), badge = p.cell(150, 150, (g) => { g.clearRect(0, 0, 150, 150); paco(g, 75, 75, 73); }), edge = p.cell(32, 32, fill("#cf2f2a"));
  for (const k of [0, 1] as const) r.sign(k, v.size[k] / 2, v.size[k] + 0.2, 2.74, 0.16, edge, 0.2);
  r.sign(0, 5.6, 4.1, 2.98, 0.556, wide); r.sign(0, 9.9, 0.66, 2.94, 0.66, badge); r.sign(0, 1.2, 1.5, 4.5, 1.5, badge, 0.16); r.sign(1, 4.9, 4.1, 2.98, 0.556, wide); r.sign(1, 11.4, 5.4, 2.98, 0.54, motto); for (const s of [1.6, 7.7, 15.6]) r.sign(1, s, 0.66, 2.94, 0.66, badge);
  const deal = p.cell(150, 220, (g, w, h) => { fill("#f3e3bd")(g, w, h); words(g, "Menú", w / 2, 30, 26, "#8a3a1c"); words(g, "ahorrito", w / 2, 58, 22, "#8a3a1c"); burger(g, w / 2, 122, 46); words(g, "7 €", w / 2, 190, 34, "#e2502a"); }), big = p.cell(200, 230, (g, w, h) => { fill("#a8402a")(g, w, h); burger(g, w / 2 + 14, h * 0.62, 76); words(g, "PARA TI, MIARMA", w / 2, 30, 19, "#fff"); });
  r.poster(0, 9.6, 1, 0.8, 1.17, deal); r.poster(0, 3.4, 1, 0.8, 1.17, deal); r.poster(1, 2.1, 1.1, 0.75, 1.1, deal); r.poster(1, 16.4, 0.4, 1.9, 2.18, big);
  r.panel("-x", 0.13, 0.36, 14.3, 2.1, 2.45, p.cell(200, 200, planks("#6a4228", 200, 25, 9)), 0.9);
  return { r, shirt: 0x5a3520, cap: 0xe2502a };
}

/** Qué monta cada local y cómo viste quien atiende: camisa y, si lleva, gorra. */
const DESIGN: Record<VenueId, (v: Venue, walls: Walls) => { r: Room; shirt: number; cap?: number }> = { pepepizza, pacoburger, mercao, beibi, lacaka, lili, menos, menos2, damas };

/** Locales en los que se puede entrar: su interior, quien los atiende y la clientela. */
export class Interiors {
  readonly group = new THREE.Group();
  /** Sombra de quien anda por dentro: la luz fija del local no la daría. */
  private shade: THREE.Mesh;
  private rooms: { /** Persiana, cuánto ha bajado y barreras de las puertas; local cerrado; gente con las manos arriba. */ shutter: THREE.Group; drop: number; gates: number[]; closed: boolean; held: boolean;  v: Venue; group: THREE.Group; guests: (Guest & { wx: number; wz: number; a: number })[]; clerk: Look; cx: number; cz: number; near: THREE.Mesh[]; shut: THREE.Mesh }[];

  constructor(private walls: Walls) {
    const c = document.createElement("canvas"), g = c.getContext("2d")!; c.width = c.height = 64;
    const soft = g.createRadialGradient(32, 32, 4, 32, 32, 32); soft.addColorStop(0, "rgba(0,0,0,.5)"); soft.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = soft; g.fillRect(0, 0, 64, 64);
    this.shade = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    this.group.add(this.shade);
    this.rooms = VENUES.map((v) => {
      const { r, shirt, cap } = DESIGN[v.id](v, walls), group = new THREE.Group(), [ux, uz] = axis(v, 0), [wx, wz] = axis(v, 1);
      const lit = r.solid.build(), p = lit.attributes.position, n = lit.attributes.normal, c = lit.attributes.color;
      for (let i = 0; i < p.count; i++) { const k = r.bake([p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)]); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); }
      // de lejos, cristal oscuro en vez de sala
      const dim = new Shape(); for (const k of [0, 1] as const) for (const [a, b] of [...panes(v, k), ...v.fronts[k].doors]) { const y0 = v.fronts[k].doors.some((d) => d[0] === a) ? 0 : (v.sill ?? 0.34) - 0.04, h = v.sign[0] - y0, m = (a + b) / 2; dim.box(k ? 0.04 : b - a, h, k ? b - a : 0.04, k ? 0.1 : m, y0 + h / 2, k ? m : 0.1, [0x2b3a40, 0, 0.3]); }
      const shut = new THREE.Mesh(dim.build(), finished(false)), glass = new THREE.Mesh(r.glass.build(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.16, depthWrite: false })), front = new THREE.Mesh(r.outside.build(), finished(false)), prints = r.prints.mesh();
      glass.renderOrder = 1; front.receiveShadow = true;
      const room = new THREE.Mesh(lit, new THREE.MeshBasicMaterial({ vertexColors: true }));
      const shutter = roller(v), gates = v.fronts.flatMap((f, k) => f.doors.map(([a, b]) => { const p = k ? toWorld(v, 0.05, a) : toWorld(v, a, 0.05), q = k ? toWorld(v, 0.05, b) : toWorld(v, b, 0.05), id = walls.add(p.x, p.z, q.x, q.z); walls.open(id, true); return id; }));
      group.add(room, prints, front, glass, shut, shutter);
      // los ejes siguen las dos fachadas reales, que no llegan a formar un ángulo recto
      group.matrixAutoUpdate = false; group.matrix.set(ux, 0, wx, v.corner[0], 0, 1, 0, v.level, uz, 0, wz, v.corner[1], 0, 0, 0, 1);
      this.group.add(group);
      const mid = toWorld(v, v.size[0] / 2, v.size[1] / 2), place = (g: Guest) => { const at = toWorld(v, g.x, g.z), [dx, dz] = WAY[g.to]; return { ...g, wx: at.x, wz: at.z, a: Math.atan2(-(ux * dx + wx * dz), -(uz * dx + wz * dz)) }; };
      return { shutter, gates, drop: 0, closed: false, held: false, v, group, near: [room, glass], shut, guests: r.guests.map(place), cx: mid.x, cz: mid.z, clerk: { skin: 0xd8a078, hair: 0x1d1510, top: shirt, legs: 0x26262a, shoes: 0x1c1a19, tall: 0.98, sleeve: 0xd8a078, extra: cap, parts: cap === undefined ? 0 : 1 << 1, girth: 1 } };
    });
  }

  private of(v: Venue) { return this.rooms.find((r) => r.v === v)!; }
  /** Ropa de quien atiende. */
  staff(v: Venue) { return this.of(v).clerk; }
  /** Todos con las manos en alto. */
  scare(v: Venue, on: boolean) { this.of(v).held = on; }
  /** Echa el cierre, o abre. */
  close(v: Venue, on: boolean) { const r = this.of(v); r.closed = on; if (!on) { r.drop = 0; for (const id of r.gates) this.walls.open(id, true); } }
  isClosed(v: Venue) { return this.of(v).closed; }
  /** Local cerrado ante cuya puerta está quien se encuentra en ese punto. */
  shutAt(x: number, z: number) { return this.rooms.find(({ v, closed }) => closed && v.fronts.some((f, k) => f.doors.some(([a, b]) => { const p = k ? toWorld(v, 0, (a + b) / 2) : toWorld(v, (a + b) / 2, 0); return Math.hypot(p.x - x, p.z - z) < 3.5; })))?.v ?? null; }

  /** Baja la persiana de los que cierran, cuando ya no queda nadie dentro. */
  update(dt: number, people: { x: number; z: number; dead?: number }[]) {
    for (const r of this.rooms) {
      if (!r.closed || r.drop === 1 || (!r.drop && people.some((p) => !p.dead && [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].some(([x, z]) => venueAt(p.x + x, p.z + z) === r.v)))) continue;
      if (!r.drop) for (const id of r.gates) this.walls.open(id, false);
      r.drop = Math.min(1, r.drop + dt / 1.6);
    }
  }

  /** Local en cuyo mostrador está quien se encuentra en ese punto. El banco no vende nada. */
  serving(x: number, z: number) { return VENUES.find((v) => { const r = this.of(v); if (r.closed || r.held || v.atms) return false; const o = toWorld(v, ...v.order); return Math.hypot(o.x - x, o.z - z) < 1.5; }) ?? null; }

  draw(h: Humans, eye: { x: number; z: number }, who: { x: number; z: number }, indoors: Venue | null) {
    this.shade.visible = !!indoors;
    if (indoors) this.shade.position.set(who.x, indoors.level + 0.02, who.z);
    for (const { v, group, near, shut, guests, clerk, cx, cz, shutter, drop, closed, held } of this.rooms) {
      const d = Math.hypot(cx - eye.x, cz - eye.z);
      group.visible = d < 450; shut.visible = d >= SEEN || drop === 1; for (const m of near) m.visible = !shut.visible;
      shutter.visible = drop > 0 && d < 250; shutter.children.forEach((o) => { o.scale.y = Math.max(0.02, drop); });
      if (d > PEOPLE || closed) continue;
      for (const g of guests) h.draw(g.wx, v.level, g.wz, g.a, g.look, g.stands ? "walk" : "sit", 0, 0, 0, held ? UP : undefined);
      const c = toWorld(v, ...v.clerk), o = toWorld(v, ...v.order), t = Math.hypot(who.x - c.x, who.z - c.z) < 7 ? who : o;
      h.draw(c.x, v.level, c.z, Math.atan2(-(t.x - c.x), -(t.z - c.z)), clerk, "walk", 0, 0, 0, held ? UP : undefined);
    }
  }
}
const UP: Hold = { grip: "up", aim: 0, pitch: 0, kick: 0, swing: 0, reload: 0 };

/** Persiana metálica de cada puerta, con su cartel. Cuelga del dintel: al encogerla en vertical, sube. */
function roller(v: Venue) {
  const group = new THREE.Group(), top = v.sign[0], s = new Shape(), c = document.createElement("canvas"), g = c.getContext("2d")!;
  c.width = 512; c.height = 256; g.textAlign = "center"; g.textBaseline = "middle"; fill("#f4efe2")(g, 512, 256); g.fillStyle = "#b8202c"; g.fillRect(0, 0, 512, 160); words(g, "CERRADO", 256, 86, 84, "#fff", DISPLAY, 470); words(g, "Disculpen las molestias", 256, 208, 50, "#2a2118", TEXT, 470);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const sheet = new THREE.MeshLambertMaterial({ map });
  v.fronts.forEach((f, k) => { for (const [a, b] of f.doors) {
    const put = (s0: number, s1: number, y0: number, y1: number, d0: number, d1: number, color: number) => (k ? s.box(d1 - d0, y1 - y0, s1 - s0, (d0 + d1) / 2, (y0 + y1) / 2 - top, (s0 + s1) / 2, [color, 0, 0.35]) : s.box(s1 - s0, y1 - y0, d1 - d0, (s0 + s1) / 2, (y0 + y1) / 2 - top, (d0 + d1) / 2, [color, 0, 0.35]));
    for (let y = 0; y < top - 0.01; y += 0.12) put(a, b, y, Math.min(top, y + 0.112), y % 0.24 < 0.12 ? -0.005 : -0.015, 0.05, y < 0.1 ? 0x5d6266 : 0x9a9fa2);
    const sign = new THREE.PlaneGeometry(1.1, 0.55), m = (a + b) / 2; sign.rotateY(k ? -Math.PI / 2 : Math.PI); sign.translate(k ? -0.03 : m, 1.5 - top, k ? m : -0.03);
    const mesh = new THREE.Mesh(sign, sheet); mesh.position.y = top; group.add(mesh);
  } });
  const slats = new THREE.Mesh(s.build(), finished(false)); slats.position.y = top; group.add(slats); group.visible = false;
  return group;
}
