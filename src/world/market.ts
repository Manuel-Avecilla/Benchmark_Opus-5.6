import type { Shape } from "../actors/shape";
import type { Room } from "./interiors";
import { DISPLAY, fill, TEXT, words } from "./prints";

/** Piezas que comparten los supermercados. */
type G = CanvasRenderingContext2D;
export const seeded = (seed: number) => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

/** Cuatro baldas llenas. `kind`: botellas, cajas, latas o bolsas; en cada tramo, un producto repetido. */
export const goods = (seed: number, kinds: string[], hues: string[], back = "#26282b") => (g: G, w: number, h: number) => {
  const rnd = seeded(seed), row = h / 4;
  fill(back)(g, w, h);
  for (let j = 0; j < 4; j++) for (let x = 3; x < w - 8;) {
    const kind = kinds[Math.floor(rnd() * kinds.length)], color = hues[Math.floor(rnd() * hues.length)], tag = hues[Math.floor(rnd() * hues.length)], n = 3 + Math.floor(rnd() * 5);
    const wide = { bottle: 9, box: 17, can: 10, bag: 20 }[kind]!, tall = row * ({ bottle: 0.78, box: 0.7, can: 0.45, bag: 0.66 }[kind]!), y = (j + 1) * row - 4;
    const from = x;
    for (let i = 0; i < n && x < w - wide; i++, x += wide + 1.5) for (const up of kind === "can" ? [0, tall + 1] : [0]) {
      const t = y - up; g.fillStyle = color; g.beginPath();
      if (kind === "bottle") { g.roundRect(x, t - tall * 0.72, wide, tall * 0.72, 2); g.fill(); g.fillRect(x + wide * 0.32, t - tall, wide * 0.36, tall * 0.32); g.fillStyle = tag; g.fillRect(x + wide * 0.28, t - tall, wide * 0.44, 4); }
      else { g.roundRect(x, t - tall, wide, tall, kind === "bag" ? 5 : 1.5); g.fill(); }
      g.fillStyle = tag; g.fillRect(x, t - tall * 0.5, wide, tall * 0.26); g.fillStyle = "rgba(255,255,255,.75)"; g.fillRect(x + wide * 0.2, t - tall * 0.42, wide * 0.6, 2.5);
      g.fillStyle = "rgba(255,255,255,.22)"; g.fillRect(x + 1, t - tall * 0.7, 1.6, tall * 0.66); g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(x + wide - 1.5, t - tall * 0.7, 1.5, tall * 0.7);
    }
    g.fillStyle = rnd() < 0.3 ? "#f7d21c" : "#fff"; g.fillRect(from + 4, (j + 1) * row - 4, 15, 4);
    x += 3;
  }
};
/** Caja de fruta, vista desde arriba. */
export const crate = (seed: number, color: string, light: string, size: number, shape: "round" | "long" = "round", rim = "#0f5a35", bed = "#0a3a22") => (g: G, w: number, h: number) => {
  const rnd = seeded(seed); fill(rim)(g, w, h); g.fillStyle = bed; g.fillRect(6, 6, w - 12, h - 12);
  g.save(); g.beginPath(); g.rect(6, 6, w - 12, h - 12); g.clip();
  for (let y = h - 4; y > 0; y -= size * 0.8) for (let x = rnd() * size; x < w; x += size * (shape === "long" ? 1.9 : 1)) {
    g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.ellipse(x + 1.5, y + 2, size * (shape === "long" ? 1.05 : 0.6), size * 0.58, 0, 0, 7); g.fill();
    g.fillStyle = color; g.beginPath(); g.ellipse(x, y, size * (shape === "long" ? 1 : 0.56), size * (shape === "long" ? 0.42 : 0.54), rnd() * 0.5 - 0.25, 0, 7); g.fill();
    g.fillStyle = light; g.beginPath(); g.ellipse(x - size * 0.16, y - size * 0.16, size * 0.2, size * 0.14, 0, 0, 7); g.fill();
  }
  g.restore();
};
/** Letrero con marco. */
export const board = (text: string, back: string, ink = "#fff", small = "") => (g: G, w: number, h: number) => { fill(back)(g, w, h); g.strokeStyle = ink; g.lineWidth = 2; g.strokeRect(5, 5, w - 10, h - 10); words(g, text, w / 2, h * (small ? 0.4 : 0.53), h * 0.38, ink, DISPLAY, w - 24); if (small) words(g, small, w / 2, h * 0.75, h * 0.24, ink, TEXT, w - 24); };

