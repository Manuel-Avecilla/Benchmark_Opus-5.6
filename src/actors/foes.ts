import * as THREE from "three";
import type { Sound } from "../core/audio";
import { clamp, damp, dampAngle, random } from "../core/math";
import type { World } from "../world/world";
import type { Combat } from "./combat";
import { finished } from "./fleet";
import { cadence, type Hold, type Humans, type Look, randomLook } from "./humans";
import { Part } from "./body";
import type { Player } from "./player";
import type { Person, Traffic } from "./traffic";
import type { Vehicle } from "./vehicle";
import { inCone, ON_FOOT } from "./sight";
import { type Grip, weaponModel, weaponTilt } from "./weapons";

/** Armas de quien se enfrenta al jugador: menos daño que las suyas, y ráfagas con pausas. */
export interface Arm { id: string; grip: Grip; damage: number; rate: number; range: number; spread: number; burst: number; rest: number; pellets?: number; /** Segundos que deja aturdido. */ stun?: number }
export const ARMS: Record<string, Arm> = {
  punos: { id: "punos", grip: "fist", damage: 7, rate: 0.5, range: 1.45, spread: 0, burst: 2, rest: 0.9 },
  porra: { id: "porra", grip: "melee", damage: 11, rate: 0.62, range: 1.7, spread: 0, burst: 1, rest: 0.75 },
  electrica: { id: "electrica", grip: "one", damage: 3, rate: 1, range: 9, spread: 0.022, burst: 1, rest: 3.4, stun: 2.8 },
  pistola: { id: "pistola", grip: "one", damage: 4, rate: 0.36, range: 20, spread: 0.034, burst: 3, rest: 1.2 },
  escopeta: { id: "escopeta", grip: "two", damage: 2.2, rate: 0.9, range: 13, spread: 0.075, burst: 2, rest: 1.3, pellets: 7 },
  subfusil: { id: "subfusil", grip: "one", damage: 2.6, rate: 0.095, range: 22, spread: 0.05, burst: 7, rest: 1.1 },
  fusil: { id: "fusil", grip: "two", damage: 4, rate: 0.12, range: 30, spread: 0.034, burst: 5, rest: 1.1 },
};

/** No es un arma de fuego. */
const soft = (a: Arm) => !!a.stun || a.grip === "melee";

/** Quien planta cara: un agente, o un vecino al que han golpeado. */
export interface Foe {
  cop: boolean; /** Vigilante de un blindado: no se rinde. */ guard?: boolean; arm: Arm; cool: number; swing: number; blow: number; struck: boolean; aim: number; kick: number;
  /** Segundos sin ver al jugador, y hasta volver a comprobarlo. */ lost: number; check: number; shots: number;
  /** Último sitio al que ir, y coche en el que llegó. */ goal: { x: number; z: number } | null; home: Vehicle | null;
  /** Segundos tirando de la puerta del jugador. */ pull: number; strafe: number; /** Rumbo con el que bordea un vehículo, y segundos que le quedan. */ round?: { x: number; z: number; t: number }; /** Lo tiene ahora mismo a la vista. */ eyes: boolean;
}

