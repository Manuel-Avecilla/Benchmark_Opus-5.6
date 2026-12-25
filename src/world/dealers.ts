import * as THREE from "three";
import { finished } from "../actors/fleet";
import { type Humans, type Look } from "../actors/humans";
import { type Finish, Shape, type V3 } from "../actors/shape";
import { glowMaterial, glowQuad, joinGlow } from "./lights";
import type { World } from "./world";

/** Descampados reales de los bordes de Montequinto, llanos y sin árboles, con una calle al lado. Metros locales. */
const SITES: [number, number][] = [[-688, -596], [-196, -1424], [944, -896], [944, 1300], [-400, 1792], [-1096, 1312]];
const WHITE: Finish = [0xe9e4d6, 0, 0.45], BAND: Finish = [0x9a5a2c, 0, 0.4], SAND: Finish = [0xcfa36a, 0, 0.4], DARK: Finish = [0x222528, 0, 0.2], GLASS: Finish = [0x27343b, 0, 1], RUBBER: Finish = [0x17181a, 0, 0], METAL: Finish = [0x9a9ea0, 0, 0.5], WOOD: Finish = [0x7d5532, 0, 0.1], CLOTH: Finish = [0x2f6b52, 0, 0], CREAM: Finish = [0xeee3c4, 0, 0], RED: Finish = [0xb5160f, 0, 0.7], LAMP: Finish = [0xf6f3e4, 0, 1];
const L = 3.2, W = 1.1, TALL = 2.95;
export interface Dealer { x: number; z: number; y: number; /** Rumbo: el mostrador queda a su derecha, hacia la calle. */ a: number; /** Delante del mostrador, donde se compra. */ at: { x: number; z: number } }

/** Autocaravanas que venden armas en los descampados: el vehículo, su toldo, la mesa y quien atiende. */
export class Dealers {
  readonly group = new THREE.Group();
  readonly list: Dealer[];
  private looks: Look[];

  constructor(private world: World) {
    const { streets, terrain, walls } = world;
    this.list = SITES.map(([x, z]) => {
      const n = streets.nearest(x, z, 90)!, q = streets.at(n.e, n.s), a = Math.atan2(-(q.z - z), q.x - x), right = { x: Math.cos(a), z: -Math.sin(a) };
      return { x, z, y: terrain.height(x, z), a, at: { x: x + right.x * (W + 1.3), z: z + right.z * (W + 1.3) } };
    });
    const mesh = new THREE.InstancedMesh(camper(), finished(false), SITES.length), glow = new THREE.InstancedMesh(joinGlow([glowQuad([[W - 0.3, 0.05, 3.4], [W + 5, 0.05, 3.4], [W + 5, 0.05, -2.6], [W - 0.3, 0.05, -2.6]], 0xffa040, 0.75), glowQuad([[W + 0.05, 0.9, 1.5], [W + 0.05, 0.9, -0.5], [W + 0.05, 2.3, -0.5], [W + 0.05, 2.3, 1.5]], 0xffb052, 0.7)]), glowMaterial(), SITES.length), m = new THREE.Matrix4();
    glow.material.side = THREE.DoubleSide;
    this.list.forEach((d, i) => {
      const s = Math.sin(d.a), c = Math.cos(d.a), out = (r: number, b: number): [number, number] => [d.x + c * r + s * b, d.z - s * r + c * b];
      // se apoya en la pendiente
      const h = (r: number, b: number) => terrain.height(...out(r, b)), pitch = Math.atan2(h(0, -2) - h(0, 2), 4), roll = Math.atan2(h(1, 0) - h(-1, 0), 2);
      m.compose(new THREE.Vector3(d.x, d.y, d.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, d.a, roll, "YXZ")), new THREE.Vector3(1, 1, 1));
      mesh.setMatrixAt(i, m); glow.setMatrixAt(i, m);
      const box = [out(W, -L), out(W, L), out(-W, L), out(-W, -L)];
      box.forEach((p, k) => walls.add(...p, ...box[(k + 1) % 4], d.y - 1, d.y + TALL));
    });
    for (const o of [mesh, glow]) { o.computeBoundingSphere(); this.group.add(o); }
    mesh.castShadow = mesh.receiveShadow = true; glow.renderOrder = 2;
    const tops = [0x2f6f73, 0x8c2f45, 0x333333, 0x55603a, 0xd9a531, 0x5b4a7d];
    this.looks = SITES.map((_, i) => ({ skin: [0xc98f66, 0xd8a078, 0x8d5a3b][i % 3], hair: [0x1d1510, 0x8c8c88, 0x3b2616][i % 3], top: tops[i], legs: 0x3a3a32, shoes: 0x2b1f16, tall: i % 2 ? 0.95 : 1.02, sleeve: [0xc98f66, 0xd8a078, 0x8d5a3b][i % 3], girth: 1.18, extra: 0x2a2a2a, parts: (i % 2 ? 1 << 2 : (1 << 7) | (1 << 1)) | (1 << 6) }));
  }

  /** La que tiene al alcance quien está en ese punto. */
  near(x: number, z: number) { return this.list.find((d) => Math.hypot(d.at.x - x, d.at.z - z) < 2.1) ?? null; }

  /** Quien atiende, junto al mostrador: mira a quien se acerca. */
  draw(h: Humans, eye: { x: number; z: number }, who: { x: number; z: number }) {
    this.list.forEach((d, i) => {
      if (Math.hypot(d.x - eye.x, d.z - eye.z) > 70) return;
      const s = Math.sin(d.a), c = Math.cos(d.a), x = d.x + c * (W + 0.45) + s * 1.75, z = d.z - s * (W + 0.45) + c * 1.75, close = Math.hypot(who.x - x, who.z - z) < 9;
      h.draw(x, this.world.terrain.height(x, z), z, close ? Math.atan2(-(who.x - x), -(who.z - z)) : d.a - Math.PI / 2, this.looks[i], "walk");
    });
  }
}

