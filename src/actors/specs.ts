import { random } from "../core/math";

export interface Spec {
  name: string; bike?: boolean; /** Sin motor de combustión: ni humo, ni abolladuras, ni claxon. */ pedal?: boolean; /** Postura de quien lo lleva; los coches, siempre sentado. */ pose?: "ride" | "pedal" | "scoot";
  length: number; width: number; wheel: number; axle: number; track: number; tyre?: number; rim?: "llanta" | "chapa" | "moto" | "radios";
  power: number; top: number; grip: number; turn: number; mass: number; seat: [number, number, number];
  /** Altura de los faros, y total si no es la de un turismo. */ lamp?: number; tall?: number; /** Colores propios; si no, los de todos. */ paints?: number[];
}

const PAINTS = [0xe9e7e0, 0xf2f1ec, 0x9aa0a3, 0x2a2c30, 0xa8261f, 0x24477a, 0x3c6b4a, 0xc9a24b, 0x7c8f9b, 0x5d6166, 0x6b2430, 0x8fb0c4];
const WHITE = [0xf0efe9];

/** Todos los nombres y modelos son inventados. Medidas en metros. */
export const SPECS: Record<string, Spec> = {
  utilitario: { name: "Quintillo", length: 3.75, width: 1.68, wheel: 0.29, axle: 1.2, track: 0.72, power: 7, top: 38, grip: 7, turn: 0.62, mass: 1, seat: [-0.36, -0.04, 0.12] },
  berlina: { name: "Giralda GL", length: 4.5, width: 1.76, wheel: 0.31, axle: 1.36, track: 0.77, power: 8, top: 46, grip: 7, turn: 0.56, mass: 1.3, seat: [-0.38, -0.04, 0.05] },
  familiar: { name: "Giralda Ranchera", length: 4.6, width: 1.76, wheel: 0.31, axle: 1.38, track: 0.77, power: 7.5, top: 44, grip: 6.8, turn: 0.55, mass: 1.4, seat: [-0.38, -0.04, 0] },
  todocamino: { name: "Aljarafe 4x4", tall: 1.75, length: 4.5, width: 1.88, wheel: 0.37, axle: 1.34, track: 0.82, power: 8.5, top: 43, grip: 6.6, turn: 0.55, mass: 1.7, seat: [-0.4, 0.2, 0], lamp: 0.82 },
  deportivo: { name: "Albero GT", tall: 1.2, length: 4.25, width: 1.84, wheel: 0.33, axle: 1.3, track: 0.8, power: 13, top: 62, grip: 9, turn: 0.55, mass: 1.2, seat: [-0.38, -0.2, 0.2], paints: [0xb8201a, 0xe0a51e, 0x1c1d20, 0xe9e7e0, 0x1f4f9a, 0xd8641c] },
  descapotable: { name: "Feria Cabrio", tall: 1.25, length: 4.1, width: 1.76, wheel: 0.32, axle: 1.26, track: 0.77, power: 10, top: 52, grip: 8, turn: 0.57, mass: 1.1, seat: [-0.37, -0.12, 0.12], paints: [0xb8201a, 0xf2f1ec, 0x2f6f73, 0x24477a, 0xe3c58a] },
  clasico: { name: "Bolita 600", length: 3.3, width: 1.4, wheel: 0.27, axle: 1, track: 0.6, power: 4.5, top: 27, grip: 6, turn: 0.64, mass: 0.7, seat: [-0.29, -0.04, 0.12], rim: "chapa", paints: [0xe9e2cc, 0x9fc0c8, 0xb23a2e, 0xa9bf9a, 0xd9c07a, 0x8e9aa0] },
  taxi: { name: "Taxi", length: 4.5, width: 1.76, wheel: 0.31, axle: 1.36, track: 0.77, power: 8, top: 46, grip: 7, turn: 0.56, mass: 1.3, seat: [-0.38, -0.04, 0.05], paints: WHITE },
  furgoneta: { name: "Reparto", tall: 2.05, length: 4.75, width: 1.88, wheel: 0.33, axle: 1.5, track: 0.8, power: 6, top: 35, grip: 5.5, turn: 0.52, mass: 1.8, seat: [-0.42, 0.26, -0.72], rim: "chapa", lamp: 0.74, paints: [0xf0efe9, 0xf0efe9, 0xf0efe9, 0x9aa0a3, 0x24477a, 0xd9b23a] },
  camioneta: { name: "Cortijo", tall: 1.72, length: 5.05, width: 1.88, wheel: 0.37, axle: 1.55, track: 0.82, power: 8, top: 40, grip: 6, turn: 0.52, mass: 1.8, seat: [-0.4, 0.18, -0.42], lamp: 0.82 },
  camion: { name: "Mudanzas", tall: 3, length: 6.5, width: 2.15, wheel: 0.42, axle: 1.95, track: 0.92, tyre: 0.26, rim: "chapa", power: 5, top: 27, grip: 5, turn: 0.55, mass: 4, seat: [-0.55, 0.5, -2.25], lamp: 0.75, paints: [0xf0efe9, 0x24477a, 0xa8261f, 0x3c6b4a, 0xd9b23a] },
  autobus: { name: "Autobús urbano", tall: 3.05, length: 10.4, width: 2.5, wheel: 0.48, axle: 3, track: 1.1, tyre: 0.28, rim: "chapa", power: 4.2, top: 23, grip: 5, turn: 0.72, mass: 8, seat: [-0.75, 0.55, -4.35], lamp: 0.7, paints: [0xb23a2e] },
  policia: { name: "Polisía Nasional", tall: 1.6, length: 4.4, width: 1.82, wheel: 0.32, axle: 1.36, track: 0.8, power: 16, top: 59, grip: 9, turn: 0.58, mass: 1.5, seat: [-0.4, 0.06, 0], lamp: 0.66, paints: [0x1d2c52] },
  furgon: { name: "Furgón de la Polisía", tall: 2.05, length: 4.75, width: 1.88, wheel: 0.33, axle: 1.5, track: 0.8, power: 10.5, top: 48, grip: 7, turn: 0.54, mass: 2.4, seat: [-0.42, 0.26, -0.72], rim: "chapa", lamp: 0.74, paints: [0x1d2c52] },
  blindado: { name: "Tunsagur", tall: 2.62, length: 6, width: 2.2, wheel: 0.42, axle: 1.86, track: 0.92, tyre: 0.27, rim: "chapa", power: 5.5, top: 30, grip: 5.5, turn: 0.55, mass: 5, seat: [-0.5, 0.52, -1.35], lamp: 0.85, paints: [0xf6c500] },
  ciclomotor: { name: "Chicharra 49", bike: true, pose: "ride", length: 1.75, width: 0.6, wheel: 0.28, axle: 0.6, track: 0, tyre: 0.075, rim: "radios", power: 5, top: 17, grip: 9, turn: 0.75, mass: 0.35, seat: [0, -0.02, 0.2] },
  escuter: { name: "Paseo 125", bike: true, pose: "ride", length: 1.8, width: 0.66, wheel: 0.24, axle: 0.63, track: 0, tyre: 0.11, rim: "moto", power: 7.5, top: 27, grip: 9, turn: 0.7, mass: 0.4, seat: [0, 0, 0.26], paints: [0xe9e2cc, 0x9fc0c8, 0xb23a2e, 0x2a2c30, 0x5f7f5a] },
  pepemoto: { name: "Moto de PepePizza", bike: true, pose: "ride", length: 1.95, width: 0.68, wheel: 0.24, axle: 0.63, track: 0, tyre: 0.11, rim: "moto", power: 8, top: 26, grip: 9, turn: 0.7, mass: 0.45, seat: [0, 0, 0.2], paints: [0xb8202c] },
  pacomoto: { name: "Moto de PacoBurger", bike: true, pose: "ride", length: 1.95, width: 0.68, wheel: 0.24, axle: 0.63, track: 0, tyre: 0.11, rim: "moto", power: 8, top: 26, grip: 9, turn: 0.7, mass: 0.45, seat: [0, 0, 0.2], paints: [0xe2502a] },
  damamoto: { name: "Moto de Damas Pizza", bike: true, pose: "ride", length: 1.95, width: 0.68, wheel: 0.24, axle: 0.63, track: 0, tyre: 0.11, rim: "moto", power: 8, top: 26, grip: 9, turn: 0.7, mass: 0.45, seat: [0, 0, 0.2], paints: [0xf1f1ee] },
  moto: { name: "Azahar 600", bike: true, pose: "ride", length: 2.05, width: 0.65, wheel: 0.31, axle: 0.7, track: 0, tyre: 0.15, rim: "moto", power: 14, top: 58, grip: 9, turn: 0.55, mass: 0.45, seat: [0, 0.03, 0.2], paints: [0xb8201a, 0x1f4f9a, 0x1c1d20, 0xe0a51e, 0x2f7a48] },
  bicicleta: { name: "Bicicleta", bike: true, pedal: true, pose: "pedal", length: 1.7, width: 0.55, wheel: 0.34, axle: 0.53, track: 0, tyre: 0.045, rim: "radios", power: 3.4, top: 10.5, grip: 10, turn: 0.8, mass: 0.12, seat: [0, 0.17, 0.2] },
  patinete: { name: "Patinete eléctrico", bike: true, pedal: true, pose: "scoot", length: 1.15, width: 0.45, wheel: 0.12, axle: 0.45, track: 0, tyre: 0.05, rim: "moto", power: 3, top: 7, grip: 10, turn: 0.8, mass: 0.1, seat: [0, 0.17, 0.12], paints: [0x2a2c30, 0x3a3d42, 0xb23a2e, 0x2f7a48] },
};

