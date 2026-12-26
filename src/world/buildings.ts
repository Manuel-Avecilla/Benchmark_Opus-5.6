import * as THREE from "three";
import { random } from "../core/math";
import { Surface, type Building, type Deck, type Terrain, type WorldInfo } from "./data";
import { Tex } from "./textures";
import type { Walls } from "./collision";
import type { Solid } from "./layer";
import { LOOKS, type Look } from "./looks";
import type { Cap } from "../map/edits";
import { fall, peakOf } from "./roofs";
import { faceKey, faceOf, ROOFS, type Dress, type Skin } from "./skins";
import { axis, frontOn, panes } from "./venues";

const enum Kind { House, Block, Shop, School, Hall, Annex }
const PALETTE: Record<number, string[]> = {
  [Kind.House]: ["#f7f3ea", "#f4ecd9", "#efe0bd", "#f3efe6", "#e9d3a4", "#f0e3cf"],
  [Kind.Block]: ["#f1e8d6", "#ead3ae", "#e0b797", "#f4f0e6", "#d3a184", "#ecdfc8"],
  [Kind.Shop]: ["#e8e4da", "#d8cbb4", "#cfd3d4"],
  [Kind.School]: ["#f0e6cf", "#e2b98c", "#ece8dd"],
  [Kind.Hall]: ["#d5d6d3", "#c4cbd0", "#dcd6c8"],
  [Kind.Annex]: ["#efe9dc", "#e4dccb"],
};
/** Tonos de ladrillo visto. */
const BRICKS = ["#b86f4c", "#c4855c", "#a85f45", "#c99a70"];
const SHOPS = [Tex.ShopA, Tex.ShopB, Tex.ShopC, Tex.ShopD, Tex.Shutter];
const FLOOR = 3;

/** Acumula triángulos con el formato de vértice de worldMaterial. */
class Batch {
  pos: number[] = []; uv: number[] = []; layer: number[] = []; tint: number[] = []; idx: number[] = [];
  private r = 1; private g = 1; private b = 1; private tex = 0;

