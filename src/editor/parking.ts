import { inSpace, type Space } from "../map/bays";
import type { Car } from "../map/compose";
import { newId, type Bare, type Edits } from "../map/edits";
import type { World } from "../world/world";

/** Plaza señalada en el mapa. Con `id`, sale de un aparcamiento hecho a mano. */
export interface Slot extends Space { side?: number; id?: string }

/** Plaza quitada en un punto, si la hay. */
export const vacancy = (e: Edits, x: number, z: number) => e.add.find((f): f is Bare => f.t === "plaza" && !f.car && inSpace(f, x, z));

/**
 * Plaza que hay en un punto, con coche o sin él. Las hechas a mano se conocen; las del mapa se leen de sus rayas, y si no
 * tienen, como en las filas en línea, del coche que las ocupa.
 */
export function slotAt(world: World, x: number, z: number): Slot | null {
  const { scene } = world, made = scene.spaces.find((s) => inSpace(s, x, z));
  if (made) return made;
  const car = scene.cars.find((c) => !c.id && inSpace({ x: c.x, z: c.z, a: c.a, w: 2.2, l: 5 }, x, z));
  if (car) { x = car.x; z = car.z; }
  const lines = world.lines(x, z, 8).map((o) => { const s = Math.sin(o.a), k = Math.cos(o.a), dx = o.x - x, dz = o.z - z; return { ...o, off: dx * k - dz * s, along: dx * s + dz * k }; });
  const beside = lines.filter((o) => Math.abs(o.along) < o.l / 2 + 0.3).sort((p, q) => Math.abs(p.off) - Math.abs(q.off))[0];
  if (beside) {
    const row = lines.filter((o) => Math.abs(Math.sin(o.a - beside.a)) < 0.12 && Math.abs(o.along - beside.along) < 1.5).map((o) => ({ ...o, off: Math.cos(o.a - beside.a) < 0 ? -o.off : o.off })).sort((p, q) => p.off - q.off);
    const i = row.findIndex((o) => o.off > 0), [lo, hi] = [row[i - 1], row[i]], fits = (d: number) => d > 1.9 && d < 3.7;
    // en una fila en línea las rayas cortas van de lado: ahí manda el coche
    if (lo && hi && fits(hi.off - lo.off) && !(car && Math.abs(Math.sin(car.a - beside.a)) > 0.5)) {
      const off = (lo.off + hi.off) / 2, along = (lo.along + hi.along) / 2, s = Math.sin(beside.a), k = Math.cos(beside.a), end = (o: typeof lo, d: number) => !row.some((q) => fits((q.off - o.off) * d));
      return { x: x + k * off + s * along, z: z - s * off + k * along, a: beside.a, w: hi.off - lo.off, l: Math.min(lo.l, hi.l), side: (end(hi, 1) ? 1 : 0) | (end(lo, -1) ? 2 : 0) };
    }
  }
  return car ? { x: car.x, z: car.z, a: car.a, w: 2.3, l: 4.9 } : null;
}

const round = (v: number, k: number) => Math.round(v * k) / k;
/** Cambio que quita una plaza o, con `car`, solo el coche que tiene. */
export const vacate = ({ x, z, a, w, l, side }: Slot, car = false): Bare => ({ id: newId(), t: "plaza", x: round(x, 100), z: round(z, 100), a: round(a, 1e4), w: round(w, 100), l: round(l, 100), ...(side ? { side } : {}), ...(car ? { car: 1 } : {}) });
/** Hueco que ocupa un coche del mapa, sin mirar las rayas. */
export const under = (c: Car): Slot => ({ x: c.x, z: c.z, a: c.a, w: 1.8, l: 4 });
