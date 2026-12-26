import * as THREE from "three";
import type { Box } from "../map/shapes";
import type { Walls } from "./collision";

/** Lo que necesita una capa para poner y quitar choques. */
export type Solid = Pick<Walls, "add" | "remove">;
export type AddWall = (...args: Parameters<Walls["add"]>) => void;
interface Cell<T> { items: T[]; meshes: THREE.Mesh[]; walls: number[] }

/** Elementos repartidos por zonas: al cambiar la lista solo se rehacen las zonas en las que algo es distinto. */
export class Layer<T> {
  readonly group = new THREE.Group();
  private cells = new Map<string, Cell<T>>();

  constructor(private walls: Solid, private key: (item: T) => string, private points: (item: T) => [number, number][], private build: (items: T[], wall: AddWall) => THREE.Mesh[]) {}

  /** `stale`: rectángulos en los que ha cambiado el suelo, y con él la altura a la que se apoya todo. */
  set(list: T[], stale: Box[] = []) {
    const next = new Map<string, T[]>();
    for (const it of list) { const k = this.key(it), l = next.get(k); if (l) l.push(it); else next.set(k, [it]); }
    for (const [k, cell] of this.cells) if (!next.has(k)) { this.clear(cell); this.cells.delete(k); }
    for (const [k, items] of next) {
      const old = this.cells.get(k);
      if (old && old.items.length === items.length && items.every((it, i) => it === old.items[i]) && !(stale.length && items.some((it) => this.points(it).some(([x, z]) => stale.some((b) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1))))) continue;
      if (old) this.clear(old);
      const walls: number[] = [], meshes = this.build(items, (...w) => { walls.push(this.walls.add(...w)); });
      for (const m of meshes) { if (!(m as THREE.InstancedMesh).isInstancedMesh) m.geometry.computeBoundingSphere(); this.group.add(m); }
      this.cells.set(k, { items, meshes, walls });
    }
  }

  private clear(c: Cell<T>) {
    for (const m of c.meshes) { this.group.remove(m); if (m.userData.own) m.geometry.dispose(); (m as THREE.InstancedMesh).dispose?.(); }
    for (const id of c.walls) this.walls.remove(id);
  }
}
