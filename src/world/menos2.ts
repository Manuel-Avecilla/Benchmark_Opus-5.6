import type { V3 } from "../actors/shape";
import type { Walls } from "./collision";
import { Room } from "./interiors";
import { belt, board, hang, till, trolley } from "./market";
import { brand, DARK, fish, fruit, GREEN, HOT, INK, italic, LIME, POLO, RED, signage, still, stock } from "./menosKit";
import { DISPLAY, fill, TEXT, words } from "./prints";
import { toLocal, type Venue } from "./venues";
import { Wing } from "./wing";

type G = CanvasRenderingContext2D;
/** Curva de la fachada, de norte a sur, en metros del mapa: los mismos tramos que la huella de `tools/sites.json`. */
const CURVE: [number, number][] = [[-77.5, -838], [-76.5, -834.7], [-76.3, -831.3], [-77, -827.9], [-78.5, -824.8], [-80.4, -822], [-83.8, -816], [-87.2, -804.3], [-87.5, -800.9], [-87.5, -797.6], [-87.2, -794.2], [-87.2, -790.8], [-88.2, -787.6], [-90.2, -784.9], [-92.8, -782.8], [-96, -781.7], [-99.3, -781.5], [-102.6, -782.2], [-105.4, -784], [-107.8, -786.1]];
/** Tramo en el que está la puerta. */
const DOOR = 6;

/** Cartel de fondo claro: la foto a la izquierda y el lema a la derecha. */
const picture = (back: string, line: string, small: string, draw: (g: G, w: number, h: number) => void) => (g: G, w: number, h: number) => {
  fill(back)(g, w, h); draw(g, w, h); words(g, line, w * 0.76, h * 0.46, h * 0.1, INK, TEXT, w * 0.44); words(g, small, w * 0.76, h * 0.58, h * 0.075, INK, TEXT, w * 0.44); italic(g, "MENOS", w * 0.85, h * 0.9, h * 0.1, RED, w * 0.24);
};
const seabass = (g: G, w: number, h: number) => { for (const [y, k, i] of [[0.3, 2.1, 0], [0.55, 1.7, 1], [0.78, 1.9, 2]]) { g.save(); g.translate(w * 0.29, h * y); g.rotate(-0.12 + i * 0.1); g.scale(k, k); fish(g, 0, 0, [7, 5, 2][i], () => 0.2); g.restore(); } };
const wine = (g: G, w: number, h: number) => {
  for (const [x, c, y] of [[0.2, "#24346e", 0.12], [0.34, "#1d4a34", 0.2]] as const) { g.fillStyle = c; g.beginPath(); g.roundRect(w * x - 15, h * (y + 0.28), 30, h, 6); g.fill(); g.fillRect(w * x - 6, h * y, 12, h * 0.34); g.fillStyle = RED; g.fillRect(w * x - 7, h * y, 14, 16); g.fillStyle = "#ece6d4"; g.fillRect(w * x - 15, h * (y + 0.42), 30, 34); }
  g.save(); g.translate(w * 0.13, h * 0.2); g.rotate(1.9); g.fillStyle = "rgba(190,205,212,.9)"; g.beginPath(); g.ellipse(0, 0, 19, 25, 0, 0, 7); g.fill(); g.fillStyle = "#8e1c30"; g.beginPath(); g.ellipse(0, 5, 17, 18, 0, 0, 7); g.fill(); g.restore();
};

