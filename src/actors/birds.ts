import * as THREE from "three";
import type { Sound } from "../core/audio";
import { damp, dampAngle, wrap } from "../core/math";
import { Surface } from "../world/data";
import { NIGHT } from "../world/daylight";
import { merge } from "../world/props";
import type { World } from "../world/world";

const FLOCKS = 3, EACH = 8, SOARING = 14, MAX = FLOCKS * EACH + SOARING, NEAR = 60;
interface Bird { x: number; y: number; z: number; a: number; vx: number; vy: number; vz: number; /** Fase del aleteo o del paso. */ beat: number; /** Segundos hasta cambiar de idea. */ wait: number; peck: number; walk: boolean; coat: number }
interface Flock { x: number; z: number; /** Segundos volando; 0, en el suelo. */ air: number; birds: Bird[] }
/** Quien espanta a las palomas. */
export interface Threat { x: number; z: number; speed: number }

const DOVES = [0x8d939c, 0x7d838d, 0xa3a6ab, 0x6c6f78, 0xd8d6d0, 0x8a7466], DARK = 0x2b2a2c;

/** Palomas que picotean en plazas y aceras y echan a volar si alguien se acerca, y una bandada que cruza el cielo de día. */
export class Birds {
  readonly group = new THREE.Group();
  readonly flocks: Flock[] = [];
  private sky: Bird[] = []; private turn = 0; private timer = 0; private hum = 6;
  private body: THREE.InstancedMesh; private wings: THREE.InstancedMesh[];
  private n = 0;
  private m = new THREE.Matrix4(); private w = new THREE.Matrix4(); private e = new THREE.Euler(0, 0, 0, "YXZ"); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private c = new THREE.Color();

