import type { Finish, Shape, V3 } from "./shape";

/** Chapa sobre la que se rotula: ancho del costado a cada altura y punto del capó. */
export interface Panel { skin: (z: number, y: number) => number; hood: (x: number, z: number) => number; fine: boolean; nose: number; tail: number }

const WHITE: Finish = [0xf4f4f0, 0, 0.5], RED: Finish = [0xc4161c, 0, 0.5], YELLOW: Finish = [0xf6c21a, 0, 0.5], GOLD: Finish = [0xc79a3a, 0, 0.8], ORANGE: Finish = [0xf08a1c, 0, 0.6], LEAF: Finish = [0x3f7a35, 0, 0.3];
/** Letras de trazo recto, en un hueco de 0,6 de ancho por 1 de alto. */
const FONT: Record<string, [number, number][][]> = {
  P: [[[0, 0], [0, 1], [0.45, 1], [0.6, 0.86], [0.6, 0.6], [0.45, 0.46], [0, 0.46]]], O: [[[0.14, 0], [0, 0.16], [0, 0.84], [0.14, 1], [0.46, 1], [0.6, 0.84], [0.6, 0.16], [0.46, 0], [0.14, 0]]],
  L: [[[0, 1], [0, 0], [0.55, 0]]], I: [[[0.3, 0], [0.3, 1]]], Í: [[[0.3, 0], [0.3, 0.86]], [[0.24, 1.14], [0.46, 1.34]]],
  S: [[[0.6, 0.86], [0.46, 1], [0.14, 1], [0, 0.86], [0, 0.66], [0.14, 0.53], [0.46, 0.47], [0.6, 0.34], [0.6, 0.14], [0.46, 0], [0.14, 0], [0, 0.14]]],
  A: [[[0, 0], [0.3, 1], [0.6, 0]], [[0.12, 0.3], [0.48, 0.3]]], N: [[[0, 0], [0, 1], [0.6, 0], [0.6, 1]]],
  T: [[[0, 1], [0.6, 1]], [[0.3, 1], [0.3, 0]]], U: [[[0, 1], [0, 0.16], [0.14, 0], [0.46, 0], [0.6, 0.16], [0.6, 1]]],
  G: [[[0.6, 0.84], [0.46, 1], [0.14, 1], [0, 0.84], [0, 0.16], [0.14, 0], [0.46, 0], [0.6, 0.16], [0.6, 0.48], [0.34, 0.48]]], R: [[[0, 0], [0, 1], [0.45, 1], [0.6, 0.86], [0.6, 0.6], [0.45, 0.46], [0, 0.46]], [[0.3, 0.46], [0.6, 0]]],
  5: [[[0.58, 1], [0.04, 1], [0, 0.56], [0.44, 0.58], [0.6, 0.44], [0.6, 0.14], [0.46, 0], [0.12, 0], [0, 0.12]]],
};
FONT.E = [[[0.56, 1], [0, 1], [0, 0], [0.56, 0]], [[0, 0.52], [0.46, 0.52]]]; FONT.Z = [[[0, 1], [0.6, 1], [0, 0], [0.6, 0]]];
FONT.C = [[[0.6, 0.84], [0.46, 1], [0.14, 1], [0, 0.84], [0, 0.16], [0.14, 0], [0.46, 0], [0.6, 0.16]]]; FONT.B = [[[0, 0], [0, 1], [0.44, 1], [0.57, 0.88], [0.57, 0.66], [0.44, 0.53], [0, 0.53]], [[0.44, 0.53], [0.6, 0.38], [0.6, 0.14], [0.46, 0], [0, 0]]];
FONT.D = [[[0, 0], [0, 1], [0.4, 1], [0.6, 0.8], [0.6, 0.2], [0.4, 0], [0, 0]]]; FONT.M = [[[0, 0], [0, 1], [0.32, 0.4], [0.64, 1], [0.64, 0]]];
FONT[0] = FONT.O; FONT[" "] = [];

/** Rótulo de trazos: `put` lleva cada punto (avance, altura) a la chapa. */
export function write(s: Shape, text: string, size: number, wide: number, f: Finish, from: V3, put: (u: number, v: number) => V3, weight = 0.235) {
  let at = 0;
  for (const letter of text) {
    for (const line of FONT[letter]) for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]].map(([u, v]) => [at + u * size * wide, v * size]), dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, w = (weight * size) / 2, ex = (dx / l) * w * 0.7, ey = (dy / l) * w * 0.7, nx = (-dy / l) * w, ny = (dx / l) * w;
      s.grid([[a[0] - ex, a[1] - ey], [b[0] + ex, b[1] + ey]].map(([u, v]) => [put(u + nx, v + ny), put(u - nx, v - ny)]), f, from);
    }
    at += size * wide * (letter === "I" || letter === "Í" ? 0.86 : 0.88);
  }
}
export const length = (text: string, size: number, wide: number) => text.length * size * wide * 0.88 - size * wide * 0.28;

