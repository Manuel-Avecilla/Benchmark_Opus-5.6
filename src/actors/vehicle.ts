import * as THREE from "three";
import { clamp, damp, lerp } from "../core/math";
import type { World } from "../world/world";
import { Surface } from "../world/data";
import type { Humans, Look } from "./humans";
import { PAINTS, SPECS, type Spec, spokedWheelGeometry, vehicleGeometry, wheelGeometry } from "./models";

export interface Controls { gas: number; steer: number; brake: boolean }

/** Conducción arcade: velocidad longitudinal y lateral, con adherencia que se pierde con el freno de mano. */
export class Vehicle {
  readonly spec: Spec;
  heading: number;
  vf = 0; // avance
  vl = 0; // deslizamiento lateral hacia la derecha
  steer = 0;
  /** Giro de los pedales. */
  crank = 0;
  y = 0; pitch = 0; roll = 0; spin = 0; lean = 0;
  damage = 0;
  /** Abolladuras de 0 a 1: delante, detrás, izquierda y derecha. */
  readonly dents: [number, number, number, number] = [0, 0, 0, 0];
  driver: Look | null = null;
  player = false;
  parked = true;
  touched = false;
  impact = 0; // golpe del último paso, para sonido y daños

  constructor(readonly kind: string, readonly paint: number, public x: number, public z: number, heading: number) {
    this.spec = SPECS[kind];
    this.heading = heading;
  }

  get fx() { return -Math.sin(this.heading); }
  get fz() { return -Math.cos(this.heading); }
  get radius() { return this.spec.width / 2 + 0.06; }
  get speed() { return Math.hypot(this.vf, this.vl); }
  /** Centros de los círculos con los que choca, de delante a atrás. */
  circles() {
    const o = this.spec.length / 2 - this.radius;
    return this.spec.bike ? [o, -o] : [o, 0, -o];
  }

  step(dt: number, c: Controls, world: World) {
    this.impact = 0;
    const s = this.spec, surface = world.terrain.surface(this.x, this.z, this.y);
    const rough = surface === Surface.Base || surface === Surface.Wild || surface === Surface.Grass || surface === Surface.Track ? 0.62 : 1;
    // en bicicleta, el esfuerzo limita la velocidad: c.gas < 1 es pedalear tranquilo
    const max = s.top * rough * (1 - this.damage * 0.35) * (s.pedal && c.gas > 0 ? c.gas : 1);
    // acelerar, frenar o dar marcha atrás según el sentido de la marcha
    if (c.gas > 0) this.vf += (this.vf < 0 ? 16 : s.power * (1 - clamp(this.vf / max, 0, 1) ** 1.6)) * c.gas * dt;
    else if (c.gas < 0) this.vf += (this.vf > 0.5 ? -15 : this.vf > -9 ? -5 : 0) * -c.gas * dt;
    if (this.vf > max) this.vf = damp(this.vf, max, 1.5, dt);
    this.vf -= clamp(this.vf, -1, 1) * (c.gas ? 0.2 : 1.6) * dt + this.vf * (rough < 1 ? 0.12 : 0.03) * dt;
    if (c.brake) this.vf -= Math.sign(this.vf) * Math.min(Math.abs(this.vf), 9 * dt);
    // pendiente
    const ahead = world.terrain.height(this.x + this.fx * 2, this.z + this.fz * 2, this.y) - world.terrain.height(this.x - this.fx * 2, this.z - this.fz * 2, this.y);
    if (Math.abs(this.vf) > 0.4 || c.gas) this.vf -= clamp(ahead / 4, -0.4, 0.4) * 5 * dt;

    this.steer = damp(this.steer, c.steer, c.steer ? 5 : 9, dt);
    const lock = s.turn / (1 + Math.abs(this.vf) * 0.055);
    const yaw = -(this.vf / (s.axle * 2)) * Math.tan(this.steer * lock) * (c.brake ? 1.35 : 1);
    this.heading += yaw * dt;
    // al girar, parte del avance se convierte en deslizamiento y la adherencia lo devuelve
    this.vl = clamp(this.vl + yaw * this.vf * dt * (c.brake ? 0.9 : 0.35), -14, 14);
    this.vl = damp(this.vl, 0, s.grip * rough * (c.brake ? 0.22 : 1), dt);

    const rx = -this.fz, rz = this.fx;
    this.x += (this.fx * this.vf + rx * this.vl) * dt;
    this.z += (this.fz * this.vf + rz * this.vl) * dt;
    this.collide(world);
    this.settle(world, dt);
    this.spin += (this.vf / s.wheel) * dt;
    if (c.gas > 0) this.crank += (this.vf / s.wheel) * 0.4 * dt;
  }

  private collide(world: World) {
    for (const o of this.circles()) {
      const p = { x: this.x + this.fx * o, z: this.z + this.fz * o }, px = p.x, pz = p.z;
      const hit = world.walls.push(p, this.radius, this.y);
      if (hit) {
        this.x += p.x - px; this.z += p.z - pz;
        this.bounce(hit.nx, hit.nz, o, 0.25);
      }
      if (this.speed > 3 && Math.abs(this.y - world.terrain.bare(this.x, this.z)) < 1 && world.lamps.hit(p.x, p.z, this.radius, this.heading)) { this.vf *= 0.82; this.impact = Math.max(this.impact, 4); }
    }
  }

