import type { Room } from "./interiors";

/** Piezas que comparten los bancos. */
const WHITE = 0xf2f3f3, STEEL = 0xaab1b6;

/** Planta de hoja grande en macetero blanco. */
export function plant(r: Room, x: number, z: number, k = 1) {
  const { solid } = r;
  solid.tube([x, 0, z], [x, 0.42, z], 0.17, [WHITE, 0, 0.2], 12, 0.22); solid.tube([x, 0.4, z], [x, 0.425, z], 0.2, [0x4a3626, 0, 0], 12);
  for (let i = 0; i < 9; i++) { const a = i * 2.4, w = 0.16 + (i % 3) * 0.08; solid.tube([x, 0.42, z], [x + Math.cos(a) * w, (0.85 + (i % 4) * 0.14) * k, z + Math.sin(a) * w], 0.012, [0x3b6b34, 0, 0], 4); solid.blob(0.09, 0.17, 0.05, x + Math.cos(a) * w * 1.15, (0.95 + (i % 4) * 0.14) * k, z + Math.sin(a) * w * 1.15, [[0x4c8a3e, 0x5d9c48, 0x3f7a38][i % 3], 0, 0.1], 0.3, 6); }
  r.block(x - 0.22, x + 0.22, z - 0.22, z + 0.22);
}

/** Puerta redonda de la cámara acorazada, en la pared del fondo. */
export function vault(r: Room, x: number) {
  const { solid } = r, [, Z] = r.v.size, at = (a: number, d: number): [number, number] => [x + Math.cos(a) * d, 1.4 + Math.sin(a) * d];
  r.box(x - 1.5, x + 1.5, 0, r.v.ceiling, Z - 0.22, Z, 0x8b9197); solid.tube([x, 1.4, Z - 0.5], [x, 1.4, Z - 0.2], 1.22, [0x6d747a, 0, 0.5], 32); solid.tube([x, 1.4, Z - 0.6], [x, 1.4, Z - 0.48], 1.06, [0xb4babd, 0, 0.6], 32); solid.tube([x, 1.4, Z - 0.64], [x, 1.4, Z - 0.59], 0.42, [0x8d9498, 0, 0.6], 24);
  for (let i = 0; i < 16; i++) { const [px, y] = at((i * Math.PI) / 8, 0.92); solid.tube([px, y, Z - 0.63], [px, y, Z - 0.58], 0.05, [0x5e6469, 0, 0.5], 8); }
  for (let i = 0; i < 5; i++) { const [px, y] = at((i * Math.PI * 2) / 5 + 0.3, 0.4); solid.tube([x, 1.4, Z - 0.74], [px, y, Z - 0.74], 0.025, [0xd9b04a, 0, 0.6], 6); solid.blob(0.05, 0.05, 0.05, px, y, Z - 0.74, [0xd9b04a, 0, 0.6]); }
  solid.tube([x, 1.4, Z - 0.8], [x, 1.4, Z - 0.6], 0.08, [0xd9b04a, 0, 0.6], 12);
}

/** Carrito con el dinero que está por guardar. */
export function cart(r: Room, x: number, z: number) {
  r.box(x, x + 0.9, 0.55, 0.6, z, z + 0.6, STEEL); for (const [dx, dz] of [[0.05, 0.05], [0.85, 0.05], [0.05, 0.55], [0.85, 0.55]]) r.solid.tube([x + dx, 0, z + dz], [x + dx, 0.6, z + dz], 0.02, [STEEL, 0, 0.4], 5);
  for (let i = 0; i < 12; i++) { const a = x + 0.08 + (i % 4) * 0.2, b = z + 0.06 + (Math.floor(i / 4) % 2) * 0.26, up = i > 7 ? 0.08 : 0; r.box(a, a + 0.16, 0.6 + up, 0.675 + up, b, b + 0.22, i % 3 ? 0x6f9f5d : 0xd98f4a); }
}

/** Cámara de vigilancia colgada del techo. */
export function camera({ solid, v }: Room, x: number, z: number, dx: number, dz: number) {
  const H = v.ceiling;
  solid.tube([x, H - 0.16, z], [x, H, z], 0.02, [WHITE, 0, 0], 6); solid.tube([x, H - 0.18, z], [x + dx * 0.26, H - 0.24, z + dz * 0.26], 0.05, [WHITE, 0, 0.3], 10); solid.tube([x + dx * 0.26, H - 0.24, z + dz * 0.26], [x + dx * 0.28, H - 0.245, z + dz * 0.28], 0.035, [0x111318, 0, 0.6], 10);
}
