import type { V3 } from "../actors/shape";
import type { Room } from "./interiors";
import { board, crate, goods, hang, seeded, shelf } from "./market";
import { DISPLAY, fill, TEXT, words } from "./prints";

/** Lo que comparten los supermercados Menos: la marca, los rótulos y los muebles, que cada tienda coloca a su manera. */
type G = CanvasRenderingContext2D;
export const LIME = "#b5c71f", LEAF = "#6f9a3a", MINT = "#cfe8b4", RED = "#d3283a", INK = "#26301a", CREAM = "#f6f4ea";

/** Letras de bulto a trazos rectos, en una caja de 1 de alto. */
const STROKES: Record<string, [number, [number, number][]]> = {
  M: [0.92, [[0, 0], [0, 1], [0.46, 0.3], [0.92, 1], [0.92, 0]]], E: [0.6, [[0.6, 0], [0, 0], [0, 1], [0.6, 1]]], N: [0.74, [[0, 0], [0, 1], [0.74, 0], [0.74, 1]]],
  O: [0.76, [[0.2, 0], [0, 0.22], [0, 0.78], [0.2, 1], [0.56, 1], [0.76, 0.78], [0.76, 0.22], [0.56, 0], [0.2, 0]]], S: [0.62, [[0, 0.06], [0.44, 0], [0.62, 0.16], [0.6, 0.42], [0.04, 0.58], [0, 0.84], [0.18, 1], [0.6, 0.95]]],
};
export const italic = (g: G, text: string, x: number, y: number, size: number, color: string, max?: number) => { g.save(); g.translate(x, y); g.transform(1, 0, -0.2, 1, 0, 0); words(g, text, 0, 0, size, color, DISPLAY, max); g.restore(); };
/** El carro de la casa: vacío, y con un menos donde iría la compra. */
export function cart(g: G, x: number, y: number, r: number) {
  const disc = (k: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r * k, 0, 7); g.fill(); };
  disc(1, "#fff"); disc(0.93, MINT); disc(0.76, LEAF);
  g.fillStyle = MINT; g.beginPath(); for (const [a, b] of [[-0.42, -0.26], [0.5, -0.26], [0.36, 0.2], [-0.3, 0.2]]) g.lineTo(x + a * r, y + b * r); g.fill();
  g.strokeStyle = MINT; g.lineWidth = r * 0.07; g.beginPath(); g.moveTo(x - r * 0.62, y - r * 0.38); g.lineTo(x - r * 0.45, y - r * 0.38); g.lineTo(x - r * 0.3, y + r * 0.32); g.lineTo(x + r * 0.36, y + r * 0.32); g.stroke();
  for (const s of [-0.2, 0.28]) { g.fillStyle = MINT; g.beginPath(); g.arc(x + s * r, y + r * 0.46, r * 0.08, 0, 7); g.fill(); }
  g.fillStyle = RED; g.fillRect(x - r * 0.2, y - r * 0.09, r * 0.46, r * 0.13);
}
export const brand = (back: string, small: string) => (g: G, w: number, h: number) => { fill(back)(g, w, h); cart(g, h * 0.5, h * 0.5, h * 0.4); italic(g, "MENOS", h + (w - h) * 0.46, h * (small ? 0.42 : 0.53), h * 0.5, back === RED ? "#fff" : RED, (w - h) * 0.86); if (small) words(g, small, h + (w - h) * 0.46, h * 0.78, h * 0.17, back === RED ? "#fff" : INK, TEXT, (w - h) * 0.92); };
/** Foto de escaparate: género esparcido y una banda con el lema. */
export const still = (seed: number, back: string, line: string, small: string, paint: (g: G, x: number, y: number, i: number, rnd: () => number) => void) => (g: G, w: number, h: number) => {
  fill(back)(g, w, h); const rnd = seeded(seed);
  for (let i = 0; i < 46; i++) { g.save(); g.translate(((i % 8) + 0.2 + rnd() * 0.6) * (w / 8), (Math.floor(i / 8) + 0.2 + rnd() * 0.6) * (h / 6)); g.rotate(rnd() * 6.3); paint(g, 0, 0, i, rnd); g.restore(); }
  g.fillStyle = "rgba(255,255,255,.86)"; g.fillRect(w * 0.12, h * 0.44, w * 0.88, h * 0.22); words(g, line, w * 0.46, h * 0.51, h * 0.085, INK, TEXT, w * 0.6); words(g, small, w * 0.46, h * 0.6, h * 0.07, INK, TEXT, w * 0.6); italic(g, "MENOS", w * 0.89, h * 0.55, h * 0.085, RED, w * 0.17);
};
const oval = (g: G, c: string, a: number, b: number, dx = 0, dy = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(dx, dy, a, b, 0, 0, 7); g.fill(); };
export const fruit = (g: G, _x: number, _y: number, i: number, rnd: () => number) => {
  const k = 0.8 + rnd() * 0.5, c = ["#c8342a", "#f0a02c", "#5a8f34", "#4a2458", "#f2d23a", "#e2d2a4", "#d8604a"][i % 7];
  if (i % 7 === 3) for (let n = 0; n < 9; n++) { oval(g, "#38184a", 5 * k, 5 * k, (n % 3) * 8 - 8, Math.floor(n / 3) * 8 - 8); oval(g, "#7a5290", 2 * k, 2 * k, (n % 3) * 8 - 10, Math.floor(n / 3) * 8 - 10); }
  else { oval(g, c, 17 * k, (i % 3 ? 15 : 10) * k); oval(g, "rgba(255,255,255,.3)", 6 * k, 4 * k, -5, -5); oval(g, "#4a6a2a", 3, 2, 0, -14 * k); }
};
export const fish = (g: G, _x: number, _y: number, i: number, rnd: () => number) => {
  const k = 0.9 + rnd() * 0.5;
  if (i % 3 === 0) { g.strokeStyle = ["#3f6a3a", "#5a8a4a", "#2f5234"][i % 3 + (i % 2)]; g.lineWidth = 3; for (let n = -6; n <= 6; n++) { g.beginPath(); g.moveTo(n * 5, 0); g.lineTo(n * 5 + 12, n % 2 ? 24 : -24); g.stroke(); } return; }
  const c = ["#9ab0ba", "#d8848a", "#7a94a4", "#c8ccd0"][i % 4]; oval(g, c, 27 * k, 8 * k); g.fillStyle = c; g.beginPath(); g.moveTo(-22 * k, 0); g.lineTo(-36 * k, -9 * k); g.lineTo(-36 * k, 9 * k); g.fill(); oval(g, "rgba(255,255,255,.4)", 18 * k, 3 * k, 2, 3); oval(g, "#15181a", 2, 2, 19 * k, -2);
};

