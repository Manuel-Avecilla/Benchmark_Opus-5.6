import { clamp, damp, random, wrap } from "../core/math";
import type { Street } from "../world/streets";
import { Surface } from "../world/data";
import type { World } from "../world/world";
import { Parked, type Slot } from "./parked";
import { Dogs } from "./dogs";
import { copLook, type Foe, guardLook } from "./foes";
import { cadence, flinch, glance, type Hold, type Humans, type Look, type Pose, randomLook, shock } from "./humans";
import { atKerb, LARGE, onRoad, PATROL, SPECS } from "./specs";
import { crash, type Vehicle, Vehicle as Car } from "./vehicle";

const CARS = 14, PEOPLE = 20, SEATED = 7, FAR = 230, WAKE = 16;
const SPEED: Record<string, number> = { motorway: 24, trunk: 20, primary: 15, secondary: 13, tertiary: 12, residential: 7.5, living_street: 5 };
const WIDE = /^(primary|secondary|tertiary)$/;
const NO_PARKING = /motorway|trunk|primary|secondary|tertiary|_link/;

export interface Driver { /** Solo las patrullas. */ cop?: ReturnType<typeof patrolState>; honk?: number; car: Vehicle; e: Street; dir: number; s: number; stuck: number; route: () => number; /** Segundos que le quedan de huida. */ fear: number }
export interface Person { hp: number; /** Segundos de descarga que le quedan. */ volt?: number; /** Segundos desde que cayó abatido. */ dead: number; vy: number; /** Huida: segundos que quedan y de dónde. */ fear: number; fx: number; fz: number; x: number; z: number; y: number; a: number; e: Street; dir: number; side: number; s: number; look: Look; phase: number; v: number; down: number; /** Velocidad y caída que se ven, suavizadas. */ go: number; low: number; vx: number; vz: number; /** Banco en el que está sentada. */ seat?: number; /** Semilla de su perro. */ dog?: number; /** Se enfrenta al jugador. */ foe?: Foe; /** Segundos parado mirando alrededor. */ pause?: number; /** Va hablando por teléfono. */ phone?: boolean; /** Ya no lleva dinero encima. */ broke?: boolean }
const CALL: Hold = { grip: "phone", aim: 0, pitch: 0, kick: 0, swing: 0, reload: 0 };

/** Vida en la calle: coches aparcados, tráfico y peatones, solo alrededor del jugador. */
export class Traffic {
  readonly cars: Vehicle[] = [];
  drivers: Driver[] = [];
  people: Person[] = [];
  private parkedEdges = new Map<number, Vehicle[]>();
  /** Coches de relleno, y los que ahora mismo son vehículos por estar cerca. */
  readonly parked: Parked;
  readonly dogs = new Dogs();
  private benches: { x: number; z: number; a: number }[] = [];
  private woken = new Map<number, Vehicle>();
  private rnd = random(Date.now());
  private timer = 0;
  playerY = 0;
  onHit: (force: number) => void = () => {};
  /** El jugador atropella a alguien; alguien se queja de un golpe; un conductor pita. */
  onRun: (p: Person) => void = () => {}; onPain: (p: Person) => void = () => {}; onHonk: (v: Vehicle) => void = () => {};
  /** Alguien acaba de morir. */
  onDeath: (p: Person) => void = () => {};
  /** Segundos hasta que puede aparecer otro blindado. */
  private truck = 25;
  /** Lo que hacen quienes se enfrentan al jugador y las patrullas en persecución: lo pone cada cual. */
  mind: (p: Person, dt: number) => void = () => {}; armed: (p: Person, h: Humans) => void = () => {}; foeHold: (p: Person) => Hold = () => CALL;
  chase: ((d: Driver, dt: number) => void) | null = null;
  /** Quien ve al jugador cerca lo mira. */
  watch: { x: number; z: number } | null = null;

