import * as THREE from "three";
import { HERO, Player } from "./actors/player";
import { Humans } from "./actors/humans";
import { Smoke } from "./actors/smoke";
import { Traffic } from "./actors/traffic";
import { type Vehicle, VehicleRenderer } from "./actors/vehicle";
import { Sound } from "./core/audio";
import { Input } from "./core/input";
import { clamp, damp, dampAngle, random } from "./core/math";
import { MapView } from "./ui/map";
import { VIEW, World } from "./world/world";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const STEP = 1 / 60;
const SKY = 0xb9d4e6;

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
  private placeName = ""; private placeTimer = 0; private hintTimer = 0; private locate = 0;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(62, 1, 0.25, VIEW * 1.5);
  private sun = new THREE.DirectionalLight(0xfff0d2, 2.5);
  private humans = new Humans();
  private vehicles = new VehicleRenderer();
  private smoke = new Smoke();
  private sound = new Sound();
  private focus = new THREE.Vector3();
  private sky: THREE.Mesh;

  constructor(readonly world: World, canvas: HTMLCanvasElement, readonly input = new Input(canvas)) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.fog = new THREE.Fog(SKY, 260, VIEW);
    this.sky = makeSky();
    const s = this.sun.shadow;
    s.mapSize.set(2048, 2048); s.camera.left = s.camera.bottom = -75; s.camera.right = s.camera.top = 75; s.camera.near = 10; s.camera.far = 400; s.bias = -0.0006; s.normalBias = 0.06;
    this.sun.castShadow = true;
    // terreno que prolonga el paisaje más allá de los datos
    const far = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000).rotateX(-Math.PI / 2).translate(0, 8, 0), new THREE.MeshLambertMaterial({ color: 0xb59f74 }));
    this.scene.add(world.group, this.humans.group, this.vehicles.group, this.smoke.mesh, this.sun, this.sun.target, new THREE.HemisphereLight(0xd6e6f5, 0xcdb995, 2.1), this.sky, far);
    this.map = new MapView(world, $("radar"), $("map"));
    world.onBuildings = (r) => this.map.addBuildings(r);
    this.traffic = new Traffic(world);
    this.scene.add(this.traffic.parked.group);
    this.traffic.onHit = (f) => this.sound.crash(f);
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
    this.traffic.reset();
    this.player.place(p.x, p.z, p.a, this.world);
    this.yaw = p.a; this.pitch = 0.22; this.idle = 9; this.placeName = "";
    this.sound.start();
    this.running = true;
  }

  pause() { this.running = false; this.sound.silence(); }
  get where() { return this.car ?? this.player; }

  /** Avanza y dibuja un fotograma. Tapado por la intro dibuja poco: lo justo para tener todo ya en la gráfica. */
  tick(dt: number, covered = false) {
    if (covered && (this.unseen += dt) < 0.7) return;
    this.unseen = 0;
    const w = this.where;
    if (this.running) {
      this.world.prefer(w.x, w.z);
      this.look();
      this.acc = Math.min(this.acc + dt, 0.1);
      const jump = this.input.tapped("Space");
      if (this.input.tapped("KeyF")) this.useDoor();
      // pasos fijos: la física no depende de los FPS
      for (let first = true; this.acc >= STEP; this.acc -= STEP, first = false) this.step(STEP, jump && first);
      this.follow(dt);
      this.hud(dt);
    } else if (this.tour >= 0) {
      this.tour += dt * 0.03;
      this.camera.position.set(-150 + Math.sin(this.tour) * 420, 190, 0 + Math.cos(this.tour) * 420);
      this.camera.lookAt(-150, 30, 0);
      this.focus.set(-150, 40, 0);
    }
    this.draw();
    if (!covered) this.adapt(dt);
    this.input.endFrame();
  }

  private look() {
    const { dx, dy } = this.input;
    if (dx || dy) this.idle = 0;
    this.yaw -= dx * 0.0024;
    this.pitch = clamp(this.pitch + dy * 0.002, -0.35, 1.2);
  }

  /** Avanza la simulación sin dibujar. La usan las pruebas automáticas. */
  simulate(seconds: number) { for (let t = 0; t < seconds; t += STEP) this.step(STEP, false); }

  private step(dt: number, jump: boolean) {
    const i = this.input, p = this.player, fwd = i.axis(["KeyS", "ArrowDown"], ["KeyW", "ArrowUp"]), side = i.axis(["KeyA", "ArrowLeft"], ["KeyD", "ArrowRight"]);
    if (this.car) {
      const c = this.car;
      c.step(dt, { gas: c.spec.pedal && fwd > 0 && !i.held("ShiftLeft", "ShiftRight") ? 0.65 : fwd, steer: side, brake: i.held("Space") }, this.world);
      p.x = c.x; p.z = c.z; p.y = c.y;
    } else {
      const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
      p.step(dt, -sin * fwd + cos * side, -cos * fwd - sin * side, i.held("ShiftLeft", "ShiftRight"), jump, this.world);
      // los coches son sólidos para quien va a pie
      for (const v of this.traffic.cars) {
        if (Math.abs(v.y - p.y) > 2 || Math.hypot(v.x - p.x, v.z - p.z) > 4) continue;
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
    this.smoke.update(dt, this.traffic.cars);
    if (this.car && this.car.impact > 1.5) this.sound.crash(this.car.impact);
  }

  /** Vehículo más próximo al alcance de la mano. */
  reachable() {
    let best: Vehicle | null = null, dist = 1.9;
    for (const v of this.traffic.cars) {
      const dx = this.player.x - v.x, dz = this.player.z - v.z, f = Math.abs(dx * v.fx + dz * v.fz), r = Math.abs(-dx * v.fz + dz * v.fx);
      const d = Math.hypot(Math.max(0, f - v.spec.length / 2), Math.max(0, r - v.spec.width / 2));
      if (d < dist && v.speed < 6 && Math.abs(v.y - this.player.y) < 2) { dist = d; best = v; }
    }
    return best;
  }

  private useDoor() {
    const p = this.player;
    if (this.car) {
      const c = this.car;
      if (c.speed > 5) return;
      // sale por la izquierda; si hay un muro, por la derecha
      const side = this.world.walls.ray(c.x, c.z, c.x + c.fz * 1.8, c.z - c.fx * 1.8) < 1 ? -1 : 1;
      c.driver = null; c.player = false; c.vf *= 0.3; c.parked = true;
      this.car = null;
      p.place(c.x + c.fz * 1.45 * side, c.z - c.fx * 1.45 * side, c.heading, this.world, c.y);
      this.sound.door(); this.sound.silence();
      return;
    }
    const v = this.reachable();
    if (!v || !p.grounded) return;
    this.traffic.eject(v);
    v.driver = HERO; v.player = true; v.parked = false;
    this.car = v; this.idle = 9;
    this.sound.door();
    this.say(v.spec.name);
  }

  private follow(dt: number) {
    const c = this.car, p = this.player;
    this.idle += dt;
    if (c && this.idle > 1.2 && Math.abs(c.vf) > 2) {
      this.yaw = dampAngle(this.yaw, c.heading + (c.vf < -3 ? Math.PI : 0), 3.2, dt);
      this.pitch = damp(this.pitch, 0.2, 2, dt);
    }
    const want = c ? (c.spec.bike ? 5 : 6.4) + Math.abs(c.vf) * 0.05 : 4.2, h = c ? 1.35 : 1.55;
    const y = damp(this.focus.y || p.y + h, p.y + h, 14, dt);
    this.focus.set(p.x, Math.abs(y - p.y) > 6 ? p.y + h : y, p.z);
    const cp = Math.cos(this.pitch), ox = Math.sin(this.yaw) * cp, oz = Math.cos(this.yaw) * cp;
    const free = this.world.walls.ray(p.x, p.z, p.x + ox * want, p.z + oz * want);
    const room = Math.max(0.7, want * free - (free < 1 ? 0.35 : 0));
    this.dist = room < this.dist ? room : damp(this.dist, room, 5, dt);
    const cx = this.focus.x + ox * this.dist, cz = this.focus.z + oz * this.dist;
    this.camera.position.set(cx, Math.max(this.focus.y + Math.sin(this.pitch) * this.dist + 0.35, this.world.terrain.height(cx, cz, this.focus.y) + 0.35), cz);
    this.camera.lookAt(this.focus.x, this.focus.y + 0.25, this.focus.z);
    const fov = 62 + (c ? clamp(Math.abs(c.vf) * 0.3, 0, 14) : 0);
    if (Math.abs(fov - this.camera.fov) > 0.05) { this.camera.fov = damp(this.camera.fov, fov, 4, dt); this.camera.updateProjectionMatrix(); }
    if (c) this.sound.drive(!c.spec.pedal, clamp((Math.abs(c.vf) % 13) / 13 * 0.6 + Math.abs(c.vf) / c.spec.top * 0.4, 0.05, 1), Number(this.input.held("KeyW", "ArrowUp")), Math.abs(c.vl), !!c.spec.bike);
    this.sound.setHorn(!!c && !c.spec.pedal && this.input.held("KeyH"));
    if (this.input.tapped("KeyH") && c?.spec.pedal) this.sound.bell();
  }

  say(text: string) { $("hint").textContent = text; this.hintTimer = 2.5; }

  private hud(dt: number) {
    const c = this.car, p = this.player;
    this.map.drawRadar(p.x, p.z, this.yaw, !!c);
    this.map.drawMarker(this.yaw - (c ? c.heading : p.heading));
    $("speed").hidden = !c;
    if (c) { $("speed").firstElementChild!.textContent = String(Math.round(c.speed * 3.6)); $("speed").lastElementChild!.textContent = c.spec.name; }
    if ((this.hintTimer -= dt) <= 0) $("hint").textContent = !c && this.reachable() ? "F para subir" : "";
    if ((this.locate -= dt) <= 0) {
      this.locate = 0.4;
      const n = this.world.streets.nearest(p.x, p.z, 30, (e) => !!e.n), name = n && n.d < n.e.w / 2 + 12 ? n.e.n : "", zone = this.world.streets.zone(p.x, p.z);
      if ((name || zone) !== this.placeName && (name || !this.placeName)) {
        this.placeName = name || zone;
        $("place").children[0].textContent = this.placeName;
        $("place").children[1].textContent = name ? zone : "";
        this.placeTimer = 4;
      }
    }
    $("place").classList.toggle("on", (this.placeTimer -= dt) > 0);
  }

  private draw() {
    const f = this.focus;
    // la sombra acompaña al jugador a saltos de un metro para que no tiemble
    this.sun.target.position.set(Math.round(f.x), Math.round(f.y), Math.round(f.z));
    this.sun.position.copy(this.sun.target.position).add(new THREE.Vector3(70, 150, 85));
    this.sky.position.copy(this.camera.position);
    this.world.cull(this.camera.position);
    this.humans.begin();
    if (this.running && !this.car) this.humans.draw(this.player.x, this.player.y, this.player.z, this.player.heading, HERO, this.player.grounded ? "walk" : "air", this.player.phase, this.player.speed);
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

function makeSky() {
  const g = new THREE.SphereGeometry(VIEW * 1.3, 16, 12), c = [], top = new THREE.Color(0x3f8fd2), low = new THREE.Color(SKY), v = new THREE.Color();
  for (let i = 0; i < g.attributes.position.count; i++) { const t = clamp(g.attributes.position.getY(i) / (VIEW * 1.3), 0, 1) ** 0.6; v.copy(low).lerp(top, t); c.push(v.r, v.g, v.b); }
  g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
  const sky = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.add(makeClouds());
  return sky;
}

/** Nubes de buen tiempo, quietas: carteles en una sola malla, colgados de la cúpula del cielo. */
function makeClouds() {
  const KINDS = 4, W = 256, H = 128, canvas = document.createElement("canvas"), rnd = random(21);
  canvas.width = W; canvas.height = H * KINDS;
  const c = canvas.getContext("2d")!;
  for (let k = 0; k < KINDS; k++) {
    const puffs = Array.from({ length: 26 }, () => { const x = (rnd() + rnd()) / 2, r = 12 + rnd() * 20 * (1 - Math.abs(x - 0.5) * 1.6); return { x: 34 + x * (W - 68), y: H * 0.7 - rnd() * 46 * (1 - Math.abs(x - 0.5) * 1.9), r }; });
    // primero la panza en sombra, y encima lo que da el sol
    for (const [color, drop, size] of [["198,211,226", 7, 1], ["236,241,247", 0, 0.95], ["255,255,255", -6, 0.72]] as const) for (const p of puffs) {
      const y = k * H + Math.min(p.y + drop, H * 0.78), r = p.r * size, g = c.createRadialGradient(p.x, y, r * 0.25, p.x, y, r);
      g.addColorStop(0, `rgba(${color},0.85)`); g.addColorStop(1, `rgba(${color},0)`);
      c.fillStyle = g; c.fillRect(p.x - r, y - r, r * 2, r * 2);
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], COUNT = 22, R = VIEW * 1.2, m = new THREE.Matrix4(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < COUNT; i++) {
    const a = ((i + rnd() * 0.8) / COUNT) * Math.PI * 2 * 3, h = 0.13 + rnd() * 0.5, w = (300 + rnd() * 380) * (0.6 + h), at = new THREE.Vector3(Math.cos(a) * Math.cos(h), Math.sin(h), Math.sin(a) * Math.cos(h)).multiplyScalar(R), k = i % KINDS;
    m.lookAt(new THREE.Vector3(), at, up).setPosition(at);
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { v.set((x * w) / 2, (y * w) / 4.6, 0).applyMatrix4(m); pos.push(v.x, v.y, v.z); uv.push((x + 1) / 2, (KINDS - 1 - k + 0.01 + ((y + 1) / 2) * 0.98) / KINDS); }
    idx.push(4 * i, 4 * i + 1, 4 * i + 2, 4 * i, 4 * i + 2, 4 * i + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, fog: false, depthWrite: false }));
}
