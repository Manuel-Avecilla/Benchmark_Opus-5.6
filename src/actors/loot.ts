import * as THREE from "three";
import type { Sound } from "../core/audio";
import { clamp, random } from "../core/math";
import type { World } from "../world/world";
import { finished } from "./fleet";
import { type Foes, isCop, isGuard } from "./foes";
import type { Player } from "./player";
import { Shape } from "./shape";
import type { Person, Traffic } from "./traffic";
import type { Vehicle } from "./vehicle";

/** Fajos a la vez en el suelo, segundos que duran y metros a los que se recogen, a pie y en coche. */
const MAX = 48, LAST = 90, REACH = 1.3, WIDE = 2.4;
/** Robar: segundos con la mano en el bolsillo, distancia máxima y probabilidad de que se dé cuenta. */
const LIFT = 1.1, NEAR = 1.7, NOTICE = 0.25;
interface Wad { x: number; y: number; z: number; vx: number; vy: number; vz: number; amount: number; age: number; big: boolean }

/** El dinero: lo que llevan los vecinos encima, los fajos por el suelo, los robos por la espalda y los blindados. */
export class Loot {
  readonly group = new THREE.Group();
  money = 0;
  readonly wads: Wad[] = [];
  /** A quien le puede robar ahora mismo, y cuánto lleva, de 0 a 1. */
  mark: Person | null = null; lift = 0;
  /** Cambia el dinero. */
  onGain: (amount: number) => void = () => {};
  /** Le ha robado a alguien, que puede haberse dado cuenta. */
  onLift: (p: Person, noticed: boolean) => void = () => {};
  private mesh: THREE.InstancedMesh;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private p = new THREE.Vector3(); private s = new THREE.Vector3();

  constructor(private world: World, private traffic: Traffic, private foes: Foes, private player: Player, private sound: Sound) {
    const s = new Shape();
    s.box(0.34, 0.09, 0.18, 0, 0, 0, [0x5f9a55, 0, 0.1]); s.box(0.09, 0.094, 0.184, 0, 0, 0, [0xeae6d6, 0, 0.1]); s.box(0.26, 0.092, 0.1, 0, 0, 0, [0x8fbf7e, 0, 0.1]);
    this.mesh = new THREE.InstancedMesh(s.build(), finished(false), MAX); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.count = 0;
    this.group.add(this.mesh);
    traffic.onDeath = (p) => { const n = this.purse(p); if (n) this.drop(p.x, p.y, p.z, n, 1 + Math.floor(n / 60)); p.broke = true; };
  }

  reset() { this.wads.length = 0; this.mark = null; this.lift = 0; }

  gain(amount: number) { this.money += amount; this.sound.cash(); this.onGain(amount); }
  /** Paga si le llega. */
  pay(amount: number) { if (this.money < amount) return false; this.money -= amount; this.sound.cash(); this.onGain(-amount); return true; }

  /** Lo que lleva encima: siempre lo mismo para la misma persona. */
  private purse(p: Person) { if (p.broke) return 0; const r = random((p.look.top ^ p.look.legs) + p.look.hair + Math.round(p.look.tall * 1e4))(); return Math.round((isCop(p.look) || isGuard(p.look) ? 60 + r * 90 : 15 + r * r * 105) / 5) * 5; }

