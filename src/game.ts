import * as THREE from "three";
import { HERO, Player } from "./actors/player";
import { Combat, type Sight } from "./actors/combat";
import { Effects } from "./actors/effects";
import { Humans } from "./actors/humans";
import { Smoke } from "./actors/smoke";
import { Traffic } from "./actors/traffic";
import type { Vehicle } from "./actors/vehicle";
import { VehicleRenderer } from "./actors/fleet";
import { Sound } from "./core/audio";
import { Input } from "./core/input";
import { clamp, damp, dampAngle, lerp } from "./core/math";
import { Hud } from "./ui/hud";
import { MapView } from "./ui/map";
import { Wheel } from "./ui/wheel";
import { Daylight } from "./world/daylight";
import { NightLights } from "./world/lights";
import { VIEW, World } from "./world/world";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const STEP = 1 / 60;

/** Con rumbo, el sitio exacto; sin él, la acera de la calle más próxima. */
export interface Start { x: number; z: number; a?: number }

export class Game {
  readonly player = new Player();
  readonly traffic: Traffic;
  readonly map: MapView;
  car: Vehicle | null = null;
  running = false;
  /** Menú con vuelo sobre el barrio. */
  private tour = 0; private unseen = 0;
  private yaw = 0; private pitch = 0.28; private idle = 9; private dist = 5;
  private acc = 0; private scale = 1; private frame = 16; private foot = 0;
  private readonly hudView = new Hud();
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(62, 1, 0.25, VIEW * 1.5);
  readonly light = new Daylight(VIEW);
  private lights = new NightLights();
  private humans = new Humans();
  private vehicles = new VehicleRenderer();
  private smoke = new Smoke();
  private sound = new Sound();
  private focus = new THREE.Vector3();
  readonly combat: Combat;
  private readonly effects: Effects;
  private readonly wheel = new Wheel();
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
    this.scene.add(world.group, this.humans.group, this.vehicles.group, this.smoke.mesh, this.light.group, this.lights.group, far);
    this.map = new MapView(world, $("radar"), $("map"));
    world.onBuildings = (r) => this.map.addBuildings(r);
    this.traffic = new Traffic(world);
    this.scene.add(this.traffic.parked.group, this.traffic.dogs.group);
    this.traffic.onHit = (f) => this.sound.crash(f);
    this.effects = new Effects(world.terrain, this.smoke);
    this.combat = new Combat(world, this.traffic, this.effects, this.sound);
    this.combat.player = this.player;
    this.combat.onEjected = () => this.blownOut();
    this.scene.add(this.effects.group, this.combat.group);
    addEventListener("resize", () => this.resize());
    this.resize();
  }

  resize() {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5) * this.scale);
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }

  begin(s: Start) {
    let p = { x: s.x, z: s.z, a: s.a ?? 0 };
    if (s.a === undefined) {
      const n = this.world.streets.nearest(s.x, s.z, 90, (e) => !/motorway|trunk|primary/.test(e.c))!;
      p = this.world.streets.at(n.e, n.s, (n.side >= 0 ? 1 : -1) * (n.e.w / 2 + 1.1));
    }
    this.car = null;
    this.traffic.reset(); this.combat.reset(); this.wheel.hide();
    this.player.place(p.x, p.z, p.a, this.world);
    this.yaw = p.a; this.pitch = 0.22; this.idle = 9; this.hudView.reset();
    this.sound.start();
    this.running = true;
  }

  pause() { this.running = false; this.wheel.hide(); this.sound.silence(); }
  get where() { return this.car ?? this.player; }

  /** Avanza y dibuja un fotograma. Tapado por la intro dibuja poco: lo justo para tener todo ya en la gráfica. */
  tick(dt: number, covered = false) {
    if (covered && (this.unseen += dt) < 0.7) return;
    this.unseen = 0;
    const w = this.where, real = dt;
    if (this.running) {
      this.world.prefer(w.x, w.z);
      this.arm();
      // con la rueda abierta el tiempo va a cámara lenta
      if (this.wheel.open) dt *= 0.2; else this.look();
      this.acc = Math.min(this.acc + dt, 0.1);
      const jump = this.input.tapped("Space"), tap = !this.wheel.open && this.input.tapped("Mouse0");
      if (this.input.tapped("KeyF")) this.useDoor();
      if (this.input.tapped("KeyI")) $("fps").hidden = !$("fps").hidden;
      if (this.input.tapped("KeyT")) this.light.set(Math.floor(this.light.hour) + 1);
      this.light.advance(dt);
      // pasos fijos: la física no depende de los FPS
      for (let first = true; this.acc >= STEP; this.acc -= STEP, first = false) this.step(STEP, jump && first, tap && first);
      this.follow(dt);
      this.hud(dt);
    } else if (this.tour >= 0) {
      this.tour += dt * 0.03;
      this.camera.position.set(-150 + Math.sin(this.tour) * 420, 190, 0 + Math.cos(this.tour) * 420);
      this.camera.lookAt(-150, 30, 0);
      this.focus.set(-150, 40, 0);
    }
    // antes de dibujar: cambiar la resolución borra el lienzo
    if (!covered) this.adapt(real);
    this.draw();
    this.input.endFrame();
  }

  private look() {
    const { dx, dy } = this.input;
    if (dx || dy) this.idle = 0;
    const slow = 1 - this.combat.aim * 0.45;
    this.yaw -= dx * 0.0024 * slow;
    this.pitch = clamp(this.pitch + dy * 0.002 * slow, this.shoulder > 0.5 ? -0.9 : -0.35, 1.2);
  }

  /** Cambio de arma: rueda con Tab, rueda del ratón o números. */
  private arm() {
    const i = this.input, w = this.wheel, c = this.combat;
    if (i.held("Tab") && this.player.down <= 0) {
      if (!w.open) w.show(c.index);
      w.move(i.dx, i.dy); w.draw(c.mags, !!this.car);
      return;
    }
    if (w.open) { w.hide(); c.choose(w.choice); }
    if (i.wheel) c.choose(c.index + Math.sign(i.wheel));
    for (let n = 0; n < c.mags.length; n++) if (i.tapped(`Digit${n + 1}`)) c.choose(n);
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
    p.knock(c.fz * side * 6, -c.fx * side * 6, 5.5);
    this.sound.silence();
  }

  private step(dt: number, jump: boolean, tap = false) {
    const i = this.input, p = this.player, fwd = i.axis(["KeyS", "ArrowDown"], ["KeyW", "ArrowUp"]), side = i.axis(["KeyA", "ArrowLeft"], ["KeyD", "ArrowRight"]);
    if (this.car) {
      const c = this.car;
      c.step(dt, { gas: c.spec.pedal && fwd > 0 && !i.held("ShiftLeft", "ShiftRight") ? 0.65 : fwd, steer: side, brake: i.held("Space") }, this.world);
      p.x = c.x; p.z = c.z; p.y = c.y;
    } else {
      const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
      const face = (this.combat.gun && this.combat.ready) || this.combat.busy ? this.yaw : undefined;
      p.step(dt, -sin * fwd + cos * side, -cos * fwd - sin * side, i.held("ShiftLeft", "ShiftRight"), jump, this.world, face);
      // los coches son sólidos para quien va a pie
      for (const v of this.traffic.cars) {
        if (Math.abs(v.y - p.y) > 2 || Math.hypot(v.x - p.x, v.z - p.z) > v.spec.length / 2 + 2) continue;
        for (const o of v.circles()) {
          const ddx = p.x - v.x - v.fx * o, ddz = p.z - v.z - v.fz * o, d = Math.hypot(ddx, ddz), r = v.radius + 0.32;
          if (d < r && d > 1e-3) { p.x += (ddx / d) * (r - d); p.z += (ddz / d) * (r - d); }
        }
      }
      const beat = Math.floor(p.phase / Math.PI);
      if (beat !== this.foot && p.grounded && p.speed > 1) { this.foot = beat; this.sound.step(); }
    }
    this.traffic.playerY = p.y;
    this.traffic.update(dt, p.x, p.z, this.car, { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) });
    this.combat.own = this.car;
    this.combat.update(dt, { held: !this.wheel.open && i.held("Mouse0"), tap, aim: !this.wheel.open && i.held("Mouse2"), reload: i.held("KeyR") }, this.view, p, this.car);
    this.smoke.update(dt, this.traffic.cars);
    if (this.car && this.car.impact > 1.5) this.sound.crash(this.car.impact);
  }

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

  private useDoor() {
    const p = this.player;
    if (this.car) {
      const c = this.car;
      if (c.speed > 5) return;
      // sale por la izquierda; si hay un muro, por la derecha
      const out = c.spec.width / 2 + 0.55, side = this.world.walls.ray(c.x, c.z, c.x + c.fz * (out + 0.35), c.z - c.fx * (out + 0.35)) < 1 ? -1 : 1, door = c.spec.length > 6 ? -c.spec.seat[2] : 0;
      c.driver = null; c.player = false; c.vf *= 0.3; c.parked = true;
      this.car = null;
      p.place(c.x + c.fz * out * side + c.fx * door, c.z - c.fx * out * side + c.fz * door, c.heading, this.world, c.y);
      this.sound.door(); this.sound.silence();
      return;
    }
    const v = this.reachable();
    if (!v || !p.grounded || p.down > 0) return;
    this.traffic.eject(v);
    v.driver = HERO; v.player = true; v.parked = false;
    this.car = v; this.idle = 9;
    this.sound.door();
    this.hudView.boarded(v);
  }

  private follow(dt: number) {
    const c = this.car, p = this.player;
    this.idle += dt;
    if (c && this.idle > 1.2 && Math.abs(c.vf) > 2) {
      this.yaw = dampAngle(this.yaw, c.heading + (c.vf < -3 ? Math.PI : 0), 3.2, dt);
      this.pitch = damp(this.pitch, 0.2, 2, dt);
    }
    const want = c ? (c.spec.bike ? 5 : Math.max(6.4, c.spec.length * 1.25 + 0.6)) + Math.abs(c.vf) * 0.05 : lerp(lerp(4.2, 3.2, this.shoulder), 1.9, this.combat.aim), h = (c ? 1.35 : 1.55) + (c ? this.shoulder * 0.9 : 0);
    // con un arma de fuego la cámara va al hombro y deja libre el centro
    this.shoulder = damp(this.shoulder, c ? Number(this.combat.aim > 0.3) : Number(this.combat.gun && p.down <= 0), 9, dt);
    const off = c ? 0 : 0.62 * this.shoulder, rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw), wide = off * this.world.walls.ray(p.x, p.z, p.x + rx * (off + 0.3), p.z + rz * (off + 0.3)), px = p.x + rx * wide, pz = p.z + rz * wide;
    const y = damp(this.focus.y || p.y + h, p.y + h, 14, dt);
    this.focus.set(p.x, Math.abs(y - p.y) > 6 ? p.y + h : y, p.z);
    const cp = Math.cos(this.pitch), ox = Math.sin(this.yaw) * cp, oz = Math.cos(this.yaw) * cp;
    const free = this.world.walls.ray(px, pz, px + ox * want, pz + oz * want);
    const room = Math.max(0.7, want * free - (free < 1 ? 0.35 : 0));
    this.dist = room < this.dist ? room : damp(this.dist, room, 5, dt);
    const cx = px + ox * this.dist, cz = pz + oz * this.dist;
    this.camera.position.set(cx, Math.max(this.focus.y + Math.sin(this.pitch) * this.dist + 0.35, this.world.terrain.height(cx, cz, this.focus.y) + 0.35), cz);
    const cam = this.camera.position, to = this.sight.to.set(this.focus.x - cam.x, this.focus.y + 0.25 - cam.y, this.focus.z - cam.z).normalize().lerp(this.view.dir, this.shoulder), shake = this.combat.shake * 0.05, jolt = () => (Math.random() - 0.5) * shake;
    this.camera.lookAt(cam.x + to.x + jolt(), cam.y + to.y + jolt() + this.combat.kick * 0.006, cam.z + to.z + jolt());
    const fov = lerp(62, 48, c ? 0 : this.combat.aim) + (c ? clamp(Math.abs(c.vf) * 0.3, 0, 14) : 0);
    if (Math.abs(fov - this.camera.fov) > 0.05) { this.camera.fov = damp(this.camera.fov, fov, 4, dt); this.camera.updateProjectionMatrix(); }
    if (c) this.sound.drive(!c.spec.pedal, clamp((Math.abs(c.vf) % 13) / 13 * 0.6 + Math.abs(c.vf) / c.spec.top * 0.4, 0.05, 1), Number(this.input.held("KeyW", "ArrowUp")), Math.abs(c.vl), !!c.spec.bike);
    this.sound.setHorn(!!c && !c.spec.pedal && this.input.held("KeyH"));
    if (this.input.tapped("KeyH") && c?.spec.pedal) this.sound.bell();
  }

  private hud(dt: number) {
    const c = this.car, p = this.player, { streets } = this.world;
    this.map.drawRadar(p.x, p.z, this.yaw, this.yaw - (c ? c.heading : p.heading), !!c);
    this.hudView.combat(this.combat, !!c, this.wheel.open);
    this.hudView.update(dt, this.light, c, c ? null : this.reachable(), () => {
      const n = streets.nearest(p.x, p.z, 30, (e) => !!e.n);
      return { street: n && n.d < n.e.w / 2 + 12 ? n.e.n : "", zone: streets.zone(p.x, p.z) };
    });
  }

  private draw() {
    const f = this.focus;
    this.light.follow(f, this.camera.position);
    this.world.draw(this.camera.position);
    this.lights.draw(this.traffic.cars, this.car, this.world.lamps.nearest(f.x, f.z), this.camera.position, this.effects.flash);
    this.humans.begin();
    const p = this.player, shown = this.running && !this.car;
    if (shown) this.humans.draw(p.x, p.y, p.z, p.heading, HERO, p.low > 0.05 ? "fall" : p.grounded ? "walk" : "air", p.phase, p.low > 0.05 ? p.low : p.speed, 0, this.combat.hold);
    this.combat.draw(this.humans, p, shown);
    this.traffic.drawPeople(this.humans);
    this.traffic.parked.draw(this.camera.position);
    this.vehicles.draw(this.traffic.cars, this.humans, this.camera.position);
    this.humans.end();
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