  paint(color: THREE.Color, tex: Tex) { this.r = color.r; this.g = color.g; this.b = color.b; this.tex = tex; return this; }
  vertex(x: number, y: number, z: number, u: number, v: number) {
    this.pos.push(x, y, z); this.uv.push(u, v); this.layer.push(this.tex); this.tint.push(this.r, this.g, this.b);
    return this.pos.length / 3 - 1;
  }
  /** Por debajo de esta altura no se levanta muro: es el hueco de un local. */
  low = -Infinity;
  /** Rectángulo vertical de a a b. Con el sentido de los anillos exteriores, la cara mira hacia fuera. */
  wall(ax: number, az: number, bx: number, bz: number, y0: number, y1: number, u: number, v: number) {
    const v0 = y0 < this.low ? (v * (this.low - y0)) / (y1 - y0) : 0;
    y0 = Math.max(y0, this.low);
    if (y1 <= y0) return;
    const i = this.vertex(ax, y0, az, 0, v0);
    this.vertex(bx, y0, bz, u, v0); this.vertex(bx, y1, bz, u, v); this.vertex(ax, y1, az, 0, v);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  tri(a: number[], b: number[], c: number[], scale: number, axis: [number, number], below = false) {
    const base = this.pos.length / 3;
    for (const p of [a, b, c]) {
      const along = p[0] * axis[0] + p[2] * axis[1], across = -p[0] * axis[1] + p[2] * axis[0];
      this.vertex(p[0], p[1], p[2], along / scale, across / scale);
    }
    // orientada hacia arriba o, si se ve desde la calle, hacia abajo
    const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    if (up > 0 !== below) this.idx.push(base, base + 1, base + 2); else this.idx.push(base, base + 2, base + 1);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("wuv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("layer", new THREE.BufferAttribute(new Uint8Array(this.layer), 1));
    g.setAttribute("tint", new THREE.BufferAttribute(new Uint8Array(this.tint.map((v) => Math.min(255, Math.round(v * 255)))), 3, true));
    g.setIndex(this.idx);
    return g;
  }
}
/** Color de cubierta: la ortofoto las da apagadas; `vivid` las aviva. Las de los edificios con modelo propio ya vienen elegidas. */
const tone = ([r, g, b]: number[], vivid: number, light: number) => { const m = (r + g + b) / 3, f = (v: number) => Math.max(0, Math.min(1, (m + (v - m) * vivid) * light / 255)); return new THREE.Color(f(r), f(g), f(b)); };
const srgb = (hex: string) => { const c = new THREE.Color(); c.setStyle(hex, THREE.LinearSRGBColorSpace); return c; };

/** Lo que distingue a un edificio de los demás, sacado de su posición: sirve de clave aunque el mapa se vuelva a generar. */
export const buildingKey = ({ r: [r], b, key }: Building) => key ?? `e:${r[0]},${r[1]},${r[2]},${r[3]},${r.length}${b === undefined ? "" : `,${b}`}`;

export function buildingsGeometry(list: Building[], walls: Solid, dresses: Map<string, Dress>): THREE.BufferGeometry | null {
  if (!list.length) return null;
  const batch = new Batch();
  for (const b of list) addBuilding(batch, b, walls, dresses.size ? dresses.get(buildingKey(b)) : undefined);
  return batch.geometry();
}

/** Cubiertas y fuentes de los edificios emblemáticos. */
export function landmarksGeometry({ solids, basins, rounds }: WorldInfo["landmarks"], walls: Walls) {
  const batch = new Batch();
  const prism = (ring: number[][], y: number, h: number, side: THREE.Color, top: THREE.Color, tex: Tex, windows = false) => {
    let area = 0;
    ring.forEach(([x, z], i) => { const q = ring[(i + 1) % ring.length]; area += x * q[1] - q[0] * z; });
    const out = area < 0 ? ring : [...ring].reverse();
    if (h) out.forEach((p, i) => { const q = out[(i + 1) % out.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]); const lit = windows && len > 3; batch.paint(side, lit ? Tex.WinSmall : Tex.Plain).wall(p[0], p[1], q[0], q[1], y, y + h, lit ? Math.round(len / 3) : len / 3, lit ? 1 : h / 3); });
    flatRoof(batch.paint(top, tex), [out], y + h + (h ? 0 : 0.04), false);
  };
  for (const s of solids) {
    const shade = (v: number[]) => new THREE.Color(v[0] / 255, v[1] / 255, v[2] / 255).multiplyScalar(1.12), ring = Array.from({ length: s.r.length / 2 }, (_, i) => [s.r[2 * i], s.r[2 * i + 1]]);
    prism(ring, s.y, s.h, shade(s.c), shade(s.top ?? s.c), s.m === "metal" ? Tex.RoofMetal : Tex.RoofFlat, !!s.w);
  }
  for (const r of rounds) {
    const N = 20, tex = r.tex === "metal" ? Tex.RoofMetal : Tex.Lattice, cos = Math.cos(r.a), sin = Math.sin(r.a);
    batch.paint(new THREE.Color(r.c[0] / 255, r.c[1] / 255, r.c[2] / 255), tex);
    const at = ([k, h]: [number, number], i: number) => {
      const u = Math.cos(i * 2 * Math.PI / N) * r.rx * k, v = Math.sin(i * 2 * Math.PI / N) * r.rz * k;
      return [r.x + u * cos - v * sin, r.y + h, r.z + u * sin + v * cos];
    };
    for (let s = 0; s + 1 < r.p.length; s++) for (let i = 0; i < N; i++) {
      const quad = [at(r.p[s], i + 1), at(r.p[s], i), at(r.p[s + 1], i), at(r.p[s + 1], i + 1)];
      const b = quad.map((q, j) => batch.vertex(q[0], q[1], q[2], i + (j === 1 || j === 2 ? 1 : 0), j > 1 ? 1 : 0));
      batch.idx.push(b[0], b[1], b[2], b[0], b[2], b[3]);
    }
  }
  const stone = srgb("#d8d0c0"), water = srgb("#ffffff"), circle = (x: number, z: number, r: number) => Array.from({ length: 16 }, (_, i) => [x + Math.cos(i * Math.PI / 8) * r, z + Math.sin(i * Math.PI / 8) * r]);
  for (const b of basins) {
    const edge = circle(b.x, b.z, b.r);
    prism(edge, b.y - 0.3, 0.8, stone, stone, Tex.Plain);
    prism(circle(b.x, b.z, b.r - 0.45), b.y + 0.5, 0, stone, water, Tex.Water);
    prism(circle(b.x, b.z, 0.7), b.y + 0.4, 0.9, stone, stone, Tex.Plain);
    edge.forEach((p, i) => { const q = edge[(i + 1) % edge.length]; walls.add(p[0], p[1], q[0], q[1]); });
  }
  return batch.geometry();
}

/** Puentes: calzada, laterales, petos y pilas, con colisiones según la altura. */
export function decksGeometry(decks: Deck[], terrain: Terrain, walls: Walls) {
  const batch = new Batch(), white = srgb("#ffffff"), stone = srgb("#cdc6b8");
  for (const d of decks) {
    if (d.foot) continue;
    const n = d.y.length, side = (i: number, k: number) => {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = d.p[2 * b] - d.p[2 * a], dz = d.p[2 * b + 1] - d.p[2 * a + 1], l = Math.hypot(dx, dz);
      return [d.p[2 * i] - (dz / l) * k * d.w / 2, d.p[2 * i + 1] + (dx / l) * k * d.w / 2];
    };
    for (let i = 0; i < n - 1; i++) {
      const L0 = side(i, -1), L1 = side(i + 1, -1), R0 = side(i, 1), R1 = side(i + 1, 1), y0 = d.y[i] + 0.02, y1 = d.y[i + 1] + 0.02;
      const P = (v: number[], y: number) => [v[0], y, v[1]];
      batch.paint(white, Tex.Asphalt);
      batch.tri(P(L0, y0), P(R0, y0), P(R1, y1), 6, [1, 0]); batch.tri(P(L0, y0), P(R1, y1), P(L1, y1), 6, [1, 0]);
      const open = i >= d.o[0] && i < d.o[1], ground = Math.min(terrain.bare(...(L0 as [number, number])), terrain.bare(...(R0 as [number, number])), terrain.bare(...(L1 as [number, number])), terrain.bare(...(R1 as [number, number])));
      const high = d.y[i] - ground > 0.45 || d.y[i + 1] - ground > 0.45, rail = high ? 0.85 : 0;
      batch.paint(stone, Tex.Plain);
      for (const [a, b, ya, yb] of [[R0, R1, y0, y1], [L1, L0, y1, y0]] as [number[], number[], number, number][]) {
        // a la derecha de la marcha la cara exterior mira hacia fuera; se dibuja también la interior
        const quad = (p: number[], q: number[], p0: number, q0: number, p1: number, q1: number) => {
          const v = batch.vertex(p[0], p0, p[1], 0, 0);
          batch.vertex(q[0], q0, q[1], 1.6, 0); batch.vertex(q[0], q1, q[1], 1.6, 0.4); batch.vertex(p[0], p1, p[1], 0, 0.4);
          batch.idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
        };
        const bottomA = open ? ya - 0.55 : ground - 0.4, bottomB = open ? yb - 0.55 : ground - 0.4;
        quad(a, b, bottomA, bottomB, ya + rail, yb + rail);
        quad(b, a, bottomB, bottomA, yb + rail, ya + rail);
        const top = Math.max(ya, yb) + 3;
        if (high) walls.add(a[0], a[1], b[0], b[1], open ? Math.min(ya, yb) - 1.2 : -999, top);
      }
      if (open) {
        const v = batch.vertex(L0[0], y0 - 0.55, L0[1], 0, 0);
        batch.vertex(R0[0], y0 - 0.55, R0[1], 1, 0); batch.vertex(R1[0], y1 - 0.55, R1[1], 1, 1); batch.vertex(L1[0], y1 - 0.55, L1[1], 0, 1);
        batch.idx.push(v, v + 2, v + 1, v, v + 3, v + 2, v, v + 1, v + 2, v, v + 2, v + 3);
      }
    }
    // estribos: cierran el terraplén en los extremos del vano
    for (const [i, flip] of [[d.o[0], 1], [d.o[1], -1]]) {
      const a = side(i, flip), b = side(i, -flip), g = terrain.bare(d.p[2 * i], d.p[2 * i + 1]) - 0.5;
      batch.paint(stone, Tex.Plain).wall(a[0], a[1], b[0], b[1], g, d.y[i], d.w / 3, 1.5);
      batch.wall(b[0], b[1], a[0], a[1], g, d.y[i], d.w / 3, 1.5);
      walls.add(a[0], a[1], b[0], b[1], -999, d.y[i] - 1.2);
    }
    if (d.o[1] - d.o[0] > 5) {
      const m = Math.round((d.o[0] + d.o[1]) / 2), g = terrain.bare(d.p[2 * m], d.p[2 * m + 1]) - 0.5;
      for (const k of [-0.6, 0.6]) {
        const [x, z] = side(m, k);
        post(batch, x, z, g, d.y[m] - 0.5, 0.45, walls);
      }
    }
  }
  return batch.geometry();
}

/** Pasarela peatonal: tablero cubierto, rampas y escaleras con celosía. */
export function footbridgeGeometry({ decks, rails }: WorldInfo, terrain: Terrain, walls: Walls) {
  const batch = new Batch(), slab = srgb("#c9c5ba"), steel = srgb("#dfe1de"), SLAB = 0.35, ROOF = 2.9;
  for (const d of decks) {
    if (!d.foot) continue;
    for (let i = 0, run = 0; i < d.y.length - 1; i++) {
      const ax = d.p[2 * i], az = d.p[2 * i + 1], bx = d.p[2 * i + 2], bz = d.p[2 * i + 3], l = Math.hypot(bx - ax, bz - az) || 1, r = d.w / 2;
      const nx = -(bz - az) / l * r, nz = (bx - ax) / l * r, ex = (bx - ax) / l * r, ez = (bz - az) / l * r;
      // cada tramo se alarga medio ancho: así cierran las esquinas de los descansillos
      const first = i === 0 || turn(d, i), last = i === d.y.length - 2 || turn(d, i + 1);
      const A = [ax - (first ? ex : 0), az - (first ? ez : 0)], B = [bx + (last ? ex : 0), bz + (last ? ez : 0)];
      const plate = (up: number, color: THREE.Color, tex: Tex, below: boolean) => {
        const c = [[A[0] + nx, d.y[i] + up, A[1] + nz], [A[0] - nx, d.y[i] + up, A[1] - nz], [B[0] - nx, d.y[i + 1] + up, B[1] - nz], [B[0] + nx, d.y[i + 1] + up, B[1] + nz]];
        batch.paint(color, tex);
        const v = c.map((p, k) => batch.vertex(p[0], p[1], p[2], k % 3 ? 1 : 0, k > 1 ? 1 : 0));
        if (below) batch.idx.push(v[0], v[2], v[1], v[0], v[3], v[2]); else batch.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]);
      };
      plate(0.03, slab, Tex.Sidewalk, false); plate(-SLAB, slab, Tex.Plain, true);
      if (d.foot === 1) { plate(ROOF + 0.12, steel, Tex.RoofMetal, false); plate(ROOF, steel, Tex.Plain, true); }
      run += l;
      const g = terrain.bare(ax, az);
      if (run > 9 && d.y[i] - g > 1.2 && terrain.surface(ax, az) !== Surface.Asphalt) { run = 0; post(batch.paint(slab, Tex.Plain), ax, az, g - 0.4, d.y[i] - SLAB, 0.3, walls); }
    }
  }
  const roofed = (x: number, z: number) => decks.some((d) => d.foot === 1 && inStrip(d, x, z));
  for (const [ax, az, ya, bx, bz, yb] of rails) {
    const cover = roofed(ax, az) && roofed(bx, bz), len = Math.hypot(bx - ax, bz - az);
    const band = (lo: number, hi: number, color: THREE.Color, tex: Tex, u: number, v: number) => {
      batch.paint(color, tex);
      for (const [px, pz, py, qx, qz, qy] of [[ax, az, ya, bx, bz, yb], [bx, bz, yb, ax, az, ya]]) {
        const k = batch.vertex(px, py + lo, pz, 0, 0);
        batch.vertex(qx, qy + lo, qz, u, 0); batch.vertex(qx, qy + hi, qz, u, v); batch.vertex(px, py + hi, pz, 0, v);
        batch.idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
      }
    };
    band(-SLAB, 0.1, slab, Tex.Plain, len / 3, 0.1);
    band(0.1, 1.1, steel, Tex.Louvre, len, 0.4);
    if (cover) { band(ROOF - 0.25, ROOF + 0.12, steel, Tex.Plain, 1, 0.1); post(batch.paint(steel, Tex.Plain), ax, az, ya, ya + ROOF, 0.06); }
    // también corta el paso por debajo donde no hay altura para una persona
    walls.add(ax, az, bx, bz, Math.min(ya, yb) - 2, Math.max(ya, yb) + 1.1);
  }
  return batch.geometry();
}
/** ¿Cambia de dirección el eje en el punto i? */
function turn({ p }: Deck, i: number) {
  const ax = p[2 * i] - p[2 * i - 2], az = p[2 * i + 1] - p[2 * i - 1], bx = p[2 * i + 2] - p[2 * i], bz = p[2 * i + 3] - p[2 * i + 1];
  return Math.abs(ax * bz - az * bx) > 0.2 * Math.hypot(ax, az) * Math.hypot(bx, bz);
}
function inStrip({ p, w }: Deck, x: number, z: number) {
  const n = p.length, dx = p[n - 2] - p[0], dz = p[n - 1] - p[1], l = Math.hypot(dx, dz), s = ((x - p[0]) * dx + (z - p[1]) * dz) / l;
  return s > -w && s < l + w && Math.abs((x - p[0]) * dz - (z - p[1]) * dx) / l < w / 2 + 0.2;
}
/** Pilar cuadrado de medio lado `r`. */
function post(batch: Batch, x: number, z: number, y0: number, y1: number, r: number, walls?: Solid) {
  const c = [[x - r, z + r], [x + r, z + r], [x + r, z - r], [x - r, z - r]];
  c.forEach((p, j) => { const q = c[(j + 1) % 4]; batch.wall(p[0], p[1], q[0], q[1], y0, y1, 0.3, 1.5); walls?.add(p[0], p[1], q[0], q[1], -999, y1 - 1.2); });
}

