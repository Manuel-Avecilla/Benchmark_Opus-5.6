import { LOOKS } from "./looks";
import { Tex } from "./textures";

/** Acabado de una fachada elegido a mano. Lo que falta se queda como está. */
export interface Skin {
  /** Plantas altas, planta baja y terrazas: claves de FACES. */
  win?: string; low?: string; bay?: string | "no";
  /** Color de la pared y de la planta baja. */
  wall?: string; base?: string;
}
/** Cambios de aspecto de un edificio. */
export interface Dress extends Skin {
  /** Fachada de una promoción (looks.ts), de la que se parte. */ look?: string;
  /** Color de la cornisa; material y color de la cubierta. */ trim?: string; roof?: string; top?: string;
  /** Acabado propio de algunas paredes, por arista. */ sides?: Record<number, Skin>;
}

/** Texturas que se pueden poner en una fachada, por grupos: clave de los ficheros, capa y nombre. */
export const FACES: [string, [string, Tex, string][]][] = [
  ["Ventanas", [
    ["ventanas", Tex.HouseUp, "Dos ventanas"], ["ventana_ventanuco", Tex.BlockUp, "Ventana y ventanuco"], ["pequenas", Tex.WinSmall, "Pequeñas"], ["antepecho", Tex.WinPanel, "Con antepecho"], ["altas", Tex.PairWin, "Altas en pares"], ["corrida", Tex.Ribbon, "Corrida"],
    ["marco_rojo", Tex.WinRed, "Marco rojo"], ["marco_verde", Tex.GreenWin, "Marco verde"], ["contraventanas", Tex.HouseUpD, "Contraventanas"], ["toldo", Tex.HouseUpC, "Con toldo"], ["tendedero", Tex.BlockUpB, "Con tendedero"], ["rejas", Tex.Barred, "Con rejas"],
    ["franjas", Tex.Strips, "Franjas blancas"], ["ranuras", Tex.Slits, "Ranuras"], ["pabellon", Tex.Pavilion, "Franja roja"],
  ]],
  ["Balcones y terrazas", [
    ["balcon", Tex.HouseUpB, "Balcón"], ["balcon_aire", Tex.BlockUpC, "Balcón y aire"], ["terraza", Tex.BlockBalcony, "Terraza de obra"], ["terraza_abierta", Tex.OpenBay, "Terraza blanca"], ["terraza_reja", Tex.DarkBay, "Terraza con reja"], ["terraza_toldo", Tex.Awning, "Terraza con toldo"], ["acristalada", Tex.Glazed, "Acristalada"], ["mirador", Tex.SteelBay, "Mirador de acero"],
  ]],
  ["Ladrillo y piedra", [
    ["ladrillo", Tex.BrickWall, "Ladrillo"], ["ladrillo_ventanas", Tex.BrickUp, "Dos ventanas"], ["ladrillo_toldo", Tex.BrickUpB, "Ventanal y toldo"], ["ladrillo_marco", Tex.BrickTrim, "Marcos blancos"], ["ladrillo_fino", Tex.BrickDark, "Ladrillo fino"], ["ladrillo_cuarterones", Tex.TallWindow, "Cuarterones"], ["ladrillo_ojo", Tex.Porthole, "Ojo de buey"], ["pilastras", Tex.Pilaster, "Pilastras"],
    ["piedra", Tex.Stone, "Piedra"], ["piedra_ventana", Tex.StoneWin, "Piedra y ventana"], ["piedra_rejilla", Tex.GreyStone, "Piedra y rejilla"], ["granito", Tex.Granite, "Granito"],
  ]],
  ["Puertas y locales", [
    ["puerta", Tex.HouseDoor, "Puerta y reja"], ["garaje", Tex.HouseGarage, "Garaje y puerta"], ["porton", Tex.Gate, "Puerta de madera"], ["portal", Tex.BlockPortal, "Portal"], ["portal_ladrillo", Tex.BrickPortal, "Portal de ladrillo"], ["columnas", Tex.Colonnade, "Soportal"], ["bajo_oscuro", Tex.DarkBase, "Bajo oscuro"], ["persiana", Tex.Shutter, "Persiana"],
    ["local_verde", Tex.ShopA, "Local verde"], ["local_rojo", Tex.ShopB, "Local rojo"], ["local_azul", Tex.ShopC, "Local azul"], ["local_ambar", Tex.ShopD, "Local ámbar"], ["local_morado", Tex.ShopE, "Local morado"], ["local_blanco", Tex.ShopF, "Local blanco"],
  ]],
  ["Paredes", [
    ["lisa", Tex.Plain, "Lisa"], ["paneles", Tex.Panel, "Paneles"], ["nave", Tex.Hall, "Chapa vertical"], ["chapa", Tex.RoofMetal, "Chapa horizontal"], ["nervada", Tex.Ribbed, "Chapa nervada"], ["lamas", Tex.Louvre, "Lamas"], ["cortina", Tex.Curtain, "Muro de cristal"], ["celosia", Tex.Lattice, "Celosía"], ["banda", Tex.Banded, "Banda oscura"], ["losas", Tex.SlabBand, "Losas"],
  ]],
];
const BY_KEY = new Map(FACES.flatMap(([, l]) => l.map(([k, tex]): [string, Tex] => [k, tex]))), BY_TEX = new Map([...BY_KEY].map(([k, t]) => [t, k]));
export const faceOf = (key: string | undefined) => (key === undefined ? undefined : BY_KEY.get(key));
/** Clave de una textura de fachada. */
export const faceKey = (tex: Tex | undefined) => (tex === undefined ? undefined : BY_TEX.get(tex));

