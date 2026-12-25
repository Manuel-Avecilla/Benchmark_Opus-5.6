import type { Look } from "../actors/humans";
import type { Walls } from "./collision";
import { type Facing, type Venue } from "./venues";
import { goods } from "./market";
import { Room } from "./interiors";
import { cup, DISPLAY, fill, pizza, TEXT, words } from "./prints";

type G = CanvasRenderingContext2D;
const BLUE = "#15528f", RED = "#d42b38", CREAM = "#f6efe0", NIGHT = "#0d2743", GOLD = "#f4c13c";

/** Ficha de damas vista desde arriba; coronada, si es dama. */
function piece(g: G, x: number, y: number, r: number, color: string, ring: string, crown = false) {
  const disc = (k: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r * k, 0, 7); g.fill(); };
  disc(1, ring); disc(0.9, color); g.strokeStyle = ring; g.lineWidth = r * 0.09; for (const k of [0.68, 0.5]) { g.beginPath(); g.arc(x, y, r * k, 0, 7); g.stroke(); }
  if (!crown) return;
  disc(0.62, color); g.fillStyle = GOLD; g.beginPath();
  [[-0.46, 0.3], [-0.54, -0.28], [-0.24, 0], [0, -0.44], [0.24, 0], [0.54, -0.28], [0.46, 0.3]].forEach(([a, b], i) => (i ? g.lineTo(x + a * r, y + b * r) : g.moveTo(x + a * r, y + b * r))); g.fill();
}
/** Tablero de n × n casillas. */
function checker(g: G, x: number, y: number, side: number, n: number, a: string, b: string) { const k = side / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = (i + j) % 2 ? b : a; g.fillRect(x + i * k, y + j * k, k + 0.5, k + 0.5); } }
/** Emblema: un trozo de tablero puesto de pico, con una dama coronada y dos peones. */
function badge(g: G, x: number, y: number, r: number) {
  g.save(); g.translate(x, y); g.rotate(Math.PI / 4); const s = r * 1.32, k = s / 3;
  g.fillStyle = "#fff"; g.beginPath(); g.roundRect(-s / 2 - r * 0.06, -s / 2 - r * 0.06, s + r * 0.12, s + r * 0.12, r * 0.1); g.fill();
  checker(g, -s / 2, -s / 2, s, 3, RED, BLUE); g.rotate(-Math.PI / 4);
  const at = (i: number, j: number): [number, number] => [((i - j) * k) / Math.SQRT2, ((i + j) * k) / Math.SQRT2];
  piece(g, ...at(0, 0), k * 0.44, RED, "#fff", true); piece(g, ...at(1, -1), k * 0.36, "#fff", "#c9ced4"); piece(g, ...at(-1, 1), k * 0.36, "#fff", "#c9ced4"); g.restore();
}
/** Mano que mueve ficha. */
function hand(g: G, x: number, y: number, k: number, color: string) {
  g.save(); g.translate(x, y); g.scale(k, k); g.strokeStyle = color; g.lineWidth = 3.2; g.lineJoin = g.lineCap = "round"; g.beginPath();
  g.moveTo(46, -26); g.lineTo(18, -22); g.quadraticCurveTo(-4, -20, -16, -4); g.quadraticCurveTo(-24, 6, -16, 9); g.quadraticCurveTo(-10, 10, -2, 0); g.lineTo(8, -4); g.moveTo(-2, 0); g.quadraticCurveTo(-8, 12, 0, 14); g.quadraticCurveTo(6, 14, 12, 4); g.moveTo(12, 4); g.quadraticCurveTo(12, 14, 20, 11); g.quadraticCurveTo(28, 6, 46, 2); g.stroke();
  g.beginPath(); g.ellipse(-22, 20, 15, 6, 0, 0, 7); g.stroke(); g.beginPath(); g.moveTo(-37, 20); g.lineTo(-37, 26); g.quadraticCurveTo(-22, 37, -7, 26); g.lineTo(-7, 20); g.stroke(); g.restore();
}