  constructor(private world: World) { this.parked = new Parked(world.terrain); this.furnish(); }
  /** Toma del mapa los coches aparcados y los bancos. */
  furnish() { const { cars, things } = this.world.scene; this.parked.load(cars); this.benches = things.filter((t) => t.k === "banco"); }

  reset() { this.cars.length = this.drivers.length = this.people.length = 0; this.parkedEdges.clear(); for (const id of this.woken.keys()) this.parked.free(id); this.woken.clear(); this.timer = 0; this.truck = 25; }

  /** Quita al conductor de su coche y lo deja como peatón. */
  eject(car: Vehicle) {
    const i = this.drivers.findIndex((d) => d.car === car);
    if (i < 0) { if (car.corpse) this.killDriver(car, 0, 0, true); return null; }
    const d = this.drivers[i], look = car.driver ?? randomLook(1);
    this.drivers.splice(i, 1);
    car.driver = null;
    if (car.mate) { this.drop(car, car.mate, d, 1); car.mate = null; }
    return this.drop(car, look, d);
  }

  /** Deja a alguien en el suelo junto a la puerta. */
  drop(car: Vehicle, look: Look, at?: { e: Street; dir: number; s: number }, side = -1, back = 0) {
    const near = at ? null : this.world.streets.nearest(car.x, car.z, 200), out = car.spec.width / 2 + 0.6, e = at?.e ?? near?.e ?? this.world.streets.edges[0];
    const k = -side;
    return this.spawn({ x: car.x + car.fz * out * k - car.fx * back, z: car.z - car.fx * out * k - car.fz * back, y: car.y, a: car.heading, e, dir: at?.dir ?? 1, side: -1, s: at?.s ?? near?.s ?? 0, look, v: 1.3, down: 2.2, low: 0.4, vx: car.fz * 1.5 * k, vz: -car.fx * 1.5 * k });
  }

  spawn(p: Pick<Person, "x" | "y" | "z" | "a" | "e" | "dir" | "side" | "s" | "look" | "v"> & Partial<Person>) {
    const who: Person = { phase: 0, down: 0, go: 0, low: 0, vx: 0, vz: 0, vy: 0, hp: 100, dead: 0, fear: 0, fx: 0, fz: 0, ...p };
    this.people.push(who);
    return who;
  }

  /** Quien conducía muere: en un coche se queda en el asiento; de una moto o por una explosión, sale despedido. */
  killDriver(car: Vehicle, vx: number, vz: number, thrown = false) {
    const look = car.driver ?? car.corpse, i = this.drivers.findIndex((d) => d.car === car);
    if (i >= 0) this.drivers.splice(i, 1);
    car.driver = car.corpse = null;
    if (!look) return;
    if (!car.spec.bike && !thrown) { car.corpse = look; return; }
    const p = this.drop(car, look);
    this.wound(p, 999, vx + car.fx * car.vf * 0.6, vz + car.fz * car.vf * 0.6, car.wreck ? 5 : 1);
  }

  /** Abandona el vehículo a la carrera. */
  flee(car: Vehicle) {
    const p = car.driver && this.eject(car);
    if (p) { p.down = 0.7; p.fear = p.foe ? 0 : 10; p.fx = car.x; p.fz = car.z; }
  }

  wound(p: Person, damage: number, vx: number, vz: number, vy = 0) {
    if (p.dead) return;
    p.hp -= damage; p.seat = undefined; p.pause = 0; p.phone = false;
    flinch(p.look, 0.4 + damage / 60); this.onPain(p);
    p.fear = 10; p.fx = p.x - vx; p.fz = p.z - vz;
    if (p.hp <= 0) { p.dead = 0.01; this.onDeath(p); }
    if (p.dead || vy > 0.5 || damage > 40) { p.vx = vx; p.vz = vz; p.vy = vy; p.down = Math.max(p.down, 2.2); }
    else p.go *= 0.3;
  }

  /** Lo deja en el suelo un rato, vivo. */
  stun(p: Person, seconds: number, volts: boolean) { if (p.dead) return; p.down = Math.max(p.down, seconds); if (volts) { p.volt = seconds; shock(p.look, seconds); } }

