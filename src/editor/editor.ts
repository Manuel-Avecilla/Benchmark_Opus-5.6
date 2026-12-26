import { forget, formOf, HIGHEST, isClosed, newId, type Bare, type Cap, type Facade, type Feature, type Ground, type Mark, type Bay, type Road, type Shape, type Side, type Street, type Tree, type Zone } from "../map/edits";
import type { Barrier, Car, Plant, Thing } from "../map/compose";
import { keyOf } from "../map/compose";
import { BAYS } from "../map/bays";
import { points } from "../map/section";
import { adrift, FARTHEST, moveTo, offsetAt, steepest, turnAt, type Turn } from "../map/shift";
import { inside, spotOf } from "../map/ramps";
import { along, areaOf, boxOf, lengthOf, mitres, project, rectangle, simplify, slash, slice, within, type Pt } from "../map/shapes";
import { clamp } from "../core/math";
import type { Game } from "../game";
import { figureKind, type Figure } from "../map/figures";
import { figureOf } from "../world/figures";
import { buildingKey, capOf, facade } from "../world/buildings";
import type { Building } from "../world/data";
import { KINDS } from "../world/fences";
import { heirs, LOWEST, planOf, pose, ringsOf, sound, wallsOf } from "../world/reshape";
import { toWorld, VENUES } from "../world/venues";
import type { Dress, Skin } from "../world/skins";
import { Orbit } from "./camera";
import { carRow, clearRow, cm, Doc, gap, restore, sameStreet, sweep, tidy, type Broom } from "./doc";
import { Models } from "./models";
import { slotAt, under, vacancy, vacate, type Slot } from "./parking";
import { mount, resit, stamp, stamps } from "./stamps";
import { Workshop } from "./workshop";
import { foot, halve, heal, hook, link, split, trimmed, twirl, type Hook } from "./roads";
import { SHORTEST } from "../map/graph";
import { SIGNS, TOOLS, TREES, type Tool } from "./names";
import { Overlay } from "./overlay";
import { Panel } from "./panel";
import { Photo } from "./photo";
import { facing, Finder, linePoints, type Kind, type Pick } from "./pick";

/** Lo seleccionado: un cambio, por su identificador, o un elemento del mapa, por su clave. */
export interface Sel { t: Feature["t"] | "coche"; id?: string; key?: string; /** Dónde se ha hecho clic. */ at: Pt; /** Pared de un edificio. */ edge?: number }
/** Asa que se puede arrastrar: vértice, punto nuevo entre dos, radio, giro o borde de una calle. */
export type Grip = { k: "punto" | "medio"; i: number } | { k: "radio" | "giro" } | { k: "calzada" | "acera"; side: 1 | -1 } | { k: "eje" } | /** Giro de una calle, y alto de un tejado. */ { k: "timon" | "cumbre" } | /** Giro y altura de un edificio. */ { k: "rumbo" | "nivel" } | /** Medidas de una pegatina o de un vado. */ { k: "ancho" | "largo" } | /** Principio o final de una calle. */ { k: "punta"; end: 0 | 1 } | /** De un edificio: contorno y número de esquina o de pared. */ { k: "esquina" | "pared"; ring: number; i: number };
/** Un lado de la calle con sus medidas a la vista. */
export interface Half { bay: Bay; walk: number }
export interface Section { x: number; z: number; nx: number; nz: number; w: number; r: Half; l: Half; deep: (h: Half) => number; /** Metros recorridos, y lo que está apartada ahí. */ s: number; off: number }

/** Con qué dibuja cada herramienta. */
const options = {
  muro: 4, /** Alto de los muros nuevos; 0, el de su tipo. */ alto: 0, suelo: "acera" as Ground, forma: "zona" as "zona" | "franja", ancho: 2, lado: 0, pista: "#5d744a", /** Tono de cada suelo, si no es el de serie. */ tonos: {} as Partial<Record<Ground, string>>, aparcar: "bateria" as Exclude<Bay, "no"> | "recinto" | "quitar", llenas: 0.8, vuelta: false,
  arbol: 1, copa: TREES[1][1], paso: 8, objeto: "contenedor", figura: "", pegar: stamps, giro: 0, hueco: 2.2, marca: "discontinua" as Mark, accion: "vaciar" as "vaciar" | "original",
  limpiar: { muros: true, arboles: true, objetos: true, coches: true, marcas: true, suelo: false } as Broom,
  goma: { r: 1.5, fila: true, tramo: false, calles: false, edificios: false, que: { muros: true, arboles: true, objetos: true, coches: true, marcas: true, suelo: false } as Broom },
  pincel: { k: "acera" as Ground | "original", r: 1.5, m: {} as Partial<Record<Ground, number>>, punta: "redonda" as "redonda" | "cuadrada", figura: "libre" as "libre" | "linea" | "relleno" | "borde", eje: "calle" as "calle" | "vista" },
  edificio: { parte: "modelo" as "modelo" | "win" | "low" | "bay" | "color" | "tejado" | "cubierta" | "forma", pared: false, punto: "pared" as "pared" | "esquina" }, trazar: false, /** Se están eligiendo dos calles para unirlas. */ unir: false, tramo: "todo" as "todo" | "aqui", /** Metros que gira una parte de una calle. */ trozo: 40, via: { w: 6, bay: "no" as Bay, walk: 2 },
};
export type Options = typeof options;
const VIEWED = "quinto-editor", SNAP = 10;
/** Cambios que matizan un elemento del mapa en lugar de relevarlo: se guardan con su clave. */
const tied = (f: { t: Feature["t"] | "coche" }) => f.t === "calle" || f.t === "edificio";
/** Lo que tiene su sitio y no se arrastra. */
const still = (f: { t: Feature["t"] | "coche" }) => tied(f) || f.t === "via" || f.t === "corte";
const PICKS: Partial<Record<Tool, Kind[]>> = { elegir: ["nudo", "muro", "arbol", "objeto", "coche", "zona", "edificio", "calle"], edificio: ["edificio"], calle: ["nudo", "calle"], hueco: ["muro"] };

/** Un edificio sin nada de lo que toca a su forma. */
const bareOf = ({ plan: _, move: _a, turn: _b, high: _c, lift: _d, foot: _e, cap: _f, gone: _g, ...rest }: Facade) => rest;
/** Un edificio con la planta y el sitio dados. */
const place = (f: Facade, s: Shape): Facade => {
  const rest = bareOf(f), tiny = (v = 0) => (Math.abs(v) < 0.01 ? undefined : cm(v)), { move } = s;
  return { ...rest, id: f.id || newId(), ...formOf({ ...s, move: move && Math.hypot(...move) > 0.01 ? [cm(move[0]), cm(move[1])] : undefined, high: tiny(s.high), lift: tiny(s.lift), turn: tiny(s.turn) }) };
};
/** Ángulo en grados, de −180 a 180. */
const round = (a: number) => Math.round((((a % 360) + 540) % 360 - 180) * 10) / 10;
/** Centro de masas de un contorno. */
const middle = (r: Pt[]): Pt => { let x = 0, z = 0, k = 0; const [o] = r; r.forEach((p, i) => { const q = r[(i + 1) % r.length], c = (p[0] - o[0]) * (q[1] - o[1]) - (q[0] - o[0]) * (p[1] - o[1]); k += c; x += (p[0] + q[0] - 2 * o[0]) * c; z += (p[1] + q[1] - 2 * o[1]) * c; }); return [o[0] + x / (3 * k), o[1] + z / (3 * k)]; };
/** Lo menos que asoma del suelo un edificio al bajarlo, y lo más que se eleva. */
const SHOWN = 0.5, SOARING = 40;
export class Editor {
  readonly orbit: Orbit; readonly photo: Photo; readonly doc: Doc; readonly models: Models; readonly finder: Finder;
  readonly opt = options;
  readonly overlay: Overlay; private panel: Panel;
  tool: Tool = "elegir"; sel: Sel | null = null; hover: Pick | null = null; grip: Grip | null = null; /** Vértice activo, y su contorno en un edificio. */ vertex = -1; ring = 0;
  /** Líneas a medio trazar, posición del cursor ajustada y a qué se ha ajustado. */
  draft: Pt[] = []; cursor: Pt | null = null; snapped = false;
  /** Cambio en curso, que aún no está en el mapa. */
  temp: Feature | null = null;
  note = "";
  press: { x: number; y: number; button: number; at: Pt | null; /** Altura a la que se arrastra, si no es la del suelo. */ level?: number; moved: boolean; act: "nada" | "mover" | "girar" | "asa" | "pasear" | "hilera" | "frotar" | "tachar"; from?: Feature } | null = null;
  private mouse = { x: 0, y: 0, shift: false, alt: false };
  private keys = new Set<string>(); private listening = new AbortController();
  private before = { hour: 10, near: 0, far: 0 };
  onExit: () => void = () => {}; onPlay: (at: { x: number; z: number }) => void = () => {};

  constructor(readonly game: Game, readonly root: HTMLElement) {
    const { world } = game;
    this.orbit = new Orbit(game.camera, world.terrain); this.finder = new Finder(world, this.orbit); this.photo = new Photo(world.info, world.terrain); this.models = new Models(world.terrain, world.textures);
    this.doc = new Doc(world.edits, world.project);
    this.overlay = new Overlay(this); this.panel = new Panel(this);
    root.append(this.overlay.canvas, this.panel.root);
    this.doc.onChange = () => { this.temp = null; void world.edit(this.doc.now); if (this.sel && !this.view()) this.select(null); this.hover = null; this.panel.draw(); };
    this.photo.onChange = () => this.panel.status();
    this.stale = world.stale;
  }
  /** El borrador partió de un mapa del proyecto que ya no es el que hay. */
  stale: boolean;

  get world() { return this.game.world; }
  /** Metros que ocupa un píxel a la distancia a la que se mira. */
  get scale() { return (2 * this.orbit.dist * Math.tan((this.game.camera.fov * Math.PI) / 360)) / innerHeight; }

  open(at?: { x: number; z: number }) {
    const { game, orbit } = this;
    this.root.hidden = false; game.halt(); game.editor = this;
    const { fog } = game.light;
    this.before = { hour: game.light.hour, near: fog.near, far: fog.far };
    game.light.set(13);
    this.world.group.add(this.models.group, this.photo.group);
    if (at) Object.assign(orbit, { x: at.x, z: at.z, dist: 120 });
    else try { const v = JSON.parse(localStorage.getItem(VIEWED) ?? "null"); if (v && Object.values(v).every(Number.isFinite)) Object.assign(orbit, v); else Object.assign(orbit, { x: -120, z: 0, dist: 260 }); } catch { /* sin memoria se empieza por el centro */ }
    this.listen(); this.panel.draw();
  }

  close() {
    const { game, world } = this, { fog } = game.light;
    this.workshop?.close(); this.listening.abort(); this.keys.clear(); this.press = null; this.cancel();
    game.editor = null; game.light.set(this.before.hour); fog.near = this.before.near; fog.far = this.before.far;
    world.reach = 1; game.traffic.parked.far = 170; this.panel.layers(true); this.photo.on = false;
    world.group.remove(this.models.group, this.photo.group);
    const { x, z, dist, yaw, pitch } = this.orbit;
    try { localStorage.setItem(VIEWED, JSON.stringify({ x, z, dist, yaw, pitch })); } catch { /* solo es comodidad */ }
    this.root.hidden = true;
  }
  exit() { this.close(); this.onExit(); }
  play() { const { x, z } = this.orbit; this.close(); this.onPlay({ x, z }); }

