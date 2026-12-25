import { DISPLAY, fill, TEXT, words } from "./prints";
import { Room } from "./interiors";
import type { Walls } from "./collision";
import type { Venue } from "./venues";

type G = CanvasRenderingContext2D;
const GREEN = "#1d7a4c";
const seeded = (seed: number) => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

/** La berenjena de la casa, con bigote, dentro de un carrito. */
function mascot(g: G, x: number, y: number, r: number) {
  const c = (dx: number, dy: number, k: number, color: string) => { g.fillStyle = color; g.beginPath(); g.arc(x + dx * r, y + dy * r, k * r, 0, 7); g.fill(); };
  c(0, 0, 1, GREEN); c(0, 0, 0.9, "#fdf6e3");
  c(-0.38, -0.02, 0.2, "#d8432e"); c(0.4, -0.02, 0.2, "#f0a02c");
  g.fillStyle = "#5b2d78"; g.beginPath(); g.ellipse(x, y - r * 0.16, r * 0.26, r * 0.44, 0, 0, 7); g.fill();
  g.fillStyle = "#3f9a4a"; g.beginPath(); g.moveTo(x - r * 0.24, y - r * 0.46); g.lineTo(x, y - r * 0.8); g.lineTo(x + r * 0.24, y - r * 0.46); g.lineTo(x, y - r * 0.55); g.fill();
  for (const s of [-1, 1]) { c(s * 0.1, -0.28, 0.065, "#fff"); c(s * 0.1, -0.27, 0.032, "#111"); g.fillStyle = "#17120f"; g.beginPath(); g.ellipse(x + s * r * 0.1, y - r * 0.12, r * 0.12, r * 0.045, s * 0.35, 0, 7); g.fill(); }
  g.fillStyle = "#e06f28"; g.beginPath(); g.moveTo(x - r * 0.6, y + r * 0.05); g.lineTo(x + r * 0.6, y + r * 0.05); g.lineTo(x + r * 0.46, y + r * 0.5); g.lineTo(x - r * 0.46, y + r * 0.5); g.fill();
  g.strokeStyle = "#a84a14"; g.lineWidth = r * 0.03; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(x + i * r * 0.2, y + r * 0.05); g.lineTo(x + i * r * 0.17, y + r * 0.5); g.stroke(); }
  c(-0.28, 0.64, 0.09, "#33302d"); c(0.28, 0.64, 0.09, "#33302d");
}

