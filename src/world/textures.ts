import * as THREE from "three";
import { random } from "../core/math";
import { Surface } from "./data";
import { LIT } from "./daylight";

/** Capas de la textura en array. El alfa indica cuánto se tiñe cada píxel con el color del edificio o del suelo. */
export const enum Tex {
  Base, Asphalt, Sidewalk, Grass, Plaza, Pitch, Water, Track, Cycle, Rail, Paint, Kerb,
  HouseDoor, HouseUp, HouseUpB, BlockUp, BlockBalcony, BlockPortal, ShopA, ShopB, Hall, Plain, RoofTile, RoofFlat, RoofMetal,
  HouseGarage, HouseUpC, BrickPortal, BrickUp, BrickUpB, ShopC, ShopD, Shutter,
  WinSmall, Glazed, DarkBay, OpenBay, WinPanel, Awning, Lattice, Strips, DarkBase, WinRed, BrickTrim, Pavilion, TallWindow,
  Solar, Ribbon, Louvre, Colonnade, PairWin, Pilaster, Curtain, Slits, Panel, BrickWall, Gate,
  BlockUpB, BlockUpC, HouseUpD, ShopE, ShopF,
  SidewalkB, SidewalkC, SidewalkD, AsphaltB, AsphaltC, PlazaB, PlazaC, DryGrass,
  Stone, StoneWin, Banded, Porthole, GreenWin, GreyStone, SidewalkE, YardTile, YardPlain, Barred, Granite, BrickDark, SteelBay, Ribbed, SlabBand, Count,
}
/** Metros que cubre cada repetición de las capas de suelo. */
const GROUND_SCALE: Partial<Record<Tex, number>> = {
  [Tex.Base]: 9, [Tex.Asphalt]: 6, [Tex.Sidewalk]: 2.4, [Tex.Grass]: 7, [Tex.Plaza]: 3, [Tex.Pitch]: 8, [Tex.Water]: 6, [Tex.Track]: 5, [Tex.Cycle]: 3, [Tex.Rail]: 3,
  [Tex.SidewalkB]: 1.6, [Tex.SidewalkC]: 3.2, [Tex.SidewalkD]: 2, [Tex.SidewalkE]: 1.6, [Tex.AsphaltB]: 9, [Tex.AsphaltC]: 7, [Tex.PlazaB]: 3.6, [Tex.PlazaC]: 2.6, [Tex.YardTile]: 2.4, [Tex.YardPlain]: 7,
};
const PAVING: Record<number, Tex[]> = {
  [Tex.Asphalt]: [Tex.Asphalt, Tex.Asphalt, Tex.AsphaltB, Tex.AsphaltC, Tex.YardPlain], [Tex.Sidewalk]: [Tex.SidewalkE, Tex.SidewalkB, Tex.Sidewalk, Tex.SidewalkC, Tex.SidewalkE, Tex.SidewalkD, Tex.SidewalkE], [Tex.Plaza]: [Tex.Plaza, Tex.PlazaB, Tex.PlazaC],
  [Surface.Yard]: [Tex.YardTile, Tex.YardPlain],
};
/** Modelos distintos de un pavimento: número y capa. */
export const pavings = (cls: number): [number, Tex][] => (PAVING[cls] ?? []).map((t, i): [number, Tex] => [i, t]).filter(([i, t], _, all) => all.findIndex((o) => o[1] === t) === i);
/** Capa de una clase de suelo. `variant` es propio de cada calle. */
export const groundLayer = (cls: number, variant: number) => PAVING[cls]?.[variant % PAVING[cls].length] ?? cls;

const S = 64;
type Ctx = CanvasRenderingContext2D;