  update(dt: number) {
    const { orbit, game, world } = this, held = (...k: string[]) => k.some((c) => this.keys.has(c)), pace = orbit.dist * 0.9 * dt * (held("ShiftLeft", "ShiftRight") ? 2.2 : 1);
    const right = +held("KeyD", "ArrowRight") - +held("KeyA", "ArrowLeft"), ahead = +held("KeyW", "ArrowUp") - +held("KeyS", "ArrowDown"), turn = +held("KeyE") - +held("KeyQ");
    if (right || ahead) orbit.slide(right * pace, ahead * pace);
    if (turn) orbit.turn(turn * dt * -260, 0);
    const { west, north, size } = world.info;
    orbit.apply(dt, { x0: west, z0: north, x1: west + size[0], z1: north + size[1] });
    if ((right || ahead || turn) && !this.press) this.point();
    const { fog } = game.light, far = Math.max(1, orbit.dist / 160);
    fog.near = 260 * far; fog.far = 1100 * far;
    world.reach = Math.max(1, orbit.dist / 90); game.traffic.parked.far = clamp(orbit.dist * 1.3, 170, 420);
    game.focus.set(orbit.x, world.terrain.bare(orbit.x, orbit.z), orbit.z);
    this.photo.update(orbit.x, orbit.z, orbit.dist);
    this.overlay.draw();
  }

  // ——— selección ———

  /** Cambio que hay detrás de lo seleccionado. Si es un elemento del mapa sin tocar, uno equivalente con el identificador vacío. */
  view(sel = this.sel): Feature | null {
    if (!sel || sel.t === "coche") return null;
    if (this.temp && this.sel === sel) return this.temp;
    if (sel.t === "calle") return (this.doc.now.add.find((f) => f.t === "calle" && f.key === sel.key) ?? (this.world.composer.lane(sel.key!) ? { id: "", t: "calle", key: sel.key! } : null));
    if (sel.t === "edificio") return this.doc.now.add.find((f) => f.t === "edificio" && f.key === sel.key) ?? { id: "", t: "edificio", key: sel.key! };
    if (sel.id) return this.doc.get(sel.id) ?? null;
    const { fences, trees, things } = this.world.scene, by = <T extends { key: string }>(l: T[]) => l.find((o) => o.key === sel.key);
    if (sel.t === "muro") { const o = by(fences); return o ? { id: "", t: "muro", k: o.k, p: linePoints(o.p) } : null; }
    if (sel.t === "arbol") { const o = by(trees); return o ? { id: "", t: "arbol", k: o.k, x: o.x, z: o.z, r: o.r } : null; }
    const o = by(things);
    return o ? { id: "", t: "objeto", k: o.k, x: o.x, z: o.z, a: o.a } : null;
  }
  private toSel(p: Pick, at: Pt): Sel {
    if (p.t === "zona" || p.t === "nudo") return { t: p.o.t, id: p.o.id, at };
    if (p.t === "coche") return { t: "coche", key: p.o.key, at };
    if (p.t === "calle") return p.id ? { t: "via", id: p.id, at } : { t: "calle", key: keyOf.road(p.o, 10), at };
    if (p.t === "edificio") return { t: "edificio", key: buildingKey(p.o), at, edge: p.edge };
    const { key, id } = p.o;
    return id ? { t: p.t, id, at } : { t: p.t, key, at };
  }
  /** El cambio al que señala el cursor, para resaltarlo. */
  viewOf(p: Pick): Feature | null { return p.t === "coche" ? null : this.view(this.toSel(p, [0, 0])); }

  select(sel: Sel | null) { this.sel = sel; this.cutting = false; this.other = null; this.vertex = -1; this.grip = null; this.temp = null; this.models.show(); this.panel.draw(); }
  use(tool: Tool) { this.cancel(); this.hooked = null; if (tool !== "calle" || this.tool !== "calle") this.opt.unir = false; this.cutting = false; this.other = null; this.tool = tool; if (tool !== "elegir" && !(tool === "calle" && (this.sel?.t === "calle" || this.sel?.t === "via")) && !(tool === "edificio" && this.sel?.t === "edificio")) this.sel = null; this.style = null; this.last = null; this.hover = null; this.note = ""; this.point(); this.panel.draw(); }
  private cancel() { this.draft = []; this.temp = null; this.grip = null; this.models.show(); }

  /** Cambia lo seleccionado. A un elemento del mapa lo releva desde aquí un cambio propio. */
  commit(f: Feature) {
    const s = this.sel, fresh = !f.id, next = { ...f, id: f.id || newId() } as Feature;
    this.temp = null; this.models.show();
    if (s) this.sel = { ...s, t: next.t, id: next.id };
    this.doc.put(next, fresh && !tied(f) ? s?.key : undefined);
    if (this.sel && !tied(next)) this.sel = { ...this.sel, key: undefined };
  }
  /** Enseña un cambio sin aplicarlo todavía. */
  preview(f: Feature) { this.temp = f; this.ghost(f); }
  /** Muestra en el mapa la pieza que se está moviendo o colocando. */
  private ghost(f: Feature | null) {
    if (f?.t === "muro") this.models.show({ fences: [barrier(f.k, f.p, f.h)] });
    else if (f?.t === "arbol") this.models.show({ trees: [{ ...f, key: "", seed: 1 }] });
    else if (f?.t === "objeto") this.models.show({ things: [{ ...f, key: "" }] });
    else if (f?.t === "pegatina" || f?.t === "rampa") this.models.show({ decals: [f] });
    else this.models.show();
  }

  erase() {
    const { sel } = this, f = this.view();
    if (!sel) return;
    if (f?.t === "edificio" && this.molding) {
      const plan = this.plan(f), r = plan[this.ring];
      if (this.vertex >= 0) { if (r?.length > 3) this.settle(f, { plan: plan.map((q, k) => (k === this.ring ? r.filter((_, i) => i !== this.vertex) : q)) }); return; }
    }
    if (f?.t === "edificio") { if (!f.gone) this.raze(f); return; }
    if (f?.t === "calle") { if (!f.gone) this.commit({ ...f, gone: "tierra" }); return; }
    if (f?.t === "corte") { this.sel = null; this.doc.set(heal(this.doc.now, this.world.composer, f)); return; }
    if (sel.t === "coche") { this.vacate(); return; }
    if (f && "p" in f && this.vertex >= 0 && f.p.length > (isClosed(f) ? 3 : 2)) { const i = this.vertex; this.vertex = -1; this.commit({ ...f, p: f.p.filter((_, k) => k !== i) } as Feature); return; }
    this.sel = null;
    if (sel.id) this.doc.remove(sel.id); else this.doc.drop(sel.key!);
  }
  copy() {
    const f = this.view(), d = 2;
    if (!f || f.t === "calle" || f.t === "edificio" || f.t === "corte" || f.t === "union" || f.t === "plaza") return;
    const next = { ...f, id: newId(), ...("p" in f ? { p: tidy(f.p.map(([x, z]): Pt => [x + d, z + d])) } : { x: cm(f.x + d), z: cm(f.z + d) }) } as Feature;
    this.sel = { t: next.t, id: next.id, at: this.sel!.at };
    this.doc.put(next);
  }
  discard() { forget(); this.stale = false; this.doc.set(this.world.project); }

  // ——— edificios ———

  /** Edificio seleccionado. */
  get building() {
    if (this.sel?.t !== "edificio") return undefined;
    const b = this.world.building(this.sel.key!);
    return b && this.temp?.t === "edificio" ? this.world.mould(b, this.temp) : b;
  }
  /** Paredes a las que afecta lo que se elija, o nada si es a todo el edificio. */
  walls(b: Building) { const { edge = -1 } = this.sel!; return this.opt.edificio.pared && edge >= 0 ? facing(b, edge) : null; }
  dress(f: Facade, change: Skin) {
    const only = this.walls(this.building!);
    this.commit(only ? { ...f, sides: { ...f.sides, ...Object.fromEntries(only.map((e) => [e, { ...f.sides?.[e], ...change }])) } } : { ...f, ...change });
  }
  /** Aspecto que se está copiando de un edificio a otros. */
  style: Dress | null = null;
  /** Aspecto completo de un edificio, para ponérselo a otro. */
  look(b: Building, f: Facade): Dress {
    const { id: _, t: _a, key: _b, sides: _c, ...own } = bareOf(f), look = own.look ?? b.l, now = facade(b, own);
    if (look) return { ...own, look, wall: now.wall };
    return { ...own, win: now.win, ...(now.low ? { low: now.low } : {}), bay: now.bay, wall: now.wall, base: now.base };
  }
  /** Pone el mismo aspecto a varios edificios de una vez. */
  wear(list: Building[], d: Dress) {
    const keys = new Set(list.map(buildingKey)), old = new Map(this.doc.now.add.flatMap((f) => (f.t === "edificio" && keys.has(f.key) ? [[f.key, { id: f.id, ...formOf(f) }] as const] : [])));
    this.doc.set({ ...this.doc.now, add: [...this.doc.now.add.filter((f) => !(f.t === "edificio" && keys.has(f.key))), ...[...keys].map((key): Feature => ({ ...d, id: newId(), ...old.get(key), t: "edificio", key }))] });
  }