/** Una arista de fachada: entera o, si en ella hay un local con interior, el resto y el hueco, con sus pilares y su dintel de ladrillo. */
function split(batch: Batch, i: number, a: number[], b: number[], ground: boolean): [i: number, ax: number, az: number, bx: number, bz: number, hole: number][] {
  const f = ground ? frontOn(a[0], a[1], b[0], b[1]) : null;
  if (!f) return [[i, a[0], a[1], b[0], b[1], -Infinity]];
  const { v, k, starts } = f, [dx, dz] = axis(v, k), at = (s: number) => [v.corner[0] + dx * s, v.corner[1] + dz * s], far = starts ? b : a, L = Math.min(v.size[k], Math.hypot(far[0] - v.corner[0], far[1] - v.corner[1])), end = at(L);
  batch.paint(srgb(v.brick), v.stone ? Tex.Granite : v.plain ? Tex.Plain : Tex.BrickWall);
  const brick = (s: number, e: number, y0: number, y1: number) => { const [p, q] = starts ? [at(s), at(e)] : [at(e), at(s)]; batch.wall(p[0], p[1], q[0], q[1], v.level + y0, v.level + y1, (e - s) / 3, (y1 - y0) / 3); };
  for (const [s, e] of v.fronts[k].piers) if (s < L) brick(s, Math.min(e, L), -1.2, v.sign[1]);
  for (const [s, e] of panes(v, k)) brick(s, e, -1.2, (v.sill ?? 0.34) - 0.02);
  brick(0, L, v.sign[1], v.top);
  // el frente puede empezar en una esquina o a mitad de la fachada
  const snap = (p: number[], q: number[]) => (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.4 ? q : p), [p, q] = starts ? [snap(at(0), a), snap(end, b)] : [snap(end, a), snap(at(0), b)];
  return [[i, a[0], a[1], p[0], p[1], -Infinity], [i, p[0], p[1], q[0], q[1], v.level + v.top], [i, q[0], q[1], b[0], b[1], -Infinity]];
}

