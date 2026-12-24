import * as THREE from "three";
import { random } from "../core/math";

/** Capas de la textura en array. El alfa indica cuánto se tiñe cada píxel con el color del edificio o del suelo. */
export const enum Tex {
  Base, Asphalt, Sidewalk, Grass, Plaza, Pitch, Water, Track, Cycle, Rail, Paint, Kerb,
  HouseDoor, HouseUp, HouseUpB, BlockUp, BlockBalcony, BlockPortal, ShopA, ShopB, Hall, Plain, RoofTile, RoofFlat, RoofMetal,
  HouseGarage, HouseUpC, BrickPortal, BrickUp, BrickUpB, ShopC, ShopD, Shutter,
  WinSmall, Glazed, DarkBay, OpenBay, WinPanel, Awning, Lattice, Strips, DarkBase, WinRed, BrickTrim, Pavilion, TallWindow,
  Solar, Ribbon, Louvre, Colonnade, PairWin, Pilaster, Curtain, Slits, Panel, BrickWall, Gate, Count,
}
/** Metros que cubre cada repetición de las capas de suelo. */
export const GROUND_SCALE = [9, 6, 2.4, 7, 3, 8, 6, 5, 3, 3, 1, 1];

const S = 64;
type Ctx = CanvasRenderingContext2D;

export function buildTextureArray(): THREE.DataArrayTexture {
  const data = new Uint8Array(S * S * 4 * Tex.Count);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = S;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  for (let layer = 0; layer < Tex.Count; layer++) {
    const rnd = random(layer * 77 + 5);
    g.fillStyle = "#fff";
    g.fillRect(0, 0, S, S);
    const fixed: [number, number, number, number][] = []; // zonas que conservan su color
    PAINTERS[layer](g, rnd, fixed);
    const px = g.getImageData(0, 0, S, S).data;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const s = ((S - 1 - y) * S + x) * 4, d = (layer * S * S + y * S + x) * 4;
      data[d] = px[s]; data[d + 1] = px[s + 1]; data[d + 2] = px[s + 2];
      const row = S - 1 - y;
      data[d + 3] = fixed.some(([a, b, w, h]) => x >= a && x < a + w && row >= b && row < b + h) ? 0 : 255;
    }
  }
  const tex = new THREE.DataArrayTexture(data, S, S, Tex.Count);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

type Painter = (g: Ctx, rnd: () => number, fixed: [number, number, number, number][]) => void;

function noise(g: Ctx, rnd: () => number, base: number, amp: number, size = 1) {
  for (let y = 0; y < S; y += size) for (let x = 0; x < S; x += size) {
    const v = Math.round(base + (rnd() - 0.5) * amp);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(x, y, size, size);
  }
}
const flat = (color: string, amp = 18): Painter => (g, rnd) => {
  noise(g, rnd, 255 - amp, amp * 2, 2);
  g.globalCompositeOperation = "multiply";
  g.fillStyle = color;
  g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = "source-over";
};
const tiles = (color: string, step: number, line: string): Painter => (g, rnd, f) => {
  flat(color, 10)(g, rnd, f);
  g.fillStyle = line;
  for (let i = 0; i < S; i += step) { g.fillRect(i, 0, 1, S); g.fillRect(0, i, S, 1); }
};
const wall: Painter = (g, rnd) => noise(g, rnd, 244, 14, 2);