/** Autocaravana de los ochenta con capuchina, vista con el morro hacia −z y el mostrador a la derecha. */
function camper() {
  const s = new Shape(), core: V3 = [0, 1.4, 0], flat = (a: V3, b: V3, c: V3, d: V3, f: Finish) => s.grid([[a, b], [d, c]], f, core);
  // vivienda y capuchina
  s.box(W * 2, 2.05, 4.4, 0, 1.72, 1, WHITE); s.box(W * 2, 0.78, 1.5, 0, 2.38, -1.8, WHITE); s.box(W * 2 - 0.1, 0.06, 5.9, 0, 2.78, 0.2, [0xd8d3c4, 0, 0.3]);
  s.box(0.6, 0.12, 0.6, 0.3, 2.86, 1.6, CREAM); s.box(0.9, 0.05, 0.6, -0.4, 2.85, 0.2, [0x1e2a44, 0, 0.9]);
  s.tube([-0.7, 2.8, 2.4], [-0.7, 3.2, 2.4], 0.02, METAL, 5); s.disc(0.3, -0.7, 3.25, 2.36, METAL, "z", -1, 12); s.disc(0.3, -0.7, 3.25, 2.37, METAL, "z", 1, 12);
  // cabina
  s.box(1.86, 0.62, 1.95, 0, 0.92, -2.2, SAND); s.box(1.7, 0.75, 0.75, 0, 1.6, -1.55, SAND);
  flat([-0.82, 1.24, -2.6], [0.82, 1.24, -2.6], [0.76, 1.98, -1.95], [-0.76, 1.98, -1.95], GLASS); for (const x of [-1, 1]) { flat([x * 0.86, 1.24, -2.55], [x * 0.86, 1.96, -1.95], [x * 0.86, 1.96, -1.3], [x * 0.86, 1.24, -1.3], GLASS); s.disc(0.13, x * 0.66, 0.95, -3.19, LAMP, "z", -1, 10); s.box(0.12, 0.26, 0.14, x * 1.06, 1.5, -2.45, DARK); }
  s.box(0.95, 0.2, 0.03, 0, 0.95, -3.18, DARK); s.box(1.95, 0.18, 0.2, 0, 0.62, -3.2, METAL); s.box(1.95, 0.16, 0.14, 0, 0.68, 3.24, METAL);
  // franjas, bajos, ruedas y pilotos
  for (const x of [-1, 1]) {
    s.box(0.012, 0.16, 5.9, x * (W + 0.004), 2.2, 0.25, BAND); s.box(0.012, 0.06, 4.4, x * (W + 0.004), 0.86, 1, BAND);
    for (const z of [-2.15, 1.75]) { s.tube([x * 0.72, 0.36, z], [x * 1.06, 0.36, z], 0.36, RUBBER, 14); s.disc(0.21, x * 1.07, 0.36, z, METAL, "x", x, 10); }
    s.box(0.14, 0.32, 0.03, x * 0.94, 1.05, 3.21, RED);
  }
  s.box(1.9, 0.24, 5.6, 0, 0.58, 0.2, DARK); s.box(1, 0.5, 0.03, 0, 2, 3.21, GLASS); s.box(0.03, 0.55, 1.1, -W - 0.01, 1.85, 1.2, GLASS);
  // puerta y ventana de venta, con la hoja levantada
  s.box(0.02, 1.75, 0.68, W + 0.01, 1.62, 2.5, CREAM); s.box(0.03, 0.4, 0.4, W + 0.015, 2.05, 2.5, GLASS); s.box(0.5, 0.06, 0.6, W + 0.25, 0.42, 2.5, METAL);
  s.box(0.02, 0.86, 1.7, W + 0.012, 1.72, 0.5, DARK); s.box(0.38, 0.05, 1.8, W + 0.18, 1.26, 0.5, WOOD);
  // género a la vista
  for (const [z, y] of [[0, 1.55], [0.45, 1.8], [0.9, 1.6]]) { s.box(0.02, 0.05, 0.42, W + 0.03, y, z, METAL); s.box(0.02, 0.14, 0.05, W + 0.03, y - 0.07, z + 0.12, WOOD); }
  // toldo de rayas con sus palos
  for (let i = 0; i < 10; i++) { const z = -1.35 + i * 0.4, f = i % 2 ? CREAM : CLOTH; s.grid([[[W, 2.62, z], [W + 2.3, 2.2, z]], [[W, 2.62, z + 0.4], [W + 2.3, 2.2, z + 0.4]]], f, [0, 0, 0]); s.grid([[[W, 2.61, z], [W + 2.3, 2.19, z]], [[W, 2.61, z + 0.4], [W + 2.3, 2.19, z + 0.4]]], f, [W + 1, 9, z]); s.box(0.02, 0.16, 0.4, W + 2.3, 2.12, z + 0.2, f); }
  for (const z of [-1.3, 2.6]) s.tube([W + 2.25, 0, z], [W + 2.25, 2.2, z], 0.022, METAL, 6);
  // mesa plegable con una caja, silla, bidón y farol
  s.box(0.6, 0.04, 1.1, W + 1.9, 0.72, -2.3, METAL); for (const [x, z] of [[-0.25, -0.5], [0.25, -0.5], [-0.25, 0.5], [0.25, 0.5]]) s.tube([W + 1.9 + x, 0, -2.3 + z], [W + 1.9 + x, 0.72, -2.3 + z], 0.015, METAL, 4);
  s.box(0.4, 0.22, 0.55, W + 1.9, 0.85, -2.45, [0x4d5636, 0, 0.1]); s.tube([W + 1.85, 0.74, -1.95], [W + 1.85, 0.95, -1.95], 0.06, LAMP, 8);
  s.box(0.46, 0.04, 0.46, W + 0.9, 0.42, -2.3, CLOTH); s.box(0.04, 0.5, 0.46, W + 0.68, 0.68, -2.3, CLOTH); for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) s.tube([W + 0.9 + x, 0, -2.3 + z], [W + 0.9 + x, 0.42, -2.3 + z], 0.014, METAL, 4);
  s.tube([-W - 0.5, 0, 2.2], [-W - 0.5, 0.86, 2.2], 0.29, [0x2c5a86, 0, 0.2], 14);
  return s.build();
}
