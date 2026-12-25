import * as THREE from "three";
import type { Sound } from "../core/audio";
import { clamp, damp } from "../core/math";
import type { World } from "../world/world";
import type { Effects } from "./effects";
import { finished } from "./fleet";
import type { Arm } from "./foes";
import type { Hold, Humans } from "./humans";
import type { Slot } from "./parked";
import type { Player } from "./player";
import { SPECS, type Spec } from "./specs";
import type { Person, Traffic } from "./traffic";
import type { Vehicle } from "./vehicle";
import { drivable, type Weapon, WEAPONS, weaponModel, weaponTilt } from "./weapons";

/** Segundos que arde un vehículo antes de explotar, y alcance de una explosión en metros. */
const FUSE = 5, REACH = 7.5;

/** Delitos por los que sube la búsqueda. */
export type Crime = "disparo" | "golpe" | "herir" | "conductor" | "explosión" | "asalto";
export interface Vec { x: number; y: number; z: number }
interface Contact { t: number; what: "nada" | "muro" | "suelo" | "vehículo" | "persona"; car?: Vehicle; slot?: Slot; person?: Person; /** Le da a quien conduce. */ driver?: boolean }
interface Projectile { rocket: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; mesh: THREE.Mesh }
export interface Trigger { held: boolean; tap: boolean; aim: boolean; reload: boolean }
/** Desde dónde y hacia dónde mira la cámara. */
export interface Sight { eye: Vec; dir: Vec; yaw: number }

/** Armas del jugador, disparos, incendios y explosiones. */
export class Combat {
  readonly group = new THREE.Group();
  index = 0;
  /** Las armas que tiene: empieza solo con los puños. */
  readonly owned = WEAPONS.map((_, i) => !i);
  readonly mags = WEAPONS.map((w) => w.mag ?? 0);
  readonly shells: Projectile[] = [];
  /** De 0 a 1: cuánto está apuntando, retroceso y sacudida de la cámara. */
  aim = 0; kick = 0; shake = 0;
  /** Segundos que quedan de recarga, y tiempo desde el último acierto, para la mira. */
  reloading = 0; marked = 9;
  /** Golpe que toca: derecha, izquierda o patada. */
  private blow = 0; private combo = 0;
  private cool = 0; private hot = 0; private was = false; private swing = 0; private struck = true; private pitch = 0;
  private models = new Map<string, THREE.Mesh>();
  private material = finished(false);
  private e = new THREE.Euler(0, 0, 0, "YXZ");
  /** El jugador sale despedido de su vehículo. */
  onEjected: () => void = () => {};
  /** Una descarga lo tira de la moto. */
  onThrown: () => void = () => {};
  /** Algo que la policía persigue, y a quién se lo ha hecho. */
  onCrime: (what: Crime, who?: Person) => void = () => {};
  /** Una explosión ha reventado las puertas traseras de un blindado. */
  onBreach: (v: Vehicle) => void = () => {};
  /** Le ha pegado con las manos o con el bate. */
  onMelee: (p: Person) => void = () => {};

  constructor(private world: World, private traffic: Traffic, private effects: Effects, private sound: Sound) {
    for (const id of [...WEAPONS.map((w) => w.id), "cohete"]) {
      const g = weaponModel(id);
      if (!g) continue;
      const m = new THREE.Mesh(g, this.material); m.visible = false; m.castShadow = true;
      this.models.set(id, m); this.group.add(m);
    }
  }

  reset() { for (const s of this.shells) this.group.remove(s.mesh); this.shells.length = 0; this.aim = this.kick = this.shake = this.reloading = this.cool = this.hot = this.swing = 0; this.struck = true; this.effects.clear(); }

