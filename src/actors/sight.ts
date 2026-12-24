import { wrap } from "../core/math";

/** Lo que abarca la vista: alcance, medio ángulo en radianes y distancia a la que nota a alguien aunque esté detrás. */
export interface Eye { range: number; half: number; near: number }
export const ON_FOOT: Eye = { range: 45, half: 0.95, near: 4.5 }, IN_CAR: Eye = { range: 64, half: 0.82, near: 7 };

/** Si un punto cae dentro del cono de quien está en `x`, `z` con rumbo `a`. No mira si hay muros. */
export function inCone(e: Eye, x: number, z: number, a: number, tx: number, tz: number) {
  const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz);
  return d < e.near || (d < e.range && Math.abs(wrap(Math.atan2(-dx, -dz) - a)) < e.half);
}
/** Agente o patrulla en el radar; `cone`, el contorno de lo que ve, recortado por los muros. */
export interface Mark { x: number; z: number; sees: boolean; cone: { x: number; z: number }[] }
