import { boxOf, within, type Box, type Pt } from "../map/shapes";
import type { Building } from "./data";

const CELL = 25;
interface Print { rings: Pt[][]; b: Box; of: Building }
/** Plantas de los edificios, para saber dónde acaba una acera y qué edificio hay en un punto. */
export class Footprints {
  private grid = new Map<string, Print[]>();

  add(of: Building) {
    // el primer contorno, por fuera; los demás, patios
    const f: Print = { of, rings: of.r.map((r) => Array.from({ length: r.length / 2 }, (_, i): Pt => [r[2 * i] / 10, r[2 * i + 1] / 10])), b: { x0: 0, z0: 0, x1: 0, z1: 0 } };
    f.b = boxOf(f.rings[0]);
    for (let i = Math.floor(f.b.x0 / CELL); i <= Math.floor(f.b.x1 / CELL); i++) for (let j = Math.floor(f.b.z0 / CELL); j <= Math.floor(f.b.z1 / CELL); j++) { const k = `${i},${j}`, l = this.grid.get(k); if (l) l.push(f); else this.grid.set(k, [f]); }
  }
  private cell(x: number, z: number) { return this.grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []; }
  has(x: number, z: number) { return this.cell(x, z).some((f) => covers(f, x, z)); }
  /** Edificios que ocupan un punto: puede haber uno encima de otro. */
  at(x: number, z: number) { return this.cell(x, z).filter((f) => covers(f, x, z)).map((f) => f.of); }
}
const covers = ({ rings, b }: Print, x: number, z: number) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && rings.filter((r) => within(r, x, z)).length % 2 === 1;
