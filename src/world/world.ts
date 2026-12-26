import * as THREE from "three";
import { Composer, keyOf, type Composed, type Scenery } from "../map/compose";
import { formOf, loadEdits, type Edits, type Facade, type Ramp } from "../map/edits";
import { loadFigures, type Figure } from "../map/figures";
import { liftOf, reachOf } from "../map/ramps";
import { rasterize, repave, type Paving } from "../map/repave";
import { boxOf, crossing, meet, project, within, type Box, type Pt } from "../map/shapes";
import { buildingKey, buildingsGeometry, decksGeometry, footbridgeGeometry, landmarksGeometry } from "./buildings";
import { Walls } from "./collision";
import { loadBuildings, loadGround, loadWorld, Surface, type Building, type GroundData, type Sign, type Terrain, type WorldInfo } from "./data";
import { NIGHT } from "./daylight";
import { Footprints } from "./footprints";
import { fenceLayer } from "./fences";
import { furnish, thingLayer } from "./furniture";
import { groundMesh } from "./ground";
import { lettering } from "./lettering";
import { Lamps, pylons, signs, treeLayer } from "./props";
import { heirs, reshape, wallsOf, ringsOf, pose } from "./reshape";
import { Scrub } from "./scrub";
import { buildingSite } from "./site";
import { stickerLayer } from "./stickers";
import { stock } from "./figures";
import { StreetMap } from "./streets";
import { buildTextureArray, worldMaterial } from "./textures";

export const VIEW = 1100;
/** Distancia a la que dejan de verse las marcas viales y los bordillos. */
const MARKS = 250;
type Loaded = Awaited<ReturnType<typeof loadWorld>>;

/** Escenario completo. Los sectores se cargan por cercanía y, como todo cabe en memoria, no se descargan. */
export class World {
  readonly group = new THREE.Group();
  readonly walls = new Walls();
  readonly lamps: Lamps;
  readonly fences: ReturnType<typeof fenceLayer>;
  readonly forest: ReturnType<typeof treeLayer>;
  readonly furniture: ReturnType<typeof thingLayer>;
  readonly stickers: ReturnType<typeof stickerLayer>;
  /** Suelo y edificios ya cargados. */
  readonly grounds = new THREE.Group(); readonly buildings = new THREE.Group();
  /** Lo que hay en el mapa, con los cambios hechos a mano. */
  scene!: Composed;
  readonly composer: Composer;
  private signs: ReturnType<typeof signs>;
  private scrub: Scrub;
  readonly streets: StreetMap;
  /** Edificios donde están ahora, y donde los pone el mapa: las calles se miden siempre contra estos. */
  readonly footprints = new Footprints(); private plots = new Footprints();
  private pending: { ix: number; iy: number; x: number; z: number }[];
  private done = new Set<string>();
  /** Texturas de suelos y fachadas, una por capa. */
  readonly textures: THREE.DataArrayTexture;
  private groundMat: THREE.Material;
  private buildMat: THREE.Material;
  private active = 0;
  failed = 0;
  /** Cuánto más lejos que en el juego se ven las cosas: lo usa el editor, que mira desde arriba. */
  reach = 1;
  /** Aviso con las huellas de cada sector cargado, para el plano. */
  onBuildings: (rings: number[][][]) => void = () => {};
  /** Un edificio ha cambiado de planta: la de antes y la de ahora. */
  onReshape: (old: number[][], now: number[][]) => void = () => {};
  /** El mapa ha cambiado a mano. */
  onEdit: () => void = () => {};

