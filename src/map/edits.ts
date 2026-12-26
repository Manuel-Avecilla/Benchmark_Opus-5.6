import { Surface } from "../world/data";
import { cleanDress, HEX, type Dress } from "../world/skins";
import { FARTHEST, STEEPEST, type Stops, type Turn } from "./shift";
import { readFigures, type Figure } from "./figures";
import type { Pt } from "./shapes";

/** Cambios hechos a mano sobre el mapa generado: lo que se quita, por su clave, y lo que se añade. Es lo que guarda y exporta el modo desarrollador. */
export interface Edits { v: 1; drop: string[]; add: Feature[]; /** Figuras hechas en el taller. */ figures?: Figure[] }
export const EMPTY: Edits = { v: 1, drop: [], add: [] };

/** Aparcamiento junto a la acera: ninguno, en línea, en batería o en ángulo. */
export type Bay = "no" | "linea" | "bateria" | "angulo";
/** Un lado de la calle. Lo que falta se queda como está en el mapa. */
export interface Side { bay?: Bay; walk?: number }
export type Ground = "acera" | "asfalto" | "hormigon" | "cesped" | "hierba" | "hierbaseca" | "tierra" | "descampado" | "plaza" | "patio" | "carrilbici" | "pista" | "agua";
export type Mark = "continua" | "discontinua" | "amarilla" | "cebra";

