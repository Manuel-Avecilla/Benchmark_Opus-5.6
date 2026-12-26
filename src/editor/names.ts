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
/** Tonos que se ofrecen para cada suelo; siempre se puede elegir otro. */
export const TONES: Partial<Record<Ground, string[]>> = {
  acera: ["#c9bfae", "#b8b3a8", "#d8cdb8", "#c4a58c", "#b98d76", "#9b978d"], asfalto: ["#4b4c4f", "#606164", "#7b7b7a", "#9a968d", "#7a5a50", "#8a4b3c"], hormigon: ["#c7c3b9", "#aaa69c", "#8f8c85", "#c2b196"], plaza: ["#cdb79a", "#b9b2a4", "#c79a7c", "#a8674c", "#8f8b84"], patio: ["#d3c8b2", "#c9b79a", "#c58a68", "#a9543c", "#b3b0a8"],
  cesped: ["#7c9c4a", "#5f8a3c", "#4b7336", "#8fae5a", "#9aa552", "#6d8258"], hierba: ["#6f8f3f", "#557a35", "#86994a", "#4f6b3a", "#9a9b56"], hierbaseca: ["#c9b46c", "#d6c58a", "#b59a58", "#a68d5e", "#bfae86"],
  tierra: ["#cbb48c", "#d9bf86", "#c98f5a", "#a9714a", "#8b6a4c", "#b7afa0"], descampado: ["#bfb07a", "#cdbb93", "#b89a6c", "#a37d55", "#9a8f7d", "#8b8a5c", "#7a6147"], carrilbici: ["#a5533b", "#8c3f30", "#b9694a", "#4f7d4a", "#3f6f94"], agua: ["#5db4cb", "#3f9fc0", "#2f7f8f", "#4f8a78", "#5f7d5a", "#6f7350", "#33545f"],
};
export const FILL: Ground[] = ["acera", "asfalto", "hormigon", "plaza", "patio", "cesped", "hierba", "hierbaseca", "tierra", "descampado", "carrilbici", "pista", "agua"];
/** Colores de pista, multiplicados por su textura. */
export const COURTS: [string, string][] = [["#5d744a", "Verde"], ["#9a5138", "Tierra batida"], ["#3f6f94", "Azul"], ["#8a7f72", "Gris"]];
/** Señales: miran al tráfico, no a la calzada. */
export const SIGNS = new Set(["paso", "stop", "ceda", "limite", "aparcar", "cortada", "semaforo", "parada"]);