/** Cuatro baldas llenas. `kind`: botellas, cajas, latas o bolsas; en cada tramo, un producto repetido. */
const goods = (seed: number, kinds: string[], hues: string[], back = "#26282b") => (g: G, w: number, h: number) => {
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
/** Caja verde de fruta, vista desde arriba. */
const crate = (seed: number, color: string, light: string, size: number, shape: "round" | "long" = "round") => (g: G, w: number, h: number) => {
  const rnd = seeded(seed); fill("#0f5a35")(g, w, h); g.fillStyle = "#0a3a22"; g.fillRect(6, 6, w - 12, h - 12);
  g.save(); g.beginPath(); g.rect(6, 6, w - 12, h - 12); g.clip();
  for (let y = h - 4; y > 0; y -= size * 0.8) for (let x = rnd() * size; x < w; x += size * (shape === "long" ? 1.9 : 1)) {
    g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.ellipse(x + 1.5, y + 2, size * (shape === "long" ? 1.05 : 0.6), size * 0.58, 0, 0, 7); g.fill();
    g.fillStyle = color; g.beginPath(); g.ellipse(x, y, size * (shape === "long" ? 1 : 0.56), size * (shape === "long" ? 0.42 : 0.54), rnd() * 0.5 - 0.25, 0, 7); g.fill();
    g.fillStyle = light; g.beginPath(); g.ellipse(x - size * 0.16, y - size * 0.16, size * 0.2, size * 0.14, 0, 0, 7); g.fill();
  }
  g.restore();
};
/** Bandejas de carne o charcutería. */
const trays = (seed: number, hues: string[]) => (g: G, w: number, h: number) => {
  const rnd = seeded(seed); fill("#c98db4")(g, w, h);
  for (let j = 0; j < 5; j++) { for (let x = 3; x < w - 26; x += 29) { const y = (j + 1) * (h / 5) - 7; g.fillStyle = "#f7ecf2"; g.fillRect(x, y - 17, 26, 17); g.fillStyle = hues[Math.floor(rnd() * hues.length)]; g.beginPath(); g.roundRect(x + 3, y - 14, 20, 11, 4); g.fill(); g.fillStyle = "rgba(255,255,255,.5)"; g.fillRect(x + 6, y - 11, 9, 2); g.fillStyle = "#fff"; g.fillRect(x + 16, y - 16, 8, 6); } g.fillStyle = "#3c3540"; g.fillRect(0, (j + 1) * (h / 5) - 6, w, 5); g.fillStyle = "#ffe9f8"; g.fillRect(0, j * (h / 5) + 1, w, 2); }
};
const board = (text: string, back: string, ink = "#fff", small = "") => (g: G, w: number, h: number) => { fill(back)(g, w, h); g.strokeStyle = ink; g.lineWidth = 2; g.strokeRect(5, 5, w - 10, h - 10); words(g, text, w / 2, h * (small ? 0.4 : 0.53), h * 0.38, ink, DISPLAY, w - 24); if (small) words(g, small, w / 2, h * 0.75, h * 0.24, ink, TEXT, w - 24); };

/** Mercao: fruta a la entrada, cajas a un lado, arcón de congelados, lineales y, al fondo, carnicería, charcutería y pescadería. */
export function mercao(v: Venue, walls: Walls) {
  const lamps: [number, number][] = [3, 8, 13, 18, 23, 28].flatMap((x) => [2.6, 6.2, 9.8, 13.6].map((z): [number, number] => [x, z])), r = new Room(v, walls, lamps), p = r.prints, [, Z] = v.size, { solid } = r;
  const STAFF = { top: 0x2a6f9a, legs: 0x26262a, extra: 0x1d7a4c, parts: 1 << 1 };
  const STEEL = 0xb9bdbf, DARK = 0x2a2c30, WHITE = 0xf1f0ec, BOX = 0x117a45;

  const floor = p.cell(1240, 620, (g, w, h) => { fill("#ddd5c6")(g, w, h); for (let x = 0; x < w; x += 23.25) for (let y = 0; y < h; y += 23.25) { g.fillStyle = `rgba(120,96,60,${((x * 7 + y * 13) % 17) / 260})`; g.fillRect(x, y, 23.25, 23.25); g.strokeStyle = "rgba(120,110,95,.5)"; g.lineWidth = 1; g.strokeRect(x, y, 23.25, 23.25); } });
  const back = p.cell(620, 76, (g, w, h) => { fill("#eeece6")(g, w, h); g.fillStyle = "#177a74"; g.fillRect(w * 0.22, 0, w * 0.78, h * 0.42); }), side = p.cell(320, 78, (g, w, h) => { fill("#f0883a")(g, w, h); g.fillStyle = "#1d5f8f"; g.fillRect(0, 0, w * 0.48, h); g.fillStyle = "rgba(255,255,255,.14)"; for (let x = 0; x < w * 0.48; x += 8) g.fillRect(x, 0, 1, h); for (let y = 0; y < h; y += 8) g.fillRect(0, y, w * 0.48, 1); });
  r.shell(floor, back, side, 0xeeece6, 0x2b2c2f);
  // techo: tubos fluorescentes en línea, rejillas y juntas
  const glow = p.cell(16, 16, fill("#ffffff"));
  for (const z of [2.6, 6.2, 9.8, 13.6]) for (const x of [2, 8.2, 14.4, 20.6, 26.4]) { r.box(x, x + 5, 3.42, 3.5, z - 0.12, z + 0.12, 0xdcdcd8); p.quad([x, 3.415, z - 0.09], [5, 0, 0], [0, 0, 0.18], glow, 1); for (const q of [x + 0.5, x + 4.5]) solid.tube([q, 3.5, z], [q, 3.9, z], 0.008, [0x777777, 0, 0], 4); }
  for (const [x, z] of [[6, 4.4], [13, 12], [19, 4.4], [25, 8]]) { r.box(x - 0.3, x + 0.3, 3.87, 3.9, z - 0.3, z + 0.3, 0x9a9c9c); }
  /** Cartel colgado que se lee por los dos lados. */
  const hang = (axisX: boolean, x: number, y: number, z: number, w: number, h: number, cell: number[], light?: number) => {
    for (const to of axisX ? (["-x", "+x"] as const) : (["-z", "+z"] as const)) r.panel(to, x + (axisX ? (to === "+x" ? 0.02 : -0.02) : 0), y, z + (axisX ? 0 : to === "+z" ? 0.02 : -0.02), w, h, cell, light);
    for (const s of [-1, 1]) { const [a, b] = axisX ? [x, z + s * w * 0.42] : [x + s * w * 0.42, z]; solid.tube([a, y + h, b], [a, 3.9, b], 0.007, [0x444444, 0, 0], 4); }
  };

  // frutería: lamas verdes y naranjas, y cajas escalonadas a los dos lados del pasillo
  const slat = p.cell(200, 24, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, "#4b7a26"); q.addColorStop(1, "#d8582a"); g.fillStyle = q; g.fillRect(0, 0, w, h); });
  for (let x = 6.8; x < 14; x += 0.95) for (const [a, w] of [[2.7, 3.6], [6.8, 3.6]]) for (const to of ["-x", "+x"] as const) r.panel(to, x + (to === "+x" ? 0.01 : -0.01), 2.98, a, w, 0.4, slat);
  const fruit = [crate(3, "#d2331f", "#f08a70", 15), crate(5, "#ee8420", "#ffc07a", 16), crate(7, "#f2ce2e", "#fff3a0", 14), crate(9, "#4f9a34", "#a8d890", 14, "long"), crate(11, "#4a2560", "#9a70b8", 13, "long"), crate(13, "#e8a060", "#ffd9b0", 15), crate(15, "#b98a54", "#e0c090", 14), crate(17, "#8fbf3a", "#d8f0a0", 15)].map((d) => p.cell(110, 74, d));
  const mural = p.cell(220, 104, (g, w, h) => { fill("#f6f4ee")(g, w, h); const rnd = seeded(21); for (let i = 0; i < 44; i++) { const c = [["#d2331f", "#f08a70"], ["#4f9a34", "#a8d890"], ["#ee8420", "#ffc07a"], ["#4a2560", "#9a70b8"], ["#f2ce2e", "#fff3a0"]][i % 5], x = rnd() * w, y = h * (0.45 + rnd() * 0.6), s = 10 + rnd() * 12; g.fillStyle = c[0]; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); g.fillStyle = c[1]; g.beginPath(); g.arc(x - s * 0.3, y - s * 0.35, s * 0.22, 0, 7); g.fill(); } });
  const price = ["1,95", "0,89", "2,35", "1,49"].map((n) => p.cell(48, 52, (g, w, h) => { fill("#17171a")(g, w, h); g.fillStyle = "#f7d21c"; g.fillRect(3, 3, w - 6, 13); words(g, n, w / 2, 35, 20, "#fff"); }));
  const stand = (x0: number, n: number, zBack: number, s: 1 | -1) => {
    const W = 1.15, x1 = x0 + n * W, at = (f: number) => zBack + s * f, box = (y0: number, y1: number, a: number, b: number, c: number) => r.box(x0, x1, y0, y1, Math.min(at(a), at(b)), Math.max(at(a), at(b)), c);
    box(0, 0.72, 0, 1.38, 0x2f3230); box(0.72, 1.05, 0, 0.92, 0x2f3230); box(1.05, 1.38, 0, 0.46, 0x2f3230); box(1.38, 1.95, 0, 0.06, 0x1c3a2a); box(1.95, 2.14, 0, 0.3, 0xb8683a);
    for (let i = 0; i < n; i++) {
      const x = x0 + (i + 0.5) * W; r.panel(s > 0 ? "+z" : "-z", x, 0.06, at(1.385), W - 0.06, 0.62, mural);
      for (let t = 0; t < 3; t++) for (const h of [0, 1]) {
        const a = x0 + (i + h / 2) * W + 0.02, w = W / 2 - 0.04, y = 0.76 + t * 0.33, near = at(1.36 - t * 0.46), far = at(0.94 - t * 0.46), c = fruit[(i * 3 + t * 2 + (s > 0 ? h * (t % 2) : 4 + h)) % 8];
        // la caja se inclina hacia quien compra
        if (s > 0) p.quad([a, y, near], [w, 0, 0], [0, 0.2, far - near], c); else p.quad([a + w, y, near], [-w, 0, 0], [0, 0.2, far - near], c);
        r.box(a, a + w, y - 0.08, y + 0.035, Math.min(near, near + s * 0.025), Math.max(near, near + s * 0.025), BOX);
      }
      for (const h of [0.25, 0.75]) r.panel(s > 0 ? "+z" : "-z", x0 + (i + h) * W, 1.64, at(0.08), 0.24, 0.26, price[(i + (h > 0.5 ? 2 : 0)) % 4], 1);
    }
    r.mass(x0, x1, Math.min(at(0), at(1.4)), Math.max(at(0), at(1.4)));
  };
  stand(6.6, 6, 0.42, 1); stand(6.6, 6, 9.4, -1);
  const offer = (name: string, n: string, unit = "€/kg") => p.cell(150, 100, (g, w, h) => { fill("#f7d21c")(g, w, h); words(g, name, w / 2, 20, 23, "#1a1a1a", DISPLAY, w - 12); words(g, n, w * 0.42, 62, 40, "#1a1a1a"); words(g, unit, w * 0.83, 70, 19, "#1a1a1a", TEXT); });
  // sandías y plátanos en medio
  r.box(9.2, 11, 0, 0.62, 4.2, 5.3, 0x2f7d3f); r.box(9.26, 10.94, 0.62, 0.64, 4.26, 5.24, 0x1d4a28); r.block(9.2, 11, 4.2, 5.3);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) solid.blob(0.16, 0.14, 0.15, 9.42 + i * 0.27, 0.72, 4.45 + j * 0.31, [(i + j) % 3 ? 0x2f6b2c : 0x74a83c, 0, 0.3]);
  for (let i = 0; i < 4; i++) solid.blob(0.16, 0.14, 0.15, 9.65 + i * 0.28, 0.92, 4.75, [0x2f6b2c, 0, 0.3]);
  hang(true, 10.1, 2.05, 4.75, 1.05, 0.7, offer("SANDÍA", "0,65"));
  solid.tube([13.1, 0, 4.7], [13.1, 1.7, 4.7], 0.03, [STEEL, 0, 0.4], 6); r.block(12.8, 13.4, 4.4, 5);
  for (const y of [0.45, 0.8, 1.15, 1.5]) { solid.tube([13.1, y, 4.7], [13.1, y + 0.02, 4.7], 0.32, [0x3a3d40, 0, 0], 14); for (let k = 0; k < 9; k++) { const a = k * 0.7; solid.tube([13.1 + Math.cos(a) * 0.12, y + 0.14, 4.7 + Math.sin(a) * 0.12], [13.1 + Math.cos(a) * 0.29, y + 0.05, 4.7 + Math.sin(a) * 0.29], 0.026, [0xf0cb2a, 0, 0.1], 5); } }

  // carros encajados junto al escaparate y cestas
  const cart = (x: number, z: number) => {
    const c = 0x9aa0a4; for (const y of [0.55, 0.78, 1]) for (const s of [-0.26, 0.26]) solid.tube([x, y, z + s], [x + 0.82, y, z + s * 0.85], 0.012, [c, 0, 0.5], 4);
    for (const d of [0, 0.27, 0.55, 0.82]) { for (const s of [-0.26, 0.26]) solid.tube([x + d, 0.52, z + s], [x + d, 1, z + s], 0.01, [c, 0, 0.5], 4); solid.tube([x + d, 0.52, z - 0.26], [x + d, 0.52, z + 0.26], 0.01, [c, 0, 0.5], 4); }
    solid.tube([x - 0.1, 1.05, z - 0.27], [x - 0.1, 1.05, z + 0.27], 0.022, [0x1d7a4c, 0, 0.2], 6); for (const s of [-0.24, 0.24]) { solid.tube([x - 0.1, 1.05, z + s], [x + 0.1, 0.2, z + s], 0.013, [c, 0, 0.5], 4); solid.tube([x + 0.1, 0.2, z + s], [x + 0.75, 0.2, z + s * 0.8], 0.013, [c, 0, 0.5], 4); for (const d of [0.12, 0.72]) solid.blob(0.05, 0.06, 0.025, x + d, 0.07, z + s * 0.9, [0x222222, 0, 0]); }
  };
  for (const z of [0.75, 1.5]) { for (let i = 0; i < 5; i++) cart(1.6 + i * 0.34, z); r.block(1.45, 3.85, z - 0.32, z + 0.32); }
  for (let i = 0; i < 6; i++) r.box(4.6, 5.05, i * 0.1, 0.09 + i * 0.1, 0.8, 1.35, i % 2 ? 0x18824d : 0x116a3d); r.block(4.6, 5.05, 0.8, 1.35);

  // cajas: cinta, lector y pantalla
  const belt = p.cell(120, 40, (g, w, h) => { fill("#1f2022")(g, w, h); goods(41, ["box", "can", "bag"], ["#d2331f", "#f2ce2e", "#2a72b8", "#f6f4ee"], "#1f2022")(g, w * 0.7, h * 0.95); });
  for (const [i, z] of [10.4, 12.4, 14.5].entries()) {
    r.box(3.2, 5.7, 0, 0.82, z - 0.32, z + 0.32, 0x4b4f52); r.box(3.15, 5.75, 0.82, 0.87, z - 0.35, z + 0.35, STEEL); p.quad([3.35, 0.876, z + 0.24], [1.35, 0, 0], [0, 0, -0.48], belt); r.box(3.2, 5.7, 0.1, 0.5, z + 0.32, z + 0.33, 0x1d7a4c); r.box(3.19, 3.2, 0.1, 0.5, z - 0.3, z + 0.3, 0x1d7a4c);
    r.box(4.85, 4.95, 0.87, 1.2, z - 0.05, z + 0.05, DARK); r.box(4.72, 5.08, 1.15, 1.42, z - 0.1, z - 0.06, 0x17181a); r.box(5.2, 5.4, 0.87, 0.98, z + 0.12, z + 0.26, DARK);
    solid.tube([5.6, 0.87, z], [5.6, 2.15, z], 0.02, [STEEL, 0, 0.4], 6); hang(true, 5.6, 2.1, z, 0.42, 0.42, p.cell(64, 64, (g, w, h) => { fill(i ? "#8a8f92" : GREEN)(g, w, h); words(g, String(i + 1), w / 2, h / 2 + 2, 38, "#fff"); }), 1);
    r.block(3.15, 5.75, z - 0.35, z + 0.35);
  }
  r.box(4, 5.3, 0, 0.9, 9.22, 9.28, 0x4b4f52); r.block(3.9, 5.4, 9.2, 10.05); r.panel("-z", 4.65, 0.2, 9.21, 1.1, 0.5, p.cell(150, 68, board("CAJAS", GREEN)));
  r.guest(4.55, 13.45, "-z", 211, true, STAFF);

  // arcón de congelados
  const ice = p.cell(420, 80, (g, w, h) => { fill("#dfe9ee")(g, w, h); const rnd = seeded(51); for (let i = 0; i < 90; i++) { g.save(); g.translate(rnd() * w, rnd() * h); g.rotate(rnd() - 0.5); g.fillStyle = ["#3f8fc0", "#f4f4f0", "#d8553a", "#e8b04a", "#8fc4d8", "#5a9a5a"][i % 6]; g.fillRect(-15, -9, 30, 18); g.fillStyle = "rgba(255,255,255,.6)"; g.fillRect(-10, -4, 16, 4); g.restore(); } });
  r.box(8, 14, 0, 0.24, 10.7, 12.2, 0x18191b); r.box(7.95, 14.05, 0.24, 0.62, 10.65, 12.25, 0x1f3d6e); r.box(7.95, 14.05, 0.6, 0.64, 10.64, 12.26, 0x3f7fd0);
  p.quad([8.05, 0.66, 12.15], [5.9, 0, 0], [0, 0, -1.4], ice, 1);
  for (const z of [10.68, 12.22]) r.box(7.98, 14.02, 0.64, 0.98, z - 0.012, z + 0.012, 0xc6dde4, r.glass); for (const x of [7.98, 14.02]) r.box(x - 0.012, x + 0.012, 0.64, 0.98, 10.68, 12.22, 0xc6dde4, r.glass);
  for (const z of [10.68, 11.45, 12.22]) r.box(7.95, 14.05, 0.97, 1.01, z - 0.035, z + 0.035, WHITE); for (const x of [7.98, 11, 14.02]) r.box(x - 0.035, x + 0.035, 0.97, 1.01, 10.65, 12.25, WHITE); r.block(7.95, 14.05, 10.65, 12.25);
  const novelty = (n: string, name: string) => p.cell(110, 84, (g, w, h) => { fill("#f7d21c")(g, w, h); g.fillStyle = "#c8261c"; g.fillRect(0, 0, w, 18); words(g, "TE LO DIGO YO", w / 2, 10, 12, "#fff"); words(g, "¡OJÚ!", w / 2, 38, 22, "#1a1a1a"); words(g, `${name}  ${n} €`, w / 2, 67, 18, "#1a1a1a", TEXT, w - 8); });
  for (const [x, c] of [[8.7, novelty("4,70", "Croquetas")], [10, novelty("5,90", "Lenguado")]] as const) for (const to of ["-z", "+z"] as const) r.panel(to, x, 1.02, 10.68 + (to === "+z" ? 0.01 : -0.01), 0.55, 0.42, c, 1);
  hang(true, 11, 2.3, 11.45, 1.5, 0.6, p.cell(200, 80, board("Congelados", "#1b8a94")));

  // lineales: cuatro muebles de dos caras y uno contra la pared
  const range = [goods(61, ["box", "bag"], ["#c8261c", "#f2ce2e", "#e87a22", "#7a3f1e", "#f6ead0"]), goods(63, ["can", "bottle"], ["#c8261c", "#2f7d3f", "#e8b04a", "#8a1f16", "#f6f4ee"]), goods(65, ["bottle"], ["#2a72b8", "#7ab8e0", "#c8261c", "#e87a22", "#2f9a5a"]), goods(67, ["bottle", "box"], ["#1f56a8", "#e63a78", "#f2ce2e", "#33b0a0", "#ffffff"]), goods(69, ["bag", "box"], ["#8a5a34", "#f2ce2e", "#1d7a4c", "#c8261c", "#4a2560"]), goods(71, ["bottle", "can"], ["#3a1a12", "#1d5f3a", "#8a1f2e", "#e8d08a", "#22324a"])].map((d) => p.cell(500, 176, d));
  const shelf = (x0: number, x1: number, z: number, s: 1 | -1, kinds: number[]) => {
    const w = (x1 - x0) / kinds.length; kinds.forEach((k, i) => r.panel(s > 0 ? "+z" : "-z", x0 + (i + 0.5) * w, 0.16, z + s * 0.36, w, 1.72, range[k]));
    for (let j = 0; j < 4; j++) { const y = 0.13 + j * 0.43, a = z + s * 0.3, b = z + s * 0.48; r.box(x0, x1, y, y + 0.035, Math.min(a, b), Math.max(a, b), 0xd8d8d4); }
  };
  const ends = [p.cell(110, 230, (g, w, h) => { fill("#8a1f16")(g, w, h); words(g, "FRUTOS", w / 2, 26, 22, "#ffe9c0"); words(g, "SECOS", w / 2, 50, 22, "#ffe9c0"); for (let i = 0; i < 9; i++) { g.fillStyle = ["#d8a050", "#8a4a20", "#e8c890"][i % 3]; g.beginPath(); g.ellipse(w / 2 + (i % 3 - 1) * 24, 96 + Math.floor(i / 3) * 38, 15, 20, i, 0, 7); g.fill(); } }), p.cell(110, 230, (g, w, h) => { fill("#16406a")(g, w, h); words(g, "DE LA", w / 2, 28, 22, "#fff"); words(g, "TIERRA", w / 2, 54, 22, "#f7d21c", DISPLAY, w - 10); g.fillStyle = "#5a8a2a"; for (let i = 0; i < 12; i++) { g.beginPath(); g.ellipse(22 + (i % 4) * 22, 98 + Math.floor(i / 4) * 30, 9, 13, 0.4, 0, 7); g.fill(); } words(g, "aceite y aceitunas", w / 2, 204, 15, "#fff", TEXT, w - 8); })];
  for (const [i, z] of [4.9, 7.7, 10.5, 13.2].entries()) {
    r.box(16.5, 27.5, 0, 0.13, z - 0.46, z + 0.46, DARK); r.box(16.5, 27.5, 0.13, 1.9, z - 0.3, z + 0.3, 0x35383b); r.box(16.5, 27.5, 1.86, 1.92, z - 0.42, z + 0.42, DARK);
    shelf(16.5, 27.5, z, -1, [i, (i + 2) % 6]); shelf(16.5, 27.5, z, 1, [(i + 1) % 6, (i + 3) % 6]); r.mass(16.5, 27.5, z - 0.48, z + 0.48);
    r.box(16.42, 16.5, 0, 1.95, z - 0.46, z + 0.46, DARK); r.panel("-x", 16.41, 0.12, z, 0.84, 1.76, ends[i % 2]); r.box(27.5, 27.58, 0, 1.95, z - 0.46, z + 0.46, DARK); r.panel("+x", 27.59, 0.12, z, 0.84, 1.76, ends[(i + 1) % 2]);
    hang(true, 16.2, 2.45, z + 1.35, 1.3, 0.42, p.cell(180, 58, board(["Desayunos", "Conservas", "Limpieza", "Bebidas"][i], "#26282b")));
  }
  r.box(7, 29, 0, 0.13, 15.4, Z, DARK); r.box(7, 29, 0.13, 1.9, 15.62, Z, 0x35383b); shelf(7, 29, 15.92, -1, [5, 2, 3, 1]); r.mass(7, 29, 15.42, Z);
  for (const x of [15.2]) for (const z of [6.4, 13.2]) { r.box(x - 0.22, x + 0.22, 0, 3.9, z - 0.22, z + 0.22, 0xe8e6e0); r.box(x - 0.25, x + 0.25, 0, 1.15, z - 0.25, z + 0.25, 0xa9adae); r.mass(x - 0.25, x + 0.25, z - 0.25, z + 0.25); }

  // carnicería: vitrinas altas con luz rosada
  const meat = p.cell(520, 150, trays(81, ["#c23a4a", "#d86a70", "#a82a3a", "#e89a94"])), cold = p.cell(520, 150, trays(83, ["#e8a0a0", "#c86a50", "#f0d8a0", "#b04a48"]));
  r.box(15.4, 29.4, 0, 0.5, 0.3, 1.2, DARK); r.box(15.4, 29.4, 2.15, 2.5, 0.3, 1.25, DARK); r.box(15.4, 29.4, 0.5, 2.15, 0.3, 0.7, 0x5a4a58); for (const x of [15.4, 29.32]) r.box(x, x + 0.08, 0, 2.5, 0.3, 1.25, DARK);
  for (const [i, c] of [meat, cold, meat].entries()) r.panel("+z", 17.75 + i * 4.62, 0.5, 0.86, 4.58, 1.65, c, 1); for (let i = 1; i < 6; i++) r.box(15.4 + i * 2.32, 15.45 + i * 2.32, 0.5, 2.15, 0.86, 1.2, DARK);
  p.quad([15.5, 2.148, 0.9], [13.8, 0, 0], [0, 0, 0.28], p.cell(16, 16, fill("#ffc4ee")), 1); r.mass(15.4, 29.4, 0.3, 1.25);
  hang(true, 17.5, 3.12, 2.5, 1.9, 0.6, p.cell(240, 76, board("carnicería", "#1a1a1c"))); hang(true, 23, 3.12, 2.5, 2.1, 0.5, p.cell(260, 62, board("PUNTO DE TUESTE", "#7a2f8a")), 1);

  // charcutería, con los jamones colgados, y pescadería con hielo
  r.box(29.6, 30.3, 0, 0.95, 2.6, 7.6, 0x7a3f1e); r.box(29.52, 30.36, 0.95, 1, 2.55, 7.65, 0xd8cdb8); r.box(29.55, 29.58, 1, 1.35, 2.6, 7.6, 0xc6dde4, r.glass); p.quad([29.6, 1.01, 2.65], [0, 0, 4.9], [0.68, 0, 0], p.cell(400, 60, (g, w, h) => { fill("#efe6d6")(g, w, h); const rnd = seeded(91); for (let i = 0; i < 34; i++) { g.fillStyle = ["#a8332a", "#f0cf70", "#c86a50", "#e8a8a0"][i % 4]; g.beginPath(); g.ellipse((i + 0.5) * (w / 34), h * (0.3 + rnd() * 0.4), 8, 15, 0, 0, 7); g.fill(); } })); r.mass(29.5, 30.38, 2.5, 7.7);
  solid.tube([31.3, 2.75, 2.7], [31.3, 2.75, 7.5], 0.02, [STEEL, 0, 0.4], 6); for (let i = 0; i < 12; i++) { const z = 2.9 + i * 0.4; solid.tube([31.3, 2.75, z], [31.3, 2.6, z], 0.008, [0xd8cdb8, 0, 0], 4); solid.tube([31.3, 2.62, z], [31.3, 2.3, z], 0.035, [0x9a5a34, 0, 0.1], 7, 0.05); solid.blob(0.08, 0.27, 0.12, 31.3, 2.08, z, [i % 3 ? 0x8e4428 : 0xb87a4a, 0, 0.2]); solid.blob(0.03, 0.05, 0.035, 31.3, 2.64, z, [0x1c1614, 0, 0.2]); }
  hang(true, 29.4, 2.75, 5.1, 2.1, 0.55, p.cell(240, 64, board("charcutería", "#5a2f1a", "#ffe9c0")));
  r.box(29.4, 30.5, 0, 0.8, 9.2, 14.4, 0x1d5f8f); r.box(29.35, 30.55, 0.8, 0.86, 9.15, 14.45, STEEL);
  p.quad([29.42, 0.88, 9.25], [0, 0, 5.1], [1.05, 0.16, 0], p.cell(420, 90, (g, w, h) => { fill("#e6f0f4")(g, w, h); const rnd = seeded(97); for (let i = 0; i < 400; i++) { g.fillStyle = rnd() < 0.5 ? "#fff" : "#c4d8e2"; g.fillRect(rnd() * w, rnd() * h, 5, 4); } for (let i = 0; i < 26; i++) { const x = 16 + (i % 13) * 32, y = i < 13 ? 26 : 64; g.fillStyle = ["#7f97a8", "#d8705a", "#a8b4ba"][(i * 5) % 3]; g.beginPath(); g.ellipse(x, y, 7, 17, 0.2, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - 3, y + 14); g.lineTo(x - 10, y + 24); g.lineTo(x + 4, y + 24); g.fill(); g.fillStyle = "#fff"; g.fillRect(x + 1, y - 11, 3, 3); } }), 1); r.mass(29.35, 30.55, 9.1, 14.45);
  hang(true, 29.2, 2.75, 11.8, 2.1, 0.55, p.cell(240, 64, board("pescadería", "#16406a")));
  r.guest(31, 5.8, "-x", 221, true, STAFF); r.guest(31.1, 11.8, "-x", 223, true, STAFF);
  // clientela
  r.guest(8.6, 2.6, "-z", 231, true); r.guest(11.8, 7.3, "+z", 233, true); r.guest(20, 2.1, "-z", 235, true); r.guest(21.5, 6.3, "+z", 239, true); r.guest(28.7, 4.4, "+x", 241, true); r.guest(12.8, 13, "-z", 243, true);
  cart(8.9, 3.3); r.block(8.8, 9.75, 3, 3.6); cart(12.9, 13.7); r.block(12.8, 13.75, 13.4, 14);
  // un cartel junto a la entrada y la pared de las cajas
  r.panel("+x", 0.31, 1.1, 11.4, 2.6, 1.5, p.cell(260, 150, (g, w, h) => { fill("#fdf6e3")(g, w, h); mascot(g, 62, 75, 54); words(g, "SIEMPRE", 184, 52, 24, GREEN); words(g, "CON ARTE", 184, 82, 24, GREEN); words(g, "gracias por venir", 184, 114, 18, "#8a3a1c", TEXT); }));

  // fachada: paneles blancos, faja negra, piedra gris y lamas verdes
  const out = (k: 0 | 1, s0: number, s1: number, y0: number, y1: number, d: number, c: number) => (k ? r.box(-d, 0.02, y0, y1, s0, s1, c, r.outside) : r.box(s0, s1, y0, y1, -d, 0.02, c, r.outside));
  for (const [k, end] of [[0, 13.4], [1, 12.4]] as const) {
    out(k, -0.12, end, v.sign[0], 3.76, 0.12, 0x1b1c1e); out(k, -0.3, end + 0.1, 3.76, 7, 0.3, 0xf3f3f1); out(k, end, end + 0.4, -0.4, 3.76, 0.14, 0x1b1c1e);
    for (let s = 3.4; s < end; s += 3.4) out(k, s, s + 0.025, 3.8, 6.96, 0.305, 0xc8c8c6); out(k, -0.3, end + 0.1, 5.55, 5.575, 0.304, 0xd4d4d2);
    for (const y of [7.35, 7.75]) r.outside.tube(k ? [0, y, 0] : [0, y, 0], k ? [0, y, 20.2] : [50, y, 0], 0.025, [0xf2f2f0, 0, 0.3], 5);
    for (let s = 0; s <= (k ? 20.2 : 50); s += 2) { const y0 = s < end ? 7 : 5.7; r.outside.tube(k ? [0, y0, s] : [s, y0, 0], k ? [0, 7.75, s] : [s, 7.75, 0], 0.022, [0xf2f2f0, 0, 0.3], 5); }
  }
  for (const [a, b] of [[9.7, 9.95], [10.35, 10.45], [10.95, 11.5]]) out(1, a, b, -0.2, v.sign[0], 0.03, 0x2fb83a);
  // ala baja: zócalo gris, paño blanco, ventana y la persiana del aparcamiento
  out(0, 13.8, 53.6, -0.6, 1.15, 0.03, 0x8f8a85); out(0, 13.8, 53.6, 1.15, 5.3, 0.02, 0xf3f3f1);
  for (const [a, b] of [[12.8, 14], [15.8, 16.5], [19.8, 20.3]]) { out(1, a, b, -0.6, 1.15, 0.03, 0x8f8a85); out(1, a, b, 1.15, 5.3, 0.02, 0xf3f3f1); } out(1, 14, 15.8, 2.6, 5.3, 0.02, 0xf3f3f1); out(1, 16.5, 19.8, 3, 5.3, 0.02, 0xf3f3f1); out(1, 14, 15.8, -0.6, 0.5, 0.03, 0x8f8a85);
  out(1, 16.5, 19.8, -0.6, 3, 0.02, 0x3a3d42); for (let y = 0.1; y < 2.9; y += 0.16) out(1, 16.6, 19.7, y, y + 0.03, 0.04, 0x55595e);
  const name = p.cell(620, 150, (g, w, h) => { g.clearRect(0, 0, w, h); g.lineJoin = "round"; g.font = `400 128px ${DISPLAY}`; g.strokeStyle = "#0f4a2c"; g.lineWidth = 12; g.strokeText("MERCAO", w / 2 + 3, h / 2 + 10, w - 20); g.strokeStyle = g.fillStyle = GREEN; g.lineWidth = 7; g.strokeText("MERCAO", w / 2, h / 2 + 4, w - 20); g.fillText("MERCAO", w / 2, h / 2 + 4, w - 20); });
  const badge = p.cell(200, 200, (g, w, h) => { g.clearRect(0, 0, w, h); mascot(g, w / 2, h / 2, w * 0.49); });
  r.sign(1, 6.1, 9.4, 4.25, 2.27, name, 0.32); r.sign(0, 7, 2.8, 4, 2.8, badge, 0.32);
  r.sign(1, 17.75, 3.1, 3.05, 0.62, p.cell(300, 60, (g, w, h) => { fill("#1f2226")(g, w, h); words(g, "PARKING CLIENTES", w / 2, 19, 21, "#46c46a"); words(g, "MERCAO", w / 2, 43, 18, "#fff"); }), 0.05);
  const flag = p.cell(110, 130, (g, w, h) => { fill("#1f2226")(g, w, h); words(g, "P", w * 0.62, 50, 70, "#46c46a"); mascot(g, 28, 48, 23); words(g, "MERCAO", w / 2, 108, 19, "#fff", DISPLAY, w - 10); });
  r.box(-1.55, -0.3, 4.1, 5.55, 0.32, 0.48, 0x1f2226, r.outside); r.panel("-z", -0.92, 4.14, 0.315, 1.16, 1.37, flag, 1); r.panel("+z", -0.92, 4.14, 0.485, 1.16, 1.37, flag, 1);
  const hours = p.cell(120, 110, (g, w, h) => { fill("#26282b")(g, w, h); words(g, "HORARIO", w / 2, 20, 17, "#fff"); words(g, "9 a 21:30", w / 2, 48, 23, "#fff", DISPLAY, w - 8); words(g, "lunes a sábado", w / 2, 72, 17, "#fff", TEXT); words(g, "ea, bienvenío", w / 2, 95, 17, "#46c46a", TEXT); });
  r.poster(1, 4.4, 1.3, 0.8, 0.73, hours);
  return { r, shirt: 0x2a6f9a, cap: 0x1d7a4c };
}
