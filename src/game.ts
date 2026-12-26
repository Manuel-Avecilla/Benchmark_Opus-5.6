import * as THREE from "three";
import { HERO, Player } from "./actors/player";
import { Birds, type Threat } from "./actors/birds";
import { Combat, type Sight } from "./actors/combat";
import { Courier } from "./actors/courier";
import { Effects } from "./actors/effects";
import { Foes } from "./actors/foes";
import { glance, Humans } from "./actors/humans";
import { Cashpoints } from "./actors/cashpoints";
import { Heist } from "./actors/heist";
import { Locks } from "./actors/locks";
import { type Food, Meal } from "./actors/meal";
import { Loot } from "./actors/loot";
import { Police } from "./actors/police";
import { Smoke } from "./actors/smoke";
import { type Person, Traffic } from "./actors/traffic";
import type { Vehicle } from "./actors/vehicle";
import { VehicleRenderer } from "./actors/fleet";
import { Sound } from "./core/audio";
import { Blend } from "./core/blend";
import { Input } from "./core/input";
import { clamp, damp, springAngle, lerp, wrap } from "./core/math";
import { euros, Hud } from "./ui/hud";
import { Gps } from "./ui/gps";
import { Lens, RANGES } from "./ui/lens";
import { MapView, type Pin } from "./ui/map";
import { arms, carta, type Good, type Menu, Shop } from "./ui/shop";
import { Wheel } from "./ui/wheel";
import { Interiors } from "./world/interiors";
import { toLocal, toWorld, venueAt, type Venue, VENUES } from "./world/venues";
import { Dealers } from "./world/dealers";
import { NightLights } from "./world/lights";
import { Surface } from "./world/data";
import { NIGHT, Daylight } from "./world/daylight";
import { VIEW, World } from "./world/world";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const STEP = 1 / 60;
/** Lo que se ve moverse entre dos pasos de la física. */
const ON_FOOT = ["x", "z", "y", "heading", "phase"], WALKER = ["x", "z", "y", "a", "phase"], CAR = ["x", "z", "y", "heading", "pitch", "roll", "lean", "spin", "crank", "hop"];
/** Segundos reales tras caer hasta que aparece el rótulo, y hasta que vuelve a la calle. */
const TITLE = 1.1, BACK = 5;
/** Punto de policía de Montequinto según OpenStreetMap, junto al centro de reciclaje: ahí sale quien ha sido detenido. */
const STATION = { x: -472, z: -975 };

/** Con rumbo, el sitio exacto; sin él, la acera de la calle más próxima. */
export interface Start { x: number; z: number; a?: number }
/** Delitos de guante blanco: robar, forzar y romper para llevarse algo. */
const SLY = new Set(["robo", "hurto", "forzar", "alarma", "asalto", "atraco", "banco", "cajero"]);

