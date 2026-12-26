import type { Box } from "../map/shapes";
import { venueAt } from "./venues";

/** Lectura de los ficheros generados por tools/build.py. Posiciones en metros locales: x = este, z = sur. */
export interface Edge { a: number; b: number; p: number[]; w: number; o: number; c: string; n: string; l: number; u: number; /** Acaba en una valla de corte. */ x?: number; /** Sin coches sueltos junto al bordillo: su aparcamiento está puesto a mano. */ k?: number; /** Quitada: conserva su sitio en la lista, pero no existe. */ gone?: number }
export interface Building {
  r: number[][]; g: number; t: number; f: number; k: number; c: [number, number, number]; s: number; e: number; b?: number; n?: string;
  /** Por arista: 1 medianera, 2 fachada a un patio interior, 3 medianera que ha quedado a la vista. */
  p?: number[];
  /** Medianeras levantadas desde el suelo: él o un vecino ya no tienen el alto que tenían. */
  bare?: 1;
  /** De un edificio cambiado de forma o de sitio: su clave y cómo era. */
  key?: string; from?: Building;
  /** Estilo compartido por toda la promoción. */
  y?: number;
  /** Fachada de la promoción (looks.ts) y planta del casetón de cubierta (m). */
  l?: string; x?: number[];
  /** Tejado a cuatro aguas: vértices (x, z en dm; alto sobre el alero en cm) e índices. */
  q?: [number[], number[]];
  /** De un tejado puesto a mano: es una azotea aunque el mapa le diera otra cosa; o vuela, y se le ve la cara de abajo. */
  flat?: 1; open?: 1;
  /** De uno elevado o bajado a mano: altura en la que empieza su fachada, y si debajo queda hueco. */
  sill?: number; air?: 1;
  /** Lo que ha girado, en radianes. */
  spin?: number;
  /** Piezas de edificios singulares (tools/sites.json): remates de muro bajo la cubierta [x, z, alto]·2, material de cubierta, color de muro, pretil y pilares [x, z, suelo]. */
  u?: number[]; m?: string; w?: string; a?: number; o?: number[]; /** Color de los pilares, que entonces son de acero y más finos. */ oc?: string;
}
export interface Sign { /** Metros que ha subido con su edificio. */ y?: number; /** Fila, para no pisar a otro rótulo. */ u: number; n: string; x: number; z: number; a: number; w: number; c: string; r: number }
/** Tablero elevado: eje, altura por punto, ancho y tramo de vano abierto (índices). */
export interface Deck { p: number[]; y: number[]; w: number; o: [number, number]; /** Pasarela peatonal: 1 tablero cubierto, 2 rampa o escalera. */ foot?: number }
/** Volumen de cubierta de un edificio emblemático: planta en metros, base y alto (0 = solo color). */
export interface Solid { r: number[]; y: number; h: number; c: [number, number, number]; m: string; /** Color de la tapa si no es el de los lados. */ top?: [number, number, number]; /** Con ventanas a los lados. */ w?: number }
/** Cuerpo de revolución elíptico: perfil de [escala, altura]. */
export interface Round { x: number; z: number; y: number; a: number; rx: number; rz: number; tex: string; c: [number, number, number]; p: [number, number][] }
/** Muro con letras, visto de a (izquierda) a b (derecha). */
export interface Letters { t: string; /** Color del muro y línea pequeña al pie. */ c: string; s?: string; a: [number, number]; b: [number, number]; h: number; y: number }
export interface WorldInfo {
  /** Cerramientos: tipo y polilínea en decímetros. */
  fences: [number, number[]][];
  /** Mobiliario suelto: tipo, x, z (dm) y ángulo. */
  extras: [string, number, number, number][];
  landmarks: { solids: Solid[]; basins: { x: number; z: number; r: number; y: number }[]; rounds: Round[]; letters: Letters[] };
  /** Pantallas pintadas: x, z y suelo de cada extremo. */
  murals: number[][];
  /** Letras sueltas sobre una fachada, vistas de a (izquierda) a b (derecha). */
  words: { t: string; a: [number, number]; b: [number, number]; y: number; h: number; c: string }[];
  decks: Deck[];
  /** Líneas de alta tensión: apoyos en decímetros. */
  pylons: number[][];
  /** Barandillas de la pasarela: x, z, altura del suelo en cada extremo. */
  rails: number[][];
  /** Origen de las coordenadas locales en ETRS89 / UTM 30N. */ origin: [number, number]; west: number; north: number; size: [number, number]; cell: number; sector: number; playable: [number, number][];
  nodes: [number, number][]; edges: Edge[]; props: [string, number, number, string][]; metro: [string, number, number, string][];
  signs: Sign[]; /** Coches que llenan los aparcamientos: x, z (dm), rumbo (milésimas) y semilla. */
  cars: Int16Array; sectors: [number, number, number][]; parks: [string, number, number][];
  /** Zonas con nombre propio: rótulo, contorno en decímetros y color de sus pistas en el mapa. */
  places: [string, number, number, number[], string][];
}

