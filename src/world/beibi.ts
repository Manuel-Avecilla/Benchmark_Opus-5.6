import type { Walls } from "./collision";
import { Room } from "./interiors";
import { DISPLAY, fill, TEXT, tiles, words } from "./prints";
import type { Venue } from "./venues";

type G = CanvasRenderingContext2D;
const NAVY = "#16356f", SKY = "#8fd0ea", PINK = "#f2a7b8";

/** El chupete de la casa. */
export function dummy(g: G, x: number, y: number, r: number, body = SKY, ring = "#fff") {
  g.strokeStyle = ring; g.lineWidth = r * 0.2; g.beginPath(); g.arc(x, y + r * 0.52, r * 0.36, 0, 7); g.stroke();
  g.fillStyle = "#f3d9a6"; g.beginPath(); g.ellipse(x, y - r * 0.55, r * 0.3, r * 0.42, 0, 0, 7); g.fill();
  g.fillStyle = body; g.beginPath(); g.ellipse(x, y - r * 0.06, r * 0.82, r * 0.36, 0, 0, 7); g.fill();
  g.fillStyle = NAVY; g.beginPath(); g.arc(x, y - r * 0.06, r * 0.15, 0, 7); g.fill();
}
/** Nombre en minúscula, con el chupete delante. */
export const brand = (back: string | null, px: number) => (g: G, w: number, h: number) => {
  if (back) fill(back)(g, w, h); else g.clearRect(0, 0, w, h);
  g.font = `400 ${px}px ${DISPLAY}`; const t = g.measureText("beibi").width, r = px * 0.46, x = (w - t - r * 2.1) / 2;
  dummy(g, x + r * 0.85, h / 2 + px * 0.02, r); words(g, "beibi", x + r * 2.1 + t / 2, h / 2 + px * 0.03, px, "#fff");
};