function windowBox(g: Ctx, x: number, y: number, w: number, h: number, fixed: number[][], blind = 0, frame = "#e9e6df") {
  g.fillStyle = "#8d8577"; g.fillRect(x - 1, y - 1, w + 2, h + 3);
  g.fillStyle = frame; g.fillRect(x, y, w, h);
  g.fillStyle = "#2f4354"; g.fillRect(x + 1, y + 1, w - 2, h - 2);
  g.fillStyle = "#6f8ea3"; g.fillRect(x + 2, y + 2, Math.max(1, w / 3 - 1), h - 5);
  g.fillStyle = frame; g.fillRect(x + w / 2 - 0.5, y, 1, h);
  if (blind) {
    // persiana a medio bajar
    g.fillStyle = "#d9d3c4"; g.fillRect(x + 1, y + 1, w - 2, h * blind);
    g.fillStyle = "#b5ad9b"; for (let i = 2; i < h * blind; i += 2) g.fillRect(x + 1, y + i, w - 2, 1);
  }
  fixed.push([Math.floor(x - 1), Math.floor(y - 1), Math.ceil(w + 2), Math.ceil(h + 3)]);
}
function grille(g: Ctx, x: number, y: number, w: number, h: number) {
  g.fillStyle = "#22201c";
  for (let i = 1; i < w; i += 3) g.fillRect(x + i, y, 1, h);
  g.fillRect(x, y + 2, w, 1); g.fillRect(x, y + h - 2, w, 1);
}
function shop(color: string, awning: string): Painter {
  return (g, rnd, fixed) => {
    wall(g, rnd, fixed);
    g.fillStyle = "#d8d4ca"; g.fillRect(3, 14, 58, 50);
    g.fillStyle = "#26333d"; g.fillRect(5, 22, 34, 34); g.fillRect(43, 22, 15, 42);
    g.fillStyle = "#7692a4"; g.fillRect(8, 25, 8, 22); g.fillRect(46, 26, 4, 24);
    g.fillStyle = color; g.fillRect(3, 6, 58, 10);
    for (let i = 3; i < 61; i += 8) { g.fillStyle = awning; g.fillRect(i, 16, 4, 6); g.fillStyle = "#f3eee2"; g.fillRect(i + 4, 16, 4, 6); }
    fixed.push([3, 6, 58, 58]);
  };
}