  drop(x: number, y: number, z: number, amount: number, n: number, vx = 0, vz = 0) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, k = n > 1 ? 0.6 + Math.random() : 0.4, part = Math.round(amount / n);
      if (this.wads.length >= MAX) this.wads.shift();
      this.wads.push({ x, y: y + 0.7, z, vx: vx * (0.5 + Math.random()) + Math.cos(a) * k, vy: 2 + Math.random() * 1.5, vz: vz * (0.5 + Math.random()) + Math.sin(a) * k, amount: i ? part : amount - part * (n - 1), age: 0, big: part > 150 });
    }
  }

  /** Revientan las puertas de un blindado: vuelan los fajos y se bajan los vigilantes. */
  breach(v: Vehicle) {
    const back = v.spec.length / 2 + 0.6, n = 9;
    this.drop(v.x - v.fx * back, v.y + 0.5, v.z - v.fz * back, 2400 + Math.floor(Math.random() * 33) * 50, n, -v.fx * 2.6, -v.fz * 2.6);
    if (v.driver && !v.player) this.traffic.eject(v);
  }

  /** `steal`: tiene pulsada la tecla de robar. */
  update(dt: number, own: Vehicle | null, steal: boolean) {
    const { player: q, traffic } = this, at = own ?? q, reach = own ? WIDE : REACH;
    // los vigilantes que pisan la calle van a por él
    for (const p of traffic.people) if (!p.foe && !p.dead && isGuard(p.look) && !q.out && Math.hypot(p.x - q.x, p.z - q.z) < 45) p.foe = this.foes.make(false, "pistola", null, true);
    for (const w of this.wads) {
      w.age += dt;
      if (w.vy || w.vx || w.vz) {
        w.vy -= 13 * dt; w.x += w.vx * dt; w.y += w.vy * dt; w.z += w.vz * dt;
        this.world.walls.push(w, 0.2, w.y);
        const ground = this.world.terrain.height(w.x, w.z, w.y) + 0.06;
        if (w.y <= ground) { w.y = ground; w.vx = w.vy = w.vz = 0; }
      }
      if (w.age > 0.6 && !q.out && Math.abs(w.y - at.y) < 1.6 && Math.hypot(w.x - at.x, w.z - at.z) < reach) { w.age = LAST; this.gain(w.amount); }
    }
    for (let i = this.wads.length - 1; i >= 0; i--) if (this.wads[i].age >= LAST) this.wads.splice(i, 1);

    // robar: pegado a su espalda, sin correr
    const able = !own && !q.out && q.down <= 0 && q.grounded;
    if (this.mark && (!able || !this.behind(this.mark, NEAR + 0.3))) this.mark = null;
    if (able && !(this.mark && steal)) { let best = NEAR; this.mark = null; for (const p of traffic.people) { const d = Math.hypot(p.x - q.x, p.z - q.z); if (d < best && this.behind(p, NEAR)) { best = d; this.mark = p; } } }
    this.lift = this.mark && steal ? clamp(this.lift + dt / LIFT, 0, 1) : 0;
    const p = this.mark;
    if (!p || !steal) return;
    // si le echa el aliento corriendo, se da la vuelta
    const heard = q.speed > 4;
    if (this.lift < 1 && !heard) return;
    if (!heard) { const n = this.purse(p); p.broke = true; this.gain(n); }
    this.mark = null; this.lift = 0;
    this.onLift(p, heard || Math.random() < NOTICE);
  }

  private behind(p: Person, reach: number) {
    const q = this.player, dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
    return d < reach && !p.dead && !p.broke && !p.foe && p.fear <= 0 && p.down <= 0 && p.seat === undefined && Math.abs(p.y - q.y) < 1.2 && !isCop(p.look) && !isGuard(p.look) && dx * Math.sin(p.a) + dz * Math.cos(p.a) > d * 0.35;
  }

  draw(time: number) {
    let n = 0;
    for (const w of this.wads) {
      if (w.age > LAST - 6 && Math.sin(w.age * 14) > 0) continue; // parpadea antes de desaparecer
      const k = w.big ? 1.5 : 1.15;
      this.mesh.setMatrixAt(n++, this.m.compose(this.p.set(w.x, w.y + (w.vy ? 0 : 0.12 + Math.sin(time * 2.4 + w.x) * 0.05), w.z), this.q.setFromEuler(this.e.set(0.35, time * 1.6 + w.z, 0)), this.s.set(k, k, k)));
    }
    this.mesh.count = n; this.mesh.visible = n > 0; this.mesh.instanceMatrix.needsUpdate = true;
  }
}