export const paintOf = (kind: string, seed: number) => { const p = SPECS[kind].paints ?? PAINTS; return p[Math.abs(seed) % p.length]; };

type Mix = [string, number][];
const pick = (mix: Mix, seed: number) => {
  let r = random(seed)() * mix.reduce((a, m) => a + m[1], 0);
  return (mix.find((m) => (r -= m[1]) <= 0) ?? mix[0])[0];
};
const COMMON: Mix = [["utilitario", 28], ["berlina", 20], ["familiar", 11], ["todocamino", 16], ["furgoneta", 8], ["clasico", 2], ["descapotable", 2], ["deportivo", 3], ["camioneta", 3]];
const TWO_WHEELS: Mix = [["ciclomotor", 3], ["escuter", 5], ["moto", 3]];
/** Lo que circula. Autobuses y camiones, solo por calles anchas. */
const MOVING: Mix = [...COMMON, ["taxi", 6], ["policia", 3], ...TWO_WHEELS], WIDE: Mix = [...MOVING, ["autobus", 6], ["camion", 6]];

export const inLot = (seed: number) => pick(COMMON, seed);
export const atKerb = (seed: number) => pick([...COMMON, ...TWO_WHEELS], seed);
export const onRoad = (seed: number, wide: boolean) => pick(wide ? WIDE : MOVING, seed);
/** Escúteres de reparto: rótulo del cajón, su color y el de las letras. No circulan: los dan los locales. */
export const DELIVERY: Record<string, { text: string; box: number; ink: number }> = { pepemoto: { text: "PEPEPIZZA", box: 0xb8202c, ink: 0xfff3dc }, pacomoto: { text: "PACOBURGER", box: 0x5a3520, ink: 0xffb52e }, damamoto: { text: "DAMAS PIZZA", box: 0xf4f4f1, ink: 0x15528f } };
/** Vehículos de la policía: llevan agentes, sirena y luces. */
export const PATROL = new Set(["policia", "furgon"]);
/** Vehículos que no caben por las calles del barrio. */
export const LARGE = new Set(["autobus", "camion", "blindado"]);
