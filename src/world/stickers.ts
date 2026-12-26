import * as THREE from "three";
import { random } from "../core/math";
import type { Ramp, Sticker } from "../map/edits";
import { spotOf } from "../map/ramps";
import type { Pt } from "../map/shapes";
import { RAISE, type Terrain } from "./data";
import { Layer } from "./layer";

const S = 256;
type Ctx = CanvasRenderingContext2D;
type Painter = (g: Ctx, rnd: () => number) => void;
const grey = (v: number, a = 1) => `rgba(${v},${v},${v},${a})`;
/** Salpica de puntos para que no parezca plástico. */
const grain = (g: Ctx, rnd: () => number, n: number, amp: number) => { for (let i = 0; i < n; i++) { const v = rnd() > 0.5 ? 255 : 0; g.fillStyle = grey(v, rnd() * amp); g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 3, 1 + rnd() * 3); } };
/** Gasta la pintura: borra motas de lo ya dibujado. */
const wear = (g: Ctx, rnd: () => number, n = 900) => { g.globalCompositeOperation = "destination-out"; for (let i = 0; i < n; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.55})`; const r = rnd() * 3.2; g.fillRect(rnd() * S, rnd() * S, r, r); } g.globalCompositeOperation = "source-over"; };
const PAINT = "#eceae2";
const poly = (g: Ctx, p: number[][]) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
/** Texto que llena la pegatina, a lo alto y a lo ancho. */
const words = (g: Ctx, text: string) => { g.fillStyle = PAINT; g.font = "700 100px Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "alphabetic"; const m = g.measureText(text), h = m.actualBoundingBoxAscent; g.save(); g.translate(S / 2, S - 8); g.scale((S - 12) / m.width, (S - 16) / h); g.fillText(text, 0, 0); g.restore(); };
/** Plancha de hierro con su marco y relieve de cuadros. */
const plate = (g: Ctx, rnd: () => number, x: number, y: number, w: number, h: number, step: number) => {
  g.fillStyle = "#3d3c3a"; g.fillRect(x, y, w, h); g.fillStyle = "#6f6c66"; g.fillRect(x + 7, y + 7, w - 14, h - 14);
  for (let i = x + 14; i < x + w - 12; i += step) for (let j = y + 14; j < y + h - 12; j += step) { g.fillStyle = grey(70 + rnd() * 18); g.fillRect(i, j, step * 0.62, step * 0.62); g.fillStyle = grey(150, 0.5); g.fillRect(i, j, step * 0.62, 2); }
};
const label = (g: Ctx, x: number, y: number, w: number, h: number) => { g.fillStyle = "#8b8780"; g.fillRect(x, y, w, h); g.fillStyle = "#55524d"; for (let i = 0; i < 4; i++) g.fillRect(x + w * (0.16 + i * 0.18), y + h * 0.3, w * 0.1, h * 0.4); };
/** Ladrillos a media llaga. */
const bricks = (g: Ctx, rnd: () => number, tone: [number, number, number], rows: number, cols: number) => {
  const h = S / rows, w = S / cols; g.fillStyle = `rgb(${tone.map((v) => v * 0.68).join()})`; g.fillRect(0, 0, S, S);
  for (let j = 0; j < rows; j++) for (let i = -1; i <= cols; i++) { const k = 0.93 + ((i * 7 + j * 13 + 70) % 5) * 0.03; g.fillStyle = `rgb(${tone.map((v) => Math.min(255, v * k)).join()})`; g.fillRect((i + (j % 2) / 2) * w + 2, j * h + 2, w - 4, h - 4); }
  grain(g, rnd, 1400, 0.1);
};

/** Dibujos, en el orden de las capas de su textura. */
const PAINTERS = {
  redonda: (g, rnd) => {
    const disc = (r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(128, 128, r, 0, 7); g.fill(); };
    disc(127, "#4a4845"); disc(118, "#2e2d2c"); disc(113, "#6a6761");
    for (let r = 100; r > 22; r -= 17) for (let k = 0, n = Math.round((r * 6.28) / 17); k < n; k++) { const a = (k / n) * 6.283 + r; g.save(); g.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); g.rotate(a); g.fillStyle = grey(66 + rnd() * 14); g.fillRect(-5.5, -5.5, 11, 11); g.fillStyle = grey(165, 0.45); g.fillRect(-5.5, -5.5, 11, 2); g.restore(); }
    disc(21, "#59564f"); disc(15, "#7c786f"); disc(5, "#2b2a28"); g.fillStyle = "#1e1d1c"; g.fillRect(28, 122, 14, 10); g.fillRect(214, 122, 14, 10);
  },
  cuadrada: (g, rnd) => { plate(g, rnd, 0, 0, S, S, 20); label(g, 84, 106, 88, 44); },
  doble: (g, rnd) => { plate(g, rnd, 0, 0, 128, S, 15); plate(g, rnd, 128, 0, 128, S, 15); label(g, 40, 108, 48, 36); label(g, 168, 108, 48, 36); },
  rejilla: (g) => { g.fillStyle = "#4b4a47"; g.fillRect(0, 0, S, S); g.fillStyle = "#77736c"; g.fillRect(8, 8, S - 16, S - 16); g.fillStyle = "#0d0d0e"; for (let i = 0; i < 9; i++) for (const y of [20, 136]) g.fillRect(22 + i * 24, y, 13, 100); },
  canal: (g) => { g.fillStyle = "#6d6a64"; g.fillRect(0, 0, S, S); g.fillStyle = "#101011"; for (let i = 0; i < 8; i++) g.fillRect(6 + i * 32, 34, 18, S - 68); g.fillStyle = grey(200, 0.25); g.fillRect(0, 0, S, 8); },
  agua: (g, rnd) => { g.fillStyle = "#3d3c3a"; g.fillRect(0, 0, S, S); g.fillStyle = "#77746d"; g.fillRect(14, 14, S - 28, S - 28); g.fillStyle = "#4b4945"; g.font = "700 150px Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("A", 128, 136); grain(g, rnd, 500, 0.16); },
  alcorque: (g, rnd) => { g.fillStyle = "#b3aa9b"; g.fillRect(0, 0, S, S); g.fillStyle = "#6a5138"; g.fillRect(20, 20, S - 40, S - 40); for (let i = 0; i < 900; i++) { const k = 0.6 + rnd() * 0.8; g.fillStyle = `rgb(${106 * k},${81 * k},${56 * k})`; g.fillRect(20 + rnd() * (S - 46), 20 + rnd() * (S - 46), 2 + rnd() * 5, 2 + rnd() * 5); } for (let i = 0; i < 26; i++) { g.fillStyle = ["#a0843f", "#7d8a48", "#8c6a34"][i % 3]; g.fillRect(24 + rnd() * 200, 24 + rnd() * 200, 7, 4); } },
  // baldosas para quien no ve: botones donde se cruza y acanalada para llegar
  botones: (g, rnd) => { g.fillStyle = "#c9938a"; g.fillRect(0, 0, S, S); grain(g, rnd, 1500, 0.12); g.fillStyle = "#a87268"; g.fillRect(0, 0, S, 2); g.fillRect(0, 0, 2, S); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = 32 + i * 64, y = 32 + j * 64; g.fillStyle = "rgba(70,30,26,.55)"; g.beginPath(); g.arc(x + 4, y + 5, 17, 0, 7); g.fill(); g.fillStyle = "#dba99f"; g.beginPath(); g.arc(x, y, 16, 0, 7); g.fill(); } },
  estrias: (g, rnd) => { g.fillStyle = "#c9938a"; g.fillRect(0, 0, S, S); for (let i = 0; i < 6; i++) { g.fillStyle = "rgba(80,34,30,.5)"; g.fillRect(i * 42.67 + 27, 0, 8, S); g.fillStyle = "#dba99f"; g.fillRect(i * 42.67 + 6, 0, 21, S); } g.fillStyle = "rgba(90,44,38,.6)"; g.fillRect(0, 0, S, 4); grain(g, rnd, 1200, 0.1); },
  adoquin: (g, rnd) => bricks(g, rnd, [196, 187, 164], 8, 4),
  adoquin_rojo: (g, rnd) => bricks(g, rnd, [172, 104, 92], 8, 4),
  amarillo: (g, rnd) => { g.fillStyle = "#deb24a"; g.fillRect(0, 0, S, S); grain(g, rnd, 1600, 0.16); g.fillStyle = "rgba(70,60,40,.6)"; g.fillRect(0, 0, 4, S); },
  piedra: (g, rnd) => { g.fillStyle = "#b9b4a9"; g.fillRect(0, 0, S, S); grain(g, rnd, 1600, 0.14); g.fillStyle = "rgba(60,58,52,.6)"; g.fillRect(0, 0, 4, S); },
  rojo: (g, rnd) => { g.fillStyle = "#a3473b"; g.fillRect(0, 0, S, S); grain(g, rnd, 3000, 0.14); },
  blanco: (g, rnd) => { g.fillStyle = PAINT; g.fillRect(0, 0, S, S); wear(g, rnd, 1200); },
  dientes: (g, rnd) => { g.fillStyle = PAINT; poly(g, [[28, S], [228, S], [128, 0]]); wear(g, rnd); },
  recta: (g, rnd) => { g.fillStyle = PAINT; poly(g, [[104, S], [152, S], [152, 108], [216, 108], [128, 0], [40, 108], [104, 108]]); wear(g, rnd); },
  derecha: (g, rnd) => { g.fillStyle = PAINT; poly(g, [[44, S], [100, S], [100, 112], [150, 112], [150, 168], [244, 84], [150, 0], [150, 58], [44, 58]]); wear(g, rnd); },
  recta_derecha: (g, rnd) => { g.fillStyle = PAINT; poly(g, [[52, S], [92, S], [92, 178], [168, 178], [168, 214], [248, 150], [168, 88], [168, 126], [92, 126], [92, 92], [136, 92], [72, 0], [8, 92], [52, 92]]); wear(g, rnd); },
  stop: (g, rnd) => { words(g, "STOP"); wear(g, rnd); },
  ceda: (g, rnd) => { g.fillStyle = PAINT; poly(g, [[8, 4], [248, 4], [128, 252]]); g.globalCompositeOperation = "destination-out"; poly(g, [[58, 34], [198, 34], [128, 178]]); g.globalCompositeOperation = "source-over"; wear(g, rnd); },
  treinta: (g, rnd) => { g.fillStyle = "#b53127"; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill(); g.fillStyle = PAINT; g.beginPath(); g.arc(128, 128, 98, 0, 7); g.fill(); g.fillStyle = "#1c1c1c"; g.font = "700 118px Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("30", 128, 134); wear(g, rnd); },
  bus: (g, rnd) => { words(g, "BUS"); wear(g, rnd); },
  taxi: (g, rnd) => { words(g, "TAXI"); wear(g, rnd); },
  bici: (g, rnd) => { g.strokeStyle = PAINT; g.lineWidth = 13; g.lineJoin = g.lineCap = "round"; for (const x of [58, 198]) { g.beginPath(); g.arc(x, 170, 46, 0, 7); g.stroke(); } g.beginPath(); g.moveTo(58, 170); g.lineTo(98, 92); g.lineTo(176, 92); g.lineTo(122, 170); g.closePath(); g.moveTo(122, 170); g.lineTo(90, 74); g.moveTo(72, 70); g.lineTo(108, 70); g.moveTo(198, 170); g.lineTo(168, 58); g.lineTo(198, 52); g.stroke(); wear(g, rnd); },
  accesible: (g, rnd) => { g.fillStyle = "#2a62ab"; g.fillRect(0, 0, S, S); g.strokeStyle = g.fillStyle = PAINT; g.lineWidth = 17; g.lineCap = g.lineJoin = "round"; g.beginPath(); g.arc(112, 50, 19, 0, 7); g.fill(); g.beginPath(); g.moveTo(112, 84); g.lineTo(116, 146); g.lineTo(168, 146); g.lineTo(190, 206); g.moveTo(114, 110); g.lineTo(160, 110); g.stroke(); g.beginPath(); g.arc(112, 166, 54, 0.35, 4.1); g.stroke(); wear(g, rnd, 700); },
  // lo que deja el uso
  aceite: (g, rnd) => { for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, r = rnd() * 62, q = g.createRadialGradient(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 0, 128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 26 + rnd() * 34); q.addColorStop(0, "rgba(22,20,20,.3)"); q.addColorStop(1, "rgba(22,20,20,0)"); g.fillStyle = q; g.fillRect(0, 0, S, S); } },
  parche: (g, rnd) => { g.fillStyle = "#3b3b3d"; poly(g, [[8, 14], [120, 6], [246, 16], [250, 130], [242, 248], [118, 244], [12, 250], [5, 122]]); grain(g, rnd, 3500, 0.13); g.strokeStyle = "rgba(18,18,20,.8)"; g.lineWidth = 7; g.strokeRect(10, 12, S - 20, S - 22); },
  grieta: (g, rnd) => { g.strokeStyle = "rgba(20,20,22,.8)"; g.lineCap = "round"; const run = (x: number, y: number, a: number, n: number, w: number) => { for (let i = 0; i < n; i++) { const nx = x + Math.cos(a) * 15, ny = y + Math.sin(a) * 15; g.lineWidth = w * (1 - (i / n) * 0.6); g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; a += (rnd() - 0.5) * 1.1; if (rnd() < 0.16 && w > 2) run(x, y, a + (rnd() > 0.5 ? 0.9 : -0.9), n * 0.4, w * 0.6); } }; run(6, 128, 0, 17, 5); },
  hojas: (g, rnd) => { for (let i = 0; i < 90; i++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 118; g.save(); g.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); g.rotate(rnd() * 6.28); g.fillStyle = ["#b08a3e", "#8d6a2f", "#c7a455", "#7f8440"][i % 4]; g.beginPath(); g.ellipse(0, 0, 8, 3.6, 0, 0, 7); g.fill(); g.restore(); } },
} satisfies Record<string, Painter>;
type Ink = keyof typeof PAINTERS;
const INKS = Object.keys(PAINTERS) as Ink[];

/** Pegatina del catálogo: nombre, dibujo y medidas; las baldosas se repiten cada `tile` metros en lugar de estirarse. */
interface Kind { n: string; ink: Ink; w: number; l: number; tile?: number; /** Dibujo al revés, de izquierda a derecha. */ flip?: boolean }
export const STICKERS: Record<string, Kind> = {
  redonda: { n: "Alcantarilla", ink: "redonda", w: 0.8, l: 0.8 }, cuadrada: { n: "Tapa cuadrada", ink: "cuadrada", w: 0.6, l: 0.6 }, doble: { n: "Registro doble", ink: "doble", w: 1.3, l: 0.7 }, agua: { n: "Llave de agua", ink: "agua", w: 0.25, l: 0.25 }, rejilla: { n: "Sumidero", ink: "rejilla", w: 0.75, l: 0.4 }, canal: { n: "Canaleta", ink: "canal", w: 3, l: 0.25, tile: 0.5 }, alcorque: { n: "Alcorque", ink: "alcorque", w: 1.1, l: 1.1 },
  botones: { n: "Baldosa de botones", ink: "botones", w: 1.6, l: 0.8, tile: 0.4 }, estrias: { n: "Baldosa guía", ink: "estrias", w: 0.8, l: 2.4, tile: 0.4 }, adoquin: { n: "Adoquín claro", ink: "adoquin", w: 2, l: 2, tile: 0.8 }, adoquin_rojo: { n: "Adoquín rojo", ink: "adoquin_rojo", w: 2, l: 2, tile: 0.8 }, bordillo: { n: "Raya amarilla", ink: "amarillo", w: 4, l: 0.15, tile: 1 },
  recta: { n: "Flecha recta", ink: "recta", w: 0.9, l: 3.6 }, derecha: { n: "Flecha derecha", ink: "derecha", w: 1.3, l: 3.2 }, izquierda: { n: "Flecha izquierda", ink: "derecha", w: 1.3, l: 3.2, flip: true }, recta_derecha: { n: "Recta y derecha", ink: "recta_derecha", w: 1.5, l: 3.8 }, recta_izquierda: { n: "Recta e izquierda", ink: "recta_derecha", w: 1.5, l: 3.8, flip: true },
  stop: { n: "Stop", ink: "stop", w: 2.2, l: 1.8 }, ceda: { n: "Ceda el paso", ink: "ceda", w: 1.4, l: 3 }, treinta: { n: "Zona 30", ink: "treinta", w: 1.6, l: 2.4 }, bus: { n: "Bus", ink: "bus", w: 2.2, l: 1.8 }, taxi: { n: "Taxi", ink: "taxi", w: 2.2, l: 1.8 }, bici: { n: "Bicicleta", ink: "bici", w: 1.3, l: 1.6 }, accesible: { n: "Plaza accesible", ink: "accesible", w: 1.4, l: 1.4 },
  aceite: { n: "Mancha de aceite", ink: "aceite", w: 1.6, l: 1.4 }, parche: { n: "Parche de asfalto", ink: "parche", w: 2.2, l: 1.6 }, grieta: { n: "Grieta", ink: "grieta", w: 3, l: 2 }, hojas: { n: "Hojas secas", ink: "hojas", w: 1.8, l: 1.8 },
};
/** El catálogo, por grupos. */
export const SHEETS: [string, string[]][] = [
  ["Tapas y rejillas", ["redonda", "cuadrada", "doble", "agua", "rejilla", "canal", "alcorque"]], ["Pavimento", ["botones", "estrias", "adoquin", "adoquin_rojo", "bordillo"]],
  ["Señales pintadas", ["recta", "derecha", "izquierda", "recta_derecha", "recta_izquierda", "stop", "ceda", "treinta", "bus", "taxi", "bici", "accesible"]], ["Desgaste", ["aceite", "parche", "grieta", "hojas"]],
];

let drawn: THREE.DataArrayTexture | null = null;
/** Todos los dibujos, uno por capa. */
function sheet() {
  if (drawn) return drawn;
  const data = new Uint8Array(S * S * 4 * INKS.length), c = Object.assign(document.createElement("canvas"), { width: S, height: S }), g = c.getContext("2d", { willReadFrequently: true })!;
  INKS.forEach((k, i) => { g.globalCompositeOperation = "source-over"; g.clearRect(0, 0, S, S); PAINTERS[k](g, random(i * 31 + 7)); data.set(g.getImageData(0, 0, S, S).data, i * S * S * 4); });
  const t = (drawn = new THREE.DataArrayTexture(data, S, S, INKS.length));
  Object.assign(t, { colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
  return t;
}
/** Dibujo de una pegatina, para el catálogo. */
export function portrait(k: string): string {
  const { ink, flip, tile, w, l } = STICKERS[k], c = Object.assign(document.createElement("canvas"), { width: 132, height: 96 }), g = c.getContext("2d")!, one = Object.assign(document.createElement("canvas"), { width: S, height: S }), h = one.getContext("2d", { willReadFrequently: true })!;
  g.fillStyle = "#77787a"; g.fillRect(0, 0, 132, 96);
  h.putImageData(new ImageData(new Uint8ClampedArray((sheet().image.data as Uint8Array).slice(INKS.indexOf(ink) * S * S * 4, (INKS.indexOf(ink) + 1) * S * S * 4)), S, S), 0, 0);
  const fit = Math.min(116 / w, 84 / l), W = w * fit, H = l * fit;
  g.translate(66, 48); if (flip) g.scale(-1, 1);
  if (tile) for (let x = 0; x < Math.min(8, w / tile); x++) for (let y = 0; y < Math.min(8, l / tile); y++) { const q = tile * fit, a = Math.min(q, W - x * q), b = Math.min(q, H - y * q); g.drawImage(one, 0, 0, (S * a) / q, (S * b) / q, x * q - W / 2, y * q - H / 2, a, b); }
  else g.drawImage(one, -W / 2, -H / 2, W, H);
  return c.toDataURL("image/webp", 0.85);
}

function material() {
  const mat = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, flatShading: true });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uInk = { value: sheet() };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 suv; attribute float ink; varying vec2 vS; flat varying float vInk;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvS = suv; vInk = ink;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uInk; varying vec2 vS; flat varying float vInk;").replace("#include <map_fragment>", "diffuseColor *= texture(uInk, vec3(vS, floor(vInk + 0.5)));\nif (diffuseColor.a < 0.02) discard;");
  };
  mat.customProgramCacheKey = () => "sticker";
  return mat;
}

export type Decal = Sticker | Ramp;
const UP = 0.055, CHUNK = 120;
/** Pegatinas y revestimiento de los vados: láminas que siguen el suelo. */
export function stickerLayer(terrain: Terrain) {
  const mat = material();
  const layer = new Layer<Decal>({ add: () => 0, remove: () => {} }, (d) => `${Math.floor(d.x / CHUNK)},${Math.floor(d.z / CHUNK)}`, (d) => [[d.x, d.z]], (list) => {
    const pos: number[] = [], uv: number[] = [], ink: number[] = [], idx: number[] = [];
    // las señales van encima de los vados
    for (const d of [...list].sort((a, b) => +(b.t === "rampa") - +(a.t === "rampa"))) {
      const road = d.t === "rampa" ? d.k === "elevado" : terrain.height(d.x, d.z) - terrain.bare(d.x, d.z) < terrain.rise(d.x, d.z, true) + RAISE / 2, floor = (x: number, z: number) => terrain.bare(x, z) + (road ? 0 : RAISE) + terrain.rise(x, z, road) + UP;
      /** Cuadrilátero en medidas de la pieza, troceado para que siga la cuesta. */
      const lay = (k: Ink, p: [Pt, Pt, Pt, Pt], at: (u: number, v: number) => Pt, step: number) => {
        const size = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]), n = Math.min(40, Math.max(1, Math.ceil(Math.max(size(p[0], p[1]), size(p[3], p[2])) / step))), m = Math.min(40, Math.max(1, Math.ceil(Math.max(size(p[1], p[2]), size(p[0], p[3])) / step))), from = pos.length / 3;
        for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
          const s = i / n, t = j / m, mix = (c: 0 | 1) => (p[0][c] * (1 - s) + p[1][c] * s) * (1 - t) + (p[3][c] * (1 - s) + p[2][c] * s) * t, u = mix(0), v = mix(1), [x, z] = spotOf(d, u, v);
          pos.push(x, floor(x, z), z); uv.push(...at(u, v)); ink.push(INKS.indexOf(k));
        }
        for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = from + j * (n + 1) + i, b = a + n + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      };
      const rect = (u0: number, u1: number, v0: number, v1: number): [Pt, Pt, Pt, Pt] => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], tiled = (size: number) => (u: number, v: number): Pt => [u / size, v / size];
      if (d.t === "pegatina") {
        const k = STICKERS[d.k];
        if (!k) continue;
        const near = Math.abs(terrain.rise(d.x, d.z, road)) > 0.001 || d.w + d.l > 3;
        // de frente a quien circula: arriba queda lo más lejano, hacia +v
        lay(k.ink, rect(-d.w / 2, d.w / 2, -d.l / 2, d.l / 2), k.tile ? (u, v) => [(u + d.w / 2) / k.tile!, k.ink === "canal" || k.ink === "amarillo" ? (v + d.l / 2) / d.l : (v + d.l / 2) / k.tile!] : (u, v) => [(k.flip ? -1 : 1) * -(u / d.w) + 0.5, 0.5 - v / d.l], near ? 0.3 : 1);
      } else if (d.k === "vado") {
        const h = d.w / 2, o = h + d.r, cap = Math.min(0.16, d.d / 2), stud = d.studs ? Math.min(d.d, cap + 0.8) : cap, side = (v: number) => h + d.r * (1 - v / d.d);
        for (const k of [-1, 1]) lay("adoquin_rojo", [[k * h, cap], [k * side(cap), cap], [k * side(d.d), d.d], [k * h, d.d]], tiled(0.8), 0.3);
        if (stud < d.d) lay("adoquin", rect(-h, h, stud, d.d), tiled(0.8), 0.3);
        if (d.studs) lay("botones", rect(-h, h, cap, stud), tiled(0.4), 0.3);
        if (d.g) lay("estrias", rect(-0.6, 0.6, d.d, d.d + d.g), tiled(0.4), 0.5);
        const edge = d.c === "amarillo" ? "amarillo" : "piedra";
        for (const [a, b] of [[-o, -h], [-h, h], [h, o]]) lay(edge, rect(a, b, 0, cap), (u, v) => [u, v / cap], 0.3);
      } else {
        const h = d.w / 2, m = d.d / 2, e = m + d.r, top = d.c === "rojo" ? "rojo" : d.c === "adoquin" ? "adoquin_rojo" : null;
        if (top) { lay(top, rect(-h, h, -m, m), tiled(0.8), 0.5); if (top !== "rojo") for (const k of [-1, 1]) lay(top, rect(-h, h, k > 0 ? m : -e, k > 0 ? e : -m), tiled(0.8), 0.5); }
        if (d.zebra) for (let n = Math.max(1, Math.floor(d.w)), i = 0; i < n; i++) { const u = -h + ((i + 0.5) * d.w) / n; lay("blanco", rect(u - 0.25, u + 0.25, 0.15 - m, m - 0.15), tiled(1), 0.6); }
        // los dientes apuntan hacia arriba de la rampa
        const n = Math.max(2, Math.round(d.w / 0.9)), w = d.w / n;
        for (const k of [-1, 1]) lay("dientes", rect(-h, h, k > 0 ? m : -e, k > 0 ? e : -m), (u, v) => [(u + h) / w, (Math.abs(v) - m) / d.r], 0.4);
      }
    }
    if (!idx.length) return [];
    // las piezas en espejo salen boca abajo: se les da la vuelta
    for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3]; if ((pos[b + 2] - pos[a + 2]) * (pos[c] - pos[a]) - (pos[b] - pos[a]) * (pos[c + 2] - pos[a + 2]) < 0) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("suv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("ink", new THREE.Float32BufferAttribute(ink, 1)); g.setIndex(idx);
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true; mesh.renderOrder = -1; mesh.userData.own = true; mesh.userData.limit = 240;
    return [mesh];
  });
  return { group: layer.group, set: (list: Decal[], stale?: Parameters<typeof layer.set>[1]) => layer.set(list, stale) };
}
