import type { Bay, Ground, Mark } from "../map/edits";

/** Cerramientos, del más usado al menos: tipo de fences.ts y nombre. */
export const FENCES: [number, string][] = [
  [4, "Tapia encalada"], [2, "Murete con reja"], [1, "Reja"], [5, "Seto"], [9, "Verja verde"], [11, "Malla baja"], [0, "Malla de pista"], [10, "Malla sobre muro"], [14, "Malla sobre hormigón"],
  [7, "Pantalla acústica"], [8, "Pantalla transparente"], [6, "Quitamiedos"], [3, "Valla de juegos"], [12, "Portón"], [13, "Puerta"], [16, "Puerta de reja"], [15, "Puerta de malla"],
];
/** Árboles y matas, en el orden de props.ts, y radio de copa con el que se plantan. */
export const TREES: [string, number][] = [
  ["Frondoso", 2.8], ["Naranjo", 1.7], ["Pino", 3.4], ["Palmera", 2.4], ["Olivo", 2.2], ["Jacaranda", 3], ["Plátano", 3.4], ["Ciprés", 0.8], ["Con tutor", 1.2], ["Melia", 2.6],
  ["Adelfa", 1.2], ["Arbusto", 0.9], ["Lavanda", 0.5], ["Ciruelo rojo", 2], ["Palmito", 1.8],
];
export const MARKS: [Mark, string][] = [["continua", "Línea continua"], ["discontinua", "Línea discontinua"], ["amarilla", "Línea amarilla"], ["cebra", "Paso de peatones"]];
export const BAY_NAMES: [Bay, string][] = [["no", "Sin aparcar"], ["linea", "En línea"], ["bateria", "En batería"], ["angulo", "En ángulo"]];
export const FILL: Ground[] = ["acera", "asfalto", "hormigon", "plaza", "patio", "cesped", "tierra", "descampado", "carrilbici", "pista", "agua"];
/** Colores de pista, multiplicados por su textura. */
export const COURTS: [string, string][] = [["#5d744a", "Verde"], ["#9a5138", "Tierra batida"], ["#3f6f94", "Azul"], ["#8a7f72", "Gris"]];
/** Señales: miran al tráfico, no a la calzada. */
export const SIGNS = new Set(["paso", "stop", "ceda", "limite", "aparcar", "cortada", "semaforo", "parada"]);

export type Tool = "elegir" | "calle" | "suelo" | "muro" | "hueco" | "aparcar" | "arbol" | "objeto" | "marca" | "zona";
/** Herramientas en el orden de sus teclas. */
export const TOOLS: [Tool, string, string][] = [
  ["elegir", "Seleccionar", "Haz clic en un elemento. Arrastra el fondo para moverte"],
  ["calle", "Calles", "Haz clic en una calle para cambiar su anchura, aceras y aparcamiento"],
  ["suelo", "Suelo", "Marca el contorno punto a punto. Doble clic o Intro para cerrar"],
  ["muro", "Muros", "Marca la línea punto a punto. Doble clic o Intro para terminar"],
  ["hueco", "Abrir hueco", "Haz clic en los dos extremos del hueco, sobre el mismo muro"],
  ["aparcar", "Aparcar", "Marca la línea del bordillo, o el contorno de la explanada"],
  ["arbol", "Árboles", "Clic para plantar uno. Arrastra para una hilera"],
  ["objeto", "Mobiliario", "Clic para colocar uno. Arrastra para una fila. R gira"],
  ["marca", "Marcas viales", "Marca la línea punto a punto. Doble clic o Intro para terminar"],
  ["zona", "Limpiar zona", "Marca el contorno de la zona. Doble clic o Intro para aplicar"],
];