const PAINTERS: Painter[] = [
  flat("#ffffff", 26),
  (g, rnd) => { noise(g, rnd, 92, 20); },
  tiles("#c9bfae", 16, "#9f9585"),
  flat("#8fa35a", 34),
  tiles("#cdb79a", 21, "#a88f72"),
  (g, rnd, f) => { flat("#ffffff", 8)(g, rnd, f); },
  flat("#4fb4cf", 14),
  flat("#c2a47c", 26),
  flat("#a4523c", 10),
  (g, rnd) => { noise(g, rnd, 128, 70, 2); },
  (g) => { g.fillStyle = "#efeee8"; g.fillRect(0, 0, S, S); },
  (g) => { g.fillStyle = "#b9b4a8"; g.fillRect(0, 0, S, S); },
  // casa, planta baja: puerta y ventana con reja
  (g, rnd, f) => {
    wall(g, rnd, f);
    g.fillStyle = "#c9b48f"; g.fillRect(0, 54, S, 10);
    g.fillStyle = "#efe9dc"; g.fillRect(8, 16, 16, 48);
    g.fillStyle = "#5b3a22"; g.fillRect(10, 18, 12, 46);
    g.fillStyle = "#7a5233"; g.fillRect(12, 21, 8, 16); g.fillRect(12, 41, 8, 18);
    f.push([8, 16, 16, 48]);
    windowBox(g, 38, 22, 16, 22, f, 0.3); grille(g, 38, 22, 16, 22);
  },
  (g, rnd, f) => { wall(g, rnd, f); windowBox(g, 9, 18, 14, 22, f, 0.5); windowBox(g, 40, 18, 14, 22, f, 0); g.fillStyle = "#cfc3ae"; g.fillRect(0, 61, S, 3); },
  (g, rnd, f) => {
    wall(g, rnd, f); windowBox(g, 20, 14, 24, 38, f, 0.2);
    g.fillStyle = "#201d19"; for (let i = 14; i < 51; i += 3) g.fillRect(i, 36, 1, 18); g.fillRect(14, 35, 37, 2); g.fillRect(13, 54, 39, 2);
    f.push([13, 35, 39, 21]);
  },
  // bloque
  (g, rnd, f) => { wall(g, rnd, f); windowBox(g, 8, 16, 18, 24, f, 0.55); windowBox(g, 40, 20, 13, 18, f, 0.2); g.fillStyle = "#c8bca7"; g.fillRect(0, 60, S, 4); },
  (g, rnd, f) => {
    wall(g, rnd, f); g.fillStyle = "#57504a"; g.fillRect(6, 6, 52, 52); windowBox(g, 14, 14, 26, 44, f, 0.3);
    g.fillStyle = "#d8ccb8"; g.fillRect(4, 40, 56, 20); g.fillStyle = "#b8a990"; g.fillRect(4, 40, 56, 2);
    f.push([6, 6, 52, 34]);
  },
  (g, rnd, f) => {
    wall(g, rnd, f); g.fillStyle = "#b39a78"; g.fillRect(0, 0, S, S); noise2(g, rnd);
    g.fillStyle = "#e6dfd0"; g.fillRect(20, 10, 24, 54); g.fillStyle = "#33454f"; g.fillRect(23, 14, 18, 50); g.fillStyle = "#c7a24a"; g.fillRect(31, 14, 2, 50);
    f.push([20, 10, 24, 54]);
  },
  shop("#2f6b4f", "#3c8a63"), shop("#9c2f2a", "#bf4038"),
  (g, rnd) => { noise(g, rnd, 214, 10, 2); g.fillStyle = "rgba(90,95,100,.45)"; for (let i = 0; i < S; i += 6) g.fillRect(i, 0, 1, S); },
  wall,
  // teja árabe
  (g, rnd) => { for (let x = 0; x < S; x += 8) for (let y = 0; y < S; y += 8) { const v = 205 + rnd() * 50; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 8, 8); g.fillStyle = "rgba(60,25,10,.45)"; g.fillRect(x + 6, y, 2, 8); g.fillRect(x, y + 7, 8, 1); } },
  tiles("#fbf6ef", 8, "#cfc6b8"),
  (g, rnd) => { noise(g, rnd, 235, 14, 2); g.fillStyle = "rgba(70,70,75,.35)"; for (let i = 0; i < S; i += 8) g.fillRect(0, i, S, 2); },
  // casa con cochera
  (g, rnd, f) => {
    wall(g, rnd, f);
    g.fillStyle = "#b7a68c"; g.fillRect(0, 56, S, 8);
    g.fillStyle = "#e9e3d6"; g.fillRect(6, 22, 30, 42);
    g.fillStyle = "#8f9791"; g.fillRect(8, 24, 26, 40); g.fillStyle = "#6f7772"; for (let i = 28; i < 64; i += 5) g.fillRect(8, i, 26, 1);
    g.fillStyle = "#4d3220"; g.fillRect(44, 20, 12, 44); g.fillStyle = "#6d4a30"; g.fillRect(46, 24, 8, 14); g.fillRect(46, 43, 8, 16);
    f.push([6, 22, 30, 42], [44, 20, 12, 44]);
  },
  // casa, planta alta con toldo y aire acondicionado
  (g, rnd, f) => {
    wall(g, rnd, f); windowBox(g, 10, 18, 20, 24, f, 0);
    g.fillStyle = "#3f7a58"; g.fillRect(8, 14, 24, 9); g.fillStyle = "#e9e4d4"; for (let i = 8; i < 32; i += 6) g.fillRect(i, 14, 3, 9);
    windowBox(g, 43, 20, 11, 18, f, 0.6); g.fillStyle = "#d5d5d0"; g.fillRect(43, 44, 12, 8); g.fillStyle = "#8a8d8c"; g.fillRect(45, 45, 6, 6);
    f.push([8, 14, 24, 9], [43, 44, 12, 8]);
  },
  // bloque de ladrillo visto
  (g, rnd, f) => {
    brick(g, rnd); g.fillStyle = "#d9d0bf"; g.fillRect(16, 8, 32, 56); g.fillStyle = "#2f3f48"; g.fillRect(20, 14, 24, 50); g.fillStyle = "#8ba2ac"; g.fillRect(23, 18, 6, 40);
    g.fillStyle = "#b8bdbd"; g.fillRect(31, 14, 2, 50); f.push([16, 8, 32, 56]);
  },
  (g, rnd, f) => { brick(g, rnd); windowBox(g, 8, 16, 18, 24, f, 0.4); windowBox(g, 40, 16, 14, 24, f, 0.75); g.fillStyle = "#ded6c6"; g.fillRect(0, 60, S, 4); f.push([0, 60, S, 4]); },
  (g, rnd, f) => {
    brick(g, rnd); windowBox(g, 10, 14, 26, 44, f, 0.15);
    g.fillStyle = "#2f6e52"; g.fillRect(6, 10, 34, 13); g.fillStyle = "#28604a"; g.fillRect(6, 20, 34, 3);
    windowBox(g, 47, 20, 10, 18, f, 0.3); f.push([6, 10, 34, 13]);
  },
  shop("#2c4f86", "#3d68a8"), shop("#c08a2a", "#d9a441"),
  // local cerrado
  (g, rnd, f) => {
    wall(g, rnd, f); g.fillStyle = "#9da2a1"; g.fillRect(4, 14, 56, 50); g.fillStyle = "#7d8382"; for (let i = 17; i < 64; i += 3) g.fillRect(4, i, 56, 1);
    g.fillStyle = "#5e6463"; g.fillRect(4, 10, 56, 4); f.push([4, 10, 56, 54]);
  },
  // torre: dos ventanas pequeñas por módulo
  (g, rnd, f) => { wall(g, rnd, f); windowBox(g, 9, 20, 12, 18, f, 0.4); windowBox(g, 42, 20, 12, 18, f, 0.1); shade(g, 61, 3); },
  // terraza cerrada con cristalera blanca
  (g, rnd, f) => {
    wall(g, rnd, f); g.fillStyle = "#ecebe7"; g.fillRect(3, 8, 58, 30); g.fillStyle = "#41525e";
    for (let i = 5; i < 58; i += 11) g.fillRect(i, 10, 9, 26);
    g.fillStyle = "#d9d6ce"; g.fillRect(5, 10, 9, 14); g.fillRect(38, 10, 9, 20); g.fillStyle = "#7d95a3"; g.fillRect(17, 12, 3, 20); g.fillRect(50, 12, 3, 20);
    f.push([3, 8, 58, 30]); shade(g, 61, 3);
  },
  // terraza en sombra con barandilla
  (g, rnd, f) => {
    wall(g, rnd, f); g.fillStyle = "#3a3634"; g.fillRect(3, 6, 58, 54); windowBox(g, 12, 16, 24, 42, f, 0.25);
    g.fillStyle = "#2a2928"; g.fillRect(3, 38, 58, 2); for (let i = 4; i < 61; i += 3) g.fillRect(i, 38, 1, 22);
    f.push([3, 6, 58, 54]);
  },
  // terraza abierta con antepecho blanco
  (g, rnd, f) => {
    wall(g, rnd, f); g.fillStyle = "#5a504b"; g.fillRect(2, 6, 60, 34); windowBox(g, 12, 12, 26, 28, f, 0.35);
    g.fillStyle = "#e6e4df"; g.fillRect(1, 38, 62, 22); g.fillStyle = "#c9c6bf"; g.fillRect(1, 38, 62, 2); g.fillRect(1, 58, 62, 2);
    f.push([1, 6, 62, 54]);
  },
  // ventana con entrepaño blanco debajo
  (g, rnd, f) => {
    wall(g, rnd, f);
    for (const x of [10, 40]) { windowBox(g, x, 12, 13, 20, f, 0.35); g.fillStyle = "#efeae3"; g.fillRect(x, 35, 13, 24); f.push([x, 35, 13, 24]); }
  },
  // terraza con toldo naranja
  (g, rnd, f) => {
    wall(g, rnd, f); g.fillStyle = "#4b403b"; g.fillRect(4, 6, 56, 34); windowBox(g, 34, 14, 18, 26, f, 0.2);
    g.fillStyle = "#b5673c"; g.fillRect(6, 6, 40, 12); g.fillStyle = "#94502d"; for (let i = 6; i < 46; i += 6) g.fillRect(i, 6, 2, 12);
    f.push([4, 6, 56, 34]); g.fillStyle = "rgba(60,40,30,.25)"; g.fillRect(4, 40, 56, 2); shade(g, 60, 4);
  },
  // celosía de hormigón
  (g, rnd, f) => { noise(g, rnd, 214, 14, 2); g.fillStyle = "#8d9296"; for (let i = 2; i < S; i += 7) for (let j = 3; j < 58; j += 7) g.fillRect(i, j, 4, 4); g.fillStyle = "#b3b6b6"; g.fillRect(0, 60, S, 4); f.push([0, 0, S, S]); },
  // paños blancos con entrecalle de color
  (g, rnd, f) => {
    wall(g, rnd, f); g.fillStyle = "#efeeea"; g.fillRect(0, 0, 18, S); g.fillRect(34, 0, 18, S); f.push([0, 0, 18, S], [34, 0, 18, S]);
    windowBox(g, 21, 16, 10, 20, f, 0.4); windowBox(g, 54, 16, 8, 20, f, 0); g.fillStyle = "#d8d8d4"; g.fillRect(22, 43, 9, 7); f.push([22, 43, 9, 7]);
  },
  // planta baja oscura: garajes y locales
  (g, rnd, f) => {
    wall(g, rnd, f); g.fillStyle = "#2f3438"; g.fillRect(4, 12, 34, 52); g.fillStyle = "#4b5358"; for (let i = 16; i < 64; i += 5) g.fillRect(4, i, 34, 1);
    g.fillStyle = "#1f272c"; g.fillRect(44, 12, 16, 52); g.fillStyle = "#5d737f"; g.fillRect(47, 16, 4, 40); f.push([4, 12, 34, 52], [44, 12, 16, 52]);
  },
  // casa con recercado rojizo
  (g, rnd, f) => {
    wall(g, rnd, f);
    for (const x of [8, 40]) { g.fillStyle = "#8a4632"; g.fillRect(x - 3, 15, 22, 28); f.push([x - 3, 15, 22, 28]); windowBox(g, x, 18, 16, 21, f, x > 20 ? 0.5 : 0.1); }
  },
  // ladrillo con pilastras y cornisa blancas
  (g, rnd, f) => {
    brick(g, rnd); g.fillStyle = "#f1eee7"; g.fillRect(0, 0, S, 6); g.fillRect(0, 0, 5, S); f.push([0, 0, S, 6], [0, 0, 5, S]);
    for (const x of [14, 41]) { g.fillStyle = "#f1eee7"; g.fillRect(x - 3, 15, 20, 27); f.push([x - 3, 15, 20, 27]); windowBox(g, x, 18, 14, 20, f, 0.3); }
  },
  // pabellón: pilastras y zócalo granates
  (g, rnd, f) => {
    wall(g, rnd, f); windowBox(g, 16, 8, 40, 14, f, 0); g.fillStyle = "#9a2b2e"; g.fillRect(0, 0, 9, S); g.fillRect(0, 54, S, 10); f.push([0, 0, 9, S], [0, 54, S, 10]);
  },
  // ventanales altos con recercado blanco
  (g, rnd, f) => {
    brick(g, rnd); g.fillStyle = "#efeae0"; g.fillRect(16, 14, 32, 40); f.push([16, 14, 32, 40]);
    g.fillStyle = "#3b4a54"; for (const x of [19, 34]) for (const y of [17, 30, 42]) g.fillRect(x, y, 11, 10);
  },
  // placas solares
  (g, _, f) => {
    g.fillStyle = "#c9ced2"; g.fillRect(0, 0, S, S); f.push([0, 0, S, S]);
    for (let x = 0; x < S; x += 16) for (let y = 0; y < S; y += 32) { g.fillStyle = "#243a5e"; g.fillRect(x + 1, y + 1, 14, 29); g.fillStyle = "#3d5a86"; g.fillRect(x + 8, y + 1, 1, 29); g.fillRect(x + 1, y + 10, 14, 1); g.fillRect(x + 1, y + 20, 14, 1); }
  },
  // ventana corrida
  (g, rnd, f) => {
    wall(g, rnd, f); g.fillStyle = "#2b3a44"; g.fillRect(0, 17, S, 24); g.fillStyle = "#5f7a8a"; g.fillRect(4, 19, 9, 20); g.fillRect(36, 19, 9, 20);
    g.fillStyle = "#dcdcd8"; for (const x of [0, 16, 32, 48]) g.fillRect(x, 17, 2, 24); f.push([0, 17, S, 24]); shade(g, 41, 2); shade(g, 61, 3);
  },
  // lamas metálicas horizontales
  (g, rnd, f) => { wall(g, rnd, f); for (let y = 0; y < S; y += 5) { g.fillStyle = "rgba(20,22,26,.55)"; g.fillRect(0, y, S, 2); } g.fillStyle = "rgba(20,22,26,.4)"; g.fillRect(0, 0, 2, S); },
  // soportal con pilares
  (g, _, f) => {
    g.fillStyle = "#2c3338"; g.fillRect(0, 0, S, S); g.fillStyle = "#46535b"; for (const x of [16, 30, 44]) g.fillRect(x, 16, 10, 48);
    g.fillStyle = "#1e2428"; g.fillRect(0, 0, S, 12); g.fillStyle = "#efeee9"; g.fillRect(0, 0, 7, S); f.push([0, 0, S, S]);
  },
  // aulario: ventanas estrechas por parejas
  (g, rnd, f) => {
    wall(g, rnd, f); for (const x of [6, 19, 38, 51]) windowBox(g, x, 16, 9, 25, f, x === 19 ? 0.4 : x === 38 ? 0.25 : 0);
    shade(g, 60, 4);
  },
  // ladrillo ciego con pilastras
  (g, rnd) => { brick(g, rnd); g.fillStyle = "rgba(40,20,12,.22)"; g.fillRect(12, 6, 3, 58); g.fillRect(49, 6, 3, 58); g.fillRect(12, 6, 40, 2); },
  // muro cortina
  (g, _, f) => {
    g.fillStyle = "#33464f"; g.fillRect(0, 0, S, S); f.push([0, 0, S, S]); g.fillStyle = "#6d8b98"; g.fillRect(3, 6, 12, 24); g.fillRect(35, 36, 12, 22);
    g.fillStyle = "#c4cacb"; for (const x of [0, 16, 32, 48]) g.fillRect(x, 0, 2, S); for (const y of [0, 32, 61]) g.fillRect(0, y, S, 2);
  },
  // huecos verticales
  (g, rnd, f) => { wall(g, rnd, f); g.fillStyle = "#33424c"; for (const x of [10, 26, 42]) { g.fillRect(x, 12, 5, 40); f.push([x, 12, 5, 40]); } shade(g, 62, 2); },
  // panel de chapa
  (g, rnd, f) => { wall(g, rnd, f); g.fillStyle = "rgba(60,64,70,.22)"; for (const x of [0, 32]) g.fillRect(x, 0, 1, S); for (const y of [0, 21, 42]) g.fillRect(0, y, S, 1); },
  // ladrillo visto sin huecos
  (g, rnd) => brick(g, rnd),
  // portada con arco y óculo
  (g, rnd, f) => {
    wall(g, rnd, f); g.fillStyle = "#cdb48a"; g.fillRect(22, 34, 20, 30); g.fillStyle = "#6a4327"; g.beginPath(); g.arc(32, 44, 7, Math.PI, 0); g.fill(); g.fillRect(25, 44, 14, 20);
    g.fillStyle = "#3a2415"; g.fillRect(31.5, 38, 1, 26); g.fillStyle = "#cdb48a"; g.beginPath(); g.arc(32, 18, 6, 0, 7); g.fill(); g.fillStyle = "#33424c"; g.beginPath(); g.arc(32, 18, 4, 0, 7); g.fill(); f.push([22, 34, 20, 30], [26, 12, 12, 12]);
  },
];
function shade(g: Ctx, y: number, h: number) { g.fillStyle = "rgba(70,55,45,.28)"; g.fillRect(0, y, S, h); }
function brick(g: Ctx, rnd: () => number) {
  g.fillStyle = "#c9c4ba"; g.fillRect(0, 0, S, S);
  for (let y = 0, r = 0; y < S; y += 4, r++) for (let x = r % 2 ? -4 : 0; x < S; x += 8) { const v = 215 + rnd() * 38 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 7, 3); }
}
function noise2(g: Ctx, rnd: () => number) {
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(60,40,20,${rnd() * 0.2})`; g.fillRect(rnd() * S, rnd() * S, 4, 2); }
}

/** Material único de suelo y edificios: un solo programa y una sola textura para todo el mapa. */
export function worldMaterial(texture: THREE.DataArrayTexture, ground: boolean) {
  const mat = new THREE.MeshLambertMaterial({ flatShading: true });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTex = { value: texture };
    sh.uniforms.uScale = { value: GROUND_SCALE };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>
        attribute vec3 tint; attribute float layer; ${ground ? "uniform float uScale[12];" : "attribute vec2 wuv;"}
        varying vec2 vW; varying vec3 vTint; flat varying float vLayer;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vLayer = layer; vTint = pow(tint, vec3(2.2));
        ${ground ? "vW = (modelMatrix * vec4(position, 1.0)).xz / uScale[int(layer + 0.5)];" : "vW = wuv;"}`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
        precision highp sampler2DArray; uniform sampler2DArray uTex;
        varying vec2 vW; varying vec3 vTint; flat varying float vLayer;`)
      .replace("#include <map_fragment>", `
        vec4 tx = texture(uTex, vec3(vW, floor(vLayer + 0.5)));
        diffuseColor.rgb *= tx.rgb * mix(vec3(1.0), vTint, tx.a);`);
  };
  mat.customProgramCacheKey = () => (ground ? "ground" : "building");
  return mat;
}