  /** Vuelve a dejarlo con las manos vacías. */
  disarm() { this.owned.fill(false); this.owned[0] = true; this.index = 0; WEAPONS.forEach((w, i) => (this.mags[i] = w.mag ?? 0)); }
  /** Consigue un arma, o una unidad más si es de un solo uso. */
  gain(i: number) { this.owned[i] = true; if (WEAPONS[i].single) this.mags[i]++; }
  /** Arma en uso. Al volante solo caben las de una mano: si no lleva ninguna, va con los puños y no puede disparar. */
  weapon(driving: boolean) {
    const w = WEAPONS[this.index];
    if (!driving || drivable(w)) return w;
    return [...WEAPONS].reverse().find((o) => drivable(o) && this.owned[WEAPONS.indexOf(o)]) ?? WEAPONS[0];
  }
  ammo(driving: boolean) { return this.mags[WEAPONS.indexOf(this.weapon(driving))]; }
  choose(i: number) { if (i === this.index || !this.owned[i]) return; this.index = i; this.reloading = this.swing = 0; this.struck = true; this.cool = 0.25; this.sound.click(); }
  /** Pasa a la siguiente o a la anterior de las que tiene. */
  cycle(way: number) { const n = WEAPONS.length; let i = this.index; do i = (i + way + n) % n; while (!this.owned[i]); this.choose(i); }
  /** Si hay que mostrar la mira y encarar hacia donde se mira. */
  get gun() { return !["fist", "melee"].includes(WEAPONS[this.index].grip); }
  /** Dispara balas, cohetes o granadas: vale para reventar un cajero. */
  get fires() { return this.gun && !WEAPONS[this.index].stun; }
  /** Lleva en la mano algo que mata a distancia. */
  get deadly() { return this.gun && !WEAPONS[this.index].stun && this.ready; }
  /** Encañona a quien tiene delante: vale cualquier arma que se apunte, no las que se lanzan. */
  get threat() { return this.gun && WEAPONS[this.index].grip !== "throw" && this.aim > 0.5; }
  get ready() { return this.aim > 0.3 || this.hot > 0; }
  get busy() { return this.swing > 0; }

  update(dt: number, k: Trigger, sight: Sight, player: Player, car: Vehicle | null) {
    const w = this.weapon(!!car), i = WEAPONS.indexOf(w), able = player.down <= 0 && !player.out && (!car || drivable(w)), press = able && (k.tap || (k.held && !this.was));
    this.was = k.held;
    this.cool -= dt; this.hot -= dt; this.marked += dt;
    this.aim = damp(this.aim, able && (k.aim || this.hot > 0) && (this.gun || !!car || this.hot > 0 || k.aim) ? 1 : 0, 14, dt);
    this.kick = damp(this.kick, 0, 16, dt); this.shake = damp(this.shake, 0, 4.5, dt);
    this.pitch = Math.asin(clamp(sight.dir.y, -1, 1));
    if (this.reloading > 0 && (this.reloading -= dt) <= 0) this.mags[i] = w.mag!;
    if (able && w.mag && this.reloading <= 0 && this.cool <= 0 && (this.mags[i] === 0 || (k.reload && this.mags[i] < w.mag))) { this.reloading = w.reload!; this.sound.reload(w.id, w.reload!); }
    if (this.swing > 0) {
      this.swing = Math.max(0, this.swing - dt / w.rate);
      if (!this.struck && this.swing < 0.55) { this.struck = true; if (w.grip === "throw") { this.mags[i]--; this.toss(player, sight); if (!this.mags[i]) { this.owned[i] = false; this.index = 0; this.swing = 0; } } else this.strike(w, player); }
    }
    if (able && this.cool <= 0 && this.reloading <= 0 && (press || (w.auto && k.held)) && !(w.single && !this.mags[i])) {
      this.cool = w.rate;
      if (!w.mag) { this.swing = 1; this.struck = false; this.hot = w.grip === "throw" ? 0.7 : 2.2; this.blow = w.grip === "fist" ? (this.combo++ % 4 === 3 ? 2 : this.combo % 2 ? 0 : 1) : 0; this.sound.swing(w.grip === "melee"); }
      else { this.mags[i]--; this.fire(w, sight, player, car); }
    }
    for (const s of this.shells) this.fly(s, dt);
    for (let j = this.shells.length - 1; j >= 0; j--) if (this.shells[j].age > 90) { this.group.remove(this.shells[j].mesh); this.shells.splice(j, 1); }
    this.burn(dt, car);
    for (const p of this.traffic.people) if (p.volt && (p.volt -= dt) > 0 && Math.random() < dt * 25) this.effects.volt(p.x, p.y + 0.3, p.z); else if (p.volt! < 0) p.volt = 0;
    if (player.stunned && player.volts && Math.random() < dt * 20) this.effects.volt(player.x, player.y + 0.3, player.z);
    this.effects.update(dt);
  }

