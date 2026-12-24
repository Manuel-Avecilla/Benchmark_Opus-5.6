import * as THREE from "three";
import { clamp, random, wrap } from "../core/math";
import type { Street } from "../world/streets";
import type { World } from "../world/world";
import { glowMaterial, glowQuad } from "../world/lights";
import type { Combat, Crime } from "./combat";
import { ARMS, copLook, type Foes, isCop } from "./foes";
import { type Eye, IN_CAR, inCone, type Mark, ON_FOOT } from "./sight";
import { PATROL } from "./specs";
import { type Driver, patrolState, type Person, type Traffic, unseen } from "./traffic";
import { Vehicle } from "./vehicle";

/** Puntos con los que se alcanza cada estrella. */
const STARS = [20, 60, 130, 240, 400];
/** Por nivel de búsqueda: coches a la vez, agentes en total y segundos entre refuerzos. */
const CARS = [0, 1, 2, 3, 4, 5], AGENTS = [0, 2, 4, 6, 8, 10], EVERY = [0, 5, 5, 4, 3, 2.5];
const ARSENAL = [["porra"], ["porra", "electrica"], ["electrica", "pistola"], ["pistola", "electrica", "escopeta"], ["subfusil", "escopeta", "subfusil"], ["fusil", "subfusil", "fusil"]];
const COST: Record<Crime | "robo" | "atropello" | "hurto", number> = { asalto: 130, hurto: 0, disparo: 3, golpe: 10, herir: 12, conductor: 45, explosión: 40, robo: 22, atropello: 15 };
/** Un coche patrulla no entra en caminos peatonales ni en la autovía. */
const ROAD = /^(primary|secondary|tertiary|unclassified|residential|living_street|service)/;
/** Segundos fuera de la vista de todos para librarse, por estrella. */
const ESCAPE = [0, 14, 18, 22, 26, 30];
const LAMPS = 12, GAP = 4;
interface Step { x: number; z: number; a: number; e: Street; s: number }