/** El otro Menos, en el centro comercial de Condequinto: fruta nada más entrar, cajas ante la salida, autocobro, taquillas y todo lo fresco al fondo. */
export function menos2(v: Venue, walls: Walls) {
  const lamps: [number, number][] = [2.5, 7, 11.5, 16, 20.5].flatMap((x) => [2.2, 6, 10, 13.8].map((z): [number, number] => [x, z])), r = new Room(v, walls, lamps), p = r.prints, Z = v.size[1], H = v.ceiling, { solid } = r;
  const s = stock(r);

  const floor = p.cell(620, 414, (g, w, h) => { fill("#d6d3ca")(g, w, h); for (let x = 0; x < w; x += 20) for (let y = 0; y < h; y += 20) { g.fillStyle = `rgba(80,72,60,${((x * 3 + y * 7) % 13) / 240})`; g.fillRect(x, y, 20, 20); g.strokeStyle = "rgba(110,104,92,.4)"; g.lineWidth = 1; g.strokeRect(x, y, 20, 20); } });
  const band = (g: G, w: number, h: number) => { fill("#f7f6f2")(g, w, h); g.fillStyle = RED; g.fillRect(0, h * 0.06, w, h * 0.12); g.fillStyle = LIME; g.fillRect(0, h * 0.18, w, h * 0.05); };
  const back = p.cell(300, 60, band);
  r.shell(floor, back, back, 0xf1f1ee, 0x2f3437);
  r.panel("+z", 18, 0, 0.33, 12, H, back); r.panel("+x", 0.33, 0, Z / 2, Z, H, back);
  const glow = p.cell(16, 16, fill("#ffffff"));
  for (const z of [1.6, 4.4, 7.2, 10, 12.8]) for (const x of [1, 8.8, 16.6]) { r.box(x, x + 6.6, H - 0.14, H - 0.06, z - 0.1, z + 0.1, 0xd8dad9); p.quad([x, H - 0.145, z - 0.07], [6.6, 0, 0], [0, 0, 0.14], glow, 1); }

  // carros tras el escaparate, bajo el estor gris
  for (let i = 0; i < 6; i++) trolley(5.3 + i * 0.36, 0.75, solid, HOT);
  r.block(5.1, 7.9, 0.4, 1.1); r.box(5.12, 7.88, 1.95, 2.5, 0.2, 0.22, 0x9ba1a3); r.box(5.12, 7.88, 1.91, 1.96, 0.18, 0.24, 0x6d7376);
  for (let i = 0; i < 6; i++) r.box(4.1 - i * 0.004, 4.7 + i * 0.004, i * 0.09, i * 0.09 + 0.2, 0.42, 0.86, i % 2 ? GREEN : HOT); r.block(4.05, 4.75, 0.35, 0.92);
  r.box(0.7, 1.4, 0.5, 1.5, 0.5, 0.56, 0x3a3f42); for (const x of [0.75, 1.35]) r.box(x - 0.02, x + 0.02, 0, 0.5, 0.45, 0.62, 0x3a3f42);
  r.panel("-z", 1.05, 0.55, 0.49, 0.64, 0.9, p.cell(110, 154, (g, w, h) => { fill("#f4f2ea")(g, w, h); g.fillStyle = RED; g.fillRect(0, 0, w, 30); words(g, "SE BUSCA", w / 2, 17, 21, "#fff"); words(g, "cajero", w / 2, 54, 22, INK, TEXT); words(g, "con menos", w / 2, 80, 19, INK, TEXT); words(g, "aspiraciones", w / 2, 103, 17, INK, TEXT); words(g, "(y menos sueldo)", w / 2, 134, 12, RED, TEXT); }));

  // cajas ante la salida: tres, y abierta una
  const load = p.cell(56, 170, belt([LIME, "#e87a22", RED, "#f4f2ea", "#3a7a9a"]));
  [7.9, 10.5, 13.1].forEach((x, i) => till(r, x, 1, HOT, load, p.cell(64, 64, (g, w, h) => { fill(i ? "#8a8f92" : LIME)(g, w, h); words(g, i ? "NI IDEA" : "1", w / 2, h / 2 + 2, i ? 22 : 40, i ? "#fff" : INK, DISPLAY, w - 8); })));
  r.guest(7, 4.7, "-z", 611, true); r.guest(6.95, 5.7, "-z", 617, true); r.guest(7.1, 6.7, "-z", 623, true);
  hang(r, false, 10.5, 2.35, 5.4, 4.6, 0.55, p.cell(440, 54, board("COLA ÚNICA, Y TANTO", RED)));

  // autocobro: cuatro máquinas y trabaja quien compra
  const screen = (text: string, small: string, hue: string) => p.cell(90, 70, (g, w, h) => { fill(hue)(g, w, h); words(g, text, w / 2, h * 0.38, 17, "#fff", DISPLAY, w - 8); words(g, small, w / 2, h * 0.7, 12, "#fff", TEXT, w - 8); });
  const error = screen("OBJETO RARO", "en la zona de bolsas", "#a81c2c"), ready = screen("PASE LOS 12", "y luego espere", "#2c6a4a");
  for (let i = 0; i < 4; i++) {
    const x = 16.2 + i * 1.35; r.box(x - 0.42, x + 0.42, 0, 0.86, 4.2, 4.75, 0xe9ebea); r.box(x - 0.43, x + 0.43, 0.86, 0.9, 4.18, 4.77, DARK); r.box(x - 0.36, x + 0.02, 0.9, 1.5, 4.24, 4.36, 0x3a3f42); r.box(x + 0.1, x + 0.4, 0.9, 0.96, 4.3, 4.7, 0xb4b9bc); r.box(x - 0.43, x + 0.43, 0.2, 0.4, 4.18, 4.2, GREEN); r.box(x - 0.43, x + 0.43, 0.2, 0.4, 4.75, 4.77, GREEN);
    r.panel("+z", x - 0.17, 1.12, 4.365, 0.36, 0.32, i === 2 ? ready : error, 1); solid.tube([x - 0.17, 1.5, 4.3], [x - 0.17, 1.95, 4.3], 0.02, [0x8d9296, 0, 0.4], 5); r.box(x - 0.22, x - 0.12, 1.95, 2.08, 4.25, 4.35, i === 2 ? 0x46b04a : 0xe03a2c);
    r.block(x - 0.45, x + 0.45, 4.15, 4.8);
  }
  hang(r, false, 18.2, 2.35, 4.5, 4.4, 0.55, p.cell(420, 54, board("AUTOCOBRO: TRABAJE USTED", "#5f7d1e", "#fff"))); r.guest(18.95, 5.2, "-z", 631, true); r.guest(16.2, 5.25, "-z", 633, true); r.guest(20.9, 5.6, "-x", 637, true, POLO);

  // taquillas del pedido por internet, espalda con espalda con su puerta de la calle
  r.box(14.9, 21.3, 0, 2.15, 0.34, 0.86, 0xb02131); r.block(14.9, 21.3, 0.3, 0.9, 2.1);
  r.panel("+z", 18.1, 0, 0.87, 6.4, 2.15, p.cell(480, 162, (g, w, h) => {
    fill(RED)(g, w, h); for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) { if (i > 4 && i < 7 && j < 2) continue; g.strokeStyle = "rgba(70,0,8,.7)"; g.lineWidth = 2; g.strokeRect(i * 40 + 2, j * 40 + 3, 36, 36); g.fillStyle = "#f0dcdc"; g.fillRect(i * 40 + 30, j * 40 + 18, 4, 7); words(g, String(i * 4 + j + 1), i * 40 + 13, j * 40 + 12, 9, "#ffd8d8", TEXT); }
    fill("#2a2f33"); g.fillStyle = "#1f3a44"; g.fillRect(204, 8, 72, 70); words(g, "SU PEDIDO", 240, 26, 13, "#fff", TEXT); words(g, "llega ayer", 240, 46, 14, "#c9e86a", TEXT); words(g, "(o mañana)", 240, 64, 11, "#fff", TEXT);
  }));
  r.panel("+z", 18.1, 2.24, 0.345, 6, 0.56, p.cell(480, 45, (g, w, h) => { fill(RED)(g, w, h); words(g, "CLIC & COLLEJA: TODO LO QUE PIDIÓ, MENOS LO IMPORTANTE", w / 2, h / 2 + 1, 20, "#fff", DISPLAY, w - 16); }));

  // fruta en cuanto se entra, lineales, congelados y neveras
  s.tiers(1, 3.2); s.island(3.3, 8.2, 1); s.island(3.3, 11, 0);
  ["Dulces", "Latas", "Vinos", "Casi nada"].forEach((name, i) => s.gondola(9 + i * 2.7, 7.4, 11.7, i + 1, name, i === 3)); s.freezer(20, 7.4, 11.7); s.fridges(-1, 1.2);
  r.guest(2.5, 5.2, "-x", 641, true); r.guest(5, 9.6, "+z", 643, true); r.guest(10.4, 9.8, "-x", 647, true); r.guest(13, 8.6, "+x", 653, true); r.guest(18.5, 10, "-x", 659, true, POLO); r.guest(22.2, 7.6, "+x", 661, true);
  // al fondo: horno, charcutería y pescadería
  s.bakery(0.55); s.deli(8.95); s.boat(17); r.guest(4.4, 14.1, "+z", 673, true);
  trolley(6.2, 13.4, solid, HOT); r.block(6.05, 7.05, 13.1, 13.7);
  for (const x of [7.7, 16.4]) { r.box(x - 0.2, x + 0.2, 0, H, 12.5, 12.9, 0xe9eae7); r.box(x - 0.205, x + 0.205, 0.9, 1.5, 12.495, 12.905, HOT); r.mass(x - 0.22, x + 0.22, 12.48, 12.92); }

  // ---- fachada
  const out = r.outside, TOP = v.top, L = 12.18, WHITE = 0xfffffb, plate = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: number) => r.box(x0, x1, y0, y1, z0, z1, c, out);
  const wings = CURVE.slice(1).map((b, i) => {
    const o = toLocal(v, ...CURVE[i]), e = toLocal(v, ...b), len = Math.hypot(e[0] - o[0], e[1] - o[1]), d: [number, number] = [(e[0] - o[0]) / len, (e[1] - o[1]) / len];
    return { len, w: new Wing(r, o, d, [d[1], -d[0]]) };
  });
  // blanca, con las jambas y los dinteles de los huecos en verde lima
  plate(0, L, v.sign[0], TOP, -0.03, 0.01, WHITE);
  for (const [a, b] of v.fronts[0].piers) if (a < L) plate(a, Math.min(b, L), -0.6, v.sign[0], -0.03, 0.01, WHITE);
  for (const [a, b] of [[0.97, 4.2], [5.1, 7.9], [8.8, 11.4]]) { for (const x of [a, b]) plate(x - 0.05, x + 0.05, -0.4, v.sign[0], -0.05, 0.2, GREEN); plate(a, b, v.sign[0] - 0.06, v.sign[0] + 0.03, -0.05, 0.2, GREEN); }
  plate(-0.02, L, TOP - 0.06, TOP + 0.03, -0.1, 0.02, GREEN);
  const { letters, badge, offer } = signage(r);
  letters(0, 3.7, v.sign[0] + 0.24, 0.72); badge(4.62, v.sign[0] + 0.62, 0.5);
  r.poster(0, 1.4, 0.75, 0.6, 0.84, offer("¡OFERTA!", "3 x 4", "paga cuatro")); r.poster(0, 3.85, 0.8, 0.55, 0.77, offer("MENOS", "-1%", "de rebaja")); r.poster(0, 5.75, 0.55, 0.9, 1.26, offer("¡HOY SÍ!", "9,99", "ayer 9,98")); r.poster(0, 7.2, 0.6, 0.8, 1.12, offer("2ª UNIDAD", "+50%", "por ansioso"));
  r.poster(0, 9.05, 1, 0.36, 0.5, p.cell(70, 96, (g, w, h) => { fill("#f4f4f1")(g, w, h); words(g, "SOLO", w / 2, 26, 18, INK); words(g, "SALIDA", w / 2, 50, 18, RED); words(g, "(o no)", w / 2, 76, 13, INK, TEXT); }));
  r.panel("-z", 10.1, v.sign[0] + 0.5, -0.045, 2.2, 0.26, p.cell(280, 33, (g, w, h) => { words(g, "supermercados", w * 0.3, h / 2, 25, "#7f857c", TEXT); italic(g, "MENOS", w * 0.78, h / 2 + 1, 23, "#7f857c", w * 0.36); }), 0.97);

  // los locales vecinos: la recogida, en rojo, hacia el sur
  const click = p.cell(420, 78, (g, w, h) => { g.clearRect(0, 0, w, h); words(g, "Clic & Colleja", w / 2, h / 2 + 2, 54, "#fff", TEXT, w - 12); });
  for (const i of [DOOR + 1, DOOR + 2]) {
    const { w, len } = wings[i]; w.slab(0, len, -0.6, TOP, 0.05, HOT); w.slab(0, len, TOP - 0.02, TOP + 0.03, 0.1, GREEN); w.slab(0, len, v.sign[0] + 0.02, v.sign[0] + 0.05, 0.07, 0xf0c4c8);
    if (i === DOOR + 1) w.panel(len / 2, v.sign[0] + 0.25, 3, 0.62, click, 0.07);
    w.panel(len / 2, 0.02, 2.5, 2.35, i === DOOR + 1 ? p.cell(210, 197, (g, W, h) => { fill("#2c3236")(g, W, h); for (const x of [6, W / 2 + 3]) { g.fillStyle = "#46565e"; g.fillRect(x, 8, W / 2 - 9, h - 40); } g.fillStyle = "#878d90"; g.fillRect(0, h - 32, W, 32); fill("#f3f1ea"); g.fillStyle = "#f3f1ea"; g.fillRect(20, 40, 62, 84); words(g, "LLAME", 51, 62, 17, RED); words(g, "Y ESPERE", 51, 82, 13, INK, TEXT); words(g, "sentado", 51, 102, 13, INK, TEXT); })
      : p.cell(210, 197, (g, W, h) => { fill(RED)(g, W, h); words(g, "Recoge aquí", W / 2, 46, 30, "#fff", TEXT); words(g, "tu compra online", W / 2, 80, 25, "#fff", TEXT, W - 16); words(g, "menos lo que falte", W / 2, 122, 19, "#ffd9dc", TEXT); italic(g, "MENOS", W / 2, 166, 34, "#fff"); }), 0.06, 0.97);
  }
  // y hacia el norte, ladrillo con cuatro carteles grandes y la segunda marca
  const poster = [still(311, "#f3f2ee", "Frutas y verduras de temporada", "(de alguna temporada)", fruit), picture("#f0f2f3", "Pescados y mariscos", "han viajado más que usted", seabass), picture("#f3f1ed", "Vinos para entendidos", "y para los menos", wine),
    (g: G, w: number, h: number) => { fill(RED)(g, w, h); words(g, "Clic &", w / 2, h * 0.2, 46, "#fff", TEXT); words(g, "Colleja", w / 2, h * 0.4, 46, "#fff", TEXT); g.strokeStyle = "#fff"; g.lineWidth = 6; g.beginPath(); g.moveTo(w * 0.24, h * 0.62); g.lineTo(w * 0.08, h * 0.62); g.moveTo(w * 0.14, h * 0.55); g.lineTo(w * 0.08, h * 0.62); g.lineTo(w * 0.14, h * 0.69); g.stroke(); words(g, "la puerta es", w * 0.62, h * 0.59, 26, "#fff", TEXT); words(g, "la de allí", w * 0.62, h * 0.71, 26, "#fff", TEXT); words(g, "supermercadosmenos.no", w / 2, h * 0.9, 17, "#ffd9dc", TEXT); }].map((f) => p.cell(280, 208, f));
  const BRICK = 0xb8694a, PIER = 0xa95c40;
  for (let i = 0; i < DOOR; i++) { const { w, len } = wings[i]; w.slab(0, len, -0.9, TOP, 0.04, BRICK); w.slab(0, len, v.sign[0] + 0.06, v.sign[0] + 0.72, 0.09, WHITE); w.slab(0, len, v.sign[0] + 0.02, v.sign[0] + 0.07, 0.12, GREEN); }
  [[5, 5.05, 0], [5, 1.65, 1], [4, 1.7, 2], [3, 1.72, 3]].forEach(([i, at, k]) => { const { w } = wings[i]; for (const e of [-1.5, 1.5]) w.slab(at + e - 0.07, at + e + 0.07, -0.9, v.sign[0], 0.16, GREEN); w.panel(at, 0.12, 2.86, 2.32, poster[k], 0.06, 0.97); });
  for (const i of [3, 4, 5]) wings[i].w.slab(-0.2, 0.2, -0.9, v.sign[0], 0.1, PIER);
  wings[3].w.panel(1.75, v.sign[0] + 0.08, 2.9, 0.62, p.cell(330, 70, brand("#f2f1ec", "")), 0.12);
  for (const i of [1, 2]) { const { w, len } = wings[i]; w.panel(len / 2, 0.02, 2.4, 2.38, p.cell(200, 198, (g, W, h) => { fill("#33383c")(g, W, h); for (let y = 6; y < h; y += 9) { g.fillStyle = "#8f9599"; g.fillRect(6, y, W - 12, 7); } }), 0.06, 0.97); }
  // academia de inglés del piso de arriba
  wings[5].w.panel(1.9, TOP + 0.3, 3, 1.28, p.cell(230, 98, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = "#2f74c8"; g.beginPath(); g.moveTo(8, 40); g.lineTo(38, 16); g.lineTo(62, 30); g.lineTo(58, 76); g.lineTo(30, 82); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.arc(40, 44, 7, 0, 7); g.fill(); ["#2f74c8", "#d8402e", "#f0a42a"].forEach((c, i) => words(g, "ezo"[i], 92 + i * 44, 44, 78, c, DISPLAY)); words(g, "INGLÉS CON ACENTO", 142, 86, 17, "#22262a", DISPLAY, 160); }), 0.1);

  // montantes de acero de toda la curva, que asoman sobre el pretil y llevan los cables de la baranda
  const EDGE = 8.53, STEP = 1.7, FIN = 0x45443f; let last: V3[] | null = null;
  wings.forEach(({ w, len }, i) => {
    const n = Math.round(len / STEP);
    for (let k = i ? 1 : 0; k <= n; k++) {
      const at = (len * k) / n, wires = [0.35, 0.58, 0.81, 1.04, 1.27].map((h): V3 => { const [x, z] = w.at(at, 0.1 + h * 0.18); return [x, EDGE + h, z]; }), [x, z] = w.at(at, 0.09), foot: V3 = [x, EDGE - 0.35, z];
      w.slab(at - 0.02, at + 0.02, TOP, EDGE, 0.1, FIN); out.tube(foot, [wires[4][0], EDGE + 1.32, wires[4][2]], 0.05, [FIN, 0, 0.2], 4, 0.012);
      if (last) for (let j = 0; j < 5; j++) out.tube(last[j], wires[j], 0.009, [0x9a9c98, 0, 0.4], 3);
      last = wires;
    }
  });

  // ---- acera: buzón, ropa usada, bolardos y el murete de la rampa con su barandilla
  const ground = (x: number, z: number, y: number) => { const [a, b] = toLocal(v, x, z); return [a, y - v.level, b] as V3; };
  { const [x, y, z] = ground(-76.4, -809.6, 28.95); plate(x - 0.36, x + 0.36, y - 0.2, y + 0.22, z - 0.3, z + 0.3, 0x24499a); plate(x - 0.3, x + 0.3, y + 0.22, y + 1.62, z - 0.25, z + 0.25, 0x2c57b0); plate(x - 0.34, x + 0.34, y + 1.62, y + 1.7, z - 0.29, z + 0.29, 0x24499a); r.block(x - 0.36, x + 0.36, z - 0.3, z + 0.3);
    const post = p.cell(90, 60, (g, w, h) => { fill("#2c57b0")(g, w, h); words(g, "CORRÍOS", w / 2, 22, 19, "#f5d13a", TEXT); words(g, "llegará, o no", w / 2, 43, 11, "#fff", TEXT); }); r.panel("-z", x, y + 1.1, z - 0.26, 0.56, 0.38, post, 0.97); r.panel("+z", x, y + 1.1, z + 0.26, 0.56, 0.38, post, 0.97); }
  { const [x, y, z] = ground(-72.9, -818.2, 28.9); plate(x - 0.62, x + 0.62, y - 0.2, y + 0.75, z - 0.55, z + 0.55, 0xd86a34); plate(x - 0.62, x + 0.62, y + 0.75, y + 1.75, z - 0.55, z + 0.55, 0x3f9a45); out.box(1.3, 0.16, 1.16, x, y + 1.83, z, [0x4fb055, 0, 0.1], 0, 0.8); r.block(x - 0.64, x + 0.64, z - 0.58, z + 0.58, 1.8);
    const cloth = p.cell(110, 90, (g, w, h) => { fill("#3f9a45")(g, w, h); g.fillStyle = "#1d2a1e"; g.fillRect(12, 8, w - 24, 26); words(g, "Ropa", w / 2, 50, 20, "#fff", TEXT); words(g, "muy usada", w / 2, 72, 17, "#fff", TEXT); }); r.panel("-z", x, y + 0.8, z - 0.56, 1.1, 0.9, cloth, 0.97); r.panel("+z", x, y + 0.8, z + 0.56, 1.1, 0.9, cloth, 0.97); }
  for (const at of [0.8, 2.6, 4.4, 6.2]) { const [x, z] = wings[5].w.at(at, 1.1); out.tube([x, -0.35, z], [x, 0.62, z], 0.045, [0x3c4448, 0, 0.3], 7); }
  const ramp = ([[-71.2, -818.8, 28.88], [-69.2, -822.5, 28.82], [-68.6, -828, 28.72], [-69.6, -834.5, 28.63]] as const).map(([x, z, y]) => ({ x, z, at: ground(x, z, y) }));
  for (let i = 1; i < ramp.length; i++) {
    const { at: a, ...A } = ramp[i - 1], { at: b, ...B } = ramp[i], n = Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 1.9), d = Math.hypot(b[0] - a[0], b[2] - a[2]), spin: [number, number] = [(b[0] - a[0]) / d, (b[2] - a[2]) / d], w = new Wing(r, [a[0], a[2]], spin, [spin[1], -spin[0]]);
    const y = Math.min(a[1], b[1]); w.slab(-0.06, d + 0.06, y - 0.4, y + 0.42, 0.24, 0xe4e1d8);
    for (let k = 0; k <= n; k++) { const s0 = (d * k) / n, [x, z] = w.at(s0, 0.12); out.tube([x, y + 0.4, z], [x, y + 1.2, z], 0.028, [0x2b3033, 0, 0.3], 6); if (k < n) { const m = w.at(s0 + 0.12, 0.12), e = w.at(s0 + d / n - 0.12, 0.12); for (const h of [0.55, 1.12]) out.tube([m[0], y + h, m[1]], [e[0], y + h, e[1]], 0.022, [0x2b3033, 0, 0.3], 5); w.slab(s0 + 0.14, s0 + d / n - 0.14, y + 0.6, y + 0.94, 0.13, 0x33393d); } }
    walls.add(A.x, A.z, B.x, B.z, v.level + y - 0.5, v.level + y + 1.1, v.level + y + 1.1);
  }
  return { r, shirt: HOT };
}