export class Game {
  readonly player = new Player();
  readonly traffic: Traffic;
  readonly map: MapView;
  readonly gps: Gps;
  readonly courier: Courier;
  readonly heist: Heist;
  readonly cashpoints: Cashpoints;
  car: Vehicle | null = null;
  running = false;
  /** El modo desarrollador, cuando está abierto: lleva él la cámara. */
  editor: { update(dt: number): void } | null = null;
  /** Menú con vuelo sobre el barrio. */
  private tour = 0; private unseen = 0;
  private yaw = 0; private pitch = 0.28; private idle = 9; private dist = 5;
  /** Movimiento reciente del ratón, en píxeles, y segundos que el coche lleva marcha atrás. */
  private nudge = 0; private backing = 0;
  /** Velocidad de giro de la cámara al volver a la espalda. */
  private swing = 0;
  /** Rumbo al que se refieren las teclas a pie, y las que había pisadas al fijarlo. */
  private course = 0; private keys = "";
  private acc = 0; private scale = 1; private frame = 16; private foot = 0;
  private readonly hudView = new Hud();
  private renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.25, VIEW * 1.5);
  readonly light = new Daylight(VIEW);
  private lights = new NightLights();
  private humans = new Humans();
  private vehicles = new VehicleRenderer();
  private smoke = new Smoke();
  readonly sound = new Sound();
  readonly focus = new THREE.Vector3();
  readonly combat: Combat;
  private readonly effects: Effects;
  private readonly wheel = new Wheel();
  readonly foes: Foes;
  readonly police: Police;
  readonly birds: Birds;
  readonly loot: Loot;
  readonly locks: Locks;
  readonly dealers: Dealers;
  readonly shop: Shop;
  readonly interiors: Interiors;
  readonly meal = new Meal();
  /** Local en el que está el jugador. */
  indoors: Venue | null = null;
  private clock = 0;
  private blend = new Blend();
  /** Segundos reales desde que cae abatido. */
  private over = 0;
  readonly lens = new Lens();
  /** Cercanía elegida: posición en `RANGES`. */
  private range = 1;
  /** Cámara al hombro, de 0 a 1. */
  private shoulder = 0;
  private sight = { dir: new THREE.Vector3(), to: new THREE.Vector3() };

  constructor(readonly world: World, canvas: HTMLCanvasElement, readonly input = new Input(canvas)) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.fog = this.light.fog;
    // terreno que prolonga el paisaje más allá de los datos
    const far = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000).rotateX(-Math.PI / 2).translate(0, 8, 0), new THREE.MeshLambertMaterial({ color: 0xb59f74 }));
    this.scene.add(world.group, this.humans.group, this.vehicles.group, this.smoke.mesh, this.light.group, this.lights.group, this.lens.blur, far);
    this.gps = new Gps(world.streets);
    this.gps.onArrive = () => this.sound.chime();
    this.map = new MapView(world, $("radar"), $("map"), this.gps);
    world.onBuildings = (r) => this.map.addBuildings(r);
    world.onReshape = (old, now) => this.map.swap(old, now);
    this.traffic = new Traffic(world);
    this.scene.add(this.traffic.parked.group, this.traffic.dogs.group);
    this.effects = new Effects(world.terrain, this.smoke);
    this.combat = new Combat(world, this.traffic, this.effects, this.sound);
    this.combat.player = this.player;
    this.combat.onEjected = () => this.blownOut();
    this.foes = new Foes(world, this.traffic, this.combat, this.sound, this.player);
    this.police = new Police(world, this.traffic, this.combat, this.foes);
    this.birds = new Birds(world, this.sound);
    this.loot = new Loot(world, this.traffic, this.foes, this.player, this.sound);
    this.locks = new Locks(world, this.traffic, this.player, this.loot, this.effects, this.sound);
    this.dealers = new Dealers(world);
    this.shop = new Shop(this.loot);
    this.interiors = new Interiors(world.walls);
    this.courier = new Courier(world, this.traffic, this.interiors, this.loot, this.gps, this.sound);
    this.heist = new Heist(this.interiors, this.loot, this.police, this.sound);
    this.cashpoints = new Cashpoints(this.loot, this.police, this.sound, this.effects);
    this.wire();
    this.scene.add(this.effects.group, this.combat.group, this.foes.group, this.police.group, this.birds.group, this.loot.group, this.locks.group, this.dealers.group, this.interiors.group, this.meal.group, this.courier.group, this.cashpoints.group);
    addEventListener("resize", () => this.resize());
    this.resize();
  }

  /** El mapa ha cambiado bajo sus pies: tráfico, policía, ruta y plano parten de cero. */
  private remap() { this.map.stale = true; this.car = null; this.traffic.reset(); this.traffic.furnish(); this.police.learn(); this.gps.clear(); }

  /** Quién se entera de qué. */
  private wire() {
    this.world.onEdit = () => this.remap();
    const { traffic, combat, foes, police, sound, player, loot, locks } = this;
    this.meal.onBite = (drink) => sound.bite(drink);
    locks.onOpen = (v) => this.board(v); locks.onCrime = (what) => police.crime(what);
    traffic.onHit = (f) => sound.crash(f);
    traffic.onRun = (p) => police.crime("atropello", p);
    traffic.onPain = (p) => sound.grunt(p.look.tall < 0.96 ? 0.8 : 0.1, p);
    traffic.onHonk = (v) => sound.honk(v.kind, v);
    combat.onCrime = (what, who) => police.crime(what, who);
    combat.onMelee = (p) => foes.provoke(p);
    this.heist.onRob = (v) => { this.courier.fired(v); };
    this.cashpoints.onBurst = (c) => { if (c.inside) this.heist.breach(c.v); };
    combat.onWall = (x, y, z, d, damage) => this.cashpoints.hit(x, y, z, d, damage); combat.onBlast = (x, y, z) => { this.cashpoints.blast(x, y, z); this.lens.blast(Math.hypot(x - this.where.x, z - this.where.z)); };
    police.onCrime = (what) => { if (SLY.has(what)) this.lens.crime(); };
    combat.onNoise = (x, z, r) => { if (this.indoors) this.heist.shot(); this.birds.scare(x, z, r); traffic.scare(x, z, r); };
    foes.onDrag = () => this.dragOut(); foes.onArrest = (by) => this.taken(by);
    combat.onBreach = (v) => { loot.breach(v); police.crime("asalto"); };
    loot.onGain = (n) => this.hudView.earned(n);
    // robar a la vista de un agente ya es delito; si la víctima se da cuenta, además lo denuncia
    loot.onLift = (p, noticed) => { police.crime(noticed ? "robo" : "hurto", p); if (!noticed) return; sound.grunt(0.8, p); foes.provoke(p); if (!p.foe) { p.fear = 9; p.fx = player.x; p.fz = player.z; } };
    combat.onThrown = () => { if (this.car) this.leave(this.car); };
    player.onStun = () => { combat.shake = Math.max(combat.shake, 0.6); this.wheel.hide(); };
    player.onHurt = (n) => { this.hudView.hurt(n); combat.shake = Math.max(combat.shake, Math.min(0.5, n / 30)); sound.grunt(0.15); if (player.dead) this.fallen(); };
  }

  resize() {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5) * this.scale);
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }

  /** Pone al jugador en la calle. Partida nueva: sin armas y sin dinero. */
  begin(s: Start, fresh = false) {
    this.map.refresh();
    if (fresh) { this.combat.disarm(); this.loot.money = 0; this.locks.pick = false; }
    let p = { x: s.x, z: s.z, a: s.a ?? 0 };
    if (s.a === undefined) {
      const n = this.world.streets.nearest(s.x, s.z, 600, (e) => !/motorway|trunk|primary/.test(e.c));
      if (n) p = this.world.streets.at(n.e, n.s, (n.side >= 0 ? 1 : -1) * (n.e.w / 2 + 1.1));
    }
    this.car = null; this.indoors = null; this.meal.stop(); this.courier.reset(); this.heist.reset(fresh); this.cashpoints.reset(fresh);
    this.traffic.reset(); this.combat.reset(); this.foes.reset(); this.police.reset(); this.birds.reset(); this.blend.begin(); this.wheel.hide(); this.shop.hide(); this.loot.reset(); this.locks.reset();
    this.player.heal(); this.over = 0;
    this.player.place(p.x, p.z, p.a, this.world);
    this.yaw = p.a; this.pitch = 0.22; this.idle = 9; this.swing = this.nudge = 0; this.keys = ""; this.hudView.reset(); this.lens.reset();
    this.sound.start();
    this.resume();
  }

  /** Vacía la calle y deja el juego parado. */
  halt() { this.running = false; this.car = this.indoors = null; this.gps.clear(); this.traffic.reset(); this.foes.reset(); this.police.reset(); this.birds.reset(); this.loot.reset(); this.sound.silence(); void this.sound.ambient(false); }
  pause() { this.running = false; this.wheel.hide(); this.shop.hide(); this.sound.silence(); void this.sound.ambient(true); }
  resume() { this.running = true; void this.sound.ambient(false); }
  get where() { return this.car ?? this.player; }

  /** Avanza y dibuja un fotograma. Tapado por la intro dibuja poco: lo justo para tener todo ya en la gráfica. */
  tick(dt: number, covered = false) {
    if (covered && (this.unseen += dt) < 0.7) return;
    this.unseen = 0;
    const w = this.where, real = dt;
    if (this.running) {
      this.world.prefer(w.x, w.z);
      // comprando, el tiempo se para; con la rueda abierta va a cámara lenta
      if (this.shop.open) { this.shop.update(this.input); this.input.endFrame(); dt = 0; }
      this.arm();
      if (this.wheel.open) dt *= 0.2; else this.look();
      if (this.player.out) dt *= this.farewell(real);
      this.acc = Math.min(this.acc + dt, 0.1);
      const jump = this.input.tapped("Space"), tap = !this.wheel.open && this.input.tapped("Mouse0");
      if (this.input.tapped("KeyF")) this.useDoor();
      if (this.input.tapped("KeyE") && !(!this.car && !this.player.out && this.courier.deliver(this.player))) { const menu = this.counter(); if (menu) this.shop.show(menu); }
      if (this.input.tapped("KeyC")) { this.range = (this.range + 1) % RANGES.length; this.hudView.say(RANGES[this.range].name); }
      if (this.input.tapped("KeyI")) $("fps").hidden = !$("fps").hidden;
      if (this.input.tapped("KeyT")) this.light.set(Math.floor(this.light.hour) + 1);
      this.light.advance(dt);
      // pasos fijos: la física no depende de los FPS
      for (let first = true; this.acc >= STEP; this.acc -= STEP, first = false) { if (this.acc < STEP * 2) this.remember(); this.step(STEP, jump && first, tap && first); }
      this.blend.apply(this.acc / STEP);
      const { player: p, car: c, heist } = this;
      this.lens.update(dt, { speed: c && !p.out ? Math.abs(c.vf) : 0, volts: p.stunned && p.volts, tired: p.winded && !p.out, guilty: !!this.locks.job || this.loot.lift > 0 || (!!heist.scene && !p.out) });
      this.follow(dt);
      this.noises(dt);
      this.hud(dt);
    } else if (this.editor) this.editor.update(dt);
    else if (this.tour >= 0) {
      this.tour += dt * 0.03;
      this.camera.position.set(-150 + Math.sin(this.tour) * 420, 190, 0 + Math.cos(this.tour) * 420);
      this.camera.lookAt(-150, 30, 0);
      this.focus.set(-150, 40, 0);
    }
    // antes de dibujar: cambiar la resolución borra el lienzo
    if (!covered) this.adapt(real);
    this.draw(this.running ? dt : 0);
    if (this.running) this.blend.restore();
    this.input.endFrame();
  }

  /** Anota cómo está todo antes del último paso, para dibujar entre él y el siguiente. */
  private remember() {
    const b = this.blend;
    b.begin(); b.save(this.player, ON_FOOT);
    for (const c of this.traffic.cars) if (c.speed > 0.02 || c.hop > 0) b.save(c, CAR);
    for (const p of this.traffic.people) b.save(p, WALKER);
  }

  /** Lo que se puede comprar desde donde está. Con la policía detrás, en los locales no atienden. */
  private counter(): Menu | null {
    const p = this.player;
    if (this.car || p.out) return null;
    if (this.dealers.near(p.x, p.z)) return arms(this.combat, this.locks);
    const v = this.interiors.serving(p.x, p.z);
    if (!v || this.police.stars) return null;
    const menu = carta(v.id, v.name, (f) => this.eat(f)), extra = this.work(v);
    return extra ? { ...menu, goods: [...menu.goods, extra] } : menu;
  }
  /** Lo que ofrece un local a quien quiera repartir para él. */
  private work(v: Venue): Good | null {
    const c = this.courier, base = { id: "reparto", price: 0 };
    if (c.job) return c.job.v === v ? { ...base, name: "Dejar el reparto", note: "Sin cobrar", tag: "", take: () => { c.quit(); this.shop.hide(); } } : null;
    const offer = c.hires(v) ? c.offer(v) : null;
    return offer && { ...base, name: "Repartir a domicilio", note: `${offer.stops.length} entregas. Cobras al devolver la moto`, tag: `Ganas ${euros(offer.pay)}`, take: () => { c.start(v, this.player); this.shop.hide(); } };
  }
  private eat(f: Food) { this.player.eat(f); this.meal.start(f.id); this.shop.hide(); }
  /** Dentro de un local, sin que lo busquen, no se sacan las armas. */
  private get polite() { return (!!this.indoors && !this.police.stars && !this.heist.scene && !(this.input.held("Mouse2") && this.combat.gun)) || this.meal.eating; }
  private get carrying() { return this.courier.carrying(this.player, !this.car && !this.combat.index && !this.combat.busy && !this.player.out && !this.polite); }

  /** Abatido: el arma cae y todo va más despacio. */
  private fallen() {
    const c = this.car;
    this.over = 0; this.wheel.hide(); this.sound.silence(); this.sound.defeat();
    if (c) { c.corpse = c.driver; c.driver = null; }
  }
  /** Un agente lo esposa por la espalda. */
  private taken(by: Person) {
    const p = this.player;
    this.over = 0; this.wheel.hide(); this.sound.silence(); this.sound.cuffs();
    p.arrest(Math.atan2(-(p.x - by.x), -(p.z - by.z)));
  }
  /** Rótulo de eliminado o detenido, y vuelta a la calle desde el centro de salud más cercano o la policía. Devuelve la velocidad del tiempo. */
  private farewell(real: number) {
    this.over += real;
    const held = this.player.busted > 0;
    if (this.over > TITLE) this.hudView.over(held ? "Detenido" : "Eliminado");
    if (this.over < BACK) return held ? 0.8 : 0.35;
    if (held) { this.begin(STATION); return 1; }
    const { x, z } = this.player, care = this.world.info.signs.filter((s) => /^Centro (de Salud|Médico) (- |Al |Los )/.test(s.n)).map((s) => ({ x: s.x / 10, z: s.z / 10 }));
    const near = care.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
    this.begin(near ?? { x, z });
    return 1;
  }

  /** Un agente abre la puerta y lo echa al suelo. */
  private dragOut() {
    const c = this.car;
    if (!c || this.player.out) return;
    this.leave(c); this.player.hurt(6, c.x, c.z); this.player.down = 1.1;
  }

  private look() {
    const { dx, dy } = this.input;
    // el pulso de la mano no cuenta: si no, la cámara dejaría de seguir al coche en las curvas
    this.nudge += Math.abs(dx) + Math.abs(dy);
    if (this.nudge > 8) this.idle = 0;
    const slow = 1 - this.combat.aim * 0.45;
    this.yaw -= dx * 0.0024 * slow;
    this.pitch = clamp(this.pitch + dy * 0.002 * slow, this.shoulder > 0.5 ? -0.9 : -0.35, 1.2);
  }

  /** Cambio de arma: rueda con Tab, rueda del ratón o números. */
  private arm() {
    const i = this.input, w = this.wheel, c = this.combat;
    if (i.held("Tab") && this.player.down <= 0 && !this.player.out) {
      if (!w.open) w.show(c.index);
      w.move(i.dx, i.dy); w.draw(c.mags, c.owned, !!this.car);
      return;
    }
    if (w.open) { w.hide(); c.choose(w.choice); }
    if (i.wheel) c.cycle(Math.sign(i.wheel));
    for (let n = 0; n < c.mags.length; n++) if (i.tapped(`Digit${(n + 1) % 10}`)) c.choose(n);
  }

  /** Hacia dónde apunta la cámara, según su giro. */
  private get view(): Sight {
    const cp = Math.cos(this.pitch);
    this.sight.dir.set(-Math.sin(this.yaw) * cp, -Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    return { eye: this.camera.position, dir: this.sight.dir, yaw: this.yaw };
  }

  /** Avanza la simulación sin dibujar. La usan las pruebas automáticas. */
  simulate(seconds: number) { for (let t = 0; t < seconds; t += STEP) this.step(STEP, false); }

  /** Explota el vehículo en el que va: sale despedido y se levanta. */
  private blownOut() {
    const c = this.car;
    if (!c) return;
    c.driver = null; c.player = false; c.parked = true; this.car = null; this.combat.own = null;
    const p = this.player, out = c.spec.width / 2 + 0.8, side = this.world.walls.ray(c.x, c.z, c.x + c.fz * (out + 0.35), c.z - c.fx * (out + 0.35)) < 1 ? -1 : 1;
    p.place(c.x + c.fz * out * side, c.z - c.fx * out * side, c.heading, this.world, c.y);
    p.hurt(62, c.x, c.z); p.safe = 0.6; p.knock(c.fz * side * 6, -c.fx * side * 6, 5.5);
    this.sound.silence();
  }

  /** El ratón manda en la cámara: lo está moviendo o acaba de soltarlo. */
  private get free() { return this.idle < (this.car ? 0.7 : 0.9); }
  /** A pie, con el arma en alto o pegando mira a donde mira la cámara. */
  private get facing() { return !this.polite && ((this.combat.gun && this.combat.ready) || this.combat.busy) ? this.yaw : undefined; }

  private step(dt: number, jump: boolean, tap = false) {
    const i = this.input, p = this.player, able = Number(!p.out && !this.locks.job), before = this.car && { c: this.car, x: this.car.fx * this.car.vf - this.car.fz * this.car.vl, z: this.car.fz * this.car.vf + this.car.fx * this.car.vl }, fwd = able * i.axis(["KeyS", "ArrowDown"], ["KeyW", "ArrowUp"]), side = able * i.axis(["KeyA", "ArrowLeft"], ["KeyD", "ArrowRight"]), air = !p.grounded;
    if (this.car) {
      const c = this.car;
      c.step(dt, { gas: c.spec.pedal && fwd > 0 && !(i.held("ShiftLeft", "ShiftRight") && p.spend(6 * dt)) ? 0.65 : fwd, steer: side, brake: !able || i.held("Space") }, this.world);
      p.x = c.x; p.z = c.z; p.y = c.y; p.rest(dt); this.keys = "";
    } else {
      const face = this.facing, keys = `${fwd} ${side}`;
      // el rumbo se fija al pisar las teclas y no gira con la cámara cuando vuelve sola: si no, andaría en círculos
      if (face !== undefined || this.free || keys !== this.keys) { this.course = this.yaw; this.keys = keys; }
      const sin = Math.sin(this.course), cos = Math.cos(this.course);
      p.step(dt, -sin * fwd + cos * side, -cos * fwd - sin * side, i.held("ShiftLeft", "ShiftRight"), jump && !!able, this.world, face);
      // hurgando en una cerradura, basta con echar a andar para dejarlo
      if (this.locks.job?.kind === "ganzua" && i.held("KeyW", "KeyA", "KeyS", "KeyD")) this.locks.job = null;
      // los coches son sólidos para quien va a pie
      for (const v of this.traffic.cars) {
        if (Math.abs(v.y - p.y) > 2 || (!p.grounded && p.down > 0 && p.y - v.y > (v.spec.tall ?? 1.45) * 0.7) || Math.hypot(v.x - p.x, v.z - p.z) > v.spec.length / 2 + 2) continue;
        for (const o of v.circles()) {
          const ddx = p.x - v.x - v.fx * o, ddz = p.z - v.z - v.fz * o, d = Math.hypot(ddx, ddz), r = v.radius + 0.32;
          if (d < r && d > 1e-3) {
            // lo atropellan
            const into = (v.fx * v.vf * ddx + v.fz * v.vf * ddz) / d;
            if (into > 4 && p.low < 0.3 && p.safe <= 0) { this.sound.crash(into, v); p.hurt(into * 3.2, v.x, v.z); p.knock(v.fx * v.vf * 0.6, v.fz * v.vf * 0.6, into * 0.22); p.safe = 0.7; v.vf *= 0.8; } p.x += (ddx / d) * (r - d); p.z += (ddz / d) * (r - d); }
        }
      }
      const beat = Math.floor(p.phase / Math.PI);
      if (beat !== this.foot && p.grounded && p.speed > 1) { this.foot = beat; this.sound.step(this.soft, p.speed > 4); }
      if (air && p.grounded) this.sound.land(0.4);
    }
    const inside = this.car ? null : venueAt(p.x, p.z);
    if (inside && !this.indoors) this.sound.chime();
    this.indoors = inside; this.meal.update(dt);
    this.traffic.playerY = p.y; this.traffic.watch = this.car ? null : p;
    this.combat.own = this.car;
    const look = { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) };
    this.foes.update(dt); this.police.update(dt, look);
    this.traffic.update(dt, p.x, p.z, this.car, look);
    this.combat.update(dt, { held: !this.wheel.open && !this.locks.job && !this.polite && i.held("Mouse0"), tap: tap && !this.locks.job && !this.polite, aim: !this.wheel.open && !this.polite && i.held("Mouse2"), reload: i.held("KeyR") }, this.view, p, this.car);
    const steal = i.held("KeyE") && !this.courier.client(p);
    this.loot.update(dt, this.car, steal && !this.locks.job);
    this.locks.update(dt, this.car, steal && !this.loot.mark && !this.dealers.near(p.x, p.z) && !this.indoors);
    this.smoke.update(dt, this.traffic.cars);
    this.heist.update(dt, this.indoors, p, this.combat, this.view); this.cashpoints.update(dt, p); this.interiors.update(dt, [p, ...this.traffic.people]); this.courier.update(dt, p, this.car);
    this.birds.update(dt, p.x, p.z, this.threats());
    if (this.car && this.car.impact > 1.5) this.sound.crash(this.car.impact);
    if ((this.jolt -= dt) <= 0 && before && this.car === before.c) this.wham(before.c, before.x, before.z);
  }
  /** Un choque hace daño a quien va dentro; a gran velocidad sale por el parabrisas, y de una moto, mucho antes. */
  private wham(c: Vehicle, vx: number, vz: number) {
    const p = this.player, { bike, pedal } = c.spec, hit = c.impact, over = hit - (bike ? (pedal ? 5 : 6) : 7);
    if (over <= 0 || p.out || p.safe > 0) return;
    this.jolt = 0.35;
    const thrown = bike || Math.random() < (hit - 19) / 13, hurt = bike ? 8 + over * (pedal ? 4 : 3.3) : over * 2 + (thrown ? 26 : 0);
    this.combat.shake = Math.max(this.combat.shake, Math.min(1, hit / 25));
    if (!thrown) { p.hurt(hurt, c.x + vx, c.z + vz); return; }
    const front = bike ? 0.2 : c.spec.length * 0.28, k = Math.min(1, 15 / (Math.hypot(vx, vz) || 1)) * 0.75;
    c.driver = null; c.player = false; c.parked = true; this.car = null; this.combat.own = null;
    if (!bike) { c.broken |= 2; this.effects.glass(c.x + c.fx * front, c.y + 1.2, c.z + c.fz * front, 26); this.sound.glass(); }
    p.place(c.x + c.fx * front, c.z + c.fz * front, c.heading, this.world, c.y);
    p.y = c.y + (bike ? 0.95 : (c.spec.tall ?? 1.45) * 0.85);
    p.hurt(hurt, c.x - vx, c.z - vz); p.safe = 0.6; p.knock(vx * k, vz * k, 3 + Math.min(3.5, hit * 0.11));
    this.sound.silence();
  }
  /** Segundos hasta que otro golpe vuelve a contar. */
  private jolt = 0;
  private get soft() { const s = this.world.terrain.surface(this.player.x, this.player.z, this.player.y); return s === Surface.Grass || s === Surface.Meadow || s === Surface.Straw || s === Surface.Wild || s === Surface.Base || s === Surface.Track; }
  /** Quien puede espantar a las palomas. */
  private threats(): Threat[] { const near = (o: { x: number; z: number }) => this.birds.flocks.some((f) => Math.abs(f.x - o.x) + Math.abs(f.z - o.z) < 45); return [this.player, ...this.traffic.cars.filter((c) => c.speed > 1 && near(c)), ...this.traffic.people.filter((p) => p.go > 3 && near(p)).map((p) => ({ x: p.x, z: p.z, speed: p.go }))]; }

  /** Vehículo más próximo al alcance de la mano. */
  reachable() {
    let best: Vehicle | null = null, dist = 1.9;
    for (const v of this.traffic.cars) {
      const dx = this.player.x - v.x, dz = this.player.z - v.z, f = Math.abs(dx * v.fx + dz * v.fz), r = Math.abs(-dx * v.fz + dz * v.fx);
      const d = Math.hypot(Math.max(0, f - v.spec.length / 2), Math.max(0, r - v.spec.width / 2));
      if (d < dist && !v.wreck && !v.hop && v.speed < 6 && Math.abs(v.y - this.player.y) < 2) { dist = d; best = v; }
    }
    return best;
  }

  /** Se baja, por el lado que quede libre. */
  private leave(c: Vehicle) {
    const p = this.player;
    // sale por la izquierda; si hay un muro, por la derecha
    const out = c.spec.width / 2 + 0.55, side = this.world.walls.ray(c.x, c.z, c.x + c.fz * (out + 0.35), c.z - c.fx * (out + 0.35)) < 1 ? -1 : 1, door = c.spec.length > 6 ? -c.spec.seat[2] : 0;
    c.driver = null; c.player = false; c.vf *= 0.3; c.parked = true;
    this.car = null;
    p.place(c.x + c.fz * out * side + c.fx * door, c.z - c.fx * out * side + c.fz * door, c.heading, this.world, c.y);
    this.sound.door(c.kind); this.sound.silence();
  }

  private useDoor() {
    const p = this.player;
    if (p.out || this.locks.outside) return;
    if (this.car) { if (this.car.speed <= 5) this.leave(this.car); return; }
    const v = this.reachable();
    if (!v || !p.grounded || p.down > 0) return;
    if (v.locked && !v.driver && !v.corpse) { this.locks.enter(v); return; }
    this.board(v);
  }

  /** Se sienta al volante, echando a quien haya. */
  private board(v: Vehicle) {
    if (v.driver) this.police.crime("robo");
    this.traffic.eject(v); v.siren = false;
    v.driver = HERO; v.player = true; v.parked = false;
    this.car = v; this.idle = 9;
    this.sound.door(v.kind);
    this.hudView.boarded(v);
    if (!v.keys) this.locks.wire(v);
  }

  private follow(dt: number) {
    const c = this.car, p = this.player;
    this.idle += dt; this.nudge = damp(this.nudge, 0, 4, dt);
    // en un trompo el coche va hacia atrás un momento; la cámara solo se da la vuelta si sigue así
    this.backing = c && c.vf < -2 ? this.backing + dt : 0;
    // con el ratón quieto vuelve sola a la espalda, con algo de retraso; apuntando o en el suelo se queda donde está
    if (this.free || p.out || this.combat.aim > 0.3 || (!c && (p.down > 0 || this.facing !== undefined))) this.swing = 0;
    else {
      [this.yaw, this.swing] = springAngle(this.yaw, c ? c.heading + (this.backing > 0.9 ? Math.PI : 0) : p.heading, this.swing, c ? 0.34 : 0.6, dt);
      if (c || !this.combat.gun) this.pitch = damp(this.pitch, 0.2, c ? 2 : 1.2, dt);
    }
    // fuera de juego: la cámara se aparta, sube y gira despacio a su alrededor
    if (p.out) { this.yaw += dt * 0.35; this.pitch = damp(this.pitch, 0.62, 2.2, dt); }
    // a toda velocidad se arrima y abre el ángulo: el coche no encoge y los lados se estiran
    const { foot, car } = RANGES[this.range], rush = c ? this.lens.rush : 0;
    const want = c ? ((c.spec.bike ? 5 : Math.max(6.4, c.spec.length * 1.25 + 0.6)) * car + Math.abs(c.vf) * 0.05) * (1 - 0.38 * rush) : p.out ? 5.2 : lerp(lerp(this.indoors ? Math.min(3.1, 4.2 * foot) : 4.2 * foot, 3.2 * Math.sqrt(foot), this.shoulder), 1.9, this.combat.aim), h = (c ? 1.35 : 1.55) + (c ? this.shoulder * 0.9 : 0);
    // con un arma de fuego la cámara va al hombro y deja libre el centro
    this.shoulder = damp(this.shoulder, c ? Number(this.combat.aim > 0.3) : Number(this.combat.gun && !this.polite && p.down <= 0 && !p.out), 9, dt);
    const off = c ? 0 : 0.62 * this.shoulder, rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw), wide = off * this.world.walls.ray(p.x, p.z, p.x + rx * (off + 0.3), p.z + rz * (off + 0.3)), px = p.x + rx * wide, pz = p.z + rz * wide;
    const y = damp(this.focus.y || p.y + h, p.y + h, 14, dt);
    this.focus.set(p.x, Math.abs(y - p.y) > 6 ? p.y + h : y, p.z);
    const cp = Math.cos(this.pitch), ox = Math.sin(this.yaw) * cp, oz = Math.cos(this.yaw) * cp;
    let free = this.world.walls.ray(px, pz, px + ox * want, pz + oz * want);
    if (this.indoors?.bar) { const [k, bar] = this.indoors.bar, a = toLocal(this.indoors, px, pz)[k], b = toLocal(this.indoors, px + ox * want, pz + oz * want)[k]; if (b > bar && b > a) free = Math.min(free, Math.max(0, (bar - a) / (b - a))); }
    const room = Math.max(0.7, want * free - (free < 1 ? 0.35 : 0));
    this.dist = room < this.dist ? room : damp(this.dist, room, 5, dt);
    const cx = px + ox * this.dist, cz = pz + oz * this.dist;
    this.camera.position.set(cx, Math.max(this.focus.y + Math.sin(this.pitch) * this.dist + 0.35, this.world.terrain.height(cx, cz, this.focus.y) + 0.35), cz);
    // ni atraviesa el techo del local
    if (this.indoors) this.camera.position.y = Math.min(this.camera.position.y, this.indoors.level + this.indoors.ceiling - 0.3);
    const cam = this.camera.position, to = this.sight.to.set(this.focus.x - cam.x, this.focus.y + 0.25 - cam.y, this.focus.z - cam.z).normalize().lerp(this.view.dir, this.shoulder);
    this.camera.lookAt(cam.x + to.x, cam.y + to.y + this.combat.kick * 0.006, cam.z + to.z);
    this.lens.shake(this.camera, this.combat.shake);
    const fov = lerp(62, 48, c ? 0 : this.combat.aim) + (c ? clamp(Math.abs(c.vf) * 0.3, 0, 9) + rush * 7 : 0);
    if (Math.abs(fov - this.camera.fov) > 0.05) { this.camera.fov = damp(this.camera.fov, fov, 4, dt); this.camera.updateProjectionMatrix(); }
  }

  /** Todo lo que suena de continuo: motor propio, tráfico cercano, sirenas y ambiente. */
  private noises(dt: number) {
    const c = this.car, p = this.player, s = this.sound, near = (o: { x: number; z: number }) => Math.hypot(o.x - p.x, o.z - p.z), gas = Number(this.input.held("KeyW", "ArrowUp"));
    s.listen(p.x, p.z, this.yaw);
    s.drive(c?.keys && !p.dead ? c.kind : null, c ? Math.abs(c.vf) / c.spec.top : 0, c ? c.speed : 0, gas, c ? c.slip : 0, !!c?.loose, dt);
    s.traffic(this.traffic.drivers.filter((d) => !d.car.spec.pedal && near(d.car) < 45).sort((a, b) => near(a.car) - near(b.car)).slice(0, 3).map(({ car }) => ({ kind: car.kind, share: Math.abs(car.vf) / car.spec.top, gas: car.vf > 1 ? 0.35 : 0, x: car.x, z: car.z })), dt);
    s.siren(this.police.sirens().sort((a, b) => near(a) - near(b)).slice(0, 2));
    const loud = this.traffic.cars.filter((v) => v.alarm > 0).sort((a, b) => near(a) - near(b));
    s.alarm([this.heist.bell ?? this.cashpoints.bell ?? loud.find((v) => !(v.paint % 2)), loud.find((v) => v.paint % 2)]);
    s.chase(!p.out && this.police.stars > 0, this.police.searching, dt);
    s.setHorn(c && !c.spec.pedal && !p.dead && this.input.held("KeyH") ? c.kind : null);
    if (this.input.tapped("KeyH") && c?.spec.pedal) s.bell();
    s.ambience(dt, NIGHT.value);
  }

  /** Qué puede hacer aquí y con qué tecla. */
  private hint(): [string, string] | null {
    const p = this.player;
    if (p.out || this.shop.open) return null;
    const { locks } = this;
    if (locks.job?.kind === "luna") return null;
    if (locks.job) return ["", { ganzua: "Abriendo", puente: "Haciendo el puente", maletero: "Forzando el maletero" }[locks.job.kind]];
    if (locks.note) return ["", locks.note];
    const { heist, courier } = this;
    if (heist.scene) return ["", heist.done ? "Recoge el dinero y lárgate" : heist.fear > 0 || !heist.scene.atms ? "Atracando" : "Apunta a la ventanilla o revienta otro cajero"];
    if (!this.car && courier.client(p)) return ["E", "Entregar el pedido"];
    if (courier.note) return ["", courier.note];
    if (this.car) return null;
    const shut = this.interiors.shutAt(p.x, p.z);
    if (shut) { const s = Math.ceil(heist.closed.get(shut.id) ?? 0); return ["", `${shut.name}, cerrado por robo: abre en ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`]; }
    if (this.dealers.near(p.x, p.z)) return ["E", "Comprar"];
    if (this.interiors.serving(p.x, p.z)) return this.police.stars ? ["", "Con la policía detrás no te atienden"] : ["E", ["mercao", "lili", "menos", "menos2"].includes(this.indoors?.id ?? "") ? "Comprar" : "Pedir"];
    if (this.indoors) return this.combat.gun && !this.interiors.isClosed(this.indoors) ? ["Clic der.", this.indoors.atms ? "Apunta a la ventanilla, o dispara a los cajeros" : "Apunta al dependiente para atracar"] : null;
    if (this.combat.fires && this.cashpoints.facing(p.x, p.z)) return ["Clic izq.", "Reventar el cajero a tiros"];
    if (this.loot.mark) return ["E", "Robar"];
    if (locks.trunk) return ["E", "Forzar el maletero"];
    const v = this.reachable();
    return v && ["F", v.locked && !v.driver ? `${locks.pick ? "Abrir con ganzúa" : "Romper la ventanilla"}: ${v.spec.name}` : v.driver ? `Quitar ${v.spec.name}` : v.spec.name];
  }
  /** Autocaravanas, y los blindados que andan cerca. */
  get pins(): Pin[] {
    const w = this.where, away = (d: { x: number; z: number }) => Math.hypot(d.x - w.x, d.z - w.z), near = [...this.dealers.list].sort((a, b) => away(a) - away(b))[0];
    const { job, left } = this.courier, round: Pin[] = !job ? [] : [...job.stops.filter((s) => !s.done).map((s): Pin => ({ x: s.x, z: s.z, icon: "i-caja", far: s === this.courier.goal })), ...(left && job.ridden ? [] : [{ x: job.bay.x, z: job.bay.z, icon: "i-moto" as const, far: true }])];
    return [...this.dealers.list.map((d): Pin => ({ x: d.x, z: d.z, icon: "i-caravana", far: d === near })), ...VENUES.map((v): Pin => ({ ...toWorld(v, v.size[0] / 2, v.size[1] / 2), off: this.interiors.isClosed(v), icon: ({ pepepizza: "i-pizza", damas: "i-pizza", pacoburger: "i-burger", mercao: "i-mercao", lili: "i-mercao", menos: "i-mercao", menos2: "i-mercao", beibi: "i-banco", lacaka: "i-banco" } as const)[v.id] })), ...this.traffic.cars.filter((c) => c.kind === "blindado" && !c.open && !c.player).map((c): Pin => ({ x: c.x, z: c.z, icon: "i-blindado" })), ...round];
  }

  private hud(dt: number) {
    const c = this.car, p = this.player, { streets } = this.world;
    this.gps.update(dt, this.where, !!c);
    this.map.drawRadar(p.x, p.z, this.yaw, this.yaw - (c ? c.heading : p.heading), !!c, this.police.marks(), this.pins);
    this.hudView.alive(dt, p, p.out ? 0 : this.police.stars, this.police.searching);
    this.hudView.chase(p.out ? 0 : this.police.evaded, p.out ? 0 : this.foes.arrest);
    this.hudView.purse(dt, this.loot.money); this.hudView.job(this.courier.status, !this.courier.left || !this.courier.job?.ridden);
    this.hudView.combat(this.combat, !!c, this.wheel.open || this.polite);
    this.hudView.update(dt, this.light, c, this.hint(), this.loot.lift || this.locks.progress || Math.min(1, this.heist.fear), () => {
      if (this.indoors) return { street: this.indoors.name, zone: streets.zone(p.x, p.z) };
      const n = streets.nearest(p.x, p.z, 30, (e) => !!e.n);
      return { street: n && n.d < n.e.w / 2 + 12 ? n.e.n : "", zone: streets.zone(p.x, p.z) };
    });
  }

  private draw(dt = 0) {
    const f = this.focus;
    this.light.follow(f, this.camera.position);
    this.world.draw(this.camera.position);
    this.lights.draw(this.traffic.cars, this.car, this.indoors ? { ...toWorld(this.indoors, this.indoors.size[0] / 2, this.indoors.size[1] / 2), y: this.indoors.level + 2.7, d: 0 } : this.world.lamps.nearest(f.x, f.z), this.camera.position, this.effects.flash);
    this.humans.begin(dt); this.foes.begin();
    const p = this.player, shown = this.running && !this.car, carrying = shown && this.carrying;
    if (shown && !p.out) glance(HERO, wrap(this.yaw - p.heading));
    if (shown) this.humans.draw(p.x, p.y, p.z, p.heading, HERO, p.low > 0.05 ? "fall" : p.grounded ? "walk" : "air", p.phase, p.low > 0.05 ? p.low : p.speed, 0, this.loot.lift > 0 ? { ...this.combat.hold, grip: "cuff" } : this.meal.eating ? this.meal.hold : carrying ? this.courier.hold : this.locks.hold ?? (this.polite ? undefined : this.combat.hold));
    this.meal.draw(this.humans.hand, p.heading, shown && this.meal.eating);
    this.combat.draw(this.humans, p, shown && !p.busted && !this.loot.lift && !this.locks.job && !this.polite);
    this.locks.draw();
    this.interiors.draw(this.humans, this.camera.position, this.where, this.indoors);
    this.courier.draw(dt, this.humans, this.camera.position, p, carrying);
    this.dealers.draw(this.humans, this.camera.position, this.where); this.loot.draw((this.clock += dt));
    this.traffic.drawPeople(this.humans);
    this.traffic.parked.draw(this.camera.position);
    this.vehicles.draw(this.traffic.cars, this.humans, this.camera.position);
    this.humans.end(); this.foes.end(); this.police.draw(); this.birds.draw();
    this.smoke.draw();
    this.renderer.render(this.scene, this.camera);
  }

  /** Si el equipo no llega, baja la resolución interna; si sobra, la recupera. */
  private adaptTimer = 0;
  private adapt(dt: number) {
    this.frame += (dt * 1000 - this.frame) * 0.05;
    if ((this.adaptTimer += dt) < 1.5) return;
    this.adaptTimer = 0;
    $("fps").textContent = `${Math.round(1000 / this.frame)} FPS`;
    const next = this.frame > 24 ? this.scale - 0.1 : this.frame < 17.5 ? this.scale + 0.05 : this.scale;
    const s = clamp(next, 0.55, 1);
    if (Math.abs(s - this.scale) > 0.01) { this.scale = s; this.resize(); }
  }

  get stats() { const r = this.renderer.info.render; return { triangles: r.triangles, calls: r.calls, loading: this.world.loading, ...this.traffic.counts }; }
}