/** Búsqueda de una a cinco estrellas: sube con los delitos, manda patrullas y baja si nadie ve al jugador. */
export class Police {
  readonly group = new THREE.Group();
  /** Las pruebas la apagan para medir otras cosas. */
  active = true;
  heat = 0;
  /** Segundos sin que ningún agente lo vea. */
  hidden = 0;
  private timer = 0; private watch = 0; private stale = 0; private clock = 0; private seed = 1;
  /** Último sitio donde se le vio, y punto por el que se le busca. */
  private known = { x: 0, z: 0 }; private hunt = { x: 0, z: 0 };
  /** Metros por la calle desde cada cruce hasta el punto buscado. */
  private far: Float64Array; private links: Street[][]; private goal: { e: Street; s: number } | null = null; private from = { x: 1e9, z: 0 };
  /** Ruta de cada patrulla. */
  private routes = new WeakMap<Driver, { list: Step[]; to: Police["goal"] }>();
  /** Ya ha llegado algún agente a verlo: hasta entonces, los vecinos van diciendo por dónde anda. */
  private met = false;
  private counted = new WeakSet<Person>();
  private lamps: THREE.InstancedMesh; private spill: THREE.InstancedMesh;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, "YXZ"); private p = new THREE.Vector3(); private s = new THREE.Vector3(1, 1, 1);

  constructor(private world: World, private traffic: Traffic, private combat: Combat, private foes: Foes) {
    const { streets } = world;
    this.far = new Float64Array(streets.out.length); this.links = streets.out.map(() => []);
    for (const e of streets.edges) if (ROAD.test(e.c) && e.len > 0.5) { this.links[e.a].push(e); this.links[e.b].push(e); }
    this.lamps = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.24, 1), new THREE.MeshBasicMaterial({ color: 0x4f8dff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }), LAMPS);
    this.spill = new THREE.InstancedMesh(glowQuad([[-5, 0.07, 5], [5, 0.07, 5], [5, 0.07, -5], [-5, 0.07, -5]], 0x2a5dff, 0.8), glowMaterial(), LAMPS);
    for (const m of [this.lamps, this.spill]) { m.count = 0; m.visible = m.frustumCulled = false; this.group.add(m); }
    foes.onBoard = (p, car) => this.board(p, car);
    foes.tipped = () => this.hidden < 2;
    foes.route = (x, z) => this.path(x, z);
  }

  get stars() { let n = 0; while (n < 5 && this.heat >= STARS[n]) n++; return n; }
  /** Lo han perdido de vista: las estrellas parpadean. */
  get searching() { return this.stars > 0 && this.hidden > 2; }
  /** Cuánto le falta para librarse, de 0 a 1. */
  get evaded() { return this.searching && this.met ? Math.min(1, this.hidden / ESCAPE[this.stars]) : 0; }
  private get target() { return this.combat.own ?? this.combat.player; }

  reset() { this.heat = this.hidden = this.timer = 0; this.traffic.chase = null; this.from.x = 1e9; this.met = false; }

  crime(what: keyof typeof COST, who?: Person) {
    if (!this.active || this.combat.player.out) return;
    const t = this.target, cop = !!who && isCop(who.look);
    let points = COST[what] * (cop ? 2 : 1);
    if (who?.dead && !this.counted.has(who)) { this.counted.add(who); points += cop ? 60 : 30; }
    // un delito a la vista de un agente se paga más caro
    if (this.agents().some((p) => p.down <= 0 && this.sees(ON_FOOT, p, p.a, 1.5)) || this.traffic.drivers.some((d) => d.cop && this.sees(IN_CAR, d.car, d.car.heading, 1.2))) { points *= 1.5; if (!this.stars) points = Math.max(points, STARS[0] - this.heat); }
    // un tiro o una explosión delatan dónde está
    if (this.stars && (what === "disparo" || what === "explosión") && [...this.agents(), ...this.sirens()].some((m) => Math.hypot(m.x - t.x, m.z - t.z) < 60)) { this.hidden = 0; this.known = { x: t.x, z: t.z }; }
    const before = this.stars;
    this.heat = Math.min(480, this.heat + points);
    if (this.stars > before) { this.hidden = 0; this.known = { x: t.x, z: t.z }; this.timer = Math.min(this.timer, before ? 1.5 : 3); }
  }

  private agents() { return this.traffic.people.filter((p) => !p.dead && isCop(p.look)); }

  /** Lo tiene dentro de su cono y sin nada en medio. */
  private sees(eye: Eye, o: { x: number; y: number; z: number }, a: number, tall: number) { const t = this.target; return Math.abs(o.y - t.y) < 6 && inCone(eye, o.x, o.z, a, t.x, t.z) && this.foes.clear(o.x, o.y + tall, o.z, t.x, t.y + 1.1, t.z); }

  update(dt: number, look: { x: number; z: number }) {
    if (this.combat.player.busted) { this.clock += dt; return; }
    const { traffic, foes } = this, stars = this.active && !this.combat.player.dead ? this.stars : 0, t = this.target;
    this.clock += dt;
    if (!stars) {
      this.met = false;
      this.heat = this.active ? Math.max(0, this.heat - dt * 1.2) : 0;
      if (traffic.chase) this.stand();
      return;
    }
    traffic.chase ??= (d, step) => this.pursue(d, step);
    // ¿lo ve alguien?
    if ((this.watch -= dt) <= 0) {
      this.watch = 0.25;
      let seen = false;
      for (const d of traffic.drivers) if (d.cop) {
        const c = d.car, away = Math.hypot(c.x - t.x, c.z - t.z), eyes = this.sees(IN_CAR, c, c.heading, 1.2);
        // con aviso de un compañero sabe hacia dónde ir, pero solo cuenta como visto lo que cae en su cono
        d.cop.eyes = eyes; d.cop.see = eyes || (this.hidden < 2 && away < 85 && Math.abs(c.y - t.y) < 6 && foes.clear(c.x, c.y + 1.2, c.z, t.x, t.y + 1.1, t.z)); seen ||= eyes; c.siren = true;
      }
      for (const p of this.agents()) {
        if (!p.foe) { p.foe = foes.make(true, this.pick(stars), traffic.cars.find((c) => PATROL.has(c.kind) && !c.driver && !c.wreck && Math.hypot(c.x - p.x, c.z - p.z) < 25) ?? null); p.seat = undefined; }
        // si la cosa se pone seria, guardan la porra
        if ((stars > 2 || this.combat.deadly) && p.foe.arm === ARMS.porra) p.foe.arm = ARMS[this.pick(Math.max(3, stars))];
        seen ||= p.down <= 0 && p.foe.eyes;
      }
      // aunque lo pierdan de vista, unos segundos saben por la radio por dónde va
      if (seen || !this.met || this.hidden < 3) { this.met ||= seen; if (seen) this.hidden = 0; this.known = { x: t.x, z: t.z }; this.hunt = this.known; }
    }
    this.hidden += dt * (this.met ? 1 : 0.35);
    // el tiempo justo fuera de los conos y se ha librado del todo
    if (this.hidden > ESCAPE[stars]) { this.heat = this.hidden = 0; return; }
    // sin pistas, se busca cada vez más lejos de donde se le vio
    if ((this.stale -= dt) <= 0) {
      this.stale = (this.met && this.hidden > 5) ? 6 : 0.7;
      if (this.met && this.hidden > 5) { const a = Math.random() * 6.28, r = 15 + this.hidden * 4; this.hunt = { x: this.known.x + Math.cos(a) * r, z: this.known.z + Math.sin(a) * r }; }
      this.survey();
    }
    if ((this.timer -= dt) <= 0) {
      this.timer = EVERY[stars] * ((this.met && this.hidden > 5) ? 2.5 : 1);
      // la patrulla que se ha quedado muy atrás deja su puesto a otra más cercana
      traffic.drivers = traffic.drivers.filter((d) => { const c = d.car, late = d.cop && Math.hypot(c.x - t.x, c.z - t.z) > 150 && unseen(c.x - t.x, c.z - t.z, look); if (late) traffic.cars.splice(traffic.cars.indexOf(c), 1); return !late; });
      const cars = traffic.drivers.filter((d) => d.cop).length, agents = this.agents().length;
      if (cars < CARS[stars] && agents + cars * 2 < AGENTS[stars] + 1) this.send(stars, look);
      // los coches que se quedaron vacíos atrás se retiran
      for (let i = traffic.cars.length - 1; i >= 0; i--) { const c = traffic.cars[i]; if (PATROL.has(c.kind) && !c.driver && !c.player && Math.hypot(c.x - t.x, c.z - t.z) > 70 && unseen(c.x - t.x, c.z - t.z, look) && !traffic.people.some((p) => p.foe?.home === c && !p.dead)) traffic.cars.splice(i, 1); }
    }
  }

  private pick(stars: number) { const a = ARSENAL[stars]; return a[Math.floor(Math.random() * a.length)]; }

  /** Se acabó la persecución: los agentes a pie siguen su ronda y los coches apagan la sirena. */
  private stand() {
    this.traffic.chase = null;
    for (const p of this.traffic.people) if (p.foe?.cop) { p.foe = undefined; p.fear = 0; const n = this.world.streets.nearest(p.x, p.z, 200); if (n) { p.e = n.e; p.s = n.s; p.side = Math.sign(n.side) || 1; } }
    for (const d of this.traffic.drivers) if (d.cop) { d.cop = patrolState(); this.snap(d); }
    for (const c of this.traffic.cars) c.siren = false;
  }

  /** Distancia por la calle desde cada cruce hasta el punto buscado (Dijkstra). */
  private survey() {
    const { x, z } = this.hunt;
    if (Math.hypot(x - this.from.x, z - this.from.z) < 6) return;
    const n = this.world.streets.nearest(x, z, 160, (e) => ROAD.test(e.c));
    if (!n) return;
    this.from = { x, z }; this.goal = { e: n.e, s: n.s };
    const { far } = this, heap: [number, number][] = [];
    const push = (d: number, id: number) => { if (d >= far[id]) return; far[id] = d; let i = heap.length; heap.push([d, id]); while (i && heap[(i - 1) >> 1][0] > heap[i][0]) { const j = (i - 1) >> 1; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; } };
    far.fill(Infinity); push(n.s, n.e.a); push(n.e.len - n.s, n.e.b);
    while (heap.length) {
      const [d, id] = heap[0], last = heap.pop()!;
      if (heap.length) { heap[0] = last; for (let i = 0; ;) { let k = 2 * i + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[k][0] >= heap[i][0]) break; [heap[i], heap[k]] = [heap[k], heap[i]]; i = k; } }
      if (d > far[id]) continue;
      for (const e of this.links[id]) push(d + e.len, e.a === id ? e.b : e.a);
    }
  }

  /** Sentido en el que hay que recorrer una calle para acercarse. */
  private way(e: Street, s: number) { if (this.goal?.e === e) return this.goal.s > s ? 1 : -1; return this.far[e.b] + e.len - s < this.far[e.a] + s ? 1 : -1; }
  private next(node: number, but: Street) { let best: Street | null = null, d = Infinity; for (const e of this.links[node]) { if (e === but) continue; const k = this.goal?.e === e ? Math.abs((e.a === node ? 0 : e.len) - this.goal.s) : e.len + this.far[e.a === node ? e.b : e.a]; if (k < d) { d = k; best = e; } } return best; }
  /** Camino hacia el objetivo desde un punto de una calle, en puntos cada `GAP` metros por el carril derecho. */
  private trace(e: Street, s: number, n: number, off: number): Step[] {
    const list: Step[] = [];
    let dir = this.way(e, s);
    while (list.length < n) {
      if (this.goal?.e === e && Math.abs(this.goal.s - s) < GAP) { list.push({ ...this.world.streets.at(e, this.goal.s), e, s: this.goal.s }); break; }
      s += dir * GAP;
      const over = dir > 0 ? s - e.len : -s, node = dir > 0 ? e.b : e.a;
      if (over > 0) { const to = this.next(node, e); if (!to) break; dir = to.a === node ? 1 : -1; e = to; s = dir > 0 ? Math.min(over, e.len) : Math.max(0, e.len - over); }
      list.push({ ...this.world.streets.at(e, s, dir * Math.min(off, e.w / 4)), e, s });
    }
    return list;
  }
  private path(x: number, z: number) {
    if (Math.hypot(this.hunt.x - x, this.hunt.z - z) < 14) return this.hunt;
    const n = this.goal && this.world.streets.nearest(x, z, 90, (e) => ROAD.test(e.c));
    return (n && this.trace(n.e, n.s, 2, 0)[1]) ?? null;
  }
  private snap(d: Driver) { const n = this.world.streets.nearest(d.car.x, d.car.z, 90, (e) => ROAD.test(e.c)); if (n) { d.e = n.e; d.s = n.s; d.dir = n.e.o ? 1 : Math.cos(wrap(this.world.streets.at(n.e, n.s).a - d.car.heading)) > 0 ? 1 : -1; } }

  /** Ruta que le queda a una patrulla: la recorre punto a punto y la alarga; si se sale de ella, la rehace. */
  private follow(d: Driver) {
    const c = d.car, r = this.routes.get(d) ?? { list: [] as Step[], to: null }, l = r.list;
    this.routes.set(d, r);
    while (l.length > 1 && ((l[0].x - c.x) * c.fx + (l[0].z - c.z) * c.fz < 1 || Math.hypot(l[1].x - c.x, l[1].z - c.z) < Math.hypot(l[0].x - c.x, l[0].z - c.z)) && Math.hypot(l[0].x - c.x, l[0].z - c.z) < 9) l.shift();
    const off = !l.length || Math.hypot(l[0].x - c.x, l[0].z - c.z) > 11;
    if (off) { this.snap(d); r.list = this.trace(d.e, d.s, 14, 1.5); r.to = this.goal; }
    else {
      d.e = l[0].e; d.s = l[0].s;
      if (r.to !== this.goal || l.length < 9) { r.list = [l[0], ...this.trace(l[0].e, l[0].s, 14, 1.5)]; r.to = this.goal; }
    }
    return r.list;
  }

  /** Una patrulla nueva entra por una calle fuera de la vista. */
  private send(stars: number, look: { x: number; z: number }) {
    const t = this.target, { streets, terrain } = this.world, roads = streets.near(this.hunt.x, this.hunt.z, 150).filter((e) => ROAD.test(e.c) && e.c !== "service" && e.len > 14);
    if (!this.goal || !roads.length) return;
    for (let k = 0; k < 24; k++) {
      const e = roads[Math.floor(Math.random() * roads.length)], s = Math.random() * e.len, dir = this.way(e, s), p = streets.at(e, s, dir * Math.min(1.6, e.w / 4)), d = Math.hypot(p.x - t.x, p.z - t.z), road = dir > 0 ? this.far[e.b] + e.len - s : this.far[e.a] + s;
      if (d < 60 || d > 145 || road > 330 || !unseen(p.x - t.x, p.z - t.z, look) || !streets.inside(p.x, p.z) || this.traffic.cars.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 7)) continue;
      const riot = stars > 3 && Math.random() < 0.6, seed = Math.floor(random(++this.seed * 7919)() * 1e6), car = new Vehicle(riot ? "furgon" : "policia", seed, p.x, p.z, p.a + (dir > 0 ? 0 : Math.PI));
      car.driver = copLook(seed, riot); car.mate = copLook(seed + 1, riot); car.parked = false; car.siren = true; car.vf = 10;
      car.y = e.u ? terrain.bare(p.x, p.z) : 999; car.settle(this.world, 0);
      this.traffic.cars.push(car); this.traffic.drivers.push({ car, e, dir, s, stuck: 0, fear: 0, route: random(seed), cop: patrolState() });
      return;
    }
    this.timer = Math.min(this.timer, 0.8);
  }

  /** Persecución en coche: por las calles hasta tenerlo a la vista, y entonces derecho a por él. */
  private pursue(d: Driver, dt: number) {
    const c = d.car, k = d.cop!, own = this.combat.own, t = this.target, dx = t.x - c.x, dz = t.z - c.z, away = Math.hypot(dx, dz), stars = this.stars;
    c.siren = true; d.stuck = 0;
    if (k.wait > 0) { k.wait -= dt; if (this.traffic.people.some((p) => p.foe?.home === c && !p.dead && Math.hypot(p.x - c.x, p.z - c.z) < 14)) { c.step(dt, { gas: 0, steer: 0, brake: true }, this.world); return; } k.wait = 0; }
    // a pie o parado: se bajan
    const stop = !own || own.speed < 2.5;
    k.halt = stop && k.see && away < (own ? 11 : 17) ? k.halt + dt : 0;
    if (k.halt > 0.15 && c.speed < 3.5) { this.dismount(d); return; }
    if ((k.check -= dt) <= 0) { k.check = 0.25; k.direct = k.see && away < 40 && Math.abs(t.y - c.y) < 2 && this.foes.clear(c.x, c.y + 0.5, c.z, t.x, t.y + 0.5, t.z); }
    const route = this.follow(d), last = route[route.length - 1];
    // llega al final de la calle y sigue sin verlo: a pie
    if (stop && !k.direct && away < 55 && route.length < 4 && last && Math.hypot(last.x - c.x, last.z - c.z) < 9) { this.dismount(d); return; }
    const lead = own ? Math.min(0.8, away / 30) : 0, reach = 3.5 + c.vf * 0.38, near = k.direct ? { x: t.x + (own ? own.fx * own.vf * lead : 0), z: t.z + (own ? own.fz * own.vf * lead : 0) } : route.find((p) => Math.hypot(p.x - c.x, p.z - c.z) > reach) ?? last ?? t;
    const err = wrap(Math.atan2(-(near.x - c.x), -(near.z - c.z)) - c.heading);
    let speed = (15 + stars * 1.8) * (1 - Math.min(0.75, Math.abs(err) * 0.9)), steer = clamp(-err * 2.6, -1, 1);
    // frena a tiempo para cada curva, según lo cerrada que sea y lo que falta para llegar
    if (!k.direct) for (let i = 2, room = GAP; i < route.length; i++, room += GAP) {
      const [a, b, o] = [route[i - 2], route[i - 1], route[i]], turn = Math.abs(wrap(Math.atan2(o.x - b.x, o.z - b.z) - Math.atan2(b.x - a.x, b.z - a.z)));
      if (turn > 0.15 && Math.hypot(o.x - b.x, o.z - b.z) > 1) speed = Math.min(speed, Math.sqrt(46 / turn + 14 * room));
    }
    if (k.direct) speed = own ? Math.max(speed, Math.min(c.spec.top, own.speed + 7)) * (Math.abs(err) > 1 ? 0.35 : 1) : Math.min(speed, Math.sqrt(Math.max(0, away - 8) * 9));
    if (own && stop && away < 13) speed = Math.min(speed, Math.max(0, away - 7));
    // esquiva lo que tiene delante, y frena por la gente
    const see = 4 + c.vf * 0.9, sight = (x: number, z: number) => { const ox = x - c.x, oz = z - c.z; return { f: ox * c.fx + oz * c.fz, r: -ox * c.fz + oz * c.fx }; };
    for (const o of this.traffic.cars) {
      if (o === c || o === own || Math.abs(o.y - c.y) > 2) continue;
      const { f, r } = sight(o.x, o.z), wide = c.radius + o.radius + 0.5;
      if (f > 0 && f < see + o.spec.length / 2 && Math.abs(r) < wide) { steer = clamp(steer + (r > 0 ? -1 : 1) * (1 - Math.abs(r) / wide) * 1.3, -1, 1); if (f < c.spec.length + 1 + c.vf * 0.4) speed = Math.min(speed, 5 + Math.max(0, o.vf)); }
    }
    for (const p of this.traffic.people) { if (p.dead) continue; const { f, r } = sight(p.x, p.z); if (f > 0 && f < see + 2 && Math.abs(r) < c.radius + 0.5) speed = Math.min(speed, Math.max(p.foe ? 0 : 4, (f - 4) * 1.4)); }
    // atascado: marcha atrás girando hacia el otro lado; si no hay manera, siguen a pie
    if (k.back > 0) { k.back -= dt; c.step(dt, { gas: -0.8, steer: -steer, brake: false }, this.world); return; }
    k.jam = c.speed < 0.8 && speed > 1.5 ? k.jam + dt : Math.max(0, k.jam - dt * 0.5);
    if (k.jam > 1) { k.jam = 0; k.back = 1.1 + Math.random() * 0.6; if (++k.tries > 3 && away < 60) { this.dismount(d); return; } }
    if (c.speed > 6) k.tries = 0;
    const diff = speed - c.vf;
    c.step(dt, { gas: clamp(diff * (diff > 0 ? 0.6 : 0.35), -1, 1), steer, brake: speed < 0.3 && c.vf < 5 }, this.world);
  }

  private dismount(d: Driver) {
    const c = d.car, { traffic, foes } = this;
    traffic.drivers.splice(traffic.drivers.indexOf(d), 1);
    [c.driver, c.mate].forEach((look, i) => {
      if (!look) return;
      const p = traffic.drop(c, look, d, i ? 1 : -1); p.down = p.low = p.vx = p.vz = 0; p.hp = c.kind === "furgon" ? 150 : 100;
      p.foe = foes.make(true, this.pick(this.stars), c);
    });
    c.driver = c.mate = null; c.vf = c.vl = 0;
  }

  private board(p: Person, car: Vehicle) {
    if (car.driver && car.mate) { p.foe!.home = null; return; }
    this.traffic.people.splice(this.traffic.people.indexOf(p), 1);
    if (car.driver) { car.mate = p.look; return; }
    car.driver = p.look; car.parked = false;
    const d: Driver = { car, e: p.e, dir: 1, s: 0, stuck: 0, fear: 0, route: random(++this.seed), cop: { ...patrolState(), wait: 2.5 } };
    this.snap(d); this.traffic.drivers.push(d);
  }

  /** Coches y agentes que lo persiguen, para el radar. */
  marks(): Mark[] {
    if (!this.stars) return [];
    const { player } = this.combat, mark = (o: { x: number; y: number; z: number }, a: number, eye: Eye, tall: number, sees: boolean, blind = false): Mark => ({ x: o.x, z: o.z, sees, cone: blind || Math.hypot(o.x - player.x, o.z - player.z) > 210 ? [] : this.outline(o, a, eye, tall) });
    return [...this.traffic.drivers.filter((d) => d.cop).map((d) => mark(d.car, d.car.heading, IN_CAR, 1.2, d.cop!.eyes)), ...this.agents().map((p) => mark(p, p.a, ON_FOOT, 1.5, !!p.foe?.eyes, p.down > 0))];
  }
  private outline(o: { x: number; y: number; z: number }, a: number, { range, half }: Eye, tall: number) {
    const N = 10, y = o.y + tall;
    return Array.from({ length: N + 1 }, (_, i) => { const t = a - half + (2 * half * i) / N, dx = -Math.sin(t) * range, dz = -Math.cos(t) * range, k = this.world.walls.shot(o.x, y, o.z, o.x + dx, y, o.z + dz); return { x: o.x + dx * k, z: o.z + dz * k }; });
  }
  sirens() { return this.traffic.cars.filter((c) => c.siren && c.driver); }

  draw() {
    let n = 0;
    for (const c of this.traffic.cars) {
      if (!c.siren || c.wreck || n >= LAMPS) continue;
      const van = c.kind === "furgon", beat = (this.clock * 2.6 + c.paint * 0.13) % 1, side = beat < 0.5 ? -0.36 : 0.36, on = beat % 0.25 < 0.16;
      this.m.compose(this.p.set(c.x, c.y + c.hop, c.z), this.q.setFromEuler(this.e.set(c.pitch, c.heading, c.roll + c.lean)), this.s.set(1, 1, 1));
      this.spill.setMatrixAt(n, this.m);
      this.p.set(side, van ? 2.17 : 1.74, van ? -0.7 : 0.1).applyMatrix4(this.m);
      this.lamps.setMatrixAt(n++, this.m.compose(this.p, this.q, this.s.setScalar(on ? 1 : 0.01)));
    }
    for (const m of [this.lamps, this.spill]) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; }
  }
}