/** Beibi: autoservicio a la entrada, mesas junto a la calle lateral y, al fondo, ventanilla con cristal y cámara acorazada. */
export function beibi(v: Venue, walls: Walls) {
  const lamps: [number, number][] = [2, 5.5, 9].flatMap((x) => [2, 5.4, 8.8, 13.4].map((z): [number, number] => [x, z])), r = new Room(v, walls, lamps), p = r.prints, [X, Z] = v.size, { solid } = r, H = v.ceiling;
  const BLUE = 0x16356f, SOFT = 0x8fd0ea, OAK = 0xc9a77c, WHITE = 0xf2f3f3, STEEL = 0xaab1b6, DARK = 0x2a2d33, BAR = 11.2;
  const floor = p.cell(660, 960, (g, w, h) => { tiles("#cfd0ce", "rgba(120,124,128,.45)", 60)(g, w, h); g.fillStyle = "rgba(22,53,111,.16)"; g.fillRect(w * 0.27, 0, w * 0.17, h * 0.69); });
  const back = p.cell(660, 180, (g, w, h) => { fill("#e8eaea")(g, w, h); g.fillStyle = NAVY; g.fillRect(0, h * 0.82, w, h * 0.18); });
  const side = p.cell(960, 180, (g, w, h) => { fill("#eef0ef")(g, w, h); g.fillStyle = NAVY; g.fillRect(w * 0.64, 0, w * 0.32, h); g.fillStyle = "#dfe9ee"; g.fillRect(w * 0.29, 0, w * 0.35, h); g.fillStyle = SKY; g.fillRect(w * 0.29, h * 0.9, w * 0.35, h * 0.1); });
  r.shell(floor, back, side, 0xf4f4f2, 0x2c3138);
  // techo de placas con pantallas de luz
  const glow = p.cell(16, 16, fill("#ffffff"));
  for (let x = 1.1; x < X; x += 1.1) r.box(x - 0.012, x + 0.012, H - 0.008, H, 0, Z, 0xc8cac9);
  for (let z = 1.1; z < Z; z += 1.1) r.box(0, X, H - 0.008, H, z - 0.012, z + 0.012, 0xc8cac9);
  for (const [x, z] of lamps) { r.box(x - 0.36, x + 0.36, H - 0.03, H, z - 0.36, z + 0.36, 0xd8dadb); p.quad([x - 0.32, H - 0.035, z - 0.32], [0.64, 0, 0], [0, 0, 0.64], glow, 1); }

  // cajeros automáticos: mueble azul contra la pared; pantalla y teclado los pone quien lleva los cajeros
  const crown = p.cell(200, 48, (g, w, h) => { fill(NAVY)(g, w, h); dummy(g, 26, 24, 18); words(g, "CAJERO", 118, 26, 27, "#fff"); }), slim = p.cell(60, 160, (g, w, h) => { fill("#e9eef0")(g, w, h); words(g, "Saca", w / 2, 40, 22, NAVY, TEXT); words(g, "si te", w / 2, 66, 22, NAVY, TEXT); words(g, "dejan", w / 2, 92, 22, NAVY, TEXT); });
  for (const [x, z] of v.atms!.filter(([x, z]) => x > 0 && z > 0)) {
    r.box(x + 0.02, X, 0, 2.15, z - 0.56, z + 0.56, BLUE); r.box(x - 0.16, x + 0.04, 0.84, 0.88, z - 0.46, z + 0.46, STEEL); r.box(x - 0.02, x + 0.03, 0, 0.12, z - 0.56, z + 0.56, DARK);
    r.panel("-x", x + 0.005, 1.86, z, 1.06, 0.255, crown, 1); r.block(x - 0.05, X, z - 0.56, z + 0.56, 2.1);
    r.panel("-z", (x + X) / 2 + 0.03, 1, z - 0.565, 0.34, 0.9, slim);
  }
  // mampara y macetón que separan el autoservicio
  const plant = (x: number, z: number, k = 1) => {
    solid.tube([x, 0, z], [x, 0.42, z], 0.17, [WHITE, 0, 0.2], 12, 0.22); solid.tube([x, 0.4, z], [x, 0.425, z], 0.2, [0x4a3626, 0, 0], 12);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, w = 0.16 + (i % 3) * 0.08; solid.tube([x, 0.42, z], [x + Math.cos(a) * w, (0.85 + (i % 4) * 0.14) * k, z + Math.sin(a) * w], 0.012, [0x3b6b34, 0, 0], 4); solid.blob(0.09, 0.17, 0.05, x + Math.cos(a) * w * 1.15, (0.95 + (i % 4) * 0.14) * k, z + Math.sin(a) * w * 1.15, [[0x4c8a3e, 0x5d9c48, 0x3f7a38][i % 3], 0, 0.1], 0.3, 6); }
    r.block(x - 0.22, x + 0.22, z - 0.22, z + 0.22);
  };
  plant(10.4, 0.75); plant(0.75, 10.5, 1.15); plant(0.8, 4.35);
  r.box(8.7, X, 0, 0.12, 5.9, 5.98, BLUE); r.box(8.7, X, 0.12, 2.1, 5.93, 5.95, 0xa9cbd6, r.glass); r.box(8.64, 8.7, 0, 2.15, 5.9, 5.98, STEEL); r.box(8.64, X, 2.1, 2.15, 5.9, 5.98, STEEL); r.block(8.64, X, 5.88, 6, 2.1);

  // sala de espera
  for (const z of [1.1, 2.55]) { r.bench(0.55, 1.15, z, z + 1.3, "+x", DARK, BLUE, 0.95); }
  r.guest(0.92, 1.55, "+x", 211); r.guest(0.92, 3.3, "+x", 217);
  r.box(1.75, 2.25, 0.3, 0.34, 2.05, 2.75, OAK); for (const [x, z] of [[1.8, 2.1], [2.2, 2.1], [1.8, 2.7], [2.2, 2.7]]) solid.tube([x, 0, z], [x, 0.3, z], 0.015, [DARK, 0, 0], 4); r.block(1.75, 2.25, 2.05, 2.75, 0.5);
  const news = p.cell(60, 80, (g, w, h) => { fill("#f7f5ee")(g, w, h); words(g, "QUINTO", w / 2, 14, 15, NAVY); g.fillStyle = PINK; g.fillRect(6, 26, w - 12, 24); g.fillStyle = "#9aa"; for (let y = 56; y < 76; y += 6) g.fillRect(6, y, w - 12, 2); }); p.quad([1.85, 0.345, 2.55], [0.24, 0, 0.04], [0.05, 0, -0.32], news);

  // dispensador de turno
  const turn = p.cell(90, 120, (g, w, h) => { fill(NAVY)(g, w, h); dummy(g, w / 2, 28, 20); words(g, "SU TURNO", w / 2, 62, 16, "#fff"); g.fillStyle = "#fff"; g.fillRect(18, 74, 54, 34); words(g, "347", w / 2, 92, 25, NAVY); });
  solid.tube([6.9, 0, 3.4], [6.9, 1.05, 3.4], 0.035, [STEEL, 0, 0.4], 8); solid.tube([6.9, 0, 3.4], [6.9, 0.03, 3.4], 0.2, [DARK, 0, 0], 14); r.box(6.72, 7.08, 1.02, 1.5, 3.36, 3.46, BLUE); r.panel("-z", 6.9, 1.03, 3.355, 0.34, 0.46, turn, 1); r.block(6.7, 7.1, 3.25, 3.55, 1.5);

  // mesas de atención: empleado, pantalla, papeles y cliente
  const mini = p.cell(120, 76, (g, w, h) => { fill("#eaf3f7")(g, w, h); g.fillStyle = NAVY; g.fillRect(0, 0, w, 14); for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? SKY : PINK; g.fillRect(10 + i * 17, h - 8 - (6 - i) * 7, 11, (6 - i) * 7); } });
  const plate = ["HIPOTECAS", "RECLAMACIONES"].map((n) => p.cell(170, 34, (g, w, h) => { fill(NAVY)(g, w, h); words(g, n, w / 2, h / 2 + 1, 18, "#fff", DISPLAY, w - 14); }));
  for (const [i, z] of [6.1, 9].entries()) {
    r.box(0.95, 3.05, 0.71, 0.75, z - 0.38, z + 0.38, OAK); r.box(0.97, 1.02, 0, 0.71, z - 0.36, z + 0.36, WHITE); r.box(2.98, 3.03, 0, 0.71, z - 0.36, z + 0.36, WHITE); r.box(1.02, 2.98, 0.25, 0.68, z - 0.36, z - 0.33, BLUE); r.block(0.95, 3.05, z - 0.38, z + 0.38);
    r.box(1.3, 1.82, 0.88, 1.2, z - 0.02, z + 0.01, DARK); r.box(1.53, 1.59, 0.75, 0.9, z - 0.02, z + 0.01, DARK); r.box(1.42, 1.7, 0.75, 0.765, z - 0.08, z + 0.1, DARK); r.panel("+z", 1.56, 0.9, z + 0.015, 0.48, 0.28, mini, 1); r.box(1.35, 1.78, 0.75, 0.77, z + 0.16, z + 0.3, 0x3a3d44);
    for (const [x, d] of [[2.3, 0.1], [2.62, -0.12]]) r.box(x, x + 0.21, 0.75, 0.757 + d * 0.05, z + d - 0.14, z + d + 0.14, 0xfbfbf6); solid.tube([2.86, 0.75, z + 0.25], [2.86, 0.85, z + 0.25], 0.035, [i ? 0xf2a7b8 : SOFT, 0, 0.2], 8);
    r.panel("-z", 2, 0.4, z - 0.365, 0.85, 0.17, plate[i]);
    r.chair(2, z + 0.82, "-z", BLUE, BLUE, DARK); r.chair(1.7, z - 0.85, "+z", SOFT, SOFT, STEEL); r.chair(2.35, z - 0.85, "+z", SOFT, SOFT, STEEL);
    r.guest(2, z + 0.78, "-z", 223 + i, false, { top: 0x24406f, sleeve: 0xe8ecf2, legs: 0x23262d, parts: i ? 0 : 1 << 4 }); r.guest(i ? 2.35 : 1.7, z - 0.8, "+z", 231 + i * 4);
  }

  // cola con cinta
  const posts: [number, number][] = [[7.7, 7.7], [7.7, 9.4], [10.1, 7.7], [10.1, 9.4]];
  for (const [x, z] of posts) { solid.tube([x, 0, z], [x, 0.95, z], 0.03, [STEEL, 0, 0.5], 8); solid.tube([x, 0, z], [x, 0.03, z], 0.16, [STEEL, 0, 0.4], 14); solid.blob(0.045, 0.045, 0.045, x, 0.97, z, [STEEL, 0, 0.5]); }
  for (const x of [7.7, 10.1]) { r.box(x - 0.008, x + 0.008, 0.82, 0.89, 7.7, 9.4, BLUE); r.block(x - 0.05, x + 0.05, 7.65, 9.45); }
  r.guest(8.9, 10.35, "+z", 241, true); r.guest(8.9, 8.6, "+z", 246, true); r.guest(9, 7.4, "+z", 251, true);

  // ventanilla: mostrador, cristal con hueco, rótulos y quien atiende al lado
  r.box(3.3, X, 0, 1.04, BAR, BAR + 0.5, WHITE); r.box(3.3, X, 0.12, 0.92, BAR - 0.03, BAR, BLUE); r.box(3.25, X, 1.04, 1.09, BAR - 0.12, BAR + 0.62, OAK); r.block(3.25, X, BAR - 0.1, BAR + 0.6);
  for (const x of [3.3, 5, 7.4, 9.8, X - 0.06]) r.box(x, x + 0.06, 1.09, 2.35, BAR + 0.17, BAR + 0.23, STEEL);
  r.box(3.3, X, 2.05, 2.45, BAR + 0.1, BAR + 0.3, BLUE);
  for (const [a, b] of [[3.36, 5], [5.06, 7.4], [7.46, 9.8], [9.86, X - 0.06]]) r.box(a, b, 1.32, 2.05, BAR + 0.19, BAR + 0.21, 0xa9cbd6, r.glass);
  const over = p.cell(560, 40, (g, w, h) => { fill(NAVY)(g, w, h); for (const [x, t] of [[130, "CAJA 1"], [430, "CAJA 2"]] as const) words(g, t, x, h / 2 + 1, 25, "#fff"); dummy(g, w / 2, h / 2, 16); });
  r.panel("-z", 7.4, 2.07, BAR + 0.095, 5, 0.36, over, 1);
  const slit = p.cell(150, 60, (g, w, h) => { fill("#e9f3f8")(g, w, h); words(g, "Hable flojito,", w / 2, 20, 20, NAVY, TEXT); words(g, "que hay cámaras", w / 2, 42, 20, NAVY, TEXT); }); r.panel("-z", 7.4, 1.42, BAR + 0.16, 0.46, 0.2, slit);
  for (const x of [5.55, 9.35]) { r.box(x - 0.24, x + 0.24, 1.2, 1.5, BAR + 0.42, BAR + 0.46, DARK); r.box(x - 0.03, x + 0.03, 1.09, 1.22, BAR + 0.42, BAR + 0.46, DARK); r.panel("+z", x, 1.215, BAR + 0.465, 0.44, 0.27, mini, 1); }
  r.guest(8.6, 12.4, "-z", 228, true, { top: 0x24406f, sleeve: 0xe8ecf2, legs: 0x23262d, parts: 0 });
  // puerta de servicio, que cierra el paso junto al mostrador
  r.box(0.32, 3.3, 0, H, BAR + 0.1, BAR + 0.22, 0xe4e7e8); r.box(1.3, 2.3, 0, 2.1, BAR + 0.07, BAR + 0.1, BLUE); solid.tube([2.16, 1, BAR + 0.03], [2.16, 1.16, BAR + 0.03], 0.016, [STEEL, 0, 0.5], 6); r.block(0.1, 3.3, BAR + 0.05, BAR + 0.25, 3);
  r.panel("-z", 1.8, 1.5, BAR + 0.065, 0.7, 0.26, p.cell(160, 60, (g, w, h) => { fill(NAVY)(g, w, h); words(g, "DIRECCIÓN", w / 2, 22, 22, "#fff"); words(g, "está desayunando", w / 2, 45, 17, SKY, TEXT); }));
  // la cinta que marca el sitio de espera
  r.box(4.2, 8.4, 0.002, 0.008, 9.55, 9.63, 0xf2c23a);

  // cámara acorazada y cajas de seguridad
  const at = (a: number, d: number): [number, number] => [7.2 + Math.cos(a) * d, 1.4 + Math.sin(a) * d];
  r.box(5.7, 8.7, 0, H, Z - 0.22, Z, 0x8b9197); solid.tube([7.2, 1.4, Z - 0.5], [7.2, 1.4, Z - 0.2], 1.22, [0x6d747a, 0, 0.5], 32); solid.tube([7.2, 1.4, Z - 0.6], [7.2, 1.4, Z - 0.48], 1.06, [0xb4babd, 0, 0.6], 32); solid.tube([7.2, 1.4, Z - 0.64], [7.2, 1.4, Z - 0.59], 0.42, [0x8d9498, 0, 0.6], 24);
  for (let i = 0; i < 16; i++) { const [x, y] = at((i * Math.PI) / 8, 0.92); solid.tube([x, y, Z - 0.63], [x, y, Z - 0.58], 0.05, [0x5e6469, 0, 0.5], 8); }
  for (let i = 0; i < 5; i++) { const a = (i * Math.PI * 2) / 5 + 0.3, [x, y] = at(a, 0.4); solid.tube([7.2, 1.4, Z - 0.74], [x, y, Z - 0.74], 0.025, [0xd9b04a, 0, 0.6], 6); solid.blob(0.05, 0.05, 0.05, x, y, Z - 0.74, [0xd9b04a, 0, 0.6]); } solid.tube([7.2, 1.4, Z - 0.8], [7.2, 1.4, Z - 0.6], 0.08, [0xd9b04a, 0, 0.6], 12);
  const boxes = p.cell(200, 260, (g, w, h) => { fill("#7c848a")(g, w, h); for (let x = 0; x < 5; x++) for (let y = 0; y < 10; y++) { g.fillStyle = (x + y) % 3 ? "#a9b1b6" : "#b8bfc3"; g.fillRect(x * 40 + 2, y * 26 + 2, 36, 22); g.fillStyle = "#4b5257"; g.fillRect(x * 40 + 28, y * 26 + 10, 5, 6); } });
  r.panel("-z", 9.85, 0.1, Z - 0.02, 2, 2.6, boxes); r.panel("-z", 4.6, 0.1, Z - 0.02, 2, 2.6, boxes);
  // carrito con el dinero que está por guardar
  r.box(8.9, 9.8, 0.55, 0.6, 14.3, 14.9, STEEL); for (const [x, z] of [[8.95, 14.35], [9.75, 14.35], [8.95, 14.85], [9.75, 14.85]]) solid.tube([x, 0, z], [x, 0.6, z], 0.02, [STEEL, 0, 0.4], 5); for (let i = 0; i < 12; i++) r.box(8.98 + (i % 4) * 0.2, 9.14 + (i % 4) * 0.2, 0.6 + (i > 7 ? 0.08 : 0), 0.675 + (i > 7 ? 0.08 : 0), 14.36 + (Math.floor(i / 4) % 2) * 0.26, 14.58 + (Math.floor(i / 4) % 2) * 0.26, i % 3 ? 0x6f9f5d : 0xd98f4a);

  // carteles: ninguno copia los de verdad
  const ad = (back: string, title: string, big: string, small: string, ink = "#fff") => (g: G, w: number, h: number) => {
    fill(back)(g, w, h); words(g, title, w / 2, h * 0.13, h * 0.085, ink, DISPLAY, w - 16); words(g, big, w / 2, h * 0.74, h * 0.15, ink, DISPLAY, w - 16); words(g, small, w / 2, h * 0.88, h * 0.065, ink, TEXT, w - 14); dummy(g, w / 2, h * 0.42, h * 0.2, ink === "#fff" ? SKY : "#5a86c4", ink);
  };
  const loan = p.cell(210, 290, ad("#24508f", "HIPOTECA CHUPETE", "40 AÑOS", "La firmas de bebé, la pagas de abuelo")), nappy = p.cell(210, 290, ad(PINK, "CUENTA PAÑAL", "0,00 %", "Lo absorbe todo, menos comisiones", NAVY)), wide = p.cell(420, 240, (g, w, h) => {
    fill(SKY)(g, w, h); g.fillStyle = NAVY; g.beginPath(); g.moveTo(w * 0.52, 0); g.lineTo(w, 0); g.lineTo(w, h); g.lineTo(w * 0.4, h); g.fill(); dummy(g, w * 0.22, h * 0.52, 78, "#f2a7b8"); words(g, "Creando", w * 0.735, 68, 33, "#fff"); words(g, "comisiones", w * 0.735, 108, 33, "#fff", DISPLAY, w * 0.45); words(g, "Tu dinero, en pañales", w * 0.73, 168, 23, SKY, TEXT);
  });
  r.panel("-x", X - 0.02, 0.95, 7.2, 0.95, 1.3, nappy); r.panel("-x", X - 0.02, 0.95, 8.6, 0.95, 1.3, loan);
  r.panel("-z", 0.95, 1.3, BAR + 0.065, 0.55, 0.76, loan);
  const camera = (x: number, z: number, dx: number, dz: number) => { solid.tube([x, H - 0.16, z], [x, H, z], 0.02, [WHITE, 0, 0], 6); solid.tube([x, H - 0.18, z], [x + dx * 0.26, H - 0.24, z + dz * 0.26], 0.05, [WHITE, 0, 0.3], 10); solid.tube([x + dx * 0.26, H - 0.24, z + dz * 0.26], [x + dx * 0.28, H - 0.245, z + dz * 0.28], 0.035, [0x111318, 0, 0.6], 10); };
  camera(10.6, 6.4, -0.7, 0.7); camera(3.6, 11, 0.7, -0.7); camera(0.7, 0.8, 0.7, 0.7);

  // fachadas: banda azul con el nombre, pilares de la entrada, paneles de los cajeros de la calle y banderola
  const [y0, y1] = v.sign, tall = y1 - y0, blue = p.cell(32, 32, fill(NAVY)), logo = p.cell(330, 84, brand(null, 62)), wordy = p.cell(150, 38, brand(null, 28));
  for (const [k, end] of [[0, 10.75], [1, 14.3]] as const) {
    const a = k ? 0 : -0.1, m = (a + end) / 2, w = end - a;
    if (k) r.box(-0.12, 0, y0, y1, a - 0.12, end, BLUE, r.outside); else r.box(a, end, y0, y1, -0.12, 0, BLUE, r.outside);
    r.sign(k, m, w, y0, tall, blue, 0.125);
  }
  r.sign(0, 8, 2, y0 + 0.02, 0.51, logo, 0.135); r.sign(0, 3.9, 2, y0 + 0.02, 0.51, logo, 0.135); for (const s of [2, 5, 8.3, 12]) r.sign(1, s, 2, y0 + 0.02, 0.51, logo, 0.135);
  for (const x of [2.42, 5.08]) { r.box(x, x + 0.34, -0.15, y0, -0.1, 0.02, BLUE, r.outside); r.sign(0, x + 0.17, 0.3, 1.75, 0.076, wordy, 0.105); }
  for (const [x, z, to] of v.atms!.filter(([x, z]) => x < 0 || z < 0)) {
    const s = to === "-z" ? x : z, k = to === "-z" ? 0 : 1, put = (a: number, b: number, lo: number, hi: number, out: number, c: number) => (k ? r.box(-out, 0, lo, hi, a, b, c, r.outside) : r.box(a, b, lo, hi, -out, 0, c, r.outside));
    put(s - (k ? 0.85 : 0.62), s + (k ? 0.75 : 0.62), 0.8, y0, 0.05, BLUE); put(s - 0.62, s + 0.62, 0.8, 0.84, 0.2, STEEL); r.sign(k, s, 1.06, 1.87, 0.255, crown, 0.055);
  }
  r.box(-0.95, 0, 2.62, 3.2, 15.2, 15.3, BLUE, r.outside); for (const [to, z] of [["-z", 15.19], ["+z", 15.31]] as const) r.panel(to, -0.5, 2.72, z, 0.86, 0.38, p.cell(150, 66, brand(NAVY, 36)), 1);
  r.poster(0, 6.95, 0.95, 2, 1.14, wide); r.poster(1, 12.2, 0.95, 2.4, 1.37, wide); r.poster(1, 5, 0.95, 0.95, 1.31, loan); r.poster(1, 1.6, 0.95, 0.95, 1.31, nappy);
  r.poster(0, 8.75, 1.75, 0.85, 0.52, p.cell(130, 80, (g, w, h) => { fill("#f6f7f7")(g, w, h); words(g, "HORARIO", w / 2, 15, 17, NAVY); words(g, "8:30 a 14:15", w / 2, 40, 24, NAVY, DISPLAY, w - 10); words(g, "y a partir de ahí, la app", w / 2, 64, 15, NAVY, TEXT, w - 8); }));
  return { r, shirt: 0x24406f };
}
