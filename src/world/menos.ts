import type { V3 } from "../actors/shape";
import type { Walls } from "./collision";
import { Room } from "./interiors";
import { belt, board, crate, goods, hang, seeded, shelf, till, trolley } from "./market";
import { DISPLAY, fill, TEXT, words } from "./prints";
import { toWorld, type Venue } from "./venues";

type G = CanvasRenderingContext2D;
const LIME = "#b5c71f", LEAF = "#6f9a3a", MINT = "#cfe8b4", RED = "#d3283a", INK = "#26301a", CREAM = "#f6f4ea";

/** Letras de bulto a trazos rectos, en una caja de 1 de alto. */
const STROKES: Record<string, [number, [number, number][]]> = {
  M: [0.92, [[0, 0], [0, 1], [0.46, 0.3], [0.92, 1], [0.92, 0]]], E: [0.6, [[0.6, 0], [0, 0], [0, 1], [0.6, 1]]], N: [0.74, [[0, 0], [0, 1], [0.74, 0], [0.74, 1]]],
  O: [0.76, [[0.2, 0], [0, 0.22], [0, 0.78], [0.2, 1], [0.56, 1], [0.76, 0.78], [0.76, 0.22], [0.56, 0], [0.2, 0]]], S: [0.62, [[0, 0.06], [0.44, 0], [0.62, 0.16], [0.6, 0.42], [0.04, 0.58], [0, 0.84], [0.18, 1], [0.6, 0.95]]],
};
const italic = (g: G, text: string, x: number, y: number, size: number, color: string, max?: number) => { g.save(); g.translate(x, y); g.transform(1, 0, -0.2, 1, 0, 0); words(g, text, 0, 0, size, color, DISPLAY, max); g.restore(); };
/** El carro de la casa: vacío, y con un menos donde iría la compra. */
function cart(g: G, x: number, y: number, r: number) {
  const disc = (k: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r * k, 0, 7); g.fill(); };
  disc(1, "#fff"); disc(0.93, MINT); disc(0.76, LEAF);
  g.fillStyle = MINT; g.beginPath(); for (const [a, b] of [[-0.42, -0.26], [0.5, -0.26], [0.36, 0.2], [-0.3, 0.2]]) g.lineTo(x + a * r, y + b * r); g.fill();
  g.strokeStyle = MINT; g.lineWidth = r * 0.07; g.beginPath(); g.moveTo(x - r * 0.62, y - r * 0.38); g.lineTo(x - r * 0.45, y - r * 0.38); g.lineTo(x - r * 0.3, y + r * 0.32); g.lineTo(x + r * 0.36, y + r * 0.32); g.stroke();
  for (const s of [-0.2, 0.28]) { g.fillStyle = MINT; g.beginPath(); g.arc(x + s * r, y + r * 0.46, r * 0.08, 0, 7); g.fill(); }
  g.fillStyle = RED; g.fillRect(x - r * 0.2, y - r * 0.09, r * 0.46, r * 0.13);
}
const brand = (back: string, small: string) => (g: G, w: number, h: number) => { fill(back)(g, w, h); cart(g, h * 0.5, h * 0.5, h * 0.4); italic(g, "MENOS", h + (w - h) * 0.46, h * (small ? 0.42 : 0.53), h * 0.5, back === RED ? "#fff" : RED, (w - h) * 0.86); if (small) words(g, small, h + (w - h) * 0.46, h * 0.78, h * 0.17, back === RED ? "#fff" : INK, TEXT, (w - h) * 0.92); };
/** Foto de escaparate: género esparcido y una banda con el lema. */
const still = (seed: number, back: string, line: string, small: string, paint: (g: G, x: number, y: number, i: number, rnd: () => number) => void) => (g: G, w: number, h: number) => {
  fill(back)(g, w, h); const rnd = seeded(seed);
  for (let i = 0; i < 46; i++) { g.save(); g.translate(((i % 8) + 0.2 + rnd() * 0.6) * (w / 8), (Math.floor(i / 8) + 0.2 + rnd() * 0.6) * (h / 6)); g.rotate(rnd() * 6.3); paint(g, 0, 0, i, rnd); g.restore(); }
  g.fillStyle = "rgba(255,255,255,.86)"; g.fillRect(w * 0.12, h * 0.44, w * 0.88, h * 0.22); words(g, line, w * 0.46, h * 0.51, h * 0.085, INK, TEXT, w * 0.6); words(g, small, w * 0.46, h * 0.6, h * 0.07, INK, TEXT, w * 0.6); italic(g, "MENOS", w * 0.89, h * 0.55, h * 0.085, RED, w * 0.17);
};
const oval = (g: G, c: string, a: number, b: number, dx = 0, dy = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(dx, dy, a, b, 0, 0, 7); g.fill(); };
const fruit = (g: G, _x: number, _y: number, i: number, rnd: () => number) => {
  const k = 0.8 + rnd() * 0.5, c = ["#c8342a", "#f0a02c", "#5a8f34", "#4a2458", "#f2d23a", "#e2d2a4", "#d8604a"][i % 7];
  if (i % 7 === 3) for (let n = 0; n < 9; n++) { oval(g, "#38184a", 5 * k, 5 * k, (n % 3) * 8 - 8, Math.floor(n / 3) * 8 - 8); oval(g, "#7a5290", 2 * k, 2 * k, (n % 3) * 8 - 10, Math.floor(n / 3) * 8 - 10); }
  else { oval(g, c, 17 * k, (i % 3 ? 15 : 10) * k); oval(g, "rgba(255,255,255,.3)", 6 * k, 4 * k, -5, -5); oval(g, "#4a6a2a", 3, 2, 0, -14 * k); }
};
const fish = (g: G, _x: number, _y: number, i: number, rnd: () => number) => {
  const k = 0.9 + rnd() * 0.5;
  if (i % 3 === 0) { g.strokeStyle = ["#3f6a3a", "#5a8a4a", "#2f5234"][i % 3 + (i % 2)]; g.lineWidth = 3; for (let n = -6; n <= 6; n++) { g.beginPath(); g.moveTo(n * 5, 0); g.lineTo(n * 5 + 12, n % 2 ? 24 : -24); g.stroke(); } return; }
  const c = ["#9ab0ba", "#d8848a", "#7a94a4", "#c8ccd0"][i % 4]; oval(g, c, 27 * k, 8 * k); g.fillStyle = c; g.beginPath(); g.moveTo(-22 * k, 0); g.lineTo(-36 * k, -9 * k); g.lineTo(-36 * k, 9 * k); g.fill(); oval(g, "rgba(255,255,255,.4)", 18 * k, 3 * k, 2, 3); oval(g, "#15181a", 2, 2, 19 * k, -2);
};