  /** Quien oye disparos o explosiones corre en dirección contraria; quien conduce, acelera. */
  scare(x: number, z: number, r: number) {
    for (const p of this.people) if (!p.dead && Math.hypot(p.x - x, p.z - z) < r) { p.fear = 7 + this.rnd() * 5; p.fx = x; p.fz = z; }
    for (const d of this.drivers) if (Math.hypot(d.car.x - x, d.car.z - z) < r) d.fear = 8;
  }
  alarm(car: Vehicle) { const d = this.drivers.find((o) => o.car === car); if (d) d.fear = 12; }

  /** Convierte un coche de relleno en vehículo de verdad. */
  rouse(s: Slot) {
    const old = this.woken.get(s.id);
    if (old) return old;
    const v = new Car(s.kind, s.paint, s.x, s.z, s.a).shut();
    v.settle(this.world, 0);
    this.cars.push(v); this.woken.set(s.id, v); this.parked.take(s.id);
    return v;
  }

  private lane(d: Driver) {
    // con coches aparcados a la derecha, el carril se desplaza hacia el centro
    const parking = !NO_PARKING.test(d.e.c) && d.e.w >= 5.6 && !d.e.k ? 0.95 : 0;
    if (d.e.o) return d.e.l > 1 ? d.e.w / 4 : -parking;
    return d.dir > 0 ? Math.max(0.4, d.e.w / 4 - parking) : d.e.w / 4;
  }

  update(dt: number, px: number, pz: number, focus: Vehicle | null, look: { x: number; z: number }) {
    this.wake(px, pz, focus);
    if ((this.timer -= dt) <= 0) { this.timer = 0.4; this.populate(px, pz, focus, look); }
    for (const d of [...this.drivers]) if (d.cop && this.chase && !d.car.wreck) this.chase(d, dt); else this.drive(d, dt, px, pz, focus);
    // vehículos sin conductor que aún se mueven por un golpe
    for (const v of this.cars) if (!v.driver && v !== focus && (v.speed > 0.05 || v.touched || v.hop > 0)) { v.step(dt, { gas: 0, steer: 0, brake: true }, this.world); v.touched = false; }
    for (const v of this.cars) v.fly(dt);
    const active = this.cars.filter((v) => v.speed > 0.05 || v === focus);
    for (const a of active) for (const b of this.cars) if (a !== b) crash(a, b);
    for (const p of [...this.people]) this.walk(p, dt, focus);
  }

  /** Los coches de relleno a menos de WAKE metros pasan a ser vehículos; al alejarse, los que siguen en su plaza vuelven a ser decorado. */
  private wake(px: number, pz: number, focus: Vehicle | null) {
    for (const s of this.parked.near(px, pz, WAKE)) {
      if (this.woken.has(s.id) || this.cars.some((c) => Math.hypot(c.x - s.x, c.z - s.z) < 1.7)) continue;
      this.rouse(s);
    }
    for (const [id, v] of this.woken) {
      const s = this.parked.slot(id), d = Math.hypot(s.x - px, s.z - pz), i = this.cars.indexOf(v);
      if (d < WAKE + 8 || v === focus) continue;
      const still = i >= 0 && !v.damage && !v.broken && !v.boot && v.alarm <= 0 && Math.hypot(v.x - s.x, v.z - s.z) < 0.3;
      if (still) this.cars.splice(i, 1);
      if (still || (i < 0 && d > FAR)) { this.woken.delete(id); this.parked.free(id); }
    }
  }