interface Base { id: string }
export interface Fence extends Base { t: "muro"; /** Tipo, en el orden de fences.ts. */ k: number; p: Pt[]; /** Alto, si no es el de su tipo. */ h?: number }
export interface Tree extends Base { t: "arbol"; /** Especie, en el orden de props.ts. */ k: number; x: number; z: number; /** Radio de copa. */ r: number }
export interface Item extends Base { t: "objeto"; k: string; x: number; z: number; a: number; /** Metros sobre el suelo, y cuántas veces su tamaño. */ y?: number; s?: number }
/** Suelo de una zona. Con `r` es una pincelada: `p` es su recorrido y `r`, su radio. «original» devuelve el que había en el mapa. */
export interface Zone extends Base { t: "suelo"; k: Ground | "original"; p: Pt[]; r?: number; /** Punta cuadrada, y lo que está girada. */ a?: number; /** Tono, si no es el de serie. */ c?: string; /** Modelo de baldosa o de firme; sin él, el de la calle más próxima. */ m?: number }
/** Cambios en una calle del mapa. */
export interface Road extends Base { t: "calle"; key: string; w?: number; l?: Side; r?: Side; /** Sentido: 0 doble, 1 y −1 único. */ one?: 0 | 1 | -1; /** Apartada de su sitio. */ shift?: Stops; /** Girada, entera o por partes. */ turn?: Turn[]; /** Las aceras van con ella en lugar de absorber la diferencia. */ carry?: 1; /** Metros que se le quitan al principio y al final. */ ends?: [number, number]; /** Suelo que queda en los trozos quitados. */ rest?: Ground; /** Calle quitada, y el suelo que queda en su lugar. */ gone?: Ground }
/** Calle nueva. */
export interface Street extends Base { t: "via"; p: Pt[]; w: number; l: Side; r: Side; one: 0 | 1 | -1; n: string }
/** Punto en que una calle del mapa se parte en dos: metros desde su principio, y dónde cae. */
export interface Split extends Base { t: "corte"; key: string; s: number; x: number; z: number }
/** Punto en que se juntan las calles que pasan por él. */
export interface Joint extends Base { t: "union"; x: number; z: number; /** A qué distancia puede pasar una calle para que se junte. */ r: number }
/** Plaza de aparcamiento quitada: centro, rumbo, ancho y fondo. */
export interface Bare extends Base {
  t: "plaza"; x: number; z: number; a: number; w: number; l: number;
  /** Lados sin otra plaza pegada, cuya raya sobra: 1, el derecho; 2, el izquierdo; 3, los dos. */ side?: number;
  /** Solo se va el coche: la plaza sigue, vacía. */ car?: 1; /** Suelo que se pone en su lugar. */ k?: Ground;
}
/** Relieve del suelo: un vado, que baja la acera hasta la calzada, o un paso elevado, que sube la calzada hasta la acera. */
export interface Ramp extends Base {
  t: "rampa"; k: "vado" | "elevado";
  /** Un vado se apoya en el bordillo y mira hacia la acera; un paso elevado va centrado en la calle y mira a lo largo de ella. */ x: number; z: number; a: number;
  /** Ancho llano, fondo y largo de cada rampa. */ w: number; d: number; r: number;
  /** Bordillo pintado en un vado; color de la meseta en un paso elevado. */ c?: "amarillo" | "rojo" | "adoquin";
  /** Baldosas de botones junto al bordillo. */ studs?: 1; /** Metros de baldosa acanalada que guían hasta él. */ g?: number; /** Franjas de paso de peatones. */ zebra?: 1;
}
/** Pegatina en el suelo: qué dibujo, dónde, girada cuánto y sus medidas. */
export interface Sticker extends Base { t: "pegatina"; k: string; x: number; z: number; a: number; w: number; l: number }
/** Fila de coches: la línea es el bordillo y las plazas salen hacia `side` (1, a la derecha de la marcha). */
export interface Row extends Base { t: "fila"; p: Pt[]; k: Exclude<Bay, "no">; side: 1 | -1; /** Parte de las plazas que está ocupada. */ full: number }
export interface Lot extends Base { t: "recinto"; p: Pt[]; full: number }
export interface Stroke extends Base { t: "marca"; k: Mark; p: Pt[] }
/** Zona en la que se borran las marcas viales; con `r`, una pasada de la goma. */
export interface Wipe extends Base { t: "borrado"; p: Pt[]; r?: number }
/** Forma de un tejado: azotea, a un agua, a dos, a cuatro, mansarda, bóveda y dientes de sierra. */
export type Slopes = "plano" | "una" | "dos" | "cuatro" | "mansarda" | "boveda" | "sierra";
/** Tejado puesto a mano. */
export interface Cap {
  k: Slopes; /** Metros que sube sobre el muro; en una azotea, el alto del pretil. */ h: number;
  /** Hacia dónde cae el agua, en grados; sin él, hacia la pared más larga. */ a?: number;
  /** Dónde está la cumbrera a dos aguas, de 0 a 1. */ s?: number; /** Lo que vuela el alero. */ v?: number;
}
/** Sobre pilares o en el aire. */
export type Foot = "pilares" | "aire";
/** Planta, sitio y alto de un edificio, si no son los del mapa. */
export interface Shape {
  /** Contorno y patios, en el sitio original. */ plan?: Pt[][]; /** Lo que se ha movido. */ move?: Pt;
  /** Metros que ha crecido, o menguado. */ high?: number; /** Metros que sube o baja entero, por sí solo o con el edificio en que se apoya. */ lift?: number;
  /** Grados que gira, a derechas visto desde arriba, alrededor del centro de su planta original. */ turn?: number;
  /** Lo que queda debajo si se ha elevado. Si no se dice, su muro llega hasta el suelo. */ foot?: Foot;
  /** Tejado, si no es el suyo. */ cap?: Cap;
  /** Edificio quitado, y el suelo que queda en su lugar. */ gone?: Ground;
}
/** De un edificio, solo lo que toca a su forma. */
export const formOf = ({ plan, move, turn, high, lift, foot, cap, gone }: Shape): Shape => ({ ...(plan ? { plan } : {}), ...(move ? { move } : {}), ...(turn ? { turn } : {}), ...(high ? { high } : {}), ...(lift ? { lift } : {}), ...(foot ? { foot } : {}), ...(cap ? { cap } : {}), ...(gone ? { gone } : {}) });
/** Aspecto y forma de un edificio del mapa. */
export interface Facade extends Base, Dress, Shape { t: "edificio"; key: string }
export type Feature = Fence | Tree | Item | Zone | Road | Street | Row | Lot | Stroke | Wipe | Facade | Split | Joint | Bare | Ramp | Sticker;

/** Lo más que sube un tejado. */
export const HIGHEST = 15;
/** Se guarda como contorno, no como línea. */
export const isClosed = (f: Feature) => (f.t === "suelo" && !f.r) || f.t === "recinto" || (f.t === "borrado" && !f.r);