/** Aspecto que le toca a un edificio por su tipo, su promoción y su semilla. `rnd` y `own` siguen sorteando desde donde lo deja. */
function traits(b: Building) {
  const look = b.l ? LOOKS[b.l] : undefined, rnd = random(b.s);
  // el estilo es de la promoción; dentro de ella, alguna casa se sale de la norma
  const row = random(b.y ?? b.s), pick = b.k === Kind.House && rnd() < 0.22 ? rnd : row;
  const brick = b.k === Kind.Block && row() < 0.45;
  const palette = brick ? BRICKS : PALETTE[b.k], [x, z] = (b.from ?? b).r[0], own = random(b.s + x * 7 + z * 13);
  const wall = b.w ?? (look ? look.wall[Math.floor(own() * look.wall.length)] : palette[Math.floor(pick() * palette.length)]);
  const model = row();
  const shops = b.k === Kind.Shop || (b.k === Kind.Block && row() < 0.4);
  const ground = b.k === Kind.House ? (row() < 0.5 ? Tex.HouseGarage : Tex.HouseDoor) : b.k === Kind.School ? Tex.PairWin : brick ? Tex.BrickPortal : Tex.BlockPortal;
  const upper = b.k === Kind.House ? (model < 0.3 ? Tex.HouseUp : model < 0.55 ? Tex.HouseUpB : model < 0.78 ? Tex.HouseUpC : Tex.HouseUpD) : brick ? (model < 0.5 ? Tex.BrickUp : Tex.BrickUpB) : b.k === Kind.Block ? (model < 0.4 ? Tex.BlockUp : model < 0.7 ? Tex.BlockUpB : Tex.BlockUpC) : Tex.PairWin;
  return { look, rnd, own, brick, wall, model, shops, upper, ground };
}
type Traits = ReturnType<typeof traits>;

const restyled = (s: Skin) => !!(s.win || s.low || s.bay);
/** Fachada de una pared con lo elegido a mano. Sin texturas ni promoción de por medio no hay: vale la que sale por el tipo de edificio. */
function outfit(b: Building, t: Traits, s: Dress): Look | undefined {
  const { look } = t;
  if (!restyled(s)) return look && { ...look, trim: s.trim ?? look.trim, side: s.wall && look.side ? [s.wall] : look.side, groundWall: s.base ?? (s.wall ? undefined : look.groundWall) };
  const plain = b.k === Kind.Annex ? Tex.Plain : b.k === Kind.Hall ? Tex.Hall : undefined;
  const base: Look = look ?? { wall: [], win: plain ?? t.upper, ground: plain ?? t.ground, shops: t.shops, step: b.k === Kind.House ? 5.5 : b.k === Kind.School ? 6 : b.k === Kind.Hall ? 4 : 5 };
  return {
    ...base, trim: s.trim ?? base.trim, win: faceOf(s.win) ?? base.win, ground: faceOf(s.low) ?? base.ground, shops: s.low ? false : base.shops, side: s.win ? undefined : s.wall && base.side ? [s.wall] : base.side,
    groundWall: s.base ?? (s.wall ? undefined : base.groundWall), ...(s.bay === "no" ? { bay: undefined, every: undefined, corners: undefined } : s.bay ? { bay: faceOf(s.bay), every: base.every ?? 3 } : {}),
  };
}
/** Una nave de una sola planta muy alta se reparte en plantas cuando se le elige la fachada: si no, una ventana la ocuparía entera. */
const lofty = (b: Building) => b.f <= 1 && b.b === undefined && b.t - (b.sill ?? b.g) > 5.2;
const storeys = (b: Building, y0: number, d: Dress) => (lofty(b) && [d, ...Object.values(d.sides ?? {})].some(restyled) ? Math.round((b.t - y0) / 3.2) : Math.max(1, b.f));

/** Cómo está ahora una pared de un edificio, para enseñarlo. */
export function facade(b: Building, d: Dress, edge?: number): Required<Pick<Skin, "wall" | "base">> & { win?: string; low?: string; bay: string; trim: string; roof: string; top: string; /** Tiene plantas altas; solo tiene plantas altas, porque está en el aire. */ tall: boolean; only: boolean } {
  const seen = d.look ? { ...b, l: d.look, w: undefined } : b, t = traits(seen), s = { ...d, ...(edge === undefined ? {} : d.sides?.[edge]) }, look = outfit(seen, t, s), wall = s.wall ?? t.wall, hall = b.k === Kind.Hall ? Tex.Hall : b.k === Kind.Annex ? Tex.Plain : undefined;
  return {
    wall, base: look?.groundWall ?? s.base ?? wall, win: faceKey(look?.win ?? hall ?? t.upper), low: look?.shops || (!look && t.shops) ? undefined : faceKey(look?.ground ?? hall ?? t.ground), bay: faceKey(look?.bay) ?? "no",
    roof: d.roof ?? b.m ?? cover(b), top: d.top ?? `#${roofColor(seen).getHexString(THREE.LinearSRGBColorSpace)}`, trim: look?.trim ?? d.trim ?? wall, tall: b.f > 1 || lofty(b) || b.b !== undefined, only: b.b !== undefined,
  };
}
const reddish = (b: Building) => b.c[0] > b.c[2] * 1.22;
const roofColor = (b: Building) => (b.l || b.m ? tone(b.c, 1, 1.13) : tone(b.c, 1.6, b.k === Kind.House ? 1.26 : 1.2));
const cover = (b: Building) => (b.flat ? (b.k === Kind.Hall ? "metal" : "flat") : b.q ? "tile" : b.k === Kind.Hall ? "metal" : reddish(b) && (b.k === Kind.School || b.k === Kind.House) ? "tile" : "flat");

