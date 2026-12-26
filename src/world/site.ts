import * as THREE from "three";
import { random } from "../core/math";
import { Shape, type Finish, type V3 } from "../actors/shape";
import type { Walls } from "./collision";
import type { Terrain } from "./data";

/** Solar de la calle Rómulo, entre los tres edificios terminados: contorno sobre la ortofoto. El cuarto bloque se levanta aquí. */
const PLOT = [[-376, -254], [-332, -250.5], [-314, -243.5], [-318.5, -183], [-356, -183], [-357, -212], [-379, -214]];
/** Ejes de la estructura: gira lo mismo que los bloques vecinos. */
const ORIGIN = [-371, -249.5], SPIN = 0.085, BAY = 5.2, STOREY = 3, SLAB = 0.3, BUILT = 4;
/** Vanos de cada ala, en ejes: [desde, hasta) a lo largo y a lo ancho. */
const WINGS = [[0, 10, 0, 3], [7, 10, 3, 11]];

const matte = (c: number): Finish => [c, 0, 0];
const CONCRETE = matte(0xb4b0a8), FRESH = matte(0x99968f), STEEL = matte(0x7a4a34), CRANE = matte(0x2f8f6e), PLANK = matte(0xc79a5c), BRICK = matte(0xa9553a), NET = matte(0x3f9a78), WHITE = matte(0xe6e4de), GREY = matte(0x8b8f92), YELLOW = matte(0xd9a62e), DARK = matte(0x34383a), MOUND = matte(0xa9764a);