  /** Se está dando forma al edificio seleccionado: sus asas están a la vista. */
  get molding() { return this.sel?.t === "edificio" && this.opt.edificio.parte === "forma" && (this.tool === "elegir" || this.tool === "edificio"); }
  /** Se está trazando la línea por la que se recorta. */
  cutting = false;
  /** El trozo que se ha quitado en el último recorte, por si era ese el que había que dejar. */
  other: { key: string; plan: Pt[][] } | null = null;
  /** Contornos de un edificio donde los pone el mapa, sin contar lo que se ha movido. */
  plan(f: Facade): Pt[][] { return planOf(this.world.building(f.key)!, f); }
  /** Pone a un edificio otra planta o lo cambia de sitio, y con él lo que tiene encima. */
  settle(f: Facade, s: Shape): boolean {
    const b = this.world.building(f.key)!, { sides, ...rest } = f, was = this.plan(f), plan = s.plan?.map(tidy), next: Shape = { ...formOf(f), ...s, ...(plan ? { plan } : {}) };
    this.temp = null;
    if (plan && !sound(plan)) { this.say("Así no se puede: las paredes se cruzan o el edificio queda demasiado pequeño"); this.panel.draw(); return false; }
    // cada pared con aspecto propio lo conserva aunque cambie de número
    let own = sides;
    if (sides && plan) { const from = heirs(wallsOf(plan), wallsOf(was)); own = Object.fromEntries(from.flatMap((k, i) => (sides[k] ? [[i, sides[k]]] : []))); }
    const list = [place({ ...rest, ...(own && Object.keys(own).length ? { sides: own } : {}) }, next)];
    if ("move" in s) list.push(...this.follow(b, f, next));
    if (plan && wallsOf(plan).length !== wallsOf(was).length) { this.vertex = -1; if (this.sel) this.sel = { ...this.sel, edge: -1 }; }
    this.other = null;
    this.doc.merge(list);
    return true;
  }
  private facadeOf(b: Building) { return this.view({ t: "edificio", key: buildingKey(b), at: [0, 0] }) as Facade; }
  /** Lo que va encima de un edificio, o debajo, llevado con él cuando cambia de sitio o gira. */
  private follow(b: Building, was: Shape, now: Shape): Facade[] {
    const from = pose(b, was), to = pose(b, now), by = (now.turn ?? 0) - (was.turn ?? 0);
    return this.world.stack(b).filter((o) => o !== b).map((o) => { const g = this.facadeOf(o), at = pose(o, g), c = to.to(from.back(at.to(at.mid))); return place(g, { ...formOf(g), turn: round((g.turn ?? 0) + by), move: [c[0] - at.mid[0], c[1] - at.mid[1]] }); });
  }
  /** Punto del suelo o de la cubierta, en la planta original de un edificio. */
  private back(f: Facade, p: Pt) { return pose(this.world.building(f.key)!, f).back(p); }
  /** Centro de un edificio donde está ahora: no cambia al girarlo. */
  private heart(f: Facade): Pt { return pose(this.world.building(f.key)!, f).to(middle(this.plan(f)[0])); }
  /** Giro y sitio de un edificio que gira sobre su centro hasta quedar a `turn` grados de su dirección original. */
  private swung(f: Facade, turn: number): Required<globalThis.Pick<Shape, "turn" | "move">> {
    const b = this.world.building(f.key)!, c = middle(this.plan(f)[0]), at = pose(b, f).to(c), to = pose(b, { turn }).to(c), move: Pt = [at[0] - to[0], at[1] - to[1]];
    turn = round(turn);
    return { turn, move: !turn && Math.hypot(...move) < 0.03 ? [0, 0] : move };
  }
  /** Gira un edificio, y con él lo que tiene encima. Sin `done`, solo lo enseña. */
  swing(f: Facade, turn: number, done: boolean) {
    const s = this.swung(f, turn);
    if (done) this.settle(f, s); else this.preview({ ...f, ...s });
  }
  /** Lo que se puede bajar y subir un edificio respecto a su altura original. */
  reachOf(f: Facade): [number, number] { return [Math.min(f.lift ?? 0, SHOWN - this.tallness(this.world.building(f.key)!)), SOARING]; }
  /** Sube o baja un edificio entero, y con él lo que tiene encima. Sin `done`, solo lo enseña. */
  raise(f: Facade, lift: number, done: boolean) {
    lift = cm(clamp(lift, ...this.reachOf(f)));
    if (!done) { this.preview({ ...f, lift }); return; }
    this.temp = null;
    this.doc.merge([place(f, { ...formOf(f), lift, foot: lift > 0 ? f.foot : undefined }), ...this.hoist(this.world.building(f.key)!, lift - (f.lift ?? 0))]);
  }
  /** Lo que hay sobre un edificio, subido unos metros. */
  private hoist(b: Building, by: number) { return this.resting(b).map((o) => { const g = this.facadeOf(o); return place(g, { ...formOf(g), lift: (g.lift ?? 0) + by }); }); }
  /** Cuerpos apoyados en la cubierta de otro. */
  private resting(b: Building) { return this.world.stack(b).filter((o) => o !== b && o.b !== undefined && o.b > (b.b ?? b.sill ?? b.g) + 1); }

  /** Alto de un edificio, del suelo o de donde se apoya a su punto más alto sin contar el tejado. */
  tallness(b: Building) { return cm(b.t - (b.sill === undefined ? 0 : b.sill - (b.from ?? b).g) - (b.b ?? ringsOf(b)[0].reduce((s, [x, z], _, r) => s + this.world.terrain.bare(x, z) / r.length, 0))); }
  /** Lo más bajo que puede quedar un edificio: si se ha hundido, tiene que seguir asomando. */
  lowest(f: Facade) { return this.world.building(f.key)!.b === undefined ? Math.max(LOWEST, SHOWN - (f.lift ?? 0)) : 0.3; }
  /** Le da a un edificio otro alto; lo que tiene encima sube o baja con él. Sin `done`, solo lo enseña. */
  grow(f: Facade, to: number, done: boolean) {
    const b = this.world.building(f.key)!, by = Math.max(to, this.lowest(f)) - this.tallness(b), high = (f.high ?? 0) + by;
    if (!done) { this.preview({ ...f, high }); return; }
    this.temp = null;
    this.doc.merge([place(f, { ...formOf(f), high }), ...this.hoist(b, by)]);
  }
  /** Tejado de un edificio: el que se le ha puesto o, si no, el que trae. */
  capOf(f: Facade): Cap { return f.cap ?? capOf(this.world.mould(this.world.building(f.key)!, { ...f, turn: undefined })); }
  /** Le pone a un edificio otro tejado o, sin él, le devuelve el suyo. Sin `done`, solo lo enseña. */
  roof(f: Facade, cap: Cap | undefined, done: boolean) {
    if (!done) { this.preview({ ...f, cap }); return; }
    this.temp = null;
    this.doc.merge([place(f, { ...formOf(f), cap })]);
  }
  /** Se le está dando forma a un tejado: su asa está a la vista. */
  get roofing() { return this.sel?.t === "edificio" && this.opt.edificio.parte === "tejado" && (this.tool === "elegir" || this.tool === "edificio"); }
  /** Quita un edificio con lo que tenga encima. Los que tienen interior no se pueden quitar: se quedaría en la calle. */
  raze(f: Facade) {
    const b = this.world.building(f.key)!, [ring] = ringsOf(b);
    if (VENUES.some((v) => { const p = toWorld(v, v.size[0] / 2, v.size[1] / 2); return within(ring, p.x, p.z); })) { this.say("Este edificio tiene un local con interior y no se puede quitar"); return; }
    this.temp = null; this.vertex = -1; this.cutting = false;
    this.doc.merge([b, ...this.resting(b)].map((o) => { const g = this.facadeOf(o); return place(g, { ...formOf(g), gone: "descampado" }); }));
  }
  /** Vuelve a poner un edificio quitado, con lo que tenía encima. */
  rebuild(f: Facade) {
    const { world } = this, b = world.building(f.key)!, [ring] = ringsOf(b.from ?? b), over = [...world.scene.dresses.values()].filter((g) => { const o = g.gone && g.key !== f.key && world.building(g.key), q = o && ringsOf(o.from ?? o)[0]; return q && o.b !== undefined && o.b > (b.b ?? b.sill ?? b.g) + 1 && within(ring, q.reduce((s, p) => s + p[0] / q.length, 0), q.reduce((s, p) => s + p[1] / q.length, 0)); });
    this.doc.merge([f, ...over].map((g) => place(g, { ...formOf(g), gone: undefined })));
  }
  /** Devuelve un edificio a su planta y su sitio y, si se pide, también a su aspecto. */
  unsettle(f: Facade, bare = false) {
    const { plan, move, turn, sides, ...rest } = f, by = bare && (f.high || f.lift) ? this.world.building(f.key)!.t - this.world.mould(this.world.building(f.key)!, { ...f, high: 0, lift: 0 }).t : 0, b = this.world.building(f.key)!, from = plan && sides ? heirs(wallsOf(ringsOf(b.from ?? b)), wallsOf(plan)) : null, own = from ? Object.fromEntries(from.flatMap((k, i) => (sides![k] ? [[i, sides![k]]] : []))) : sides, next: Facade = { ...rest, ...(own && Object.keys(own).length ? { sides: own } : {}) };
    this.vertex = -1; this.other = null;
    const back = new Map((move || turn ? this.follow(b, f, {}) : []).map((g) => [g.key, g]));
    if (by) for (const o of this.resting(b)) { const g = back.get(buildingKey(o)) ?? this.facadeOf(o); back.set(g.key, place(g, { ...formOf(g), lift: (g.lift ?? 0) - by })); }
    this.doc.merge([bare ? { id: f.id, t: f.t, key: f.key } : next, ...back.values()]);
  }
  /** Los dos trozos en que una línea parte el edificio seleccionado, el mayor primero, donde los pone el mapa. */
  pieces(line: Pt[]): [Pt[][], Pt[][]] | null {
    const f = this.view();
    if (f?.t !== "edificio") return null;
    const [ring, ...courts] = this.plan(f), two = slash(ring, line.map((p) => this.back(f, p)));
    if (!two) return null;
    const parts = two.map((r) => [r, ...courts.filter((c) => c.every((q) => within(r, ...q)))]);
    if (parts[0].length + parts[1].length !== courts.length + 2) return null;
    return parts.sort((a, b) => Math.abs(areaOf(b[0])) - Math.abs(areaOf(a[0]))) as [Pt[][], Pt[][]];
  }
  private cut(line: Pt[]) {
    const f = this.view() as Facade, two = this.pieces(line);
    if (!two) { this.say("La línea tiene que entrar por una pared y salir por otra, sin pasar por un patio"); return; }
    if (this.settle(f, { plan: two[0] })) { this.cutting = false; this.other = { key: f.key, plan: two[1] }; this.panel.draw(); }
  }

  // ——— figuras ———

  /** Taller abierto, si lo está. */
  workshop: Workshop | null = null;
  /** Abre el taller con una figura nueva o con una que ya exista. */
  craft(figure?: Figure) {
    this.cancel(); this.keys.clear();
    this.workshop = new Workshop(this.world.textures, figure, (made) => { if (made) this.keep([made]); this.workshop?.close(); this.workshop = null; });
    this.root.append(this.workshop.root);
  }
  /** Guarda figuras entre los cambios y deja la primera lista para colocar. */
  keep(list: Figure[]) { if (!list.length) return; this.doc.shape(list); this.opt.figura = figureKind(list[0].id); this.sel = null; this.use("figura"); }

  // ——— goma y pincel ———

