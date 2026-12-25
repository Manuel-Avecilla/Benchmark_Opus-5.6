import type { V3 } from "../actors/shape";
import type { Walls } from "./collision";
import { Room } from "./interiors";
import { belt, board, hang, till, trolley } from "./market";
import { brand, DARK, fish, fruit, GREEN, HOT, INK, italic, LEAF, LIME, POLO, RED, signage, still, stock, WOOD } from "./menosKit";
import { DISPLAY, fill, TEXT, words } from "./prints";
import { toWorld, type Venue } from "./venues";

type G = CanvasRenderingContext2D;
const CREAM = "#f6f4ea";

/** Menos: carros en el escaparate, cajas junto a la fachada ciega, fruta a la izquierda, lineales (alguno, vacío), neveras y, al fondo, horno, charcutería y pescadería. */
export function menos(v: Venue, walls: Walls) {
  const lamps: [number, number][] = [2.5, 7, 11.5, 16, 20.5, 25].flatMap((x) => [2.4, 6.4, 10.4, 14.6].map((z): [number, number] => [x, z])), r = new Room(v, walls, lamps), p = r.prints, [X, Z] = v.size, H = v.ceiling, { solid } = r;
  const s = stock(r);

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
  s.tiers(-1, 2.6); s.island(22, 6.4, 0); s.island(22, 9.4, 1);

  // lineales y congelados
  ["Desayuno", "Conservas", "Bebidas", "Limpieza", "Menos surtido"].forEach((name, i) => s.gondola(3.6 + i * 2.8, 7.4, 12.4, i, name, i === 4)); s.freezer(19, 7.4, 12.4);
  r.guest(5, 9.4, "-x", 531, true); r.guest(10.6, 11, "+x", 537, true); r.guest(16.2, 9.6, "-x", 541, true); r.guest(7.9, 8.4, "+x", 547, true, POLO);

  // neveras en el costado y, al fondo, horno, charcutería y pescadería
  s.fridges(1, 1); s.bakery(1.2); s.deli(11); s.boat(20.4);
  r.guest(1.9, 6.2, "-x", 551, true); r.guest(20.9, 8, "+x", 583, true); r.guest(26, 5.2, "+x", 587, true); r.guest(21.2, 3.4, "-z", 593, true);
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

  // rótulos de bulto
  const { letters, badge, offer } = signage(r);
  letters(0, 24.1, 4, 0.78); letters(1, 1.55, 4.42, 0.66);
  badge(25.15, 4.42, 0.68);
  r.panel("-z", 18, 3.86, -0.035, 2.9, 0.33, p.cell(330, 37, (g, w, h) => { words(g, "supermercados", w * 0.27, h / 2, 26, "#fff", TEXT); italic(g, "MENOS", w * 0.67, h / 2 + 1, 23, "#fff", w * 0.28); words(g, ".com", w * 0.92, h / 2, 26, "#fff", TEXT); }), 0.97);
  r.panel("-x", -0.035, 3.62, 3.1, 2.7, 0.56, p.cell(270, 56, (g, _w, h) => { g.fillStyle = "#fff"; g.beginPath(); for (const [a, b] of [[14, 28], [44, 4], [44, 20], [92, 20], [92, 36], [44, 36], [44, 52]]) g.lineTo(a, b); g.fill(); words(g, "Entrada", 178, h / 2 + 1, 36, "#fff", TEXT); }), 0.97);
  // las dos fotos grandes, el cartel del reparto y los de los cristales
  const framed = (k: 0 | 1, s: number, y: number, w: number, h: number, cell: number[]) => { if (k) plate(-0.07, 0, y - 0.05, y + h + 0.05, s - w / 2 - 0.05, s + w / 2 + 0.05, 0x4a4f45); else plate(s - w / 2 - 0.05, s + w / 2 + 0.05, y - 0.05, y + h + 0.05, -0.07, 0, 0x4a4f45); r.panel(k ? "-x" : "-z", k ? -0.075 : s, y, k ? s : -0.075, w, h, cell, 0.97); };
  framed(1, 3.1, 1.25, 3.3, 2.2, p.cell(330, 220, still(301, "#ecebe6", "Fruta y verdura de temporada", "(la que haya)", fruit)));
  framed(0, 4.7, 1.2, 3.6, 2.2, p.cell(340, 208, still(307, "#1f2f2a", "Pescado y marisco del día", "menos los lunes", fish)));
  r.panel("-z", 12.6, 0.55, -0.045, 1.7, 2.9, p.cell(150, 256, (g, w, h) => { fill("#eeeee9")(g, w, h); words(g, "Te llevamos la", w / 2, 26, 19, "#7a7f82", TEXT); words(g, "compra a casa", w / 2, 48, 19, "#7a7f82", TEXT); words(g, "gratis*", w / 2, 73, 24, RED, TEXT);
    g.strokeStyle = "#f0c52a"; g.lineWidth = 5; g.beginPath(); g.roundRect(20, 104, 72, 54, 6); g.stroke(); g.beginPath(); g.moveTo(92, 118); g.lineTo(114, 118); g.lineTo(130, 138); g.lineTo(130, 158); g.lineTo(92, 158); g.stroke(); for (const x of [42, 110]) { g.fillStyle = "#eeeee9"; g.beginPath(); g.arc(x, 160, 10, 0, 7); g.fill(); g.stroke(); } italic(g, "MENOS", 55, 131, 20, RED); words(g, "*menos el reparto", w / 2, 196, 16, "#7a7f82", TEXT); words(g, "teléfono: comunica", w / 2, 226, 16, INK, TEXT); }), 0.97);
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
