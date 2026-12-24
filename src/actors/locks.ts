import * as THREE from "three";
import type { Sound } from "../core/audio";
import { clamp, damp, wrap } from "../core/math";
import type { World } from "../world/world";
import { BOOTS } from "./cars";
import type { Effects } from "./effects";
import type { Hold } from "./humans";
import type { Loot } from "./loot";
import type { Player } from "./player";
import type { Traffic } from "./traffic";
import type { Vehicle } from "./vehicle";

/** Precio de la ganzúa en las autocaravanas. */
export const PICK_PRICE = 200;
/** Segundos que se tarda en cada cosa, y los que suena una alarma. */
const TIME = { luna: 0.6, ganzua: 1.7, puente: 2.4, maletero: 2.2 }, RING = 22, LAMPS = 24;
/** Lo que hay en un maletero: probabilidad de que esté vacío y de que lleve algo de valor. */
const EMPTY = 0.35, PRIZE = 0.1;
export type Break = "alarma" | "hurto" | "forzar";
interface Job { kind: keyof typeof TIME; car: Vehicle; t: number; length: number; /** Lado por el que se abre: −1, la izquierda. */ side: number; hit: boolean }

/** Cerraduras: romper la ventanilla o usar la ganzúa, hacer el puente, forzar maleteros y las alarmas que saltan. */
export class Locks {
  readonly group = new THREE.Group();
  /** Tiene la ganzúa. */
  pick = false;
  job: Job | null = null;
  /** Coche cuyo maletero tiene delante y puede forzar. */
  trunk: Vehicle | null = null;
  /** Aviso breve, y segundos que le quedan. */
  note = ""; private noted = 0;
  onOpen: (v: Vehicle) => void = () => {};
  onCrime: (what: Break) => void = () => {};
  private clock = 0; private crackle = 0;
  private lamps = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.17, 1), new THREE.MeshBasicMaterial({ color: 0xff9a1f, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }), LAMPS);
  private m = new THREE.Matrix4(); private car = new THREE.Matrix4(); private e = new THREE.Euler(0, 0, 0, "YXZ");

  constructor(private world: World, private traffic: Traffic, private player: Player, private loot: Loot, private effects: Effects, private sound: Sound) {
    this.lamps.count = 0; this.lamps.visible = this.lamps.frustumCulled = false; this.group.add(this.lamps);
  }

  reset() { this.job = this.trunk = null; this.noted = 0; this.note = ""; }

  /** De 0 a 1, lo que lleva hecho. */
  get progress() { return this.job && this.job.kind !== "luna" ? clamp(this.job.t / this.job.length, 0, 1) : 0; }
  /** Está haciendo el puente: el coche aún no anda. */
  get wiring() { return this.job?.kind === "puente"; }
  /** Está en la calle, ocupado con un coche. */
  get outside() { return !!this.job && !this.wiring; }
  /** Postura de los brazos mientras tanto. */
  get hold(): Hold | null {
    const j = this.job;
    if (!j || j.kind === "puente") return null;
    const still = { aim: 1, pitch: 0, kick: 0, reload: 0 };
    return j.kind === "luna" ? { ...still, grip: "fist", swing: clamp(1 - j.t / j.length, 0.001, 1), blow: 0 } : { ...still, grip: "cuff", swing: 0 };
  }

  private begin(kind: Job["kind"], car: Vehicle, length = TIME[kind]) {
    const p = this.player, r = -(p.x - car.x) * car.fz + (p.z - car.z) * car.fx;
    this.job = { kind, car, t: 0, length, side: r < 0 ? -1 : 1, hit: false };
  }
  /** Abre un coche cerrado: con la ganzúa, sin ruido; si no, a golpes. */
  enter(v: Vehicle) { this.begin(this.pick ? "ganzua" : "luna", v); }
  /** Ya dentro y sin llaves, hace el puente. */
  wire(v: Vehicle) { this.begin("puente", v, TIME.puente * (v.spec.bike ? 0.6 : this.pick ? 0.65 : 1)); }
  say(text: string) { this.note = text; this.noted = 2.2; }

  /** Hace saltar la alarma, si el coche la lleva: los más viejos no. */
  ring(v: Vehicle) {
    if (v.alarm > 0 || v.wreck || v.spec.bike || v.kind === "clasico" || v.paint % 10 > 6) return false;
    v.alarm = RING;
    return true;
  }

  update(dt: number, own: Vehicle | null, force: boolean) {
    const { player: p, traffic } = this;
    this.clock += dt;
    if ((this.noted -= dt) <= 0) this.note = "";
    for (const v of traffic.cars) {
      if (v.alarm > 0 && (v.alarm -= dt) < 0) v.alarm = 0;
      // un golpe a un coche cerrado también la dispara
      if (v.locked && (v.rattled || v.impact > 2.5)) this.ring(v);
      v.rattled = false;
    }
    this.trunk = own || p.out || p.down > 0 || this.outside && this.job!.kind !== "maletero" ? null : this.behind();
    if (this.trunk && !this.job && force) this.begin("maletero", this.trunk);
    const j = this.job;
    if (!j) return;
    if (p.out || j.car.wreck || (j.kind === "puente" ? own !== j.car : own || p.down > 0 || j.car.driver || j.car.speed > 1 || (j.kind === "maletero" && (!force || this.trunk !== j.car)))) { this.job = null; return; }
    j.t += dt;
    if (j.kind !== "puente") this.stand(j, dt);
    if ((this.crackle -= dt) < 0) {
      if (j.kind === "puente" && j.t < j.length - 0.7) { this.crackle = 0.16 + Math.random() * 0.3; this.sound.spark(); }
      else if (j.kind === "ganzua" || j.kind === "maletero") { this.crackle = 0.14 + Math.random() * 0.2; this.sound.scrape(); }
    }
    if (j.kind === "puente" && !j.hit && j.t > j.length - 0.7) { j.hit = true; this.sound.starter(j.car.spec.bike ? 1.5 : 1); }
    if (j.kind === "luna" && !j.hit && j.t > j.length * 0.45) { j.hit = true; this.shatter(j.car, j.side); this.onCrime("forzar"); if (this.ring(j.car)) this.onCrime("alarma"); }
    if (j.t < j.length) return;
    this.job = null;
    const v = j.car;
    if (j.kind === "puente") { v.keys = true; v.alarm = Math.min(v.alarm, 2); return; }
    if (j.kind === "maletero") { this.empty(v); return; }
    v.locked = false;
    if (j.kind === "ganzua") { this.sound.unlock(); this.onCrime("hurto"); }
    this.onOpen(v);
  }

  /** Coche con el maletero al alcance, estando justo detrás y con la ganzúa. */
  private behind() {
    const p = this.player;
    if (!this.pick) return null;
    return this.traffic.cars.find((v) => {
      if (!BOOTS.has(v.kind) || v.boot || v.driver || v.corpse || v.wreck || v.speed > 0.5 || Math.abs(v.y - p.y) > 1.5) return false;
      const dx = p.x - v.x, dz = p.z - v.z, back = -(dx * v.fx + dz * v.fz) - v.spec.length / 2;
      return back > -0.1 && back < 1.3 && Math.abs(-dx * v.fz + dz * v.fx) < 0.95;
    }) ?? null;
  }

  /** Se coloca ante la puerta o el maletero, mirándolo. */
  private stand(j: Job, dt: number) {
    const p = this.player, v = j.car, rear = j.kind === "maletero", f = rear ? -v.spec.length / 2 - 0.62 : -v.spec.seat[2] - 0.1, r = rear ? 0 : j.side * (v.spec.width / 2 + 0.52);
    p.x = damp(p.x, v.x + v.fx * f - v.fz * r, 9, dt); p.z = damp(p.z, v.z + v.fz * f + v.fx * r, 9, dt); p.speed = 0;
    this.world.walls.push(p, 0.3, p.y);
    p.heading += wrap((rear ? v.heading : v.heading + (j.side * Math.PI) / 2) - p.heading) * (1 - Math.exp(-14 * dt));
  }

  /** Revienta la ventanilla de un lado. */
  shatter(v: Vehicle, side: number) {
    v.broken |= side < 0 ? 1 : 4;
    const r = side * v.spec.width * 0.46, f = -v.spec.seat[2] - 0.1;
    this.effects.glass(v.x + v.fx * f - v.fz * r, v.y + (v.spec.tall ?? 1.45) * 0.8, v.z + v.fz * f + v.fx * r);
    this.sound.glass(v);
  }

  private empty(v: Vehicle) {
    v.boot = true; this.sound.boot(); this.onCrime("hurto");
    if (v.locked && Math.random() < 0.3 && this.ring(v)) this.onCrime("alarma");
    const r = Math.random();
    if (r < EMPTY) this.say("Maletero vacío");
    else this.loot.gain(Math.round((r > 1 - PRIZE ? 300 + Math.random() * 400 : 20 + Math.random() * 160) / 5) * 5);
  }

  /** Intermitentes de los coches con la alarma sonando. */
  draw() {
    let n = 0;
    if (this.clock % 0.7 < 0.36) for (const v of this.traffic.cars) {
      if (v.alarm <= 0 || n + 4 > LAMPS) continue;
      this.car.makeRotationFromEuler(this.e.set(v.pitch, v.heading, v.roll)).setPosition(v.x, v.y, v.z);
      for (const x of [-0.42, 0.42]) for (const z of [-0.49, 0.49]) this.lamps.setMatrixAt(n++, this.m.makeTranslation(x * v.spec.width, v.spec.lamp ?? 0.62, z * v.spec.length).premultiply(this.car));
    }
    this.lamps.count = n; this.lamps.visible = n > 0; this.lamps.instanceMatrix.needsUpdate = true;
  }
}