/** Bloque en construcción de la calle Rómulo: estructura de hormigón, cerramiento a medias, dos grúas, andamios, acopios y valla de obra. */
export function buildingSite(terrain: Terrain, walls: Walls) {
  const s = new Shape(true), rnd = random(77), cos = Math.cos(SPIN), sin = Math.sin(SPIN);
  const at = (u: number, v: number): [number, number] => [ORIGIN[0] + u * cos - v * sin, ORIGIN[1] + u * sin + v * cos];
  const base = Math.max(...PLOT.map(([x, z]) => terrain.bare(x, z))) + 0.1;
  /** Caja orientada con la estructura; medidas en metros sobre sus ejes. */
  const box = (u0: number, u1: number, v0: number, v1: number, y0: number, y1: number, f: Finish) => {
    const [x, z] = at((u0 + u1) / 2, (v0 + v1) / 2);
    s.add(new THREE.BoxGeometry(u1 - u0, y1 - y0, v1 - v0).rotateY(-SPIN).translate(x, (y0 + y1) / 2, z), f);
  };
  const solid = (u0: number, u1: number, v0: number, v1: number, from = -99, to = 999) => {
    const c = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)];
    c.forEach((p, i) => { const q = c[(i + 1) % 4]; walls.add(p[0], p[1], q[0], q[1], from, to); });
  };
  const inside = (i: number, j: number) => WINGS.some(([a, b, c, d]) => i >= a && i < b && j >= c && j < d);
  const post = (i: number, j: number) => inside(i, j) || inside(i - 1, j) || inside(i, j - 1) || inside(i - 1, j - 1);

  // forjados: el último, a medio hacer
  for (let f = 0; f <= BUILT; f++) for (const [k, [a, b, c, d]] of WINGS.entries()) {
    const y = base + f * STOREY, end = f === BUILT && k ? d - 4 : d;
    box(a * BAY - 0.7, b * BAY + 0.7, c * BAY - 0.7, end * BAY + 0.7, f ? y - SLAB : base - 1.6, y, f === BUILT ? FRESH : CONCRETE);
  }
  for (let i = 0; i <= 10; i++) for (let j = 0; j <= 11; j++) {
    if (!post(i, j)) continue;
    const u = i * BAY, v = j * BAY, [x, z] = at(u, v);
    for (let f = 0; f < BUILT; f++) box(u - 0.2, u + 0.2, v - 0.2, v + 0.2, base + f * STOREY, base + (f + 1) * STOREY - SLAB, CONCRETE);
    solid(u - 0.2, u + 0.2, v - 0.2, v + 0.2);
    // esperas de acero y algún encofrado en la planta que viene
    const y = base + BUILT * STOREY;
    if (j < 8) { for (const [p, q] of [[-0.13, -0.13], [0.13, -0.13], [0.13, 0.13], [-0.13, 0.13]]) s.tube([x + p, y, z + q], [x + p, y + 1.1, z + q], 0.03, STEEL, 3); if (rnd() < 0.35) box(u - 0.3, u + 0.3, v - 0.3, v + 0.3, y, y + 2.6, YELLOW); }
  }
  // cerramiento de ladrillo, cada planta más corta que la de abajo, y red verde en los bordes sin cerrar
  const edges: [number, number, boolean][] = []; // arranque en ejes y si corre a lo largo
  for (let i = 0; i < 10; i++) for (let j = 0; j < 11; j++) if (inside(i, j)) {
    if (!inside(i, j - 1)) edges.push([i, j, true]);
    if (!inside(i, j + 1)) edges.push([i, j + 1, true]);
    if (!inside(i - 1, j)) edges.push([i, j, false]);
    if (!inside(i + 1, j)) edges.push([i + 1, j, false]);
  }
  for (const [i0, j0, flat] of edges) {
    const u0 = i0 * BAY, v0 = j0 * BAY, t = 0.12;
    const wall = (a: number, b: number, y0: number, y1: number, f: Finish) => (flat ? box(u0 + a * BAY, u0 + b * BAY, v0 - t, v0 + t, y0, y1, f) : box(u0 - t, u0 + t, v0 + a * BAY, v0 + b * BAY, y0, y1, f));
    for (let f = 0; f < BUILT; f++) {
      const y = base + f * STOREY, top = y + STOREY - SLAB, done = rnd() < [0, 0.85, 0.5, 0.12][f];
      if (done) { wall(0.04, 0.3, y, top, BRICK); wall(0.7, 0.96, y, top, BRICK); wall(0.3, 0.7, y, y + 0.95, BRICK); wall(0.3, 0.7, top - 0.35, top, BRICK); }
      else if (f) wall(0, 1, y + 0.1, y + 1.05, f === 3 ? NET : YELLOW);
    }
    wall(0, 1, base + BUILT * STOREY, base + BUILT * STOREY + 1.05, NET);
  }
  // núcleo de escalera
  box(7.4 * BAY, 8.6 * BAY, 1.05 * BAY, 1.95 * BAY, base, base + BUILT * STOREY + 2.4, FRESH);
  solid(7.4 * BAY, 8.6 * BAY, 1.05 * BAY, 1.95 * BAY);
  // andamio en la fachada del patio del ala larga
  for (let k = 0; k <= 12; k++) for (const v of [3 * BAY + 1, 3 * BAY + 2.1]) { const [x, z] = at(1 + k * 2.5, v); s.tube([x, base - 0.2, z], [x, base + 4 * STOREY + 0.8, z], 0.045, GREY, 4); }
  for (let f = 1; f <= BUILT; f++) { box(1, 31, 3 * BAY + 0.95, 3 * BAY + 2.15, base + f * STOREY - 1.15, base + f * STOREY - 1.08, PLANK); box(1, 31, 3 * BAY + 2.08, 3 * BAY + 2.12, base + f * STOREY - 0.15, base + f * STOREY - 0.1, GREY); }

  crane(s, walls, at(2.4 * BAY, 3 * BAY + 6), base, 33, 2.55, 34);
  crane(s, walls, at(6.1 * BAY, 9.2 * BAY), base, 27, -0.6, 29);

  // acopios, casetas y tierra removida en el patio de la obra
  const ground = (u: number, v: number) => { const [x, z] = at(u, v); return terrain.bare(x, z); };
  for (let k = 0; k < 9; k++) {
    const u = 22 + (k % 3) * 2.2, v = 38 + Math.floor(k / 3) * 2.4, y = ground(u, v);
    if (k % 2) for (let q = 0; q < 3; q++) box(u - 0.6, u + 0.6, v - 0.5, v + 0.5, y + q * 0.42, y + q * 0.42 + 0.36, k % 4 === 1 ? BRICK : GREY); else for (let q = 0; q < 5; q++) box(u - 0.9, u + 0.9, v - 0.6 + q * 0.26, v - 0.4 + q * 0.26, y, y + 0.3, PLANK);
  }
  solid(21, 28, 37, 44);
  for (let k = 0; k < 10; k++) { const a = at(30.5 + k * 0.16, 27), b = at(30.5 + k * 0.16, 35), y = ground(31, 31) + 0.12 + (k % 3) * 0.08; s.tube([a[0], y, a[1]], [b[0], y, b[1]], 0.05, STEEL, 3); }
  for (const k of [0, 1]) { const u = 30.5, v = 44 + k * 7.2, y = ground(u, v); box(u - 1.2, u + 1.2, v, v + 6, y, y + 2.5, WHITE); box(u - 1.22, u - 1.18, v + 1, v + 1.9, y + 0.1, y + 2.1, DARK); box(u - 1.22, u - 1.18, v + 3.2, v + 4.6, y + 1, y + 1.9, DARK); box(u - 1.24, u + 1.24, v - 0.02, v + 6.02, y + 2.1, y + 2.3, k ? YELLOW : CRANE); solid(u - 1.2, u + 1.2, v, v + 6); }
  for (const [u, v, r] of [[25, 25, 2.6], [22.5, 48, 2.2]]) { const [x, z] = at(u, v); s.add(new THREE.ConeGeometry(r, r * 0.62, 9).translate(x, ground(u, v) + r * 0.27, z), MOUND); }

  // valla de obra: chapa blanca con zócalo verde, y portón entreabierto en la calle
  PLOT.forEach(([ax, az], i) => {
    const [bx, bz] = PLOT[(i + 1) % PLOT.length], len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 2.5)), turn = Math.atan2(-(bz - az), bx - ax);
    for (let k = 0; k < n; k++) {
      if (i === 2 && (k === 9 || k === 10)) continue; // hueco del portón, a la calle de la obra
      const t = (k + 0.5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = terrain.bare(x, z);
      s.add(new THREE.BoxGeometry(len / n - 0.06, 1.5, 0.06).rotateY(turn).translate(x, y + 1.25, z), WHITE);
      s.add(new THREE.BoxGeometry(len / n - 0.06, 0.6, 0.08).rotateY(turn).translate(x, y + 0.25, z), CRANE);
      const p = [ax + (bx - ax) * k / n, az + (bz - az) * k / n], q = [ax + (bx - ax) * (k + 1) / n, az + (bz - az) * (k + 1) / n];
      walls.add(p[0], p[1], q[0], q[1], y - 2, y + 2.2, y + 2);
    }
  });
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), mesh = new THREE.Mesh(s.build(), mat);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.geometry.computeBoundingSphere();
  return mesh;
}