export type Tool = "elegir" | "calle" | "suelo" | "muro" | "hueco" | "aparcar" | "arbol" | "objeto" | "marca" | "zona" | "borrar" | "pincel" | "edificio" | "pegatina" | "figura";
/** Herramientas: nombre, ayuda y tecla. */
export const TOOLS: [Tool, string, string, string][] = [
  ["elegir", "Seleccionar", "Haz clic en un elemento. Arrastra el fondo para moverte", "1"],
  ["borrar", "Borrar", "Clic para quitar lo que señalas. Arrastra para pasar la goma", "G"],
  ["calle", "Calles", "Haz clic en una calle para moverla, acortarla, partirla o cambiar sus medidas", "2"],
  ["pincel", "Pincel", "Arrastra para pintar el suelo", "B"],
  ["suelo", "Suelo", "Marca el contorno punto a punto. Doble clic o Intro para cerrar", "3"],
  ["muro", "Muros", "Marca la línea punto a punto. Doble clic o Intro para terminar", "4"],
  ["hueco", "Abrir hueco", "Haz clic en los dos extremos del hueco, sobre el mismo muro", "5"],
  ["aparcar", "Aparcar", "Marca la línea del bordillo, o el contorno de la explanada", "6"],
  ["arbol", "Árboles", "Clic para plantar uno. Arrastra para una hilera", "7"],
  ["objeto", "Mobiliario", "Clic para colocar uno. Arrastra para una fila. R gira", "8"],
  ["figura", "Figuras", "Clic para colocar la figura elegida. Las de pared se pegan a la fachada que señales. R gira", "M"],
  ["pegatina", "Pegatinas y vados", "Clic para ponerlo en el suelo. R gira", "N"],
  ["marca", "Marcas viales", "Marca la línea punto a punto. Doble clic o Intro para terminar", "9"],
  ["edificio", "Edificios", "Haz clic en un edificio para cambiar su fachada, su alto o su forma, o para quitarlo", "T"],
  ["zona", "Limpiar zona", "Marca el contorno de la zona. Doble clic o Intro para aplicar", "0"],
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
  zona: "M2 2h5v2.500H4.500V7H2zM10 2h4v2.500h-4zM17 2h5v5h-2.500V4.500H17zM2 10h2.500v4H2zM19.500 10H22v4h-2.500zM2 17h2.500v2.500H7V22H2zM10 19.500h4V22h-4zM19.500 17H22v5h-5v-2.500h2.500zM8.300 7L12 10.700 15.700 7 17 8.300 13.300 12l3.700 3.700-1.300 1.300-3.700-3.700L8.300 17 7 15.700l3.700-3.700L7 8.300z",
  undo: "M9 4v4.500h5a6 6 0 010 12H7V18h7a3.500 3.500 0 000-7H9v4.500L2.500 9.800z", redo: "M15 4v4.500h-5a6 6 0 000 12h7V18h-7a3.500 3.500 0 010-7h5v4.500l6.500-5.700z",
  plano: "M3 3h18v18H3zm2.300 2.300v13.400h13.400V5.300zM8 8h8v8H8z", capas: "M12 3l10 5-10 5L2 8zM2 13.500l2.500-1.200L12 16l7.500-3.700 2.500 1.200-10 5z",
  foto: "M8 4l1.500-2h5L16 4h4a2 2 0 012 2v12a2 2 0 01-2 2H4a2 2 0 01-2-2V6a2 2 0 012-2zm4 3.500a4.700 4.700 0 100 9.400 4.700 4.700 0 000-9.400zm0 2.300a2.400 2.400 0 110 4.800 2.400 2.400 0 010-4.800z",
  jugar: "M7 4l13 8-13 8z", salir: "M4 3h9v3H7v12h6v3H4zM15 7l6 5-6 5v-3.500h-5v-3h5z", guardar: "M10.500 2h3v9H18l-6 6.500L6 11h4.500zM3 18h2.500v2h13v-2H21v4.500H3z", abrir: "M10.500 17.500h3v-9H18L12 2 6 8.500h4.500zM3 18h2.500v2h13v-2H21v4.500H3z",
  pincel: "M20.800 2.200a2 2 0 00-2.800.200L9.500 12.300l2.700 2.700 9.100-10a2 2 0 00-.5-2.800zM8.200 13.700c-2.500 0-3.900 1.700-3.900 4 0 1.300-.8 2.200-2.300 2.500C3.300 21.400 5.200 22 7 22c2.900 0 5-1.800 5-4.500 0-.5-.1-.9-.2-1.300z",
  edificio: "M4 2h11v5h6v15h-8v-4H9v4H4zM6.500 5v2.200h2.300V5zM10.700 5v2.200H13V5zM6.500 9.500v2.200h2.300V9.500zM10.700 9.500v2.200H13V9.500zM6.500 14v2.200h2.300V14zM10.700 14v2.200H13V14zM16 10v2.200h2.300V10zM16 14.500v2.200h2.300v-2.200z",
  libre: "M3 17c2-7 5-11 8-11 3.500 0 1.500 7 4 7 1.500 0 2.500-2 4-6l2.500 1c-2 6-4 8-6.500 8-5 0-2.500-7-4-7-1.500 0-3.500 4-5.500 9z", linea: "M4.200 21.500L2.500 19.800 19.800 2.500l1.700 1.700z", relleno: "M3 5h18v14H3z", borde: "M3 5h18v14H3zm3 3v8h12V8z",
  redonda: "M12 4a8 8 0 100 16 8 8 0 000-16z", cuadrada: "M5 5h14v14H5z", recortar: "M4 3h16v8h-2.500V5.500h-11v13H11V21H4zM21 13.500l1.500 1.900-9 7.100-1.500-1.900z",
  partir: "M10.500 2h3v20h-3zM8 7v3.500H4.500V7H1v10h3.500v-3.500H8V17l0-10zM16 7v10-3.500h3.500V17H23V7h-3.500v3.500H16z", unir: "M2 9.500h7.500a3 3 0 015 0H22v5h-7.500a3 3 0 01-5 0H2z", subir: "M12 3l7 8h-4.500v10h-5V11H5z", bajar: "M12 21l-7-8h4.500V3h5v10H19z",
  copiar: "M8 2h12a2 2 0 012 2v12h-3V5H8zM4 7h10a2 2 0 012 2v11a2 2 0 01-2 2H4a2 2 0 01-2-2V9a2 2 0 012-2z",
  goma: "M14 2l8 8-9.500 9.500H22V22H8.500L2 15.500zM12.200 7.300l-6.500 6.500 4.700 4.700h.6l6-6z",
  figura: "M12 1.500l9.500 5v11L12 22.500 2.500 17.500v-11zM12 4.300L6.300 7.300 12 10.400l5.700-3.100zM4.800 9.300v6.900l6 3.200v-6.900zM19.200 9.300l-6 3.200v6.900l6-3.200z", pegatina: "M12 2a10 10 0 100 20 10 10 0 000-20zm0 2.400a7.600 7.600 0 110 15.200 7.600 7.600 0 010-15.200zM8 8h3v3H8zM13 8h3v3h-3zM8 13h3v3H8zM13 13h3v3h-3z",
  vado: "M2 7h5l3 9h4l3-9h5v3h-3l-3 9H8L5 10H2z", elevado: "M2 16h3l3-7h8l3 7h3v3h-5l-3-7h-4l-3 7H2z", taller: "M14.500 2l1.500 1.500-1 3.500 2 2 3.500-1L22 9.500a5 5 0 01-6.500 4.600L7 22.500 1.500 17l8.400-8.500A5 5 0 0114.500 2z",
  t_plano: "M3 9h18v12h-2.500v-9.500h-13V21H3zM2 5.500h20V8H2z", t_una: "M2 12.500L22 4v3L2 15.500zM4 17v4h16V9.500l-2.500 1v8H6.500v-2.500z", t_dos: "M12 3l11 9.500-1.700 1.900L12 6.400l-9.300 8L1 12.500zM5 15l7-6 7 6v6H5z", t_cuatro: "M8 5h8l7 9H1zM4 15.500h16V21H4z", t_mansarda: "M7 4h10l2 3H5zM4.500 8h15l2.500 6.500H2zM4 16h16v5H4z", t_boveda: "M2 14a10 10 0 0120 0zM4 15.500h16V21H4z", t_sierra: "M2 13L9 6v7l7-7v7l6-6v8H2zM3 16.500h18V21H3z",
  b_caja: "M12 2l9 4.500v11L12 22l-9-4.500v-11zM5.300 8.700v7.400L10.900 19v-7.500zM18.700 8.700L13.100 11.500V19l5.600-2.900z", b_cilindro: "M12 2c4.500 0 8 1.300 8 3.500v13c0 2.200-3.500 3.500-8 3.500s-8-1.300-8-3.500v-13C4 3.300 7.500 2 12 2zm0 2C8.500 4 6.300 4.900 6.300 5.500S8.500 7 12 7s5.700-.9 5.700-1.500S15.500 4 12 4z", b_cono: "M12 2l8 16.500c0 2-3.500 3.500-8 3.500s-8-1.500-8-3.500z", b_esfera: "M12 2a10 10 0 100 20 10 10 0 000-20zM8.500 5.500a2.500 2 0 110 4 2.500 2 0 010-4z", b_semiesfera: "M2 17a10 10 0 0120 0zM2 18.500h20V20H2z", b_piramide: "M11 2.500L2 17l9 5zM13 2.500V22l9-5z", b_cuna: "M3 4v16h18z", b_prisma: "M9 5l-7 14h14zM11.500 5h3.500l7 11-4 3z",
  b_hexagono: "M7 3h10l5 9-5 9H7l-5-9z", b_tubo: "M12 2a10 10 0 100 20 10 10 0 000-20zm0 5a5 5 0 110 10 5 5 0 010-10z", b_aro: "M12 3a9 9 0 100 18 9 9 0 000-18zm0 2.500a6.500 6.500 0 110 13 6.500 6.500 0 010-13z", b_arco: "M3 21v-9a9 9 0 0118 0v9h-4.500v-9a4.500 4.500 0 00-9 0v9z", b_perfil: "M3 21V9l5-6 4 5 9-2v15h-6v-6H9v6z",
  borrar: "M9 2h6l1 2h5v2.500H3V4h5zM4.500 8h15L18 22H6z", girar: "M12 4a8 8 0 107.700 10.200l-2.500-.8A5.400 5.400 0 1112 6.600V10l6-4.700L12 1z", voltear: "M11 2h2v20h-2zM9 6v12H2zM15 6l7 12h-7z",
  doble: "M7 2l4.500 5.500H8.500V22h-3V7.500h-3zM17 22l-4.500-5.500h3V2h3v14.500h3z", ida: "M12 2l6 7h-4.200v13h-3.600V9H6z", vuelta: "M12 22l-6-7h4.200V2h3.600v13H18z", buscar: "M10 2a8 8 0 016.300 12.900l5.400 5.400-1.900 1.900-5.400-5.400A8 8 0 1110 2zm0 2.700a5.300 5.300 0 100 10.600 5.300 5.300 0 000-10.600z", mas: "M10.300 4h3.400v6.300H20v3.400h-6.300V20h-3.400v-6.300H4v-3.400h6.300z",
};
export function icon(name: string) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); p.setAttribute("d", ICONS[name]); p.setAttribute("fill-rule", "evenodd"); s.append(p);
  return s;
}
