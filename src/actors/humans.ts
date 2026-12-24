import * as THREE from "three";
import { clamp, lerp, random } from "../core/math";
import { BONES, bodyGeometry, HIP, NECK, SHIN, SHOULDER, SOLE, THIGH, UPPER_ARM } from "./body";

export interface Look { skin: number; hair: number; top: number; legs: number; shoes: number; tall: number }
export type Pose = "walk" | "air" | "drive" | "ride" | "pedal" | "fall";
const MAX = 40, COLORS = 5, WIDTH = BONES * 3 + COLORS;

export function randomLook(seed: number): Look {
  const r = random(seed), pick = (a: number[]) => a[Math.floor(r() * a.length)];
  return {
    skin: pick([0xe0ac84, 0xc98f66, 0xf0c39c, 0x8d5a3b]), hair: pick([0x1d1510, 0x3b2616, 0x6b4a2a, 0x8c8c88]),
    top: pick([0xb23a2e, 0x2e5fa3, 0xeae6da, 0x3f7a4c, 0xd9a531, 0x5b4a7d, 0x333333]), legs: pick([0x26324a, 0x4a3c2c, 0x1e1e22, 0x7c7463]), tall: 0.93 + r() * 0.14,
    shoes: pick([0x1c1a19, 0x5a3a22, 0xd8d6cf, 0x33415c]),
  };
}

/** Radianes de ciclo por metro: al correr, cada zancada cubre más terreno. Sin esto los pies patinan. */
export const cadence = (speed: number) => lerp(5, 2.1, clamp((speed - 1.4) / 5, 0, 1));
const RUN = 6.4;
const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * Paso de una pierna con la cadera a `hip` metros: mientras apoya, el pie retrocede justo lo que avanza el cuerpo; después
 * vuela hacia delante. Devuelve los ángulos de muslo y rodilla que llevan el tobillo a ese punto, y la inclinación del pie.
 */
function step(p: number, speed: number, go: number, run: number, hip: number) {
  const ground = lerp(0.56, 0.3, run), length = ((2 * Math.PI) / cadence(speed)) * ground * go, front = length * 0.45, turn = (p - Math.PI) / (2 * Math.PI) + ground / 2, u = turn - Math.floor(turn);
  const push = 0.75 + 0.2 * run;
  let z: number, y = SOLE, f: number;
  if (u < ground) {
    const s = u / ground, late = smooth(clamp((s - 0.55) / 0.45, 0, 1));
    z = front - length * s; f = 0.2 * (1 - smooth(clamp(s / 0.2, 0, 1))) - push * late;
  } else {
    const s = (u - ground) / (1 - ground);
    z = front - length * (1 - smooth(s)); f = lerp(-push, 0.2, smooth(clamp(s / 0.75, 0, 1)));
    y += Math.sin(Math.PI * Math.min(1, s * 1.05)) * (0.05 + 0.3 * run) * go;
  }
  // de puntillas, el tobillo sube y se adelanta girando sobre los dedos
  f *= go; if (f < 0) { y += 0.14 * Math.sin(-f); z += 0.14 * (1 - Math.cos(f)); }
  const down = hip - y, bend = Math.acos(clamp(Math.hypot(z, down) / (THIGH + SHIN), 0.2, 0.9995)), aim = Math.atan2(z, down);
  return { t: aim + bend, k: 2 * bend, f };
}

/**
 * Todas las personas en una sola malla con esqueleto. Cada fila de la textura guarda los huesos y los colores de una
 * persona; el sombreador mezcla dos huesos por vértice, así que las articulaciones se doblan sin abrir huecos.
 */