async function inflate(name: string): Promise<ArrayBuffer> {
  const res = await fetch(`${import.meta.env.BASE_URL}world/${name}`);
  if (!res.ok || !res.body) throw new Error(`No se pudo cargar ${name} (${res.status})`);
  return new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

const json = async <T>(name: string): Promise<T> => JSON.parse(new TextDecoder().decode(await inflate(name)));

export interface GroundData { vertices: ArrayBuffer; count: number; index: Uint16Array | Uint32Array }

export async function loadGround(ix: number, iy: number): Promise<GroundData> {
  const buf = await inflate(`g_${ix}_${iy}.bin`);
  const [count, indices] = new Uint32Array(buf, 0, 2);
  const end = 8 + count * 12;
  return { vertices: buf.slice(8, end), count, index: count < 65536 ? new Uint16Array(buf, end, indices) : new Uint32Array(buf.slice(end)) };
}
export const loadBuildings = (ix: number, iy: number) => json<Building[]>(`b_${ix}_${iy}.bin`);

export const RAISE = 0.12;
export const enum Surface { Base, Asphalt, Sidewalk, Grass, Plaza, Pitch, Water, Track, Cycle, Rail, /** Marcas viales y canto del bordillo: solo en la malla. */ Paint, Kerb, /** Descampado con hierba seca. */ Wild = 12, /** Patio o terraza junto a una casa. */ Yard, /** Hierba alta, verde o seca: en la malla, césped. */ Meadow, Straw }

/** Altura y tipo de suelo en cualquier punto. Interpola igual que la malla generada. */
export class Terrain {
  constructor(private h: Uint16Array, readonly classes: Uint8Array, readonly info: WorldInfo) {}


  /** Copia de las zonas del mapa de clases que se han cambiado a mano, por su esquina. */
  private saved = new Map<string, { x0: number; z0: number; w: number; h: number; data: Uint8Array }>();
  private window(x0: number, z0: number, w: number, h: number, visit: (i: number, k: number) => void) {
    const c = x0 - this.info.west, r = z0 - this.info.north, [W, H] = this.info.size;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (r + j >= 0 && r + j < H && c + i >= 0 && c + i < W) visit((r + j) * W + c + i, j * w + i);
  }
  /** Zona del mapa de clases como estaba al generarlo. */
  restore({ x0, z0 }: { x0: number; z0: number }) { const s = this.saved.get(`${x0},${z0}`); if (s) this.window(s.x0, s.z0, s.w, s.h, (i, k) => { this.classes[i] = s.data[k]; }); }
  /** Prepara una zona para cambiarla: guarda el original y devuelve cómo leer y escribir en ella. */
  patch({ x0, z0, x1, z1 }: { x0: number; z0: number; x1: number; z1: number }) {
    const id = `${x0},${z0}`, w = x1 - x0, h = z1 - z0;
    if (!this.saved.has(id)) { const data = new Uint8Array(w * h); this.window(x0, z0, w, h, (i, k) => { data[k] = this.classes[i]; }); this.saved.set(id, { x0, z0, w, h, data }); }
    const W = this.info.size[0], at = (c: number, r: number) => (z0 - this.info.north + r) * W + x0 - this.info.west + c;
    const { data } = this.saved.get(id)!;
    return { get: (c: number, r: number) => this.classes[at(c, r)] as Surface, was: (c: number, r: number) => data[r * w + c] as Surface, set: (c: number, r: number, v: Surface) => { this.classes[at(c, r)] = v; } };
  }
  /** Clase del suelo antes de los cambios. */
  original(x: number, z: number): Surface {
    const { west, north, sector, size } = this.info, x0 = west + Math.floor((x - west) / sector) * sector, z0 = north + Math.floor((z - north) / sector) * sector, s = this.saved.get(`${x0},${z0}`), c = Math.floor(x), r = Math.floor(z);
    if (s) return s.data[(r - z0) * s.w + c - x0];
    if (c < west || r < north || c >= west + size[0] || r >= north + size[1]) return Surface.Base;
    return this.classes[(r - north) * size[0] + c - west];
  }

  /** Locales con interior: su suelo es llano y va por encima del terreno. */
  private indoors(x: number, z: number) { return venueAt(x, z)?.level; }

  private get nx() { return this.info.size[0] / this.info.cell + 1; }

  bare(x: number, z: number) {
    const { west, north, cell, size } = this.info;
    const nx = this.nx;
    const u = Math.min(Math.max((x - west) / cell, 0), size[0] / cell - 0.0001);
    const v = Math.min(Math.max((z - north) / cell, 0), size[1] / cell - 0.0001);
    const i = u | 0, j = v | 0, fu = u - i, fv = v - j, k = j * nx + i, h = this.h;
    const b = h[k + 1], c = h[k + nx];
    if (fu + fv <= 1) return (h[k] + (b - h[k]) * fu + (c - h[k]) * fv) / 100;
    const d = h[k + nx + 1];
    return (d + (c - d) * (1 - fu) + (b - d) * (1 - fv)) / 100;
  }

  /** Altura del tablero más alto que cubre el punto sin pasar de `limit`, o -Infinity. */
  deck(x: number, z: number, limit = Infinity) {
    let best = -Infinity;
    for (const d of this.info.decks) {
      const p = d.p, r = d.w / 2;
      for (let i = 0; i < d.y.length - 1; i++) {
        const ax = p[2 * i], az = p[2 * i + 1];
        if (Math.abs(x - ax) > r + 6 || Math.abs(z - az) > r + 6) continue;
        const dx = p[2 * i + 2] - ax, dz = p[2 * i + 3] - az, l2 = dx * dx + dz * dz || 1, t = ((x - ax) * dx + (z - az) * dz) / l2;
        const cap = d.foot ? r / Math.sqrt(l2) : 0.05; // los descansillos de la pasarela son cuadrados
        if (t < -cap || t > 1 + cap || Math.abs((x - ax) * dz - (z - az) * dx) > r * Math.sqrt(l2)) continue;
        const y = d.y[i] + (d.y[i + 1] - d.y[i]) * Math.min(1, Math.max(0, t));
        if (y > best && y < limit) best = y;
      }
    }
    return best;
  }

  private rises = new Map<number, { road: boolean; box: Box; at: (x: number, z: number) => number }[]>();
  /** Vados y pasos elevados puestos a mano. */
  lean(list: { road: boolean; box: Box; at: (x: number, z: number) => number }[]) {
    this.rises.clear();
    for (const r of list) for (let i = Math.floor(r.box.x0 / 16); i <= Math.floor(r.box.x1 / 16); i++) for (let j = Math.floor(r.box.z0 / 16); j <= Math.floor(r.box.z1 / 16); j++) { const k = i * 4099 + j, l = this.rises.get(k); if (l) l.push(r); else this.rises.set(k, [r]); }
  }
  /** Lo que sube o baja el suelo por un vado o un paso elevado. */
  rise(x: number, z: number, road: boolean) {
    let y = 0;
    if (this.rises.size) for (const r of this.rises.get(Math.floor(x / 16) * 4099 + Math.floor(z / 16)) ?? []) if (r.road === road && x > r.box.x0 && x < r.box.x1 && z > r.box.z0 && z < r.box.z1) y += r.at(x, z);
    return y;
  }

  /** Tipo de suelo; `y` es la altura de quien pregunta, para distinguir puente y paso inferior. */
  surface(x: number, z: number, y = -Infinity): Surface {
    if (y > -Infinity && this.deck(x, z, y + 1.2) > -Infinity) return Surface.Asphalt;
    if (this.indoors(x, z) !== undefined) return Surface.Yard;
    const c = Math.floor(x - this.info.west), r = Math.floor(z - this.info.north);
    if (c < 0 || r < 0 || c >= this.info.size[0] || r >= this.info.size[1]) return Surface.Base;
    return this.classes[r * this.info.size[0] + c];
  }

  height(x: number, z: number, y = -Infinity) {
    if (y > -Infinity) { const d = this.deck(x, z, y + 1.2); if (d > -Infinity) return d; }
    const s = this.surface(x, z), floor = this.indoors(x, z);
    if (floor !== undefined) return floor;
    const road = s === Surface.Asphalt || s === Surface.Rail;
    return this.bare(x, z) + (road ? 0 : RAISE) + this.rise(x, z, road);
  }
}

export async function loadWorld() {
  const [info, h, classes, trees, cars] = await Promise.all([
    json<WorldInfo>("world.bin"), inflate("terrain.bin"), inflate("classes.bin"), inflate("trees.bin"), inflate("cars.bin")]);
  info.cars = new Int16Array(cars);
  return { info, terrain: new Terrain(new Uint16Array(h), new Uint8Array(classes), info), trees: new Int16Array(trees) };
}