/** «Polisía Nasional»: parodia del coche patrulla español. Franja diagonal, rótulos y una naranja por escudo. */
export function livery(s: Shape, { skin, hood, fine, nose, tail }: Panel, o: { /** Franja: arriba y abajo. */ stripe: [number, number]; top: number; foot: number; /** Dónde empieza el rótulo por delante, y cuánto cabe. */ text: [number, number]; size: number; number: number; bonnet: number }) {
  for (const side of [-1, 1]) {
    const on = (z: number, y: number, lift = 0.012): V3 => [side * (skin(z, y) + lift), y, z], from: V3 = [0, 0.6, 0], rows = fine ? [0, 0.25, 0.5, 0.75, 1] : [0, 1];
    for (const [z0, z1, f] of [[-0.24, -0.11, RED], [-0.11, 0.11, YELLOW], [0.11, 0.24, RED]] as const)
      s.grid(rows.map((t) => { const y = o.foot + (o.top - o.foot) * t, z = o.stripe[1] + (o.stripe[0] - o.stripe[1]) * t; return [on(z + z0, y), on(z + z1, y)]; }), f, from);
    // filete blanco al pie de las puertas, por debajo de la franja
    for (const [a, b] of [[-0.9, o.stripe[1] - 0.27], [o.stripe[1] + 0.24, 0.92]]) s.grid([a, b].map((z) => [on(z, o.foot), on(z, o.foot + 0.045)]), WHITE, from);
    const [z0, room] = o.text, y1 = o.top - o.size * 1.5, y0 = y1 - o.size * 1.45;
    if (!fine) { for (const [y, w] of [[y1, 0.8], [y0, 0.95]]) s.grid([z0, z0 + room * w].map((z) => [on(z, y + 0.02), on(z, y + o.size * 0.8)]), WHITE, from); continue; }
    // en cada lado se lee de izquierda a derecha: el rótulo avanza hacia el morro en el derecho y hacia la zaga en el izquierdo
    const line = (text: string, y: number, start: number, size: number, wide: number) => write(s, text, size, wide, WHITE, from, (u, v) => on(side > 0 ? start + length(text, size, wide) - u : start + u, y + v));
    const wide = room / length("NASIONAL", o.size, 1);
    line("POLISÍA", y1, side > 0 ? z0 + room - length("POLISÍA", o.size, wide) : z0, o.size, wide); line("NASIONAL", y0, z0, o.size, wide);
    line("005", o.top - 0.16, o.number, 0.1, 0.85);
    // escudo: una naranja con su hoja, en la aleta de atrás
    const z = tail - 0.36, y = o.top - 0.06; badge(s, (u, v, k) => on(z + u * side * -1, y + v, 0.012 + k * 0.004), 0.085, from);
  }
  const under: V3 = [0, 0, 0], plane = (x: number, z: number, k = 0): V3 => [x, hood(x, z) + 0.008 + k * 0.004, z];
  if (!fine) { s.grid([-0.36, 0.36].map((x) => [plane(x, nose + o.bonnet), plane(x, nose + o.bonnet + 0.09)]), WHITE, under); return; }
  // en el capó se lee desde delante
  const w = length("POLISÍA", 0.13, 1);
  write(s, "POLISÍA", 0.13, 1, WHITE, under, (u, v) => plane(w / 2 - u, nose + o.bonnet - 0.1 + v));
  for (const [i, f] of [RED, YELLOW, RED].entries()) s.grid([0, 1].map((k) => [0, 1].map((t): V3 => plane(-w / 2 - 0.04 - (i + k) * 0.03 + t * 0.03, nose + o.bonnet - 0.09 + t * 0.1))), f, under);
  badge(s, (u, v, k) => plane(-u, nose + o.bonnet + 0.31 + v * 0.95, k), 0.115, under);
}

function badge(s: Shape, put: (u: number, v: number, k: number) => V3, r: number, from: V3) {
  const disc = (radius: number, k: number, f: Finish, x = 0, y = 0, squash = 1) => s.grid(Array.from({ length: 13 }, (_, i) => { const a = (i * Math.PI) / 6; return [put(x + Math.cos(a) * radius * 0.02, y + Math.sin(a) * radius * 0.02 * squash, k), put(x + Math.cos(a) * radius, y + Math.sin(a) * radius * squash, k)]; }), f, from);
  disc(r, 0, GOLD); disc(r * 0.62, 1, ORANGE, 0, -r * 0.12); disc(r * 0.34, 2, LEAF, r * 0.26, r * 0.56, 0.5);
}
