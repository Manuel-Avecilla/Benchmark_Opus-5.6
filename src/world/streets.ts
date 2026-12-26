import { within } from "../map/shapes";
import type { Edge, WorldInfo } from "./data";

export interface Street extends Edge { len: number; cum: number[]; id: number }
export interface Spot { x: number; z: number; a: number }
const CELL = 40;

/** Grafo de calles en metros: consultas de posición, calle más cercana y límites del mapa. */
export class StreetMap {
  edges: Street[] = [];
  out: number[][] = [];
  private grid = new Map<string, Set<number>>();
  /** Cruces y puntas: dónde están y cuántas calles llegan. */
  readonly joints = new Map<number, { x: number; z: number; n: number }>();
  readonly poly: [number, number][];
  readonly places: { name: string; color: string; poly: [number, number][] }[];

  constructor(info: WorldInfo) {
    this.poly = info.playable.map(([x, z]) => [x / 10, z / 10]);
    this.places = info.places.map(([name, , , p, color]) => ({ name, color, poly: Array.from({ length: p.length / 2 }, (_, i): [number, number] => [p[i * 2] / 10, p[i * 2 + 1] / 10]) })).sort((a, b) => a.poly.length - b.poly.length);
    this.load(info.nodes, info.edges);
  }

  /** Cambia el grafo entero. */
  load(nodes: [number, number][], edges: Edge[]) {
    this.grid.clear(); this.joints.clear();
    this.out = nodes.map(() => []);
    this.edges = edges.map((e, id) => {
      const p = e.p.map((v) => v / 10), cum = [0];
      for (let i = 2; i < p.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]));
      return { ...e, p, cum, len: cum[cum.length - 1], id };
    });
    for (const e of this.edges) {
      if (e.len < 0.5 || e.gone) continue;
      for (const [n, x, z] of [[e.a, e.p[0], e.p[1]], [e.b, ...e.p.slice(-2)]]) { const o = this.joints.get(n); if (o) o.n++; else this.joints.set(n, { x, z, n: 1 }); }
      this.out[e.a].push(e.id);
      if (!e.o) this.out[e.b].push(e.id);
      for (let s = 0; s <= e.len; s += 15) {
        const q = this.at(e, s), k = `${Math.floor(q.x / CELL)},${Math.floor(q.z / CELL)}`;
        let set = this.grid.get(k);
        if (!set) this.grid.set(k, (set = new Set()));
        set.add(e.id);
      }
    }
  }

  /** Punto a `s` metros del inicio, desplazado `off` metros a la derecha. `a` es el rumbo (0 = norte, -z). */
  at(e: Street, s: number, off = 0): Spot {
    let i = 1;
    while (i < e.cum.length - 1 && e.cum[i] < s) i++;
    const l = e.cum[i] - e.cum[i - 1] || 1, t = Math.min(1, Math.max(0, (s - e.cum[i - 1]) / l));
    const ax = e.p[2 * i - 2], az = e.p[2 * i - 1], dx = (e.p[2 * i] - ax) / l, dz = (e.p[2 * i + 1] - az) / l;
    return { x: ax + dx * l * t - dz * off, z: az + dz * l * t + dx * off, a: Math.atan2(-dx, -dz) };
  }

  near(x: number, z: number, r: number) {
    const found = new Set<number>();
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
      for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++)
        this.grid.get(`${i},${j}`)?.forEach((id) => found.add(id));
    return [...found].map((id) => this.edges[id]);
  }

  nearest(x: number, z: number, r = 40, ok: (e: Street) => boolean = () => true) {
    let best: { e: Street; s: number; d: number; side: number } | null = null;
    for (const e of this.near(x, z, r)) {
      if (!ok(e)) continue;
      for (let i = 1; i < e.cum.length; i++) {
        const ax = e.p[2 * i - 2], az = e.p[2 * i - 1], dx = e.p[2 * i] - ax, dz = e.p[2 * i + 1] - az, l2 = dx * dx + dz * dz || 1;
        const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l2));
        const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
        if (!best || d < best.d) best = { e, s: e.cum[i - 1] + t * Math.sqrt(l2), d, side: dx * (z - az) - dz * (x - ax) };
      }
    }
    return best;
  }

  inside(x: number, z: number, p = this.poly) { return within(p, x, z); }

  /** Nombre de la zona. Las divisorias son la A-376 y el inicio del cerro de Olivar de Quintos. */
  zone(x: number, z: number) {
    const own = this.places.find((p) => this.inside(x, z, p.poly));
    if (own) return own.name;
    if (x > 640 && z < -560) return "Residencial Sevilla-Golf";
    // A-376: recta aproximada entre (-520, -1180) y (560, -100)
    if (z < x * 1.0 - 660 + 0 && z < -100) return "Condequinto";
    return z > 850 ? "Olivar de Quintos" : "Montequinto";
  }
}