export class Humans {
  readonly group = new THREE.Group();
  private mesh: THREE.InstancedMesh;
  private data = new Float32Array(WIDTH * MAX * 4);
  private tex = new THREE.DataTexture(this.data, WIDTH, MAX, THREE.RGBAFormat, THREE.FloatType);
  private n = 0;
  private origins: [number, number, number][];
  private root = new THREE.Matrix4(); private bones = Array.from({ length: BONES }, () => new THREE.Matrix4());
  private c = new THREE.Color(); private e = new THREE.Euler(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3(1, 1, 1);

  constructor() {
    const rig = (shader: THREE.WebGLProgramParametersWithUniforms, color: boolean) => {
      shader.uniforms.rig = { value: this.tex };
      shader.vertexShader = shader.vertexShader
        .replace("void main() {", `uniform highp sampler2D rig;
          attribute vec4 bone; // hueso, segundo hueso, peso del segundo, color
          mat4 limb(float i) { int c = int(i + 0.5) * 3; vec4 a = texelFetch(rig, ivec2(c, gl_InstanceID), 0), b = texelFetch(rig, ivec2(c + 1, gl_InstanceID), 0), d = texelFetch(rig, ivec2(c + 2, gl_InstanceID), 0);
            return mat4(a.x, b.x, d.x, 0.0, a.y, b.y, d.y, 0.0, a.z, b.z, d.z, 0.0, a.w, b.w, d.w, 1.0); }
          void main() { mat4 pose = limb(bone.x) * (1.0 - bone.z) + limb(bone.y) * bone.z;`)
        .replace("#include <beginnormal_vertex>", "vec3 objectNormal = mat3(pose) * normal;")
        .replace("#include <begin_vertex>", "vec3 transformed = (pose * vec4(position, 1.0)).xyz;")
        .replace("#include <color_vertex>", color ? `vColor = vec4(texelFetch(rig, ivec2(${BONES * 3} + int(bone.w + 0.5), gl_InstanceID), 0).rgb, 1.0);` : "#include <color_vertex>");
    };
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), depth = new THREE.MeshDepthMaterial();
    mat.onBeforeCompile = (s) => rig(s, true);
    depth.onBeforeCompile = (s) => rig(s, false);
    const body = bodyGeometry();
    this.origins = body.userData.origins;
    this.mesh = new THREE.InstancedMesh(body, mat, MAX);
    this.mesh.customDepthMaterial = depth;
    for (let i = 0; i < MAX; i++) this.mesh.setMatrixAt(i, this.root);
    this.mesh.frustumCulled = false; this.mesh.castShadow = true;
    this.group.add(this.mesh);
  }

  begin() { this.n = 0; }
  end() { this.mesh.count = this.n; this.tex.needsUpdate = true; }

