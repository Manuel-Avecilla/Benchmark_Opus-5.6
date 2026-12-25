/** Un frente a la calle, en metros desde la esquina: pilares de obra, puertas y, entre medias, escaparate. */
export interface Front { piers: [number, number][]; doors: [number, number][] }
export type VenueId = "pepepizza" | "pacoburger" | "mercao" | "beibi" | "lacaka" | "lili" | "menos" | "menos2" | "damas";
export type Facing = "+x" | "-x" | "+z" | "-z";
export const WAY: Record<Facing, [number, number]> = { "+x": [1, 0], "-x": [-1, 0], "+z": [0, 1], "-z": [0, -1] };
/**
 * Local de esquina en el que se entra andando. Va en ejes propios: x sigue una fachada, z la otra y ambos crecen hacia
 * dentro desde la esquina. Las dos esquinas y su sitio son los de la huella real; el reparto del interior, a ojo.
 */
export interface Venue {
  id: VenueId; name: string;
  corner: [number, number]; /** Extremo de la fachada de cada eje. */ along: [[number, number], [number, number]];
  size: [number, number]; /** Suelo del local, techo y rótulo (alto sobre el suelo), y hasta dónde llega el hueco en el edificio. */ level: number; ceiling: number; sign: [number, number]; top: number;
  brick: string; /** Paño liso en vez de ladrillo visto. */ plain?: boolean; /** Losas de granito gris. */ stone?: boolean; /** Alto del antepecho de los escaparates. */ sill?: number; fronts: [Front, Front];
  /** Donde se pide y quién atiende. */ order: [number, number]; clerk: [number, number]; /** Frente de la barra: eje y distancia. La cámara no pasa de ahí. */ bar?: [0 | 1, number];
  /** Cajeros automáticos: dónde está su frente y hacia dónde mira. Los que quedan fuera del local dan a la calle; si esa fachada va en ángulo, en vez de un eje se da su normal. */ atms?: [number, number, Facing | [number, number]][];
}

export const VENUES: Venue[] = [
  { id: "pepepizza", name: "PepePizza", corner: [72.5, 15.3], along: [[15.1, -11.9], [80.7, -2.7]], size: [14, 8], level: 42.98, ceiling: 2.95, sign: [2.6, 3.3], top: 4.95, brick: "#c4794f",
    fronts: [{ piers: [[0, 1.2], [4.2, 5.3], [8.5, 9.9], [12.2, 14]], doors: [] }, { piers: [[0, 1.5], [6.2, 8]], doors: [[2.9, 4.7]] }], order: [9.75, 4.2], clerk: [11.5, 4.2], bar: [0, 10.2] },
  { id: "pacoburger", name: "PacoBurger", corner: [-292.8, -370.5], along: [[-297.8, -336.7], [-318.3, -374.1]], size: [11.4, 17.4], level: 33.17, ceiling: 3.05, sign: [2.85, 3.62], top: 3.64, brick: "#c98a5e",
    fronts: [{ piers: [], doors: [[5.6, 7.4]] }, { piers: [], doors: [[6.5, 8.3]] }], order: [6.6, 12.45], clerk: [6.6, 14.2], bar: [1, 12.9] },
  // x sigue la avenida Enrique de Ribera y z la fachada de la entrada, que da al aparcamiento
  { id: "mercao", name: "Mercao", corner: [379.4, -41.5], along: [[412.4, -84.4], [395.9, -29.5]], size: [32, 16], level: 40.38, ceiling: 3.9, sign: [3.1, 3.72], top: 3.76, brick: "#8f8a85", plain: true,
    fronts: [{ piers: [[0, 1], [2.2, 3], [6.6, 7.4], [10.9, 11.6], [13, 32]], doors: [] }, { piers: [[0, 1.6], [5.2, 5.8], [8.8, 14], [15.8, 16]], doors: [[5.8, 8.8]] }], order: [4.4, 11.4], clerk: [4.6, 9.7] },
  // x sigue la avenida de los Pinos, donde está la puerta, y z la calle lateral
  { id: "beibi", name: "Beibi", corner: [-66.2, -50], along: [[-63.6, -68.8], [-15.7, -26.7]], size: [11, 16], level: 39.24, ceiling: 2.95, sign: [2.63, 3.18], top: 3.27, brick: "#b3afa8", stone: true, sill: 0.8,
    fronts: [{ piers: [[0, 2.7], [5.1, 5.6], [9.5, 11]], doors: [[2.7, 5.1]] }, { piers: [[0, 0.8], [3.2, 3.8], [6.2, 6.8], [8, 10.2], [13.8, 16]], doors: [] }], order: [6.2, 10.5], clerk: [6.2, 12.3], bar: [1, 10.9],
    atms: [[10.4, 2.1, "-x"], [10.4, 3.4, "-x"], [10.4, 4.7, "-x"], [1.35, -0.06, "-z"], [-0.06, 8.85, "-x"]] },
  // en un chaflán: solo da a la calle el frente x; z es su perpendicular. Las otras dos fachadas del banco son escaparates opacos
  { id: "lacaka", name: "La Caka", corner: [-355.1, 80], along: [[-371.5, 90.9], [-361.2, 70.8]], size: [19.68, 11], level: 39.42, ceiling: 3.15, sign: [2.8, 3.55], top: 3.7, brick: "#41332e", plain: true, sill: 0.3,
    fronts: [{ piers: [[0, 5.2], [7.1, 7.8], [11.6, 12.7], [18.9, 19.68]], doors: [[13.1, 15.2]] }, { piers: [[0, 11]], doors: [] }], order: [12.6, 7.2], clerk: [12.6, 9.2], bar: [1, 7.7],
    atms: [[18.75, 2.2, "-x"], [18.75, 4.2, "-x"], [1.8, -0.21, "-z"], [4, -0.21, "-z"], [-1.341, 1.217, [-0.753, -0.657]], [20.859, 0.782, [0.67, -0.742]], [22.121, 1.921, [0.67, -0.742]]] },
  // x sigue la fachada del aparcamiento, desde el fondo del soportal, y z la calle Numa
  { id: "lili", name: "Los Lili", corner: [-631.3, -644.5], along: [[-640.5, -646.9], [-628.8, -663.8]], size: [30, 17.5], level: 27.32, ceiling: 3.6, sign: [2.9, 3.05], top: 3.2, brick: "#f1f0ec", plain: true,
    fronts: [{ piers: [[9.2, 30]], doors: [[2.2, 4.8]] }, { piers: [[3.6, 4.7], [7.5, 7.9], [10.7, 11.1], [13.9, 14.3], [17, 17.5]], doors: [] }], order: [9.6, 3.1], clerk: [11.45, 3] },
  // x sigue la calle Genciana desde la esquina de la terraza, y z el costado; la nave sigue más allá, con otros locales
  { id: "menos", name: "Menos", corner: [-268.7, 1388.9], along: [[-336.8, 1416.7], [-280.7, 1359.6]], size: [28, 17], level: 76.52, ceiling: 3.6, sign: [3.3, 3.5], top: 3.55, brick: "#b5c71f", plain: true,
    fronts: [{ piers: [[0, 16.9], [20.9, 21.7], [25.8, 28]], doors: [[22.6, 24.4]] }, { piers: [[0, 17]], doors: [] }], order: [16.1, 3.1], clerk: [14.25, 3] },
  // en la curva del centro comercial de Condequinto: x va de la entrada hacia el sur; la sala sigue tras los locales vecinos
  { id: "menos2", name: "Menos Condequinto", corner: [-83.8, -816], along: [[-87.2, -804.3], [-99.2, -820.5]], size: [24, 16], level: 29.1, ceiling: 3.2, sign: [2.5, 3.6], top: 3.68, brick: "#f2f1ec", plain: true,
    fronts: [{ piers: [[0, 0.97], [4.2, 5.1], [7.9, 8.8], [11.4, 24]], doors: [[1.8, 3.4], [9.3, 10.9]] }, { piers: [[0, 16]], doors: [] }], order: [7, 3.1], clerk: [8.85, 3] },
  // a mitad de fachada en la avenida de Europa: x va de la puerta hacia la esquina del parque
  { id: "damas", name: "Damas Pizza", corner: [586.16, 676.62], along: [[563.5, 658.2], [591.84, 669.64]], size: [13.6, 9], level: 60.58, ceiling: 2.95, sign: [2.55, 3.2], top: 3.55, brick: "#b9684d",
    fronts: [{ piers: [[0, 0.5], [4.4, 6.9], [9.2, 13.6]], doors: [[2.9, 4.4]] }, { piers: [[0, 9]], doors: [] }], order: [3.7, 3.65], clerk: [3.7, 5.4], bar: [1, 4.15] },
];