export const POLO = { top: 0xb5c71f, sleeve: 0xb5c71f, legs: 0x24262a, parts: 0 };
export const DARK = 0x2b2e33, STEEL = 0xb4b9bc, WHITE = 0xf3f3f0, GREEN = 0xb5c71f, WOOD = 0xb98a58, HOT = 0xd3283a;

/** Muebles de la sala. Los del fondo van contra la pared de `Z`; `x` es siempre el extremo de menor x. */
export function stock(r: Room) {
  const p = r.prints, [X, Z] = r.v.size, H = r.v.ceiling, { solid } = r;
  const kinds = [["#d2331f", "#f08a70", 14], ["#ee8420", "#ffc07a", 15], ["#4f9a34", "#a8d890", 13, "long"], ["#f2ce2e", "#fff3a0", 13], ["#4a2560", "#9a70b8", 13, "long"], ["#8fbf3a", "#d8f0a0", 14], ["#b98a54", "#e0c090", 13], ["#c02c50", "#f0a0b0", 10]].map(([a, b, s, long], i) => p.cell(96, 70, crate(203 + i * 2, a as string, b as string, s as number, (long as "long") ?? "round", "#8fa224", "#3a3c1a")));
  const tag = ["0,98", "1,28", "0,78", "2,18"].map((n) => p.cell(56, 40, (g, w, h) => { fill("#fff")(g, w, h); g.fillStyle = RED; g.fillRect(0, 0, w, 11); words(g, n, w / 2, 27, 20, INK); }));
  /** Lado de la sala en que se apoya un mueble: 1, la pared de x = 0; −1, la de enfrente. */
  const side = (s: 1 | -1) => ({ at: (d: number) => (s > 0 ? 0.32 + d : X - d), to: s > 0 ? ("+x" as const) : ("-x" as const), box: (a: number, b: number, y0: number, y1: number, z0: number, z1: number, c: number, to = solid) => r.box(...(s > 0 ? [0.32 + a, 0.32 + b] : [X - b, X - a]) as [number, number], y0, y1, z0, z1, c, to) });

  /** Grada de fruta de ocho metros contra una pared. */
  const tiers = (s: 1 | -1, z0: number) => {
    const { at, to, box } = side(s);
    for (let i = 0; i < 8; i++) { const z = z0 + i; for (const [j, [near, y]] of [[1.35, 0.55], [0.7, 0.95]].entries()) { p.quad([at(near), y, s > 0 ? z + 0.97 : z + 0.03], [0, 0, -s * 0.94], [-s * 0.66, 0.26, 0], kinds[(i * 3 + j * 5) % 8]); box(near, near + 0.02, y - 0.12, y + 0.02, z, z + 1, 0x8fa224); r.panel(to, at(near + 0.025), y - 0.14, z + 0.5, 0.24, 0.17, tag[(i + j) % 4]); } }
    box(0, 1.33, 0, 0.5, z0, z0 + 8, WOOD); box(0, 0.68, 0.5, 0.92, z0, z0 + 8, WOOD); r.mass(Math.min(at(0), at(1.38)), Math.max(at(0), at(1.38)), z0 - 0.05, z0 + 8.05);
    r.panel(to, at(0.02), 1.7, z0 + 4, 7.6, 0.85, p.cell(600, 66, (g, w, h) => { fill("#3f6a2a")(g, w, h); words(g, "FRUTERÍA", w * 0.17, h * 0.53, 38, "#fff"); words(g, "de temporada. No decimos de cuál.", w * 0.63, h * 0.53, 26, MINT, TEXT, w * 0.62); }), 1);
  };
  /** Isla de fruta de dos caras. */
  const island = (x0: number, z: number, k: number) => {
    r.box(x0, x0 + 3.4, 0, 0.62, z - 0.75, z + 0.75, WOOD); r.box(x0 - 0.02, x0 + 3.42, 0, 0.1, z - 0.77, z + 0.77, DARK); r.box(x0, x0 + 3.4, 0.62, 1.04, z - 0.08, z + 0.08, WOOD); r.block(x0 - 0.05, x0 + 3.45, z - 0.8, z + 0.8);
    for (let i = 0; i < 4; i++) for (const s of [1, -1] as const) { const a = x0 + i * 0.85 + 0.03, near = z + s * 0.76; p.quad([s > 0 ? a : a + 0.79, 0.68, near], [s * 0.79, 0, 0], [0, 0.32, -s * 0.66], kinds[(i * 2 + k * 3 + (s > 0 ? 1 : 4)) % 8]); r.box(a, a + 0.79, 0.6, 0.71, near - 0.01, near + 0.01, 0x8fa224); r.panel(s > 0 ? "+z" : "-z", a + 0.4, 0.42, near + s * 0.025, 0.24, 0.17, tag[(i + k + 1) % 4]); }
  };

  const range = [goods(241, ["box", "bag"], [RED, "#f2ce2e", "#e87a22", "#7a3f1e", "#f6ead0"], "#33373c"), goods(243, ["can", "bottle"], ["#2f7d3f", "#e8b04a", "#8a1f16", "#f6f4ee"], "#33373c"), goods(245, ["bottle"], ["#2a72b8", "#7ab8e0", RED, "#e87a22", "#2f9a5a"], "#33373c"), goods(247, ["bottle", "box"], ["#1f56a8", "#e63a78", "#f2ce2e", "#33b0a0", "#fff"], "#33373c")].map((d) => p.cell(360, 150, d));
  const bare = p.cell(360, 150, (g, w, h) => { fill("#3b3f43")(g, w, h); for (let j = 0; j < 4; j++) { g.fillStyle = "#4b5054"; g.fillRect(0, j * h / 4, w, 4); } g.fillStyle = RED; g.fillRect(w * 0.63, h * 0.75 - 22, 11, 18); g.fillStyle = "#fff"; g.fillRect(w * 0.63, h * 0.75 - 16, 11, 5); });
  const end = p.cell(100, 190, (g, w, h) => { fill(LIME)(g, w, h); g.fillStyle = RED; g.fillRect(0, 0, w, 44); words(g, "-1 cént.", w / 2, 16, 20, "#fff"); words(g, "¡LOCURA!", w / 2, 34, 13, "#fff"); for (let i = 0; i < 12; i++) { g.fillStyle = ["#e87a22", "#f4f2ea", "#2f7d3f"][i % 3]; g.beginPath(); g.roundRect(9 + (i % 3) * 29, 54 + Math.floor(i / 3) * 33, 24, 27, 3); g.fill(); g.fillStyle = "rgba(255,255,255,.55)"; g.fillRect(13 + (i % 3) * 29, 64 + Math.floor(i / 3) * 33, 16, 5); } });
  /** Un lineal, de `A` a `B`; el vacío se ha tomado el nombre al pie de la letra. */
  const gondola = (x: number, A: number, B: number, i: number, name: string, empty = false) => {
    r.box(x - 0.46, x + 0.46, 0, 0.13, A, B, DARK); r.box(x - 0.3, x + 0.3, 0.13, 1.9, A, B, 0x3a3e43); r.box(x - 0.42, x + 0.42, 1.86, 1.92, A, B, DARK);
    shelf(r, 1, A, B, x, -1, [range[i % 4]]); shelf(r, 1, A, B, x, 1, [empty ? bare : range[(i + 1) % 4]]);
    for (const [z, to] of [[A, "-z"], [B, "+z"]] as const) { const s = to === "+z" ? 1 : -1; r.box(x - 0.46, x + 0.46, 0, 1.95, Math.min(z, z + s * 0.08), Math.max(z, z + s * 0.08), DARK); r.panel(to, x, 0.12, z + s * 0.09, 0.84, 1.6, end); }
    r.mass(x - 0.48, x + 0.48, A - 0.08, B + 0.08);
    hang(r, false, x, 2.35, A - 0.3, empty ? 2.2 : 1.6, 0.44, p.cell(empty ? 250 : 180, 50, board(name, empty ? RED : "#5f7d1e")));
  };

  const ice = p.cell(300, 70, (g, w, h) => { fill("#e2ecf0")(g, w, h); const rnd = seeded(261); for (let i = 0; i < 60; i++) { g.save(); g.translate(rnd() * w, rnd() * h); g.rotate(rnd() - 0.5); g.fillStyle = ["#3f8fc0", "#f4f4f0", RED, "#e8b04a", "#5a9a5a"][i % 5]; g.fillRect(-14, -9, 28, 18); g.fillStyle = "rgba(255,255,255,.65)"; g.fillRect(-9, -4, 15, 4); g.restore(); } });
  const freezer = (x: number, A: number, B: number) => {
    r.box(x - 0.6, x + 0.6, 0, 0.7, A, B, WHITE); r.box(x - 0.62, x + 0.62, 0.5, 0.58, A - 0.02, B + 0.02, GREEN); p.quad([x + 0.5, 0.72, A + 0.1], [0, 0, B - A - 0.2], [-1, 0, 0], ice, 1); r.box(x - 0.56, x + 0.56, 0.86, 0.875, A + 0.04, B - 0.04, 0xc6dde4, r.glass); for (const s of [-0.58, 0.58]) r.box(x + s - 0.03, x + s + 0.03, 0.7, 0.9, A, B, STEEL); for (let i = 0; i <= 3; i++) { const z = A + (i * (B - A)) / 3; r.box(x - 0.6, x + 0.6, 0.86, 0.9, z - 0.03, z + 0.03, STEEL); } r.block(x - 0.62, x + 0.62, A, B);
    hang(r, false, x, 2.35, A - 0.3, 2, 0.5, p.cell(240, 60, board("CONGELADOS", "#1b7a94", "#fff", "menos 18 grados, por una vez")));
  };

  /** Neveras con puerta de cristal, de `A` a `A` + 12, a lo largo de una pared. */
  const fridges = (s: 1 | -1, A: number) => {
    const { at, to, box } = side(s), B = A + 12, cold = p.cell(480, 150, goods(251, ["bottle", "box", "can"], ["#f4f6f8", "#8fc4e8", RED, "#f2ce2e", "#d8a0b0", "#5a9a5a"], "#dfe8ec"));
    box(0, 0.72, 0, 0.16, A, B, DARK); box(0, 0.76, 2, 2.45, A, B, 0xe9ebea); box(0, 0.2, 0.16, 2, A, B, 0xdfe8ec); for (const z of [A + 3, A + 9]) r.panel(to, at(0.3), 0.16, z, 6, 1.84, cold, 1);
    box(0.665, 0.68, 0.16, 2, A, B, 0xc6dde4, r.glass); for (let i = 0; i <= 12; i++) box(0.64, 0.72, 0.16, 2, A + i - 0.025, A + i + 0.025, 0x3a3e43); r.mass(Math.min(at(-0.32), at(0.76)), Math.max(at(-0.32), at(0.76)), A, B);
    for (const [z, t] of [[A + 3, "LÁCTEOS"], [A + 9, "PLATOS PREPARADOS (MENOS EL TUYO)"]] as const) r.panel(to, at(0.77), 2.05, z, 4.6, 0.34, p.cell(400, 30, (g, w, h) => { fill("#e9ebea")(g, w, h); words(g, t, w / 2, h / 2 + 1, 20, INK, DISPLAY, w - 10); }), 1);
  };

  const loaf = [["#d99a4a", "#f2cf94", 16, "long"], ["#c27a34", "#e8b878", 15], ["#e6b866", "#f8e0a8", 18, "long"]].map(([a, b, s, long], i) => p.cell(96, 70, crate(271 + i * 2, a as string, b as string, s as number, (long as "long") ?? "round", "#7a5230", "#3a2414")));
  /** Horno, de 8,2 m: cestas inclinadas contra el fondo. */
  const bakery = (x0: number) => {
    r.box(x0, x0 + 8.2, 0, 0.6, Z - 1.1, Z, 0x6a4628); r.box(x0, x0 + 8.2, 0.6, 2.7, Z - 0.12, Z, 0x4a3020); r.mass(x0, x0 + 8.2, Z - 1.15, Z);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) { const x = x0 + 0.1 + i; p.quad([x + 0.95, 0.66 + j * 0.62, Z - 1.05 + j * 0.42], [-0.92, 0, 0], [0, 0.3, 0.5], loaf[(i + j) % 3]); r.box(x, x + 0.98, 0.56 + j * 0.62, 0.68 + j * 0.62, Z - 1.08 + j * 0.42, Z - 1.05 + j * 0.42, 0x4a3020); }
    r.panel("-z", x0 + 4.1, 2.05, Z - 0.13, 5, 0.6, p.cell(420, 50, (g, w, h) => { fill("#4a3020")(g, w, h); words(g, "HORNO: PAN DE HOY, MENOS EL DE AYER", w / 2, h / 2 + 1, 24, "#ffe2a8", DISPLAY, w - 10); }), 1);
  };

  const F = Z - 2.5;
  /** Charcutería, de 7,8 m, con los jamones colgados. */
  const deli = (x0: number) => {
    const slices = p.cell(420, 60, (g, w, h) => { fill("#efe6d6")(g, w, h); const rnd = seeded(281); for (let i = 0; i < 36; i++) { g.save(); g.translate((i + 0.5) * (w / 36), h * (0.3 + rnd() * 0.4)); oval(g, ["#a8332a", "#f0cf70", "#c86a50", "#e8a8a0"][i % 4], 7, 15); g.restore(); } });
    r.box(x0, x0 + 7.8, 0, 0.95, F, F + 0.8, 0x5f7d1e); r.box(x0 - 0.05, x0 + 7.85, 0.95, 1, F - 0.05, F + 0.85, 0xe4dcc8); p.quad([x0 + 7.75, 1.01, F + 0.04], [-7.7, 0, 0], [0, 0, 0.7], slices); r.box(x0, x0 + 7.8, 1, 1.36, F, F + 0.015, 0xc6dde4, r.glass); r.mass(x0 - 0.05, x0 + 7.85, F - 0.05, F + 0.9);
    solid.tube([x0 + 0.4, 2.72, Z - 1.1], [x0 + 7.4, 2.72, Z - 1.1], 0.03, [STEEL, 0, 0.6], 6); for (const x of [x0 + 0.6, x0 + 3.9, x0 + 7.2]) solid.tube([x, 2.72, Z - 1.1], [x, H, Z - 1.1], 0.012, [0x444444, 0, 0], 4);
    for (let i = 0; i < 13; i++) { const x = x0 + 0.7 + i * 0.53, z = Z - 1.1; if (i === 8) { r.panel("-z", x, 2.3, z, 0.44, 0.3, p.cell(76, 50, (g, w, h) => { fill("#fff")(g, w, h); words(g, "UNO", w / 2, 17, 16, RED); words(g, "MENOS", w / 2, 35, 16, RED); })); continue; } solid.tube([x, 2.7, z], [x, 2.44, z], 0.022, [0x2a1a14, 0, 0], 6, 0.03); solid.blob(0.13, 0.27, 0.085, x, 2.2, z, [i % 3 ? 0x8a4a2a : 0x74381e, 0, 0.35]); solid.blob(0.09, 0.13, 0.06, x + 0.02, 1.96, z - 0.02, [0xd8b070, 0, 0.2]); }
    r.guest(x0 + 3.9, Z - 1.4, "-z", 561, true, POLO); r.guest(x0 + 2, F - 0.7, "+z", 563, true); r.panel("-z", x0 + 3.9, H - 0.65, Z - 0.02, 5.4, 0.5, p.cell(420, 40, (g, w, h) => { fill("#5f7d1e")(g, w, h); words(g, "CHARCUTERÍA: AL CORTE O AL MENOS", w / 2, h / 2 + 1, 23, "#fff", DISPLAY, w - 10); }), 1);
  };
  /** Pescadería, de 6,4 m: el mostrador es una barca con la proa hacia x = 0. */
  const boat = (FX: number) => {
    const TX = FX + 6.4, hull = 0x2a5f8a;
    r.box(FX + 0.6, TX, 0, 0.8, F, F + 0.9, hull); r.box(FX + 0.6, TX, 0.8, 0.92, F - 0.04, F + 0.94, WHITE); r.box(FX + 0.6, TX, 0.3, 0.38, F - 0.012, F, HOT);
    for (let i = 0; i < 6; i++) { const k = i / 6, w = 0.45 * (1 - k * k); r.box(FX + 0.6 - (i + 1) * 0.12, FX + 0.6 - i * 0.12, 0.05 * i, 0.8 + 0.05 * i, F + 0.45 - w, F + 0.45 + w, hull); r.box(FX + 0.6 - (i + 1) * 0.12, FX + 0.6 - i * 0.12, 0.8 + 0.05 * i, 0.94 + 0.05 * i, F + 0.42 - w, F + 0.48 + w, WHITE); }
    p.quad([TX - 0.05, 0.93, F + 0.02], [-(TX - FX - 0.7), 0, 0], [0, 0.12, 0.86], p.cell(420, 66, (g, w, h) => { fill("#e4eef2")(g, w, h); const rnd = seeded(291); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${150 + rnd() * 90},190,210,.35)`; g.fillRect(rnd() * w, rnd() * h, 6, 5); } for (let i = 0; i < 30; i++) { g.save(); g.translate((i + 0.6) * (w / 30.5), h * (0.32 + (i % 2) * 0.34)); g.rotate(1.3 + rnd() * 0.3); g.scale(0.55, 0.62); fish(g, 0, 0, i * 3 + 1, rnd); g.restore(); } }), 1);
    r.panel("-z", FX + 3.5, 0.44, F - 0.045, 2.2, 0.3, p.cell(200, 30, (g, w, h) => { fill("#2a5f8a")(g, w, h); italic(g, "LA MERMA", w / 2, h / 2 + 1, 23, "#fff"); }), 1);
    r.block(FX - 0.1, TX + 0.05, F - 0.06, F + 0.96, 1.2); solid.tube([FX + 2, 0.9, F + 0.8], [FX + 2, 3.1, F + 0.8], 0.035, [0xc89a60, 0, 0.1], 7); solid.tube([FX + 2, 3, F + 0.8], [FX + 5, 2.4, F + 0.8], 0.02, [0xc89a60, 0, 0.1], 6);
    r.panel("-z", FX + 3.6, H - 0.98, Z - 0.02, 5.2, 0.8, p.cell(420, 66, (g, w, h) => { fill("#16406a")(g, w, h); words(g, "PESCADERÍA", w / 2, h * 0.36, 30, "#fff"); words(g, "todos los días menos el que vienes", w / 2, h * 0.76, 19, "#bfe0f0", TEXT); }), 1);
    r.guest(FX + 4.2, Z - 0.9, "-z", 571, true, { top: 0xf2f4f4, sleeve: 0xf2f4f4, legs: 0x16406a, parts: 0 }); r.guest(FX + 2.2, F - 0.8, "+z", 577, true);
  };
  return { tiers, island, gondola, freezer, fridges, bakery, deli, boat };
}

/** Rótulo de bulto MENOS y el carro. `k` 0 se lee hacia la esquina del local y 1 hacia dentro. */
export function signage(r: Room) {
  const p = r.prints, out = r.outside;
  const red = p.cell(16, 16, fill(RED));
  const letters = (k: 0 | 1, s: number, y: number, h: number) => {
    const at = (u: number, n: number, d: number): V3 => (k ? [-d, y + n * h, s + (u + n * 0.2) * h] : [s - (u + n * 0.2) * h, y + n * h, -d]); let u = 0; const T = 0.125;
    for (const c of "MENOS") {
      const [wide, pts] = STROKES[c], lines = c === "E" ? [pts, [[0, 0.5], [0.52, 0.5]] as [number, number][]] : [pts];
      for (const line of lines) for (let i = 1; i < line.length; i++) {
        const [a, b] = [line[i - 1], line[i]], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), tx = (dx / l) * T, ty = (dy / l) * T;
        out.tube(at(u + a[0], a[1], 0.08), at(u + b[0], b[1], 0.08), T * h * 0.98, [0xa81c2c, 0, 0.2], 8);
        // cara luminosa: un paralelogramo por trazo, prolongado lo justo para cerrar los codos
        const K = 0.45, o = at(u + a[0] - tx * K - ty, a[1] - ty * K + tx, 0.19), e = at(u + b[0] + tx * K - ty, b[1] + ty * K + tx, 0.19), w = at(u + a[0] - tx * K + ty, a[1] - ty * K - tx, 0.19), sub = (m: V3, n: V3): V3 => [m[0] - n[0], m[1] - n[1], m[2] - n[2]];
        p.quad(w, sub(e, o), sub(o, w), red, 1);
      }
      u += wide + 0.34;
    }
  };
  const emblem = p.cell(150, 150, (g, w, h) => cart(g, w / 2, h / 2, w / 2));
  const badge = (x: number, y: number, k: number) => { for (const [rad, z, c] of [[1, 0.1, 0xffffff], [0.93, 0.14, 0xb4dc94], [0.74, 0.16, 0x6f9a3a]]) out.tube([x, y, 0], [x, y, -z], rad * k, [c, 0, 0.2], 30); r.panel("-z", x, y - k, -0.165, 2 * k, 2 * k, emblem, 1); };
  const offer = (a: string, b: string, c: string) => p.cell(100, 140, (g, w, h) => { fill(RED)(g, w, h); g.fillStyle = "#f6d020"; g.fillRect(6, 8, w - 12, 30); words(g, a, w / 2, 24, 18, RED, DISPLAY, w - 18); words(g, b, w / 2, 66, 23, "#fff", DISPLAY, w - 12); words(g, c, w / 2, 100, 16, "#fff", TEXT, w - 10); });
  return { letters, badge, offer };
}