  /** Dónde acabó la última pincelada: Mayús y clic la continúa en línea recta. */
  last: Pt | null = null;
  /** Mayús, sin pulsar, enseña la recta que saldría desde la última pincelada. */
  get straight() { return this.tool === "pincel" && !this.figure && this.mouse.shift && !this.press && !!this.last && !!this.cursor; }
  /** Radio de la herramienta que frota, si se está usando una. */
  get tip() { return this.tool === "pincel" ? this.opt.pincel.r : this.tool === "borrar" ? this.opt.goma.r : 0; }
  resize(steps: number) {
    const o = this.tool === "pincel" ? this.opt.pincel : this.tool === "borrar" ? this.opt.goma : null;
    if (o) { o.r = clamp(Math.round(o.r * Math.pow(1.2, steps) * 20) / 20 || 0.1, 0.15, 15); this.panel.draw(); }
  }
  /** Hacia dónde miran los lados del pincel cuadrado y de los rectángulos: como la calle más cercana o como la vista. */
  private tilt([x, z]: Pt) {
    const n = this.opt.pincel.eje === "calle" ? this.world.streets.nearest(x, z, 80) : null;
    if (!n) return -this.orbit.yaw;
    const { a } = this.world.streets.at(n.e, n.s);
    return Math.atan2(-Math.cos(a), -Math.sin(a));
  }
  /** El pincel traza una figura de un punto a otro, en lugar de seguir la mano. */
  get figure() { return this.tool === "pincel" && this.opt.pincel.figura !== "libre"; }
  /** Tono elegido para un suelo, como se guarda. */
  tone(k: Ground | "original"): { c?: string } { const c = k === "original" ? undefined : k === "pista" ? this.opt.pista : this.opt.tonos[k]; return c ? { c } : {}; }
  /** Suelo que saldría de una pincelada. */
  painted(line: Pt[]): Zone | null {
    const { pincel } = this.opt, { k, r, figura, punta } = pincel, m = k === "original" ? undefined : pincel.m[k], a = line[0], b = line[line.length - 1], flat = punta === "cuadrada";
    const base = { id: newId(), t: "suelo" as const, k, ...this.tone(k), ...(m === undefined ? {} : { m }) }, turned = (v: number) => (flat ? { a: Math.round(v * 1e4) / 1e4 } : {}), wide = Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.05;
    if (figura === "libre" || !wide) return figura === "relleno" ? null : { ...base, p: tidy(simplify(line, Math.max(0.05, r * 0.05))), r, ...turned(this.tilt(a)) };
    if (figura === "linea") return { ...base, p: tidy([a, b]), r, ...turned(Math.atan2(b[1] - a[1], b[0] - a[0])) };
    const box = tidy(rectangle(a, b, this.tilt(a)));
    if (Math.abs(areaOf(box)) < 0.05) return null;
    return figura === "relleno" ? { ...base, p: box } : { ...base, p: [...box, box[0]], r, ...turned(this.tilt(a)) };
  }
  /** Esquina opuesta de un rectángulo; con Mayús, de un cuadrado. */
  private corner(from: Pt, to: Pt): Pt {
    if (!this.mouse.shift) return this.snap(to);
    const a = this.tilt(from), c = Math.cos(a), s = Math.sin(a), u = (to[0] - from[0]) * c + (to[1] - from[1]) * s, v = (to[1] - from[1]) * c - (to[0] - from[0]) * s, d = Math.max(Math.abs(u), Math.abs(v)), p = d * (Math.sign(u) || 1), q = d * (Math.sign(v) || 1);
    return [from[0] + c * p - s * q, from[1] + s * p + c * q];
  }
  /** Aplica una pasada del pincel o de la goma. */
  private rub(p: Pt[]) {
    const { opt, tip: r } = this;
    if (this.tool === "borrar") { const line = tidy(simplify(p, Math.max(0.05, r * 0.05))); const next = sweep(this.doc.now, this.world, { p: line, r }, opt.goma.que); if (next === this.doc.now) this.say("Ahí no hay nada que borrar"); else this.doc.set(next); return; }
    const f = this.painted(p);
    if (!f) { this.say("Arrastra de una esquina a la otra"); return; }
    this.last = p[p.length - 1];
    this.doc.put(f);
  }
  private say(text: string) { this.note = text; this.panel.status(); setTimeout(() => { if (this.note === text) { this.note = ""; this.panel.status(); } }, 2500); }
  /** Lo que se llevaría un clic de la goma. */
  private rows: { of: string; row: ReturnType<typeof carRow> } | null = null;
  doomed(h: Pick) {
    if (h.t !== "coche" || !this.opt.goma.fila) return null;
    if (this.rows?.of !== h.o.key) this.rows = { of: h.o.key, row: this.rowOf(h.o) };
    return this.rows.row;
  }
  /** Coches que van con otro: los de su fila o, si está hecha a mano, los del mismo lado de su calle. */
  rowOf(c: Car) {
    const { cars } = this.world.scene, f = c.id ? this.doc.get(c.id) : undefined, side = (o: Car) => { const s = this.section(f as Street | Road, [o.x, o.z]); return (o.x - s.x) * s.nx + (o.z - s.z) * s.nz >= 0; };
    if (!f) return carRow(cars, c);
    return cars.filter((o) => o.id === c.id && ((f.t !== "calle" && f.t !== "via") || side(o) === side(c)));
  }
  /** Quita la fila entera a la que pertenece un coche. */
  clear(c: Car) {
    const { doc } = this, f = c.id ? doc.get(c.id) : undefined;
    if (!f) doc.set(clearRow(doc.now, this.world, carRow(this.world.scene.cars, c)));
    else if (f.t === "calle" || f.t === "via") { const s = this.section(f, [c.x, c.z]), k = (c.x - s.x) * s.nx + (c.z - s.z) * s.nz >= 0 ? "r" : "l"; doc.put({ ...f, [k]: { ...f[k], bay: "no" } }); }
    else doc.remove(f.id);
  }
  /** Coche seleccionado. */
  get car() { return this.sel?.t === "coche" ? this.world.scene.cars.find((c) => c.key === this.sel!.key) : undefined; }
  /** Quita la plaza del coche seleccionado o, con `car`, solo el coche. */
  vacate(car = false) {
    const c = this.car, s = c && (car ? under(c) : slotAt(this.world, c.x, c.z));
    this.sel = null;
    if (s) this.doc.put(vacate(s, car));
  }
  /** Se están quitando plazas sueltas: la que hay bajo el cursor, o la que se quitó ahí. */
  get striking() { return this.tool === "aparcar" && this.opt.aparcar === "quitar"; }
  slot: Slot | null = null; /** Plazas tachadas al arrastrar, que se quitan al soltar. */ struck: Bare[] = [];
  private strike(at: Pt) {
    const s = slotAt(this.world, ...at);
    if (s && !vacancy(this.doc.now, s.x, s.z) && !this.struck.some((o) => Math.hypot(o.x - s.x, o.z - s.z) < 0.6)) this.struck.push(vacate(s));
  }