/** Color medio de cada capa, para saber cuánto hay que teñirla si se pide un color concreto. */
export const MEAN: number[][] = [];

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
    MEAN[layer] = [0, 1, 2].map((k) => { let sum = 0; for (let i = k; i < px.length; i += 4) sum += px[i]; return sum / (S * S); });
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
  (g, rnd) => { noise(g, rnd, 104, 20); },
  tiles("#c9bfae", 16, "#9f9585"),
  (g, rnd) => { noise(g, rnd, 214, 60, 2); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? "255,255,235" : "70,80,50"},.3)`; g.fillRect(rnd() * S, rnd() * S, 1, 3); } },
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
    wall(g, rnd, f); g.fillStyle = "#d8c9a6"; g.fillRect(17, 28, 30, 36); g.fillStyle = "#7a3f22"; g.fillRect(20, 31, 24, 33); g.fillStyle = "#5a2c17"; for (let y = 33; y < 62; y += 7) for (const x of [22, 27, 33, 38]) g.fillRect(x, y, 4, 5);
    g.fillStyle = "#3a2415"; g.fillRect(31.5, 31, 1, 33); f.push([17, 28, 30, 36]);
  },
  // bloque: persianas verdes y ropa tendida
  (g, rnd, f) => {
    wall(g, rnd, f); windowBox(g, 7, 16, 19, 24, f, 0.8); windowBox(g, 40, 16, 14, 24, f, 0.3); g.fillStyle = "#4c7a5c"; g.fillRect(8, 17, 17, 17);
    g.fillStyle = "#3d644b"; for (let i = 18; i < 34; i += 3) g.fillRect(8, i, 17, 1);
    g.fillStyle = "#8d8d88"; g.fillRect(36, 43, 24, 1); ["#c8574a", "#e9e6dc", "#5b7fae", "#e9e6dc"].forEach((c, i) => { g.fillStyle = c; g.fillRect(37 + i * 6, 44, 4, 8 - (i % 2) * 2); });
    f.push([36, 43, 25, 10]); shade(g, 61, 3);
  },
  // bloque: balcón corrido de barrotes y aire acondicionado
  (g, rnd, f) => {
    wall(g, rnd, f); windowBox(g, 8, 14, 20, 38, f, 0.15); windowBox(g, 40, 14, 14, 22, f, 0.5); g.fillStyle = "#dcdcd6"; g.fillRect(41, 42, 13, 9); g.fillStyle = "#8a8d8c"; g.beginPath(); g.arc(46, 46.5, 3.4, 0, 7); g.fill();
    g.fillStyle = "#1f2422"; g.fillRect(4, 36, 28, 2); for (let i = 4; i < 32; i += 3) g.fillRect(i, 36, 1, 18); g.fillStyle = "#b9b09f"; g.fillRect(3, 54, 30, 3); f.push([3, 36, 30, 21], [41, 42, 13, 9]);
  },
  // casa: contraventanas de madera y maceta
  (g, rnd, f) => {
    wall(g, rnd, f); windowBox(g, 24, 16, 16, 26, f, 0); g.fillStyle = "#7a4a2a"; g.fillRect(16, 15, 8, 28); g.fillRect(40, 15, 8, 28); g.fillStyle = "#5e371d"; for (let i = 18; i < 42; i += 3) { g.fillRect(17, i, 6, 1); g.fillRect(41, i, 6, 1); }
    g.fillStyle = "#a9552f"; g.fillRect(24, 46, 16, 4); g.fillStyle = "#3f7a3a"; g.fillRect(23, 42, 18, 4); g.fillStyle = "#d2445a"; for (let i = 24; i < 40; i += 4) g.fillRect(i, 41, 2, 2); f.push([16, 15, 32, 36]);
  },
  shop("#5b2f5e", "#7c4a80"), shop("#e8e2d2", "#b5673c"),
  // pavimentos: baldosa de cuatro pastillas, losa grande de hormigón y botones rojizos
  (g, rnd, f) => { tiles("#bdb6aa", 16, "#8f897e")(g, rnd, f); g.fillStyle = "rgba(90,84,76,.4)"; for (let i = 8; i < S; i += 16) { g.fillRect(i, 0, 1, S); g.fillRect(0, i, S, 1); } },
  tiles("#b9b8b2", 32, "#8e8d88"),
  (g, rnd, f) => { tiles("#b98a72", 16, "#8d6452")(g, rnd, f); g.fillStyle = "#cba28b"; for (let x = 4; x < S; x += 8) for (let y = 4; y < S; y += 8) g.fillRect(x - 1, y - 1, 2, 2); },
  // asfalto gastado, con parches y grietas; y asfalto nuevo
  (g, rnd) => {
    noise(g, rnd, 116, 22); g.fillStyle = "rgba(70,70,72,.28)"; g.fillRect(8, 10, 16, 7); g.fillRect(42, 40, 7, 14); g.strokeStyle = "rgba(50,50,50,.4)"; g.lineWidth = 1;
    for (let i = 0; i < 4; i++) { let x = rnd() * S, y = rnd() * S; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) g.lineTo(x += (rnd() - 0.5) * 16, y += rnd() * 9); g.stroke(); }
  },
  (g, rnd) => { noise(g, rnd, 92, 16); },
  // plaza: adoquín en hiladas y losa clara
  (g, rnd, f) => { flat("#a9a49a", 24)(g, rnd, f); g.fillStyle = "#7f7a70"; for (let y = 0, r = 0; y < S; y += 8, r++) { g.fillRect(0, y, S, 1); for (let x = r % 2 ? 6 : 0; x < S; x += 13) g.fillRect(x, y, 1, 8); } },
  (g, rnd, f) => { tiles("#cfc8bb", 16, "#a9a192")(g, rnd, f); g.fillStyle = "#a79a88"; g.fillRect(0, 0, S, 3); g.fillRect(0, 0, 3, S); },
  // hierba seca vista desde arriba
  (g, rnd) => {
    g.fillStyle = "#d8c594"; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 520; i++) { const v = 150 + rnd() * 105, x = rnd() * S, y = rnd() * S, a = rnd() * 6.28; g.strokeStyle = `rgb(${v | 0},${v * 0.9 | 0},${v * 0.62 | 0})`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5); g.stroke(); }
  },
  // aplacado de piedra: ciego, y con hueco cuadrado a haces interiores
  (g, rnd) => cladding(g, rnd),
  (g, rnd, f) => {
    cladding(g, rnd); g.fillStyle = "#b9ab8e"; g.fillRect(17, 14, 30, 30); g.fillStyle = "#27343d"; g.fillRect(20, 17, 27, 27); g.fillStyle = "#6f8ea3"; g.fillRect(24, 20, 9, 20); g.fillStyle = "#d8d3c6"; g.fillRect(35, 17, 1, 27); f.push([17, 14, 30, 30]);
  },
  // nave blanca con banda negra
  (g, rnd, f) => { wall(g, rnd, f); g.fillStyle = "#26282a"; g.fillRect(0, 3, S, 9); f.push([0, 3, S, 9]); g.fillStyle = "rgba(60,64,70,.2)"; g.fillRect(0, 0, 1, S); },
  // testero de ladrillo con ojo de buey
  (g, rnd, f) => { brick(g, rnd); g.fillStyle = "#e9e4da"; g.beginPath(); g.arc(32, 30, 11, 0, 7); g.fill(); g.fillStyle = "#33464f"; g.beginPath(); g.arc(32, 30, 8, 0, 7); g.fill(); g.fillStyle = "#6d8b98"; g.fillRect(27, 25, 4, 9); f.push([21, 19, 23, 23]); },
  // carpintería verde y aire acondicionado
  (g, rnd, f) => {
    wall(g, rnd, f);
    for (const [x, w, b] of [[8, 19, 0.5], [40, 14, 0.2]]) { g.fillStyle = "#2f6b4a"; g.fillRect(x - 2, 15, w + 4, 27); f.push([x - 2, 15, w + 4, 27]); windowBox(g, x, 17, w, 22, f, b, "#2f6b4a"); }
    g.fillStyle = "#d9d9d4"; g.fillRect(41, 45, 12, 8); g.fillStyle = "#8a8d8c"; g.fillRect(43, 46, 6, 6); f.push([41, 45, 12, 8]); shade(g, 61, 3);
  },
  // piedra gris con persiana echada
  (g, rnd, f) => {
    cladding(g, rnd); g.fillStyle = "#4a4d4f"; g.fillRect(12, 22, 38, 20); g.fillStyle = "#33363a"; for (let i = 24; i < 42; i += 3) g.fillRect(12, i, 38, 1); f.push([12, 22, 38, 20]); g.fillStyle = "rgba(40,40,40,.4)"; g.fillRect(0, 54, S, 10);
  },
  // baldosa hidráulica de dos tonos, en damero
  (g, rnd, f) => { tiles("#c6b9a4", 16, "#978b79")(g, rnd, f); g.fillStyle = "rgba(112,98,84,.34)"; for (let x = 0; x < 4; x++) for (let y = x % 2; y < 4; y += 2) g.fillRect(x * 16 + 1, y * 16 + 1, 15, 15); },
  // patio: baldosa y hormigón fratasado, neutros para teñirlos con el tono de la ortofoto
  (g, rnd, f) => tiles("#f2f0ec", 16, "#c9c5bd")(g, rnd, f),
  (g, rnd) => noise(g, rnd, 240, 22, 2),
  // enfoscado liso: ventanas altas con reja hasta media altura y aparatos de aire
  (g, rnd, f) => {
    wall(g, rnd, f);
    for (const [x, w, y, h, b] of [[9, 14, 13, 38, 0.45], [43, 10, 18, 26, 0.75]]) { windowBox(g, x, y, w, h, f, b, "#5b5348"); grille(g, x, y + h * 0.5, w, h * 0.5); g.fillStyle = "#cfc09a"; g.fillRect(x - 2, y + h + 1, w + 4, 2); f.push([x - 2, y + h + 1, w + 4, 2]); }
    g.fillStyle = "#e4e4df"; g.fillRect(27, 15, 12, 9); g.fillStyle = "#8f9392"; g.fillRect(29, 16, 7, 7); f.push([27, 15, 12, 9]); g.fillStyle = "rgba(70,55,45,.22)"; g.fillRect(28, 24, 12, 3);
  },
  // granito gris en losas grandes
  (g, rnd) => { noise(g, rnd, 236, 24, 1); g.fillStyle = "rgba(50,50,50,.3)"; g.fillRect(0, 20, S, 1); g.fillRect(0, 52, S, 1); g.fillRect(10, 20, 1, 32); g.fillRect(42, 52, 1, 12); g.fillRect(42, 0, 1, 20); },
  // ladrillo salmón con ventanas a haces y persiana gris, grande y pequeña
  (g, rnd, f) => {
    noise(g, rnd, 246, 12, 1); g.fillStyle = "rgba(120,70,45,.13)"; for (let y = 0; y < S; y += 2) g.fillRect(0, y, S, 1);
    for (const [x, w, b] of [[7, 22, 0.8], [43, 13, 0.55]]) { g.fillStyle = "#3c4146"; g.fillRect(x, 18, w, 23); g.fillStyle = "#5d7486"; g.fillRect(x + 1, 19, w - 2, 21); g.fillStyle = "#5b6066"; g.fillRect(x + 1, 19, w - 2, 21 * b); g.fillStyle = "#474c52"; for (let i = 21; i < 19 + 21 * b; i += 2) g.fillRect(x + 1, i, w - 2, 1); g.fillStyle = "#e2d6c6"; g.fillRect(x - 1, 41, w + 2, 2); f.push([x - 1, 18, w + 2, 25]); }
  },
  // terraza volada: panel de acero azulado, vidrio encima y ladrillo en sombra al fondo
  (g, _, f) => {
    g.fillStyle = "#4b3a33"; g.fillRect(0, 0, S, S); g.fillStyle = "#8a5a45"; g.fillRect(4, 6, 12, 40); g.fillStyle = "#2b3036"; g.fillRect(22, 8, 30, 38); g.fillStyle = "#454b52"; g.fillRect(24, 10, 26, 14); g.fillStyle = "#1d1a19"; g.fillRect(0, 0, S, 6);
    g.fillStyle = "#77878f"; g.fillRect(0, 28, S, 18); g.fillStyle = "#8f9ea5"; g.fillRect(4, 30, 10, 14); g.fillStyle = "#4f5a62"; g.fillRect(0, 27, S, 1); for (const x of [0, 21, 42, 63]) g.fillRect(x, 27, 1, 19);
    g.fillStyle = "#5c6972"; g.fillRect(0, 46, S, 18); g.fillStyle = "#4a555d"; g.fillRect(0, 46, S, 1); g.fillRect(0, 63, S, 1); g.fillRect(31, 46, 1, 18); f.push([0, 0, S, S]);
  },
  // chapa nervada en vertical, con remate oscuro
  (g, rnd, f) => { wall(g, rnd, f); for (let x = 0; x < S; x += 8) { g.fillStyle = "rgba(40,38,34,.34)"; g.fillRect(x, 0, 2, S); g.fillStyle = "rgba(255,255,255,.22)"; g.fillRect(x + 2, 0, 1, S); } g.fillStyle = "#4a4c4e"; g.fillRect(0, 0, S, 3); f.push([0, 0, S, 3]); },
  // dos bandas de losas de piedra con la ventana corrida entre ellas, tras lamas, y montantes oscuros
  (g, rnd, f) => {
    noise(g, rnd, 240, 20, 1);
    for (const y0 of [0, 42]) for (let y = 0; y < 22; y += 11) for (let x = 0; x < S; x += 16) { g.fillStyle = `rgba(${rnd() < 0.5 ? "30,28,24" : "255,255,250"},${rnd() * 0.14})`; g.fillRect(x, y0 + y, 16, 11); g.fillStyle = "rgba(50,48,44,.3)"; g.fillRect(x, y0 + y, 16, 1); g.fillRect(x, y0 + y, 1, 11); }
    g.fillStyle = "#39444c"; g.fillRect(0, 22, S, 20); for (let k = 0; k < 4; k++) if (rnd() < 0.7) { g.fillStyle = "#aeb4b4"; g.fillRect(k * 16 + 2, 23, 13, 6 + rnd() * 12); }
    for (let y = 23; y < 42; y += 3) { g.fillStyle = "#8b9092"; g.fillRect(0, y, S, 1); } g.fillStyle = "#4b4a47"; g.fillRect(0, 21, S, 1); g.fillRect(0, 42, S, 1);
    for (const x of [0, 32]) { g.fillStyle = "#45443f"; g.fillRect(x, 0, 2, S); } f.push([0, 21, S, 22], [0, 0, 2, S], [32, 0, 2, S]);
  },
];
function shade(g: Ctx, y: number, h: number) { g.fillStyle = "rgba(70,55,45,.28)"; g.fillRect(0, y, S, h); }
function brick(g: Ctx, rnd: () => number) {
  g.fillStyle = "#c9c4ba"; g.fillRect(0, 0, S, S);
  for (let y = 0, r = 0; y < S; y += 4, r++) for (let x = r % 2 ? -4 : 0; x < S; x += 8) { const v = 215 + rnd() * 38 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 7, 3); }
}
function cladding(g: Ctx, rnd: () => number) { noise(g, rnd, 246, 10, 2); g.fillStyle = "rgba(90,80,64,.17)"; for (let y = 0, r = 0; y < S; y += 8, r++) { g.fillRect(0, y, S, 1); for (let x = r % 2 ? 16 : 0; x < S; x += 32) g.fillRect(x, y, 1, 8); } }
function noise2(g: Ctx, rnd: () => number) {
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(60,40,20,${rnd() * 0.2})`; g.fillRect(rnd() * S, rnd() * S, 4, 2); }
}