/** Grúa torre: mástil y pluma de celosía, contrapeso, cabina, tirantes y gancho. */
function crane(s: Shape, walls: Walls, [x, z]: [number, number], y: number, height: number, turn: number, reach: number) {
  const dx = Math.sin(turn), dz = Math.cos(turn), top = y + height, w = 0.75;
  const along = (d: number, side: number, h: number): V3 => [x + dx * d + dz * side, top + h, z + dz * d - dx * side];
  const legs = [[-w, -w], [w, -w], [w, w], [-w, w]];
  s.box(4.4, 0.8, 4.4, x, y + 0.1, z, CONCRETE);
  legs.forEach(([a, b], i) => {
    const [c, d] = legs[(i + 1) % 4];
    s.tube([x + a, y, z + b], [x + a, top, z + b], 0.09, CRANE, 4);
    for (let h = 0, k = 0; h < height - 1.6; h += 1.8, k++) s.tube([x + (k % 2 ? a : c), y + h, z + (k % 2 ? b : d)], [x + (k % 2 ? c : a), y + h + 1.8, z + (k % 2 ? d : b)], 0.05, CRANE, 3);
    walls.add(x + a * 1.2, z + b * 1.2, x + c * 1.2, z + d * 1.2);
  });
  const beam = (from: number, to: number) => {
    for (const side of [-0.55, 0.55]) s.tube(along(from, side, 0), along(to, side, 0), 0.08, CRANE, 4);
    s.tube(along(from, 0, 1.1), along(to, 0, 1.1), 0.08, CRANE, 4);
    for (let d = from, k = 0; d < to - 0.1; d += 1.6, k++) for (const side of [-0.55, 0.55]) s.tube(along(d, k % 2 ? side : 0, k % 2 ? 0 : 1.1), along(Math.min(to, d + 1.6), k % 2 ? 0 : side, k % 2 ? 1.1 : 0), 0.045, CRANE, 3);
  };
  beam(0, reach); beam(-9.5, 0);
  s.tube(along(0, 0, 0), along(0, 0, 5.4), 0.22, CRANE, 4);
  s.tube(along(0, 0, 5.3), along(reach * 0.62, 0, 1.1), 0.045, DARK, 3); s.tube(along(0, 0, 5.3), along(-8.8, 0, 1.1), 0.045, DARK, 3);
  const [bx, by, bz] = along(-8.4, 0, -0.6), [cx, cy, cz] = along(1.1, 1.2, -1);
  s.add(new THREE.BoxGeometry(1.3, 2, 2.2).rotateY(turn).translate(bx, by, bz), CONCRETE);
  s.add(new THREE.BoxGeometry(1.2, 1.9, 1.4).rotateY(turn).translate(cx, cy, cz), WHITE);
  const hook = along(reach * 0.55, 0, 0);
  s.tube(hook, [hook[0], hook[1] - 9, hook[2]], 0.03, DARK, 3); s.box(0.5, 0.7, 0.3, hook[0], hook[1] - 9.3, hook[2], YELLOW);
}