/** Cómo se pone cada suelo: clase, clase del mapa de un metro si es otra, color base y modelo de pavimento (−1, el de la calle más próxima). */
export const GROUNDS: Record<Ground, { name: string; cls: Surface; floor?: Surface; color: [number, number, number]; variant: number; swatch: string }> = {
  acera: { name: "Acera", cls: Surface.Sidewalk, color: [153, 146, 136], variant: -1, swatch: "#d6cbb5" },
  asfalto: { name: "Asfalto", cls: Surface.Asphalt, color: [155, 138, 120], variant: -1, swatch: "#6f7176" },
  hormigon: { name: "Hormigón", cls: Surface.Asphalt, color: [155, 138, 120], variant: 4, swatch: "#b5b1a8" },
  plaza: { name: "Plaza", cls: Surface.Plaza, color: [153, 146, 136], variant: -1, swatch: "#dcc7a4" },
  patio: { name: "Patio", cls: Surface.Yard, color: [153, 145, 136], variant: 1, swatch: "#d3c8b2" },
  cesped: { name: "Césped", cls: Surface.Grass, color: [88, 114, 68], variant: 0, swatch: "#7f9f52" },
  hierba: { name: "Hierba", cls: Surface.Grass, floor: Surface.Meadow, color: [84, 104, 58], variant: 0, swatch: "#6f8f3f" },
  hierbaseca: { name: "Hierba seca", cls: Surface.Grass, floor: Surface.Straw, color: [148, 134, 104], variant: 0, swatch: "#c9b46c" },
  tierra: { name: "Albero", cls: Surface.Track, color: [153, 136, 119], variant: 0, swatch: "#cbb48c" },
  descampado: { name: "Descampado", cls: Surface.Base, floor: Surface.Wild, color: [154, 136, 119], variant: 0, swatch: "#bfb07a" },
  carrilbici: { name: "Carril bici", cls: Surface.Cycle, color: [155, 138, 122], variant: 0, swatch: "#a5533b" },
  pista: { name: "Pista", cls: Surface.Pitch, color: [93, 116, 74], variant: 0, swatch: "#b06a4c" },
  agua: { name: "Agua", cls: Surface.Water, color: [255, 255, 255], variant: 0, swatch: "#5db4cb" },
};

let last = 0;
/** Identificador nuevo, distinto de los que ya hay. */
export const newId = () => `${Date.now().toString(36)}${(last = (last + 1) % 1296).toString(36).padStart(2, "0")}`;

const FILE = "edits.json", DRAFT = "quinto-mapa";
interface Draft { /** Huella del fichero del proyecto del que partió. */ from: string; edits: Edits }
const print = (e: Edits) => JSON.stringify([e.drop, e.add, ...(e.figures?.length ? [e.figures] : [])]);