/** Damas Pizza: suelo de tablero, mesas para echar la partida, mostrador azul y cocina a la vista. */
export function damas(v: Venue, walls: Walls) {
  const lamps: [number, number][] = [1.8, 4.8, 7.8, 10.8, 13].flatMap((x): [number, number][] => [[x, 1.3], [x, 3.5]]).concat([[1.8, 6.6], [4.4, 6.6], [7, 6.6]]), r = new Room(v, walls, lamps), p = r.prints, [X, Z] = v.size, H = v.ceiling, { solid, outside } = r;
  const NAVY = 0x15528f, CHERRY = 0xd42b38, STEEL = 0xb9bdbf, OAK = 0xc99a5e, DARK = 0x23272c, WHITE = 0xf1eee6, CREW: Partial<Look> = { top: NAVY, sleeve: NAVY, legs: 0x24262a, extra: CHERRY, parts: 1 << 1 };

  // suelo: tablero de casillas de 60 cm con unas cuantas fichas pintadas
  const floor = p.cell(952, 630, (g, w, h) => {
    const k = 42; for (let x = 0; x * k < w; x++) for (let y = 0; y * k < h; y++) { g.fillStyle = (x + y) % 2 ? "#5b7694" : "#e4ddcd"; g.fillRect(x * k, y * k, k, k); g.fillStyle = `rgba(0,0,0,${((x * 7 + y * 5) % 9) / 160})`; g.fillRect(x * k, y * k, k, k); g.strokeStyle = "rgba(50,56,64,.35)"; g.lineWidth = 1; g.strokeRect(x * k, y * k, k, k); }
    for (const [x, y, c] of [[9, 12, 1], [12, 11, 0], [15, 12, 1], [18, 11, 0], [6, 11, 0], [20, 13, 1]]) piece(g, (x + 0.5) * k, (y + 0.5) * k, k * 0.4, c ? "#c84a50" : "#f4efe2", c ? "#8e2430" : "#b9b09c", x === 9);
  });
  const wall = (g: G, w: number, h: number) => { fill("#ece7dc")(g, w, h); g.fillStyle = BLUE; g.fillRect(0, h * 0.64, w, h * 0.36); g.fillStyle = RED; g.fillRect(0, h * 0.615, w, h * 0.025); };
  r.shell(floor, p.cell(64, 64, (g, w, h) => { fill("#dfe2e2")(g, w, h); g.strokeStyle = "rgba(120,130,136,.4)"; for (let k = 0; k < w; k += 8) { g.strokeRect(k, 0, 8, h); g.strokeRect(0, k, w, 8); } }), p.cell(360, 118, wall), 0xf0ede6, 0x2f343a);
  r.downlights(lamps);
  r.panel("+x", 0.33, 0, Z / 2, Z, H, p.cell(360, 118, wall));

  // mostrador, cajas y pantallas
  r.box(0.33, 8.2, 0, 1.02, 4.25, 4.8, NAVY); r.box(0.33, 8.2, 1.02, 1.08, 4.18, 4.86, WHITE); r.block(0.33, 8.2, 4.18, 4.86);
  r.panel("-z", 4.27, 0.12, 4.245, 7.86, 0.44, p.cell(720, 40, (g, w, h) => { for (let i = 0; i * 20 < w; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? RED : CREAM; g.fillRect(i * 20, j * 20, 20, h / 2); } }));
  for (const x of [3.35, 6.2]) { r.box(x - 0.17, x + 0.17, 1.2, 1.46, 4.58, 4.62, DARK); r.box(x - 0.03, x + 0.03, 1.08, 1.22, 4.6, 4.66, DARK); }
  for (let i = 0; i < 5; i++) r.box(7.35, 7.79, 1.09 + i * 0.05, 1.135 + i * 0.05, 4.3, 4.72, i % 2 ? 0xf1eee6 : NAVY);
  r.box(0.33, 8.2, 2.02, H, 4.5, 4.66, 0x1d2126);
  const screen = (back: string, draw: (g: G, w: number, h: number) => void) => p.cell(300, 142, (g, w, h) => { fill(back)(g, w, h); draw(g, w, h); });
  const line = (g: G, y: number, a: string, b: string) => { g.textAlign = "left"; words(g, a, 18, y, 23, "#fff", TEXT); g.textAlign = "right"; words(g, b, 282, y, 23, GOLD, TEXT); g.textAlign = "center"; };
  [screen(NIGHT, (g) => { words(g, "PIZZAS · 9 €", 150, 22, 21, GOLD); line(g, 52, "Doble Dama", "dos quesos"); line(g, 78, "Peón Margarita", "la de siempre"); line(g, 104, "Barbacoa Coronada", "con corona"); line(g, 128, "Tablas", "mitad y mitad"); }),
    screen(RED, (g) => { pizza(g, 74, 72, 58); words(g, "LA DOBLE", 214, 40, 28, "#fff"); words(g, "DAMA", 214, 72, 34, "#fff"); words(g, "9 €", 214, 114, 36, GOLD); }),
    screen(CREAM, (g) => { for (const [x, y] of [[50, 96], [84, 104], [66, 78], [100, 82], [118, 104]]) piece(g, x, y, 21, "#eab04a", "#b9752a"); words(g, "FICHAS DE QUESO", 150, 28, 24, BLUE); words(g, "5 €", 220, 78, 36, RED); words(g, "se comen de dos en dos", 218, 114, 17, NIGHT, TEXT, 140); }),
    screen(BLUE, (g) => { cup(g, 60, 80, 38, RED); cup(g, 112, 80, 38, "#2f8f5a"); words(g, "2 €", 216, 58, 36, "#fff"); words(g, "refresco fresquito", 214, 104, 21, CREAM, TEXT); })].forEach((c, i) => r.panel("-z", 7.2 - i * 1.96, 2.06, 4.49, 1.86, 0.88, c, 1));

  // cocina: mesa de montar, masas, horno de cinta y campana
  r.box(1.2, 7.4, 0, 0.9, 6.5, 7.15, STEEL); r.box(1.15, 7.45, 0.9, 0.94, 6.45, 7.2, 0xd9dcdd); r.block(1.15, 7.45, 6.45, 7.2);
  for (let i = 0; i < 7; i++) { r.box(1.4 + i * 0.36, 1.7 + i * 0.36, 0.94, 0.985, 6.9, 7.15, [0xb3301f, 0xf0c153, 0x2f6b2f, 0x8e1d16, 0xf3efe6, 0x5b2f1c, 0xe8862a][i]); }
  for (const x of [4.6, 5.3, 6.1]) { solid.tube([x, 0.94, 6.75], [x, 0.955, 6.75], 0.2, [0xe8d2a0, 0, 0], 16); if (x > 5) solid.tube([x, 0.955, 6.75], [x, 0.962, 6.75], 0.17, [0xb3301f, 0, 0], 16); if (x > 6) solid.tube([x, 0.962, 6.75], [x, 0.968, 6.75], 0.155, [0xf0c153, 0, 0], 16); }
  r.box(2.2, 5.6, 0.5, 1.55, 8.1, 8.98, 0x9aa0a3); r.box(2.6, 5.2, 0.86, 1.14, 8.07, 8.11, 0x18191b); r.box(2.65, 5.15, 0.9, 0.95, 8.06, 8.08, 0xff8a2a); r.box(1.7, 6.1, 0.8, 0.84, 8.25, 8.85, 0x55595c); for (const x of [2.3, 5.5]) r.box(x - 0.05, x + 0.05, 0, 0.5, 8.3, 8.7, DARK); r.box(2, 5.8, 2.2, H, 8, 8.98, 0xc9cdcf);
  r.panel("-z", 3.9, 2.3, 7.99, 3.2, 0.5, p.cell(320, 50, (g, w, h) => { fill(RED)(g, w, h); words(g, "AQUÍ SE CORONA", w / 2, h / 2 + 2, 30, "#fff"); }));
  for (const [k, x] of [6.6, 7.1, 7.6].entries()) for (let i = 0; i < 9 + k * 2; i++) r.box(x - 0.21, x + 0.21, i * 0.05, i * 0.05 + 0.045, 8.45, 8.87, i % 4 ? 0xf1eee6 : NAVY);
  r.block(1.7, 8.1, 8, Z, 2);
  r.guest(5.3, 6.1, "+z", 512, true, CREW); r.guest(2.6, 7.6, "+z", 517, true, CREW);

  // pared del comedor, con la partida de la casa
  r.box(8.2, 8.4, 0, H, 4.18, Z, 0xece7dc); r.box(8.2, X, 0, H, 4.95, 5.1, 0xece7dc); r.mass(8.2, X, 4.95, Z); r.block(8.2, 8.4, 4.18, 5, 3);
  r.panel("-z", 11, 1.02, 4.945, 5.16, 1.88, p.cell(620, 226, (g, w, h) => {
    fill(NIGHT)(g, w, h); g.save(); g.translate(150, 126); g.transform(1, 0, -0.42, 0.62, 0, 0); checker(g, -130, -130, 260, 8, "#e4ddcd", "#31577f"); for (const [i, j, c, q] of [[0, 1, 0, 0], [2, 1, 0, 0], [5, 0, 0, 0], [3, 2, 0, 0], [6, 3, 1, 0], [1, 6, 1, 0], [3, 6, 1, 0], [6, 7, 1, 0], [4, 5, 1, 1]]) piece(g, -130 + (i + 0.5) * 32.5, -130 + (j + 0.5) * 32.5, 14, c ? RED : "#fff", c ? "#7d1620" : "#aab", !!q); g.restore();
    words(g, "COMER ES", 440, 62, 46, "#fff"); words(g, "OBLIGATORIO", 440, 110, 46, GOLD, DISPLAY, 320); words(g, "artículo 1 del reglamento de damas", 440, 154, 23, CREAM, TEXT); words(g, "(y de esta casa)", 440, 182, 21, CREAM, TEXT);
  }));
  r.panel("-x", X - 0.02, 1.25, 2.5, 2.5, 1.2, p.cell(320, 154, (g, w, h) => {
    fill("#111b27")(g, w, h); words(g, "TU PIZZA, CASILLA A CASILLA", w / 2, 22, 16, "#fff");
    ["masa", "tomate", "queso", "horno", "corte", "caja", "moto", "tu casa"].forEach((t, i) => { const x = 22 + i * 39.5; g.fillStyle = i % 2 ? BLUE : CREAM; g.fillRect(x - 18, 48, 38, 38); words(g, t, x + 1, 100, 13, i === 4 ? GOLD : "#cfd6de", TEXT); }); piece(g, 23 + 4 * 39.5, 67, 14, RED, "#fff", true);
    words(g, "si no llega en su turno, soplas ficha", w / 2, 132, 18, GOLD, TEXT);
  }), 1);

  // mesas de tablero: banco corrido junto a la pared y sillas de colores
  const top = p.cell(120, 120, (g, w) => { fill("#8a5a30")(g, w, w); checker(g, 10, 10, w - 20, 8, "#efe4cc", "#5a3420"); const k = (w - 20) / 8; for (const [i, j, c] of [[1, 0, 0], [3, 0, 0], [6, 1, 0], [2, 3, 0], [0, 7, 1], [2, 7, 1], [5, 6, 1], [3, 4, 1]]) piece(g, 10 + (i + 0.5) * k, 10 + (j + 0.5) * k, k * 0.42, c ? RED : "#fff", c ? "#7d1620" : "#999"); });
  const table = (x: number, z: number) => { r.table(x, z, 0.8, 0.72, OAK, DARK); p.quad([x - 0.27, 0.754, z + 0.27], [0.54, 0, 0], [0, 0, -0.54], top); };
  const lamp = (x: number, z: number, c: number) => { solid.tube([x, 2.2, z], [x, H, z], 0.008, [DARK, 0, 0], 4); solid.tube([x, 2.12, z], [x, 2.2, z], 0.2, [c, 0, 0.4], 20); solid.tube([x, 2.2, z], [x, 2.23, z], 0.13, [c, 0, 0.4], 20); solid.tube([x, 2.112, z], [x, 2.12, z], 0.17, [0xfff0cc, 0, 1], 20); };
  r.bench(8.5, 13.4, 4.3, 4.92, "-z", OAK, NAVY, 1);
  for (const [i, x] of [9.3, 10.95, 12.6].entries()) { table(x, 3.8); r.chair(x, 3.16, "+z", i % 2 ? CHERRY : NAVY, i % 2 ? CHERRY : NAVY, STEEL); lamp(x, 3.8, i % 2 ? NAVY : CHERRY); }
  for (const [i, x] of [7.7, 10.4, 12.5].entries()) { table(x, 1.25); for (const [s, to] of [[-0.66, "+x"], [0.66, "-x"]] as [number, Facing][]) r.chair(x + s, 1.25, to, s > 0 ? CHERRY : NAVY, s > 0 ? CHERRY : NAVY, STEEL); lamp(x, 1.25, i % 2 ? CHERRY : NAVY); }
  r.guest(9.3, 4.45, "-z", 521); r.guest(9.3, 3.2, "+z", 523); r.guest(12.6, 4.45, "-z", 527); r.tray(12.6, 3.8, "pizza", CHERRY); r.guest(7.08, 1.25, "+x", 531); r.guest(8.32, 1.25, "-x", 536); r.tray(10.4, 1.25, "pizza", CHERRY); r.guest(9.78, 1.25, "+x", 541); r.guest(2, 3.1, "+z", 547, true);

  // nevera de bebidas y banco de espera
  r.box(0.33, 1, 0, 2.05, 1.9, 3.7, DARK); r.panel("+x", 1.005, 0.2, 2.8, 1.7, 1.6, p.cell(200, 190, goods(61, ["bottle", "can"], [RED, "#2a72b8", "#3f9a4a", "#ee8420", "#f4f2ea"], "#dfeaf0")), 1); r.box(1, 1.03, 0.18, 1.82, 2.78, 2.82, DARK); r.block(0.33, 1.03, 1.9, 3.7, 2);
  r.bench(0.33, 0.85, 0.45, 1.75, "+x", OAK, CHERRY, 0.9);
  r.panel("+x", 0.34, 1.35, 1.1, 0.9, 0.9, p.cell(140, 140, (g, w, h) => { fill(CREAM)(g, w, h); words(g, "RECOGIDA", w / 2, 24, 22, BLUE); piece(g, w / 2, 72, 32, RED, "#7d1620", true); words(g, "te toca mover", w / 2, 122, 20, NIGHT, TEXT); }));

  /* ——— Calle ——— */
  const blue = p.cell(32, 32, fill(BLUE)), wide = p.cell(720, 104, (g, w, h) => { fill(BLUE)(g, w, h); badge(g, 62, h / 2, 50); words(g, "Damas Pizza", 416, h / 2 + 4, 74, "#fff", DISPLAY, 580); }), short = p.cell(480, 104, (g, w, h) => { fill(BLUE)(g, w, h); badge(g, 62, h / 2, 50); words(g, "Damas", 292, h / 2 + 4, 74, "#fff", DISPLAY, 340); });
  const y = v.sign[0], tall = v.sign[1] - y;
  for (const [a, b] of [[0.5, 4.4], [6.9, 9.2], [10.1, 12.8]]) { r.sign(0, (a + b) / 2, b - a, y, tall, blue, 0.05); r.box(a, b, y - 0.03, y, -0.06, 0.05, 0x20252b, outside); }
  r.sign(0, 2.45, 3.86, y + 0.04, 0.557, wide, 0.07); r.sign(0, 8.05, 2.26, y + 0.07, 0.49, short, 0.07); r.sign(0, 11.45, 2.26, y + 0.07, 0.49, short, 0.07);
  // toldos recogidos
  for (const [a, b] of [[6.75, 9.35], [9.95, 12.95]]) { r.box(a, b, v.sign[1] + 0.02, v.sign[1] + 0.15, -0.34, 0, 0x2b2f33, outside); r.box(a, b, v.sign[1] - 0.06, v.sign[1] + 0.03, -0.4, -0.33, 0x24282c, outside); }
  // banderola de pico, por las dos caras
  const flag = p.cell(160, 160, (g, w) => { g.clearRect(0, 0, w, w); badge(g, w / 2, w / 2, 76); });
  r.panel("-x", 13.15, 2.45, -0.62, 1, 1, flag, 1); r.panel("+x", 13.16, 2.45, -0.62, 1, 1, flag, 1); r.box(13.14, 13.17, 2.93, 2.97, -0.2, 0, DARK, outside);
  // escaparate alto y paño de plaqueta con el reclamo
  const TILE = "#a5744f", clad = (g: G, w: number, h: number) => { fill(TILE)(g, w, h); let s = 7; for (let j = 0; j * 9 < h; j++) for (let i = -1; i * 26 < w; i++) { s = (s * 16807) % 2147483647; g.fillStyle = `rgba(${s % 3 ? "60,30,14" : "255,225,190"},${(s % 23) / 90})`; g.fillRect(i * 26 + (j % 2) * 13, j * 9, 25, 8); } };
  const low = (x: number) => -0.01 - 0.031 * x;
  r.panel("-z", 8.05, low(9.2) - 0.1, -0.03, 2.3, 1.12 - low(9.2) + 0.1, p.cell(230, 150, clad), 0.8); r.box(6.9, 9.2, 1.0, 1.06, -0.05, 0.12, 0x2f343a, outside);
  r.panel("-z", 11.45, low(12.8) - 0.1, -0.03, 2.7, y - low(12.8) + 0.1, p.cell(300, 335, (g, w, h) => { clad(g, w, h); words(g, "PREGUNTA POR", w / 2, 40, 25, CREAM); words(g, "LA DAMA", w / 2, 72, 32, CREAM); words(g, "a domicilio y en moto", w / 2, 104, 23, CREAM, TEXT); hand(g, w / 2, 168, 1.7, CREAM); }), 0.82);
  // cartel grande junto a la puerta y pala de horno en el cristal
  r.poster(0, 1.15, 0.02, 1.22, 2.4, p.cell(200, 394, (g, w, h) => {
    fill("#1f86c8")(g, w, h); words(g, "SI PUEDES", w / 2, 40, 30, "#fff"); words(g, "COMER,", w / 2, 78, 40, "#fff"); words(g, "COMES", w / 2, 122, 46, GOLD); pizza(g, w / 2, 212, 62); piece(g, 40, 268, 24, RED, "#fff", true); piece(g, 164, 158, 18, "#fff", "#c9ced4"); words(g, "9 €", w / 2, 322, 64, "#fff"); words(g, "son las reglas", w / 2, 372, 24, CREAM, TEXT);
  }));
  r.poster(0, 2.36, 0.75, 0.42, 1.4, p.cell(70, 234, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = "#e2c08c"; g.fillRect(w / 2 - 4, 0, 8, h * 0.6); g.beginPath(); g.ellipse(w / 2, h * 0.76, 32, 48, 0, 0, 7); g.fill(); words(g, "ABIERTO", w / 2, h * 0.76, 14, "#6a4020"); }));
  // llagas del ladrillo y armario junto a la puerta
  for (const [a, b] of [[0, 0.5], [4.4, 6.9], [9.2, 10.1], [12.8, X]]) for (let k = 0; k < 6; k++) r.box(a, b, k * 0.56 - 0.1, k * 0.56 - 0.07, -0.012, 0.01, 0x7d4030, outside);
  r.box(4.95, 5.75, low(5.3) - 0.1, 1.25, -0.5, -0.02, 0x2c3238, outside); r.box(4.93, 5.77, 1.25, 1.3, -0.53, 0, 0x22272c, outside); r.block(4.95, 5.75, -0.5, 0);
  // portal de los vecinos, a continuación, entre machones de ladrillo
  r.box(-3.95, 0, -0.3, v.top - 0.12, -0.03, 0.02, 0xa85f48, outside);
  r.box(-3.5, -0.5, 2.62, 2.74, -0.05, 0.02, 0xd8d0c2, outside);
  r.panel("-z", -2, -0.05, -0.04, 3, 2.68, p.cell(240, 214, (g, w, h) => { fill("#2f3a42")(g, w, h); g.fillStyle = "#6f8fa0"; for (const [a, b, c, d] of [[10, 10, 64, 40], [82, 10, 76, 40], [166, 10, 64, 40], [10, 58, 64, 146], [82, 58, 76, 146], [166, 58, 64, 146]]) g.fillRect(a, b, c, d); g.fillStyle = "rgba(220,235,240,.28)"; g.beginPath(); g.moveTo(90, 200); g.lineTo(130, 58); g.lineTo(150, 58); g.lineTo(110, 200); g.fill(); g.fillStyle = "#c9ced2"; g.fillRect(148, 120, 5, 34); }), 0.85);
  r.box(-0.38, -0.12, 1.15, 1.5, -0.03, 0, 0x9aa0a4, outside);
  // terraza: mesas negras con sillas azules y rojas
  const set = (x: number, z: number, c: number) => {
    const g = low(x) + 0.02, put = (a: number, b: number, y0: number, y1: number, d0: number, d1: number, k: number) => r.box(x + a, x + b, g + y0, g + y1, z + d0, z + d1, k, outside);
    put(-0.36, 0.36, 0.7, 0.74, -0.36, 0.36, 0x24272b); for (const [a, b] of [[-0.32, -0.32], [0.28, -0.32], [-0.32, 0.28], [0.28, 0.28]]) put(a, a + 0.04, 0, 0.7, b, b + 0.04, 0x24272b); r.block(x - 0.36, x + 0.36, z - 0.36, z + 0.36, 0.7);
    for (const s of [-1, 1]) { const m = s * 0.66; put(m - 0.21, m + 0.21, 0.42, 0.46, -0.21, 0.21, c); put(m + s * 0.18, m + s * 0.22, 0.46, 0.84, -0.21, 0.21, c); for (const [a, b] of [[-0.2, -0.2], [0.16, -0.2], [-0.2, 0.16], [0.16, 0.16]]) put(m + a, m + a + 0.04, 0, 0.42, b, b + 0.04, c); }
  };
  set(7.6, -1.05, CHERRY); set(9.7, -1.05, NAVY); set(11.8, -1.05, NAVY);
  return { r, shirt: NAVY, cap: CHERRY };
}