  /** Anula la velocidad contra la normal y gira el morro según dónde se ha golpeado. */
  bounce(nx: number, nz: number, offset: number, restitution: number, other = 0) {
    const rx = -this.fz, rz = this.fx, vx = this.fx * this.vf + rx * this.vl, vz = this.fz * this.vf + rz * this.vl;
    const into = vx * nx + vz * nz - other;
    if (into >= 0) return;
    const j = -into * (1 + restitution), ax = vx + nx * j, az = vz + nz * j;
    this.vf = (ax * this.fx + az * this.fz) * 0.985;
    this.vl = ax * rx + az * rz;
    this.heading += clamp((nx * rx + nz * rz) * -offset * -into * 0.006, -0.06, 0.06);
    this.impact = Math.max(this.impact, -into);
    if (-into < 4 || this.spec.pedal) return;
    this.damage = Math.min(1, this.damage + (-into - 4) * 0.016);
    // la normal apunta desde el obstáculo hacia el coche: el lado golpeado es el contrario
    const f = nx * this.fx + nz * this.fz, r = nx * rx + nz * rz, side = Math.abs(f) > 0.6 ? (f < 0 ? 0 : 1) : r > 0 ? 2 : 3;
    this.dents[side] = Math.min(1, this.dents[side] + (-into - 3) * 0.05);
  }

  /** Apoya las ruedas en el terreno y calcula la inclinación. */
  settle(world: World, dt: number) {
    const t = world.terrain, a = this.spec.axle, w = this.spec.track || 0.3, rx = -this.fz, rz = this.fx;
    const h = (f: number, r: number) => t.height(this.x + this.fx * f + rx * r, this.z + this.fz * f + rz * r, this.y);
    const fl = h(a, -w), fr = h(a, w), bl = h(-a, -w), br = h(-a, w), k = dt > 0 ? 1 - Math.exp(-14 * dt) : 1;
    this.y = lerp(this.y, (fl + fr + bl + br) / 4, k);
    this.pitch = lerp(this.pitch, Math.atan2(fl + fr - bl - br, 4 * a) , k);
    this.roll = this.spec.bike ? 0 : lerp(this.roll, Math.atan2(fr + br - fl - bl, 4 * w), k);
    const want = this.spec.bike ? clamp(-this.steer * this.vf * 0.035, -0.65, 0.65) : clamp(this.steer * this.vf * 0.0022, -0.05, 0.05);
    this.lean = damp(this.lean, want, 7, dt);
  }
}

/** Choque entre dos vehículos por círculos, con reparto según la masa. */
export function crash(a: Vehicle, b: Vehicle) {
  const reach = (a.spec.length + b.spec.length) / 2 + 0.3;
  if (Math.abs(a.y - b.y) > 2 || Math.hypot(a.x - b.x, a.z - b.z) > reach) return;
  for (const i of a.circles()) for (const j of b.circles()) {
    const dx = a.x + a.fx * i - b.x - b.fx * j, dz = a.z + a.fz * i - b.z - b.fz * j, d = Math.hypot(dx, dz), r = a.radius + b.radius;
    if (d >= r || d < 1e-4) continue;
    const nx = dx / d, nz = dz / d, share = b.spec.mass / (a.spec.mass + b.spec.mass);
    a.x += nx * (r - d) * share; a.z += nz * (r - d) * share;
    b.x -= nx * (r - d) * (1 - share); b.z -= nz * (r - d) * (1 - share);
    const along = (v: Vehicle) => (v.fx * v.vf - v.fz * v.vl) * nx + (v.fz * v.vf + v.fx * v.vl) * nz;
    const va = along(a), vb = along(b);
    if (va - vb >= 0) continue;
    const mean = (va * a.spec.mass + vb * b.spec.mass) / (a.spec.mass + b.spec.mass);
    a.bounce(nx, nz, i, 0.1, mean); b.bounce(-nx, -nz, j, 0.1, -mean);
    b.touched = a.touched = true;
  }
}

const MAX = 90, FAR = 170;
/** Hunde la chapa en el vertex shader según las abolladuras de cada vehículo. */
function dentable(m: THREE.Material) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("void main() {", "attribute vec4 dent;\nvoid main() {").replace("#include <begin_vertex>", `#include <begin_vertex>
      vec3 bump = sin(position.yzx * 7.3 + position.zxy * 5.1);
      float front = smoothstep(0.4, 1.0, -position.z / 2.1) * dent.x, back = smoothstep(0.4, 1.0, position.z / 2.1) * dent.y;
      float left = smoothstep(0.5, 1.0, -position.x / 0.85) * dent.z, right = smoothstep(0.5, 1.0, position.x / 0.85) * dent.w;
      transformed.z += front * (0.3 + 0.2 * bump.x) - back * (0.3 + 0.2 * bump.x);
      transformed.y += (front + back) * 0.12 * bump.y;
      transformed.x += (left - right) * (0.15 + 0.1 * bump.z);`);
  };
  return m;
}

