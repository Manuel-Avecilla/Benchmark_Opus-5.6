import * as THREE from "three";
import type { Vehicle } from "./vehicle";

const MAX = 90, LIFE = 1.8;
interface Puff { x: number; y: number; z: number; vx: number; vz: number; age: number; dark: boolean }

/** Humo del motor de los vehículos muy golpeados. */
export class Smoke {
  readonly mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.4, depthWrite: false, flatShading: true }), MAX);
  readonly puffs: Puff[] = [];
  private m = new THREE.Matrix4(); private c = new THREE.Color(); private timer = 0;

  constructor() { this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.setColorAt(0, this.c); }

  update(dt: number, cars: Vehicle[]) {
    for (const p of this.puffs) { p.age += dt; p.x += p.vx * dt; p.z += p.vz * dt; p.y += 1.3 * dt; }
    while (this.puffs.length && this.puffs[0].age > LIFE) this.puffs.shift();
    if ((this.timer -= dt) > 0) return;
    this.timer = 0.11;
    for (const v of cars) {
      if (v.damage < 0.5 || v.spec.pedal || this.puffs.length >= MAX) continue;
      const o = v.spec.bike ? 0 : v.spec.length * 0.36, r = () => Math.random() - 0.5;
      this.puffs.push({ x: v.x + v.fx * o + r() * 0.4, y: v.y + 0.85, z: v.z + v.fz * o + r() * 0.4, vx: v.fx * v.vf * 0.25 + r() * 0.5, vz: v.fz * v.vf * 0.25 + r() * 0.5, age: 0, dark: v.damage > 0.8 });
    }
  }

  draw() {
    this.puffs.forEach((p, i) => {
      const t = p.age / LIFE, s = 0.75 * Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.12));
      this.mesh.setMatrixAt(i, this.m.makeRotationY(p.age + i).scale(new THREE.Vector3(s, s, s)).setPosition(p.x, p.y, p.z));
      this.mesh.setColorAt(i, this.c.setHex(p.dark ? 0x2b2927 : 0xb9b7b2));
    });
    this.mesh.count = this.puffs.length;
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true;
  }
}