/** Lo que ha crecido un edificio al que se le ha cambiado el alto. */
const grown = ({ t, b = 0, from, sill }: Building) => (from ? t - from.t - (b - (from.b ?? 0)) - (sill === undefined ? 0 : sill - from.g) : 0);

const parapetOf = (b: Building) => b.a ?? (b.k === Kind.Annex || b.k === Kind.Hall ? 0.2 : 0.8);
/** Las casas de planta rectangular con la cubierta rojiza llevan tejado a dos aguas: dónde empieza su cumbrera, o nulo si no lo tienen. */
function housetop(b: Building, rings: number[][][]) {
  const four = b.k === Kind.House && reddish(b) && rings.length === 1 && !b.flat && !b.q ? corners(rings[0]) : null, eaves = four ? four.map((i) => rings[0][i]) : rings[0];
  return { eaves, ridge: four ? ridgeOf(eaves, b.p && four.map((i) => b.p![i])) : null };
}
/** Tejado que tiene un edificio: su tipo, lo que sube y, a dos aguas, hacia dónde cae. */
export function capOf(b: Building): Cap {
  const turn = (x: number, z: number) => Math.round((((Math.atan2(z, x) * 180) / Math.PI + 360) % 360) * 10) / 10;
  if (b.q) return { k: b.u ? "dos" : "cuatro", h: Math.round(peakOf(b.q) * 100) / 100, ...(b.u ? { a: turn(...fall(b.q)) } : {}) };
  const { ridge, eaves: q } = housetop(b, b.r.map((r) => Array.from({ length: r.length / 2 }, (_, i) => [r[2 * i] / 10, r[2 * i + 1] / 10])));
  if (ridge === null) return { k: "plano", h: parapetOf(b) };
  const [m, n] = [q[ridge % 4], q[(ridge + 1) % 4]], span = Math.hypot(n[0] - m[0], n[1] - m[1]);
  return { k: "dos", h: Math.round(Math.min(2.2, span * 0.2) * 100) / 100, a: turn(n[0] - m[0], n[1] - m[1]) };
}

function addBuilding(batch: Batch, b: Building, walls: Solid, d?: Dress) {
  if (d?.look) b = { ...b, l: d.look, w: undefined };
  const all = traits(b), { rnd, own, brick, model, shops, upper, ground } = all, color = srgb(all.wall);
  /** Acabado de cada pared: el del edificio o, si se ha cambiado, el suyo. */
  const finish = (s: Dress) => { const wall = s.wall ? srgb(s.wall) : color; return { look: outfit(b, all, s), wall, low: s.base ? srgb(s.base) : wall, top: s.trim ? srgb(s.trim) : wall }; };
  const whole = d ? finish(d) : { look: all.look, wall: color, low: color, top: color }, { look, wall: wallColor } = whole;
  const roof = d?.top ? srgb(d.top) : roofColor(b), roofed = d?.roof ?? b.m;
  const red = reddish(b);
  const rings = b.r.map((r) => Array.from({ length: r.length / 2 }, (_, i) => [r[2 * i] / 10, r[2 * i + 1] / 10]));
  const y0 = b.b ?? b.sill ?? b.g;
  const parapet = parapetOf(b), { ridge, eaves } = housetop(b, rings);
  // la planta baja llega hasta el suelo aunque haya desnivel
  const floors = storeys(b, y0, d ?? {});
  const pitched = ridge !== null || !!b.q, eave = b.t - (pitched ? 0.2 : parapet);
  const upperBase = b.b ? y0 : Math.max(y0 + 1, eave - (look?.rise !== undefined ? look.rise + grown(b) : (floors - 1) * (floors === Math.max(1, b.f) ? FLOOR : (eave - y0) / floors)));

  let first = 0;
  for (const ring of rings) {
    for (const [i, ax, az, bx, bz, hole] of ring.flatMap((p, i) => split(batch, i, p, ring[(i + 1) % ring.length], b.b === undefined))) {
      const len = Math.hypot(bx - ax, bz - az), e = first + i;
      if (len < 0.05) continue;
      const party = b.p?.[e] === 1, blind = b.p?.[e] === 3 && !d?.sides?.[e];
      const edge = d?.sides?.[e], { look: face, wall: paint, low, top } = edge ? finish({ ...d, ...edge }) : whole;
      batch.low = hole;
      if ((!party || b.bare) && b.b === undefined && hole === -Infinity) { if (b.air) walls.add(ax, az, bx, bz, y0 - 1.7, b.t); else walls.add(ax, az, bx, bz); }
      // zócalo de un edificio elevado
      if (y0 > b.g && b.b === undefined && !b.air) batch.paint(face?.groundWall ? srgb(face.groundWall) : low, Tex.Plain).wall(ax, az, bx, bz, b.g, y0, len / 3, (y0 - b.g) / 3);
      if (face && !party && !blind && len >= 2.2) {
        lookFacade(batch, face, face.court && b.p?.[e] === 2 && paint === color ? srgb(face.court) : paint, b, own, [ax, az, bx, bz, len], y0, upperBase, eave, floors, [[ax, az, 0, ring.length - 1], [bx, bz, 1, 1]].map(([x, z, k, d]) => ring[(i + k) % ring.length][0] === x && ring[(i + k) % ring.length][1] === z && b.p?.[first + (i + d) % ring.length] !== 1));
      } else if (party || blind || len < 2.2 || b.k === Kind.Annex) {
        batch.paint(paint, Tex.Plain).wall(ax, az, bx, bz, party && !b.bare ? Math.max(y0, b.t - 5) : y0, b.t, len / 3, (b.t - y0) / 3);
      } else if (b.k === Kind.Hall) {
        batch.paint(paint, Tex.Hall).wall(ax, az, bx, bz, y0, b.t, Math.round(len / 4), 1);
      } else {
        const n = Math.max(1, Math.round(len / (b.k === Kind.School ? 6 : b.k === Kind.Block ? 5 : 5.5)));
        if (b.b === undefined && shops) {
          // cada local tiene su propio escaparate
          for (let j = 0; j < n; j++) batch.paint(low, SHOPS[Math.floor(rnd() * SHOPS.length)]).wall(ax + (bx - ax) * j / n, az + (bz - az) * j / n, ax + (bx - ax) * (j + 1) / n, az + (bz - az) * (j + 1) / n, y0, upperBase, 1, 1);
        } else if (b.b === undefined) batch.paint(low, ground).wall(ax, az, bx, bz, y0, upperBase, n, 1);
        if (floors > 1) batch.paint(paint, upper).wall(ax, az, bx, bz, upperBase, eave, n, b.b ? Math.max(1, Math.round((eave - y0) / FLOOR)) : floors - 1);
        batch.paint(top, Tex.Plain).wall(ax, az, bx, bz, eave, b.t, len / 3, 0.3);
        if (b.k === Kind.Block && !(brick && model >= 0.5) && len > 9 && b.b === undefined) balconies(batch, paint, ax, az, bx, bz, len, n, upperBase, floors - 1);
      }
      // cara interior del pretil
      if (!pitched) batch.paint(paint, Tex.Plain).wall(bx, bz, ax, az, b.t - parapet, b.t, len / 3, 0.3);
      batch.low = -Infinity;
    }
    first += ring.length;
  }
  if (b.x && look?.caps) {
    const c = srgb(look.caps), y = b.t - parapet, ring = [0, 1, 2, 3].map((i) => [b.x![2 * i], b.x![2 * i + 1]]);
    batch.paint(c, Tex.Plain);
    ring.forEach((p, i) => { const q = ring[(i + 1) % 4]; batch.wall(p[0], p[1], q[0], q[1], y, y + 3.4, 2, 1); });
    flatRoof(batch.paint(roof, Tex.RoofFlat), [ring], y + 3.4, false);
  }
  if (!pitched && b.b === undefined && (!roofed || (d?.roof === "flat" && !b.m)) && floors > 1) rooftop(batch, b, rings[0], b.t - parapet, wallColor, roof);
  if (b.b !== undefined || b.air) flatRoof(batch.paint(wallColor, Tex.Plain), rings, y0, true);
  if (b.u) {
    batch.paint(wallColor, Tex.Plain);
    for (let i = 0; i < b.u.length; i += 6) {
      const [ax, az, ha, bx, bz, hb] = b.u.slice(i, i + 6), y = b.t - 0.15, w = Math.hypot(bx - ax, bz - az) / 3, v = batch.vertex(ax, y, az, 0, 0);
      batch.vertex(bx, y, bz, w, 0); batch.vertex(bx, y + hb, bz, w, hb / 3); batch.vertex(ax, y + ha, az, 0, ha / 3);
      batch.idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
    }
  }
  if (b.o) for (let i = 0; i < b.o.length; i += 3) post(batch.paint(srgb(b.oc ?? "#e6e4de"), Tex.Plain), b.o[i], b.o[i + 1], b.o[i + 2], y0, b.oc ? 0.08 : 0.14, b.air ? walls : undefined);
  if (b.q) hipped(batch.paint(roof, ROOFS[roofed ?? "tile"]), b.q, b.t - 0.15);
  if (b.q && b.open) hipped(batch.paint(wallColor, Tex.Plain), b.q, b.t - 0.17, true);
  if (b.q) return;
  if (ridge !== null) gable(batch, eaves, ridge, b.t - 0.2, roof, wallColor, roofed ? ROOFS[roofed] : Tex.RoofTile);
  else flatRoof(batch.paint(roof, roofed ? ROOFS[roofed] : b.k === Kind.Hall ? Tex.RoofMetal : red && b.k === Kind.School ? Tex.RoofTile : Tex.RoofFlat), rings, b.t - parapet, false);
}

