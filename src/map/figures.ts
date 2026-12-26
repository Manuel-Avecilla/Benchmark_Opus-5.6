import type { Pt } from "./shapes";

/** Cuerpos con los que se compone una figura. */
export type Body = "caja" | "cilindro" | "cono" | "esfera" | "semiesfera" | "piramide" | "cuna" | "prisma" | "hexagono" | "tubo" | "aro" | "arco" | "perfil";
export type Triple = [number, number, number];
/** Una pieza: centro, medidas y giro (grados) respecto al pie de la figura. El frente mira a −z. */
export interface Piece {
  k: Body; p: Triple; s: Triple; r?: Triple; c: string;
  /** Cristal o luz; sin él, opaca. */ m?: "cristal" | "luz";
  /** Dibujo del juego que la cubre, y los metros que ocupa cada repetición. */ t?: string; e?: number;
  /** Silueta de un perfil, de −0,5 a 0,5. */ o?: Pt[];
}
/** Para qué sirve: en qué parte del catálogo sale. */
export type Shelf = "objeto" | "escaparate" | "decoracion";
/** Figura hecha con piezas. Se coloca como un mueble más, con el tipo `figura:<id>`. */
export interface Figure { id: string; n: string; g: Shelf; /** No se puede atravesar. */ solid?: 1; /** Se pega a las fachadas. */ wall?: 1; parts: Piece[] }
export const SHELVES: [Shelf, string][] = [["objeto", "Objetos"], ["escaparate", "Escaparates"], ["decoracion", "Decoración"]];
export const BODIES: [Body, string][] = [["caja", "Caja"], ["cilindro", "Cilindro"], ["cono", "Cono"], ["esfera", "Esfera"], ["semiesfera", "Media esfera"], ["piramide", "Pirámide"], ["cuna", "Cuña"], ["prisma", "Prisma"], ["hexagono", "Hexágono"], ["tubo", "Tubo"], ["aro", "Aro"], ["arco", "Arco"], ["perfil", "Silueta"]];
/** Piezas que caben en una figura, y lo más que puede medir o alejarse cada una. */
export const MOST = 150, LARGEST = 40;

export const FIGURE = "figura:";
export const figureKind = (id: string) => FIGURE + id;

const KNOWN = new Set<string>(BODIES.map((b) => b[0])), INK = /^#[0-9a-f]{6}$/i;
const triple = (v: unknown, lo: number, hi: number): v is Triple => Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === "number" && n >= lo && n <= hi);
/** Se queda con lo que se entiende de una pieza leída de un fichero. */
function readPiece(d: unknown): Piece | null {
  const { k, p, s, r, c, m, t, e, o } = (d ?? {}) as Piece;
  if (!KNOWN.has(k) || !triple(p, -LARGEST, LARGEST) || !triple(s, 0.005, LARGEST) || typeof c !== "string" || !INK.test(c)) return null;
  const line = Array.isArray(o) && o.length > 2 && o.length <= 60 && o.every((q) => Array.isArray(q) && q.length === 2 && q.every((v) => typeof v === "number" && Math.abs(v) <= 0.5)) ? o : undefined;
  if (k === "perfil" && !line) return null;
  return { k, p, s, c, ...(triple(r, -360, 360) ? { r } : {}), ...(m === "cristal" || m === "luz" ? { m } : {}), ...(typeof t === "string" && t.length < 40 ? { t } : {}), ...(typeof e === "number" && e >= 0.05 && e <= LARGEST ? { e } : {}), ...(k === "perfil" ? { o: line } : {}) };
}
/** Lee una lista de figuras. Las que no se entienden se descartan. */
export function readFigures(d: unknown): Figure[] {
  if (!Array.isArray(d)) return [];
  const seen = new Set<string>();
  return d.flatMap((f: Partial<Figure> | null): Figure[] => {
    if (!f || typeof f.id !== "string" || !/^[\w-]{1,40}$/.test(f.id) || seen.has(f.id) || !Array.isArray(f.parts)) return [];
    const parts = f.parts.slice(0, MOST).flatMap((p) => readPiece(p) ?? []);
    if (!parts.length) return [];
    seen.add(f.id);
    return [{ id: f.id, n: (typeof f.n === "string" && f.n.trim().slice(0, 40)) || "Figura", g: SHELVES.some((s) => s[0] === f.g) ? f.g! : "objeto", ...(f.solid ? { solid: 1 as const } : {}), ...(f.wall ? { wall: 1 as const } : {}), parts }];
  });
}
/** Fichero de figuras: el que se exporta, el que se importa y el de las que trae el juego. */
export interface FigureFile { tipo: "figuras"; v: 1; figures: Figure[] }
export const pack = (figures: Figure[]): FigureFile => ({ tipo: "figuras", v: 1, figures });
/** Figuras de un fichero. Vale también uno de cambios del mapa que las lleve dentro. */
export function unpack(d: unknown): Figure[] {
  const list = readFigures((d as Partial<FigureFile> | null)?.figures);
  if (!list.length) throw new Error("No es un fichero de figuras");
  return list;
}
const FILE = "figuras.json";
/** Figuras registradas en el juego. */
export async function loadFigures(): Promise<Figure[]> {
  try { const res = await fetch(`${import.meta.env.BASE_URL}${FILE}`, { cache: "no-cache" }); return res.ok ? unpack(await res.json()) : []; } catch (e) { console.warn("Figuras del juego sin leer:", e); return []; }
}