  constructor(private world: World, private sound: Sound) {
    const mat = new THREE.MeshLambertMaterial({ flatShading: true, side: THREE.DoubleSide }), blob = (r: number, x: number, y: number, z: number, sx: number, sy: number, sz: number) => new THREE.OctahedronGeometry(r, 1).scale(sx, sy, sz).translate(x, y, z);
    // cuerpo, cabeza, pico y cola, con el pecho en el origen
    const body = merge([blob(0.075, 0, 0, 0, 0.85, 0.85, 1.5), blob(0.038, 0, 0.085, -0.1, 1, 1.1, 1), new THREE.ConeGeometry(0.012, 0.035, 4).rotateX(-Math.PI / 2).translate(0, 0.08, -0.15), new THREE.BoxGeometry(0.075, 0.012, 0.12).translate(0, 0.005, 0.15)]);
    const wing = (k: number) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -0.07, k * 0.17, 0, -0.06, 0, 0, 0.07, k * 0.17, 0, -0.06, k * 0.31, 0, 0.03, k * 0.15, 0, 0.07, 0, 0, 0.07, k * 0.17, 0, -0.06, k * 0.15, 0, 0.07], 3)); g.computeVertexNormals(); return g; };
    const add = (g: THREE.BufferGeometry) => { const m = new THREE.InstancedMesh(g, mat, MAX); m.frustumCulled = false; m.setColorAt(0, this.c); this.group.add(m); return m; };
    this.body = add(body); this.wings = [add(wing(-1)), add(wing(1))];
  }

  reset() { this.flocks.length = this.sky.length = 0; this.timer = 0; }

  private bird(x: number, y: number, z: number): Bird { return { x, y, z, a: Math.random() * 6.28, vx: 0, vy: 0, vz: 0, beat: Math.random() * 6, wait: Math.random() * 2, peck: 0, walk: false, coat: Math.floor(Math.random() * DOVES.length) }; }

  /** Un sitio despejado a la vista: plaza, acera ancha o césped, nunca la calzada. */
  private settle(px: number, pz: number) {
    const { terrain, streets, walls } = this.world;
    for (let k = 0; k < 8; k++) {
      const a = Math.random() * 6.28, d = 20 + Math.random() * 32, x = px + Math.cos(a) * d, z = pz + Math.sin(a) * d, s = terrain.surface(x, z);
      if (!(s === Surface.Plaza || s === Surface.Sidewalk || s === Surface.Grass) || (s === Surface.Sidewalk && Math.random() < 0.6) || !streets.inside(x, z) || walls.push({ x, z }, 1.6) || this.flocks.some((f) => Math.hypot(f.x - x, f.z - z) < 25)) continue;
      const birds = Array.from({ length: 4 + Math.floor(Math.random() * (EACH - 3)) }, () => { const r = Math.random() * 1.5, b = Math.random() * 6.28, bx = x + Math.cos(b) * r, bz = z + Math.sin(b) * r; return this.bird(bx, terrain.height(bx, bz), bz); });
      this.flocks.push({ x, z, air: 0, birds });
      return;
    }
  }

  /** Un ruido fuerte levanta a todas las que lo oyen. */
  scare(x: number, z: number, r: number) { for (const f of this.flocks) if (!f.air && Math.hypot(f.x - x, f.z - z) < r) this.rise(f, x, z); }
  private rise(f: Flock, x: number, z: number) {
    f.air = 0.01; this.sound.flutter(f);
    const away = Math.atan2(f.z - z, f.x - x);
    for (const b of f.birds) { const a = away + (Math.random() - 0.5) * 1.3, v = 5 + Math.random() * 3; b.vx = Math.cos(a) * v; b.vz = Math.sin(a) * v; b.vy = 2.8 + Math.random() * 2; b.wait = Math.random() * 0.3; }
  }

  update(dt: number, px: number, pz: number, threats: Threat[]) {
    const { terrain } = this.world, night = NIGHT.value > 0.6;
    if ((this.timer -= dt) <= 0) {
      this.timer = 1.5;
      for (let i = this.flocks.length - 1; i >= 0; i--) { const f = this.flocks[i]; if (f.air > 9 || Math.hypot(f.x - px, f.z - pz) > NEAR + 15) this.flocks.splice(i, 1); }
      if (!night && this.flocks.length < FLOCKS) this.settle(px, pz);
      if (night) this.sky.length = 0;
      else if (!this.sky.length) { const a = Math.random() * 6.28, y = terrain.height(px, pz) + 34; for (let i = 0; i < SOARING; i++) this.sky.push(this.bird(px + Math.cos(a) * 90 + (Math.random() - 0.5) * 22, y + Math.random() * 10, pz + Math.sin(a) * 90 + (Math.random() - 0.5) * 22)); }
    }
    for (const f of this.flocks) {
      if (!f.air) {
        const t = threats.find((t) => Math.hypot(t.x - f.x, t.z - f.z) < 2.6 + t.speed * 0.75);
        if (t) this.rise(f, t.x, t.z);
        else if ((this.hum -= dt) < 0) { this.hum = 5 + Math.random() * 9; this.sound.coo(f); }
      } else f.air += dt;
      for (const b of f.birds) {
        b.wait -= dt;
        if (f.air) {
          if (b.wait > 0) continue;
          b.vy = damp(b.vy, f.air < 3 ? 3 : 0.6, 1.2, dt); b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.beat += dt * 26;
          b.a = dampAngle(b.a, Math.atan2(-b.vx, -b.vz), 9, dt);
          continue;
        }
        if (b.wait <= 0) { b.walk = Math.random() < 0.55; b.wait = b.walk ? 0.5 + Math.random() * 1.3 : 0.8 + Math.random() * 2.2; if (b.walk) b.vx = Math.hypot(b.x - f.x, b.z - f.z) > 1.9 ? Math.atan2(-(f.x - b.x), -(f.z - b.z)) : b.a + (Math.random() - 0.5) * 2.4; }
        b.peck = damp(b.peck, b.walk ? 0 : Math.max(0, Math.sin(b.wait * 9)), 16, dt);
        if (!b.walk) continue;
        // en el suelo, vx guarda el rumbo al que quiere ir
        b.a = dampAngle(b.a, b.vx, 7, dt); b.x -= Math.sin(b.a) * 0.42 * dt; b.z -= Math.cos(b.a) * 0.42 * dt; b.beat += dt * 13; b.y = terrain.height(b.x, b.z, b.y + 0.3);
      }
    }
    // la bandada del cielo da vueltas amplias alrededor del jugador, planeando a ratos
    this.turn += dt;
    this.sky.forEach((b, i) => {
      const a = this.turn * 0.11 + i * 0.045, r = 85 + 22 * Math.sin(this.turn * 0.07) + (i % 5) * 5, want = Math.atan2(-(px + Math.cos(a) * r - b.x), -(pz + Math.sin(a) * r - b.z));
      b.a += Math.max(-1.3, Math.min(1.3, wrap(want - b.a) * 2)) * dt;
      b.x -= Math.sin(b.a) * 10 * dt; b.z -= Math.cos(b.a) * 10 * dt; b.y += Math.sin(this.turn * 0.6 + i) * 0.5 * dt; b.beat += dt * (Math.sin(this.turn * 0.5 + i * 0.4) > -0.1 ? 13 : 1.5);
    });
  }

  private put(b: Bird, flying: boolean, size: number, color: number) {
    if (this.n >= MAX) return;
    const flap = Math.sin(b.beat), pitch = flying ? 0.12 : -b.peck * 0.95, bob = flying ? -flap * 0.03 : b.walk ? Math.abs(Math.sin(b.beat)) * 0.008 : 0;
    this.m.compose(this.p.set(b.x, b.y + (flying ? 0 : 0.1) + bob, b.z), this.q.setFromEuler(this.e.set(pitch, b.a, 0)), this.s.setScalar(size));
    this.body.setMatrixAt(this.n, this.m); this.body.setColorAt(this.n, this.c.setHex(color));
    this.wings.forEach((w, i) => {
      const k = i ? 1 : -1;
      // plegadas van pegadas al costado
      if (flying) this.w.compose(this.p.set(k * 0.045, 0.035, 0), this.q.setFromEuler(this.e.set(0, 0, k * (flap * 0.85 + 0.15))), this.s.set(1, 1, 1));
      else this.w.compose(this.p.set(k * 0.06, 0.035, 0), this.q.setFromEuler(this.e.set(0, k * -1.35, k * -0.5)), this.s.set(0.5, 1, 0.7));
      w.setMatrixAt(this.n, this.w.premultiply(this.m)); w.setColorAt(this.n, this.c.multiplyScalar(i ? 1 : 0.82));
    });
    this.n++;
  }

  draw() {
    this.n = 0;
    for (const f of this.flocks) for (const b of f.birds) this.put(b, f.air > 0 && b.wait <= 0, 1.15, DOVES[b.coat]);
    for (const b of this.sky) this.put(b, true, 2.4, DARK);
    for (const m of [this.body, ...this.wings]) { m.count = this.n; m.visible = this.n > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; }
  }
  get count() { return this.n; }
}