const COP: Look = { skin: 0xc98f66, hair: 0x20160f, top: 0x22365f, legs: 0x1b2740, shoes: 0x141416, tall: 1, extra: 0x1b2740, parts: 1 << Part.Cap };
const COPS = new WeakSet<Look>();
const GUARDS = new WeakSet<Look>();
export const isGuard = (l: Look) => GUARDS.has(l);
/** Vigilante de Tunsagur: camisa amarilla y pantalón gris. */
export function guardLook(seed: number): Look {
  const look: Look = { ...copLook(seed), top: 0xd9ae10, legs: 0x35383c, extra: 0x2a2c30 };
  if (look.sleeve === COP.top) look.sleeve = look.top;
  COPS.delete(look); GUARDS.add(look);
  return look;
}
export const isCop = (l: Look) => COPS.has(l);
/** Agente de barrio, o antidisturbios con casco oscuro. */
export function copLook(seed: number, riot = false): Look {
  const r = random(seed), who = randomLook(seed), she = r() < 0.35;
  const look: Look = { ...COP, skin: who.skin, hair: r() < 0.2 ? 0x8c8c88 : who.hair, tall: she ? 0.95 : 1 + r() * 0.05, girth: riot ? 1.16 : 1 + r() * 0.1, sleeve: riot || r() < 0.5 ? COP.top : who.skin, top: riot ? 0x23272e : COP.top, extra: riot ? 0x15171b : COP.extra, legs: riot ? 0x1c1f25 : COP.legs, parts: (1 << Part.Cap) | (she ? 1 << Part.Mane : r() < 0.25 ? 1 << Part.Beard : 0) };
  COPS.add(look);
  return look;
}

