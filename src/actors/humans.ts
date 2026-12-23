import * as THREE from "three";
import { random } from "../core/math";

export interface Look { skin: number; hair: number; top: number; legs: number; tall: number }
export type Pose = "walk" | "drive" | "ride" | "pedal" | "fall";
const MAX = 40, PARTS = 9;

export function randomLook(seed: number): Look {
  const r = random(seed), pick = (a: number[]) => a[Math.floor(r() * a.length)];
  return {
    skin: pick([0xe0ac84, 0xc98f66, 0xf0c39c, 0x8d5a3b]), hair: pick([0x1d1510, 0x3b2616, 0x6b4a2a, 0x8c8c88]),
    top: pick([0xb23a2e, 0x2e5fa3, 0xeae6da, 0x3f7a4c, 0xd9a531, 0x5b4a7d, 0x333333]), legs: pick([0x26324a, 0x4a3c2c, 0x1e1e22, 0x7c7463]), tall: 0.93 + r() * 0.14,
  };
}

/** Todas las personas del juego en dos mallas instanciadas: cilindros afilados para el cuerpo y esferas para la cabeza. */
export class Humans {
  readonly group = new THREE.Group();
  private limbs: THREE.InstancedMesh;
  private heads: THREE.InstancedMesh;
  private nl = 0; private nh = 0;
  private m = new THREE.Matrix4(); private root = new THREE.Matrix4(); private c = new THREE.Color();
  private e = new THREE.Euler(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3();

  constructor() {
    const mat = new THREE.MeshLambertMaterial({ flatShading: true });
    this.limbs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.38, 1, 6).translate(0, -0.5, 0), mat, MAX * PARTS);
    this.heads = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 1), mat, MAX * 2);
    for (const m of [this.limbs, this.heads]) { m.frustumCulled = false; m.castShadow = true; m.setColorAt(0, this.c); this.group.add(m); }
  }

  begin() { this.nl = this.nh = 0; }
  end() {
    for (const [m, n] of [[this.limbs, this.nl], [this.heads, this.nh]] as const) { m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; }
  }

  private part(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, rx: number, rz: number, sx: number, sy: number, sz: number, color: number) {
    this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(rx, 0, rz)), this.s.set(sx, sy, sz)).premultiply(this.root);
    mesh.setMatrixAt(i, this.m);
    mesh.setColorAt(i, this.c.setHex(color));
  }

  /** Dibuja una persona. `phase` avanza con la distancia recorrida; `stride` va de 0 (quieto) a 1 (corriendo). */
  draw(x: number, y: number, z: number, heading: number, look: Look, pose: Pose, phase = 0, stride = 0, lean = 0) {
    if (this.nl + PARTS > MAX * PARTS) return;
    const fall = pose === "fall";
    this.root.compose(this.p.set(x, y + (fall ? 0.18 : 0), z), this.q.setFromEuler(this.e.set(fall ? Math.PI / 2 : 0, heading, lean, "YXZ")), this.s.setScalar(look.tall));
    this.e.order = "XYZ";
    const pedal = pose === "pedal", astride = pose === "ride" || pedal, sit = pose === "drive" || astride, hip = pose === "drive" ? 0.42 : astride ? 0.78 : 0.9 + Math.abs(Math.cos(phase)) * 0.03 * stride;
    const swing = Math.sin(phase) * (0.25 + 0.65 * stride) * (stride > 0.01 ? 1 : 0), tilt = pedal ? -0.45 : astride ? -0.25 : -0.12 * stride;
    const L = (rx: number, rz: number, px: number, py: number, pz: number, w: number, h: number, d: number, c: number) => this.part(this.limbs, this.nl++, px, py, pz, rx, rz, w, h, d, c);
    const top = hip + 0.58, fz = Math.sin(tilt) * 0.58;
    L(tilt, 0, 0, top, fz, 0.44, 0.6, 0.27, look.top);
    for (const s of [-1, 1]) {
      const turn = Math.sin(phase + (s > 0 ? 0 : Math.PI));
      const a = pedal ? 0.95 + turn * 0.38 : sit ? 1.35 : swing * s, knee = pedal ? -0.28 + turn * 0.2 : sit ? (pose === "ride" ? -0.5 : -0.2) : a - Math.max(0, -Math.cos(phase + (s > 0 ? 0 : Math.PI))) * (0.3 + stride) * (stride > 0.01 ? 1 : 0);
      const spread = pedal ? 0.11 : astride ? 0.2 : 0.1;
      L(a, 0, s * spread, hip, 0, 0.19, 0.46, 0.19, look.legs);
      L(knee, 0, s * spread, hip - Math.cos(a) * 0.44, -Math.sin(a) * 0.44, 0.15, 0.44, 0.16, look.legs);
      const arm = pedal ? 0.88 : sit ? 1.2 : fall ? 2.4 : -swing * s;
      L(arm, s * (sit ? 0 : 0.1), s * 0.27, top - 0.04, fz, 0.13, 0.58, 0.13, look.top);
      L(arm, 0, s * (sit ? 0.27 : 0.32), top - 0.04 - Math.cos(arm) * 0.54, fz - Math.sin(arm) * 0.54, 0.1, 0.12, 0.1, look.skin);
    }
    this.part(this.heads, this.nh++, 0, top + 0.17, fz * 1.2, 0, 0, 0.23, 0.29, 0.25, look.skin);
    this.part(this.heads, this.nh++, 0, top + 0.225, fz * 1.2 + 0.025, 0, 0, 0.25, 0.25, 0.26, look.hair);
  }
}