/** Cartel colgado que se lee por los dos lados. */
export const hang = (r: Room, axisX: boolean, x: number, y: number, z: number, w: number, h: number, cell: number[], light?: number) => {
  for (const to of axisX ? (["-x", "+x"] as const) : (["-z", "+z"] as const)) r.panel(to, x + (axisX ? (to === "+x" ? 0.02 : -0.02) : 0), y, z + (axisX ? 0 : to === "+z" ? 0.02 : -0.02), w, h, cell, light);
  for (const s of [-1, 1]) { const [a, b] = axisX ? [x, z + s * w * 0.42] : [x + s * w * 0.42, z]; r.solid.tube([a, y + h, b], [a, r.v.ceiling, b], 0.007, [0x444444, 0, 0], 4); }
};
/** Carro de la compra, con la barra hacia −x. */
export const trolley = (x: number, z: number, solid: Shape, handle: number) => {
  const c = 0x9aa0a4; for (const y of [0.55, 0.78, 1]) for (const s of [-0.26, 0.26]) solid.tube([x, y, z + s], [x + 0.82, y, z + s * 0.85], 0.012, [c, 0, 0.5], 4);
  for (const d of [0, 0.27, 0.55, 0.82]) { for (const s of [-0.26, 0.26]) solid.tube([x + d, 0.52, z + s], [x + d, 1, z + s], 0.01, [c, 0, 0.5], 4); solid.tube([x + d, 0.52, z - 0.26], [x + d, 0.52, z + 0.26], 0.01, [c, 0, 0.5], 4); }
  solid.tube([x - 0.1, 1.05, z - 0.27], [x - 0.1, 1.05, z + 0.27], 0.022, [handle, 0, 0.2], 6); for (const s of [-0.24, 0.24]) { solid.tube([x - 0.1, 1.05, z + s], [x + 0.1, 0.2, z + s], 0.013, [c, 0, 0.5], 4); solid.tube([x + 0.1, 0.2, z + s], [x + 0.75, 0.2, z + s * 0.8], 0.013, [c, 0, 0.5], 4); for (const d of [0.12, 0.72]) solid.blob(0.05, 0.06, 0.025, x + d, 0.07, z + s * 0.9, [0x222222, 0, 0]); }
};
/** Balda de cuatro alturas a lo largo de x (`k` 0) o de z (`k` 1): de dónde a dónde, a qué distancia del otro eje y hacia qué lado mira. */
export const shelf = (r: Room, k: 0 | 1, from: number, to: number, at: number, s: 1 | -1, cells: number[][], glow?: number) => {
  const w = (to - from) / cells.length; cells.forEach((c, i) => { const m = from + (i + 0.5) * w, d = at + s * 0.36; if (k) r.panel(s > 0 ? "+x" : "-x", d, 0.16, m, w, 1.72, c, glow); else r.panel(s > 0 ? "+z" : "-z", m, 0.16, d, w, 1.72, c, glow); });
  for (let j = 0; j < 4; j++) { const y = 0.13 + j * 0.43, a = Math.min(at + s * 0.3, at + s * 0.48), b = a + 0.18; if (k) r.box(a, b, y, y + 0.035, from, to, 0xd8d8d4); else r.box(from, to, y, y + 0.035, a, b, 0xd8d8d4); }
};
/** Compra puesta en la cinta de la caja. */
export const belt = (hues: string[]) => (g: G, w: number, h: number) => { fill("#1f2022")(g, w, h); const rnd = seeded(37); for (let i = 0; i < 15; i++) { g.fillStyle = hues[i % hues.length]; g.fillRect(4 + rnd() * 26, i * 11 + rnd() * 4, 12 + rnd() * 10, 7 + rnd() * 4); } };
/** Caja con la cinta a lo largo de z, junto a la fachada. Quien cobra se pone al lado `s` de `x`, cerrado por los dos lados. */
export const till = (r: Room, x: number, s: 1 | -1, stripe: number, load: number[], lamp: number[]) => {
  const DARK = 0x2b2e33, STEEL = 0xb4b9bc, GREY = 0x8d9296, { solid } = r, span = (a: number, b: number): [number, number] => (s > 0 ? [x + a, x + b] : [x - b, x - a]);
  const box = (a: number, b: number, y0: number, y1: number, z0: number, z1: number, c: number) => r.box(...span(a, b), y0, y1, z0, z1, c), block = (a: number, b: number, z0: number, z1: number) => r.block(...span(a, b), z0, z1);
  box(-0.36, 0.36, 0, 0.84, 1.9, 5, GREY); box(-0.37, 0.37, 0.1, 0.34, 1.88, 5.02, stripe); box(-0.38, 0.38, 0.84, 0.88, 1.86, 5.04, STEEL); r.prints.quad([x - 0.27, 0.885, 4.95], [0.54, 0, 0], [0, 0, -1.75], load);
  box(0.02, 0.34, 0.88, 0.94, 2.75, 3.1, 0x111316); box(0.2, 0.25, 0.88, 1.4, 2.5, 2.55, DARK); box(0.05, 0.4, 1.25, 1.52, 2.46, 2.5, DARK); box(-0.34, -0.18, 0.88, 1.08, 2.4, 2.5, DARK);
  const post = x + s * 0.3; solid.tube([post, 0.88, 4.9], [post, 2.3, 4.9], 0.02, [STEEL, 0, 0.4], 6); hang(r, false, post, 2.2, 4.9, 0.44, 0.44, lamp, 1);
  block(-0.38, 0.38, 1.86, 5.04);
  box(0.38, 1.36, 0, 0.9, 4.96, 5.02, GREY); block(0.38, 1.36, 4.9, 5.04); box(1.34, 1.38, 0, 1.15, 1.9, 5.02, 0xc9ccce); block(1.3, 1.4, 1.86, 5.04); box(0.38, 1.36, 0, 0.9, 1.88, 1.94, GREY); block(0.38, 1.36, 1.86, 1.96);
};