/** Dibuja todos los vehículos con dos mallas instanciadas por modelo y una para las ruedas. */
export class VehicleRenderer {
  readonly group = new THREE.Group();
  private sets = new Map<string, { paint: THREE.InstancedMesh; bent: THREE.InstancedMesh | null; trim: THREE.InstancedMesh; dent: THREE.InstancedBufferAttribute; bentDent: THREE.InstancedBufferAttribute; n: number; np: number; nb: number }>();
  private wheels: THREE.InstancedMesh;
  private spoked: THREE.InstancedMesh;
  private nw = 0; private ns = 0;
  private m = new THREE.Matrix4(); private w = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, "YXZ");
  private p = new THREE.Vector3(); private s = new THREE.Vector3(1, 1, 1); private c = new THREE.Color();

  constructor() {
    const add = (g: THREE.BufferGeometry, mat: THREE.Material, n: number) => {
      const mesh = new THREE.InstancedMesh(g, mat, n);
      mesh.frustumCulled = false; mesh.castShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    const paint = dentable(new THREE.MeshPhongMaterial({ flatShading: true, shininess: 60, specular: 0x444444 })), plain = () => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), trim = dentable(plain());
    for (const kind of Object.keys(SPECS)) {
      const g = vehicleGeometry(kind), dent = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), bentDent = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
      g.paint.setAttribute("dent", new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4)); g.bent?.setAttribute("dent", bentDent); g.trim.setAttribute("dent", dent);
      const set = { dent, bentDent, bent: g.bent ? add(g.bent, paint, MAX) : null, nb: 0, np: 0, paint: add(g.paint, paint, MAX), trim: add(g.trim, trim, MAX), n: 0 };
      set.paint.setColorAt(0, this.c); set.bent?.setColorAt(0, this.c);
      this.sets.set(kind, set);
    }
    this.wheels = add(wheelGeometry(), plain(), MAX * 4);
    this.wheels.castShadow = false; // la chapa ya da la sombra
    for (const s of this.sets.values()) s.trim.castShadow = false;
    this.spoked = add(spokedWheelGeometry(), plain(), MAX * 2);
  }

  draw(list: Vehicle[], humans: Humans, eye: THREE.Vector3) {
    this.nw = this.ns = 0;
    for (const s of this.sets.values()) s.n = s.nb = s.np = 0;
    for (const v of list) {
      const set = this.sets.get(v.kind)!, s = v.spec;
      if (set.n >= MAX || Math.hypot(v.x - eye.x, v.z - eye.z) > FAR) continue;
      this.e.set(v.pitch, v.heading, v.roll + v.lean);
      this.m.compose(this.p.set(v.x, v.y, v.z), this.q.setFromEuler(this.e), this.s.set(1, 1, 1));
      // la malla subdividida solo se usa si hay algo que hundir
      const bent = set.bent && v.dents.some((d) => d > 0), body = bent ? set.bent! : set.paint, k = bent ? set.nb++ : set.np++;
      this.c.setHex(PAINTS[v.paint % PAINTS.length]).multiplyScalar(1 - v.damage * 0.35);
      body.setMatrixAt(k, this.m); body.setColorAt(k, this.c);
      if (bent) set.bentDent.setXYZW(k, ...v.dents);
      set.dent.setXYZW(set.n, ...v.dents);
      set.trim.setMatrixAt(set.n++, this.m);
      for (const z of [-s.axle, s.axle]) for (const x of s.bike ? [0] : [0.08 - s.width / 2, s.width / 2 - 0.08]) {
        this.w.makeRotationFromEuler(new THREE.Euler(-v.spin, z < 0 ? -v.steer * 0.45 : 0, 0, "YXZ")).scale(this.s.set(s.pedal ? 0.045 : s.bike ? 0.12 : 0.2, s.wheel, s.wheel)).setPosition(x, s.wheel, z).premultiply(this.m);
        if (s.pedal) this.spoked.setMatrixAt(this.ns++, this.w); else this.wheels.setMatrixAt(this.nw++, this.w);
      }
      if (v.driver) {
        const [sx, sy, sz] = s.seat;
        this.p.set(sx, sy, sz).applyMatrix4(this.m);
        humans.draw(this.p.x, this.p.y, this.p.z, v.heading, v.driver, s.pedal ? "pedal" : s.bike ? "ride" : "drive", v.crank, 0, s.bike ? v.lean : 0);
      }
    }
    for (const s of this.sets.values()) {
      s.dent.needsUpdate = s.bentDent.needsUpdate = true;
      for (const [mesh, n] of [[s.paint, s.np], [s.bent, s.nb], [s.trim, s.n]] as const) if (mesh) { mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
    }
    this.spoked.count = this.ns; this.spoked.instanceMatrix.needsUpdate = true;
    this.wheels.count = this.nw; this.wheels.instanceMatrix.needsUpdate = true;
  }
}
