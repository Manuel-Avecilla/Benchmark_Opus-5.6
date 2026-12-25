import * as THREE from "three";
import type { V3 } from "../actors/shape";
import { camera, cart, plant, vault } from "./bank";
import type { Walls } from "./collision";
import { Room } from "./interiors";
import { DISPLAY, fill, planks, TEXT, words } from "./prints";
import type { Venue } from "./venues";

type G = CanvasRenderingContext2D;
const INK = "#15171b", BLUE = "#2f7fd0", GOLD = "#eba43c";

/** La caka de la casa: un remolino azul con ojos, y dos moscas, roja y amarilla. */
export function swirl(g: G, x: number, y: number, r: number, color = BLUE) {
  g.fillStyle = color;
  for (const [dy, w, h] of [[0.62, 0.92, 0.3], [0.18, 0.7, 0.29], [-0.22, 0.46, 0.27]]) { g.beginPath(); g.ellipse(x, y + dy * r, w * r, h * r, -0.06, 0, 7); g.fill(); }
  g.beginPath(); g.moveTo(x - r * 0.36, y - r * 0.32); g.quadraticCurveTo(x - r * 0.12, y - r * 0.55, x + r * 0.16, y - r * 0.98); g.quadraticCurveTo(x + r * 0.34, y - r * 0.6, x + r * 0.36, y - r * 0.28); g.fill();
  g.strokeStyle = "rgba(255,255,255,.4)"; g.lineWidth = r * 0.07; for (const [dy, w] of [[0.38, 0.6], [-0.03, 0.42]]) { g.beginPath(); g.ellipse(x, y + dy * r, w * r, r * 0.12, 0, 0.3, 2.4); g.stroke(); }
  for (const s of [-1, 1]) { g.fillStyle = "#fff"; g.beginPath(); g.arc(x + s * r * 0.24, y + r * 0.16, r * 0.17, 0, 7); g.fill(); g.fillStyle = INK; g.beginPath(); g.arc(x + s * r * 0.2, y + r * 0.19, r * 0.08, 0, 7); g.fill(); }
  for (const [dx, dy, c] of [[-0.78, -0.3, "#e23b34"], [-0.62, -0.74, "#f7c62f"]] as const) { g.fillStyle = "rgba(255,255,255,.75)"; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(x + (dx + s * 0.1) * r, y + (dy - 0.1) * r, r * 0.09, r * 0.05, s * 0.6, 0, 7); g.fill(); } g.fillStyle = c; g.beginPath(); g.arc(x + dx * r, y + dy * r, r * 0.11, 0, 7); g.fill(); }
}
const brand = (back: string | null, px: number, ink = "#fff") => (g: G, w: number, h: number) => {
  if (back) fill(back)(g, w, h); else g.clearRect(0, 0, w, h);
  g.font = `400 ${px}px ${DISPLAY}`; const t = g.measureText("la caka").width, r = px * 0.5, x = (w - t - r * 2.4) / 2;
  swirl(g, x + r, h / 2 + px * 0.04, r); words(g, "la caka", x + r * 2.4 + t / 2, h / 2 + px * 0.03, px, ink);
};

/** Fachada que sale en ángulo de la del local: su arranque, hacia dónde corre y hacia dónde mira, en los ejes del local. */
class Wing {
  private spin: number;
  constructor(private r: Room, private o: [number, number], private d: [number, number], private n: [number, number]) { this.spin = Math.atan2(-d[1], d[0]); }
  at(s: number, out: number): [number, number] { return [this.o[0] + this.d[0] * s + this.n[0] * out, this.o[1] + this.d[1] * s + this.n[1] * out]; }
  slab(s0: number, s1: number, y0: number, y1: number, out: number, color: number, shine = 0.1) { const [x, z] = this.at((s0 + s1) / 2, out / 2); this.r.outside.add(new THREE.BoxGeometry(s1 - s0, y1 - y0, out).rotateY(this.spin).translate(x, (y0 + y1) / 2, z), [color, 0, shine]); }
  panel(s: number, y: number, w: number, h: number, cell: number[], out: number, glow = 1) { const [x, z] = this.at(s, out), u: V3 = [this.n[1] * w, 0, -this.n[0] * w]; this.r.prints.quad([x - u[0] / 2, y, z - u[2] / 2], u, [0, h, 0], cell, glow); }
}