/** Comportamiento a pie de quien persigue al jugador: buscarlo, golpear, disparar y volver al coche. */
export class Foes {
  readonly group = new THREE.Group();
  /** Por dónde ha pasado el jugador: quien lo pierde de vista sigue el rastro. */
  private trail: { x: number; z: number }[] = [];
  private models = new Map<string, THREE.InstancedMesh>();
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, "YXZ"); private s = new THREE.Vector3(1, 1, 1);
  /** Agente que va a esposar al jugador, y cuánto lleva, de 0 a 1. */
  cuffer: Person | null = null; arrest = 0;
  private yields = false; /** Segundos que lleva entregado sin que nadie llegue a esposarlo. */ private given = 0; private clock = 0;
  /** Lo detienen; y si la radio acaba de decir dónde está. */
  onArrest: (by: Person) => void = () => {}; tipped: () => boolean = () => false;
  /** Lo saca del coche. */
  onDrag: () => void = () => {};
  /** Un agente vuelve a su coche. */
  onBoard: (p: Person, car: Vehicle) => void = () => {};
  /** Camino por las calles cuando no hay rastro. */
  route: (x: number, z: number) => { x: number; z: number } | null = () => null;

  constructor(private world: World, private traffic: Traffic, private combat: Combat, private sound: Sound, private player: Player) {
    const mat = finished(false);
    for (const id of ["porra", "electrica", "pistola", "escopeta", "subfusil", "fusil"]) { const m = new THREE.InstancedMesh(weaponModel(id)!, mat, 16); m.frustumCulled = false; m.count = 0; this.models.set(id, m); this.group.add(m); }
    traffic.mind = (p, dt) => this.mind(p, dt);
    traffic.foeHold = (p) => this.hold(p);
    traffic.armed = (p, h) => this.arm(p, h);
  }

  reset() { this.trail.length = 0; this.given = 0; this.cuffer = null; this.arrest = 0; }
  make(cop: boolean, arm: string, home: Vehicle | null = null, guard = false): Foe { return { cop, guard, arm: ARMS[arm], cool: 0.6 + Math.random() * 0.5, swing: 0, blow: 0, struck: true, aim: 0, kick: 0, lost: 0, check: Math.random() * 0.2, shots: 0, goal: null, home, pull: 0, strafe: Math.random() < 0.5 ? 1 : -1, eyes: false }; }

  /** Golpeado a mano: unos se defienden y otros huyen. El carácter de cada cual no cambia. */
  provoke(p: Person) {
    if (p.dead || p.foe || isCop(p.look) || isGuard(p.look)) return;
    const nerve = random((p.look.top ^ p.look.hair) + p.look.legs)();
    if (nerve > 0.5 || p.hp < 25) return;
    p.foe = this.make(false, "punos"); p.fear = 0; p.seat = undefined;
  }

  /** Vía libre en línea recta a cierta altura sobre el suelo. */
  clear(ax: number, ay: number, az: number, bx: number, by: number, bz: number) { return this.world.walls.shot(ax, ay, az, bx, by, bz) >= 1; }

  update(dt: number) {
    this.clock += dt; this.detain(dt);
    const { x, z } = this.combat.own ?? this.player, last = this.trail[this.trail.length - 1];
    if (!last || Math.hypot(last.x - x, last.z - z) > 1.6) { this.trail.push({ x, z }); if (this.trail.length > 90) this.trail.shift(); }
  }

  /**
   * Detención: un agente junto al jugador tarda un momento en esposarlo, si está en el suelo o si se queda quieto y sin
   * atacar ante uno que no lleva arma de fuego. Moverse la interrumpe.
   */
  private detain(dt: number) {
    const { player: q, combat } = this, floored = q.down > 0.2 || q.low > 0.3;
    if (q.busted) return;
    this.yields = !combat.own && !q.out && (floored || (q.speed < 0.5 && !combat.busy && !(combat.gun && combat.ready)));
    let best: Person | null = null, near = 14;
    if (this.yields) for (const p of this.traffic.people) {
      const d = Math.hypot(p.x - q.x, p.z - q.z);
      if (p.foe?.cop && !p.dead && p.down <= 0 && d < near && Math.abs(p.y - q.y) < 1.5 && p.foe.lost < 0.5 && (floored || soft(p.foe.arm) || this.given > 2.5)) { best = p; near = d; }
    }
    this.cuffer = best; this.given = best ? this.given + dt : 0;
    this.arrest = clamp(this.arrest + (best && near < (this.given > 8 ? 3 : 1.5) ? dt / 1.6 : -dt * 1.5), 0, 1);
    if (best && this.arrest >= 1) this.onArrest(best);
  }

  private mind(p: Person, dt: number) {
    const f = p.foe!, { terrain, walls } = this.world, own = this.combat.own, t = own ?? this.player, dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz) || 0.01, { arm } = f, cuffs = this.cuffer === p, near = cuffs || arm.grip === "fist" || arm.grip === "melee" || (!!arm.stun && !!own && !own.spec.bike);
    // si un compañero ya lo está deteniendo, o si se entrega, no se le ataca
    const spare = cuffs || (this.yields && soft(arm)) || (!!this.cuffer && Math.hypot(this.cuffer.x - t.x, this.cuffer.z - t.z) < 5);
    f.cool -= dt; f.kick = damp(f.kick, 0, 14, dt);
    // un vecino lo deja si está malherido, si el otro se va o si le sacan un arma
    if (f.guard && (this.player.out || d > 60)) { p.foe = undefined; p.fear = 0; return; }
    if (!f.cop && !f.guard && (this.player.out || p.hp < 28 || d > 17 || own || (this.combat.gun && this.combat.ready))) { p.foe = undefined; p.fear = this.player.out ? 0 : 8; p.fx = t.x; p.fz = t.z; return; }
    if ((f.check -= dt) <= 0) {
      f.check = 0.22;
      const open = d < 65 && Math.abs(t.y - p.y) < 8 && this.clear(p.x, p.y + 1.5, p.z, t.x, t.y + 1.2, t.z);
      f.eyes = open && inCone(ON_FOOT, p.x, p.z, p.a, t.x, t.z);
      // un agente solo ve lo que tiene delante, salvo que un compañero acabe de cantar dónde está
      const see = open && (!f.cop || f.eyes || this.tipped());
      f.lost = see ? 0 : f.lost + 0.22;
      if (see && this.clear(p.x, p.y + 0.4, p.z, t.x, t.y + 0.4, t.z)) f.goal = { x: t.x, z: t.z };
      else {
        // el punto más reciente del rastro al que se llega en línea recta
        let k = f.lost < 8 ? this.trail.length - 1 : -1;
        while (k >= 0 && !(Math.hypot(this.trail[k].x - p.x, this.trail[k].z - p.z) < 40 && this.clear(p.x, p.y + 0.4, p.z, this.trail[k].x, p.y + 0.4, this.trail[k].z))) k -= 3;
        f.goal = k >= 0 ? this.trail[k] : this.route(p.x, p.z);
      }
    }
    let goal = f.goal, pace = f.cop ? 5.3 : 4.4;
    const seen = f.lost < 0.5, rank = Math.abs(p.look.tall * 1000) % 5, range = near ? 0 : Math.min(arm.range * 0.75, 7 + rank * 2);
    // si el jugador se aleja, los agentes vuelven al coche
    const back = f.cop && f.home && !f.home.wreck && !f.home.player && (d > 42 || (own && own.speed > 7 && d > 14)) && Math.hypot(f.home.x - p.x, f.home.z - p.z) < 45 ? f.home : null;
    if (back) { goal = back; if (Math.hypot(back.x - p.x, back.z - p.z) < 2.3) { this.onBoard(p, back); return; } }
    const fighting = !this.player.out && seen && !back, aiming = fighting && !near && d < arm.range;
    f.aim = damp(f.aim, aiming || (near && !cuffs && fighting && d < 6) ? 1 : 0, 9, dt);
    if (this.player.out) goal = null;
    let tx = goal ? goal.x - p.x : 0, tz = goal ? goal.z - p.z : 0, want = goal ? pace : 0;
    if (fighting && !near && d < range) { // a distancia de tiro: se mueve de lado sin dejar de encarar
      if (Math.random() < dt * 0.5) f.strafe = -f.strafe;
      const s = f.strafe * (d < 4 ? 0.4 : 1); tx = (-dz / d) * s - (d < 4 ? dx : 0); tz = (dx / d) * s - (d < 4 ? dz : 0); want = f.shots > 0 && f.cool < 0.4 ? 0 : 1.2;
    } else if (fighting && near) {
      const stop = own ? own.radius + 0.75 : cuffs || !spare ? 1.05 : 2.3, gap = own ? this.toCar(p, own) : d;
      if (gap < stop) want = 0;
      if (own && gap < stop + 0.5 && own.speed < 2.5) { if ((f.pull += dt) > 0.9) { f.pull = 0; this.onDrag(); } } else f.pull = 0;
    }
    if (f.swing > 0) want = Math.min(want, 0.8);
    if (f.round) { if ((f.round.t -= dt) > 0 && want > 1) { tx = f.round.x; tz = f.round.z; } else f.round = undefined; }
    // cuerpo a cuerpo, sin meterse uno dentro del otro
    if (!own && d < 0.85 && Math.abs(t.y - p.y) < 1.5) { p.x -= (dx / d) * (0.85 - d); p.z -= (dz / d) * (0.85 - d); }
    // no se amontonan
    for (const o of this.traffic.people) if (o !== p && o.foe && !o.dead) { const ox = p.x - o.x, oz = p.z - o.z, l = Math.hypot(ox, oz); if (l < 1.1 && l > 0.01) { p.x += (ox / l) * (1.1 - l) * dt * 4; p.z += (oz / l) * (1.1 - l) * dt * 4; } }
    const l = Math.hypot(tx, tz) || 1; p.go = damp(p.go, l > 0.35 ? want : 0, 8, dt);
    const face = fighting && (aiming || d < 3.5) ? Math.atan2(-dx, -dz) : Math.atan2(-tx, -tz);
    if (fighting || p.go > 0.3) p.a = dampAngle(p.a, face, 10, dt);
    // ha perdido el rastro: se para y mira a los lados
    if (f.cop && f.lost > 0.5 && p.go < 0.5) p.a += Math.cos(this.clock * 0.9 + rank) * 1.3 * dt;
    p.x += (tx / l) * p.go * dt; p.z += (tz / l) * p.go * dt;
    const hit = walls.push(p, 0.3, p.y);
    // topa con una esquina: la rodea
    if (hit && p.go > 1) { const k = Math.sign(hit.nx * -tz + hit.nz * tx) || 1; p.x += -hit.nz * k * dt * 1.5; p.z += hit.nx * k * dt * 1.5; }
    for (const v of this.traffic.cars) { if (Math.abs(v.y - p.y) > 2 || Math.hypot(v.x - p.x, v.z - p.z) > v.spec.length / 2 + 1) continue; for (const o of v.circles()) { const ox = p.x - v.x - v.fx * o, oz = p.z - v.z - v.fz * o, k = Math.hypot(ox, oz), r = v.radius + 0.3; if (k < r && k > 1e-3) { const nx = ox / k, nz = oz / k; p.x += nx * (r - k); p.z += nz * (r - k); if (want > 1 && !f.round && (tx * nx + tz * nz) / l < -0.4) { const a = -(v.x - p.x) * v.fx - (v.z - p.z) * v.fz, b = (t.x - v.x) * v.fx + (t.z - v.z) * v.fz, way = a + b > 0 ? 1 : -1; f.round = { x: v.fx * way + nx * 0.12, z: v.fz * way + nz * 0.12, t: Math.max(0.2, (v.spec.length / 2 + 0.7 - a * way) / pace) }; } } } }
    p.y = terrain.height(p.x, p.z, p.y);
    p.phase += p.go * dt * cadence(p.go) * (Math.cos(Math.atan2(-tx, -tz) - p.a) < -0.2 ? -1 : 1);

    if (f.swing > 0) {
      f.swing = Math.max(0, f.swing - dt / arm.rate);
      if (!f.struck && f.swing < 0.55) {
        f.struck = true;
        if (!own && d < arm.range + 0.35 && !this.player.out) { this.sound.thud(arm.id === "porra", p); this.player.hurt(arm.damage * (f.blow === 2 ? 1.5 : 1), p.x, p.z); if (arm.id === "porra") this.player.club(); }
      }
      return;
    }
    if (!fighting || spare || f.cool > 0) return;
    if (near) {
      if (own || d > arm.range) return;
      f.swing = 1; f.struck = false; f.blow = arm.id === "porra" ? 0 : Math.random() < 0.18 ? 2 : (f.shots % 2); this.sound.swing(arm.id === "porra", p);
      f.shots++; f.cool = arm.rate + (f.shots % arm.burst === 0 ? arm.rest * (0.7 + Math.random() * 0.6) : 0.05);
    } else if (aiming && f.aim > 0.85) {
      f.shots++; f.kick = 1; f.cool = f.shots % arm.burst === 0 ? arm.rest * (0.7 + Math.random() * 0.7) : arm.rate;
      this.combat.hostile(p, arm, t.y + (own ? 0.95 : 1.15));
    }
  }

  private toCar(p: Person, c: Vehicle) { let best = 99; for (const o of c.circles()) best = Math.min(best, Math.hypot(p.x - c.x - c.fx * o, p.z - c.z - c.fz * o)); return best; }

  private cuffing(p: Person) { return this.cuffer === p && this.arrest > 0.05; }
  hold(p: Person): Hold { const f = p.foe!, t = this.combat.own ?? this.player; return { grip: this.cuffing(p) ? "cuff" : f.arm.grip, aim: f.aim, pitch: clamp(Math.atan2(t.y - p.y, Math.hypot(t.x - p.x, t.z - p.z)), -0.6, 0.6), kick: f.kick, swing: f.swing, reload: 0, blow: f.blow }; }

  begin() { for (const m of this.models.values()) m.count = 0; }
  /** Pone el arma en la mano que se acaba de dibujar. */
  private arm(p: Person, h: Humans) {
    const f = p.foe!, m = this.models.get(f.arm.id);
    if (!m || m.count >= 16 || this.cuffing(p)) return;
    const { pitch, yaw } = weaponTilt(f.arm.grip, this.hold(p), h.forearm);
    m.setMatrixAt(m.count++, this.m.compose(h.hand, this.q.setFromEuler(this.e.set(pitch, p.a + yaw, 0)), this.s));
  }
  end() { for (const m of this.models.values()) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; } }
}