/** Material único de suelo y edificios: un solo programa y una sola textura para todo el mapa. */
export function worldMaterial(texture: THREE.DataArrayTexture, ground: boolean) {
  const count: number = Tex.Count, noise = `
    float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y); }`;
  const mat = new THREE.MeshLambertMaterial({ flatShading: true });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTex = { value: texture };
    sh.uniforms.uScale = { value: Array.from({ length: count }, (_, i) => GROUND_SCALE[i as Tex] ?? 1) };
    sh.uniforms.uLit = LIT;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>
        attribute vec3 tint; attribute float layer; ${ground ? `uniform float uScale[${count}];` : "attribute vec2 wuv;"}
        varying vec2 vW; varying vec3 vPlace; varying vec3 vTint; flat varying float vLayer;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vPlace = (modelMatrix * vec4(position, 1.0)).xyz; vLayer = layer; vTint = pow(tint, vec3(2.2));
        ${ground ? "vW = (modelMatrix * vec4(position, 1.0)).xz / uScale[int(layer + 0.5)];" : "vW = wuv;"}`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
        precision highp sampler2DArray; uniform sampler2DArray uTex;
        varying vec2 vW; varying vec3 vPlace; varying vec3 vTint; flat varying float vLayer; uniform float uLit;${noise}`)
      .replace("#include <map_fragment>", `
        vec4 tx = texture(uTex, vec3(vW, floor(vLayer + 0.5)));
        ${ground ? `
        if (vLayer < 0.5) {
          // tierra con manchas de hierba seca
          float dry = smoothstep(0.42, 0.62, vnoise(vPlace.xz * 0.07) * 0.65 + vnoise(vPlace.xz * 0.45) * 0.35);
          tx.rgb = mix(tx.rgb, texture(uTex, vec3(vPlace.xz / 3.5, ${Tex.DryGrass}.0)).rgb, dry * 0.5) * vec3(1.06, 1.0, 0.9);
        }
        tx.rgb *= 0.88 + 0.22 * vnoise(vPlace.xz * 0.19);` : ""}
        diffuseColor.rgb *= tx.rgb * mix(vec3(1.0), vTint, tx.a);`)
      // de noche se encienden algunos cristales: los reconoce por ser azulados y no teñirse
      .replace("#include <emissivemap_fragment>", ground ? "" : `
        if (uLit > 0.0 && tx.a < 0.5 && tx.b > tx.r * 1.7 && vLayer != ${Tex.Solar}.0) {
          // cada cristal decide por su módulo de fachada, su planta y la zona
          vec2 room = floor(vec2(vW.x * 2.0, vW.y)) + floor(vPlace.xz / 37.0) * 5.0;
          float r = hash21(room * 0.137);
          totalEmissiveRadiance += step(r, uLit) * mix(vec3(1.0, 0.5, 0.14), vec3(1.0, 0.72, 0.36), step(0.7, fract(r * 91.7))) * (0.55 + tx.g);
        }`);
  };
  mat.customProgramCacheKey = () => (ground ? "ground" : "building");
  return mat;
}
