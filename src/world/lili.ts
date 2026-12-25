import type { V3 } from "../actors/shape";
import type { Walls } from "./collision";
import { Room } from "./interiors";
import { board, crate, goods, hang, seeded, shelf, trolley } from "./market";
import { DISPLAY, fill, TEXT, words } from "./prints";
import { toLocal, type Venue } from "./venues";

type G = CanvasRenderingContext2D;
const BLUE = "#1c4c9c", SUN = "#f9d423", RED = "#d8302a", INK = "#1b2230";

/** Los hermanos Lili, que comparten bigote, asomados a una margarita. */
function twins(g: G, x: number, y: number, r: number) {
  const disc = (dx: number, dy: number, k: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x + dx * r, y + dy * r, k * r, 0, 7); g.fill(); };
  for (let i = 0; i < 12; i++) disc(Math.cos(i * 0.5236) * 0.76, Math.sin(i * 0.5236) * 0.76, 0.24, SUN);
  disc(0, 0, 0.8, SUN);
  for (const s of [-1, 1]) {
    disc(s * 0.31, 0.02, 0.33, "#f0b98a"); disc(s * 0.62, 0.05, 0.08, "#f0b98a");
    g.fillStyle = RED; g.beginPath(); g.arc(x + s * r * 0.31, y - r * 0.08, r * 0.34, Math.PI, 0); g.fill(); g.fillRect(x + (s > 0 ? 0.2 : -0.72) * r, y - r * 0.13, r * 0.52, r * 0.09);
    disc(s * 0.31 - 0.1, 0.05, 0.05, INK); disc(s * 0.31 + 0.1, 0.05, 0.05, INK); disc(s * 0.31, 0.13, 0.06, "#dd9466");
  }
  g.strokeStyle = "#4a2a16"; g.lineWidth = r * 0.11; g.lineCap = "round"; g.beginPath(); g.moveTo(x - r * 0.62, y + r * 0.18); g.quadraticCurveTo(x - r * 0.32, y + r * 0.34, x, y + r * 0.22); g.quadraticCurveTo(x + r * 0.32, y + r * 0.34, x + r * 0.62, y + r * 0.18); g.stroke(); g.lineCap = "butt";
}
const logo = (g: G, w: number, h: number) => { fill(BLUE)(g, w, h); twins(g, w / 2, h * 0.4, w * 0.37); words(g, "LOS LILI", w / 2, h * 0.87, h * 0.17, "#fff", DISPLAY, w * 0.92); };

