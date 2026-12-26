import { boxOf, meet, within, type Box, type Pt } from "../map/shapes";
import type { Building } from "./data";
import { ringsOf, type Wall } from "./reshape";

const CELL = 25;
interface Print { rings: Pt[][]; b: Box; of: Building }
/** Plantas de los edificios, para saber dónde acaba una acera y qué edificio hay en un punto. */
export class Footprints {
  private grid = new Map<string, Print[]>();
  private prints = new Map<Building, Print>();

  private *cells(b: Box) { for (let i = Math.floor(b.x0 / CELL); i <= Math.floor(b.x1 / CELL); i++) for (let j = Math.floor(b.z0 / CELL); j <= Math.floor(b.z1 / CELL); j++) yield `${i},${j}`; }
  add(of: Building) {
    // el primer contorno, por fuera; los demás, patios
    const rings = ringsOf(of), f: Print = { of, rings, b: boxOf(rings[0]) };
    this.prints.set(of, f);
    for (const k of this.cells(f.b)) { const l = this.grid.get(k); if (l) l.push(f); else this.grid.set(k, [f]); }
  }
  /** Cambia un edificio por otro, o por ninguno. */
  swap(old: Building, now?: Building) {
    const f = this.prints.get(old);
    if (f) { this.prints.delete(old); for (const k of this.cells(f.b)) this.grid.set(k, this.grid.get(k)!.filter((o) => o !== f)); }
    if (now) this.add(now);
  }
  box(of: Building) { return this.prints.get(of)?.b; }
  /** Edificios que tocan un recuadro. */
  around(b: Box) { return [...new Set([...this.cells(b)].flatMap((k) => this.grid.get(k) ?? []))].filter((f) => meet(f.b, b)).map((f) => f.of); }

  private cell(x: number, z: number) { return this.grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []; }
  has(x: number, z: number) { return this.cell(x, z).some((f) => covers(f, x, z)); }
  /** Edificios que ocupan un punto: puede haber uno encima de otro. */
  at(x: number, z: number) { return this.cell(x, z).filter((f) => covers(f, x, z)).map((f) => f.of); }
  /** Parte de una pared que tiene otro edificio pegado por fuera. */
  joined({ a, b }: Wall, not: Building) {
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, spots = [0.08, 0.3, 0.5, 0.7, 0.92];
    return spots.filter((t) => this.at(a[0] + dx * t - (dz / l) * 0.3, a[1] + dz * t + (dx / l) * 0.3).some((o) => o !== not && o.b === undefined)).length / spots.length;
  }
}
const covers = ({ rings, b }: Print, x: number, z: number) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && rings.filter((r) => within(r, x, z)).length % 2 === 1;