  private populate(px: number, pz: number, focus: Vehicle | null, look: { x: number; z: number }) {
    const { streets } = this.world, gone = (x: number, z: number, r = FAR) => Math.hypot(x - px, z - pz) > r;
    const hidden = (x: number, z: number) => unseen(x - px, z - pz, look);
    this.drivers = this.drivers.filter((d) => {
      if (!gone(d.car.x, d.car.z) && (d.stuck < 12 || !hidden(d.car.x, d.car.z))) return true;
      this.cars.splice(this.cars.indexOf(d.car), 1);
      return false;
    });
    this.people = this.people.filter((p) => !gone(p.x, p.z, 130) && !(p.dead > 25 && (p.dead > 60 || hidden(p.x, p.z))));
    for (const [id, list] of this.parkedEdges) {
      const e = streets.edges[id], m = streets.at(e, e.len / 2);
      if (!gone(m.x, m.z, FAR + e.len / 2)) continue;
      for (const v of list) if (v !== focus && gone(v.x, v.z, 60)) { const i = this.cars.indexOf(v); if (i >= 0) this.cars.splice(i, 1); }
      this.parkedEdges.delete(id);
    }
    // vehículos abandonados lejos
    for (let i = this.cars.length - 1; i >= 0; i--) { const v = this.cars[i]; if (v !== focus && !v.driver && !v.kept && gone(v.x, v.z, FAR + 60)) this.cars.splice(i, 1); }

    const near = streets.near(px, pz, 150);
    for (const e of near) if (!this.parkedEdges.has(e.id)) this.park(e, px, pz);
    const roads = near.filter((e) => SPEED[e.c] && e.len > 12 && !e.x);
    if (!roads.length) return;
    const alive = this.people.filter((p) => !p.dead);
    if (!this.cars.some((c) => c.kind === "blindado")) this.truck -= 0.4;
    for (let k = 0; k < 4 && this.drivers.reduce((n, d) => n + Number(!d.cop), 0) < CARS; k++) {
      const weight = (e: Street) => (NO_PARKING.test(e.c) ? 1 : 0.35), e = roads[Math.floor(this.rnd() * roads.length)];
      if (this.rnd() > weight(e)) continue;
      const dir = e.o || this.rnd() < 0.5 ? 1 : -1, s = this.rnd() * e.len, p = streets.at(e, s);
      if (!hidden(p.x, p.z) || !streets.inside(p.x, p.z) || this.cars.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 10)) continue;
      const seed = Math.floor(this.rnd() * 1e6), armoured = this.truck <= 0 && WIDE.test(e.c), car = new Car(armoured ? "blindado" : onRoad(seed, WIDE.test(e.c)), seed, p.x, p.z, p.a + (dir > 0 ? 0 : Math.PI));
      const patrol = PATROL.has(car.kind);
      if (patrol && this.drivers.some((d) => d.cop)) continue;
      if (armoured) this.truck = 70;
      car.driver = patrol ? copLook(seed) : armoured ? guardLook(seed) : randomLook(seed); if (patrol) car.mate = copLook(seed + 1); if (armoured) car.mate = guardLook(seed + 1); car.parked = false; car.vf = SPEED[e.c] * 0.6;
      const d: Driver = { car, e, dir, s, stuck: 0, fear: 0, route: random(seed), cop: patrol ? patrolState() : undefined }, q = streets.at(e, s, dir * this.lane(d));
      car.x = q.x; car.z = q.z;
      // en un cruce a dos niveles, los pasos inferiores nacen abajo y el resto arriba
      car.y = e.u ? this.world.terrain.bare(q.x, q.z) : 999;
      car.settle(this.world, 0);
      this.cars.push(car); this.drivers.push(d);
    }
    this.sit(px, pz);
    for (let k = 0; k < 3 && alive.length < PEOPLE + SEATED; k++) {
      const e = roads[Math.floor(this.rnd() * roads.length)];
      if (/motorway|trunk|primary/.test(e.c) || alive.filter((p) => p.seat === undefined).length >= PEOPLE) continue;
      const side = this.rnd() < 0.5 ? 1 : -1, s = this.rnd() * e.len, p = streets.at(e, s, side * (e.w / 2 + 1.1));
      const d = Math.hypot(p.x - px, p.z - pz);
      if (d > 110 || (d < 25) || (d < 60 && !hidden(p.x, p.z)) || !streets.inside(p.x, p.z)) continue;
      this.spawn({ x: p.x, z: p.z, y: this.world.terrain.height(p.x, p.z), a: p.a, e, dir: this.rnd() < 0.5 ? 1 : -1, side, s, look: randomLook(Math.floor(this.rnd() * 1e6)), phase: this.rnd() * 6, v: this.rnd() < 0.1 ? 3.1 : 1 + this.rnd() * 0.7, dog: this.rnd() < 0.18 ? Math.floor(this.rnd() * 100) : undefined, phone: this.rnd() < 0.1 });
    }
  }

  /** Gente sentada en los bancos de los parques. */
  private sit(px: number, pz: number) {
    const seated = this.people.filter((p) => p.seat !== undefined);
    if (seated.length >= SEATED) return;
    const i = Math.floor(this.rnd() * this.benches.length), at = this.benches.findIndex((b, k) => k >= i && Math.hypot(b.x - px, b.z - pz) < 100), b = this.benches[at];
    if (!b || Math.hypot(b.x - px, b.z - pz) < 22 || seated.some((p) => p.seat === at)) return;
    const near = this.world.streets.nearest(b.x, b.z, 160);
    if (!near) return;
    const side = this.rnd() < 0.5 ? -0.4 : 0.4, x = b.x + Math.cos(b.a) * side, z = b.z - Math.sin(b.a) * side;
    this.spawn({ x, z, y: this.world.terrain.height(b.x, b.z), a: b.a, e: near.e, dir: 1, side: Math.sign(near.side) || 1, s: near.s, look: randomLook(Math.floor(this.rnd() * 1e6)), v: 1.3, seat: at });
  }

  /** Coches aparcados en línea. La semilla depende de la calle: al volver, siguen los mismos. */
  private park(e: Street, px: number, pz: number) {
    const list: Vehicle[] = [];
    this.parkedEdges.set(e.id, list);
    if (/motorway|trunk|_link/.test(e.c) || e.len < 20) return;
    const rnd = random(e.id * 31 + 7), { streets } = this.world;
    const put = (kind: string, seed: number, x: number, z: number, a: number, room: number, wall: number) => {
      if (!streets.inside(x, z) || Math.hypot(x - px, z - pz) < 3 || this.cars.length - this.woken.size > 80 || this.parked.near(x, z, 4.3).length || (!SPECS[kind].pedal && this.world.terrain.surface(x, z) !== Surface.Asphalt)) return;
      // si al salir de un cruce no cabe, se deja libre el hueco
      if (this.world.walls.push({ x, z }, wall, this.world.terrain.bare(x, z)) || this.cars.some((c) => Math.hypot(c.x - x, c.z - z) < room)) return;
      const v = new Car(kind, seed, x, z, a).shut();
      v.settle(this.world, 0);
      list.push(v); this.cars.push(v);
    };
    // alguna bicicleta o patinete en la acera
    if (rnd() < 0.45) { const p = streets.at(e, e.len * (0.25 + rnd() * 0.5), e.w / 2 + 1.05); put(rnd() < 0.72 ? "bicicleta" : "patinete", Math.floor(rnd() * 1e6), p.x, p.z, p.a + 0.12, 1.6, 0.4); }
    if (NO_PARKING.test(e.c) || e.c === "service" || e.w < 5.6 || e.k) return;
    for (let s = 9; s < e.len - 9; s += 5.6) {
      if (rnd() > 0.42) continue;
      const seed = Math.floor(rnd() * 1e6), kind = atKerb(seed), p = streets.at(e, s, e.w / 2 - 1);
      put(kind, seed, p.x, p.z, p.a + (rnd() - 0.5) * 0.05, 4.6, 1);
    }
  }

  private drive(d: Driver, dt: number, px: number, pz: number, focus: Vehicle | null) {
    const { streets } = this.world, car = d.car;
    // avance sobre la calle según la proyección real del coche
    d.s += Math.max(0, car.vf) * dt * d.dir;
    if (d.dir > 0 ? d.s >= d.e.len : d.s <= 0) this.turn(d);
    const ahead = 4.5 + car.vf * 0.35;
    let s = d.s + d.dir * ahead;
    let t = streets.at(d.e, clamp(s, 0, d.e.len), d.dir * this.lane(d));
    const over = d.dir > 0 ? s - d.e.len : -s;
    if (over > 0) { t = { ...t, x: t.x + -Math.sin(t.a) * d.dir * over, z: t.z + -Math.cos(t.a) * d.dir * over }; }
    const want = Math.atan2(-(t.x - car.x), -(t.z - car.z)), err = wrap(want - car.heading);
    let speed = (SPEED[d.e.c] ?? 6) * (1 - Math.min(0.65, Math.abs(err) * 0.9));
    if (over > -14 && d.e.len > 20) speed = Math.min(speed, 7.5);
    if ((d.fear -= dt) > 0) speed *= 1.6;
    // obstáculos delante: vehículos, peatones y el jugador
    const see = 5 + car.vf * 1.1;
    const block = (x: number, z: number, y: number, r: number) => {
      if (Math.abs(y - car.y) > 2) return;
      const dx = x - car.x, dz = z - car.z, f = dx * car.fx + dz * car.fz, side = Math.abs(dx * -car.fz + dz * car.fx);
      if (f > 0.5 && f < see + r && side < car.radius + r * 0.55) speed = Math.min(speed, Math.max(0, (f - r - car.spec.length / 2 - 1.2) * 1.3));
    };
    for (const o of this.cars) if (o !== car && (!o.parked || o === focus)) block(o.x, o.z, o.y, o.spec.length / 2 * 0.8);
    for (const p of this.people) if (p.down <= 0) block(p.x, p.z, p.y, 0.5);
    if (!focus) block(px, pz, this.playerY, 0.5);
    // si el jugador le corta el paso, se impacienta y pita
    if (car.speed < 0.6 && speed < 1 && !car.spec.pedal && Math.hypot(px - car.x, pz - car.z) < 11 && (d.honk = (d.honk ?? 1.2) - dt) < 0) { d.honk = 2.5 + this.rnd() * 4; this.onHonk(car); }
    d.stuck = car.speed < 0.5 ? d.stuck + dt : Math.max(0, d.stuck - dt * 2);
    const diff = speed - car.vf;
    car.step(dt, { gas: diff > 0.3 ? clamp(diff * 0.4, 0.2, 0.9) : diff < -1.2 && car.vf > 0.6 ? clamp(diff * 0.25, -1, 0) : 0, steer: clamp(-err * 2.4, -1, 1), brake: speed < 0.2 && car.vf < 2 }, this.world);
  }

  private turn(d: Driver) {
    const { streets } = this.world, node = d.dir > 0 ? d.e.b : d.e.a;
    const options = streets.out[node].map((id) => streets.edges[id]).filter((e) => e !== d.e && SPEED[e.c] && !e.x).filter((e) => { const m = streets.at(e, e.len / 2); return streets.inside(m.x, m.z); });
    if (!options.length) {
      // calle sin salida: media vuelta, o se retira si es de sentido único
      if (d.e.o) d.stuck = 99; else { d.dir = -d.dir; d.s = clamp(d.s, 0, d.e.len); }
      return;
    }
    // se prefiere seguir recto y no abandonar las avenidas
    const h = d.car.heading, scored = options.map((e) => {
      const dir = e.a === node ? 1 : -1, a = streets.at(e, dir > 0 ? 1 : e.len - 1).a + (dir > 0 ? 0 : Math.PI);
      // los grandes no se meten por las calles estrechas si hay otra salida
      if (LARGE.has(d.car.kind) && !WIDE.test(e.c)) return { e, dir, w: 0.001 };
      return { e, dir, w: 0.15 + Math.max(0, Math.cos(wrap(a - h))) + (SPEED[e.c] >= SPEED[d.e.c] ? 0.4 : 0) };
    });
    let r = d.route() * scored.reduce((a, o) => a + o.w, 0);
    const pick = scored.find((o) => (r -= o.w) <= 0) ?? scored[0];
    d.e = pick.e; d.dir = pick.dir; d.s = pick.dir > 0 ? 0 : pick.e.len;
  }

  /** Vehículos que se echan encima: cierto si lo atropellan; si puede apartarse, hacia dónde. */
  private dodge(p: Person, focus: Vehicle | null): true | { x: number; z: number } | null {
    let way: { x: number; z: number } | null = null;
    for (const c of this.cars) {
      if (c.speed < 2 || Math.abs(c.y - p.y) > 2) continue;
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz);
      if (d > 14) continue;
      const f = dx * c.fx + dz * c.fz, side = dx * -c.fz + dz * c.fx;
      if (Math.abs(f) < c.spec.length / 2 + 0.3 && Math.abs(side) < c.radius + 0.3 && c.speed > 3) {
        // a partir de unos 45 km/h el atropello es mortal
        this.wound(p, c.speed * 8, c.fx * c.vf * 0.7, c.fz * c.vf * 0.7, c.speed * 0.18); p.down = 3.5 + this.rnd() * 2; c.vf *= 0.93;
        if (c === focus) { this.onHit(c.speed); this.onRun(p); }
        return true;
      }
      // se aparta si el coche viene hacia él
      if (f > 0 && f < 3 + c.speed && Math.abs(side) < 2.2) { const k = Math.sign(side) || 1; way = { x: -c.fz * k * 4, z: c.fx * k * 4 }; }
    }
    return way;
  }

  private walk(p: Person, dt: number, focus: Vehicle | null) {
    const { streets, terrain, walls } = this.world;
    if (p.dead) p.dead += dt;
    if (p.down > 0 || p.dead) {
      if (!p.dead) p.down -= dt; else p.down = 1;
      p.go = 0;
      // cae deprisa y se levanta al final
      p.low = damp(p.low, p.down > 0.6 ? 1 : 0, p.down > 0.6 ? 11 : 5, dt);
      p.x += p.vx * dt; p.z += p.vz * dt;
      walls.push(p, 0.3, p.y);
      const ground = terrain.height(p.x, p.z, p.y);
      p.vy -= 13 * dt; p.y += p.vy * dt;
      if (p.y <= ground) { p.y = ground; p.vy = 0; p.vx *= 1 - 3 * dt; p.vz *= 1 - 3 * dt; }
      return;
    }
    if (p.foe) { if (!this.dodge(p, focus)) this.mind(p, dt); return; }
    if (p.seat !== undefined) {
      // se levanta de un salto si se le echa encima un vehículo
      if (p.fear <= 0 && !this.cars.some((c) => c.speed > 2 && Math.hypot(c.x - p.x, c.z - p.z) < 7)) return;
      p.seat = undefined;
    }
    let tx = 0, tz = 0, v = p.v;
    p.low = damp(p.low, 0, 5, dt);
    // a ratos se para a mirar alrededor; el perro también quiere oler
    if (p.pause && p.fear <= 0) { p.pause = Math.max(0, p.pause - dt); v = 0; } else if (this.rnd() < dt * (p.dog === undefined ? 0.012 : 0.04)) p.pause = 2 + this.rnd() * 4;
    p.s += p.dir * v * dt;
    if (p.s < 0 || p.s > p.e.len) {
      const node = p.s < 0 ? p.e.a : p.e.b, next = this.world.streets.edges.length ? streets.near(p.x, p.z, 12).filter((e) => (e.a === node || e.b === node) && e !== p.e && !/motorway|trunk|primary/.test(e.c)) : [];
      if (next.length) { const e = next[Math.floor(this.rnd() * next.length)]; p.e = e; p.dir = e.a === node ? 1 : -1; p.s = p.dir > 0 ? 0 : e.len; p.side = p.dir * (this.rnd() < 0.5 ? 1 : -1); }
      else p.dir = -p.dir;
    }
    const step = clamp(p.s + p.dir * 1.5, 0, p.e.len);
    let goal = streets.at(p.e, step, p.side * (p.e.w / 2 + 1.1));
    // con coches en batería, la acera queda por detrás de ellos
    if (this.parked.near(goal.x, goal.z, 2.9).length) goal = streets.at(p.e, step, p.side * (p.e.w / 2 + 5.9));
    tx = goal.x - p.x; tz = goal.z - p.z;
    if ((p.fear -= dt) > 0) {
      // huye en línea recta y, si topa con algo, se escurre hacia un lado
      const ax = p.x - p.fx, az = p.z - p.fz, l = Math.hypot(ax, az) || 1, k = p.side * 0.5; tx = (ax / l) * 4 - (az / l) * k; tz = (az / l) * 4 + (ax / l) * k; v = 5.4 * Math.min(1.1, p.look.tall);
      if (walls.push({ x: p.x + (tx / 4) * 0.5, z: p.z + (tz / 4) * 0.5 }, 0.3, p.y)) { p.fx = p.x + tz; p.fz = p.z - tx; }
      if (p.fear <= 0.1) { const n = streets.nearest(p.x, p.z, 200); if (n) { p.e = n.e; p.s = n.s; p.side = Math.sign(n.side) || 1; } }
    }
    const jump = this.dodge(p, focus);
    if (jump === true) return;
    if (jump) { tx = jump.x; tz = jump.z; v = 5.2; }
    const l = Math.hypot(tx, tz) || 1, hurry = v > 4;
    if (v) p.a += wrap(Math.atan2(-tx, -tz) - p.a) * (1 - Math.exp(-(hurry ? 10 : 4.5) * dt));
    p.go = damp(p.go, l > 0.3 ? v : 0, hurry ? 7 : 3.6, dt);
    p.x += (tx / l) * p.go * dt; p.z += (tz / l) * p.go * dt;
    walls.push(p, 0.3, p.y);
    p.y = terrain.height(p.x, p.z, p.y);
    p.phase += p.go * dt * cadence(p.go);
  }

  drawPeople(h: Humans) {
    this.dogs.begin();
    for (const p of this.people) {
      const pose: Pose = p.low > 0.05 ? "fall" : p.seat !== undefined ? "sit" : "walk";
      if (this.watch && !p.dead && Math.hypot(p.x - this.watch.x, p.z - this.watch.z) < 5) glance(p.look, Math.atan2(-(this.watch.x - p.x), -(this.watch.z - p.z)) - p.a);
      h.draw(p.x, p.y, p.z, p.a, p.look, pose, p.phase, pose === "fall" ? p.low : p.go, 0, pose === "fall" ? undefined : p.foe ? this.foeHold(p) : p.phone && p.fear <= 0 && p.seat === undefined ? CALL : undefined);
      if (p.foe && pose !== "fall") this.armed(p, h);
      if (p.dog === undefined || p.low > 0.05) continue;
      const c = Math.cos(p.a), s = Math.sin(p.a), x = p.x + c * 0.6 - s * 0.5, z = p.z - s * 0.6 - c * 0.5;
      this.dogs.draw(x, this.world.terrain.height(x, z, p.y), z, p.a, p.phase, p.dog, p.go);
    }
    this.dogs.end();
  }
  get counts() { return { cars: this.cars.length, drivers: this.drivers.length, people: this.people.length }; }
}

/** Patrulla: marcha atrás, atasco e intentos, si lo ve y si puede ir derecha, y esperas. */
export const patrolState = () => ({ back: 0, jam: 0, tries: 0, see: false, eyes: false, direct: false, check: 0, halt: 0, wait: 0 });
/** Fuera de la vista del jugador, dado lo que lo separa de él y hacia dónde mira. */
export function unseen(dx: number, dz: number, look: { x: number; z: number }) { const d = Math.hypot(dx, dz); return d > 120 || (d > 45 && (dx * look.x + dz * look.z) / d < 0.2); }