/** Los Lili: soportal con carros, cajas junto a la entrada, fruta en islas, horno al fondo, el pasillo de en medio, lineales, neveras y congelados. */
export function lili(v: Venue, walls: Walls) {
  const lamps: [number, number][] = [3, 8, 13, 18, 23, 28].flatMap((x) => [2.4, 6.6, 10.8, 15].map((z): [number, number] => [x, z])), r = new Room(v, walls, lamps), p = r.prints, [X, Z] = v.size, H = v.ceiling, { solid } = r;
  const DARK = 0x2b2e33, STEEL = 0xb4b9bc, WHITE = 0xf3f3f0, NAVY = 0x1c4c9c, WOOD = 0xb98a58, POLO = { top: NAVY, sleeve: NAVY, legs: 0x24262a, parts: 0 };

  const floor = p.cell(900, 525, (g, w, h) => { fill("#d3d4d1")(g, w, h); for (let x = 0; x < w; x += 18) for (let y = 0; y < h; y += 18) { g.fillStyle = `rgba(70,76,84,${((x * 5 + y * 11) % 13) / 240})`; g.fillRect(x, y, 18, 18); g.strokeStyle = "rgba(110,114,116,.45)"; g.lineWidth = 1; g.strokeRect(x, y, 18, 18); } });
  const band = (g: G, w: number, h: number) => { fill("#f4f4f1")(g, w, h); g.fillStyle = BLUE; g.fillRect(0, 0, w, h * 0.3); g.fillStyle = SUN; g.fillRect(0, h * 0.3, w, h * 0.035); };
  r.shell(floor, p.cell(300, 72, band), p.cell(175, 72, band), 0xf2f2ef, 0x3a3e43);
  const glow = p.cell(16, 16, fill("#ffffff"));
  for (const x of [2, 6, 11.4, 14.6, 18, 21, 24, 27.6]) for (const z of [1, 9.4]) { r.box(x - 0.1, x + 0.1, H - 0.16, H - 0.08, z, z + 7.4, 0xd8dad9); p.quad([x - 0.07, H - 0.165, z], [0, 0, 7.4], [0.14, 0, 0], glow, 1); }
  // la pared ciega de la fachada, con la misma banda
  r.panel("+z", 19.6, 0, 0.33, 20.6, H, p.cell(300, 72, band));

  // cajas: cintas hacia la salida
  const load = p.cell(56, 170, (g, w, h) => { fill("#1f2022")(g, w, h); const rnd = seeded(37); for (let i = 0; i < 15; i++) { g.fillStyle = [RED, SUN, "#2a72b8", "#f4f2ea", "#3f9a4a", "#e87a22"][i % 6]; g.fillRect(4 + rnd() * 26, i * 11 + rnd() * 4, 12 + rnd() * 10, 7 + rnd() * 4); } });
  const TILLS = [10.5, 13.05, 15.6];
  for (const [i, x] of TILLS.entries()) {
    r.box(x - 0.36, x + 0.36, 0, 0.84, 1.9, 5, 0x8d9296); r.box(x - 0.37, x + 0.37, 0.1, 0.34, 1.88, 5.02, NAVY); r.box(x - 0.38, x + 0.38, 0.84, 0.88, 1.86, 5.04, STEEL); p.quad([x - 0.27, 0.885, 4.95], [0.54, 0, 0], [0, 0, -1.75], load);
    r.box(x + 0.02, x + 0.34, 0.88, 0.94, 2.75, 3.1, 0x111316); r.box(x + 0.2, x + 0.25, 0.88, 1.4, 2.5, 2.55, DARK); r.box(x + 0.05, x + 0.4, 1.25, 1.52, 2.46, 2.5, DARK); r.box(x - 0.34, x - 0.18, 0.88, 1.08, 2.4, 2.5, DARK);
    solid.tube([x + 0.3, 0.88, 4.9], [x + 0.3, 2.3, 4.9], 0.02, [STEEL, 0, 0.4], 6); hang(r, false, x + 0.3, 2.2, 4.9, 0.44, 0.44, p.cell(64, 64, (g, w, h) => { fill(i ? "#8a8f92" : SUN)(g, w, h); words(g, String(i + 1), w / 2, h / 2 + 2, 40, i ? "#fff" : INK); }), 1);
    r.block(x - 0.38, x + 0.38, 1.86, 5.04);
    // puesto de quien cobra, cerrado por los dos lados
    r.box(x + 0.38, x + 1.36, 0, 0.9, 4.96, 5.02, 0x8d9296); r.block(x + 0.38, x + 1.36, 4.9, 5.04); r.box(x + 1.34, x + 1.38, 0, 1.15, 1.9, 5.02, 0xc9ccce); r.block(x + 1.3, x + 1.4, 1.86, 5.04); r.box(x + 0.38, x + 1.36, 0, 0.9, 1.88, 1.94, 0x8d9296); r.block(x + 0.38, x + 1.36, 1.86, 1.96);
  }
  r.guest(14.05, 3, "-x", 411, true, POLO); r.guest(12.35, 3.7, "+x", 416, true); r.guest(12.3, 4.9, "-z", 419, true);
  // la pared de las ofertas y la mesa de embolsar
  r.box(10, 17, 0.84, 0.9, 0.34, 0.78, WOOD); for (const x of [10.1, 13.4, 16.8]) r.box(x, x + 0.08, 0, 0.84, 0.36, 0.74, DARK); r.block(10, 17, 0.3, 0.8);
  r.panel("+z", 12, 1.25, 0.34, 2.6, 1.15, p.cell(300, 132, (g, w, h) => { fill(SUN)(g, w, h); twins(g, 62, 66, 48); words(g, "DE DOS HERMANAS,", 202, 46, 20, INK, DISPLAY, 180); words(g, "DOS HERMANOS", 202, 82, 25, BLUE, DISPLAY, 180); words(g, "los Lili, desde siempre", 202, 112, 17, INK, TEXT); }));
  r.panel("+z", 15.3, 1.25, 0.34, 2.6, 1.15, p.cell(300, 132, (g, w, h) => { fill(RED)(g, w, h); words(g, "EMBOLSE RÁPIDO", w / 2, 38, 28, "#fff"); words(g, "que la cinta no perdona", w / 2, 74, 25, SUN, TEXT); words(g, "récord: 4 segundos (la Loli)", w / 2, 106, 18, "#fff", TEXT); }));

  // fruta: tres islas de madera con las cajas inclinadas a los dos lados
  const RIM = ["#22252a", "#121417"], fruit = [["#d2331f", "#f08a70", 14], ["#ee8420", "#ffc07a", 15], ["#f2ce2e", "#fff3a0", 13], ["#4f9a34", "#a8d890", 13, "long"], ["#4a2560", "#9a70b8", 13, "long"], ["#b98a54", "#e0c090", 13], ["#8fbf3a", "#d8f0a0", 14], ["#c02c50", "#f0a0b0", 10]].map(([a, b, s, long], i) => p.cell(96, 70, crate(103 + i * 2, a as string, b as string, s as number, (long as "long") ?? "round", ...RIM as [string, string])));
  const tag = ["0,99", "1,29", "0,79", "2,19"].map((n) => p.cell(56, 40, (g, w, h) => { fill("#fff")(g, w, h); g.fillStyle = RED; g.fillRect(0, 0, w, 11); words(g, n, w / 2, 27, 20, INK); }));
  for (const [k, z] of [5.9, 8.8, 11.7].entries()) {
    const x0 = 2, n = 5, W = 0.94, x1 = x0 + n * W; r.box(x0, x1, 0, 0.7, z - 0.75, z + 0.75, WOOD); r.box(x0 - 0.02, x1 + 0.02, 0, 0.1, z - 0.77, z + 0.77, DARK); r.box(x0, x1, 0.7, 1.12, z - 0.08, z + 0.08, WOOD);
    for (let i = 0; i < n; i++) for (const s of [1, -1] as const) {
      const a = x0 + i * W + 0.03, w = W - 0.06, c = fruit[(i * 2 + k * 3 + (s > 0 ? 0 : 3)) % 8], near = z + s * 0.76, far = z + s * 0.1, u: V3 = [s * w, 0, 0];
      p.quad([s > 0 ? a : a + w, 0.76, near], u, [0, 0.32, far - near], c); r.box(a, a + w, 0.68, 0.79, Math.min(near, near + s * 0.02), Math.max(near, near + s * 0.02), 0x22252a);
      r.panel(s > 0 ? "+z" : "-z", a + w / 2, 0.5, near + s * 0.025, 0.24, 0.17, tag[(i + k) % 4]);
    }
    r.block(x0 - 0.05, x1 + 0.05, z - 0.8, z + 0.8);
  }
  hang(r, false, 4.3, 2.45, 8.8, 2.6, 0.62, p.cell(300, 72, board("FRUTA Y VERDURA", "#2f7d3f")));

  // horno: vitrina de madera con luz cálida, que se ve desde la puerta
  const bread = p.cell(520, 150, (g, w, h) => { fill("#5a3a20")(g, w, h); const rnd = seeded(131); for (let j = 0; j < 3; j++) { const y = j * 50; g.fillStyle = "#8a6038"; g.fillRect(0, y, w, 44); g.fillStyle = "#ffe6b0"; g.fillRect(0, y, w, 3); for (let i = 0; i < 20; i++) { const x = i * 26 + 13, kind = Math.floor(i / 4 + j * 2) % 4; for (let q = 0; q < 2; q++) { const yy = y + 34 - q * 9; g.fillStyle = ["#d99a4a", "#c27a34", "#e6b866", "#8a4a22"][kind]; g.beginPath(); if (kind === 1) g.roundRect(x - 10, yy - 6, 20, 11, 2); else g.ellipse(x, yy, kind === 0 ? 12 : 9, kind === 0 ? 5 : 7, rnd() * 0.3, 0, 7); g.fill(); g.fillStyle = "rgba(255,240,200,.5)"; g.fillRect(x - 5, yy - 3, 8, 1.5); } } g.fillStyle = "#2b1c10"; g.fillRect(0, y + 44, w, 6); } });
  r.box(0.9, 8.6, 0, 0.62, Z - 0.75, Z, WOOD); r.box(0.9, 8.6, 2.05, 2.75, Z - 0.8, Z, 0x4a3020); r.box(0.9, 8.6, 0.62, 2.05, Z - 0.2, Z, 0x4a3020); r.panel("-z", 4.75, 0.62, Z - 0.42, 7.6, 1.43, bread, 1); for (let i = 0; i <= 6; i++) r.box(0.9 + i * 1.27, 0.97 + i * 1.27, 0.62, 2.05, Z - 0.78, Z - 0.4, 0x4a3020); r.mass(0.9, 8.6, Z - 0.8, Z);
  r.panel("-z", 4.75, 2.1, Z - 0.81, 4.6, 0.6, p.cell(420, 56, (g, w, h) => { fill("#4a3020")(g, w, h); words(g, "EL HORNO DE LOS LILI", w / 2, h / 2 + 2, 34, "#ffe2a8", DISPLAY, w - 10); }), 1);
  for (const [x, t, n] of [[2.1, "Pistola", "0,55"], [4.75, "Napolitana", "2,00"], [7.4, "Mollete", "0,35"]] as const) r.panel("-z", x, 0.16, Z - 0.755, 0.8, 0.36, p.cell(130, 58, (g, w, h) => { fill(SUN)(g, w, h); words(g, t, w / 2, 18, 19, INK, TEXT); words(g, `${n} €`, w / 2, 42, 22, RED); }));

  // lineales a lo largo de z, a los dos lados del pasillo de en medio
  const range = [goods(141, ["box", "bag"], [RED, "#f2ce2e", "#e87a22", "#7a3f1e", "#f6ead0"], "#33373c"), goods(143, ["can", "bottle"], ["#2f7d3f", "#e8b04a", "#8a1f16", "#f6f4ee", BLUE], "#33373c"), goods(145, ["bottle"], ["#2a72b8", "#7ab8e0", RED, "#e87a22", "#2f9a5a"], "#33373c"), goods(147, ["bottle", "box"], ["#1f56a8", "#e63a78", "#f2ce2e", "#33b0a0", "#fff"], "#33373c")].map((d) => p.cell(400, 160, d));
  const end = p.cell(100, 190, (g, w, h) => { fill(SUN)(g, w, h); g.fillStyle = RED; g.fillRect(0, 0, w, 40); words(g, "¡QUE SE", w / 2, 14, 15, "#fff"); words(g, "LO LLEVAN!", w / 2, 30, 14, "#fff"); for (let i = 0; i < 12; i++) { g.fillStyle = ["#2a72b8", "#f4f2ea", "#2f7d3f"][i % 3]; g.beginPath(); g.roundRect(9 + (i % 3) * 29, 52 + Math.floor(i / 3) * 33, 24, 27, 4); g.fill(); g.fillStyle = "rgba(255,255,255,.55)"; g.fillRect(13 + (i % 3) * 29, 62 + Math.floor(i / 3) * 33, 16, 5); } });
  for (const [i, x] of [9.4, 12.1, 18.7, 21.4].entries()) {
    r.box(x - 0.46, x + 0.46, 0, 0.13, 7.2, 14.4, DARK); r.box(x - 0.3, x + 0.3, 0.13, 1.9, 7.2, 14.4, 0x3a3e43); r.box(x - 0.42, x + 0.42, 1.86, 1.92, 7.2, 14.4, DARK);
    shelf(r, 1, 7.2, 14.4, x, -1, [range[i], range[(i + 2) % 4]]); shelf(r, 1, 7.2, 14.4, x, 1, [range[(i + 1) % 4], range[(i + 3) % 4]]);
    for (const [z, to] of [[7.2, "-z"], [14.4, "+z"]] as const) { const s = to === "+z" ? 1 : -1; r.box(x - 0.46, x + 0.46, 0, 1.95, Math.min(z, z + s * 0.08), Math.max(z, z + s * 0.08), DARK); r.panel(to, x, 0.12, z + s * 0.09, 0.84, 1.6, end); }
    r.mass(x - 0.48, x + 0.48, 7.12, 14.48);
    hang(r, false, x, 2.35, 6.9, 1.5, 0.42, p.cell(180, 50, board(["Desayuno", "Conservas", "Refrescos", "Limpieza"][i], BLUE)));
  }

  // el pasillo de en medio: se entra por pan y se sale con una motosierra
  r.panel("-z", 15.4, 2.3, 6.66, 3.6, 0.8, p.cell(420, 94, (g, w, h) => { fill(SUN)(g, w, h); words(g, "EL PASILLO DE EN MEDIO", w / 2, 34, 28, RED, DISPLAY, w - 12); words(g, "vienes por pan y te llevas una motosierra", w / 2, 72, 21, INK, TEXT); })); r.box(13.6, 17.2, 2.3, 3.1, 6.67, 6.72, 0xe0bd1c); for (const x of [14, 16.8]) solid.tube([x, 3.1, 6.7], [x, H, 6.7], 0.008, [0x444444, 0, 0], 4);
  const bin = (z: number, price: string, name: string) => {
    r.box(14.3, 16.5, 0, 0.12, z - 0.95, z + 0.95, DARK); r.box(14.32, 16.48, 0.12, 0.5, z - 0.93, z + 0.93, 0xe9e9e4); r.box(14.3, 16.5, 0.82, 0.86, z - 0.95, z - 0.91, STEEL); r.box(14.3, 16.5, 0.82, 0.86, z + 0.91, z + 0.95, STEEL); for (const x of [14.3, 16.46]) r.box(x, x + 0.04, 0.82, 0.86, z - 0.95, z + 0.95, STEEL);
    for (let i = 0; i <= 11; i++) for (const s of [-0.93, 0.93]) solid.tube([14.32 + i * 0.196, 0.5, z + s], [14.32 + i * 0.196, 0.84, z + s], 0.007, [STEEL, 0, 0.3], 4);
    for (let i = 0; i <= 9; i++) for (const x of [14.32, 16.48]) solid.tube([x, 0.5, z - 0.93 + i * 0.206], [x, 0.84, z - 0.93 + i * 0.206], 0.007, [STEEL, 0, 0.3], 4);
    const c = p.cell(150, 64, (g, w, h) => { fill(SUN)(g, w, h); words(g, name, w / 2, 17, 18, INK, TEXT, w - 6); words(g, `${price} €`, w / 2, 44, 28, RED); });
    r.panel("-z", 15.4, 0.14, z - 0.94, 0.82, 0.35, c); r.panel("+z", 15.4, 0.14, z + 0.94, 0.82, 0.35, c); r.block(14.3, 16.5, z - 0.95, z + 0.95);
  };
  bin(8.2, "79,99", "Motosierra familiar"); bin(10.8, "14,99", "Taladro para zurdos"); bin(13.4, "9,99", "Gafas y aletas");
  // motosierras
  for (const [i, [x, z]] of [[14.8, 7.8], [15.7, 7.75], [15.1, 8.55], [16, 8.6]].entries()) { const y = 0.6 + (i % 2) * 0.04; r.box(x - 0.17, x + 0.08, y, y + 0.2, z - 0.1, z + 0.1, i % 2 ? 0x2f8f4a : 0xe2702a); r.box(x + 0.08, x + 0.5, y + 0.05, y + 0.14, z - 0.012, z + 0.012, 0xc4c8ca); solid.tube([x - 0.12, y + 0.2, z], [x + 0.02, y + 0.31, z], 0.018, [0x1c1d20, 0, 0], 6); solid.tube([x + 0.02, y + 0.31, z], [x + 0.08, y + 0.18, z], 0.018, [0x1c1d20, 0, 0], 6); }
  // taladros
  for (let i = 0; i < 9; i++) { const x = 14.65 + (i % 3) * 0.7, z = 10.25 + Math.floor(i / 3) * 0.52, y = 0.72 + (i % 2) * 0.05, c = i % 2 ? 0x1f8a8a : 0x2f7d3f; solid.tube([x - 0.12, y, z], [x + 0.1, y, z], 0.055, [c, 0, 0.2], 8); solid.tube([x + 0.1, y, z], [x + 0.18, y, z], 0.03, [0x2a2c30, 0, 0.3], 7); solid.tube([x + 0.18, y, z], [x + 0.3, y, z], 0.008, [0xc4c8ca, 0, 0.5], 5); solid.tube([x - 0.07, y, z], [x - 0.1, y - 0.17, z], 0.03, [c, 0, 0.1], 7); r.box(x - 0.17, x - 0.04, y - 0.22, y - 0.15, z - 0.045, z + 0.045, 0x2a2c30); }
  // gafas de bucear, tubos y aletas
  for (let i = 0; i < 6; i++) { const x = 14.7 + (i % 3) * 0.7, z = 13 + Math.floor(i / 3) * 0.75, c = [0x2a72b8, 0xe2702a, 0x3f9a4a][i % 3]; solid.blob(0.13, 0.05, 0.07, x, 0.64, z, [c, 0, 0.3]); solid.blob(0.1, 0.04, 0.05, x, 0.67, z, [0xa9d4e4, 0, 0.8]); solid.tube([x + 0.17, 0.6, z - 0.1], [x + 0.17, 0.96, z - 0.02], 0.018, [c, 0, 0.2], 6); r.box(x - 0.3, x - 0.16, 0.58, 0.61, z - 0.22, z + 0.2, 0x22252a); }
  // la piragua, colgada encima de todo
  solid.blob(0.36, 0.17, 1.75, 15.4, 2.75, 10.8, [0xe8452c, 0, 0.4], 0, 14); solid.blob(0.22, 0.06, 0.5, 15.4, 2.9, 10.7, [0x1c1d20, 0, 0.1]); for (const z of [9.8, 11.8]) solid.tube([15.4, 2.85, z], [15.4, H, z], 0.008, [0x444444, 0, 0], 4);
  hang(r, false, 15.4, 2.1, 12.9, 1.1, 0.42, p.cell(150, 58, (g, w, h) => { fill(RED)(g, w, h); words(g, "PIRAGUA", w / 2, 18, 20, "#fff"); words(g, "remos no incluidos", w / 2, 43, 16, "#fff", TEXT); }));

  // neveras con puerta de cristal, de pared a pared
  const cold = p.cell(620, 150, goods(151, ["bottle", "box", "can"], ["#f4f6f8", "#8fc4e8", RED, "#f2ce2e", "#d8a0b0", "#5a9a5a"], "#dfe8ec")), meat = p.cell(400, 150, goods(153, ["box", "bag"], ["#c23a4a", "#e89a94", "#f4e6d8", "#a82a3a"], "#f0e4e4"));
  r.box(9, 29.7, 0, 0.16, Z - 0.7, Z, DARK); r.box(9, 29.7, 2, 2.45, Z - 0.75, Z, 0xe9ebea); r.box(9, 29.7, 0.16, 2, Z - 0.2, Z, 0xdfe8ec); for (const [i, c] of [cold, meat, cold].entries()) r.panel("-z", 12.45 + i * 6.9, 0.16, Z - 0.3, 6.9, 1.84, c, 1);
  r.box(9, 29.7, 0.16, 2, Z - 0.68, Z - 0.665, 0xc6dde4, r.glass); for (let x = 9; x <= 29.8; x += 1.035) r.box(x - 0.025, x + 0.025, 0.16, 2, Z - 0.72, Z - 0.64, 0x3a3e43); r.mass(9, 29.7, Z - 0.75, Z);
  for (const [x, t] of [[12.45, "LÁCTEOS"], [19.35, "CARNE Y CHARCUTERÍA"], [26.25, "PLATOS PREPARADOS"]] as const) r.panel("-z", x, 2.04, Z - 0.76, 3.4, 0.36, p.cell(300, 32, (g, w, h) => { fill("#e9ebea")(g, w, h); words(g, t, w / 2, h / 2 + 1, 21, BLUE); }), 1);

  // congelados: dos arcones largos, y vinos en la pared
  const ice = p.cell(420, 80, (g, w, h) => { fill("#e2ecf0")(g, w, h); const rnd = seeded(161); for (let i = 0; i < 84; i++) { g.save(); g.translate(rnd() * w, rnd() * h); g.rotate(rnd() - 0.5); g.fillStyle = ["#3f8fc0", "#f4f4f0", RED, "#e8b04a", "#5a9a5a", BLUE][i % 6]; g.fillRect(-14, -9, 28, 18); g.fillStyle = "rgba(255,255,255,.65)"; g.fillRect(-9, -4, 15, 4); g.restore(); } });
  for (const x of [24.1, 26.7]) {
    r.box(x - 0.6, x + 0.6, 0, 0.7, 6.4, 14.4, WHITE); r.box(x - 0.62, x + 0.62, 0.5, 0.58, 6.38, 14.42, NAVY); p.quad([x + 0.5, 0.66 + 0.06, 6.5], [0, 0, 7.8], [-1, 0, 0], ice, 1); r.box(x - 0.56, x + 0.56, 0.86, 0.875, 6.44, 14.36, 0xc6dde4, r.glass);
    for (const s of [-0.58, 0.58]) r.box(x + s - 0.03, x + s + 0.03, 0.7, 0.9, 6.4, 14.4, STEEL); for (let z = 6.4; z <= 14.5; z += 2) r.box(x - 0.6, x + 0.6, 0.86, 0.9, z - 0.03, z + 0.03, STEEL); r.block(x - 0.62, x + 0.62, 6.36, 14.44);
  }
  hang(r, false, 25.4, 2.4, 8, 2, 0.5, p.cell(240, 60, board("CONGELADOS", "#1b8a94")));
  const wine = p.cell(420, 150, goods(163, ["bottle"], ["#3a1420", "#1d3f2a", "#6a1626", "#e0cf8a", "#22324a"], "#5a3f28")); r.box(X - 0.3, X, 0, 2.05, 1.2, 14.8, 0x5a3f28); shelf(r, 1, 1.2, 14.8, X - 0.02, -1, [wine, wine]); r.mass(X - 0.52, X, 1.2, 14.8); r.panel("-x", X - 0.31, 1.95, 8, 5, 0.5, p.cell(300, 32, (g, w, h) => { fill("#5a1626")(g, w, h); words(g, "BODEGA: EL DE 1,49 ESTÁ BUENÍSIMO", w / 2, h / 2 + 1, 18, "#ffe2a8", DISPLAY, w - 8); }), 1);
  // almacén y máquina de los envases, en la pared ciega
  r.box(18.4, 20, 0, 2.2, 0.32, 0.37, 0x8d9296); r.panel("+z", 19.2, 1.5, 0.375, 1, 0.34, p.cell(150, 52, (g, w, h) => { fill("#fff")(g, w, h); words(g, "SOLO PERSONAL", w / 2, 18, 16, INK); words(g, "y primos de los Lili", w / 2, 39, 16, RED, TEXT); }));
  r.box(21.4, 22.8, 0, 2.1, 0.32, 1.1, 0x2f7d3f); solid.tube([22.1, 1.3, 1.08], [22.1, 1.3, 1.13], 0.2, [0x101214, 0, 0.2], 18); r.panel("+z", 22.1, 1.62, 1.105, 1.2, 0.36, p.cell(190, 56, (g, w, h) => { fill("#fff")(g, w, h); words(g, "TRAGABOTELLAS", w / 2, 19, 18, "#2f7d3f"); words(g, "se queda con el cambio", w / 2, 41, 16, INK, TEXT); }), 1); r.block(21.4, 22.8, 0.3, 1.15, 2);
  for (const x of [7.6, 22.9]) { r.box(x - 0.2, x + 0.2, 0, H, 5.9, 6.3, 0xe9eae7); r.mass(x - 0.22, x + 0.22, 5.88, 6.32); }
  // clientela
  r.guest(3.4, 4.6, "+z", 431, true); r.guest(5.4, 10.3, "+z", 433, true); r.guest(4.8, 15.9, "+z", 437, true); r.guest(13.6, 10.4, "+x", 439, true); r.guest(17.3, 8.6, "-x", 443, true); r.guest(20, 16, "+z", 447, true); r.guest(25.4, 11.5, "-x", 449, true); r.guest(7.2, 15.6, "-x", 453, true, POLO);
  for (const [x, z] of [[13.2, 6], [20.6, 15.2], [27.9, 5]]) { trolley(x, z, solid, NAVY); r.block(x - 0.1, x + 0.85, z - 0.3, z + 0.3); }

  // soportal: pilar de la esquina, carros en fila bajo la barra y cartel en la pared del costado
  const out = r.outside, D = -2.6, plate = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: number) => r.box(x0, x1, y0, y1, z0, z1, c, out);
  plate(0.06, 0.3, -0.6, 3.1, D + 0.1, D + 0.34, 0x3a3e43); r.block(0, 0.34, D + 0.06, D + 0.38, 3);
  for (const z of [-0.6, -1.3, -2]) for (let i = 0; i < 6; i++) trolley(6.2 + i * 0.4, z, out, z < -1.6 ? 0xd8302a : NAVY); r.block(6, 9.1, -2.3, -0.3);
  for (const z of [-0.26, -0.95, -1.65, -2.34]) { out.tube([6, 0.9, z], [9.1, 0.9, z], 0.022, [STEEL, 0, 0.6], 6); for (const x of [6, 9.1]) out.tube([x, -0.4, z], [x, 0.9, z], 0.022, [STEEL, 0, 0.6], 6); }
  for (const [z, t] of [[-0.95, "PA UN APAÑO"], [-2, "PA TODO EL MES"]] as const) { out.tube([5.9, -0.4, z], [5.9, 1.2, z], 0.02, [STEEL, 0, 0.6], 6); plate(5.88, 5.92, 1.2, 1.5, z - 0.4, z + 0.4, 0x2b2e33); r.panel("-x", 5.87, 1.22, z, 0.76, 0.26, p.cell(130, 44, (g, w, h) => { fill("#2b2e33")(g, w, h); words(g, t, w / 2, h / 2 + 1, 17, "#fff", DISPLAY, w - 8); }), 0.95); }
  r.panel("-x", 9.45, 0.75, -1.3, 2, 1.5, p.cell(240, 180, (g, w, h) => { fill(SUN)(g, w, h); g.fillStyle = BLUE; g.fillRect(0, 0, w, 40); words(g, "MARAVILLA DE LA SEMANA", w / 2, 21, 17, "#fff"); twins(g, 60, 104, 46); words(g, "Gambas", 172, 78, 24, INK); words(g, "y grapadora", 172, 104, 20, INK, TEXT); words(g, "6,99", 172, 140, 38, RED); }), 0.95);
  // bajo los ventanales de la calle, antepecho blanco
  for (const [a, b] of [[4.7, 7.5], [7.9, 10.7], [11.1, 13.9], [14.3, 17]]) plate(-0.05, 0.02, -0.4, 0.95, a, b, 0xf1f0ec);
  // muro blanco de la derecha, con su rejilla y su zócalo
  plate(10.6, 12.7, 1.1, 2.5, D - 0.05, D + 0.01, 0x1b1d20); for (let y = 1.2; y < 2.45; y += 0.13) plate(10.65, 12.65, y, y + 0.05, D - 0.075, D - 0.04, 0x33373b); plate(9.5, 51.2, -0.6, 0.18, D - 0.02, D + 0.01, 0xc9c8c2);
  // torre de paneles: el costado baja hasta los cristales; juntas y rótulo
  plate(-0.008, 0.02, 3.05, 4.1, 0, 3.4, 0xc6c9cb);
  const T0 = 3.05, T1 = 7; for (const x of [3.98, 7.95, 11.93]) plate(x - 0.012, x + 0.012, T0, T1, D - 0.015, D + 0.01, 0x73787c); for (const y of [3.84, 4.63, 5.42, 6.21]) { plate(0, 15.9, y - 0.012, y + 0.012, D - 0.015, D + 0.01, 0x73787c); plate(-0.015, 0.01, y - 0.012, y + 0.012, D, 3.4, 0x73787c); } plate(-0.015, 0.01, T0, T1, 0.4, 0.424, 0x73787c);
  const badge = p.cell(230, 230, logo), HI = 3.75, SIDE = 2.75;
  plate(12.9, 12.9 + SIDE, HI, HI + SIDE, D - 0.2, D, 0x163f84); r.panel("-z", 12.9 + SIDE / 2, HI, D - 0.21, SIDE, SIDE, badge, 1);
  const hours = p.cell(120, 116, (g, w, h) => { fill("#f4f4f1")(g, w, h); g.fillStyle = BLUE; g.fillRect(0, 0, w, 28); words(g, "HORARIO", w / 2, 15, 17, "#fff"); words(g, "9 a 21:30", w / 2, 52, 23, INK, DISPLAY, w - 8); words(g, "domingos, según", w / 2, 78, 17, INK, TEXT); words(g, "nos levantemos", w / 2, 96, 17, INK, TEXT); }); r.poster(0, 1.5, 1.2, 0.7, 0.68, hours); r.poster(0, 5.6, 1.2, 0.7, 0.68, hours);

  // entrada del aparcamiento: isleta, dos barreras levantadas, el tótem de la P y el mástil con el rótulo
  const [gx, gz] = toLocal(v, -644.2, -609.2), Y = -0.3, box = (a: number, b: number, y0: number, y1: number, c: number, d: number, color: number) => plate(gx + a, gx + b, Y + y0, Y + y1, gz + c, gz + d, color);
  box(-0.75, 0.75, -0.4, 0.17, -2.6, 2.6, 0xc4c0b6); r.block(gx - 0.7, gx + 0.7, gz - 2.5, gz + 2.5, 0.9);
  box(-0.42, 0.02, 0.17, 1.95, -1.6, -1.2, 0x6f7a76); r.panel("-z", gx - 0.2, Y + 1.95, gz - 1.62, 0.95, 0.95, p.cell(100, 100, (g, w, h) => { fill("#fff")(g, w, h); g.fillStyle = "#1f5fc0"; g.fillRect(5, 5, w - 10, h - 10); words(g, "P", w / 2, h / 2 + 4, 74, "#fff"); }), 1); box(-0.68, 0.28, 1.95, 2.9, -1.61, -1.55, 0xe8e8e4);
  r.panel("-z", gx - 0.2, Y + 1.3, gz - 1.61, 0.36, 0.5, p.cell(60, 84, (g, w, h) => { fill("#fff")(g, w, h); words(g, "90 MIN", w / 2, 18, 13, INK); words(g, "y luego", w / 2, 40, 14, INK, TEXT); words(g, "la grúa", w / 2, 58, 14, RED, TEXT); }), 0.95);
  for (const s of [-1, 1]) {
    const x = gx + s * 0.42, z = gz + 0.4, tip = (k: number): V3 => [x + s * (0.25 + k * 1), Y + 1 + k * 3.9, z];
    plate(x - 0.24, x + 0.24, Y + 0.17, Y + 1.15, z - 0.24, z + 0.24, 0x6f7a76);
    for (let i = 0; i < 9; i++) out.tube(tip(i / 9), tip((i + 1) / 9), 0.055, [i % 3 === 2 ? 0xd0281f : 0xf4f4f2, 0, 0.3], 6);
  }
  out.tube([gx, Y, gz - 2.2], [gx, Y + 1.1, gz - 2.2], 0.09, [0xc4c8ca, 0, 0.8], 12);
  const [mx, mz] = toLocal(v, -639, -607.2); out.tube([mx, Y - 0.3, mz], [mx, Y + 5.2, mz], 0.11, [0x8d9296, 0, 0.4], 10); plate(mx - 1.15, mx + 1.15, Y + 4.6, Y + 6.9, mz - 0.12, mz + 0.12, 0x163f84); r.block(mx - 0.12, mx + 0.12, mz - 0.12, mz + 0.12);
  r.panel("-z", mx, Y + 4.6, mz - 0.125, 2.3, 2.3, badge, 1); r.panel("+z", mx, Y + 4.6, mz + 0.125, 2.3, 2.3, badge, 1);
  return { r, shirt: NAVY };
}
