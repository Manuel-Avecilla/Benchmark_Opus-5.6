import * as THREE from "three";
import { Composer, keyOf, type Composed, type Scenery } from "../map/compose";
import { loadEdits, type Edits } from "../map/edits";
import { rasterize, repave } from "../map/repave";
import { meet, type Box } from "../map/shapes";
import { buildingsGeometry, decksGeometry, footbridgeGeometry, landmarksGeometry } from "./buildings";
import { Walls } from "./collision";
import { loadBuildings, loadGround, loadWorld, Surface, type GroundData, type Terrain, type WorldInfo } from "./data";
import { NIGHT } from "./daylight";
import { Footprints } from "./footprints";
import { fenceLayer } from "./fences";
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
  private footprints = new Footprints();
  private pending: { ix: number; iy: number; x: number; z: number }[];
  private done = new Set<string>();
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
    const tex = buildTextureArray();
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
    for (const g of s.ground) mark(g.box, () => `${g.cls},${g.variant},${g.color}:${g.pieces.map((p) => p.map((q) => `${q[0].toFixed(2)},${q[1].toFixed(2)}`).join()).join()};`);
    for (const r of s.stripes) mark({ x0: r.p[0][0], z0: r.p[0][1], x1: r.p[0][0], z1: r.p[0][1] }, () => `${r.c}:${r.p.map((q) => `${q[0].toFixed(2)},${q[1].toFixed(2)}`).join()};`);
    const changed = [...new Set([...now.keys(), ...this.paved.keys()])].filter((k) => now.get(k) !== this.paved.get(k));
    this.paved = now;
    const boxes = changed.map((k): Box => { const [ix, iy] = k.split(",").map(Number), x0 = west + ix * sector, z0 = north + iy * sector; return { x0, z0, x1: x0 + sector, z1: z0 + sector }; });
    for (const b of boxes) terrain.restore(b);
    for (const b of boxes) rasterize(terrain.patch(b), b.x0, b.z0, sector, s.ground.filter((g) => meet(g.box, b)));
    this.fences.set(s.fences, boxes); this.forest.set(s.trees); this.furniture.set(s.things, boxes); this.lamps.set(s.things, boxes.length > 0);
    if (!old) return;
    this.onEdit();
    await Promise.all(changed.filter((k) => this.done.has(k)).map((k) => { const [ix, iy] = k.split(",").map(Number); return this.ground(ix, iy); }));
  }

  /** Pone o rehace el suelo de un sector, con los cambios que haya cuando termina de cargar. */
  private async ground(ix: number, iy: number) {
    const k = `${ix},${iy}`, { sector, west, north } = this.info;
    let data = this.raw.get(k) ?? (await loadGround(ix, iy));
    if (this.done.has(k)) this.raw.set(k, data);
    const x = west + ix * sector, z = north + iy * sector;
    if (this.paved.has(k)) data = repave(data, x, z, sector, (a, b) => this.terrain.bare(a, b), this.scene.ground, this.scene.stripes, this.scene.shifts);
    const mesh = groundMesh(data, this.groundMat);
    mesh.position.set(x, 0, z); mesh.name = k;
    mesh.geometry.computeBoundingSphere();
    const old = this.grounds.getObjectByName(k) as THREE.Mesh | undefined;
    if (old) { this.grounds.remove(old); old.geometry.dispose(); }
    this.grounds.add(mesh);
  }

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
    const [, buildings] = await Promise.all([this.ground(ix, iy), loadBuildings(ix, iy)]);
    this.done.add(`${ix},${iy}`);
    this.onBuildings(buildings.map((b) => b.r));
    for (const b of buildings) this.footprints.add(b.r);
    const geo = buildingsGeometry(buildings, this.walls);
    if (!geo) return;
    const b = new THREE.Mesh(geo, this.buildMat);
    b.castShadow = b.receiveShadow = true;
    geo.computeBoundingSphere();
    this.buildings.add(b);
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