  private constructor({ info, terrain, trees }: Loaded, /** Cambios aplicados. */ public edits: Edits, readonly project: Edits, /** El borrador de este navegador partió de otra versión del mapa del proyecto. */ readonly stale: boolean, /** Figuras registradas en el juego. */ readonly figures: Figure[]) {
    this.info = info; this.terrain = terrain;
    const tex = (this.textures = buildTextureArray());
    this.groundMat = worldMaterial(tex, true);
    this.groundMat.side = THREE.DoubleSide;
    this.buildMat = worldMaterial(tex, false);
    this.streets = new StreetMap(info);
    this.lamps = new Lamps(terrain);
    this.fences = fenceLayer(terrain, this.walls); this.forest = treeLayer(terrain, this.walls); this.furniture = thingLayer(terrain, this.walls, tex); this.stickers = stickerLayer(terrain);
    this.composer = new Composer(info, this.generated(trees), new StreetMap(info), (x, z) => (this.plots.has(x, z) ? Surface.Yard : terrain.original(x, z)), (key) => { const b = this.original(key); return b && ringsOf(b); });
    this.edit(edits);
    this.signs = signs(info.signs, terrain);
    this.scrub = new Scrub(terrain); this.plant();
    this.group.add(this.forest.group, this.lamps.group, this.signs.mesh, this.scrub.mesh, pylons(info.pylons, terrain), lettering(info, this.walls), this.furniture.group, this.stickers.group, this.fences.group, this.grounds, this.buildings, buildingSite(terrain, this.walls));
    for (const geometry of [decksGeometry(info.decks, terrain, this.walls), footbridgeGeometry(info, terrain, this.walls), landmarksGeometry(info.landmarks, this.walls)]) {
      const mesh = new THREE.Mesh(geometry, this.buildMat);
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    // el límite jugable es una barrera invisible más
    const p = this.streets.poly;
    p.forEach(([x, z], i) => this.walls.add(x, z, ...p[(i + 1) % p.length], undefined, undefined, -Infinity));
    const half = info.sector / 2;
    this.pending = info.sectors.map(([ix, iy]) => ({ ix, iy, x: info.west + ix * info.sector + half, z: info.north + iy * info.sector + half }));
  }
  readonly info: WorldInfo;
  readonly terrain: Terrain;

  static async load() {
    const [data, { edits, project, stale }, figures] = await Promise.all([loadWorld(), loadEdits(), loadFigures()]);
    return new World(data, edits, project, stale, figures);
  }

  /** El mapa tal como sale de tools/build.py, en elementos sueltos. */
  private generated(trees: Int16Array): Scenery {
    const { info, terrain } = this, fences = info.fences.map(([k, p]) => ({ k, p, key: keyOf.fence(k, p) }));
    const plants = Array.from({ length: trees.length / 3 }, (_, i) => { const x = trees[i * 3] / 10, z = trees[i * 3 + 1] / 10, v = trees[i * 3 + 2]; return { k: Math.floor(v / 1000), x, z, r: (v % 1000) / 10, seed: i * 3 + 1, key: keyOf.tree(x, z) }; }).filter((t) => terrain.deck(t.x, t.z) === -Infinity);
    return { fences, trees: plants, ...furnish(info, terrain, this.streets) };
  }

  /** Sectores con el suelo cambiado, y con qué. */
  private paved = new Map<string, string>();
  private raw = new Map<string, GroundData>();
  /** Últimos pasos del suelo de cada sector, sin las marcas nuevas: añadir un cambio al final no obliga a rehacer los de antes. */
  private steps = new Map<string, { how: string[]; data: GroundData }[]>();
  private texts = new WeakMap<Paving, string>();
  /** Descripción de un cambio de firme: dos iguales dejan el mismo suelo. */
  private text(g: Paving) { let t = this.texts.get(g); if (!t) this.texts.set(g, (t = `${g.back ? "o" : g.cls},${g.variant},${g.color},${g.own ? 1 : 0},${g.tilt ? `${g.tilt.road},${g.tilt.kerb}` : ""}:${g.pieces.map((p) => p.map((q) => `${q[0].toFixed(2)},${q[1].toFixed(2)}`).join()).join()};`)); return t; }
  /** Edificios de cada sector, y en cuál está cada uno de los que han cambiado de aspecto. */
  private blocks = new Map<string, { list: Building[]; mesh: THREE.Mesh | null; walls: number[] }>();
  private homes = new Map<string, string>();
  /** Aplica unos cambios sobre el mapa generado y rehace solo lo que sale distinto. Espera al suelo nuevo. */
  async edit(edits: Edits) {
    this.edits = edits;
    const { info, terrain } = this, old = this.scene, s = (this.scene = this.composer.compose(edits));
    if (s.roads !== (old?.roads ?? "")) this.streets.load(s.nodes, s.edges);
    const now = new Map<string, string>(), { sector, west, north } = info;
    const mark = (b: Box, what: () => string) => {
      let text = "";
      for (let ix = Math.floor((b.x0 - west) / sector); ix <= Math.floor((b.x1 - west) / sector); ix++) for (let iy = Math.floor((b.z0 - north) / sector); iy <= Math.floor((b.z1 - north) / sector); iy++) { const k = `${ix},${iy}`; now.set(k, (now.get(k) ?? "") + (text ||= what())); }
    };
    for (const g of s.ground) mark(g.box, () => this.text(g));
    for (const r of s.stripes) mark({ x0: r.p[0][0], z0: r.p[0][1], x1: r.p[0][0], z1: r.p[0][1] }, () => `${r.c}:${r.p.map((q) => `${q[0].toFixed(2)},${q[1].toFixed(2)}`).join()};`);
    const changed = [...new Set([...now.keys(), ...this.paved.keys()])].filter((k) => now.get(k) !== this.paved.get(k));
    this.paved = now;
    const boxes = changed.map((k): Box => { const [ix, iy] = k.split(",").map(Number), x0 = west + ix * sector, z0 = north + iy * sector; return { x0, z0, x1: x0 + sector, z1: z0 + sector }; });
    for (const b of boxes) terrain.restore(b);
    for (const b of boxes) rasterize(terrain.patch(b), b.x0, b.z0, sector, s.ground.filter((g) => meet(g.box, b)));
    const ramps = s.decals.filter((d) => d.t === "rampa"), was = this.ramps;
    if (ramps.length !== was.length || ramps.some((r, i) => r !== was[i])) { this.ramps = ramps; terrain.lean(ramps.map((r) => ({ road: r.k === "elevado", box: reachOf(r), at: liftOf(r) }))); }
    this.shelve(edits); this.stickers.set(s.decals, boxes);
    this.fences.set(s.fences, boxes); this.forest.set(s.trees); this.furniture.set(s.things, boxes); this.lamps.set(s.things, boxes.length > 0);
    if (!old) return;
    const altered = [...new Set([...s.dresses.keys(), ...old.dresses.keys()])].filter((k) => s.dresses.get(k) !== old.dresses.get(k)), form = (f?: Facade) => JSON.stringify(formOf(f ?? {}));
    const moved = this.reform(altered.filter((k) => form(s.dresses.get(k)) !== form(old.dresses.get(k))));
    for (const k of new Set([...moved, ...altered.map((k) => this.homes.get(k))])) if (k) this.build(k, moved.has(k));
    this.onEdit();
    this.plant();
    this.laying = Promise.all([this.laying, ...changed.filter((k) => this.done.has(k)).map((k) => { const [ix, iy] = k.split(",").map(Number); return this.ground(ix, iy); })]);
    await this.laying;
  }

  private ramps: Ramp[] = [];
  /** Pone al día las figuras que se pueden colocar. */
  private shelve(e: Edits) { const own = e.figures ?? [], list = [...this.figures.filter((f) => !own.some((o) => o.id === f.id)), ...own]; if (list.length !== this.shelf.length || list.some((f, i) => f !== this.shelf[i])) stock((this.shelf = list)); }
  /** Todas las figuras: las del juego y las de los cambios. Una hecha a mano sustituye a la del juego con su mismo identificador. */
  shelf: Figure[] = [];

  /** Vuelve a sembrar la hierba que rodea la cámara, con el tono que se le haya dado al suelo. */
  private plant() {
    const lush = this.scene.ground.filter((g) => g.floor !== undefined || g.back || g.own), dyed = lush.some((g) => g.own);
    this.scrub.lush = lush.length > 0;
    // manda lo último que se ha puesto encima
    this.scrub.tone = (x, z) => { if (dyed) for (let i = lush.length - 1; i >= 0; i--) { const g = lush[i]; if (x > g.box.x0 && x < g.box.x1 && z > g.box.z0 && z < g.box.z1 && g.pieces.some((p) => within(p, x, z))) return g.own ? g.color : null; } return null; };
    this.scrub.refresh();
  }

  /** Pone o rehace el suelo de un sector, con los cambios que haya cuando termina de cargar. */
  private async ground(ix: number, iy: number) {
    const k = `${ix},${iy}`, { sector, west, north } = this.info;
    let data = this.raw.get(k) ?? (await loadGround(ix, iy));
    if (this.done.has(k)) this.raw.set(k, data);
    const x = west + ix * sector, z = north + iy * sector;
    if (this.paved.has(k)) data = this.pave(k, data, x, z); else this.steps.delete(k);
    const mesh = groundMesh(data, this.groundMat);
    mesh.position.set(x, 0, z); mesh.name = k;
    mesh.geometry.computeBoundingSphere();
    const old = this.grounds.getObjectByName(k) as THREE.Mesh | undefined;
    if (old) { this.grounds.remove(old); old.geometry.dispose(); }
    this.grounds.add(mesh);
  }

  private pave(k: string, raw: GroundData, x: number, z: number) {
    const { ground, stripes, shifts, roads } = this.scene, size = this.info.sector, box: Box = { x0: x, z0: z, x1: x + size, z1: z + size }, bare = (a: number, b: number) => this.terrain.bare(a, b);
    const ops = ground.filter((g) => meet(g.box, box)), how = [roads, ...ops.map((g) => this.text(g))], steps = this.steps.get(k) ?? [];
    let step = steps.filter((s) => s.how.length <= how.length && s.how.every((t, i) => t === how[i])).sort((a, b) => b.how.length - a.how.length)[0];
    if (!step || step.how.length < how.length) {
      const from = step ? step.how.length - 1 : 0;
      step = { how, data: repave(step?.data ?? raw, x, z, size, bare, ops.slice(from), [], step ? [] : shifts, raw) };
      this.steps.set(k, [...steps.slice(-3), step]);
    }
    const marks = stripes.filter((s) => meet(boxOf(s.p), box));
    return marks.length ? repave(step.data, x, z, size, (a, b) => this.terrain.bare(a, b) + this.terrain.rise(a, b, true), [], marks, []) : step.data;
  }

  /** Levanta los edificios de un sector como sean ahora. Los muros que cierran el paso solo se rehacen si cambia alguna planta. */
  private build(k: string, solid: boolean) {
    const block = this.blocks.get(k)!, { walls } = this;
    if (solid) { block.walls.forEach((id) => walls.remove(id)); block.walls = []; }
    const geo = buildingsGeometry(block.list.filter((b) => !this.razed(b)).map((b) => this.current(b)), { add: (...w) => { if (!solid) return 0; const id = walls.add(...w); block.walls.push(id); return id; }, remove: () => {} }, this.scene.dresses);
    if (block.mesh) { this.buildings.remove(block.mesh); block.mesh.geometry.dispose(); }
    if (!geo) return;
    const m = (block.mesh = new THREE.Mesh(geo, this.buildMat));
    m.castShadow = m.receiveShadow = true;
    geo.computeBoundingSphere();
    this.buildings.add(m);
  }
  /** Suelos que se están rehaciendo. */
  private laying: Promise<unknown> = Promise.resolve();
  /** Edificios quitados, y la huella vacía que ocupa su sitio en el plano. */
  private fallen = new Map<string, number[][]>();
  /** Edificios que ya no son como los del mapa: han cambiado de planta o de sitio, o se han quedado con una medianera al aire. */
  private shapes = new Map<string, Building>();
  private current(b: Building) { return this.shapes.size ? this.shapes.get(buildingKey(b)) ?? b : b; }
  /** ¿Se ha quitado este edificio? */
  razed(b: Building) { return !!this.scene.dresses.get(buildingKey(b))?.gone; }
  /** Edificios quitados que ocupaban un punto. */
  ruins(x: number, z: number) { return [...this.scene.dresses.values()].flatMap((f) => { const b = f.gone && this.original(f.key); return b && ringsOf(b).filter((r) => within(r, x, z)).length % 2 ? [b] : []; }); }
  private original(key: string) { const k = this.homes.get(key); return k === undefined ? undefined : this.blocks.get(k)!.list.find((b) => buildingKey(b) === key); }
  /** Un edificio, como sea ahora. */
  building(key: string) { const b = this.original(key); return b && this.current(b); }
  /** Un edificio con otra forma, sin ponerlo en el mapa. */
  mould(b: Building, f: Facade) { return reshape(b.from ?? b, buildingKey(b), f, (x, z) => this.terrain.bare(x, z)); }
  /** Edificios de la misma promoción que otro, él incluido. */
  siblings(b: Building) { return b.y === undefined ? [b] : [...this.blocks.values()].flatMap(({ list }) => list.filter((o) => o.y === b.y)).map((o) => this.current(o)); }
  /** Cuerpos que forman un mismo edificio con otro, él incluido: los áticos y remates que tiene encima, o lo que lo sostiene. */
  stack(b: Building) {
    const found = new Set([b]), middle = (o: Building): Pt => { const q = boxOf(ringsOf(o)[0]); return [(q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2]; }, on = (a: Building, o: Building) => within(ringsOf(o)[0], ...middle(a));
    for (const a of found) for (const o of this.footprints.around(this.footprints.box(a) ?? boxOf(ringsOf(a)[0]))) if (!found.has(o) && ((o.b !== undefined && on(o, a)) || (a.b !== undefined && on(a, o)))) found.add(o);
    return [...found];
  }

  /**
   * Da su forma a los edificios cambiados y repasa las medianeras de los que tienen al lado: donde dos casas se separan
   * aparece un muro ciego. Devuelve los sectores que hay que volver a levantar.
   */
  private reform(keys: string[]) {
    const { footprints, plots, shapes } = this, stale = new Set<string>(), near = new Set<Building>(), set = (o: Building, now: Building) => {
      const key = buildingKey(o), was = this.current(o);
      if (was === now) return;
      if (now === o) shapes.delete(key); else shapes.set(key, now);
      if (!this.fallen.has(key)) { footprints.swap(was, now); if (was.r !== now.r) this.onReshape(was.r, now.r); }
      stale.add(this.homes.get(key)!);
    };
    const tall = new Set<Building>();
    for (const key of keys) {
      const o = this.original(key), f = this.scene.dresses.get(key);
      if (!o) continue;
      const was = this.current(o), { gone, ...rest } = formOf(f ?? {});
      set(o, f && Object.keys(rest).length ? this.mould(o, f) : o);
      const now = this.current(o);
      if (gone && !this.fallen.has(key)) { this.fallen.set(key, []); footprints.swap(now); this.onReshape(now.r, this.fallen.get(key)!); }
      else if (!gone && this.fallen.has(key)) { footprints.add(now); this.onReshape(this.fallen.get(key)!, now.r); this.fallen.delete(key); }
      stale.add(this.homes.get(key)!);
      for (const b of [was, o, now]) { const q = boxOf(ringsOf(b)[0], 1); for (const n of plots.around(q)) { near.add(n); if (was.t !== now.t) tall.add(n); } }
      near.add(o);
    }
    for (const o of near) {
      if (!o.p?.includes(1)) continue;
      const now = this.current(o), walls = wallsOf(ringsOf(now)), old = wallsOf(ringsOf(o)), f = this.scene.dresses.get(buildingKey(o)), origin = f?.plan ? heirs(wallsOf(f.plan), old) : old.map((_, i) => i);
      const p = walls.map((w, i) => { const v = origin[i] < 0 ? 0 : o.p![origin[i]]; return v === 1 && footprints.joined(w, now) < plots.joined(old[origin[i]], o) ? 3 : v; });
      // si cambia el alto de una de las dos casas, la pared que comparten se ve por encima de la más baja
      const bare = tall.has(o) ? plots.around(boxOf(ringsOf(o)[0], 1)).some((n) => this.current(n).t !== n.t) : !!now.bare;
      if (p.join() === now.p?.join() && bare === !!now.bare) continue;
      const { bare: _, ...rest } = now;
      set(o, !bare && !Object.keys(formOf(f ?? {})).length && p.join() === o.p.join() ? o : { ...rest, ...(bare ? { bare: 1 } : {}), p, key: buildingKey(o), from: o });
    }
    if (stale.size) this.signs.place(this.info.signs.map((s) => this.hang(s)));
    return stale;
  }
  /** Dónde queda un rótulo si su edificio ha cambiado: sobre la pared que mire a su mismo lado, o en ninguna parte. */
  private hang(s: Sign): Sign | null {
    const nx = Math.sin(s.a), nz = Math.cos(s.a), x = s.x / 10, z = s.z / 10, o = this.plots.at(x - nx * 0.6, z - nz * 0.6)[0], now = o && this.current(o);
    if (o && this.razed(o)) return null;
    if (!o || o === now || o.r === now.r) return s;
    const f = this.scene.dresses.get(buildingKey(o)), at = pose(o, f ?? {}), [mx, mz] = at.to([x, z]), a = s.a - at.a, wx = Math.sin(a), wz = Math.cos(a);
    /** Lo que hay desde un punto, siguiendo la dirección en la que mira el rótulo, hasta la pared más cercana que mira igual. */
    const reach = (b: Building, px: number, pz: number, nx: number, nz: number) => {
      let best = Infinity;
      for (const { a, b: e } of wallsOf(ringsOf(b))) { const l = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1; if ((-(e[1] - a[1]) / l) * nx + ((e[0] - a[0]) / l) * nz < 0.9) continue; const c = crossing([px - nx * 15, pz - nz * 15], [px + nx * 15, pz + nz * 15], a, e); if (c && Math.abs(c[0] * 30 - 15) < Math.abs(best)) best = c[0] * 30 - 15; }
      return best;
    };
    const by = reach(now, mx, mz, wx, wz) - reach(o, x, z, nx, nz);
    return Number.isFinite(by) ? { ...s, x: (mx + wx * by) * 10, z: (mz + wz * by) * 10, a, y: f?.lift } : null;
  }
  /** ¿Hay alguna marca vial pintada dentro de un recuadro, en un punto que cumpla `test`? */
  painted(b: Box, test: (x: number, z: number) => boolean) {
    for (const o of this.grounds.children as THREE.Mesh[]) {
      const { x, z } = o.position, size = this.info.sector, { position: p, layer } = o.geometry.attributes, index = o.geometry.index!;
      if (!meet(b, { x0: x, z0: z, x1: x + size, z1: z + size })) continue;
      for (let i = o.userData.plain as number; i < index.count; i++) { const v = index.getX(i); if (layer.getX(v) !== (Surface.Paint as number)) continue; const px = x + p.getX(v) / 100, pz = z + p.getZ(v) / 100; if (px >= b.x0 && px <= b.x1 && pz >= b.z0 && pz <= b.z1 && test(px, pz)) return true; }
    }
    return false;
  }
  /** Bordillo más cercano a un punto: pie y dirección perpendicular a él. */
  kerb(px: number, pz: number, r: number): { x: number; z: number; nx: number; nz: number } | null {
    let best = r, hit = null;
    for (const o of this.grounds.children as THREE.Mesh[]) {
      const { x, z } = o.position, size = this.info.sector, { position: p, layer } = o.geometry.attributes, index = o.geometry.index!;
      if (!meet({ x0: px - r, z0: pz - r, x1: px + r, z1: pz + r }, { x0: x, z0: z, x1: x + size, z1: z + size })) continue;
      for (let i = o.userData.plain as number; i < index.count; i += 3) {
        const v = index.getX(i);
        if (layer.getX(v) !== (Surface.Kerb as number) || Math.abs(x + p.getX(v) / 100 - px) > r + 30 || Math.abs(z + p.getZ(v) / 100 - pz) > r + 30) continue;
        // de sus tres lados, el que va a lo largo
        const q = [0, 1, 2].map((k): Pt => { const n = index.getX(i + k); return [x + p.getX(n) / 100, z + p.getZ(n) / 100]; }), far = [0, 1, 2].map((k) => Math.hypot(q[(k + 1) % 3][0] - q[k][0], q[(k + 1) % 3][1] - q[k][1])), k = far.indexOf(Math.max(...far)), a = q[k], b = q[(k + 1) % 3], f = far[k] > 0.05 ? project(px, pz, a, b) : null;
        if (f && f.d < best) { best = f.d; hit = { x: f.x, z: f.z, nx: -(b[1] - a[1]) / far[k], nz: (b[0] - a[0]) / far[k] }; }
      }
    }
    return hit;
  }
  /** Rayas pintadas de más de dos metros cerca de un punto: centro, rumbo y largo. */
  lines(px: number, pz: number, r: number): { x: number; z: number; a: number; l: number }[] {
    const found: { a: number; c: number; t0: number; t1: number }[] = [], near: Box = { x0: px - r, z0: pz - r, x1: px + r, z1: pz + r };
    for (const o of this.grounds.children as THREE.Mesh[]) {
      const { x, z } = o.position, size = this.info.sector, { position: p, layer } = o.geometry.attributes, index = o.geometry.index!;
      if (!meet(near, { x0: x, z0: z, x1: x + size, z1: z + size })) continue;
      for (let i = o.userData.plain as number; i < index.count; i += 3) {
        const v = index.getX(i), ax = x + p.getX(v) / 100, az = z + p.getZ(v) / 100;
        if (layer.getX(v) !== (Surface.Paint as number) || Math.abs(ax - px) > r + 6 || Math.abs(az - pz) > r + 6) continue;
        const q = [0, 1, 2].map((k): Pt => { const n = index.getX(i + k); return [x + p.getX(n) / 100 - px, z + p.getZ(n) / 100 - pz]; });
        const [l, k] = q.map((s, n) => { const e = q[(n + 1) % 3]; return [Math.hypot(e[0] - s[0], e[1] - s[1]), n]; }).sort((m, n) => n[0] - m[0])[0], s = q[k], e = q[(k + 1) % 3];
        if (l < 0.5) continue;
        // el rumbo, sin sentido: de 0 a π
        const a = (Math.atan2(e[0] - s[0], e[1] - s[1]) + Math.PI * 2) % Math.PI, sn = Math.sin(a), cs = Math.cos(a), t = q.map((o) => o[0] * sn + o[1] * cs), c = q.reduce((m, o) => m + (o[0] * cs - o[1] * sn) / 3, 0), t0 = Math.min(...t), t1 = Math.max(...t);
        const one = found.find((o) => Math.min(Math.abs(o.a - a), Math.PI - Math.abs(o.a - a)) < 0.06 && Math.abs(o.c - c) < 0.2 && t0 < o.t1 + 0.1 && t1 > o.t0 - 0.1);
        if (one) { one.t0 = Math.min(one.t0, t0); one.t1 = Math.max(one.t1, t1); one.c = (one.c + c) / 2; } else found.push({ a, c, t0, t1 });
      }
    }
    return found.filter((o) => o.t1 - o.t0 > 2 && o.t1 - o.t0 < 7).map(({ a, c, t0, t1 }) => ({ x: px + Math.cos(a) * c + (Math.sin(a) * (t0 + t1)) / 2, z: pz - Math.sin(a) * c + (Math.cos(a) * (t0 + t1)) / 2, a, l: t1 - t0 }));
  }
  /** Cambios que ya no encuentran su sitio en el mapa. */
  get lost() { return this.scene.lost + (this.loading ? 0 : [...this.scene.dresses.keys()].filter((k) => !this.homes.has(k)).length); }

  get loading() { return this.pending.length + this.active; }

  private near = { x: 0, z: 0 };
  /** Fija el punto alrededor del cual se cargan antes los sectores. */
  prefer(x: number, z: number) { this.near = { x, z }; }

  /** Carga todos los sectores, del más cercano al más lejano, sin depender del ritmo de dibujado. */
  async loadAll(parallel = 6) {
    const worker = async () => {
      while (this.pending.length) {
        let best = 0, dist = Infinity;
        this.pending.forEach((s, i) => { const d = Math.hypot(s.x - this.near.x, s.z - this.near.z); if (d < dist) { dist = d; best = i; } });
        const [s] = this.pending.splice(best, 1);
        this.active++;
        try { await this.sector(s.ix, s.iy); } catch (e) { this.failed++; console.error(e); }
        this.active--;
      }
    };
    this.active++;
    await Promise.all(Array.from({ length: parallel }, worker));
    // hasta aquí no se sabía en qué fachadas acaban las aceras de las calles cambiadas
    if (this.edits.add.some((f) => f.t === "calle" || (f.t === "edificio" && f.gone))) { this.composer.forget(); await this.edit(this.edits); }
    const formed = this.reform([...this.scene.dresses].filter(([, f]) => Object.keys(formOf(f)).length).map(([k]) => k));
    for (const k of formed) this.build(k, true);
    this.active--;
  }

  private async sector(ix: number, iy: number) {
    const k = `${ix},${iy}`, [, list] = await Promise.all([this.ground(ix, iy), loadBuildings(ix, iy)]);
    this.done.add(k);
    this.onBuildings(list.map((b) => b.r));
    for (const b of list) { this.footprints.add(b); this.plots.add(b); this.homes.set(buildingKey(b), k); }
    this.blocks.set(k, { list, mesh: null, walls: [] });
    this.build(k, true);
  }

  /** ¿Están cargados todos los sectores a menos de r metros? */
  ready(x: number, z: number, r: number) {
    const s = this.info.sector;
    return this.info.sectors.every(([ix, iy]) => {
      const cx = this.info.west + (ix + 0.5) * s, cz = this.info.north + (iy + 0.5) * s;
      return Math.hypot(cx - x, cz - z) > r || this.done.has(`${ix},${iy}`);
    });
  }

  private tmp = new THREE.Vector3();
  /** Prepara el fotograma: oculta lo que queda lejos y pone la hierba y los rótulos a punto. */
  draw(cam: THREE.Vector3) {
    this.scrub.draw(cam);
    // los rótulos no reciben luz: de noche quedan algo más vivos que la fachada
    this.signs.mesh.material.color.setScalar(1 - 0.55 * NIGHT.value);
    for (const g of [this.grounds, this.buildings, this.fences.group, this.forest.group, this.furniture.group, this.stickers.group, this.lamps.group]) if (g.visible) for (const o of g.children) {
      if (o.userData.night && NIGHT.value < 0.02) { o.visible = false; continue; }
      const m = o as THREE.Mesh, many = (o as THREE.InstancedMesh).isInstancedMesh, sphere = many ? (o as THREE.InstancedMesh).boundingSphere! : m.geometry.boundingSphere!;
      this.tmp.copy(sphere.center);
      if (!many) this.tmp.multiplyScalar(o.scale.x).add(o.position);
      const away = Math.hypot(this.tmp.x - cam.x, this.tmp.z - cam.z) - sphere.radius * o.scale.x;
      o.visible = away < Math.min(VIEW * 1.4, (o.userData.limit ?? VIEW) * this.reach);
      if (o.userData.plain) m.geometry.setDrawRange(0, away > MARKS * this.reach ? o.userData.plain : Infinity);
    }
  }
}