/** Lo que se ve en las azoteas: castillete y depósito o placa en las casas, y chimeneas en los bloques. Su sitio exacto es inventado. */
function rooftop(batch: Batch, b: Building, ring: number[][], y: number, wall: THREE.Color, roof: THREE.Color) {
  if (b.k !== Kind.House && b.k !== Kind.Block) return;
  const [ox, oz] = (b.from ?? b).r[0], rnd = random(b.s + (ox / 10) * 11 + (oz / 10) * 5), { spin = 0 } = b, cos = Math.cos(spin), sin = Math.sin(spin), xs = ring.map((p) => p[0] * cos + p[1] * sin), zs = ring.map((p) => p[1] * cos - p[0] * sin);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), [a, c] = [ring[0], ring[1]], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, ux = (c[0] - a[0]) / l, uz = (c[1] - a[1]) / l;
  const inside = (x: number, z: number) => { let hit = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const p = ring[i], q = ring[j]; if (p[1] > z !== q[1] > z && x < (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1]) + p[0]) hit = !hit; } return hit; };
  /** Caja alineada con la fachada, si cabe entera. */
  const box = (w: number, d: number, h: number, side: THREE.Color, top: THREE.Color, tex: Tex, margin = 0.5) => {
    for (let k = 0; k < 6; k++) {
      const px = x0 + rnd() * (x1 - x0), pz = z0 + rnd() * (z1 - z0), x = px * cos - pz * sin, z = px * sin + pz * cos, at = (s: number, t: number) => [x + ux * s - uz * t, z + uz * s + ux * t], W = w / 2, D = d / 2;
      if (![[-W, -D], [W, -D], [W, D], [-W, D]].every(([s, t]) => { const p = at(s + Math.sign(s) * margin, t + Math.sign(t) * margin); return inside(p[0], p[1]); })) continue;
      const q = [at(-W, D), at(W, D), at(W, -D), at(-W, -D)];
      batch.paint(side, Tex.Plain);
      q.forEach((p, i) => { const n = q[(i + 1) % 4]; batch.wall(p[0], p[1], n[0], n[1], y, y + h, 1, h / 3); });
      flatRoof(batch.paint(top, tex), [q], y + h, false);
      return;
    }
  };
  const white = srgb("#e9e6df"), room = (x1 - x0) * (z1 - z0);
  if (b.k === Kind.House) {
    if (rnd() < 0.7) box(2.5, 2.9, 2.4, wall, roof, Tex.RoofFlat, 0.1);
    const kind = rnd();
    if (kind < 0.25) box(1.9, 1.2, 0.35, white, white, Tex.Solar);
    else if (kind < 0.55) box(0.9, 0.9, 1.1, white, white, Tex.Plain);
    return;
  }
  if (b.l !== "espana") terraces(batch, ring, inside, y, [ux, uz], roof);
  for (let k = 0, n = Math.min(7, 2 + Math.floor(room / 90)); k < n; k++) box(0.6, 0.6, 1.5, white, white, Tex.Plain, 0.8);
}

