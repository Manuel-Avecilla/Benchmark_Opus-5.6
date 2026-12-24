import * as THREE from "three";
import type { Vehicle } from "./vehicle";

const MAX = 160, LIFE = 1.8;
interface Puff { x: number; y: number; z: number; vx: number; vz: number; age: number; size: number; life: number; tone: number; rise: number }

/** Humo: del motor de los vehículos muy golpeados, de incendios, de explosiones y polvo de los impactos. */
export class Smoke {
  readonly mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.4, depthWrite: false, flatShading: true }), MAX);
  readonly puffs: Puff[] = [];
  private m = new THREE.Matrix4(); private c = new THREE.Color(); private s = new THREE.Vector3(); private timer = 0;

  constructor() { this.mesh.renderOrder = 2; this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.setColorAt(0, this.c); }

  add(p: Omit<Puff, "age">) { if (this.puffs.length >= MAX) this.puffs.shift(); this.puffs.push({ ...p, age: 0 }); }

  update(dt: number, cars: Vehicle[]) {
    let n = 0;
    for (const p of this.puffs) { p.age += dt; p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.rise * dt; if (p.age < p.life) this.puffs[n++] = p; }
    this.puffs.length = n;
    if ((this.timer -= dt) > 0) return;
    this.timer = 0.11;
    for (const v of cars) {
      // goma quemada en el asfalto, polvo fuera de él
      if (v.slip > 3.4 && v.speed > 0.6 && this.puffs.length < MAX - 40) for (const k of [-1, 1]) { const w = k * v.spec.track; this.add({ x: v.x - v.fx * v.spec.axle - v.fz * w, y: v.y + 0.2, z: v.z - v.fz * v.spec.axle + v.fx * w, vx: -v.fz * v.vl * 0.2, vz: v.fx * v.vl * 0.2, size: 0.35 + Math.min(0.5, v.slip * 0.05), life: 0.8, rise: 0.7, tone: v.loose ? 0xb9a47c : 0xdcdad4 }); }
      if (v.damage < 0.5 || v.spec.pedal || this.puffs.length >= MAX - 30 || (v.wreck && v.burn <= 0)) continue;
      const alight = v.burn > 0, o = v.spec.bike || v.wreck ? 0 : v.spec.length * 0.36, r = () => Math.random() - 0.5;
      this.add({ x: v.x + v.fx * o + r() * 0.4, y: v.y + v.hop + (alight ? 1.5 : 0.85), z: v.z + v.fz * o + r() * 0.4, vx: v.fx * v.vf * 0.25 + r() * 0.5, vz: v.fz * v.vf * 0.25 + r() * 0.5, size: alight ? 1.1 : 0.75, life: alight ? 2.6 : LIFE, rise: alight ? 2.1 : 1.3, tone: v.damage > 0.8 ? 0x2b2927 : 0xb9b7b2 });
    }
  }

  draw() {
    this.puffs.forEach((p, i) => {
      const s = p.size * Math.sin(Math.PI * Math.min(1, (p.age / p.life) * 0.85 + 0.12));
      this.mesh.setMatrixAt(i, this.m.makeRotationY(p.age + i).scale(this.s.setScalar(s)).setPosition(p.x, p.y, p.z));
      this.mesh.setColorAt(i, this.c.setHex(p.tone));
    });
    this.mesh.count = this.puffs.length; this.mesh.visible = this.mesh.count > 0;
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true;
  }
}