  /** Tramo entre dos vértices de un muro que queda bajo el cursor. */
  stretch(o: Barrier, at: Pt): [number, number, Pt, Pt] {
    const p = linePoints(o.p), { s } = foot(p, at);
    let from = 0;
    for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (s <= from + l || i === p.length - 1) return [from, from + l, p[i - 1], p[i]]; from += l; }
    return [0, 0, p[0], p[0]];
  }
  /** Un clic con la goma quita lo que señala. */
  private wipe(at: Pt) {
    const h = this.find(at), { doc } = this;
    if (!h) { this.say("Ahí no hay nada que borrar. Arrastra para pasar la goma"); return; }
    const row = this.doomed(h);
    if (row && h.t === "coche") this.clear(h.o);
    else if (h.t === "coche") { const s = slotAt(this.world, h.o.x, h.o.z); if (s) doc.put(vacate(s)); }
    else if (h.t === "edificio") this.raze(this.facadeOf(h.o));
    else if (h.t === "muro" && this.opt.goma.tramo) { const [a, b] = this.stretch(h.o, at); doc.set(gap(doc.now, h.o, a, b)); }
    else if (h.t === "calle" && !h.id) { const f = this.viewOf(h) as Road; doc.put({ ...f, id: f.id || newId(), gone: "tierra" }); }
    else { const s = this.toSel(h, at); if (s.id) doc.remove(s.id); else doc.drop(s.key!); }
    this.point();
  }

  // ——— calles ———

  /** Medidas de una calle, cambiada o no. */
  sides(f: Road | Street): { w: number; r: Half; l: Half } {
    if (f.t === "via") return { w: f.w, r: { bay: f.r.bay ?? "no", walk: f.r.walk ?? 0 }, l: { bay: f.l.bay ?? "no", walk: f.l.walk ?? 0 } };
    const e = this.world.composer.lane(f.key)!, [r, l] = this.world.composer.profile(e).now, mix = (s: Side | undefined, now: Half): Half => ({ bay: s?.bay ?? now.bay, walk: s?.walk ?? now.walk });
    return { w: f.w ?? e.w, r: mix(f.r, r), l: mix(f.l, l) };
  }
  axis(f: Road | Street): Pt[] { return f.t === "via" ? f.p : adrift(f) || f.ends ? this.world.composer.axis(f, this.roads) : points(this.world.composer.lane(f.key)!); }
  /** El mismo eje, con los trozos que se le hayan quitado. */
  private spine(f: Road | Street): Pt[] { return f.t === "calle" && (adrift(f) || f.ends) ? this.world.composer.spine(f, this.roads) : this.axis(f); }
  /** Largo de una calle sin recortar. */
  span(f: Road) { return this.world.composer.lane(f.key)!.len; }
  private get roads() { return this.doc.now.add.filter((f): f is Road => f.t === "calle"); }
  /** Aparta una calle de su sitio en el punto en que se ha hecho clic: `v` metros hacia el lado A. */
  shift(f: Road, s: number, v: number): Road {
    const shift = moveTo(f.shift, s, clamp(Math.round(v * 20) / 20, -FARTHEST, FARTHEST), this.opt.tramo === "todo").map(([q, o]): Pt => [cm(q), cm(clamp(o, -FARTHEST, FARTHEST))]), { shift: _, ...rest } = f;
    return shift.some((q) => q[1]) ? { ...rest, shift } : rest;
  }
  /** Giro que se está cambiando: el de toda la calle o el de la parte que se ha señalado. */
  turnOf(f: Road, s: number): Turn { const part = this.opt.tramo === "aqui"; return turnAt(f, s, part) ?? { s: cm(s), a: 0, ...(part ? { l: Math.min(this.opt.trozo, this.span(f)) } : {}) }; }
  /** Gira una calle, entera o por partes, alrededor del punto en que se ha hecho clic. */
  twist(f: Road, s: number, change: Partial<Turn>): Road {
    const old = this.turnOf(f, s), next = { ...old, ...change }, most = steepest(next, this.span(f)), a = clamp(Math.round(next.a * 2) / 2, -most, most), turn = [...(f.turn ?? []).filter((t) => t !== old), ...(a ? [{ ...next, a }] : [])], { turn: _, ...rest } = f;
    return turn.length ? { ...rest, turn } : rest;
  }
  /** Eje de giro de una calle, hacia dónde iba sin girar y lo que está girada. */
  private helm(f: Road | Street): { at: Pt; dir: Pt; right: Pt; a: number } {
    const s = this.section(f, this.sel!.at);
    if (f.t === "via") return { at: [s.x, s.z], dir: [s.nz, -s.nx], right: [s.nx, s.nz], a: 0 };
    const t = this.turnOf(f, s.s), { cum, right } = this.world.composer.profile(this.world.composer.lane(f.key)!), i = cum.reduce((m, c, k) => (Math.abs(c - t.s) < Math.abs(cum[m] - t.s) ? k : m), 0), [nx, nz] = right[i];
    return { at: this.world.composer.spine(f, this.roads)[i], dir: [nz, -nx], right: [nx, nz], a: t.a };
  }
  /** Corte de la calle en el punto en que se ha hecho clic. */
  section(f: Road | Street, at: Pt): Section {
    const p = this.spine(f), cut = f.t === "calle" ? f.ends : undefined;
    let best = { d: Infinity, x: 0, z: 0, i: 1, t: 0 };
    for (let i = 1; i < p.length; i++) { const q = project(at[0], at[1], p[i - 1], p[i]); if (q.d < best.d) best = { ...q, i }; }
    // en un trozo quitado no hay nada que medir: se mide en la punta
    if (cut && f.t === "calle") { const { cum } = this.world.composer.profile(this.world.composer.lane(f.key)!), s = cum[best.i - 1] + (cum[best.i] - cum[best.i - 1]) * best.t, to = clamp(s, cut[0] + 0.2, cum[cum.length - 1] - cut[1] - 0.2); if (to !== s) { const i = Math.max(1, cum.findIndex((c) => c >= to)), t = (to - cum[i - 1]) / (cum[i] - cum[i - 1] || 1); best = { d: 0, i, t, x: p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, z: p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t }; } }
    const a = p[best.i - 1], b = p[best.i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const s = this.sides(f), deep = (h: Half) => (h.bay === "no" ? 0 : BAYS[h.bay].deep);
    // la acera sin tocar no es igual de ancha en toda la calle: aquí se enseña lo que mide en este punto
    let far = 0, off = 0;
    if (f.t === "calle") {
      const e = this.world.composer.lane(f.key)!, { line, cuts, cum } = this.world.composer.profile(e), i = adrift(f) || f.ends ? (best.t > 0.5 ? best.i : best.i - 1) : line.reduce((m, q, k) => (Math.hypot(q[0] - best.x, q[1] - best.z) < Math.hypot(line[m][0] - best.x, line[m][1] - best.z) ? k : m), 0);
      far = cum[i]; off = this.world.composer.offsets(f, this.roads)[i];
      for (const [k, side] of [["r", 0], ["l", 1]] as const) if (f[k]?.walk === undefined && !cuts[side][i].cross) s[k] = { ...s[k], walk: Math.max(0, Math.round((cuts[side][i].out - (f.carry ? 0 : off * (side ? -1 : 1)) - e.w / 2 - Math.max(cuts[side][i].bay, deep(s[k]))) * 10) / 10) };
    }
    return { x: best.x, z: best.z, nx: -(b[1] - a[1]) / l, nz: (b[0] - a[0]) / l, ...s, deep, s: far, off };
  }
  /** Copia las medidas de un tramo a toda la calle. En los tramos dibujados al revés, los lados se cruzan. */
  spread(f: Road) {
    const e = this.world.composer.lane(f.key)!, all = sameStreet(this.world.composer.streets, e), { add } = this.doc.now, keys = new Set([...all.keys()].map((o) => keyOf.road(o, 10)));
    const { id: _, key: __, l, r, one, shift, ends: ___, rest: ____, turn: _____, ...rest } = f, by = shift ? offsetAt(shift, this.section(f, this.sel!.at).s) : 0;
    const fresh = [...all].map(([o, flip]): Road => ({ ...rest, id: o === e && f.id ? f.id : newId(), key: keyOf.road(o, 10), ...(l || r ? (flip ? { l: r, r: l } : { l, r }) : {}), ...(one !== undefined ? { one: (flip ? -one || 0 : one) as Road["one"] } : {}), ...(by ? { shift: [[cm(o.len / 2), flip ? -by : by]] as Pt[] } : {}) }));
    this.doc.set({ ...this.doc.now, add: [...add.filter((o) => !(o.t === "calle" && keys.has(o.key))), ...fresh] });
  }

  /** Punta que se está alargando, y hasta dónde: al soltar sale un tramo nuevo. */
  reach: { end: 0 | 1; to: Pt } | null = null;
  /** Lleva el principio o el final de una calle a otro sitio. Hacia dentro la acorta; más allá de su punta, la alarga. */
  private tug(f: Road, end: 0 | 1, to: Pt): Road {
    const line = this.spine(f), long = lengthOf(line), { s } = foot(line, to), tip = line[end ? line.length - 1 : 0], ends = [...(f.ends ?? [0, 0])] as [number, number], cut = end ? long - s : s;
    this.reach = cut < 0.3 && Math.hypot(to[0] - tip[0], to[1] - tip[1]) > 2 ? { end, to } : null;
    ends[end] = cut < 0.8 ? 0 : Math.min(cut, this.span(f) - ends[1 - end] - SHORTEST);
    return trimmed(f, ends);
  }
  /** Tramo nuevo que alarga una calle del mapa, con sus mismas medidas. */
  private extend(f: Road, { end, to }: { end: 0 | 1; to: Pt }): Street {
    const line = this.spine(f), tip = line[end ? line.length - 1 : 0], s = this.sides(f), e = this.world.composer.lane(f.key)!;
    return { id: newId(), t: "via", p: tidy(end ? [tip, to] : [to, tip]), w: s.w, l: { ...s.l, walk: Math.min(s.l.walk, 3) }, r: { ...s.r, walk: Math.min(s.r.walk, 3) }, one: f.one ?? (e.o ? 1 : 0), n: e.n };
  }
  /** Parte en dos la calle seleccionada por donde se hizo clic. */
  split(f: Road | Street) {
    const { at } = this.sel!, { doc, world } = this, far = "Demasiado cerca de una punta. Haz clic más hacia el centro de la calle";
    if (f.t === "via") { const two = halve(f, foot(f.p, at).s); if (!two) { this.say(far); return; } doc.set({ ...doc.now, add: doc.now.add.flatMap((o) => (o.id === f.id ? two : [o])) }); return; }
    const line = this.spine(f), { s, x, z } = foot(line, at), done = split(doc.now, world.composer, f.key, (s * this.span(f)) / lengthOf(line), [x, z]);
    if (!done) { this.say(far); return; }
    this.sel = { t: "calle", key: done.keys[1], at };
    doc.set(done.edits);
    this.say("Calle dividida. Cada parte se cambia por separado");
  }
  /** Divisiones que hay en las puntas de una calle. */
  cuts(f: Road) {
    const { composer } = this.world, { key, from } = composer.source(f.key), to = from + this.span(f);
    return this.doc.now.add.flatMap((o) => (o.t === "corte" && o.key === key && (Math.abs(o.s - from) < 0.3 || Math.abs(o.s - to) < 0.3) ? [{ mark: o, end: Math.abs(o.s - to) < 0.3 }] : []));
  }
  /** Primera de las dos calles que se van a unir. */
  hooked: Hook | null = null;
  private tie(at: Pt) {
    const h = hook(this.world.streets, at, this.scale * 14);
    if (!h) { this.say("Ahí no hay ninguna calle"); return; }
    if (!this.hooked) { this.hooked = h; this.panel.status(); return; }
    const f = link(this.hooked, h);
    this.hooked = null;
    if (typeof f === "string") { this.say(f); return; }
    this.opt.unir = false;
    this.sel = f.t === "via" ? { t: "via", id: f.id, at: [(f.p[0][0] + f.p[1][0]) / 2, (f.p[0][1] + f.p[1][1]) / 2] } : { t: f.t, id: f.id, at };
    this.doc.put(f);
    if (f.t === "union") this.say("Calles unidas con un cruce");
    else if ([...Array(Math.ceil(lengthOf(f.p))).keys()].some((s) => { const [x, z] = slice(f.p, s, s + 0.5)[0] ?? f.p[0]; return this.world.footprints.has(x, z); })) this.say("El tramo nuevo pasa por encima de un edificio. Arrastra un punto blanco para rodearlo");
  }
  /** Empieza a unir calles; con una elegida, desde su punta suelta más cercana al clic o desde el clic. */
  join(from?: Pt) { this.use("calle"); this.opt.unir = true; this.opt.trazar = false; this.sel = null; this.hooked = from ? hook(this.world.streets, from, 1e3) : null; this.panel.draw(); }

  // ——— asas ———

  /** Asas de lo seleccionado, con su sitio. */
  grips(): { g: Grip; at: Pt; /** Altura sobre el terreno. */ up?: number }[] {
    const f = this.view(), b = this.building;
    if (f?.t === "edificio" && b && !f.gone && this.roofing) {
      const c = this.capOf(f), [r] = ringsOf(b), q = boxOf(r), x = (q.x0 + q.x1) / 2, z = (q.z0 + q.z1) / 2;
      return c.k === "plano" ? [] : [{ g: { k: "cumbre" }, at: [x, z], up: b.t + c.h - this.world.terrain.bare(x, z) }];
    }
    if (f?.t === "edificio" && b && !f.gone && this.molding && !this.cutting) return [...this.handles(f, b), ...ringsOf(b).flatMap((r, ring) => {
      const spot = (k: "esquina" | "pared", i: number, [x, z]: Pt) => ({ g: { k, ring, i } as Grip, at: [x, z] as Pt, up: b.t - this.world.terrain.bare(x, z) });
      return [...r.map((q, i) => spot("esquina", i, q)), ...r.flatMap((q, i) => { const o = r[(i + 1) % r.length]; return Math.hypot(q[0] - o[0], q[1] - o[1]) > this.scale * 34 ? [spot("pared", i, [(q[0] + o[0]) / 2, (q[1] + o[1]) / 2])] : []; })];
    })];
    if (!f || f.t === "edificio" || f.t === "corte" || f.t === "union" || f.t === "plaza" || (this.tool !== "elegir" && this.tool !== "calle")) return [];
    // una pincelada se mueve entera: sus puntos son demasiados para agarrarlos
    if ((f.t === "suelo" || f.t === "borrado") && f.r) return [];
    if (f.t === "arbol") return [{ g: { k: "radio" }, at: [f.x + Math.cos(this.orbit.yaw) * f.r, f.z - Math.sin(this.orbit.yaw) * f.r] }];
    if (f.t === "objeto") { const d = Math.max(2, this.scale * 42); return [{ g: { k: "giro" }, at: [f.x + Math.sin(f.a) * d, f.z + Math.cos(f.a) * d] }]; }
    if (f.t === "pegatina" || f.t === "rampa") {
      const long = f.t === "pegatina" ? f.l / 2 : f.k === "vado" ? f.d : f.d / 2 + f.r;
      return [...(f.t === "pegatina" ? [{ g: { k: "giro" } as Grip, at: spotOf(f, 0, long + Math.max(0.5, this.scale * 30)) }] : []), { g: { k: "ancho" }, at: spotOf(f, f.w / 2, f.t === "rampa" && f.k === "vado" ? f.d / 2 : 0) }, { g: { k: "largo" }, at: spotOf(f, 0, f.t === "rampa" && f.k === "elevado" ? f.d / 2 : long) }];
    }
    const out: { g: Grip; at: Pt }[] = [];
    if (f.t === "calle" || f.t === "via") {
      if (f.t === "calle" && f.gone) return [];
      const s = this.section(f, this.sel!.at);
      for (const side of [1, -1] as const) { const h = side > 0 ? s.r : s.l, at = (d: number): Pt => [s.x + s.nx * d * side, s.z + s.nz * d * side]; out.push({ g: { k: "calzada", side }, at: at(s.w / 2) }, { g: { k: "acera", side }, at: at(s.w / 2 + s.deep(h) + h.walk) }); }
      { const { at, dir, right, a } = this.helm(f), d = Math.max(7, this.scale * 80), t = (a * Math.PI) / 180; out.push({ g: { k: "timon" }, at: [at[0] + (dir[0] * Math.cos(t) + right[0] * Math.sin(t)) * d, at[1] + (dir[1] * Math.cos(t) + right[1] * Math.sin(t)) * d] }); }
      out.push({ g: { k: "eje" }, at: [s.x, s.z] });
      if (f.t === "calle") { const line = this.axis(f); out.push({ g: { k: "punta", end: 0 }, at: line[0] }, { g: { k: "punta", end: 1 }, at: line[line.length - 1] }); return out; }
    }
    const { p } = f;
    p.forEach((q, i) => out.push({ g: { k: "punto", i }, at: q }));
    for (let i = isClosed(f) ? 0 : 1; i < p.length; i++) { const a = p[(i + p.length - 1) % p.length], b = p[i]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) > this.scale * 34) out.push({ g: { k: "medio", i }, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }); }
    return out;
  }
  /** Asas de un edificio para girarlo y subirlo. Van fuera de su cubierta, que es por donde se agarra para moverlo. */
  private handles(f: Facade, b: Building): { g: Grip; at: Pt; up: number }[] {
    const c = this.heart(f), far = Math.max(...ringsOf(b)[0].map((q) => Math.hypot(q[0] - c[0], q[1] - c[1]))), d = Math.min(far + this.scale * 34, this.scale * 250), a = ((f.turn ?? 0) * Math.PI) / 180, spot = (by: number): Pt => [c[0] + Math.sin(a) * d + Math.cos(a) * by, c[1] - Math.cos(a) * d + Math.sin(a) * by];
    return ([[{ k: "nivel" }, spot(this.scale * 32)], [{ k: "rumbo" }, spot(0)]] as [Grip, Pt][]).map(([g, at]) => ({ g, at, up: b.t - this.world.terrain.bare(...at) }));
  }
  private gripAt(x: number, y: number): Grip | null {
    let best = 11, hit: Grip | null = null;
    // los vértices ganan a los puntos intermedios
    for (const { g, at, up } of this.grips()) { const q = this.screen(...at, up); if (!q) continue; const d = Math.hypot(q[0] - x, q[1] - y) + (g.k === "medio" || g.k === "pared" ? 3 : 0); if (d < best) { best = d; hit = g; } }
    return hit;
  }
  screen(x: number, z: number, y = this.cutting && this.building ? this.building.t - this.world.terrain.bare(x, z) : 0.15) { return this.orbit.screen(x, this.world.terrain.bare(x, z) + y, z, innerWidth, innerHeight); }

  /** Planta de un edificio con una esquina o una pared llevadas a otro sitio. */
  private bend(f: Facade, g: Extract<Grip, { ring: number }>, to: Pt): Pt[][] {
    const plan = this.plan(f), r = plan[g.ring], n = r.length, at = this.back(f, to), put = (ring: Pt[]) => plan.map((q, k) => (k === g.ring ? ring : q));
    if (g.k === "esquina") return put(r.map((q, i) => (i === g.i ? at : q)));
    if (this.opt.edificio.punto === "esquina") return put([...r.slice(0, g.i + 1), at, ...r.slice(g.i + 1)]);
    // la pared se mueve en paralelo y sus esquinas resbalan por las paredes de al lado
    const j = (g.i + 1) % n, a = r[g.i], b = r[j], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u: Pt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], d = (at[0] - a[0]) * -u[1] + (at[1] - a[1]) * u[0];
    const slide = (q: Pt, o: Pt): Pt[] => { const m = Math.hypot(o[0] - q[0], o[1] - q[1]) || 1, v: Pt = [(o[0] - q[0]) / m, (o[1] - q[1]) / m], k = -v[0] * u[1] + v[1] * u[0]; return Math.abs(k) > 0.25 ? [[q[0] + (v[0] * d) / k, q[1] + (v[1] * d) / k]] : [q, [q[0] - u[1] * d, q[1] + u[0] * d]]; };
    const one = slide(a, r[(g.i + n - 1) % n]), two = slide(b, r[(j + 1) % n]).reverse();
    return put(r.flatMap((q, i) => (i === g.i ? one : i === j ? two : [q])));
  }
  private pull(f: Feature, g: Grip, to: Pt): Feature {
    if ("ring" in g) return f.t === "edificio" ? { ...f, plan: this.bend(f, g, to) } : f;
    if (g.k === "rumbo") {
      if (f.t !== "edificio") return f;
      const c = this.heart(f), a = (Math.atan2(to[0] - c[0], c[1] - to[1]) * 180) / Math.PI, step = this.mouse.shift ? 15 : this.mouse.alt ? 0.1 : 1;
      return { ...f, ...this.swung(f, Math.round(a / step) * step) };
    }
    if (g.k === "cumbre" || g.k === "nivel") {
      if (f.t !== "edificio") return f;
      // se mide en vertical: cuántos píxeles ocupa un metro a esa altura
      const [{ at, up = 0 }] = this.grips(), a = this.screen(...at, up), b = this.screen(...at, up + 1), by = a && b ? (this.press!.y - this.mouse.y) / Math.max(3, a[1] - b[1]) : 0;
      if (g.k === "nivel") return { ...f, lift: cm(clamp(Math.round(((f.lift ?? 0) + by) * 20) / 20, ...this.reachOf(f))) };
      const c = this.capOf(f);
      return { ...f, cap: { ...c, h: cm(clamp(Math.round((c.h + by) * 20) / 20, 0.2, HIGHEST)) } };
    }
    if (g.k === "timon" && (f.t === "calle" || f.t === "via")) {
      const { at, dir, right } = this.helm(f), dx = to[0] - at[0], dz = to[1] - at[1], a = (Math.atan2(dx * right[0] + dz * right[1], dx * dir[0] + dz * dir[1]) * 180) / Math.PI;
      return f.t === "calle" ? this.twist(f, this.section(f, this.sel!.at).s, { a }) : twirl(f, foot(f.p, this.sel!.at).s, this.mouse.alt ? a : Math.round(a), this.opt.tramo === "aqui" ? this.opt.trozo : undefined);
    }
    if ((g.k === "ancho" || g.k === "largo") && (f.t === "pegatina" || f.t === "rampa")) {
      const [u, v] = inside(f, ...to), size = (n: number, lo: number, hi: number) => clamp(Math.round(n * 20) / 20, lo, hi);
      if (g.k === "ancho") return { ...f, w: size(Math.abs(u) * 2, f.t === "pegatina" ? 0.1 : 0.6, 30) };
      return f.t === "pegatina" ? { ...f, l: size(Math.abs(v) * 2, 0.1, 30) } : { ...f, d: f.k === "vado" ? size(v, 0.4, 6) : size(Math.abs(v) * 2, 1, 20) };
    }
    if (g.k === "punta") return f.t === "calle" ? this.tug(f, g.end, to) : f;
    if (g.k === "eje" && (f.t === "calle" || f.t === "via")) {
      const s = this.section(f, this.sel!.at), by = (to[0] - s.x) * s.nx + (to[1] - s.z) * s.nz;
      return f.t === "calle" ? this.shift(f, s.s, s.off + by) : { ...f, p: f.p.map(([x, z]): Pt => [x + s.nx * by, z + s.nz * by]) };
    }
    if ((g.k === "calzada" || g.k === "acera") && (f.t === "calle" || f.t === "via")) {
      const s = this.section(f, this.sel!.at), d = Math.max(0, ((to[0] - s.x) * s.nx + (to[1] - s.z) * s.nz) * g.side), key = g.side > 0 ? "r" : "l", h = s[key];
      if (g.k === "calzada") return { ...f, w: clamp(Math.round(d * 20) / 10, 2.5, 24) };
      return { ...f, [key]: { ...f[key], walk: clamp(Math.round((d - s.w / 2 - s.deep(h)) * 10) / 10, 0, 15) } };
    }
    if (f.t === "arbol") return { ...f, r: clamp(Math.round(Math.hypot(to[0] - f.x, to[1] - f.z) * 10) / 10, 0.4, 9) };
    if (f.t === "objeto" || f.t === "pegatina") { const a = Math.atan2(to[0] - f.x, to[1] - f.z), step = Math.PI / 12; return { ...f, a: this.mouse.alt ? a : Math.round(a / step) * step }; }
    if (!("p" in f) || !("i" in g)) return f;
    return { ...f, p: g.k === "medio" ? [...f.p.slice(0, g.i), to, ...f.p.slice(g.i)] : f.p.map((q, i) => (i === g.i ? to : q)) } as Feature;
  }

  // ——— ratón y teclado ———

  private listen() {
    this.listening = new AbortController();
    const { signal } = this.listening, c = this.overlay.canvas, on = <K extends keyof HTMLElementEventMap>(k: K, f: (e: HTMLElementEventMap[K]) => void) => c.addEventListener(k, f, { signal });
    on("pointerdown", (e) => { c.setPointerCapture(e.pointerId); (document.activeElement as HTMLElement | null)?.blur(); this.where(e); this.down(e); });
    on("pointermove", (e) => { this.where(e); if (this.press) this.drag(e); else this.point(); });
    on("pointerup", (e) => { this.where(e); this.up(); });
    on("pointercancel", () => { this.press = null; this.cancel(); });
    on("pointerleave", () => { if (!this.press) { this.hover = null; this.cursor = null; if (!this.temp) this.models.show(); } });
    on("contextmenu", (e) => e.preventDefault());
    on("wheel", (e) => { e.preventDefault(); if (e.shiftKey && this.tip) { this.resize(-Math.sign(e.deltaY || e.deltaX)); return; } this.orbit.zoom(Math.sign(e.deltaY) * Math.min(3, Math.abs(e.deltaY) / (e.deltaMode ? 3 : 100)), e.clientX, e.clientY, innerWidth, innerHeight); });
    addEventListener("keydown", (e) => this.key(e), { signal });
    addEventListener("keyup", (e) => { this.keys.delete(e.code); if (e.key === "Shift") { this.mouse.shift = false; this.point(); } }, { signal });
    addEventListener("blur", () => this.keys.clear(), { signal });
  }
  private where(e: PointerEvent) { this.mouse = { x: e.clientX, y: e.clientY, shift: e.shiftKey, alt: e.altKey }; }
  /** Punto señalado: en el suelo o, si se trabaja con un edificio, a la altura de su cubierta. */
  private ground() {
    const y = this.press?.level ?? (this.cutting ? this.building?.t : undefined);
    if (y !== undefined) return this.orbit.level(this.mouse.x, this.mouse.y, y, innerWidth, innerHeight);
    return this.floor();
  }
  private floor() { return this.orbit.ground(this.mouse.x, this.mouse.y, innerWidth, innerHeight); }
  get drawing() { return this.cutting || !this.striking && !["elegir", "hueco", "borrar", "pincel", "edificio"].includes(this.tool) && (this.tool !== "calle" || this.opt.trazar); }

  private down(e: PointerEvent) {
    const at = this.ground(), grip = e.button === 0 ? this.gripAt(e.clientX, e.clientY) : null, f = this.view();
    this.press = { x: e.clientX, y: e.clientY, button: e.button, at, moved: false, act: "nada", from: f ?? undefined };
    if (e.button === 2) this.press.act = "girar";
    else if (e.button === 1 || this.keys.has("Space")) this.press.act = "pasear";
    else if (grip && !(this.drawing && this.tool === "calle")) { this.press.act = "asa"; this.hover = null; this.grip = grip; this.vertex = grip.k === "punto" || grip.k === "esquina" ? grip.i : -1; if ("ring" in grip) this.ring = grip.ring; if ("ring" in grip || grip.k === "rumbo") this.lift(); }
    else if (this.striking && at) { this.press.act = "tachar"; this.struck = []; }
    else if (this.planting) this.press.act = "hilera";
    else if (this.tip && at) { this.press.act = "frotar"; this.hover = null; this.draft = [this.figure ? this.snap(at) : at]; }
    else if (this.molding && !this.cutting && at && this.over(at)) { this.press.act = "mover"; this.lift(); }
    else if (this.tool === "elegir" && at && f && !still(f) && this.over(at)) this.press.act = "mover";
    else this.press.act = "pasear";
  }
  /** Lo que se arrastra de un edificio se mide a la altura de su cubierta, que es donde están las asas. */
  private lift() { const p = this.press!; p.level = this.building!.t; p.at = this.ground(); }
  /** ¿Está el cursor sobre lo seleccionado? */
  private over(at: Pt) { const h = this.find(at), s = this.sel; if (!h || !s) return false; if (h.t === "coche" && h.o.id && h.o.id === s.id) return true; const o = this.toSel(h, at); return o.t === s.t && o.id === s.id && o.key === s.key; }
  private find(at: Pt) {
    const kinds = this.tool === "borrar" ? this.erasable : PICKS[this.tool];
    if (!kinds || this.drawing || (this.tool === "calle" && this.opt.unir)) return null;
    const lanes = this.doc.now.add.filter((f): f is Street => f.t === "via").map((f) => ({ id: f.id, lane: this.world.composer.fresh(f) }));
    const h = this.finder.at(this.mouse.x, this.mouse.y, at, innerWidth, innerHeight, this.tool === "borrar" ? this.doc.now.add.filter((f) => f.t !== "borrado" && !(f.t === "suelo" && f.k === "original")) : this.doc.now.add, lanes, new Set(kinds.filter((k) => this.panel.shown(k))));
    return this.tool === "borrar" && h?.t === "edificio" && this.facadeOf(h.o).gone ? null : h;
  }

  /** Se colocan piezas de una en una con cada clic. */
  get planting() { return this.tool === "arbol" || this.tool === "objeto" || this.tool === "figura" || this.tool === "pegatina"; }
  /** Mueble o figura que se está colocando. */
  get goods() { return this.tool === "figura" ? this.opt.figura : this.opt.objeto; }
  /** Sitio de una figura de pared en la fachada que se señala. Con Alt queda suelta. */
  private hang(kind: string, at: Pt, scale = 1) {
    if (!figureOf(kind)?.wall || this.mouse.alt) return null;
    const front = this.orbit.blocked(this.mouse.x, this.mouse.y, innerWidth, innerHeight, this.world.buildings);
    return mount(this.game.map.rings, kind, scale, front ? [front.point.x, front.point.z] : at);
  }
  /** Lo que la goma puede señalar. */
  private get erasable(): Kind[] { const { que, calles, edificios } = this.opt.goma; return ([["muro", que.muros], ["arbol", que.arboles], ["objeto", que.objetos], ["coche", que.coches], ["zona", true], ["edificio", edificios], ["calle", calles]] as [Kind, boolean][]).flatMap(([k, on]) => (on ? [k] : [])); }

  private drag(e: PointerEvent) {
    const p = this.press!, { orbit } = this;
    if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 4) return;
    p.moved = true;
    if (p.act === "girar") { orbit.turn(e.movementX, e.movementY); return; }
    if (p.act === "pasear") { if (p.at) orbit.hold(p.at, e.clientX, e.clientY, innerWidth, innerHeight); return; }
    const at = this.ground();
    if (!at || !p.at) return;
    if (p.act === "frotar") {
      this.cursor = at;
      if (this.figure) { const [a] = this.draft, b = this.opt.pincel.figura === "linea" ? this.snap(at, a) : this.corner(a, at); this.cursor = b; this.draft = [a, b]; return; }
      const far = this.draft[this.draft.length - 1];
      if (this.mouse.shift) this.draft = [p.at, this.snap(at, p.at)]; else if (Math.hypot(at[0] - far[0], at[1] - far[1]) > Math.max(this.scale * 3, this.tip * 0.12)) this.draft.push(at);
      return;
    }
    if (p.act === "tachar") { this.strike(at); return; }
    if (p.act === "hilera") { this.cursor = at; this.draft = [p.at]; this.placing(); return; }
    if (!p.from) return;
    if (p.act === "asa") { const g = this.grip!, line = g.k === "punto" || g.k === "medio" || g.k === "esquina" || g.k === "pared"; this.preview(this.pull(p.from, g, line ? this.snap(at, "ring" in g ? undefined : neighbour(p.from, g)) : at)); if (g.k === "eje" || g.k === "punta" || g.k === "timon" || g.k === "cumbre" || g.k === "rumbo" || g.k === "nivel" || g.k === "ancho" || g.k === "largo") this.panel.draw(); return; }
    if (p.act === "mover") {
      const f = p.from, dx = at[0] - p.at[0], dz = at[1] - p.at[1];
      if (f.t === "edificio") this.preview({ ...f, move: this.along(f, dx, dz) });
      else if ("p" in f) this.preview({ ...f, p: f.p.map(([x, z]): Pt => [x + dx, z + dz]) } as Feature);
      else if (f.t === "rampa") this.preview(resit(this.world, f, at));
      else if (f.t === "objeto" && figureOf(f.k)?.wall) this.preview({ ...f, ...(this.hang(f.k, at, f.s) ?? { x: f.x + dx, z: f.z + dz }) });
      else if (f.t !== "calle" && f.t !== "corte") this.preview({ ...f, x: f.x + dx, z: f.z + dz });
    }
  }

  /** Sitio de un edificio que se arrastra. Con Mayús va en la dirección de sus muros. */
  private along(f: Facade, dx: number, dz: number): Pt {
    if (this.mouse.shift) {
      const long = wallsOf(ringsOf(this.world.building(f.key)!)).map(({ a, b }): Pt => [b[0] - a[0], b[1] - a[1]]).sort((a, b) => Math.hypot(...b) - Math.hypot(...a))[0], l = Math.hypot(...long) || 1, u = [long[0] / l, long[1] / l], s = dx * u[0] + dz * u[1], t = dz * u[0] - dx * u[1];
      [dx, dz] = Math.abs(s) > Math.abs(t) ? [u[0] * s, u[1] * s] : [-u[1] * t, u[0] * t];
    }
    return [(f.move?.[0] ?? 0) + dx, (f.move?.[1] ?? 0) + dz];
  }
  private up() {
    const p = this.press;
    this.press = null;
    if (!p) return;
    if (p.moved) {
      const f = this.temp, { reach } = this;
      this.reach = null;
      if (f?.t === "edificio" && p.from?.t === "edificio") { if (this.grip?.k === "cumbre") this.roof(p.from, f.cap, true); else if (this.grip?.k === "nivel") this.raise(p.from, f.lift ?? 0, true); else if (this.grip?.k === "rumbo") this.settle(p.from, { move: f.move, turn: f.turn }); else if (p.act === "mover") this.settle(p.from, { move: f.move }); else this.settle(p.from, { plan: f.plan }); }
      else if (reach && f?.t === "calle") { const via = this.extend(f, reach); this.temp = null; this.sel = { t: "via", id: via.id, at: [(via.p[0][0] + via.p[1][0]) / 2, (via.p[0][1] + via.p[1][1]) / 2] }; const { now } = this.doc; this.doc.set({ ...now, add: [...now.add.map((o) => (o.id === f.id ? f : o)), via] }); }
      else if (p.act === "tachar") { const { struck } = this; this.struck = []; this.doc.add(struck); }
      else if ((p.act === "asa" || p.act === "mover") && f) { if (this.grip?.k === "medio") this.vertex = this.grip.i; this.commit("p" in f ? ({ ...f, p: tidy(f.p) } as Feature) : still(f) ? f : ({ ...f, x: cm((f as Tree).x), z: cm((f as Tree).z) } as Feature)); }
      else if (p.act === "hilera") { this.doc.add(this.row()); this.draft = []; }
      else if (p.act === "frotar") { const line = this.draft; this.draft = []; this.rub(line); }
      this.grip = null; this.point();
      return;
    }
    // en la punta de una calle partida está también la marca de la división
    const h = this.grip && p.at ? this.find(p.at) : null;
    this.grip = null;
    if (h?.t === "nudo") { this.select(this.toSel(h, p.at!)); return; }
    if (p.button === 2) { if (this.draft.length) { this.draft.pop(); this.point(); } else if (this.tool === "elegir" || this.tool === "calle") this.select(null); return; }
    if (p.button !== 0 || p.act === "asa") { this.panel.draw(); return; }
    this.click();
  }

  private click() {
    const at = this.ground();
    if (!at) return;
    if (this.planting) { this.draft = []; this.cursor = at; const list = this.row(); if (!list.length && this.tool === "pegatina") this.say(this.opt.pegar.que === "vado" ? "Acércate a un bordillo" : "Haz clic en la calzada de una calle"); this.doc.add(list); return; }
    if (this.tool === "hueco") { this.breach(at); return; }
    if (this.tool === "calle" && this.opt.unir) { this.tie(at); return; }
    if (this.striking) { this.toggle(at); return; }
    if (this.tool === "borrar") { this.draft = []; this.wipe(at); this.point(); return; }
    if (this.tool === "pincel") { this.draft = []; this.rub(this.mouse.shift && this.last ? [this.last, at] : [at]); return; }
    if (this.tool === "edificio" && this.style) { const h = this.find(at); if (h?.t === "edificio") this.wear([h.o], this.style); return; }
    if (this.drawing) {
      const q = this.snap(at, this.draft[this.draft.length - 1]), n = this.draft.length, near = (o: Pt | undefined) => { const a = o && this.screen(...o); return !!a && Math.hypot(a[0] - this.mouse.x, a[1] - this.mouse.y) < 7; };
      // un segundo clic en el mismo sitio, o volver al principio, termina
      if (n && near(this.draft[n - 1])) { if (n > 1) this.finish(); return; }
      if (n > 2 && this.closed && near(this.draft[0])) { this.finish(); return; }
      this.draft.push(q);
      if (this.tool === "marca" && this.opt.marca === "cebra" && this.draft.length === 2) this.finish();
      return;
    }
    const h = this.find(at);
    this.select(h ? this.toSel(h, at) : null);
  }

  /** Quita la plaza de un punto o, si ya se había quitado, la devuelve. */
  private toggle(at: Pt) {
    const old = vacancy(this.doc.now, ...at), s = old ? null : slotAt(this.world, ...at);
    if (old) this.doc.remove(old.id); else if (s) this.doc.put(vacate(s)); else this.say("Ahí no hay ninguna plaza");
    this.point();
  }

  /** Lo que se está trazando es un contorno. */
  get closed() { return !this.cutting && (this.tool === "zona" || (this.tool === "suelo" && this.opt.forma === "zona") || (this.tool === "aparcar" && this.opt.aparcar === "recinto")); }
  /** Convierte el trazo en un cambio del mapa. */
  finish() {
    const p = tidy(this.draft), { tool, opt } = this;
    if (!this.drawing || p.length < (this.closed ? 3 : 2)) return;
    this.draft = []; this.note = "";
    if (this.cutting) { this.cut(p); return; }
    if (tool === "zona") { const { now } = this.doc; this.doc.set(opt.accion === "vaciar" ? sweep(now, this.world, { p }, opt.limpiar) : restore(now, p, this.world.composer)); return; }
    const f = this.shape(p);
    if (f) { if (f.t === "via") { this.sel = { t: "via", id: f.id, at: [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2] }; opt.trazar = false; } this.doc.put(f); }
  }
  /** Cambio que saldría de un trazo con la herramienta que se está usando. */
  shape(p: Pt[]): Feature | null {
    const { tool, opt } = this, id = newId();
    if (tool === "muro") return { id, t: "muro", k: opt.muro, ...(opt.alto && opt.alto !== KINDS[opt.muro].h ? { h: opt.alto } : {}), p };
    if (tool === "suelo") return { id, t: "suelo", k: opt.suelo, p: opt.forma === "zona" ? p : tidy(this.strip(p)), ...this.tone(opt.suelo) };
    if (tool === "aparcar") return opt.aparcar === "quitar" ? null : opt.aparcar === "recinto" ? { id, t: "recinto", p, full: opt.llenas } : { id, t: "fila", p, k: opt.aparcar, side: opt.vuelta ? -1 : 1, full: opt.llenas };
    if (tool === "marca") return { id, t: "marca", k: opt.marca, p };
    if (tool === "calle") { const side = { bay: opt.via.bay, walk: opt.via.walk }; return { id, t: "via", p, w: opt.via.w, l: side, r: { ...side }, one: 0, n: "" }; }
    return null;
  }
  /** Contorno de una franja de suelo a lo largo de una línea. */
  strip(p: Pt[]): Pt[] {
    if (p.length < 2) return p;
    const { ancho: w, lado } = this.opt, n = mitres(p), at = (d: number) => p.map(([x, z], i): Pt => [x + n[i][0] * d, z + n[i][1] * d]), from = lado > 0 ? 0 : lado < 0 ? -w : -w / 2;
    return [...at(from), ...at(from + w).reverse()];
  }

  /** Dos clics sobre un muro quitan lo que hay entre ellos. */
  private open_: { f: Barrier; s: number; at: Pt } | null = null;
  get breaching() { return this.open_?.at ?? null; }
  private breach(at: Pt) {
    const h = this.find(at);
    if (h?.t !== "muro") { this.open_ = null; this.note = "Ahí no hay ningún muro"; this.panel.status(); return; }
    const f = h.o, s = foot(linePoints(f.p), at);
    if (this.open_?.f.key !== f.key) { this.open_ = { f, s: s.s, at: [s.x, s.z] }; this.note = "Ahora, el otro extremo del hueco"; this.panel.status(); return; }
    const from = this.open_.s;
    this.open_ = null; this.note = "";
    if (Math.abs(from - s.s) > 0.1) this.doc.set(gap(this.doc.now, f, from, s.s)); else this.panel.status();
  }

  /** Árboles o muebles que se están colocando: uno, o una fila desde donde empezó el arrastre. */
  private row(): Feature[] {
    const { tool, opt, cursor, draft } = this;
    if (!cursor || (tool === "figura" && !figureOf(opt.figura))) return [];
    if (tool === "pegatina") { const f = stamp(this.world, cursor); return f ? [f] : []; }
    const wall = tool === "arbol" || draft.length ? null : this.hang(this.goods, cursor);
    if (wall) return [{ id: newId(), t: "objeto", k: this.goods, x: cm(wall.x), z: cm(wall.z), a: wall.a }];
    const line: Pt[] | null = draft.length ? [draft[0], this.mouse.shift ? this.snap(cursor, draft[0]) : cursor] : null, step = tool === "arbol" ? opt.paso : opt.hueco;
    const spots = line && lengthOf(line) >= step ? along(line, step, 0) : [{ x: cursor[0], z: cursor[1], dx: 0, dz: 0 }];
    const a = tool === "arbol" ? 0 : this.facing(spots[0]) + opt.giro;
    return spots.map((s): Feature => tool === "arbol"
      ? { id: newId(), t: "arbol", k: opt.arbol, x: cm(s.x), z: cm(s.z), r: opt.copa }
      : { id: newId(), t: "objeto", k: this.goods, x: cm(s.x), z: cm(s.z), a });
  }
  /** Rumbo de un mueble: paralelo a su fila o a la calle que tenga al lado, de cara a la calzada; las señales, de cara al tráfico. */
  private facing(s: { x: number; z: number; dx: number; dz: number }) {
    const { streets } = this.world, n = streets.nearest(s.x, s.z, 40), side = !n || n.side >= 0 ? 0 : Math.PI, head = s.dx || s.dz ? Math.atan2(-s.dx, -s.dz) : n ? streets.at(n.e, n.s).a : 0;
    let a = head + (SIGNS.has(this.goods) ? 0 : Math.PI / 2) + side;
    // una fila trazada en sentido contrario a la calle no se vuelve de espaldas
    if (n && (s.dx || s.dz) && Math.cos(head - streets.at(n.e, n.s).a) < 0) a += Math.PI;
    return Math.atan2(Math.sin(a), Math.cos(a));
  }
  private placing() {
    const list = this.row();
    this.models.show({ trees: list.flatMap((f): Plant[] => (f.t === "arbol" ? [{ ...f, key: "", seed: 1 }] : [])), things: list.flatMap((f): Thing[] => (f.t === "objeto" ? [{ ...f, key: "" }] : [])), decals: list.filter((f) => f.t === "pegatina" || f.t === "rampa") });
  }
  spin(steps: number) {
    const f = this.view(), a = (steps * Math.PI) / 12;
    if (f?.t === "objeto" || f?.t === "pegatina") this.commit({ ...f, a: Math.atan2(Math.sin(f.a + a), Math.cos(f.a + a)) }); else if (f?.t === "edificio" && !f.gone && !this.cutting && !this.planting) this.swing(f, (f.turn ?? 0) + steps * 15, true); else if (this.tool === "pegatina") { stamps.giro += a; this.point(); } else if (this.planting) { this.opt.giro += a; this.point(); }
  }

  /** El cursor se ha movido sin nada pulsado. */
  point() {
    if (this.root.hidden || this.temp || this.press) return;
    const at = this.ground();
    this.cursor = at; this.snapped = false;
    if (at && this.figure) { this.cursor = this.snap(at); return; }
    this.slot = at && this.striking ? vacancy(this.doc.now, ...at) ?? slotAt(this.world, ...at) : null;
    if (!at) { this.hover = null; return; }
    if (this.planting) { this.placing(); return; }
    this.hover = this.find(at);
    if (this.tool === "hueco") { if (this.hover?.t === "muro") { const s = foot(linePoints(this.hover.o.p), at); this.cursor = [s.x, s.z]; this.snapped = true; } return; }
    if (this.drawing) {
      this.cursor = this.snap(at, this.draft[this.draft.length - 1]);
      if (this.tool === "muro" && this.draft.length) this.models.show({ fences: [barrier(this.opt.muro, [...this.draft, this.cursor], this.opt.alto)] }); else this.models.show();
    }
  }

  /** Ajusta un punto a lo que tenga cerca: vértices de muros, zonas y edificios, y luego sus lados. Mayús endereza; Alt lo deja libre. */
  private snap(at: Pt, from?: Pt): Pt {
    this.snapped = false;
    if (this.mouse.shift && from) {
      const prev = this.draft.length > 1 ? this.draft[this.draft.length - 2] : null, base = prev ? Math.atan2(from[1] - prev[1], from[0] - prev[0]) : 0, a = Math.atan2(at[1] - from[1], at[0] - from[0]) - base, step = prev ? Math.PI / 4 : Math.PI / 12, dir = base + Math.round(a / step) * step, d = Math.hypot(at[0] - from[0], at[1] - from[1]) * Math.cos(a + base - dir);
      return [from[0] + Math.cos(dir) * d, from[1] + Math.sin(dir) * d];
    }
    if (this.mouse.alt) return at;
    const r = SNAP * this.scale;
    let point = { d: r, q: at }, side = { d: r * 0.7, q: at };
    const look = (n: number, get: (i: number) => Pt, closed: boolean) => {
      for (let i = 0; i < n; i++) {
        const q = get(i), d = Math.hypot(q[0] - at[0], q[1] - at[1]);
        if (d < point.d) point = { d, q };
        if (!i && !closed) continue;
        const o = get(i ? i - 1 : n - 1);
        if (Math.min(q[0], o[0]) - r > at[0] || Math.max(q[0], o[0]) + r < at[0] || Math.min(q[1], o[1]) - r > at[1] || Math.max(q[1], o[1]) + r < at[1]) continue;
        const f = project(at[0], at[1], o, q);
        if (f.d < side.d) side = { d: f.d, q: [f.x, f.z] };
      }
    };
    const own = this.sel?.id ?? this.sel?.key;
    for (const f of this.world.scene.fences) { const { p } = f; if ((f.id ?? f.key) !== own && Math.abs(p[0] / 10 - at[0]) < 400 && Math.abs(p[1] / 10 - at[1]) < 400) look(p.length / 2, (i) => [p[2 * i] / 10, p[2 * i + 1] / 10], false); }
    for (const f of this.doc.now.add) if ("p" in f && f.t !== "muro" && f.id !== own) { if (!(f.t === "suelo" || f.t === "borrado") || !f.r) look(f.p.length, (i) => f.p[i], isClosed(f)); }
    // al deformar un edificio se ajusta a los de al lado, no a sí mismo
    const self = this.press && this.molding ? this.world.building(this.sel!.key!)?.r : null;
    for (const b of this.game.map.rings) if (b !== self) for (const g of b) if (Math.abs(g[0] / 10 - at[0]) < 150 && Math.abs(g[1] / 10 - at[1]) < 150) look(g.length / 2, (i) => [g[2 * i] / 10, g[2 * i + 1] / 10], true);
    const hit = point.d < r ? point : side.d < r * 0.7 ? side : null;
    this.snapped = !!hit;
    return hit ? hit.q : at;
  }

  private key(e: KeyboardEvent) {
    if (this.workshop) return;
    if ((e.target as Element).matches?.("input:not([type=range]):not([type=checkbox]), select")) { if (e.code === "Escape" || (e.code === "Enter" && (e.target as Element).matches("[type=number]"))) (e.target as HTMLElement).blur(); return; }
    const mod = e.ctrlKey || e.metaKey, { code } = e;
    if (e.key === "Shift") { this.mouse.shift = true; this.point(); }
    if (mod) {
      if (code === "KeyZ") { e.preventDefault(); if (this.draft.length) { this.draft.pop(); this.point(); } else if (e.shiftKey) this.doc.redo(); else this.doc.undo(); }
      else if (code === "KeyY") { e.preventDefault(); this.doc.redo(); }
      else if (code === "KeyD") { e.preventDefault(); this.copy(); }
      else if (code === "KeyS") { e.preventDefault(); this.panel.save(); }
      return;
    }
    // con el foco en un botón o un mando, esas teclas son suyas
    const busy = (e.target as Element).matches?.("button, input");
    if (/^(Key[WASDQE]|Shift|Space)/.test(code) || (/^Arrow/.test(code) && !busy)) this.keys.add(code);
    if (e.repeat) return;
    const n = /^(?:Digit|Numpad)(\d)$/.exec(code);
    const tool = TOOLS.find((t) => t[3] === (n ? n[1] : code.replace("Key", "")));
    if (tool) this.use(tool[0]);
    else if (this.tip && /^[+-]$/.test(e.key)) this.resize(e.key === "+" ? 1 : -1);
    else if (code === "KeyV") this.use("elegir");
    else if (code === "KeyR") this.spin(e.shiftKey ? -1 : 1);
    else if (code === "KeyP") { this.orbit.plan(!this.orbit.flat); this.panel.draw(); }
    else if (code === "KeyF") this.panel.togglePhoto();
    else if (code === "Delete" || code === "Backspace") { if (this.draft.length) { this.draft.pop(); this.point(); } else this.erase(); }
    else if ((code === "Enter" || code === "NumpadEnter") && !busy) this.finish();
    else if (code === "Escape") {
      if (this.press) { this.press = null; this.cancel(); }
      else if (this.cutting && !this.draft.length) { this.cutting = false; this.panel.draw(); }
      else if (this.hooked) { this.hooked = null; this.panel.status(); }
      else if (this.opt.unir) { this.opt.unir = false; this.panel.draw(); }
      else if (this.draft.length || this.open_) { this.open_ = null; this.note = ""; this.cancel(); this.panel.status(); }
      else if (this.style) { this.style = null; this.panel.draw(); }
      else if (this.tool !== "elegir") this.use("elegir"); else this.select(null);
    }
  }

  /** Lo que mide lo que se está trazando. */
  measure(p: Pt[], closed: boolean) { const m = (v: number, d = 1) => v.toLocaleString("es-ES", { maximumFractionDigits: d }); return closed && p.length > 2 ? `${m(Math.abs(areaOf(p)), 0)} m²` : `${m(lengthOf(p))} m`; }
}

const barrier = (k: number, p: Pt[], h?: number): Barrier => ({ k, ...(h ? { h } : {}), p: p.flatMap(([x, z]) => [x * 10, z * 10]), key: "" });
/** Punto que precede a un asa, para enderezar respecto a él. */
function neighbour(f: Feature, g: Grip): Pt | undefined { if (!("p" in f) || !("i" in g)) return undefined; return f.p[g.i - 1] ?? f.p[g.k === "punto" ? g.i + 1 : f.p.length - 1]; }