/** Menos: carros en el escaparate, cajas junto a la fachada ciega, fruta a la izquierda, lineales (alguno, vacío), neveras y, al fondo, horno, charcutería y pescadería. */
export function menos(v: Venue, walls: Walls) {
  const lamps: [number, number][] = [2.5, 7, 11.5, 16, 20.5, 25].flatMap((x) => [2.4, 6.4, 10.4, 14.6].map((z): [number, number] => [x, z])), r = new Room(v, walls, lamps), p = r.prints, [X, Z] = v.size, H = v.ceiling, { solid } = r;
  const DARK = 0x2b2e33, STEEL = 0xb4b9bc, WHITE = 0xf3f3f0, GREEN = 0xb5c71f, WOOD = 0xb98a58, HOT = 0xd3283a, POLO = { top: GREEN, sleeve: GREEN, legs: 0x24262a, parts: 0 };

  const floor = p.cell(760, 460, (g, w, h) => { fill("#dcdad2")(g, w, h); for (let x = 0; x < w; x += 16) for (let y = 0; y < h; y += 16) { g.fillStyle = `rgba(90,84,70,${((x * 7 + y * 3) % 11) / 230})`; g.fillRect(x, y, 16, 16); g.strokeStyle = "rgba(120,116,104,.4)"; g.lineWidth = 1; g.strokeRect(x, y, 16, 16); } g.fillStyle = "rgba(160,180,40,.5)"; g.fillRect(w * 0.7, 0, 5, h); });
  const band = (g: G, w: number, h: number) => { fill("#f5f4ee")(g, w, h); g.fillStyle = LIME; g.fillRect(0, 0, w, h * 0.3); g.fillStyle = LEAF; g.fillRect(0, h * 0.3, w, h * 0.03); };
  const back = p.cell(300, 72, band);
  r.shell(floor, back, p.cell(175, 72, band), 0xf2f2ef, 0x33383b);
  r.panel("+z", 8.45, 0, 0.33, 16.9, H, back); r.panel("+x", 0.33, 0, Z / 2, Z, H, back);
  const glow = p.cell(16, 16, fill("#ffffff"));
  for (const x of [2.2, 5, 7.8, 10.6, 13.4, 16.4, 19.8, 23.4, 26.6]) for (const z of [0.9, 9]) { r.box(x - 0.1, x + 0.1, H - 0.16, H - 0.08, z, z + 7.2, 0xd8dad9); p.quad([x - 0.07, H - 0.165, z], [0, 0, 7.2], [0.14, 0, 0], glow, 1); }

  // carros en el escaparate, bajo el estor gris a media altura
  for (const z of [0.75, 1.5]) for (let i = 0; i < 7; i++) trolley(17.3 + i * 0.38, z, solid, HOT);
  r.block(17, 20.6, 0.35, 1.95); r.box(16.95, 20.85, 2.35, 3.3, 0.2, 0.22, 0x9ba1a3); r.box(16.95, 20.85, 2.31, 2.36, 0.18, 0.24, 0x6d7376); r.box(21.72, 25.78, 2.62, 3.3, 0.2, 0.22, 0x8c9294);
  // cestas y la máquina del club
  for (let i = 0; i < 7; i++) r.box(26.9 - i * 0.004, 27.5 + i * 0.004, i * 0.09, i * 0.09 + 0.2, 0.7, 1.15, i % 2 ? GREEN : HOT); r.block(26.8, 27.6, 0.6, 1.25);
  r.box(26.3, 26.8, 0, 1.5, 0.36, 0.7, 0x3a3f42); r.panel("+z", 26.55, 0.95, 0.71, 0.4, 0.44, p.cell(80, 88, (g, w, h) => { fill("#12302a")(g, w, h); words(g, "CLUB", w / 2, 16, 15, "#fff"); italic(g, "MENOS", w / 2, 34, 17, "#ff6a78"); words(g, "tienes", w / 2, 54, 12, "#cfe8b4", TEXT); words(g, "-240 puntos", w / 2, 71, 13, "#cfe8b4", TEXT); }), 1); r.block(26.25, 26.85, 0.3, 0.76);

  // cajas: tres, y abierta una
  const load = p.cell(56, 170, belt([RED, LIME, "#2a72b8", "#f4f2ea", "#e87a22"]));
  [15.2, 12.6, 10].forEach((x, i) => till(r, x, -1, GREEN, load, p.cell(64, 64, (g, w, h) => { fill(i ? "#8a8f92" : LIME)(g, w, h); words(g, i ? "NO" : "1", w / 2, h / 2 + 2, i ? 28 : 40, i ? "#fff" : INK); })));
  r.guest(16.1, 4.6, "-z", 511, true); r.guest(16.2, 5.6, "-z", 516, true); r.guest(16.05, 6.7, "-z", 523, true);
  hang(r, false, 12.6, 2.7, 5.5, 4.6, 0.62, p.cell(440, 60, board("MENOS CAJAS, MENOS PRISAS", RED)));
  r.box(8.6, 16.2, 0.84, 0.9, 0.36, 0.8, WOOD); for (const x of [8.7, 12.4, 16]) r.box(x, x + 0.08, 0, 0.84, 0.38, 0.76, DARK); r.block(8.6, 16.2, 0.3, 0.82);
  r.panel("+z", 14.4, 1.2, 0.345, 2.9, 1.1, p.cell(290, 110, (g, w, h) => { fill(LIME)(g, w, h); words(g, "PAGUE 3", w / 2, 34, 34, INK); words(g, "Y LLÉVESE 2", w / 2, 68, 30, RED); words(g, "matemáticas de la casa", w / 2, 95, 16, INK, TEXT); }));
  r.panel("+z", 10.9, 1.2, 0.345, 2.9, 1.1, p.cell(290, 110, brand(CREAM, "menos es más, y menos da")));

  // fruta: grada en la pared de la izquierda y dos islas
  const kinds = [["#d2331f", "#f08a70", 14], ["#ee8420", "#ffc07a", 15], ["#4f9a34", "#a8d890", 13, "long"], ["#f2ce2e", "#fff3a0", 13], ["#4a2560", "#9a70b8", 13, "long"], ["#8fbf3a", "#d8f0a0", 14], ["#b98a54", "#e0c090", 13], ["#c02c50", "#f0a0b0", 10]].map(([a, b, s, long], i) => p.cell(96, 70, crate(203 + i * 2, a as string, b as string, s as number, (long as "long") ?? "round", "#8fa224", "#3a3c1a")));
  const tag = ["0,98", "1,28", "0,78", "2,18"].map((n) => p.cell(56, 40, (g, w, h) => { fill("#fff")(g, w, h); g.fillStyle = RED; g.fillRect(0, 0, w, 11); words(g, n, w / 2, 27, 20, INK); }));
  for (let i = 0; i < 8; i++) { const z = 2.6 + i; for (const [j, [near, y]] of [[1.35, 0.55], [0.7, 0.95]].entries()) { p.quad([X - near, y, z + 0.03], [0, 0, 0.94], [0.66, 0.26, 0], kinds[(i * 3 + j * 5) % 8]); r.box(X - near - 0.02, X - near, y - 0.12, y + 0.02, z, z + 1, 0x8fa224); r.panel("-x", X - near - 0.025, y - 0.14, z + 0.5, 0.24, 0.17, tag[(i + j) % 4]); } }
  r.box(X - 1.33, X, 0, 0.5, 2.6, 10.6, WOOD); r.box(X - 0.68, X, 0.5, 0.92, 2.6, 10.6, WOOD); r.mass(X - 1.38, X, 2.55, 10.65);
  r.panel("-x", X - 0.01, 1.7, 6.6, 7.6, 0.85, p.cell(600, 66, (g, w, h) => { fill("#3f6a2a")(g, w, h); words(g, "FRUTERÍA", w * 0.17, h * 0.53, 38, "#fff"); words(g, "de temporada. No decimos de cuál.", w * 0.63, h * 0.53, 26, MINT, TEXT, w * 0.62); }), 1);
  for (const [k, z] of [6.4, 9.4].entries()) {
    const x0 = 22; r.box(x0, x0 + 3.4, 0, 0.62, z - 0.75, z + 0.75, WOOD); r.box(x0 - 0.02, x0 + 3.42, 0, 0.1, z - 0.77, z + 0.77, DARK); r.box(x0, x0 + 3.4, 0.62, 1.04, z - 0.08, z + 0.08, WOOD); r.block(x0 - 0.05, x0 + 3.45, z - 0.8, z + 0.8);
    for (let i = 0; i < 4; i++) for (const s of [1, -1] as const) { const a = x0 + i * 0.85 + 0.03, near = z + s * 0.76; p.quad([s > 0 ? a : a + 0.79, 0.68, near], [s * 0.79, 0, 0], [0, 0.32, -s * 0.66], kinds[(i * 2 + k * 3 + (s > 0 ? 1 : 4)) % 8]); r.box(a, a + 0.79, 0.6, 0.71, near - 0.01, near + 0.01, 0x8fa224); r.panel(s > 0 ? "+z" : "-z", a + 0.4, 0.42, near + s * 0.025, 0.24, 0.17, tag[(i + k + 1) % 4]); }
  }

  // lineales: uno se ha tomado el nombre al pie de la letra
  const range = [goods(241, ["box", "bag"], [RED, "#f2ce2e", "#e87a22", "#7a3f1e", "#f6ead0"], "#33373c"), goods(243, ["can", "bottle"], ["#2f7d3f", "#e8b04a", "#8a1f16", "#f6f4ee"], "#33373c"), goods(245, ["bottle"], ["#2a72b8", "#7ab8e0", RED, "#e87a22", "#2f9a5a"], "#33373c"), goods(247, ["bottle", "box"], ["#1f56a8", "#e63a78", "#f2ce2e", "#33b0a0", "#fff"], "#33373c")].map((d) => p.cell(360, 150, d));
  const bare = p.cell(360, 150, (g, w, h) => { fill("#3b3f43")(g, w, h); for (let j = 0; j < 4; j++) { g.fillStyle = "#4b5054"; g.fillRect(0, j * h / 4, w, 4); } g.fillStyle = RED; g.fillRect(w * 0.63, h * 0.75 - 22, 11, 18); g.fillStyle = "#fff"; g.fillRect(w * 0.63, h * 0.75 - 16, 11, 5); });
  const end = p.cell(100, 190, (g, w, h) => { fill(LIME)(g, w, h); g.fillStyle = RED; g.fillRect(0, 0, w, 44); words(g, "-1 cént.", w / 2, 16, 20, "#fff"); words(g, "¡LOCURA!", w / 2, 34, 13, "#fff"); for (let i = 0; i < 12; i++) { g.fillStyle = ["#e87a22", "#f4f2ea", "#2f7d3f"][i % 3]; g.beginPath(); g.roundRect(9 + (i % 3) * 29, 54 + Math.floor(i / 3) * 33, 24, 27, 3); g.fill(); g.fillStyle = "rgba(255,255,255,.55)"; g.fillRect(13 + (i % 3) * 29, 64 + Math.floor(i / 3) * 33, 16, 5); } });
  for (const [i, x] of [3.6, 6.4, 9.2, 12, 14.8].entries()) {
    const last = i === 4, A = 7.4, B = 12.4;
    r.box(x - 0.46, x + 0.46, 0, 0.13, A, B, DARK); r.box(x - 0.3, x + 0.3, 0.13, 1.9, A, B, 0x3a3e43); r.box(x - 0.42, x + 0.42, 1.86, 1.92, A, B, DARK);
    shelf(r, 1, A, B, x, -1, [range[i % 4]]); shelf(r, 1, A, B, x, 1, [last ? bare : range[(i + 1) % 4]]);
    for (const [z, to] of [[A, "-z"], [B, "+z"]] as const) { const s = to === "+z" ? 1 : -1; r.box(x - 0.46, x + 0.46, 0, 1.95, Math.min(z, z + s * 0.08), Math.max(z, z + s * 0.08), DARK); r.panel(to, x, 0.12, z + s * 0.09, 0.84, 1.6, end); }
    r.mass(x - 0.48, x + 0.48, A - 0.08, B + 0.08);
    hang(r, false, x, 2.35, A - 0.3, last ? 2.2 : 1.6, 0.44, p.cell(last ? 250 : 180, 50, board(["Desayuno", "Conservas", "Bebidas", "Limpieza", "Menos surtido"][i], last ? RED : "#5f7d1e")));
  }
  r.guest(5, 9.4, "-x", 531, true); r.guest(10.6, 11, "+x", 537, true); r.guest(16.2, 9.6, "-x", 541, true); r.guest(7.9, 8.4, "+x", 547, true, POLO);

  // congelados
  const ice = p.cell(300, 70, (g, w, h) => { fill("#e2ecf0")(g, w, h); const rnd = seeded(261); for (let i = 0; i < 60; i++) { g.save(); g.translate(rnd() * w, rnd() * h); g.rotate(rnd() - 0.5); g.fillStyle = ["#3f8fc0", "#f4f4f0", RED, "#e8b04a", "#5a9a5a"][i % 5]; g.fillRect(-14, -9, 28, 18); g.fillStyle = "rgba(255,255,255,.65)"; g.fillRect(-9, -4, 15, 4); g.restore(); } });
  { const x = 19, A = 7.4, B = 12.4; r.box(x - 0.6, x + 0.6, 0, 0.7, A, B, WHITE); r.box(x - 0.62, x + 0.62, 0.5, 0.58, A - 0.02, B + 0.02, GREEN); p.quad([x + 0.5, 0.72, A + 0.1], [0, 0, B - A - 0.2], [-1, 0, 0], ice, 1); r.box(x - 0.56, x + 0.56, 0.86, 0.875, A + 0.04, B - 0.04, 0xc6dde4, r.glass); for (const s of [-0.58, 0.58]) r.box(x + s - 0.03, x + s + 0.03, 0.7, 0.9, A, B, STEEL); for (let i = 0; i <= 3; i++) { const z = A + (i * (B - A)) / 3; r.box(x - 0.6, x + 0.6, 0.86, 0.9, z - 0.03, z + 0.03, STEEL); } r.block(x - 0.62, x + 0.62, A, B); }
  hang(r, false, 19, 2.35, 7.1, 2, 0.5, p.cell(240, 60, board("CONGELADOS", "#1b7a94", "#fff", "menos 18 grados, por una vez")));

  // neveras a lo largo del costado
  const cold = p.cell(480, 150, goods(251, ["bottle", "box", "can"], ["#f4f6f8", "#8fc4e8", RED, "#f2ce2e", "#d8a0b0", "#5a9a5a"], "#dfe8ec")), W0 = 0.32, A = 1, B = 13;
  r.box(W0, W0 + 0.72, 0, 0.16, A, B, DARK); r.box(W0, W0 + 0.76, 2, 2.45, A, B, 0xe9ebea); r.box(W0, W0 + 0.2, 0.16, 2, A, B, 0xdfe8ec); for (const z of [4, 10]) r.panel("+x", W0 + 0.3, 0.16, z, 6, 1.84, cold, 1);
  r.box(W0 + 0.665, W0 + 0.68, 0.16, 2, A, B, 0xc6dde4, r.glass); for (let i = 0; i <= 12; i++) r.box(W0 + 0.64, W0 + 0.72, 0.16, 2, A + i - 0.025, A + i + 0.025, 0x3a3e43); r.mass(0, W0 + 0.76, A, B);
  for (const [z, t] of [[4, "LÁCTEOS"], [10, "PLATOS PREPARADOS (MENOS EL TUYO)"]] as const) r.panel("+x", W0 + 0.77, 2.05, z, 4.6, 0.34, p.cell(400, 30, (g, w, h) => { fill("#e9ebea")(g, w, h); words(g, t, w / 2, h / 2 + 1, 20, INK, DISPLAY, w - 10); }), 1);
  r.guest(1.9, 6.2, "-x", 551, true);

  // horno: cestas inclinadas contra el fondo
  const loaf = [["#d99a4a", "#f2cf94", 16, "long"], ["#c27a34", "#e8b878", 15], ["#e6b866", "#f8e0a8", 18, "long"]].map(([a, b, s, long], i) => p.cell(96, 70, crate(271 + i * 2, a as string, b as string, s as number, (long as "long") ?? "round", "#7a5230", "#3a2414")));
  r.box(1.2, 9.4, 0, 0.6, Z - 1.1, Z, 0x6a4628); r.box(1.2, 9.4, 0.6, 2.7, Z - 0.12, Z, 0x4a3020); r.mass(1.2, 9.4, Z - 1.15, Z);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) { const x = 1.3 + i; p.quad([x + 0.95, 0.66 + j * 0.62, Z - 1.05 + j * 0.42], [-0.92, 0, 0], [0, 0.3, 0.5], loaf[(i + j) % 3]); r.box(x, x + 0.98, 0.56 + j * 0.62, 0.68 + j * 0.62, Z - 1.08 + j * 0.42, Z - 1.05 + j * 0.42, 0x4a3020); }
  r.panel("-z", 5.3, 2.05, Z - 0.13, 5, 0.6, p.cell(420, 50, (g, w, h) => { fill("#4a3020")(g, w, h); words(g, "HORNO: PAN DE HOY, MENOS EL DE AYER", w / 2, h / 2 + 1, 24, "#ffe2a8", DISPLAY, w - 10); }), 1);

  // charcutería, con los jamones colgados
  const F = 14.5, slices = p.cell(420, 60, (g, w, h) => { fill("#efe6d6")(g, w, h); const rnd = seeded(281); for (let i = 0; i < 36; i++) { g.save(); g.translate((i + 0.5) * (w / 36), h * (0.3 + rnd() * 0.4)); oval(g, ["#a8332a", "#f0cf70", "#c86a50", "#e8a8a0"][i % 4], 7, 15); g.restore(); } });
  r.box(11, 18.8, 0, 0.95, F, F + 0.8, 0x5f7d1e); r.box(10.95, 18.85, 0.95, 1, F - 0.05, F + 0.85, 0xe4dcc8); p.quad([18.75, 1.01, F + 0.04], [-7.7, 0, 0], [0, 0, 0.7], slices); r.box(11, 18.8, 1, 1.36, F, F + 0.015, 0xc6dde4, r.glass); r.mass(10.95, 18.85, F - 0.05, F + 0.9);
  solid.tube([11.4, 2.72, Z - 1.1], [18.4, 2.72, Z - 1.1], 0.03, [STEEL, 0, 0.6], 6); for (const x of [11.6, 14.9, 18.2]) solid.tube([x, 2.72, Z - 1.1], [x, H, Z - 1.1], 0.012, [0x444444, 0, 0], 4);
  for (let i = 0; i < 13; i++) { const x = 11.7 + i * 0.53, z = Z - 1.1; if (i === 8) { r.panel("-z", x, 2.3, z, 0.44, 0.3, p.cell(76, 50, (g, w, h) => { fill("#fff")(g, w, h); words(g, "UNO", w / 2, 17, 16, RED); words(g, "MENOS", w / 2, 35, 16, RED); })); continue; } solid.tube([x, 2.7, z], [x, 2.44, z], 0.022, [0x2a1a14, 0, 0], 6, 0.03); solid.blob(0.13, 0.27, 0.085, x, 2.2, z, [i % 3 ? 0x8a4a2a : 0x74381e, 0, 0.35]); solid.blob(0.09, 0.13, 0.06, x + 0.02, 1.96, z - 0.02, [0xd8b070, 0, 0.2]); }
  r.guest(14.9, Z - 1.4, "-z", 561, true, POLO); r.guest(13, F - 0.7, "+z", 563, true); r.panel("-z", 14.9, 2.95, Z - 0.02, 5.4, 0.5, p.cell(420, 40, (g, w, h) => { fill("#5f7d1e")(g, w, h); words(g, "CHARCUTERÍA: AL CORTE O AL MENOS", w / 2, h / 2 + 1, 23, "#fff", DISPLAY, w - 10); }), 1);

  // pescadería: el mostrador es una barca
  const FX = 20.4, TX = 26.8, hull = 0x2a5f8a;
  r.box(FX + 0.6, TX, 0, 0.8, F, F + 0.9, hull); r.box(FX + 0.6, TX, 0.8, 0.92, F - 0.04, F + 0.94, WHITE); r.box(FX + 0.6, TX, 0.3, 0.38, F - 0.012, F, HOT);
  for (let i = 0; i < 6; i++) { const k = i / 6, w = 0.45 * (1 - k * k); r.box(FX + 0.6 - (i + 1) * 0.12, FX + 0.6 - i * 0.12, 0.05 * i, 0.8 + 0.05 * i, F + 0.45 - w, F + 0.45 + w, hull); r.box(FX + 0.6 - (i + 1) * 0.12, FX + 0.6 - i * 0.12, 0.8 + 0.05 * i, 0.94 + 0.05 * i, F + 0.42 - w, F + 0.48 + w, WHITE); }
  p.quad([TX - 0.05, 0.93, F + 0.02], [-(TX - FX - 0.7), 0, 0], [0, 0.12, 0.86], p.cell(420, 66, (g, w, h) => { fill("#e4eef2")(g, w, h); const rnd = seeded(291); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${150 + rnd() * 90},190,210,.35)`; g.fillRect(rnd() * w, rnd() * h, 6, 5); } for (let i = 0; i < 30; i++) { g.save(); g.translate((i + 0.6) * (w / 30.5), h * (0.32 + (i % 2) * 0.34)); g.rotate(1.3 + rnd() * 0.3); g.scale(0.55, 0.62); fish(g, 0, 0, i * 3 + 1, rnd); g.restore(); } }), 1);
  r.panel("-z", 23.9, 0.44, F - 0.045, 2.2, 0.3, p.cell(200, 30, (g, w, h) => { fill("#2a5f8a")(g, w, h); italic(g, "LA MERMA", w / 2, h / 2 + 1, 23, "#fff"); }), 1);
  r.block(FX - 0.1, TX + 0.05, F - 0.06, F + 0.96, 1.2); solid.tube([22.4, 0.9, F + 0.8], [22.4, 3.1, F + 0.8], 0.035, [0xc89a60, 0, 0.1], 7); solid.tube([22.4, 3, F + 0.8], [25.4, 2.4, F + 0.8], 0.02, [0xc89a60, 0, 0.1], 6);
  r.panel("-z", 24, 2.62, Z - 0.02, 5.2, 0.8, p.cell(420, 66, (g, w, h) => { fill("#16406a")(g, w, h); words(g, "PESCADERÍA", w / 2, h * 0.36, 30, "#fff"); words(g, "todos los días menos el que vienes", w / 2, h * 0.76, 19, "#bfe0f0", TEXT); }), 1);
  r.guest(24.6, Z - 0.9, "-z", 571, true, { top: 0xf2f4f4, sleeve: 0xf2f4f4, legs: 0x16406a, parts: 0 }); r.guest(22.6, F - 0.8, "+z", 577, true); r.guest(20.9, 8, "+x", 583, true); r.guest(26, 5.2, "+x", 587, true); r.guest(21.2, 3.4, "-z", 593, true);
  for (const [x, z] of [[20.6, 6.4], [2.1, 13.9]]) { trolley(x, z, solid, HOT); r.block(x - 0.1, x + 0.85, z - 0.3, z + 0.3); }
  for (const x of [8, 20.4]) { r.box(x - 0.2, x + 0.2, 0, H, 13.4, 13.8, 0xe9eae7); r.box(x - 0.205, x + 0.205, 0.9, 1.5, 13.395, 13.805, GREEN); r.mass(x - 0.22, x + 0.22, 13.38, 13.82); }

  // fachada: paneles verde lima con sus juntas, albardilla y focos
  const out = r.outside, TOP = 5.62, plate = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: number) => r.box(x0, x1, y0, y1, z0, z1, c, out), SIDE = 5.6, SEAM = 0x8fa018;
  plate(0, X, 3.5, TOP, -0.02, 0.01, GREEN); plate(-0.02, 0.01, 3.5, TOP, -0.02, SIDE, GREEN); plate(X, X + 0.05, -0.9, TOP, -0.04, 0.02, 0xd4d3cc);
  plate(-0.03, 0.01, -0.9, TOP, SIDE, Z + 1, 0xdfe0dc); for (const z of [8.4, 11.2, 14]) plate(-0.036, 0, -0.9, TOP, z - 0.012, z + 0.012, 0xb4b6b3);
  for (const y of [1.1, 2.3, 4.55]) { for (const [a, b] of y > 3.4 ? [[0, X]] : [[0, 16.9], [20.9, 21.7], [25.8, X]]) plate(a, b, y - 0.01, y + 0.01, -0.028, 0, SEAM); plate(-0.028, 0, y - 0.01, y + 0.01, 0, SIDE, SEAM); }
  for (const x of [2.4, 7.1, 10.6, 14, 16.9, 20.9, 25.8]) plate(x - 0.01, x + 0.01, x > 16 ? 3.5 : -0.9, TOP, -0.028, 0, SEAM); plate(-0.028, 0, -0.9, TOP, 1.2, 1.22, SEAM); plate(-0.028, 0, -0.9, TOP, 5.1, 5.12, SEAM);
  plate(-0.14, X + 0.05, TOP - 0.02, TOP + 0.16, -0.14, 0.12, 0xc3c5c2); plate(-0.14, 0.12, TOP - 0.02, TOP + 0.16, 0, Z + 1, 0xc3c5c2);
  for (const x of [4, 9.4, 14.8, 20, 25.2]) { out.tube([x, TOP + 0.12, 0], [x, TOP + 0.5, -0.5], 0.022, [0x8d9296, 0, 0.5], 6); out.tube([x, TOP + 0.5, -0.5], [x, TOP + 0.34, -0.66], 0.022, [0x8d9296, 0, 0.5], 6); plate(x - 0.17, x + 0.17, TOP + 0.2, TOP + 0.36, -0.76, -0.56, 0x6d7376); p.quad([x - 0.14, TOP + 0.195, -0.74], [0.28, 0, 0], [0, 0, 0.16], glow, 1); }
  // jamba blanca de la puerta y alféizares
  plate(21.45, 21.72, -0.3, 3.3, -0.05, 0.02, 0xf1f0ec); plate(16.85, 20.95, -0.9, 0.36, -0.024, 0.02, GREEN); plate(16.85, 20.95, 0.32, 0.38, -0.08, 0.02, 0x3a3f42);

  // rótulos de bulto; `k` 0 se lee hacia la esquina y 1 hacia dentro
  const red = p.cell(16, 16, fill(RED));
  const letters = (k: 0 | 1, s: number, y: number, h: number) => {
    const at = (u: number, n: number, d: number): V3 => (k ? [-d, y + n * h, s + (u + n * 0.2) * h] : [s - (u + n * 0.2) * h, y + n * h, -d]); let u = 0; const T = 0.125;
    for (const c of "MENOS") {
      const [wide, pts] = STROKES[c], lines = c === "E" ? [pts, [[0, 0.5], [0.52, 0.5]] as [number, number][]] : [pts];
      for (const line of lines) for (let i = 1; i < line.length; i++) {
        const [a, b] = [line[i - 1], line[i]], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), tx = (dx / l) * T, ty = (dy / l) * T;
        out.tube(at(u + a[0], a[1], 0.08), at(u + b[0], b[1], 0.08), T * h * 0.98, [0xa81c2c, 0, 0.2], 8);
        // cara luminosa: un paralelogramo por trazo, prolongado para cerrar los codos
        const o = at(u + a[0] - tx - ty, a[1] - ty + tx, 0.19), e = at(u + b[0] + tx - ty, b[1] + ty + tx, 0.19), w = at(u + a[0] - tx + ty, a[1] - ty - tx, 0.19), sub = (m: V3, n: V3): V3 => [m[0] - n[0], m[1] - n[1], m[2] - n[2]];
        p.quad(w, sub(e, o), sub(o, w), red, 1);
      }
      u += wide + 0.34;
    }
  };
  letters(0, 24.1, 4, 0.78); letters(1, 1.55, 4.42, 0.66);
  { const x = 25.15, y = 4.42, disc = (rad: number, z: number, c: number) => out.tube([x, y, 0], [x, y, -z], rad, [c, 0, 0.2], 30); disc(0.68, 0.1, 0xffffff); disc(0.63, 0.14, 0xb4dc94); disc(0.5, 0.16, 0x6f9a3a);
    r.panel("-z", x, y - 0.68, -0.165, 1.36, 1.36, p.cell(150, 150, (g, w, h) => cart(g, w / 2, h / 2, w / 2)), 1); }
  r.panel("-z", 18, 3.86, -0.035, 2.9, 0.33, p.cell(330, 37, (g, w, h) => { words(g, "supermercados", w * 0.27, h / 2, 26, "#fff", TEXT); italic(g, "MENOS", w * 0.67, h / 2 + 1, 23, "#fff", w * 0.28); words(g, ".com", w * 0.92, h / 2, 26, "#fff", TEXT); }), 0.97);
  r.panel("-x", -0.035, 3.62, 3.1, 2.7, 0.56, p.cell(270, 56, (g, _w, h) => { g.fillStyle = "#fff"; g.beginPath(); for (const [a, b] of [[14, 28], [44, 4], [44, 20], [92, 20], [92, 36], [44, 36], [44, 52]]) g.lineTo(a, b); g.fill(); words(g, "Entrada", 178, h / 2 + 1, 36, "#fff", TEXT); }), 0.97);
  // las dos fotos grandes, el cartel del reparto y los de los cristales
  const framed = (k: 0 | 1, s: number, y: number, w: number, h: number, cell: number[]) => { if (k) plate(-0.07, 0, y - 0.05, y + h + 0.05, s - w / 2 - 0.05, s + w / 2 + 0.05, 0x4a4f45); else plate(s - w / 2 - 0.05, s + w / 2 + 0.05, y - 0.05, y + h + 0.05, -0.07, 0, 0x4a4f45); r.panel(k ? "-x" : "-z", k ? -0.075 : s, y, k ? s : -0.075, w, h, cell, 0.97); };
  framed(1, 3.1, 1.25, 3.3, 2.2, p.cell(330, 220, still(301, "#ecebe6", "Fruta y verdura de temporada", "(la que haya)", fruit)));
  framed(0, 4.7, 1.2, 3.6, 2.2, p.cell(340, 208, still(307, "#1f2f2a", "Pescado y marisco del día", "menos los lunes", fish)));
  r.panel("-z", 12.6, 0.55, -0.045, 1.7, 2.9, p.cell(150, 256, (g, w, h) => { fill("#eeeee9")(g, w, h); words(g, "Te llevamos la", w / 2, 26, 19, "#7a7f82", TEXT); words(g, "compra a casa", w / 2, 48, 19, "#7a7f82", TEXT); words(g, "gratis*", w / 2, 73, 24, RED, TEXT);
    g.strokeStyle = "#f0c52a"; g.lineWidth = 5; g.beginPath(); g.roundRect(20, 104, 72, 54, 6); g.stroke(); g.beginPath(); g.moveTo(92, 118); g.lineTo(114, 118); g.lineTo(130, 138); g.lineTo(130, 158); g.lineTo(92, 158); g.stroke(); for (const x of [42, 110]) { g.fillStyle = "#eeeee9"; g.beginPath(); g.arc(x, 160, 10, 0, 7); g.fill(); g.stroke(); } italic(g, "MENOS", 55, 131, 20, RED); words(g, "*menos el reparto", w / 2, 196, 16, "#7a7f82", TEXT); words(g, "teléfono: comunica", w / 2, 226, 16, INK, TEXT); }), 0.97);
  const offer = (a: string, b: string, c: string) => p.cell(100, 140, (g, w, h) => { fill(RED)(g, w, h); g.fillStyle = "#f6d020"; g.fillRect(6, 8, w - 12, 30); words(g, a, w / 2, 24, 18, RED, DISPLAY, w - 18); words(g, b, w / 2, 66, 23, "#fff", DISPLAY, w - 12); words(g, c, w / 2, 100, 16, "#fff", TEXT, w - 10); });
  r.poster(0, 25.15, 0.7, 0.95, 1.33, offer("¡AHORRO!", "¡ES PARA TI!", "gratis, pagando")); r.poster(0, 17.45, 0.5, 0.8, 1.12, offer("MENOS", "2 x 3", "llevas dos")); r.poster(0, 20.35, 0.75, 0.75, 1.05, offer("OFERTÓN", "1,99", "antes 2,00"));
  r.poster(0, 22.15, 1, 0.6, 0.62, p.cell(100, 104, (g, w, h) => { fill("#f4f4f1")(g, w, h); g.fillStyle = LEAF; g.fillRect(0, 0, w, 24); words(g, "HORARIO", w / 2, 13, 15, "#fff"); words(g, "9 a 22", w / 2, 45, 22, INK, DISPLAY, w - 8); words(g, "domingos,", w / 2, 70, 15, INK, TEXT); words(g, "menos", w / 2, 88, 15, INK, TEXT); }));

  // terraza de la esquina, con su baranda verde
  const rail: [number, number][] = [[-0.05, -0.05], [-6.6, -0.05], [-7, 5.2]], bar = 0x1f4038, FLOOR = -0.25;
  for (let i = 1; i < rail.length; i++) {
    const [a, b] = [rail[i - 1], rail[i]], n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.11), at = (k: number, y: number): V3 => [a[0] + ((b[0] - a[0]) * k) / n, FLOOR + y, a[1] + ((b[1] - a[1]) * k) / n];
    for (let k = 0; k <= n; k++) { const post = k % 20 === 0 || k === n; out.tube(at(k, 0), at(k, post ? 1.12 : 1.05), post ? 0.032 : 0.009, [bar, 0, 0.3], post ? 6 : 4); }
    for (const y of [0.12, 0.6, 1.05]) out.tube(at(0, y), at(n, y), 0.02, [bar, 0, 0.3], 5); const p0 = toWorld(v, ...a), p1 = toWorld(v, ...b); walls.add(p0.x, p0.z, p1.x, p1.z, v.level - 1, v.level + 0.9, v.level + 0.9);
  }
  const seat = 0x3a4a3e; for (const [x, z] of [[-2.2, 3.4], [-4.3, 5.4]]) { const G = -0.05; out.tube([x, G, z], [x, G + 0.72, z], 0.035, [0x8d9296, 0, 0.5], 7); out.tube([x, G + 0.7, z], [x, G + 0.74, z], 0.38, [0xd4d6d4, 0, 0.4], 16); r.block(x - 0.4, x + 0.4, z - 0.4, z + 0.4); for (const s of [-1, 1]) { plate(x + s * 0.75 - 0.2, x + s * 0.75 + 0.2, G + 0.4, G + 0.44, z - 0.2, z + 0.2, seat); plate(x + s * 0.94 - 0.02, x + s * 0.94 + 0.02, G + 0.44, G + 0.84, z - 0.2, z + 0.2, seat); for (const a of [-0.17, 0.17]) for (const b of [-0.17, 0.17]) out.tube([x + s * 0.75 + a, G, z + b], [x + s * 0.75 + a, G + 0.42, z + b], 0.014, [seat, 0, 0], 4); } }
  return { r, shirt: GREEN };
}
