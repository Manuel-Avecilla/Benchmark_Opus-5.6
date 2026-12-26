import * as THREE from "three";
import { Composer, keyOf, type Composed, type Scenery } from "../map/compose";
import { loadEdits, type Edits } from "../map/edits";
import { rasterize, repave, type Paving } from "../map/repave";
import { boxOf, meet, type Box } from "../map/shapes";
import { buildingKey, buildingsGeometry, decksGeometry, footbridgeGeometry, landmarksGeometry } from "./buildings";
import { Walls } from "./collision";
import { loadBuildings, loadGround, loadWorld, Surface, type Building, type GroundData, type Terrain, type WorldInfo } from "./data";
import { NIGHT } from "./daylight";
import { Footprints } from "./footprints";
import { fenceLayer } from "./fences";
import type { Solid } from "./layer";
import { furnish, thingLayer } from "./furniture";
import { groundMesh } from "./ground";
import { lettering } from "./lettering";
import { Lamps, pylons, signs, treeLayer } from "./props";
import { Scrub } from "./scrub";
import { buildingSite } from "./site";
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
  /** Suelo y edificios ya cargados. */
  readonly grounds = new THREE.Group(); readonly buildings = new THREE.Group();
  /** Lo que hay en el mapa, con los cambios hechos a mano. */
  scene!: Composed;
  readonly composer: Composer;
  private signs: ReturnType<typeof signs>;
  private scrub: Scrub;
  readonly streets: StreetMap;
  readonly footprints = new Footprints();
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
  /** El mapa ha cambiado a mano. */
  onEdit: () => void = () => {};

  private constructor({ info, terrain, trees }: Loaded, /** Cambios aplicados. */ public edits: Edits, readonly project: Edits, /** El borrador de este navegador partió de otra versión del mapa del proyecto. */ readonly stale: boolean) {
    this.info = info; this.terrain = terrain;
    const tex = (this.textures = buildTextureArray());
    this.groundMat = worldMaterial(tex, true);
    this.groundMat.side = THREE.DoubleSide;
    this.buildMat = worldMaterial(tex, false);
    this.streets = new StreetMap(info);
    this.lamps = new Lamps(terrain);
    this.fences = fenceLayer(terrain, this.walls); this.forest = treeLayer(terrain, this.walls); this.furniture = thingLayer(terrain, this.walls);
    this.composer = new Composer(info, this.generated(trees), new StreetMap(info), (x, z) => (this.footprints.has(x, z) ? Surface.Yard : terrain.original(x, z)));
    this.edit(edits);
    this.signs = signs(info.signs, terrain);
    this.scrub = new Scrub(terrain);
    this.group.add(this.forest.group, this.lamps.group, this.signs, this.scrub.mesh, pylons(info.pylons, terrain), lettering(info, this.walls), this.furniture.group, this.fences.group, this.grounds, this.buildings, buildingSite(terrain, this.walls));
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
    const [data, { edits, project, stale }] = await Promise.all([loadWorld(), loadEdits()]);
    return new World(data, edits, project, stale);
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
  private text(g: Paving) { let t = this.texts.get(g); if (!t) this.texts.set(g, (t = `${g.back ? "o" : g.cls},${g.variant},${g.color}:${g.pieces.map((p) => p.map((q) => `${q[0].toFixed(2)},${q[1].toFixed(2)}`).join()).join()};`)); return t; }
  /** Edificios de cada sector, y en cuál está cada uno de los que han cambiado de aspecto. */
  private blocks = new Map<string, { list: Building[]; mesh: THREE.Mesh | null }>();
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
    this.fences.set(s.fences, boxes); this.forest.set(s.trees); this.furniture.set(s.things, boxes); this.lamps.set(s.things, boxes.length > 0);
    if (!old) return;
    for (const k of new Set([...s.dresses.keys(), ...old.dresses.keys()].filter((k) => s.dresses.get(k) !== old.dresses.get(k)).map((k) => this.homes.get(k)))) if (k) this.build(k);
    this.onEdit();
    await Promise.all(changed.filter((k) => this.done.has(k)).map((k) => { const [ix, iy] = k.split(",").map(Number); return this.ground(ix, iy); }));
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
    return marks.length ? repave(step.data, x, z, size, bare, [], marks, []) : step.data;
  }

  /** Levanta los edificios de un sector con el aspecto que tengan ahora. Los muros solo se cierran la primera vez: su planta no cambia. */
  private build(k: string, walls: Solid = { add: () => 0, remove: () => {} }) {
    const block = this.blocks.get(k)!, geo = buildingsGeometry(block.list, walls, this.scene.dresses);
    if (block.mesh) { this.buildings.remove(block.mesh); block.mesh.geometry.dispose(); }
    if (!geo) return;
    const m = (block.mesh = new THREE.Mesh(geo, this.buildMat));
    m.castShadow = m.receiveShadow = true;
    geo.computeBoundingSphere();
    this.buildings.add(m);
  }
  building(key: string) { const k = this.homes.get(key); return k === undefined ? undefined : this.blocks.get(k)!.list.find((b) => buildingKey(b) === key); }
  /** Edificios de la misma promoción que otro, él incluido. */
  siblings(b: Building) { return b.y === undefined ? [b] : [...this.blocks.values()].flatMap(({ list }) => list.filter((o) => o.y === b.y)); }
  /** ¿Hay alguna marca vial pintada dentro de un recuadro, en un punto que cumpla `test`? */
  painted(b: Box, test: (x: number, z: number) => boolean) {
    for (const o of this.grounds.children as THREE.Mesh[]) {
      const { x, z } = o.position, size = this.info.sector, { position: p, layer } = o.geometry.attributes, index = o.geometry.index!;
      if (!meet(b, { x0: x, z0: z, x1: x + size, z1: z + size })) continue;
      for (let i = o.userData.plain as number; i < index.count; i++) { const v = index.getX(i); if (layer.getX(v) !== (Surface.Paint as number)) continue; const px = x + p.getX(v) / 100, pz = z + p.getZ(v) / 100; if (px >= b.x0 && px <= b.x1 && pz >= b.z0 && pz <= b.z1 && test(px, pz)) return true; }
    }
    return false;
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
    if (this.edits.add.some((f) => f.t === "calle")) { this.composer.forget(); await this.edit(this.edits); }
    this.active--;
  }

  private async sector(ix: number, iy: number) {
    const k = `${ix},${iy}`, [, list] = await Promise.all([this.ground(ix, iy), loadBuildings(ix, iy)]);
    this.done.add(k);
    this.onBuildings(list.map((b) => b.r));
    for (const b of list) { this.footprints.add(b); this.homes.set(buildingKey(b), k); }
    this.blocks.set(k, { list, mesh: null });
    this.build(k, this.walls);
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
    this.signs.material.color.setScalar(1 - 0.55 * NIGHT.value);
    for (const g of [this.grounds, this.buildings, this.fences.group, this.forest.group, this.furniture.group, this.lamps.group]) if (g.visible) for (const o of g.children) {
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