/** Trazos de los iconos, en una cuadrícula de 24. */
const ICONS: Record<string, string> = {
  elegir: "M5 2l14 11-6.300.800 3.600 7-3 1.500-3.600-7L5 20z",
  calle: "M7 3h2.500L7 21H2zM14.500 3H17l5 18h-5zM11 3h2v4h-2zM11 9.500h2v4.500h-2zM11 16.500h2V21h-2z",
  suelo: "M12 3l10 5-10 5L2 8zM2 12l2.500-1.200L12 14.500l7.500-3.700L22 12l-10 5zM2 16l2.500-1.200L12 18.500l7.500-3.700L22 16l-10 5z",
  muro: "M2 5h9v4H2zM13 5h9v4h-9zM2 11h4v4H2zM8 11h8v4H8zM18 11h4v4h-4zM2 17h9v4H2zM13 17h9v4h-9z",
  hueco: "M2 6h5v12H2zM17 6h5v12h-5zM9 11h2V8.500L14.500 12 11 15.500V13H9z",
  aparcar: "M4 2h16a2 2 0 012 2v16a2 2 0 01-2 2H4a2 2 0 01-2-2V4a2 2 0 012-2zm4.500 4v12H11v-4h2.200a4 4 0 000-8zM11 8.300h2a1.700 1.700 0 010 3.400h-2z",
  arbol: "M12 1.500A7 7 0 0116.500 13.800L13.500 15v7h-3v-7l-3-1.200A7 7 0 0112 1.500z",
  objeto: "M4 7h16l-1.500 12.500h-13zM3 3.500h18v2.300H3zM6 20.500h3V22H6zM15 20.500h3V22h-3z",
  marca: "M2 4h3.200v16H2zM7.400 4h3.200v16H7.400zM12.800 4H16v16h-3.200zM18.500 4h3.200v16h-3.200z",
  zona: "M14 2l8 8-9.500 9.500H22V22H8.500L2 15.500zM12.200 7.300l-6.500 6.500 4.700 4.700h.6l6-6z",
  undo: "M9 4v4.500h5a6 6 0 010 12H7V18h7a3.500 3.500 0 000-7H9v4.500L2.500 9.800z", redo: "M15 4v4.500h-5a6 6 0 000 12h7V18h-7a3.500 3.500 0 010-7h5v4.500l6.500-5.700z",
  plano: "M3 3h18v18H3zm2.300 2.300v13.400h13.400V5.300zM8 8h8v8H8z", capas: "M12 3l10 5-10 5L2 8zM2 13.500l2.500-1.200L12 16l7.500-3.700 2.500 1.200-10 5z",
  foto: "M8 4l1.500-2h5L16 4h4a2 2 0 012 2v12a2 2 0 01-2 2H4a2 2 0 01-2-2V6a2 2 0 012-2zm4 3.500a4.700 4.700 0 100 9.400 4.700 4.700 0 000-9.400zm0 2.300a2.400 2.400 0 110 4.800 2.400 2.400 0 010-4.800z",
  jugar: "M7 4l13 8-13 8z", salir: "M4 3h9v3H7v12h6v3H4zM15 7l6 5-6 5v-3.500h-5v-3h5z", guardar: "M10.500 2h3v9H18l-6 6.500L6 11h4.500zM3 18h2.500v2h13v-2H21v4.500H3z", abrir: "M10.500 17.500h3v-9H18L12 2 6 8.500h4.500zM3 18h2.500v2h13v-2H21v4.500H3z",
  borrar: "M9 2h6l1 2h5v2.500H3V4h5zM4.500 8h15L18 22H6z", girar: "M12 4a8 8 0 107.700 10.200l-2.500-.8A5.400 5.400 0 1112 6.600V10l6-4.700L12 1z", voltear: "M11 2h2v20h-2zM9 6v12H2zM15 6l7 12h-7z",
  doble: "M7 2l4.500 5.500H8.500V22h-3V7.500h-3zM17 22l-4.500-5.500h3V2h3v14.500h3z", ida: "M12 2l6 7h-4.200v13h-3.600V9H6z", vuelta: "M12 22l-6-7h4.200V2h3.600v13H18z", buscar: "M10 2a8 8 0 016.300 12.900l5.400 5.400-1.900 1.900-5.400-5.400A8 8 0 1110 2zm0 2.700a5.300 5.300 0 100 10.600 5.300 5.300 0 000-10.600z", mas: "M10.300 4h3.400v6.300H20v3.400h-6.300V20h-3.400v-6.300H4v-3.400h6.300z",
};
export function icon(name: string) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); p.setAttribute("d", ICONS[name]); p.setAttribute("fill-rule", "evenodd"); s.append(p);
  return s;
}