/** Azotea de bloque: pretiles blancos entre las terrazas de cada escalera, suelos de dos tonos y el casetón del ascensor. */
function terraces(batch: Batch, ring: number[][], inside: (x: number, z: number) => boolean, y: number, [ux, uz]: number[], roof: THREE.Color) {
  const [o] = ring, s = ring.map((p) => (p[0] - o[0]) * ux + (p[1] - o[1]) * uz), t = ring.map((p) => (p[1] - o[1]) * ux - (p[0] - o[0]) * uz);
  const s0 = Math.min(...s), s1 = Math.max(...s), t0 = Math.min(...t), t1 = Math.max(...t), at = (a: number, b: number) => [o[0] + ux * a - uz * b, o[1] + uz * a + ux * b];
  // se reparte a lo largo del lado mayor
  const turn = t1 - t0 > s1 - s0, [a0, a1, b0, b1] = turn ? [t0, t1, s0, s1] : [s0, s1, t0, t1], spot = (a: number, b: number) => (turn ? at(b, a) : at(a, b));
  if (b1 - b0 < 7 || a1 - a0 < 9) return;
  const n = Math.max(1, Math.round((a1 - a0) / 7)), w = (a1 - a0) / n, white = srgb("#e9e6df"), warm = roof.r > roof.b * 1.18, rosy = roof.r > roof.g * 1.3, other = warm ? roof.clone().lerp(srgb(rosy ? "#d6bb94" : "#b8685e"), 0.6) : roof.clone().multiplyScalar(0.9), rnd = random(Math.round(o[0] * 7 + o[1] * 3)), grey = srgb("#cfccc6");
  const slab = (p: number, q: number, u: number, v: number, h: number, side: THREE.Color, top: THREE.Color) => {
    const c = [spot(p, v), spot(q, v), spot(q, u), spot(p, u)];
    if (!c.every(([x, z]) => inside(x, z))) return;
    const r = turn ? c.reverse() : c;
    if (h > 0.05) { batch.paint(side, Tex.Plain); r.forEach((e, i) => { const f = r[(i + 1) % 4]; batch.wall(e[0], e[1], f[0], f[1], y, y + h, 1, h / 3); }); }
    flatRoof(batch.paint(top, Tex.RoofFlat), [r], y + h, false);
  };
  const m = (b0 + b1) / 2;
  for (let i = 0; i < n; i++) {
    const p = a0 + w * i;
    for (const [u, v] of [[b0 + 0.3, m], [m, b1 - 0.3]]) if (rnd() < 0.42) slab(p + 0.2, p + w - 0.2, u, v, 0.04, white, other);
    if (i) for (const [u, v] of [[b0 + 0.3, m - 1.5], [m + 1.5, b1 - 0.3]]) slab(p - 0.1, p + 0.1, u, v, 0.95, white, white);
    if (i % 2 === 1 || n < 2) slab(p + w / 2 - 1.6, p + w / 2 + 1.6, m - 2.2, m + 2.2, 2.7, white, grey);
  }
}

/** Fachada según la promoción: paños de ventanas, terrazas en columna, testeros ciegos y planta baja. */
function lookFacade(batch: Batch, look: Look, wall: THREE.Color, b: Building, rnd: () => number, [ax, az, bx, bz, len]: number[], y0: number, y1: number, y2: number, floors: number, /** Si dobla la esquina en cada extremo, o sigue en el portal de al lado. */ turns: boolean[]) {
  const tx = (bx - ax) / len, tz = (bz - az) / len, nx = -tz, nz = tx, rows = b.b === undefined ? floors - 1 : Math.max(1, Math.round((y2 - y0) / FLOOR));
  const n = Math.max(1, Math.round(len / look.step)), w = len / n, base = b.b === undefined ? y1 : y0;
  const strip = (i: number, j: number, lo: number, hi: number, u: number, v: number) => batch.wall(ax + tx * w * i, az + tz * w * i, ax + tx * w * j, az + tz * w * j, lo, hi, u, v);
  const trim = look.trim ? srgb(look.trim) : wall;
  batch.paint(trim, Tex.Plain).wall(ax, az, bx, bz, y2, b.t, len / 3, 0.3);
  if (look.side && (look.ends ? len < look.ends : Math.abs(b.spin ? nz * Math.cos(b.spin) - nx * Math.sin(b.spin) : nz) > 0.7)) {
    const color = srgb(look.side[b.s % look.side.length]), half = len > 9 ? 1.5 / len : 0;
    const part = (s: number, e: number) => batch.wall(ax + (bx - ax) * s, az + (bz - az) * s, ax + (bx - ax) * e, az + (bz - az) * e, y0, y2, len * (e - s) / 3, (y2 - y0) / 3);
    batch.paint(color, Tex.Plain);
    if (!half) return part(0, 1);
    part(0, 0.5 - half); part(0.5 + half, 1);
    batch.paint(look.stripWall ? srgb(look.stripWall) : color, look.strip ?? Tex.Lattice); part(0.5 - half, 0.5 + half);
    return;
  }
  if (b.b === undefined) {
    const color = look.groundWall ? srgb(look.groundWall) : wall;
    if (look.shops) for (let j = 0; j < n; j++) { batch.paint(color, rnd() < 0.7 ? SHOPS[Math.floor(rnd() * SHOPS.length)] : look.ground); strip(j, j + 1, y0, y1, 1, 1); }
    else { batch.paint(color, look.ground); strip(0, n, y0, y1, n, 1); }
  }
  if (rows < 1) return;
  const every = look.every ?? 0, isBay = (j: number) => (look.corners && ((j === 0 && turns[0]) || (j === n - 1 && turns[1]))) || every > 0 && n > 1 && j % every === (look.corners ? 0 : Math.min(1, every - 1));
  for (let j = 0; j < n;) {
    if (isBay(j)) {
      const color = look.bayWall ? srgb(look.bayWall) : wall, D = look.out ?? 0;
      batch.paint(color, look.bay!);
      if (!D) strip(j, j + 1, base, y2, 1, rows);
      else {
        const px = ax + tx * (w * j + 0.2), pz = az + tz * (w * j + 0.2), qx = ax + tx * (w * (j + 1) - 0.2), qz = az + tz * (w * (j + 1) - 0.2), ox = nx * D, oz = nz * D;
        batch.wall(px + ox, pz + oz, qx + ox, qz + oz, base, y2, 1, rows);
        batch.paint(color, Tex.Plain);
        batch.wall(px, pz, px + ox, pz + oz, base, y2, 0.3, rows); batch.wall(qx + ox, qz + oz, qx, qz, base, y2, 0.3, rows);
        for (const [y, up] of [[y2, 1], [base, 0]]) {
          const i = batch.vertex(px, y, pz, 0, 0);
          batch.vertex(px + ox, y, pz + oz, 0, 0.3); batch.vertex(qx + ox, y, qz + oz, 1, 0.3); batch.vertex(qx, y, qz, 1, 0);
          if (up) batch.idx.push(i, i + 1, i + 2, i, i + 2, i + 3); else batch.idx.push(i, i + 2, i + 1, i, i + 3, i + 2);
        }
        // el muro asoma a los lados de la terraza
        batch.paint(wall, Tex.Plain); strip(j, j + 1, base, y2, 1, rows);
      }
      j++;
    } else {
      let e = j + 1;
      while (e < n && !isBay(e)) e++;
      batch.paint(wall, look.win); strip(j, e, base, y2, e - j, rows);
      j = e;
    }
  }
}

