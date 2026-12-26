import * as THREE from "three";
import type { DataArrayTexture } from "three";
import type { Barrier, Plant, Thing } from "../map/compose";
import type { Terrain } from "../world/data";
import { fenceLayer } from "../world/fences";
import { thingLayer } from "../world/furniture";
import type { Solid } from "../world/layer";
import { stickerLayer, type Decal } from "../world/stickers";
import { Lamps, treeLayer } from "../world/props";

const AIR: Solid = { add: () => 0, remove: () => {} };

/** Piezas del mapa sueltas, sin choques: la muestra de lo que se está colocando y las fichas de cada catálogo. */
export class Models {
  readonly group = new THREE.Group();
  private fences; private trees; private things; private lamps; private decals;

  constructor(terrain: Terrain, texture: DataArrayTexture) {
    this.fences = fenceLayer(terrain, AIR); this.trees = treeLayer(terrain, AIR); this.things = thingLayer(terrain, AIR, texture); this.decals = stickerLayer(terrain); this.lamps = new Lamps(terrain);
    this.group.add(this.fences.group, this.trees.group, this.things.group, this.lamps.group, this.decals.group);
  }

  show({ fences = [], trees = [], things = [], decals = [] }: { fences?: Barrier[]; trees?: Plant[]; things?: Thing[]; decals?: Decal[] } = {}) { this.decals.set(decals); this.fences.set(fences); this.trees.set(trees); this.things.set(things); this.lamps.set(things, false); }
}

const W = 132, H = 96;
/** Fotografía piezas para las fichas del panel, con un dibujante propio que se cierra al acabar. */
export function portraits<K>(texture: DataArrayTexture, list: K[], what: (k: K) => Parameters<Models["show"]>[0]): string[] {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }), flat = { bare: () => 0, height: () => 0, rise: () => 0 } as unknown as Terrain, models = new Models(flat, texture);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, W / H, 0.1, 200), sun = new THREE.DirectionalLight(0xfff2dc, 2.6), box = new THREE.Box3(), c = new THREE.Vector3(), s = new THREE.Vector3(), one = new THREE.Box3();
  renderer.setSize(W, H, false); sun.position.set(3, 6, 5);
  scene.add(models.group, sun, new THREE.HemisphereLight(0xdfeaff, 0x8a7a60, 1.7));
  const out = list.map((k) => {
    models.show(what(k)); models.group.updateMatrixWorld(true);
    box.makeEmpty();
    models.group.traverse((o) => { const m = o as THREE.InstancedMesh; if (!m.isMesh) return; if (m.userData.night) { m.visible = false; return; } if (m.isInstancedMesh) { m.computeBoundingBox(); one.copy(m.boundingBox!); } else { m.geometry.computeBoundingBox(); one.copy(m.geometry.boundingBox!); } box.union(one); });
    box.getCenter(c); box.getSize(s);
    const far = (Math.max(s.y, Math.hypot(s.x, s.z) * (H / W)) / 2 / Math.tan((camera.fov * Math.PI) / 360)) * 1.08 + Math.min(s.x, s.z) / 2;
    camera.position.set(c.x + far * 0.5, c.y + far * 0.28, c.z + far * 0.82); camera.lookAt(c);
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL("image/webp", 0.85);
  });
  models.show(); renderer.dispose(); renderer.forceContextLoss();
  return out;
}
