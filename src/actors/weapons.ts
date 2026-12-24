import type * as THREE from "three";
import type { Hold } from "./humans";
import { type Finish, Shape } from "./shape";

/** Cómo se sujeta: con los puños, un objeto de golpe, una mano, dos, al hombro o para lanzar. */
export type Grip = "fist" | "melee" | "one" | "two" | "shoulder" | "throw";
export interface Weapon {
  id: string; name: string; grip: Grip; /** Lo que cuesta en una autocaravana; los puños no se compran. */ price?: number; /** De un solo uso: se compra por unidades. */ single?: boolean;
  /** Daño por impacto; una persona aguanta 100. */ damage: number; /** Segundos entre disparos o golpes. */ rate: number; range: number;
  /** Segundos que deja aturdido. */ stun?: number; auto?: boolean; pellets?: number; /** Dispersión en radianes. */ spread?: number; mag?: number; reload?: number;
  /** Boca del cañón respecto a la empuñadura: altura y avance. */ muzzle?: [number, number];
}

/** Nombres genéricos: ninguna marca real. La munición de reserva no se acaba; solo hay que recargar. Las granadas se compran de una en una. */
export const WEAPONS: Weapon[] = [
  { id: "punos", name: "Puños", grip: "fist", damage: 26, rate: 0.42, range: 1.5 },
  { id: "bate", name: "Bate", price: 80, grip: "melee", damage: 60, rate: 0.62, range: 2 },
  { id: "pistola", name: "Pistola", price: 450, grip: "one", damage: 36, rate: 0.2, range: 110, spread: 0.008, mag: 12, reload: 1.1, muzzle: [0.07, 0.2] },
  { id: "subfusil", name: "Subfusil", price: 1400, grip: "one", damage: 18, rate: 0.075, range: 90, auto: true, spread: 0.028, mag: 30, reload: 1.4, muzzle: [0.07, 0.3] },
  { id: "escopeta", name: "Escopeta", price: 950, grip: "two", damage: 19, rate: 0.8, range: 45, pellets: 8, spread: 0.06, mag: 6, reload: 2, muzzle: [0.06, 0.72] },
  { id: "fusil", name: "Fusil", price: 2400, grip: "two", damage: 36, rate: 0.105, range: 180, auto: true, spread: 0.011, mag: 30, reload: 1.7, muzzle: [0.06, 0.62] },
  { id: "lanzacohetes", name: "Lanzacohetes", price: 5000, grip: "shoulder", damage: 0, rate: 0.6, range: 200, mag: 1, reload: 1.7, muzzle: [0.14, 0.7] },
  { id: "granada", name: "Granada", price: 150, grip: "throw", damage: 0, rate: 0.9, range: 60, single: true },
  { id: "electrica", name: "Pistola eléctrica", price: 280, grip: "one", damage: 4, rate: 0.5, range: 9, spread: 0.006, mag: 1, reload: 1.8, muzzle: [0.07, 0.16], stun: 4.5 },
  { id: "porra", name: "Porra", price: 120, grip: "melee", damage: 24, rate: 0.52, range: 1.75, stun: 2.4 },
];
/** Se puede usar al volante. */
export const drivable = (w: Weapon) => w.grip === "one" && !w.stun;

const STEEL: Finish = [0x2c2f33, 0, 0.45], DARK: Finish = [0x17181a, 0, 0.15], WOOD: Finish = [0x7a4a26, 0, 0.3], ASH: Finish = [0xc99a5e, 0, 0.35], OLIVE: Finish = [0x4d5636, 0, 0.12], BRASS: Finish = [0xb8862e, 0, 0.6], YELLOW: Finish = [0xe8b81c, 0, 0.35];

/** Giro del arma en la mano: cabeceo, y desvío respecto al rumbo de quien la lleva. */
export function weaponTilt(grip: Grip, h: Hold, forearm: number) {
  const two = grip === "two" || grip === "shoulder", rest = two ? -0.5 : grip === "throw" ? 0 : -1.35;
  return { pitch: grip === "melee" ? forearm + 0.9 - Math.PI / 2 : rest + (h.pitch + h.kick * 0.14 - rest) * h.aim - Math.sin(Math.PI * Math.min(1, h.reload * 1.2)) * 0.35 * Number(h.reload > 0), yaw: two ? 0.55 * (1 - h.aim) : 0 };
}

