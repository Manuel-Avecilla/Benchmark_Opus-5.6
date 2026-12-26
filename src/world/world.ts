import * as THREE from "three";
import { buildingsGeometry, decksGeometry, footbridgeGeometry, landmarksGeometry } from "./buildings";
import { Walls } from "./collision";
import { loadBuildings, loadGround, loadWorld, type Terrain, type WorldInfo } from "./data";
import { NIGHT } from "./daylight";
import { fences } from "./fences";
import { groundMesh } from "./ground";
import { streetFurniture } from "./furniture";
import { lettering } from "./lettering";
import { Lamps, pylons, signs, trees } from "./props";
import { Scrub } from "./scrub";
import { buildingSite } from "./site";
import { StreetMap } from "./streets";
import { buildTextureArray, worldMaterial } from "./textures";

export const VIEW = 1100;
/** Distancia a la que dejan de verse las marcas viales y los bordillos. */
const MARKS = 250;

/** Escenario completo. Los sectores se cargan por cercanía y, como todo cabe en memoria, no se descargan. */
export class World {
  readonly group = new THREE.Group();
  readonly walls = new Walls();
  readonly lamps: Lamps;
  private fences: THREE.Group;
  private signs: ReturnType<typeof signs>;
  private scrub: Scrub;
  readonly streets: StreetMap;
  private pending: { ix: number; iy: number; x: number; z: number }[];
  private done = new Set<string>();
  private groundMat: THREE.Material;
  private buildMat: THREE.Material;
  private culled: THREE.Object3D[] = [];
  private active = 0;
  failed = 0;
  /** Aviso con las huellas de cada sector cargado, para el plano. */
  onBuildings: (rings: number[][][]) => void = () => {};

  private constructor(readonly info: WorldInfo, readonly terrain: Terrain, treeData: Int16Array) {
    const tex = buildTextureArray();
    this.groundMat = worldMaterial(tex, true);
    this.groundMat.side = THREE.DoubleSide;
    this.buildMat = worldMaterial(tex, false);
    this.streets = new StreetMap(info);
    this.lamps = new Lamps(this.streets, terrain, info.extras.filter((p) => p[0] === "globo").map((p) => [p[1] / 10, p[2] / 10, p[3]]));
    this.fences = fences(info.fences, terrain, this.walls);
    const forest = trees(treeData, terrain);
    this.culled.push(...forest.children, ...this.lamps.group.children, ...this.fences.children);
    this.signs = signs(info.signs, terrain);
    this.scrub = new Scrub(terrain);
    const furniture = streetFurniture(info, terrain, this.streets, this.walls);
    this.culled.push(...furniture.children);
    this.group.add(forest, this.lamps.group, this.signs, this.scrub.mesh, pylons(info.pylons, terrain), lettering(info, this.walls), furniture, this.fences, buildingSite(terrain, this.walls));
    this.fences.children.forEach((o) => { o.userData.limit = 300; });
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

  static async load() {
    const { info, terrain, trees: t } = await loadWorld();
    return new World(info, terrain, t);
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
        try { await this.sector(s.ix, s.iy); this.done.add(`${s.ix},${s.iy}`); } catch (e) { this.failed++; console.error(e); }
        this.active--;
      }
    };
    await Promise.all(Array.from({ length: parallel }, worker));
  }

  private async sector(ix: number, iy: number) {
    const [ground, buildings] = await Promise.all([loadGround(ix, iy), loadBuildings(ix, iy)]);
    const mesh = groundMesh(ground, this.groundMat);
    mesh.position.set(this.info.west + ix * this.info.sector, 0, this.info.north + iy * this.info.sector);
    this.group.add(mesh);
    this.culled.push(mesh);
    mesh.geometry.computeBoundingSphere();
    this.onBuildings(buildings.map((b) => b.r));
    const geo = buildingsGeometry(buildings, this.walls);
    if (geo) {
      const b = new THREE.Mesh(geo, this.buildMat);
      b.castShadow = b.receiveShadow = true;
      geo.computeBoundingSphere();
      this.group.add(b);
      this.culled.push(b);
    }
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
    for (const o of this.culled) {
      if (o.userData.night && NIGHT.value < 0.02) { o.visible = false; continue; }
      const m = o as THREE.Mesh, sphere = (o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).boundingSphere! : m.geometry.boundingSphere!;
      this.tmp.copy(sphere.center);
      if (!(o as THREE.InstancedMesh).isInstancedMesh) this.tmp.multiplyScalar(o.scale.x).add(o.position);
      const away = Math.hypot(this.tmp.x - cam.x, this.tmp.z - cam.z) - sphere.radius * o.scale.x;
      o.visible = away < (o.userData.limit ?? VIEW);
      if (o.userData.plain) m.geometry.setDrawRange(0, away > MARKS ? o.userData.plain : Infinity);
    }
  }
}