/** La Caka: tienda del chaflán, con cafetera, mesa redonda, mostrador abierto y la cámara tras un cristal. */
export function lacaka(v: Venue, walls: Walls) {
  const lamps: [number, number][] = [2.2, 6, 9.8, 13.6, 17.4].flatMap((x) => [2, 5.4, 9.2].map((z): [number, number] => [x, z])), r = new Room(v, walls, lamps), p = r.prints, [X, Z] = v.size, { solid } = r, H = v.ceiling, BAR = 7.9;
  const BLACK = 0x17191d, OAK = 0xd0a873, WHITE = 0xf3f2ee, SKY = 0x2f7fd0, ORANGE = 0xeba43c, STEEL = 0xa9afb3, TILE = 0x41332e, GLASS = 0x15191e;
  const back = p.cell(980, 160, (g, w, h) => { fill("#f1efe9")(g, w, h); g.fillStyle = "#24282e"; g.fillRect(w * 0.13, 0, w * 0.38, h); }), side = p.cell(550, 160, (g, w, h) => { fill("#f3f1ec")(g, w, h); g.fillStyle = GOLD; g.beginPath(); g.arc(w * 0.25, h * 1.02, h * 0.92, Math.PI, 0); g.fill(); });
  r.shell(p.cell(980, 550, planks("#c9a678", 190, 28, 9)), back, side, 0xf5f4f0, BLACK);
  // aros de luz colgados sobre un techo blanco
  for (const [x, z] of [[4, 3.3], [10, 3.5], [14.2, 4.6], [17.2, 3.2]]) for (let i = 0; i < 20; i++) { const a = (i * Math.PI) / 10, b = a + Math.PI / 10, R = 0.95; solid.tube([x + Math.cos(a) * R, H - 0.42, z + Math.sin(a) * R], [x + Math.cos(b) * R, H - 0.42, z + Math.sin(b) * R], 0.035, [0xffffff, 0, 1], 6); if (i % 7 === 0) solid.tube([x + Math.cos(a) * R, H - 0.4, z + Math.sin(a) * R], [x + Math.cos(a) * R, H, z + Math.sin(a) * R], 0.006, [0x666666, 0, 0], 4); }
  r.downlights(lamps.filter(([, z]) => z !== 5.4));

  // cajeros: disco naranja en un tótem negro
  const [inner, street] = [v.atms!.filter(([x, z]) => z > 0 && x > 0 && x < X), v.atms!.filter(([x, z]) => !(z > 0 && x > 0 && x < X))];
  for (const [x, z] of inner) { r.box(x + 0.16, X - 0.02, 0, 2.3, z - 0.7, z + 0.7, BLACK); solid.tube([x + 0.17, 1.36, z], [x + 0.01, 1.36, z], 0.8, [ORANGE, 0, 0.4], 32); r.block(x - 0.05, X, z - 0.7, z + 0.7, 2.2); r.panel("-x", x + 0.155, 2.19, z, 0.6, 0.1, p.cell(150, 25, (g, w, h) => { fill(INK)(g, w, h); words(g, "SUELTA AQUÍ", w / 2, h / 2 + 1, 15, "#fff"); })); }

  // rincón de la espera: sofá azul, pufs naranjas y mesa baja
  r.bench(0.4, 1.15, 1.5, 5.1, "+x", 0x1f232a, SKY, 0.9); r.guest(0.8, 2.2, "+x", 311); r.guest(0.8, 4.3, "+x", 318);
  solid.tube([2.4, 0, 3.3], [2.4, 0.36, 3.3], 0.06, [BLACK, 0, 0], 8); solid.tube([2.4, 0.36, 3.3], [2.4, 0.4, 3.3], 0.55, [OAK, 0, 0.2], 24); r.block(2, 2.8, 2.9, 3.7, 0.5);
  for (const [x, z] of [[3.6, 2.3], [3.75, 4.2]]) { solid.tube([x, 0, z], [x, 0.44, z], 0.3, [ORANGE, 0, 0.1], 18, 0.27); r.block(x - 0.25, x + 0.25, z - 0.25, z + 0.25, 0.6); }
  // cafetera para la clientela
  r.box(2.9, 5.2, 0, 0.95, 6.9, 7.5, WHITE); r.box(2.86, 5.24, 0.95, 1, 6.85, 7.55, OAK); r.block(2.86, 5.24, 6.85, 7.55); r.box(3.2, 3.75, 1, 1.5, 7, 7.45, BLACK); r.box(3.28, 3.67, 1.08, 1.12, 6.92, 7, STEEL); solid.tube([3.47, 1.12, 6.95], [3.47, 1.2, 6.95], 0.04, [WHITE, 0, 0], 8);
  for (let i = 0; i < 6; i++) solid.tube([4.2 + (i % 3) * 0.13, 1, 7.1 + Math.floor(i / 3) * 0.14], [4.2 + (i % 3) * 0.13, 1.1, 7.1 + Math.floor(i / 3) * 0.14], 0.045, [i % 2 ? SKY : ORANGE, 0, 0.2], 8, 0.05);
  r.panel("-z", 4.05, 0.3, 6.895, 1.7, 0.36, p.cell(260, 55, (g, w, h) => { fill("#f3f2ee")(g, w, h); swirl(g, 28, 29, 20); words(g, "Café con leche… y caka", w / 2 + 22, h / 2 + 1, 22, INK, TEXT); })); r.guest(5.9, 6.7, "-x", 322, true);

  // mesa redonda de atención
  const mini = p.cell(120, 76, (g, w, h) => { fill("#eef4fa")(g, w, h); g.fillStyle = INK; g.fillRect(0, 0, w, 14); swirl(g, 26, 46, 18); g.fillStyle = GOLD; for (let i = 0; i < 4; i++) g.fillRect(56 + i * 15, 34 + i * 8, 10, 34 - i * 8); });
  {
    const x = 8, z = 3;
    solid.tube([x, 0, z], [x, 0.71, z], 0.07, [BLACK, 0, 0], 10); solid.tube([x, 0, z], [x, 0.03, z], 0.34, [BLACK, 0, 0], 20); solid.tube([x, 0.71, z], [x, 0.75, z], 0.72, [OAK, 0, 0.2], 32); r.block(x - 0.58, x + 0.58, z - 0.58, z + 0.58);
    r.box(x - 0.1, x + 0.4, 0.86, 1.18, z + 0.18, z + 0.21, BLACK); r.box(x + 0.12, x + 0.18, 0.75, 0.88, z + 0.18, z + 0.21, BLACK); r.panel("+z", x + 0.15, 0.88, z + 0.215, 0.46, 0.28, mini, 1); r.box(x - 0.4, x - 0.18, 0.75, 0.757, z - 0.3, z, 0xfbfbf6);
    r.chair(x, z + 1.02, "-z", SKY, SKY, BLACK); r.chair(x - 0.35, z - 1, "+z", ORANGE, ORANGE, BLACK); r.chair(x + 0.35, z - 1, "+z", ORANGE, ORANGE, BLACK);
    r.guest(x, z + 0.98, "-z", 331, false, { top: 0x23272e, sleeve: 0x23272e, legs: 0x23272e, parts: 1 << 4 }); r.guest(x - 0.35, z - 0.95, "+z", 337);
  }
  // expositor de lo que regalan por la nómina
  const gift = p.cell(200, 90, (g, w, h) => { fill(GOLD)(g, w, h); words(g, "TRAE TU NÓMINA", w / 2, 26, 20, INK); words(g, "y llévate esta sartén", w / 2, 54, 21, INK, TEXT); words(g, "(permanencia: 48 meses)", w / 2, 75, 13, INK, TEXT); });
  r.box(10.7, 11.8, 0, 0.8, 5.1, 5.8, WHITE); r.block(10.7, 11.8, 5.1, 5.8); r.panel("-z", 11.25, 0.18, 5.095, 1, 0.45, gift); solid.tube([11.25, 0.8, 5.45], [11.25, 0.86, 5.45], 0.17, [0x24262a, 0, 0.5], 18, 0.21); solid.tube([11.42, 0.86, 5.45], [11.76, 0.92, 5.45], 0.02, [0x24262a, 0, 0.3], 6);
  plant(r, 6.3, 0.8, 1.1); plant(r, 11.7, 0.85); plant(r, 18.9, 7.2, 1.15);

  // mostrador abierto, de lado a lado de la tienda
  r.box(9.6, 17.9, 0, 0.98, BAR, BAR + 0.6, WHITE); r.box(9.6, 17.9, 0.1, 0.18, BAR - 0.02, BAR, ORANGE); r.box(9.5, 18, 0.98, 1.04, BAR - 0.1, BAR + 0.7, OAK); r.block(9.5, 18, BAR - 0.08, BAR + 0.68);
  const front = p.cell(330, 64, brand("#f3f2ee", 46, INK)); r.panel("-z", 13.75, 0.3, BAR - 0.005, 2.7, 0.52, front);
  for (const x of [11.2, 14.1, 16.6]) { r.box(x - 0.26, x + 0.26, 1.16, 1.48, BAR + 0.42, BAR + 0.45, BLACK); r.box(x - 0.03, x + 0.03, 1.04, 1.18, BAR + 0.42, BAR + 0.45, BLACK); }
  r.guest(16.2, 9.3, "-z", 341, true, { top: 0x23272e, sleeve: 0x23272e, legs: 0x23272e, parts: 0 }); r.guest(16.2, 7.1, "+z", 346, true); r.guest(16.4, 5.7, "+z", 352, true);
  r.box(17.9, X - 0.02, 0, H, BAR + 0.2, BAR + 0.32, 0xe9e6df); r.block(17.9, X, BAR + 0.1, BAR + 0.4, 3); r.box(18.2, 19.1, 0, 2.1, BAR + 0.17, BAR + 0.2, BLACK);
  r.panel("-z", 18.65, 1.45, BAR + 0.165, 0.7, 0.28, p.cell(150, 60, (g, w, h) => { fill(INK)(g, w, h); words(g, "ASEOS", w / 2, 22, 24, "#fff"); words(g, "la sede central", w / 2, 45, 17, GOLD, TEXT); }));
  // pared del fondo: el remolino en grande
  const mural = p.cell(560, 190, (g, w, h) => { g.clearRect(0, 0, w, h); swirl(g, 110, 104, 78); words(g, "la caka", 370, 80, 76, "#fff"); words(g, "Lo tuyo nos la trae al pairo", 372, 146, 31, GOLD, TEXT); });
  r.panel("-z", 13.9, 1.05, Z - 0.02, 5.4, 1.83, mural);

  // tras el cristal, la cámara y el dinero por guardar
  r.box(0.32, 9.6, 0, 0.12, BAR, BAR + 0.08, BLACK); r.box(0.32, 9.6, 2.5, 2.58, BAR, BAR + 0.08, BLACK); for (const x of [0.34, 3.4, 6.5, 9.52]) r.box(x, x + 0.08, 0, 2.58, BAR, BAR + 0.08, BLACK);
  r.box(0.32, 9.6, 0.12, 2.5, BAR + 0.03, BAR + 0.05, 0xa9cbd6, r.glass); r.block(0.1, 9.7, BAR - 0.05, BAR + 0.15, 3);
  r.panel("-z", 7.4, 1.3, BAR - 0.01, 1.5, 0.3, p.cell(260, 52, (g, w, h) => { fill(GOLD)(g, w, h); words(g, "AQUÍ GUARDAMOS LA CAKA", w / 2, h / 2 + 1, 19, INK, DISPLAY, w - 14); }));
  vault(r, 7.4); cart(r, 4.6, 9.3); cart(r, 3, 9.6);
  // sala de reuniones, vacía como siempre
  r.box(0.7, 2.4, 0.71, 0.75, 9, 10, OAK); r.box(1.5, 1.6, 0, 0.71, 9.45, 9.55, BLACK); for (const x of [1.1, 2]) { r.chair(x, 8.7, "+z", SKY, SKY, BLACK); r.chair(x, 10.35, "-z", ORANGE, ORANGE, BLACK); }

  // carteles
  const ad = (back: string, title: string, big: string, small: string, ink: string, body = BLUE) => (g: G, w: number, h: number) => { fill(back)(g, w, h); words(g, title, w / 2, h * 0.12, h * 0.08, ink, DISPLAY, w - 14); swirl(g, w / 2, h * 0.42, h * 0.19, body); words(g, big, w / 2, h * 0.75, h * 0.12, ink, DISPLAY, w - 14); words(g, small, w / 2, h * 0.88, h * 0.06, ink, TEXT, w - 12); };
  const loan = p.cell(210, 290, ad("#24282e", "HIPOTECA ESTREÑIDA", "30 AÑOS", "Cuesta, pero al final sale", "#fff")), fibre = p.cell(210, 290, ad(GOLD, "CUENTA FIBRA", "TODO FLUYE", "Entra la nómina y sale sola", INK)), wide = p.cell(420, 220, (g, w, h) => { fill("#eef2f6")(g, w, h); swirl(g, 96, 118, 76); words(g, "¿Hablamos?", 284, 62, 36, INK, DISPLAY, 230); words(g, "Tú pones el dinero", 284, 114, 29, INK, TEXT, 230); words(g, "y nosotros, la caka", 284, 148, 29, "#c4681c", TEXT, 230); });
  r.panel("+x", 0.335, 1.15, 6.5, 0.85, 1.17, loan); r.panel("+x", 0.335, 1.25, 3.3, 2.3, 1.2, wide); r.panel("-x", X - 0.02, 1, 6.6, 0.85, 1.17, fibre);
  camera(r, 9.4, 7.2, -0.7, -0.7); camera(r, 18.9, 0.7, -0.7, 0.7); camera(r, 0.8, 7.2, 0.7, -0.7);

  // chaflán: cristal negro con los cajeros, banda negra con filo azul, toldo y placa
  const [y0, y1] = v.sign, logo = p.cell(420, 84, brand(null, 56)), plain = new Wing(r, [0, 0], [1, 0], [0, -1]), star = p.cell(180, 190, (g, w, h) => { g.clearRect(0, 0, w, h); swirl(g, w / 2 + 12, h / 2 + 4, 76); }), round = p.cell(120, 120, (g, w) => { g.clearRect(0, 0, w, w); g.fillStyle = GOLD; g.beginPath(); g.arc(60, 60, 58, 0, 7); g.fill(); swirl(g, 64, 64, 36, INK); });
  const egg = (w: Wing, s: number) => { const [x, z] = w.at(s, 0.03), [a, b] = w.at(s, 0.2); r.outside.tube([x, 1.36, z], [a, 1.36, b], 0.82, [ORANGE, 0, 0.4], 32, 0.76); };
  const band = (w: Wing, s0: number, s1: number) => { w.slab(s0, s1, y0, y1 - 0.05, 0.1, BLACK, 0.4); w.slab(s0, s1, y1 - 0.05, y1 + 0.02, 0.13, SKY, 0.3); };
  band(plain, 0, X); plain.slab(0.7, 5.1, 0.3, y0, 0.04, GLASS, 0.7); for (const s of [0.7, 2.9, 5.1]) plain.slab(s - 0.03, s + 0.03, 0.3, y0, 0.06, 0x2c3036);
  plain.panel(9.9, y0 + 0.07, 2.9, 0.58, logo, 0.115); plain.panel(14.2, y0 + 0.07, 2.9, 0.58, logo, 0.115);
  // toldo recogido a medias sobre los cajeros
  r.outside.box(6.3, 0.05, 1.5, 3.4, y0 - 0.12, -0.78, [0x9b9ea2, 0, 0], -0.2); r.box(0.25, 6.55, y0 - 0.36, y0 - 0.24, -1.54, -1.49, 0x8b8e92, r.outside);
  plain.slab(11.85, 12.4, 1.1, 1.95, 0.05, BLACK, 0.4); plain.panel(12.12, 1.12, 0.5, 0.8, p.cell(100, 160, (g, w, h) => { fill(INK)(g, w, h); swirl(g, w / 2, 40, 27); words(g, "la caka", w / 2, 84, 20, "#fff"); words(g, "Store", w / 2, 116, 24, "#fff", TEXT); words(g, "Montequinto", w / 2, 140, 17, "#fff", TEXT); }), 0.055);
  const dots = p.cell(400, 12, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = "#e9cf3a"; for (let x = 6; x < w; x += 14) g.fillRect(x, 3, 7, 6); });
  for (const [a, b] of [[7.9, 11.5], [15.3, 18.8]]) for (const y of [1.28, 1.56]) r.poster(0, (a + b) / 2, y, b - a, 0.09, dots);
  r.poster(0, 17.9, 1.65, 0.75, 0.79, star); r.poster(0, 10.6, 0.6, 1.1, 1.52, fibre); r.poster(0, 6.2, 0.6, 1.1, 1.52, loan);
  r.poster(0, 15.95, 1.75, 0.62, 0.4, p.cell(130, 84, (g, w, h) => { fill("#f6f7f7")(g, w, h); words(g, "HORARIO", w / 2, 15, 17, INK); words(g, "8:15 a 14:00", w / 2, 41, 24, INK, DISPLAY, w - 10); words(g, "luego, apriete y espere", w / 2, 66, 15, INK, TEXT, w - 8); }));

  // las otras dos calles: escaparates negros que doblan las esquinas
  const face = (o: [number, number], d: [number, number], n: [number, number], long: number, low: number, windows: [number, number, number][]) => {
    const w = new Wing(r, o, d, n); w.slab(0, long, low, y0, 0.03, TILE, 0.15); band(w, 0, long);
    for (let y = Math.ceil(low / 0.6) * 0.6; y < y0; y += 0.6) w.slab(0, long, y, y + 0.012, 0.034, 0x2b211e);
    for (const [a, b, y] of windows) { w.slab(a, b, y, y0 - 0.08, 0.05, GLASS, 0.7); w.slab(a - 0.06, b + 0.06, y - 0.07, y, 0.09, 0x2a2d31); for (const s of [a, (a + b) / 2, b]) w.slab(s - 0.03, s + 0.03, y, y0 - 0.08, 0.07, 0x2c3036); }
    return w;
  };
  const avenue = face([0, 0], [-0.657, 0.753], [-0.753, -0.657], 12.4, -1.3, [[0.6, 3, 0.15], [3.8, 7, 0.15], [8, 11.7, 0.4]]);
  avenue.panel(9.9, 0.75, 1.65, 1.74, star, 0.09); avenue.panel(5.3, y0 + 0.05, 0.6, 0.62, star, 0.115);
  const graciano = face([X, 0], [0.742, 0.67], [0.67, -0.742], 8.8, -0.5, [[0.6, 3.9, 0.2], [4.7, 8.2, 0.2]]);
  graciano.panel(6.4, 0.7, 1.9, 1, wide, 0.09); graciano.panel(6.4, y0 + 0.06, 2.8, 0.56, logo, 0.115);
  // banderolas redondas, que se leen a lo largo de la acera
  for (const [w, s] of [[avenue, 7.5], [graciano, 8.45]] as const) { const [x, z] = w.at(s, 0.75), [a, b] = w.at(s, 0), t = w.at(s + 0.1, 0.75); r.outside.tube([a, y0 + 0.35, b], [x, y0 + 0.35, z], 0.03, [BLACK, 0, 0.2], 6); r.outside.tube([x, y0 + 0.35, z], [t[0], y0 + 0.35, t[1]], 0.4, [BLACK, 0, 0.2], 24);
    for (const e of [-0.012, 0.112]) { const q = w.at(s + e, 0.75), f = Math.sign(e), n = [(t[0] - x) / 0.1 * f, (t[1] - z) / 0.1 * f], u: V3 = [n[1] * 0.72, 0, -n[0] * 0.72]; p.quad([q[0] - u[0] / 2, y0 - 0.01, q[1] - u[2] / 2], u, [0, 0.72, 0], round, 1); } }
  for (const [x, z, to] of street) { const w = to === "-z" ? plain : x > X ? graciano : avenue, d = w === plain ? x : Math.hypot(x - (w === graciano ? X : 0), z); egg(w, d); }
  return { r, shirt: 0x23272e };
}
/** Pantalla de sus cajeros. */
export function screen(g: G) { fill("#24282e")(g, 216, 156); swirl(g, 42, 48, 30); words(g, "la caka", 140, 44, 30, "#fff"); words(g, "Meta la tarjeta y apriete", 108, 96, 21, "#fff", TEXT, 204); words(g, "Comisión: la que salga", 108, 128, 20, GOLD, TEXT, 204); }
