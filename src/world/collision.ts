/** Colisiones en planta: segmentos de muro en una rejilla. Los edificios son verticales, así que basta con 2D. */
const CELL = 8;
const key = (i: number, j: number) => i * 73856093 ^ j * 19349663;

/** Celdas de la rejilla que pisa un segmento. */
function cells(ax: number, az: number, bx: number, bz: number) {
  // paso corto: con uno mayor se saltan las celdas que el muro corta por la esquina y queda un agujero
  const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5) || 1, found = new Set<number>();
  for (let s = 0; s <= steps; s++) found.add(key(Math.floor((ax + (bx - ax) * s / steps) / CELL), Math.floor((az + (bz - az) * s / steps) / CELL)));
  return found;
}

export interface Hit { x: number; z: number; nx: number; nz: number; depth: number }

export class Walls {
  private grid = new Map<number, number[]>();
  private seg: number[] = [];
  /** Intervalo de alturas en que actúa cada segmento; los muros normales, siempre. */
  private range = new Map<number, [number, number]>();

  /** Altura hasta la que cada segmento para una bala, si no es la de su intervalo: una reja solo lo hace en la parte de obra. */
  private cover = new Map<number, number>();

  /** Sitios que han dejado libres los segmentos quitados. */
  private spare: number[] = [];

  add(ax: number, az: number, bx: number, bz: number, from?: number, to?: number, cover?: number) {
    const id = this.spare.pop() ?? this.seg.length;
    if (cover !== undefined) this.cover.set(id, cover);
    if (from !== undefined && to !== undefined) this.range.set(id, [from, to]);
    [ax, az, bx, bz].forEach((v, i) => { this.seg[id + i] = v; });
    for (const k of cells(ax, az, bx, bz)) { const cell = this.grid.get(k); if (cell) cell.push(id); else this.grid.set(k, [id]); }
    return id;
  }

  /** Quita un segmento para siempre. */
  remove(id: number) {
    const [ax, az, bx, bz] = this.away.get(id) ?? this.seg.slice(id, id + 4);
    for (const k of cells(ax, az, bx, bz)) { const cell = this.grid.get(k), i = cell?.indexOf(id) ?? -1; if (i >= 0) cell!.splice(i, 1); }
    this.away.delete(id); this.cover.delete(id); this.range.delete(id); this.seg.fill(1e9, id, id + 4); this.spare.push(id);
  }

  /** Quita de en medio un segmento o lo vuelve a poner: para lo que se abre y se cierra. */
  open(id: number, yes: boolean) {
    const was = this.away.get(id);
    if (yes === !!was) return;
    if (was) { was.forEach((v, i) => (this.seg[id + i] = v)); this.away.delete(id); } else { this.away.set(id, this.seg.slice(id, id + 4)); this.seg.fill(1e9, id, id + 4); }
  }
  private away = new Map<number, number[]>();

  private near(x: number, z: number, r: number, visit: (id: number) => void) {
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
      for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++)
        this.grid.get(key(i, j))?.forEach(visit);
  }

  /** Saca un círculo de los muros. Devuelve el último contacto, si lo hay. */
  push(p: { x: number; z: number }, r: number, y = 0): Hit | null {
    let hit: Hit | null = null;
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      this.near(p.x, p.z, r, (id) => {
        const span = this.range.get(id);
        if (span && (y < span[0] || y > span[1])) return;
        const s = this.seg, ax = s[id], az = s[id + 1], ex = s[id + 2] - ax, ez = s[id + 3] - az;
        const t = Math.min(1, Math.max(0, ((p.x - ax) * ex + (p.z - az) * ez) / (ex * ex + ez * ez || 1)));
        const dx = p.x - ax - ex * t, dz = p.z - az - ez * t, d = Math.hypot(dx, dz);
        if (d >= r || d < 1e-6) return;
        const nx = dx / d, nz = dz / d;
        p.x += nx * (r - d); p.z += nz * (r - d);
        hit = { x: ax + ex * t, z: az + ez * t, nx, nz, depth: r - d };
        moved = true;
      });
      if (!moved) break;
    }
    return hit;
  }

  /** Como `ray`, pero en tres dimensiones y contando los muros con altura: para balas, cohetes y explosiones. */
  shot(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    let best = 1;
    const dx = bx - ax, dz = bz - az, r = Math.max(Math.abs(dx), Math.abs(dz)) / 2;
    this.near((ax + bx) / 2, (az + bz) / 2, r + 0.5, (id) => {
      const s = this.seg, ex = s[id + 2] - s[id], ez = s[id + 3] - s[id + 1], det = dx * ez - dz * ex;
      if (Math.abs(det) < 1e-9) return;
      const qx = s[id] - ax, qz = s[id + 1] - az, t = (qx * ez - qz * ex) / det, u = (qx * dz - qz * dx) / det;
      if (t < 0 || t >= best || u < 0 || u > 1) return;
      const y = ay + (by - ay) * t, span = this.range.get(id);
      if ((span && y < span[0]) || y > (this.cover.get(id) ?? span?.[1] ?? Infinity)) return;
      best = t;
    });
    return best;
  }

  /** Fracción libre (0..1) del segmento a-b antes de tocar un muro. */
  ray(ax: number, az: number, bx: number, bz: number) {
    let best = 1;
    const dx = bx - ax, dz = bz - az, r = Math.hypot(dx, dz) / 2;
    this.near((ax + bx) / 2, (az + bz) / 2, r + 1, (id) => {
      if (this.range.has(id)) return;
      const s = this.seg, ex = s[id + 2] - s[id], ez = s[id + 3] - s[id + 1], det = dx * ez - dz * ex;
      if (Math.abs(det) < 1e-9) return;
      const qx = s[id] - ax, qz = s[id + 1] - az, t = (qx * ez - qz * ex) / det, u = (qx * dz - qz * dx) / det;
      if (t >= 0 && t < best && u >= 0 && u <= 1) best = t;
    });
    return best;
  }
}