  /** Primer obstáculo en línea recta: muros, suelo, vehículos (también los de relleno) y personas. */
  cast(o: Vec, d: Vec, max: number, own: Vehicle | null = null): Contact {
    const { walls, terrain } = this.world;
    let best: Contact = { t: max, what: "nada" };
    const wall = walls.shot(o.x, o.y, o.z, o.x + d.x * max, o.y + d.y * max, o.z + d.z * max);
    if (wall < 1) best = { t: wall * max, what: "muro" };
    if (d.y < 0.15) for (let t = 0.5, from = 0; t < best.t; from = t, t += 1) {
      const below = (s: number) => { const y = o.y + d.y * s; return y < terrain.height(o.x + d.x * s, o.z + d.z * s, y); };
      if (!below(t)) continue;
      let a = from, b = t;
      for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (below(m)) b = m; else a = m; }
      best = { t: b, what: "suelo" };
    }
    /** Entrada en la caja de un vehículo girado. */
    const box = (x: number, y: number, z: number, a: number, s: Spec, tall: number) => {
      const fx = -Math.sin(a), fz = -Math.cos(a), ox = o.x - x, oz = o.z - z;
      let near = 0, far = best.t;
      for (const [p, v, lo, hi] of [[ox * fx + oz * fz, d.x * fx + d.z * fz, -s.length / 2, s.length / 2], [-ox * fz + oz * fx, -d.x * fz + d.z * fx, -s.width / 2, s.width / 2], [o.y - y, d.y, 0.12, tall]]) {
        if (Math.abs(v) < 1e-6) { if (p < lo || p > hi) return Infinity; continue; }
        const a1 = (lo - p) / v, b1 = (hi - p) / v;
        near = Math.max(near, Math.min(a1, b1)); far = Math.min(far, Math.max(a1, b1));
      }
      return near <= far ? near : Infinity;
    };
    for (const c of this.traffic.cars) {
      if (c === own) continue;
      const t = box(c.x, c.y + c.hop, c.z, c.heading, c.spec, c.spec.bike && !c.driver ? 1.05 : c.spec.bike ? 1.75 : c.spec.tall ?? 1.45);
      if (t >= best.t) continue;
      let driver = false;
      if (c.driver && c.kind !== "blindado") {
        // cabeza y pecho de quien conduce
        const [sx, sy, sz] = c.spec.seat, x = c.x - c.fz * sx - c.fx * sz, y = c.y + sy + (c.spec.bike ? 1.25 : 0.95), z = c.z + c.fx * sx - c.fz * sz, s = Math.max(0, (x - o.x) * d.x + (y - o.y) * d.y + (z - o.z) * d.z);
        driver = Math.hypot(o.x + d.x * s - x, (o.y + d.y * s - y) * (c.spec.bike ? 0.6 : 1), o.z + d.z * s - z) < 0.36;
      }
      if (!c.spec.bike || driver || t < best.t) best = { t, what: "vehículo", car: c, driver };
    }
    const reach = best.t / 2 + 6;
    for (const s of this.traffic.parked.near(o.x + (d.x * best.t) / 2, o.z + (d.z * best.t) / 2, reach)) {
      if (this.traffic.parked.taken.has(s.id)) continue;
      const spec = SPECS[s.kind], t = box(s.x, terrain.height(s.x, s.z), s.z, s.a, spec, spec.tall ?? 1.45);
      if (t < best.t) best = { t, what: "vehículo", slot: s };
    }
    const flat = d.x * d.x + d.z * d.z;
    for (const p of this.traffic.people) {
      if (p.dead) continue;
      const t = ((p.x - o.x) * d.x + (p.z - o.z) * d.z) / (flat || 1), y = o.y + d.y * t - p.y, tall = p.low > 0.5 ? 0.5 : (p.seat !== undefined ? 1.35 : 1.8) * p.look.tall;
      if (t > 0 && t < best.t && y > 0 && y < tall && Math.hypot(o.x + d.x * t - p.x, o.z + d.z * t - p.z) < (p.low > 0.5 ? 0.7 : 0.3)) best = { t, what: "persona", person: p };
    }
    return best;
  }

  private muzzle(w: (typeof WEAPONS)[number], yaw: number, player: Player, car: Vehicle | null): Vec {
    const [up, out] = w.muzzle!, sin = Math.sin(yaw), cos = Math.cos(yaw);
    if (car) { const side = -car.spec.width / 2 - 0.15, [, sy, sz] = car.spec.seat; return { x: car.x - car.fz * side - car.fx * sz, y: car.y + sy + 0.95, z: car.z + car.fx * side - car.fz * sz }; }
    const reach = 0.5 + out;
    return { x: player.x - sin * reach + cos * 0.2, y: player.y + 1.36 + up + this.pitch * reach, z: player.z - cos * reach - sin * 0.2 };
  }

  private fire(w: (typeof WEAPONS)[number], sight: Sight, player: Player, car: Vehicle | null) {
    const { eye, dir } = sight, m = this.muzzle(w, sight.yaw, player, car);
    this.hot = 0.9; this.kick = 1; this.shake = Math.max(this.shake, w.pellets ? 0.25 : 0.08);
    const loud = w.stun ? 14 : 45;
    if (w.stun) this.sound.zap(); else { this.sound.shot(w.id); this.onCrime("disparo"); }
    this.onNoise(player.x, player.z, loud); this.traffic.scare(player.x, player.z, loud);
    // la cámara dice qué se apunta; se ignora lo que queda entre ella y el jugador
    const skip = Math.max(0, (player.x - eye.x) * dir.x + (player.y + 1.4 - eye.y) * dir.y + (player.z - eye.z) * dir.z) + 0.4;
    const from = { x: eye.x + dir.x * skip, y: eye.y + dir.y * skip, z: eye.z + dir.z * skip }, far = this.cast(from, dir, w.range, car).t;
    const start = car ? m : { x: player.x, y: player.y + 1.42, z: player.z }, want = towards(start, { x: from.x + dir.x * far, y: from.y + dir.y * far, z: from.z + dir.z * far }), d = want.x * dir.x + want.y * dir.y + want.z * dir.z > 0.3 ? want : dir;
    if (w.grip === "shoulder") { this.launch(true, m, d, 42); this.effects.shot(m.x, m.y, m.z, m.x, m.y, m.z); return; }
    if (w.stun) { this.tase(w, m, start, d, car); return; }
    for (let i = 0; i < (w.pellets ?? 1); i++) {
      const s = w.spread! * (this.aim > 0.9 ? 1 : 1.7), j = () => (Math.random() + Math.random() - 1) * s, v = unit(d.x + j(), d.y + j(), d.z + j());
      const c = this.cast(start, v, w.range, car), x = start.x + v.x * c.t, y = start.y + v.y * c.t, z = start.z + v.z * c.t;
      if (!w.pellets || i % 2 === 0) this.effects.shot(m.x, m.y, m.z, x, y, z);
      if (c.what === "muro" && this.onWall(x, y, z, v, w.damage)) continue;
      if (c.what === "muro" || c.what === "suelo") { this.effects.dust(x, y, z); if (i < 2) this.sound.impact("muro", { x, z }); }
      else if (c.what !== "nada") this.wound(c, w.damage, v, y, { x, y, z });
    }
  }

  /** Clava los dardos en el primero que encuentre: de una moto o una bici lo tira. */
  private tase(w: Weapon, m: Vec, start: Vec, d: Vec, own: Vehicle | null) {
    const c = this.cast(start, d, w.range, own), who = c.person ?? (c.driver && c.car!.spec.bike ? this.traffic.eject(c.car!) : null);
    this.effects.wire(m.x, m.y, m.z, start.x + d.x * c.t, start.y + d.y * c.t, start.z + d.z * c.t);
    if (!who) return;
    this.marked = 0; this.traffic.wound(who, w.damage, d.x, d.z); this.traffic.stun(who, w.stun!, true); this.onCrime("golpe", who);
  }

  private wound(c: Contact, damage: number, d: Vec, y: number, at: Vec) {
    this.marked = 0;
    if (c.person) {
      const p = c.person, head = p.low < 0.5 && y - p.y > 1.5 * p.look.tall;
      this.effects.dust(at.x, at.y, at.z, 0.09); this.sound.impact("cuerpo", at);
      this.traffic.wound(p, damage * (head ? 3 : 1), d.x * 2.2, d.z * 2.2); this.onCrime("herir", p);
      return;
    }
    const v = c.car ?? this.traffic.rouse(c.slot!);
    this.effects.sparks(at.x, at.y, at.z); this.sound.impact("chapa", at);
    if (c.driver) { this.onCrime("conductor"); this.traffic.killDriver(v, d.x * 2, d.z * 2); return; }
    this.traffic.alarm(v);
    this.hurt(v, damage / 750, at.x - v.x, at.z - v.z, 0.06);
  }

  /** Daña un vehículo y abolla el lado del golpe. */
  hurt(v: Vehicle, amount: number, dx: number, dz: number, dent: number) {
    if (v.wreck || v.spec.pedal) return;
    v.rattled = true;
    v.damage = Math.min(1, v.damage + amount / Math.max(0.5, v.spec.mass) ** 0.6);
    const f = (dx * v.fx + dz * v.fz) / v.spec.length, r = (-dx * v.fz + dz * v.fx) / v.spec.width, side = Math.abs(f) > Math.abs(r) ? (f > 0 ? 0 : 1) : r < 0 ? 2 : 3;
    v.dents[side] = Math.min(1, v.dents[side] + dent);
  }

  private strike({ damage, range, grip, stun }: Weapon, p: Player) {
    const fx = -Math.sin(p.heading), fz = -Math.cos(p.heading), front = (x: number, z: number, r: number) => { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); return d < range + r && dx * fx + dz * fz > d * 0.45; };
    const who = this.traffic.people.find((o) => !o.dead && Math.abs(o.y - p.y) < 1.5 && front(o.x, o.z, 0));
    if (who) { this.marked = 0; this.sound.thud(grip === "melee"); this.shake = Math.max(this.shake, 0.12); this.traffic.wound(who, damage * (this.blow === 2 ? 1.3 : 1), fx * 3.5, fz * 3.5); if (stun) this.traffic.stun(who, stun, false); this.onCrime("golpe", who); this.traffic.scare(p.x, p.z, 18); this.onMelee(who); return; }
    const c = this.cast({ x: p.x, y: p.y + 0.8, z: p.z }, { x: fx, y: 0, z: fz }, range);
    if (c.what !== "vehículo") return;
    const v = c.car ?? this.traffic.rouse(c.slot!);
    this.marked = 0; this.sound.crash(damage / 8); this.effects.sparks(p.x + fx * c.t, p.y + 0.8, p.z + fz * c.t, 3);
    this.traffic.alarm(v); this.hurt(v, damage / 1200, p.x - v.x, p.z - v.z, damage / 400);
  }

  private launch(rocket: boolean, at: Vec, d: Vec, speed: number, up = 0) {
    const mesh = new THREE.Mesh(this.models.get(rocket ? "cohete" : "granada")!.geometry, this.material);
    this.group.add(mesh);
    this.shells.push({ rocket, ...at, vx: d.x * speed, vy: d.y * speed + up, vz: d.z * speed, age: 0, mesh });
  }
  private toss(p: Player, { dir, yaw }: Sight) { this.launch(false, { x: p.x - Math.sin(yaw) * 0.3 + Math.cos(yaw) * 0.3, y: p.y + 1.7, z: p.z - Math.cos(yaw) * 0.3 - Math.sin(yaw) * 0.3 }, dir, 13, 4.2); }

  private fly(s: Projectile, dt: number) {
    const { walls, terrain } = this.world;
    s.age += dt;
    const v = Math.hypot(s.vx, s.vy, s.vz), end = () => { const { x, y, z } = s; s.age = 99; this.explode(x, y, z); };
    if (s.rocket) {
      const d = { x: s.vx / v, y: s.vy / v, z: s.vz / v }, c = this.cast(s, d, v * dt);
      s.x += d.x * c.t; s.y += d.y * c.t; s.z += d.z * c.t;
      if (c.what !== "nada" || s.age > 5) {
        // impacto directo: el vehículo revienta en el acto
        const hit = c.slot ? this.traffic.rouse(c.slot) : c.car;
        if (hit && !hit.spec.pedal && (hit.kind !== "blindado" || hit.open)) { hit.damage = 1; hit.burn = FUSE; }
        s.x -= d.x * 0.3; s.z -= d.z * 0.3; end();
      } else { this.effects.flame(s.x - d.x * 0.4, s.y - d.y * 0.4, s.z - d.z * 0.4, 0.14); this.effects.dust(s.x - d.x * 0.6, s.y, s.z - d.z * 0.6, 0.3); }
      return;
    }
    s.vy -= 13 * dt;
    if (walls.shot(s.x, s.y, s.z, s.x + s.vx * dt * 1.2, s.y, s.z + s.vz * dt * 1.2) < 1) {
      const n = walls.push({ x: s.x, z: s.z }, 0.6, s.y), into = n ? s.vx * n.nx + s.vz * n.nz : 0;
      if (n && into < 0) { s.vx = (s.vx - 2 * into * n.nx) * 0.45; s.vz = (s.vz - 2 * into * n.nz) * 0.45; this.sound.click(); }
      else { s.vx = s.vz = 0; }
    }
    s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
    // rebota en los vehículos y cae junto a ellos
    for (const c of this.traffic.cars) {
      const dx = s.x - c.x, dz = s.z - c.z, f = dx * c.fx + dz * c.fz, r = -dx * c.fz + dz * c.fx, a = c.spec.length / 2 - Math.abs(f), b = c.spec.width / 2 - Math.abs(r);
      if (a <= 0 || b <= 0 || s.y < c.y || s.y > c.y + (c.spec.tall ?? 1.45) * 0.95) continue;
      const nx = a < b ? c.fx * Math.sign(f) : -c.fz * Math.sign(r), nz = a < b ? c.fz * Math.sign(f) : c.fx * Math.sign(r), into = s.vx * nx + s.vz * nz, k = Math.min(a, b);
      s.x += nx * k; s.z += nz * k;
      if (into < 0) { s.vx = (s.vx - 1.2 * into * nx) * 0.35; s.vz = (s.vz - 1.2 * into * nz) * 0.35; this.sound.click(); }
    }
    const ground = terrain.height(s.x, s.z, s.y) + 0.05;
    if (s.y < ground) { s.y = ground; if (s.vy < -1.5) this.sound.click(); s.vy = s.vy < -1.5 ? -s.vy * 0.35 : 0; s.vx *= 1 - (s.vy ? 0.55 : 5 * dt); s.vz *= 1 - (s.vy ? 0.55 : 5 * dt); }
    if (s.age > 2.4) end();
  }

  /** Los vehículos sin vida arden unos segundos y explotan. */
  private burn(dt: number, car: Vehicle | null) {
    for (const v of [...this.traffic.cars]) {
      if (v.wreck) {
        if ((v.burn -= dt) > 0 && Math.random() < dt * 22) this.effects.flame(v.x, v.y + v.hop + 0.6, v.z, 0.55);
        continue;
      }
      if (v.damage < 1 || v.spec.pedal) continue;
      if (!v.burn && v !== car) this.traffic.flee(v);
      v.burn += dt;
      const o = v.spec.bike ? 0 : v.spec.length * 0.33;
      if (Math.random() < dt * (14 + v.burn * 8)) this.effects.flame(v.x + v.fx * o, v.y + 0.85, v.z + v.fz * o, 0.32 + v.burn * 0.05);
      if (v.burn < FUSE) continue;
      v.wreck = true; v.burn = 9 + Math.random() * 5; v.damage = 1;
      v.dents.forEach((_, i) => (v.dents[i] = Math.max(v.dents[i], 0.45 + Math.random() * 0.4)));
      v.vh = 6.5 / Math.sqrt(Math.max(1, v.spec.mass)); v.tumble = (Math.random() - 0.5) * 1.6;
      if (v === car) this.onEjected(); else this.traffic.killDriver(v, 0, 0, true);
      this.explode(v.x, v.y + 0.4, v.z, v);
    }
  }

  /** Onda expansiva: empuja, daña y puede encender otros vehículos. */
  explode(x: number, y: number, z: number, by?: Vehicle) {
    const { walls } = this.world, eye = this.listener, away = Math.hypot(x - eye.x, z - eye.z);
    this.effects.blast(x, y, z); this.sound.explosion(away); this.onNoise(x, z, 90); this.onCrime("explosión"); this.onBlast(x, y, z);
    this.shake = Math.max(this.shake, clamp(1.3 - away / 45, 0, 1));
    this.traffic.scare(x, z, 75);
    const covered = (tx: number, ty: number, tz: number) => { const d = Math.hypot(tx - x, tz - z); return d > 1.5 && walls.shot(x, y + 1, z, tx, ty + 1, tz) < 1 - 0.9 / d; };
    for (const s of this.traffic.parked.near(x, z, REACH + 1)) if (!this.traffic.parked.taken.has(s.id)) this.traffic.rouse(s);
    const forced: Vehicle[] = [];
    // las puertas de un blindado solo ceden si la explosión es justo detrás, o si revienta entero
    for (const v of this.traffic.cars) if (v.kind === "blindado" && !v.open) {
      const dx = x - v.x, dz = z - v.z, back = -(dx * v.fx + dz * v.fz) - v.spec.length / 2, side = Math.abs(-dx * v.fz + dz * v.fx);
      if (v === by || (back > -0.6 && back < 3 && side < 2 && Math.abs(y - v.y) < 3)) { v.open = true; v.dents[1] = 0.25; forced.push(v); }
    }
    for (const v of this.traffic.cars) {
      if (v === by || Math.abs(v.y - y) > 5) continue;
      const dx = v.x - x, dz = v.z - z, d = Math.hypot(dx, dz) || 0.1, k = 1 - Math.max(0, d - v.spec.width / 2) / REACH;
      if (k <= 0 || covered(v.x, v.y, v.z)) continue;
      const push = (k * 9) / Math.sqrt(Math.max(0.4, v.spec.mass)), nx = dx / d, nz = dz / d;
      v.vf += (nx * v.fx + nz * v.fz) * push; v.vl += (-nx * v.fz + nz * v.fx) * push; v.vh = Math.max(v.vh, push * 0.35); v.touched = true;
      this.hurt(v, k * 1.25, -dx, -dz, k * 0.7);
      // reacción en cadena, cada uno a su tiempo
      if (v.damage >= 1 && !v.burn && !v.wreck) { if (v !== this.own) this.traffic.flee(v); v.burn = FUSE - 0.4 - Math.random() * 1.6; }
    }
    for (const p of this.traffic.people) {
      const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz) || 0.1, k = 1 - d / REACH;
      if (k <= 0 || Math.abs(p.y - y) > 4 || covered(p.x, p.y, p.z)) continue;
      this.traffic.wound(p, k * 260, (dx / d) * k * 11, (dz / d) * k * 11, k * 7); this.onCrime("herir", p);
    }
    const p = this.player, dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz) || 0.1, k = 1 - d / REACH;
    if (!this.own && k > 0 && Math.abs(p.y - y) < 4 && !covered(p.x, p.y, p.z)) { p.hurt(k * 135, x, z); p.knock((dx / d) * k * 10, (dz / d) * k * 10, k * 6); }
    // los de dentro bajan cuando ya ha pasado la onda
    for (const v of forced) this.onBreach(v);
  }
  /** Un estruendo que levanta a los pájaros. */
  onNoise: (x: number, z: number, r: number) => void = () => {};
  /** Una bala da en una pared: verdadero si ahí hay algo que se rompe. */
  onWall: (x: number, y: number, z: number, d: Vec, damage: number) => boolean = () => false;
  onBlast: (x: number, y: number, z: number) => void = () => {};

  /** Disparo de un agente contra el jugador: falla más si se mueve deprisa o si va en coche. */
  hostile(p: Person, arm: Arm, ty: number) {
    const own = this.own, t = own ?? this.player, sin = Math.sin(p.a), cos = Math.cos(p.a), m = { x: p.x - sin * 0.75 + cos * 0.18, y: p.y + 1.42, z: p.z - cos * 0.75 - sin * 0.18 };
    const d = towards(m, { x: t.x, y: ty, z: t.z }), s = arm.spread + (own ? 0.012 : Math.min(0.05, this.player.speed * 0.007));
    if (arm.stun) this.sound.zap(p); else { this.sound.shot(arm.id, p); this.onNoise(p.x, p.z, 45); }
    for (let i = 0; i < (arm.pellets ?? 1); i++) {
      const j = () => (Math.random() + Math.random() - 1) * s, v = unit(d.x + j(), d.y + j(), d.z + j()), c = this.cast(m, v, arm.range * (arm.stun ? 1 : 2.2)), q = this.player;
      let far = c.t, hit = false;
      if (!own && !q.out) {
        const along = ((q.x - m.x) * v.x + (q.z - m.z) * v.z) / (v.x * v.x + v.z * v.z), h = m.y + v.y * along - q.y;
        hit = along > 0 && along < c.t && h > 0 && h < (q.low > 0.5 ? 0.5 : 1.85) && Math.hypot(m.x + v.x * along - q.x, m.z + v.z * along - q.z) < 0.32;
        if (hit) far = along;
      }
      const at = { x: m.x + v.x * far, y: m.y + v.y * far, z: m.z + v.z * far };
      if (arm.stun) {
        this.effects.wire(m.x, m.y, m.z, at.x, at.y, at.z);
        // en moto o en bici, la descarga lo tira al suelo
        if (own?.spec.bike && c.car === own) { this.onThrown(); hit = true; }
        if (hit) { q.hurt(arm.damage, p.x, p.z); q.stun(arm.stun, true); }
        return;
      }
      if (!arm.pellets || i % 2 === 0) this.effects.shot(m.x, m.y, m.z, at.x, at.y, at.z);
      if (hit) { this.effects.dust(at.x, at.y, at.z, 0.09); q.hurt(arm.damage, p.x, p.z); }
      else if (c.car) {
        this.effects.sparks(at.x, at.y, at.z, 3); this.sound.impact("chapa", at);
        if (c.car === own) { this.hurt(own, arm.damage / 420, at.x - own.x, at.z - own.z, 0.03); if (c.driver || Math.random() < 0.2) q.hurt(arm.damage, p.x, p.z); }
      } else if (c.what === "muro" || c.what === "suelo") { this.effects.dust(at.x, at.y, at.z); this.sound.impact("muro", at); }
    }
  }
  /** Quién oye y sufre las explosiones: lo fija el juego en cada paso. */
  player!: Player; own: Vehicle | null = null;
  private get listener() { return this.own ?? this.player; }

  /** Postura de los brazos del protagonista. */
  get hold(): Hold { return this.player.busted ? { grip: "bound", aim: 0, pitch: 0, kick: 0, swing: 0, reload: 0 } : { grip: WEAPONS[this.index].grip, aim: this.aim, pitch: this.pitch, kick: this.kick, swing: this.swing, reload: this.reloading > 0 ? clamp(1 - this.reloading / (WEAPONS[this.index].reload ?? 1), 0.001, 1) : 0, blow: this.blow }; }

  /** Pone el arma en la mano que se acaba de dibujar. */
  draw(humans: Humans, player: Player, visible: boolean) {
    const w = WEAPONS[this.index];
    for (const [id, m] of this.models) m.visible = visible && id === w.id && !(w.grip === "throw" && (this.cool > 0.05 && this.struck));
    const m = this.models.get(w.id);
    if (m?.visible) {
      m.position.copy(humans.hand);
      const lying = player.low, { pitch, yaw } = weaponTilt(w.grip, this.hold, humans.forearm);
      m.quaternion.setFromEuler(this.e.set(pitch * (1 - lying) - lying * 1.2, player.heading + yaw, 0));
    }
    for (const s of this.shells) { s.mesh.position.set(s.x, s.y, s.z); if (s.rocket) s.mesh.lookAt(s.x - s.vx, s.y - s.vy, s.z - s.vz); else s.mesh.rotation.set(s.age * 9 * (s.vy ? 1 : 0), 0, s.age * 5 * (s.vy ? 1 : 0)); }
    this.effects.draw();
  }
}

function unit(x: number, y: number, z: number): Vec { const l = Math.hypot(x, y, z) || 1; return { x: x / l, y: y / l, z: z / l }; }
const towards = (a: Vec, b: Vec) => unit(b.x - a.x, b.y - a.y, b.z - a.z);