function balconies(batch: Batch, color: THREE.Color, ax: number, az: number, bx: number, bz: number, len: number, n: number, y0: number, floors: number) {
  const tx = (bx - ax) / len, tz = (bz - az) / len, nx = -tz, nz = tx, step = len / n, D = 0.9;
  for (let m = 1; m < n; m += 2) {
    const s = m * step + 0.4, w = Math.min(2.6, step - 0.6);
    const px = ax + tx * s, pz = az + tz * s, qx = px + tx * w, qz = pz + tz * w;
    const ox = nx * D, oz = nz * D;
    for (let f = 0; f < floors; f++) {
      const y = y0 + f * FLOOR + 0.05;
      batch.paint(color, Tex.Plain);
      batch.wall(px + ox, pz + oz, qx + ox, qz + oz, y, y + 0.95, 1, 0.3);
      batch.wall(px, pz, px + ox, pz + oz, y, y + 0.95, 0.3, 0.3);
      batch.wall(qx + ox, qz + oz, qx, qz, y, y + 0.95, 0.3, 0.3);
      batch.tri([px, y + 0.95, pz], [px + ox, y + 0.95, pz + oz], [qx + ox, y + 0.95, qz + oz], 3, [1, 0]);
      batch.tri([px, y + 0.95, pz], [qx + ox, y + 0.95, qz + oz], [qx, y + 0.95, qz], 3, [1, 0]);
    }
  }
}

/** Las cuatro esquinas de una planta casi rectangular, sin los quiebros que apenas doblan, o null. */
function corners(ring: number[][]) {
  const keep = ring.map((_, i) => i).filter((i) => {
    const [a, p, c] = [ring[(i + ring.length - 1) % ring.length], ring[i], ring[(i + 1) % ring.length]], ux = p[0] - a[0], uz = p[1] - a[1], vx = c[0] - p[0], vz = c[1] - p[1];
    return Math.abs(ux * vz - uz * vx) > 0.3 * Math.hypot(ux, uz) * Math.hypot(vx, vz);
  });
  return keep.length === 4 ? keep : null;
}

/** Índice de la arista donde empieza la cumbrera (une su punto medio con el de la opuesta), o null si no es un rectángulo. */
function ridgeOf(q: number[][], party?: number[]): number | null {
  const L = q.map((p, i) => Math.hypot(q[(i + 1) % 4][0] - p[0], q[(i + 1) % 4][1] - p[1]));
  if (Math.max(L[0], L[2]) > 1.35 * Math.min(L[0], L[2]) || Math.max(L[1], L[3]) > 1.35 * Math.min(L[1], L[3])) return null;
  if (party) { const i = party.indexOf(1); if (i >= 0) return i % 2; }
  return L[0] < L[1] ? 0 : 1;
}

function gable(batch: Batch, q: number[][], start: number, y: number, roof: THREE.Color, wall: THREE.Color, tex: Tex) {
  const at = (i: number) => q[(start + i) % 4];
  const mid = (a: number[], b: number[]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const span = Math.hypot(at(1)[0] - at(0)[0], at(1)[1] - at(0)[1]);
  const top = y + Math.min(2.2, span * 0.2);
  const m0 = mid(at(0), at(1)), m1 = mid(at(2), at(3));
  const p = (v: number[], h: number) => [v[0], h, v[1]];
  const len = Math.hypot(m1[0] - m0[0], m1[1] - m0[1]) || 1;
  const axis: [number, number] = [(m1[0] - m0[0]) / len, (m1[1] - m0[1]) / len];
  batch.paint(roof, tex);
  batch.tri(p(at(1), y), p(at(2), y), p(m1, top), 3, axis); batch.tri(p(at(1), y), p(m1, top), p(m0, top), 3, axis);
  batch.tri(p(at(3), y), p(at(0), y), p(m0, top), 3, axis); batch.tri(p(at(3), y), p(m0, top), p(m1, top), 3, axis);
  batch.paint(wall, Tex.Plain);
  for (const [a, b, m] of [[at(0), at(1), m0], [at(2), at(3), m1]]) {
    const i = batch.vertex(a[0], y, a[1], 0, 0);
    batch.vertex(b[0], y, b[1], 1, 0); batch.vertex(m[0], top, m[1], 0.5, 0.5);
    batch.idx.push(i, i + 1, i + 2);
  }
}

function hipped(batch: Batch, [v, index]: [number[], number[]], y: number, below = false) {
  const at = (i: number) => [v[3 * i] / 10, y + v[3 * i + 2] / 100, v[3 * i + 1] / 10];
  for (let i = 0; i < index.length; i += 3) {
    const a = at(index[i]), b = at(index[i + 1]), c = at(index[i + 2]);
    // las hileras de tejas corren a lo largo del alero, perpendiculares a la pendiente
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
    const nx = uy * wz - uz * wy, nz = ux * wy - uy * wx, l = Math.hypot(nx, nz);
    batch.tri(a, b, c, 2.4, l > 1e-4 ? [-nz / l, nx / l] : [1, 0], below);
  }
}

function flatRoof(batch: Batch, rings: number[][][], y: number, below: boolean) {
  const [outer, ...holes] = rings.map((r) => r.map(([x, z]) => new THREE.Vector2(x, z)));
  const all = [...outer, ...holes.flat()];
  const base = batch.pos.length / 3;
  for (const v of all) batch.vertex(v.x, y, v.y, v.x / 4, v.y / 4);
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(outer, holes)) {
    const A = all[a], B = all[b], C = all[c];
    const up = (B.y - A.y) * (C.x - A.x) - (B.x - A.x) * (C.y - A.y) > 0;
    if (up !== below) batch.idx.push(base + a, base + b, base + c); else batch.idx.push(base + a, base + c, base + b);
  }
}
