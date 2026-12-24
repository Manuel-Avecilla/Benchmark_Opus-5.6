import * as THREE from "three";
import { random } from "../core/math";
import type { Terrain } from "../world/data";
import { PAINTS, parkedGeometry, SPECS } from "./models";

const KINDS = ["utilitario", "berlina", "deportivo", "furgoneta"], FAR = 170, SHADOW = 85, MAX = 420, CELL = 30;

export interface Slot { id: number; x: number; z: number; a: number; kind: string; paint: number }

/**
 * Coches que llenan los aparcamientos. De lejos son decorado instanciado, sin física; al acercarse el jugador,
 * Traffic los cambia por vehículos de verdad y aquí se dejan de dibujar.
 */
export class Parked {
  readonly group = new THREE.Group();
  readonly taken = new Set<number>();
  private slots: Slot[] = [];
  private grid = new Map<string, Slot[]>();
  private meshes = new Map<string, THREE.InstancedMesh>();
  private matrix = new Map<number, THREE.Matrix4>();
  private close = new Map<string, number>();
  private shown = new Map<string, number>();
  private at = new THREE.Vector2(Infinity, 0);
  private color = new THREE.Color();

  constructor(data: Int16Array, private terrain: Terrain) {
    for (let i = 0; i < data.length / 4; i++) {
      const [x, z, a, seed] = data.subarray(i * 4, i * 4 + 4), r = random(seed + 1), k = r();
      const slot: Slot = { id: i, x: x / 10, z: z / 10, a: a / 1000, kind: KINDS[k < 0.48 ? 0 : k < 0.86 ? 1 : k < 0.92 ? 2 : 3], paint: Math.floor(r() * PAINTS.length) };
      const key = `${Math.floor(slot.x / CELL)},${Math.floor(slot.z / CELL)}`, cell = this.grid.get(key);
      this.slots.push(slot);
      if (cell) cell.push(slot); else this.grid.set(key, [slot]);
    }
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    for (const kind of KINDS) {
      const mesh = new THREE.InstancedMesh(parkedGeometry(kind), mat, MAX);
      mesh.setColorAt(0, this.color);
      mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = true;
      // solo proyectan sombra los que caben en su mapa: son los primeros de la lista
      mesh.onBeforeShadow = () => { mesh.count = this.close.get(kind) ?? 0; };
      mesh.onAfterShadow = () => { mesh.count = this.shown.get(kind) ?? 0; };
      this.meshes.set(kind, mesh);
      this.group.add(mesh);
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
    for (const m of this.meshes.values()) m.count = 0;
    const all = this.near(eye.x, eye.z, FAR), close = (s: Slot) => Math.hypot(s.x - eye.x, s.z - eye.z) < SHADOW;
    const lit = all.filter(close);
    for (const [i, s] of [...lit, ...all.filter((s) => !close(s))].entries()) {
      if (i === lit.length) for (const [k, m] of this.meshes) this.close.set(k, m.count);
      const m = this.meshes.get(s.kind)!;
      if (this.taken.has(s.id) || m.count >= MAX) continue;
      m.setMatrixAt(m.count, this.pose(s));
      m.setColorAt(m.count++, this.color.setHex(PAINTS[s.paint]));
    }
    if (lit.length === all.length) for (const [k, m] of this.meshes) this.close.set(k, m.count);
    for (const [k, m] of this.meshes) { this.shown.set(k, m.count); m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; m.visible = m.count > 0; }
  }
}
