import * as THREE from "three";
import { merge } from "../world/props";

const MAX = 12, COATS = [0xc79a5b, 0x3a2c22, 0xe6dccb, 0x7a5a3c, 0x1f1d1c];

/** Perros de paseo: cuerpo y cuatro patas que se cruzan al trote. */
export class Dogs {
  readonly group = new THREE.Group();
  private body: THREE.InstancedMesh; private legs: THREE.InstancedMesh[];
  private n = 0;
  private m = new THREE.Matrix4(); private l = new THREE.Matrix4(); private c = new THREE.Color();

  constructor() {
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, tilt = 0) => new THREE.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z);
    const mat = new THREE.MeshLambertMaterial({ flatShading: true });
    const add = (g: THREE.BufferGeometry) => { const mesh = new THREE.InstancedMesh(g, mat, MAX); mesh.frustumCulled = false; mesh.castShadow = true; mesh.setColorAt(0, this.c); this.group.add(mesh); return mesh; };
    // tronco, pecho, cuello, cabeza, hocico, orejas y rabo
    this.body = add(merge([box(0.17, 0.19, 0.44, 0, 0.41, 0.02), box(0.2, 0.23, 0.2, 0, 0.42, -0.16), box(0.13, 0.24, 0.15, 0, 0.55, -0.27, 0.6), box(0.16, 0.16, 0.18, 0, 0.67, -0.35), box(0.09, 0.09, 0.14, 0, 0.64, -0.49), box(0.04, 0.12, 0.06, -0.08, 0.72, -0.31), box(0.04, 0.12, 0.06, 0.08, 0.72, -0.31), box(0.04, 0.04, 0.26, 0, 0.55, 0.32, -0.9)]));
    // una malla por pata, con el giro en la articulación
    this.legs = [0, 1, 2, 3].map(() => add(box(0.055, 0.34, 0.065, 0, -0.17, 0)));
  }

  begin() { this.n = 0; }
  draw(x: number, y: number, z: number, heading: number, phase: number, coat: number, speed: number) {
    if (this.n >= MAX) return;
    const size = 0.75 + (coat % 7) * 0.07, swing = Math.min(0.55, speed * 0.4);
    this.m.makeRotationY(heading).scale(new THREE.Vector3(size, size, size)).setPosition(x, y + Math.abs(Math.sin(phase * 1.6)) * 0.02 * swing, z);
    this.c.setHex(COATS[coat % COATS.length]);
    this.body.setMatrixAt(this.n, this.m); this.body.setColorAt(this.n, this.c);
    this.legs.forEach((mesh, i) => {
      this.l.makeRotationX(Math.sin(phase * 1.6 + (i === 0 || i === 3 ? 0 : Math.PI)) * swing).setPosition(i % 2 ? 0.065 : -0.065, 0.34, i < 2 ? -0.17 : 0.18).premultiply(this.m);
      mesh.setMatrixAt(this.n, this.l); mesh.setColorAt(this.n, this.c);
    });
    this.n++;
  }
  end() { for (const m of [this.body, ...this.legs]) { m.count = this.n; m.visible = this.n > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; } }
}