/** Modelo con la empuñadura en el origen y el cañón hacia −z. */
export function weaponModel(id: string): THREE.BufferGeometry | null {
  const s = new Shape();
  if (id === "bate") {
    s.tube([0, 0, 0.12], [0, 0, 0.09], 0.028, DARK, 10); s.tube([0, 0, 0.1], [0, 0, -0.2], 0.016, DARK, 10, 0.019); s.tube([0, 0, -0.2], [0, 0, -0.46], 0.019, ASH, 10, 0.034); s.tube([0, 0, -0.46], [0, 0, -0.74], 0.034, ASH, 10, 0.036); s.blob(0.036, 0.036, 0.02, 0, 0, -0.74, ASH);
  } else if (id === "porra") {
    s.tube([0, 0, 0.1], [0, 0, -0.42], 0.017, DARK, 8); s.blob(0.02, 0.02, 0.014, 0, 0, -0.42, DARK);
  } else if (id === "pistola") {
    s.box(0.03, 0.045, 0.2, 0, 0.075, -0.09, STEEL); s.box(0.028, 0.025, 0.17, 0, 0.042, -0.085, DARK); s.box(0.03, 0.12, 0.05, 0, -0.01, 0.0, DARK, 0.22); s.box(0.008, 0.008, 0.05, 0, 0.012, -0.055, DARK); s.box(0.006, 0.012, 0.01, 0, 0.102, -0.18, DARK); s.disc(0.009, 0, 0.078, -0.192, DARK, "z", -1);
  } else if (id === "electrica") {
    s.box(0.036, 0.055, 0.16, 0, 0.07, -0.07, YELLOW); s.box(0.042, 0.06, 0.045, 0, 0.07, -0.165, DARK); s.box(0.032, 0.12, 0.05, 0, -0.01, 0.0, DARK, 0.22); s.box(0.008, 0.008, 0.05, 0, 0.012, -0.055, DARK); s.box(0.038, 0.012, 0.08, 0, 0.075, -0.06, DARK); for (const y of [0.056, 0.084]) s.disc(0.007, 0, y, -0.189, BRASS, "z", -1);
  } else if (id === "subfusil") {
    s.box(0.045, 0.07, 0.27, 0, 0.07, -0.1, STEEL); s.box(0.034, 0.12, 0.045, 0, -0.01, 0, DARK, 0.15); s.box(0.026, 0.2, 0.034, 0, -0.03, -0.1, STEEL, -0.06); s.tube([0, 0.075, -0.23], [0, 0.075, -0.31], 0.012, DARK, 8); s.box(0.01, 0.02, 0.012, 0, 0.115, -0.21, DARK); s.box(0.012, 0.012, 0.2, 0, 0.09, 0.12, DARK); s.box(0.014, 0.08, 0.014, 0, 0.06, 0.22, DARK);
  } else if (id === "escopeta") {
    s.box(0.04, 0.065, 0.22, 0, 0.05, -0.08, STEEL); s.tube([0, 0.065, -0.18], [0, 0.065, -0.72], 0.014, STEEL, 8); s.tube([0, 0.034, -0.18], [0, 0.034, -0.6], 0.013, DARK, 8); s.tube([0, 0.034, -0.32], [0, 0.034, -0.5], 0.025, WOOD, 8); s.box(0.036, 0.055, 0.16, 0, 0.015, 0.09, WOOD, -0.25); s.box(0.04, 0.11, 0.2, 0, -0.02, 0.25, WOOD, -0.12); s.box(0.042, 0.112, 0.012, 0, -0.035, 0.352, DARK, -0.12);
  } else if (id === "fusil") {
    s.box(0.045, 0.08, 0.28, 0, 0.055, -0.08, STEEL); s.box(0.034, 0.12, 0.045, 0, -0.03, 0.0, DARK, 0.3); s.box(0.03, 0.2, 0.06, 0, -0.06, -0.12, DARK, -0.25); s.box(0.05, 0.055, 0.22, 0, 0.055, -0.32, WOOD); s.tube([0, 0.06, -0.42], [0, 0.06, -0.62], 0.011, STEEL, 8); s.box(0.014, 0.05, 0.016, 0, 0.085, -0.56, DARK); s.box(0.04, 0.09, 0.24, 0, 0.02, 0.18, WOOD, -0.1); s.box(0.02, 0.03, 0.12, 0, 0.115, -0.08, DARK);
  } else if (id === "lanzacohetes") {
    s.tube([0, 0.14, 0.5], [0, 0.14, -0.6], 0.055, OLIVE, 12); s.tube([0, 0.14, -0.58], [0, 0.14, -0.7], 0.055, DARK, 12, 0.068); s.tube([0, 0.14, 0.62], [0, 0.14, 0.5], 0.08, DARK, 12, 0.055); s.box(0.034, 0.12, 0.05, 0, 0.02, 0, DARK, 0.15); s.box(0.034, 0.1, 0.04, 0, 0.03, -0.26, DARK); s.box(0.03, 0.09, 0.05, -0.075, 0.2, -0.1, DARK);
  } else if (id === "granada") {
    s.blob(0.036, 0.046, 0.036, 0, 0, 0, OLIVE); s.tube([0, 0.04, 0], [0, 0.07, 0], 0.014, STEEL, 8); s.box(0.012, 0.07, 0.014, 0.028, 0.035, 0, BRASS, 0, 1);
  } else if (id === "cohete") {
    s.tube([0, 0, 0.22], [0, 0, -0.16], 0.04, OLIVE, 10); s.tube([0, 0, -0.16], [0, 0, -0.32], 0.045, DARK, 10, 0.006); for (const a of [0, 1]) s.box(a ? 0.004 : 0.16, a ? 0.16 : 0.004, 0.09, 0, 0, 0.18, STEEL);
  } else return null;
  return s.build();
}