  /** Coloca un hueso respecto a otro: posición de la articulación y giro. */
  private joint(i: number, parent: THREE.Matrix4, x: number, y: number, z: number, rx: number, ry = 0, rz = 0) {
    return this.bones[i].compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz, "YXZ")), this.s.setScalar(1)).premultiply(parent);
  }

  /**
   * Dibuja una persona. `phase` avanza con la distancia recorrida según `cadence`; `amount` es la velocidad en m/s
   * al andar, y al caer, cuánto ha caído (0 a 1).
   */
  draw(x: number, y: number, z: number, heading: number, look: Look, pose: Pose, phase = 0, amount = 0, lean = 0) {
    if (this.n >= MAX) return;
    const down = pose === "fall" ? amount : 0, speed = pose === "walk" ? amount : 0;
    this.root.compose(this.p.set(x, y + down * 0.14, z), this.q.setFromEuler(this.e.set(down * 1.5, heading, lean, "YXZ")), this.s.setScalar(look.tall));
    const go = clamp(speed / 0.9, 0, 1), run = clamp((speed - 2.6) / (RUN - 2.6), 0, 1), breath = Math.sin(performance.now() / 700 + look.top) * (1 - go);
    const wide = go * Math.min(0.72, Math.PI / cadence(speed) / 1.7), beat = Math.sin(phase);
    // de pie, la cadera casi estira la pierna; al andar sube al pasar sobre el pie, y al correr, en el vuelo
    const stand = SOLE + lerp(0.814, 0.785 - 0.035 * run, go) + go * (0.024 - 0.055 * run) * Math.cos(2 * phase);
    // ángulos de cada pierna y brazo, positivos hacia delante: muslo, rodilla, pie, brazo y codo
    const limb = [-1, 1].map((s) => {
      const p = phase + (s > 0 ? 0 : Math.PI), sin = Math.sin(p);
      if (pose === "pedal") { const t = 0.95 + sin * 0.38; return { t, k: t + 0.28 - sin * 0.2, f: 0, a: 0.8, b: 0.16 }; }
      if (pose === "ride") return { t: 1.3, k: 1.75, f: 0, a: 1.05, b: 0.25 };
      if (pose === "drive") return { t: 1.32, k: 1.5, f: 0.2, a: 0.8, b: 0.6 };
      if (pose === "air") return { t: s > 0 ? 0.75 : 0.1, k: s > 0 ? 1.1 : 0.7, f: -0.35, a: s > 0 ? -0.5 : 0.7, b: 0.8 };
      if (pose === "fall") return { t: 0.12 + s * 0.14 * down, k: 0.2 + 0.25 * down, f: -0.9 * down, a: 2.3 * down, b: 0.5 };
      return {
        ...step(p, speed, go, run, stand),
        a: -wide * (0.75 + 0.35 * run) * sin + breath * 0.012, b: 0.14 + go * 0.16 + run * 1.05 - go * sin * 0.12,
      };
    });
    // en las demás posturas la cadera baja lo justo para que el pie más bajo toque el suelo
    const reach = limb.map((l) => THIGH * Math.cos(l.t) + SHIN * Math.cos(l.t - l.k) + SOLE + Math.max(0, -Math.sin(l.f)) * 0.14);
    const hip = pose === "drive" ? 0.42 : pose === "ride" || pose === "pedal" ? 0.8 : pose === "walk" ? stand : lerp(Math.max(...reach), HIP, down);
    const tilt = pose === "pedal" ? -0.45 : pose === "ride" ? -0.25 : pose === "air" ? -0.15 : -0.04 * go - 0.2 * run, spread = pose === "ride" ? 0.32 : 0;
    const pelvis = this.joint(0, this.root, 0, hip, 0, tilt * 0.35, -beat * wide * 0.16, Math.cos(phase) * 0.035 * go);
    const chest = this.joint(1, pelvis, 0, 0.12, 0, tilt * 0.65 + breath * 0.008, beat * wide * 0.42, -Math.cos(phase) * 0.03 * go);
    this.joint(2, chest, 0, NECK - HIP - 0.12, 0, -tilt * 0.85, -beat * wide * 0.26);
    limb.forEach((l, i) => {
      const s = i ? 1 : -1;
      const upper = this.joint(3 + i, chest, s * SHOULDER[0], SHOULDER[1] - HIP - 0.12, 0, l.a - tilt * 0.6, 0, s * (pose === "drive" || pose === "ride" || pose === "pedal" ? -0.02 : 0.07 + 0.05 * run));
      this.joint(5 + i, upper, 0, -UPPER_ARM, 0, l.b, 0, s * -0.06);
      const thigh = this.joint(7 + i, pelvis, s * 0.095, 0, 0, l.t - tilt * 0.35, 0, s * (spread + 0.015));
      const shin = this.joint(9 + i, thigh, 0, -THIGH, 0, -l.k, 0, -s * spread);
      this.joint(11 + i, shin, 0, -SHIN, 0, l.f - l.t + l.k);
    });
    let o = this.n++ * WIDTH * 4;
    this.bones.forEach(({ elements: m }, i) => {
      const [ox, oy, oz] = this.origins[i];
      for (let r = 0; r < 3; r++, o += 4) { this.data[o] = m[r]; this.data[o + 1] = m[4 + r]; this.data[o + 2] = m[8 + r]; this.data[o + 3] = m[12 + r] - m[r] * ox - m[4 + r] * oy - m[8 + r] * oz; }
    });
    for (const hex of [look.skin, look.hair, look.top, look.legs, look.shoes]) { this.c.setHex(hex); this.data[o] = this.c.r; this.data[o + 1] = this.c.g; this.data[o + 2] = this.c.b; o += 4; }
  }
}
