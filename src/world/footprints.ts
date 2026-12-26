import { boxOf, within, type Box, type Pt } from "../map/shapes";

const CELL = 25;
/** Plantas de los edificios, para saber dónde acaba una acera. */
export class Footprints {
  private grid = new Map<string, { rings: Pt[][]; b: Box }[]>();

  /** Contornos en decímetros: el primero, por fuera; los demás, patios. */
  add(rings: number[][]) {
    const f = { rings: rings.map((r) => Array.from({ length: r.length / 2 }, (_, i): Pt => [r[2 * i] / 10, r[2 * i + 1] / 10])), b: { x0: 0, z0: 0, x1: 0, z1: 0 } };
    f.b = boxOf(f.rings[0]);
    for (let i = Math.floor(f.b.x0 / CELL); i <= Math.floor(f.b.x1 / CELL); i++) for (let j = Math.floor(f.b.z0 / CELL); j <= Math.floor(f.b.z1 / CELL); j++) { const k = `${i},${j}`, l = this.grid.get(k); if (l) l.push(f); else this.grid.set(k, [f]); }
  }
  has(x: number, z: number) { return !!this.grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`)?.some(({ rings, b }) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && rings.filter((r) => within(r, x, z)).length % 2 === 1); }
}