/** Dirección de un eje en el mundo. */
export function axis(v: Venue, k: 0 | 1): [number, number] {
  const dx = v.along[k][0] - v.corner[0], dz = v.along[k][1] - v.corner[1], l = Math.hypot(dx, dz);
  return [dx / l, dz / l];
}
export function toWorld(v: Venue, x: number, z: number) {
  const [ux, uz] = axis(v, 0), [wx, wz] = axis(v, 1);
  return { x: v.corner[0] + ux * x + wx * z, z: v.corner[1] + uz * x + wz * z };
}
export function toLocal(v: Venue, x: number, z: number): [number, number] {
  const [ux, uz] = axis(v, 0), [wx, wz] = axis(v, 1), dx = x - v.corner[0], dz = z - v.corner[1], det = ux * wz - wx * uz;
  return [(dx * wz - wx * dz) / det, (ux * dz - dx * uz) / det];
}
export function venueAt(x: number, z: number) {
  return VENUES.find((v) => { if (Math.abs(x - v.corner[0]) + Math.abs(z - v.corner[1]) > v.size[0] + v.size[1] + 8) return false; const [a, b] = toLocal(v, x, z); return a > 0 && b > 0 && a < v.size[0] && b < v.size[1]; }) ?? null;
}

/** Tramos de escaparate de un frente: lo que no es pilar ni puerta. */
export function panes(v: Venue, k: 0 | 1) {
  const taken = [...v.fronts[k].piers, ...v.fronts[k].doors].sort((a, b) => a[0] - b[0]), out: [number, number][] = [];
  let s = 0;
  for (const [a, b] of [...taken, [v.size[k], v.size[k]]]) { if (a - s > 0.05) out.push([s, a]); s = b; }
  return out;
}

/** Si la arista a-b de un edificio contiene el frente de un local: cuál, y si va en el sentido de la arista. */
export function frontOn(ax: number, az: number, bx: number, bz: number) {
  const len = Math.hypot(bx - ax, bz - az), on = ([x, z]: [number, number]) => { const s = ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / len; return s > -0.4 && s < len + 0.4 && Math.abs((x - ax) * (bz - az) - (z - az) * (bx - ax)) / len < 0.4 ? s : null; };
  for (const v of VENUES) for (const k of [0, 1] as const) {
    const s = on(v.corner), e = on(v.along[k]);
    if (s !== null && e !== null) return { v, k, starts: s < e };
  }
  return null;
}