export const COVERS: [string, Tex, string][] = [["flat", Tex.RoofFlat, "Azotea"], ["tile", Tex.RoofTile, "Teja"], ["metal", Tex.RoofMetal, "Chapa"], ["plain", Tex.Plain, "Lisa"], ["turf", Tex.Base, "Grava"], ["solar", Tex.Solar, "Placas solares"]];
export const ROOFS: Record<string, Tex> = Object.fromEntries(COVERS.map(([k, t]) => [k, t]));

/** Fachadas completas del juego que se ofrecen como modelo. */
export const MODELS: [string, [string, string][]][] = [
  ["Bloques", [
    ["blanco", "Blanco"], ["blanco_verde", "Blanco y verde"], ["crema", "Crema"], ["crema_rejas", "Crema con rejas"], ["bicolor", "Dos tonos"], ["espana", "Avenida de España"], ["avenida", "Ladrillo y bajos"], ["ladrillo_bandas", "Ladrillo y blanco"], ["ladrillo_oscuro", "Ladrillo oscuro"], ["ladrillo_ojos", "Ojos de buey"], ["cinequinto", "Cinequinto"], ["tacito", "Salmón fino"],
    ["salmon", "Salmón"], ["cesar_augusto", "Marcos rojos"], ["verdeladrillo", "Testero verde"], ["verdiblanco", "Verde y blanco"], ["torre_verde", "Torre verde"], ["torre_oliva", "Torre oliva"], ["torre_burdeos", "Torre burdeos"], ["torre_rosa", "Torre rosa"], ["torre_parda", "Torre parda"],
  ]],
  ["Casas", [
    ["casa_blanca", "Blanca"], ["casa_moderna", "Moderna"], ["casa_mixta", "Marcos rojos"], ["casa_beis", "Beis"], ["casa_salmon", "Salmón"], ["casa_rosada", "Rosada"], ["casa_ladrillo", "Ladrillo"], ["casa_albero", "Albero"], ["hacienda", "Hacienda"],
  ]],
  ["Locales y edificios públicos", [
    ["comercio_bajo", "Comercio"], ["supermercado", "Supermercado"], ["galeria_teja", "Galería"], ["nave_gris", "Nave gris"], ["nave_blanca", "Nave blanca"], ["nave_ocre", "Nave ocre"], ["vidriera", "Cristal"], ["cine_gris", "Cine gris"], ["mercado", "Mercado"], ["pabellon_piedra", "Pabellón de piedra"], ["biblioteca", "Biblioteca"],
    ["colegio_crema", "Colegio crema"], ["colegio_rojo", "Colegio rojo"], ["colegio_bandas", "Colegio a bandas"], ["colegio_pilotis", "Colegio y soportal"], ["instituto_gris", "Instituto gris"], ["escuela_ladrillo", "Escuela de ladrillo"], ["gimnasio_blanco", "Gimnasio"], ["mayor_naranja", "Residencia naranja"], ["mayor_amarillo", "Residencia amarilla"],
  ]],
];

export const HEX = /^#[0-9a-f]{6}$/i;
/** Se queda solo con lo que se entiende de un aspecto leído de un fichero. */
export function cleanDress(d: Dress): Dress {
  const skin = (s: Skin): Skin => ({ ...pick(s, ["win", "low"], (v) => BY_KEY.has(v)), ...pick(s, ["bay"], (v) => v === "no" || BY_KEY.has(v)), ...pick(s, ["wall", "base"], (v) => HEX.test(v)) });
  const sides = Object.entries(d.sides ?? {}).filter(([k, s]) => /^\d+$/.test(k) && s && typeof s === "object").map(([k, s]): [string, Skin] => [k, skin(s)]).filter(([, s]) => Object.keys(s).length);
  return { ...skin(d), ...pick(d, ["trim", "top"], (v) => HEX.test(v)), ...pick(d, ["look"], (v) => v in LOOKS), ...pick(d, ["roof"], (v) => v in ROOFS), ...(sides.length ? { sides: Object.fromEntries(sides) } : {}) };
}
function pick<T extends object>(o: T, keys: (keyof T)[], good: (v: string) => boolean): Partial<T> { return Object.fromEntries(keys.filter((k) => typeof o[k] === "string" && good(o[k] as string)).map((k) => [k, o[k]])) as Partial<T>; }
