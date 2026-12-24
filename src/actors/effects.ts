import * as THREE from "three";
import type { Terrain } from "../world/data";
import type { Smoke } from "./smoke";

const MAX = 220, SCRAPS = 70, SCARS = 24;
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; size: number; grow: number; /** Caída. */ g: number; /** Largo, si es un trazo en la dirección en que se mueve. */ long?: number; hot: boolean; /** Chispa eléctrica, azulada. */ cold?: boolean }
interface Scrap { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; size: number; spin: number }

const r = () => Math.random() * 2 - 1;

/** Fuego, fogonazos, chispas, trazas de bala, restos y marcas en el suelo. Sin nada activo no cuesta ninguna llamada de dibujo. */
export class Effects {
  readonly group = new THREE.Group();
  readonly bits: Bit[] = []; readonly scraps: Scrap[] = [];
  /** Luz de la última explosión o disparo: posición e intensidad. */
  readonly flash = { x: 0, y: 0, z: 0, k: 0 };
  private glow = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.88, depthWrite: false }), MAX);
  private junk = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.25, 0.7), new THREE.MeshLambertMaterial({ color: 0x24211f }), SCRAPS);
  private scars = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0d0b0a, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), SCARS);
  private scar = 0;
  private m = new THREE.Matrix4(); private c = new THREE.Color(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private v = new THREE.Vector3(); private ahead = new THREE.Vector3(0, 0, 1);

  constructor(private terrain: Terrain, private smoke: Smoke) {
    for (const m of [this.glow, this.junk, this.scars]) { m.count = 0; m.visible = false; m.frustumCulled = false; this.group.add(m); }
    this.glow.setColorAt(0, this.c); this.glow.renderOrder = 3;
  }

  clear() { this.bits.length = this.scraps.length = 0; this.scars.count = this.scar = 0; this.scars.visible = false; this.flash.k = 0; }

  private bit(b: Partial<Bit> & { x: number; y: number; z: number }) {
    if (this.bits.length >= MAX) this.bits.shift();
    this.bits.push({ vx: 0, vy: 0, vz: 0, age: 0, life: 0.4, size: 0.2, grow: 0, g: 0, hot: false, ...b });
  }
  private light(x: number, y: number, z: number, k: number) { if (k >= this.flash.k) Object.assign(this.flash, { x, y, z, k }); }

  /** Fogonazo y traza hasta el impacto. */
  shot(x: number, y: number, z: number, tx: number, ty: number, tz: number) {
    const dx = tx - x, dy = ty - y, dz = tz - z, d = Math.hypot(dx, dy, dz) || 1, v = 260;
    for (let i = 0; i < 3; i++) this.bit({ x: x + (dx / d) * 0.07 * i, y: y + (dy / d) * 0.07 * i, z: z + (dz / d) * 0.07 * i, life: 0.05, size: 0.1 - i * 0.025, hot: true });
    if (d > 3) this.bit({ x, y, z, vx: (dx / d) * v, vy: (dy / d) * v, vz: (dz / d) * v, life: d / v, size: 0.012, long: Math.min(3, d / 2), hot: true });
    this.light(x, y, z, 0.3);
  }
  sparks(x: number, y: number, z: number, n = 5) { for (let i = 0; i < n; i++) this.bit({ x, y, z, vx: r() * 4, vy: 1 + Math.random() * 3, vz: r() * 4, life: 0.15 + Math.random() * 0.25, size: 0.015, long: 0.14, g: 12, hot: true }); }
  /** Hilos de la pistola eléctrica, tendidos un momento hasta donde se clavan. */
  wire(x: number, y: number, z: number, tx: number, ty: number, tz: number) {
    const dx = tx - x, dy = ty - y, dz = tz - z, d = Math.hypot(dx, dy, dz) || 1;
    for (const o of [-0.05, 0.05]) this.bit({ x: (x + tx) / 2, y: (y + ty) / 2 + o, z: (z + tz) / 2, vx: (dx / d) * 1e-3, vy: ((dy + o) / d) * 1e-3, vz: (dz / d) * 1e-3, life: 0.5, size: 0.009, long: d / 2, hot: true, cold: true });
    this.volt(x, y, z, 2); this.volt(tx, ty, tz, 6); this.light(tx, ty, tz, 0.2);
  }
  volt(x: number, y: number, z: number, n = 1) { for (let i = 0; i < n; i++) this.bit({ x: x + r() * 0.12, y: y + r() * 0.12, z: z + r() * 0.12, vx: r() * 2.5, vy: r() * 2.5, vz: r() * 2.5, life: 0.06 + Math.random() * 0.1, size: 0.01, long: 0.09, hot: true, cold: true }); }
  /** Lluvia de cristales. */
  glass(x: number, y: number, z: number, n = 16) { for (let i = 0; i < n; i++) this.bit({ x: x + r() * 0.25, y: y + r() * 0.18, z: z + r() * 0.25, vx: r() * 2.2, vy: Math.random() * 1.8, vz: r() * 2.2, life: 0.35 + Math.random() * 0.4, size: 0.012 + Math.random() * 0.014, long: 0.03, g: 9, hot: true, cold: true }); }
  dust(x: number, y: number, z: number, size = 0.16) { this.smoke.add({ x, y, z, size, life: 0.5, tone: 0xcfc4ae, rise: 0.5, vx: r() * 0.4, vz: r() * 0.4 }); }

  /** Llama que sube: una por llamada. */
  flame(x: number, y: number, z: number, size: number) { this.bit({ x: x + r() * size, y, z: z + r() * size, vx: r() * 0.3, vy: 1.6 + Math.random() * 1.4, vz: r() * 0.3, life: 0.35 + Math.random() * 0.35, size: size * (0.45 + Math.random() * 0.4), grow: -0.7 }); }

  blast(x: number, y: number, z: number) {
    this.bit({ x, y: y + 0.6, z, life: 0.12, size: 3.4, grow: 1, hot: true });
    for (let i = 0; i < 30; i++) { const a = Math.random() * 6.28, k = Math.random(), v = 3 + k * 7; this.bit({ x: x + Math.cos(a) * k, y: y + 0.5 + Math.random(), z: z + Math.sin(a) * k, vx: Math.cos(a) * v * 0.7, vy: 2 + Math.random() * 6, vz: Math.sin(a) * v * 0.7, life: 0.45 + Math.random() * 0.6, size: 0.7 + Math.random() * 0.9, grow: 0.8, g: -1 }); }
    this.sparks(x, y + 0.8, z, 14);
    for (let i = 0; i < 18; i++) { const a = Math.random() * 6.28, v = 3 + Math.random() * 8; if (this.scraps.length >= SCRAPS) this.scraps.shift(); this.scraps.push({ x, y: y + 0.7, z, vx: Math.cos(a) * v, vy: 5 + Math.random() * 8, vz: Math.sin(a) * v, age: 0, size: 0.1 + Math.random() * 0.28, spin: r() * 14 }); }
    for (let i = 0; i < 16; i++) this.smoke.add({ x: x + r() * 1.6, y: y + 0.8 + Math.random() * 1.8, z: z + r() * 1.6, size: 1.3 + Math.random() * 1.2, life: 2 + Math.random() * 2, tone: 0x231f1d, rise: 1.4 + Math.random() * 1.4, vx: r() * 1.2, vz: r() * 1.2 });
    this.light(x, y + 2, z, 1);
    // marca en el suelo, con su pendiente
    const h = (a: number, b: number) => this.terrain.height(x + a, z + b, y + 0.5), gy = h(0, 0);
    if (y - gy > 2.5) return;
    this.v.set(h(-1, 0) - h(1, 0), 2, h(0, -1) - h(0, 1)).normalize();
    const size = 2 + Math.random() * 0.8;
    this.scars.setMatrixAt(this.scar % SCARS, this.m.compose(this.p.set(x, gy + 0.05, z), this.q.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, this.v), this.s.set(size, 1, size)));
    this.scar++; this.scars.count = Math.min(SCARS, this.scar); this.scars.visible = true; this.scars.instanceMatrix.needsUpdate = true;
  }

  update(dt: number) {
    this.flash.k = Math.max(0, this.flash.k - dt * (this.flash.k > 0.35 ? 1.8 : 5));
    for (const b of this.bits) { b.age += dt; b.vy -= b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (!b.long) { b.vx *= 1 - 2.5 * dt; b.vz *= 1 - 2.5 * dt; } }
    for (const s of this.scraps) {
      s.age += dt; s.vy -= 14 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      const g = this.terrain.height(s.x, s.z, s.y) + 0.04;
      if (s.y < g) { s.y = g; s.vy = Math.abs(s.vy) > 2 ? -s.vy * 0.35 : 0; s.vx *= 0.5; s.vz *= 0.5; s.spin *= 0.4; }
    }
    keep(this.bits, (b) => b.age < b.life); keep(this.scraps, (s) => s.age < 9);
  }

  draw() {
    this.bits.forEach((b, i) => {
      let t = b.age / b.life;
      const size = b.size * Math.max(0.05, 1 + b.grow * t) * (b.long ? 1 : 1 - Math.max(0, t - 0.6) * 1.6);
      if (b.long) this.q.setFromUnitVectors(this.ahead, this.v.set(b.vx, b.vy, b.vz).normalize()); else this.q.identity();
      this.glow.setMatrixAt(i, this.m.compose(this.p.set(b.x, b.y, b.z), this.q, this.s.set(size, size, b.long ?? size)));
      this.glow.setColorAt(i, b.hot ? this.c.setHex(b.cold ? 0x9fdcff : 0xfff0b8) : (t += (i % 5) * 0.09 - 0.18) < 0.3 ? this.c.setHex(0xffd25e) : t < 0.65 ? this.c.setHex(0xff8a1f) : this.c.setHex(0xb8390f));
    });
    this.scraps.forEach((s, i) => this.junk.setMatrixAt(i, this.m.makeRotationFromEuler(new THREE.Euler(s.age * s.spin * (s.vy ? 1 : 0), s.spin, 0)).scale(this.s.setScalar(s.size)).setPosition(s.x, s.y, s.z)));
    this.glow.count = this.bits.length; this.junk.count = this.scraps.length;
    for (const m of [this.glow, this.junk]) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; }
    this.glow.instanceColor!.needsUpdate = true;
  }
}

export function keep<T>(list: T[], ok: (t: T) => boolean) { let n = 0; for (const t of list) if (ok(t)) list[n++] = t; list.length = n; }
