import * as THREE from "three";
import { random } from "../core/math";
import type { Terrain } from "../world/data";
import { distantFleet } from "./fleet";
import { inLot, paintOf, SPECS } from "./specs";

const MAX = 1400, CELL = 30;

export interface Slot { id: number; x: number; z: number; a: number; kind: string; paint: number }

/**
 * Coches que llenan los aparcamientos. De lejos son decorado instanciado, sin física; al acercarse el jugador,
 * Traffic los cambia por vehículos de verdad y aquí se dejan de dibujar.
 */
export class Parked {
  private fleet = distantFleet(MAX);
  readonly group = this.fleet.mesh;
  readonly taken = new Set<number>();
  private slots: Slot[] = [];
  private grid = new Map<string, Slot[]>();
  private matrix = new Map<number, THREE.Matrix4>();
  private at = new THREE.Vector2(Infinity, 0);

  /** Radio en el que se dibujan. */
  far = 170;

  constructor(private terrain: Terrain) {}

  load(cars: { x: number; z: number; a: number; seed: number }[]) {
    this.slots = []; this.grid.clear(); this.matrix.clear(); this.taken.clear(); this.at.x = Infinity;
    for (const [i, { x, z, a, seed }] of cars.entries()) {
      const slot: Slot = { id: i, x, z, a, kind: inLot(seed + 1), paint: Math.floor(random(seed + 1)() * 1e4) };
      const key = `${Math.floor(slot.x / CELL)},${Math.floor(slot.z / CELL)}`, cell = this.grid.get(key);
      this.slots.push(slot);
      if (cell) cell.push(slot); else this.grid.set(key, [slot]);
    }
  }

  get count() { return this.slots.length; }
  slot(id: number) { return this.slots[id]; }

  near(x: number, z: number, r: number) {
    const out: Slot[] = [];
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
      for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++)
        for (const s of this.grid.get(`${i},${j}`) ?? []) if (Math.hypot(s.x - x, s.z - z) < r) out.push(s);
    return out;
  }

  take(id: number) { this.taken.add(id); this.at.x = Infinity; }
  free(id: number) { if (this.taken.delete(id)) this.at.x = Infinity; }

  /** Apoyado en el terreno, que puede estar en cuesta. */
  private pose(s: Slot) {
    let m = this.matrix.get(s.id);
    if (!m) {
      const { axle, track } = SPECS[s.kind], fx = -Math.sin(s.a), fz = -Math.cos(s.a), h = (f: number, r: number) => this.terrain.height(s.x + fx * f - fz * r, s.z + fz * f + fx * r);
      const front = h(axle, 0), back = h(-axle, 0), left = h(0, -track), right = h(0, track);
      m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.atan2(front - back, 2 * axle), s.a, Math.atan2(right - left, 2 * track), "YXZ")).setPosition(s.x, (front + back) / 2, s.z);
      this.matrix.set(s.id, m);
    }
    return m;
  }

  draw(eye: THREE.Vector3) {
    if (Math.hypot(eye.x - this.at.x, eye.z - this.at.y) < 10) return;
    this.at.set(eye.x, eye.z);
    this.fleet.begin();
    for (const s of this.near(eye.x, eye.z, this.far)) if (!this.taken.has(s.id)) this.fleet.put(s.kind, this.pose(s), paintOf(s.kind, s.paint));
    this.fleet.end();
  }
}