const isPoints = (p: unknown, least: number): p is Pt[] => Array.isArray(p) && p.length >= least && p.every((q) => Array.isArray(q) && q.length === 2 && q.every((v) => Number.isFinite(v)));
const POINTS: Partial<Record<Feature["t"], number>> = { muro: 2, suelo: 3, via: 2, fila: 2, recinto: 3, marca: 2, borrado: 3 };
const CAPS = new Set<string>(["plano", "una", "dos", "cuatro", "mansarda", "boveda", "sierra"] satisfies Slopes[]);
const capped = (c: unknown): Cap | undefined => { const { k, h, a, s, v } = (c ?? {}) as Cap, ok = (n: unknown, lo: number, hi: number) => typeof n === "number" && n >= lo && n <= hi; return CAPS.has(k) && ok(h, 0, HIGHEST) ? { k, h, ...(ok(a, -360, 360) ? { a } : {}), ...(ok(s, 0.02, 0.98) ? { s } : {}), ...(ok(v, 0, 3) ? { v } : {}) } : undefined; };
/** Comprueba un fichero antes de fiarse de él. Lo que no se entiende se descarta. */
export function parse(data: unknown): Edits {
  const d = data as Partial<Edits> | null;
  if (!d || d.v !== 1 || !Array.isArray(d.drop) || !Array.isArray(d.add)) throw new Error("No es un fichero de cambios del mapa");
  const num = (...v: unknown[]) => v.every((n) => Number.isFinite(n));
  const good = (f: Feature) => {
    if (!f || typeof f.id !== "string") return false;
    const least = POINTS[f.t];
    const brush = (f as Zone).r;
    if (brush !== undefined && f.t !== "arbol" && f.t !== "calle" && f.t !== "via" && !(num(brush) && brush > 0 && isPoints((f as Fence).p, 1))) return false;
    if (least) return isPoints((f as Fence).p, brush !== undefined ? 1 : least) && (f.t !== "suelo" || ((f.k in GROUNDS || f.k === "original") && (f.c === undefined || HEX.test(f.c)))) && (f.t !== "muro" || f.h === undefined || (num(f.h) && f.h > 0)) && (f.t !== "via" || (num(f.w) && !!f.l && !!f.r));
    if (f.t === "arbol") return num(f.x, f.z, f.r, f.k);
    if (f.t === "union") return num(f.x, f.z, f.r) && f.r > 0;
    if (f.t === "corte") return typeof f.key === "string" && num(f.x, f.z, f.s) && f.s > 0;
    if (f.t === "plaza") return num(f.x, f.z, f.a, f.w, f.l) && f.w > 0 && f.l > 0 && (f.k === undefined || f.k in GROUNDS);
    if (f.t === "objeto") return num(f.x, f.z, f.a) && typeof f.k === "string" && (f.y === undefined || num(f.y)) && (f.s === undefined || (num(f.s) && f.s > 0));
    if (f.t === "pegatina") return num(f.x, f.z, f.a, f.w, f.l) && f.w > 0 && f.l > 0 && typeof f.k === "string";
    if (f.t === "rampa") return (f.k === "vado" || f.k === "elevado") && num(f.x, f.z, f.a, f.w, f.d, f.r) && f.w > 0 && f.d > 0 && f.r > 0 && (f.g === undefined || num(f.g));
    if (f.t === "calle") return typeof f.key === "string" && (f.ends === undefined || (isPoints([f.ends], 1) && f.ends.every((v) => v >= 0))) && [f.rest, f.gone].every((g) => g === undefined || g in GROUNDS) && (f.shift === undefined || (isPoints(f.shift, 1) && f.shift.every((s, i, l) => Math.abs(s[1]) <= FARTHEST * 2 && (!i || s[0] > l[i - 1][0])))) && (f.turn === undefined || (Array.isArray(f.turn) && f.turn.every((t) => !!t && num(t.s, t.a) && Math.abs(t.a) <= STEEPEST && (t.l === undefined || (num(t.l) && t.l > 0)))));
    return f.t === "edificio" && typeof f.key === "string";
  };
  const figures = readFigures(d.figures);
  return { v: 1, ...(figures.length ? { figures } : {}), drop: d.drop.filter((k) => typeof k === "string"), add: d.add.filter(good).map((f) => (f.t === "edificio" ? { id: f.id, t: f.t, key: f.key, ...cleanDress(f), ...formOf({ plan: Array.isArray(f.plan) && f.plan.length && f.plan.every((r) => isPoints(r, 3)) ? f.plan : undefined, move: isPoints([f.move], 1) ? f.move : undefined, high: num(f.high) ? f.high : undefined, lift: num(f.lift) ? f.lift : undefined, turn: num(f.turn) && Math.abs(f.turn!) <= 180 ? f.turn : undefined, foot: f.foot === "pilares" || f.foot === "aire" ? f.foot : undefined, cap: capped(f.cap), gone: f.gone && f.gone in GROUNDS ? f.gone : undefined }) } : f)) };
}

/** Los cambios del proyecto y, si lo hay, el borrador de este navegador, que manda sobre ellos. */
export async function loadEdits(): Promise<{ edits: Edits; project: Edits; stale: boolean }> {
  let project = EMPTY;
  try { const res = await fetch(`${import.meta.env.BASE_URL}${FILE}`, { cache: "no-cache" }); if (res.ok) project = parse(await res.json()); } catch (e) { console.warn("Cambios del mapa sin leer:", e); }
  const draft = stored();
  if (!draft || print(draft.edits) === print(project)) { forget(); return { edits: project, project, stale: false }; }
  return { edits: draft.edits, project, stale: draft.from !== String(print(project).length) + tag(print(project)) };
}
const tag = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0; return `:${h}`; };
function stored(): Draft | null { try { const d = JSON.parse(localStorage.getItem(DRAFT) ?? "null"); return d && { from: String(d.from), edits: parse(d.edits) }; } catch { return null; } }
/** Guarda el borrador. Devuelve si ha cabido. */
export function keep(edits: Edits, project: Edits) {
  if (print(edits) === print(project)) { forget(); return true; }
  try { localStorage.setItem(DRAFT, JSON.stringify({ from: String(print(project).length) + tag(print(project)), edits } satisfies Draft)); return true; } catch { return false; }
}
export function forget() { try { localStorage.removeItem(DRAFT); } catch { /* sin almacenamiento no hay borrador que borrar */ } }
