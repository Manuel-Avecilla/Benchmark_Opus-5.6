import * as THREE from "three";
import type { Terrain, WorldInfo } from "../world/data";

const PX = 1024, NEAR = 330, KEEP = 60, AT_ONCE = 4;
const SERVICE = "https://www.ign.es/wms-inspire/pnoa-ma?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=OI.OrthoimageCoverage&STYLES=&CRS=EPSG:25830&FORMAT=image/jpeg";
interface Tile { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; used: number; state: "wait" | "busy" | "ready" | "bad"; ix: number; iy: number }

/** Foto aérea PNOA del IGN extendida sobre el terreno, para calcar encima. Se pide por sectores y solo cuando se enciende. */
export class Photo {
  readonly group = new THREE.Group();
  private tiles = new Map<string, Tile>();
  private clock = 0; private busy = 0;
  opacity = 0.75;
  onChange: () => void = () => {};

  constructor(private info: WorldInfo, private terrain: Terrain) { this.group.visible = false; }

  get on() { return this.group.visible; }
  set on(yes: boolean) { this.group.visible = yes; this.onChange(); }
  /** Lo que falta por llegar de lo que se está viendo, y si el servicio falla. */
  get status() { const near = [...this.tiles.values()].filter((t) => t.mesh.visible); return { left: near.filter((t) => t.state === "wait" || t.state === "busy").length, bad: near.filter((t) => t.state === "bad").length }; }

  update(x: number, z: number, dist: number) {
    if (!this.on) return;
    const { sector: s, west, north, size } = this.info, r = Math.min(NEAR, Math.max(120, dist * 0.8));
    this.clock++;
    for (const t of this.tiles.values()) t.mesh.visible = false;
    const want: { t: Tile; d: number }[] = [];
    for (let ix = Math.max(0, Math.floor((x - r - west) / s)); ix <= Math.min(size[0] / s - 1, Math.floor((x + r - west) / s)); ix++) for (let iy = Math.max(0, Math.floor((z - r - north) / s)); iy <= Math.min(size[1] / s - 1, Math.floor((z + r - north) / s)); iy++) {
      const k = `${ix},${iy}`;
      let t = this.tiles.get(k);
      if (!t) this.tiles.set(k, (t = this.tile(ix, iy)));
      t.used = this.clock; t.mesh.visible = true; t.mesh.material.opacity = t.state === "ready" ? this.opacity : 0;
      if (t.state === "wait") want.push({ t, d: Math.hypot(west + (ix + 0.5) * s - x, north + (iy + 0.5) * s - z) });
    }
    want.sort((a, b) => a.d - b.d);
    for (const { t } of want) { if (this.busy >= AT_ONCE) break; void this.fetch(t); }
    if (this.tiles.size > KEEP) for (const [k, t] of [...this.tiles].sort((a, b) => a[1].used - b[1].used).slice(0, this.tiles.size - KEEP)) if (t.used < this.clock && t.state !== "busy") { this.tiles.delete(k); this.drop(t); }
  }

  /** Vuelve a pedir lo que falló. */
  retry() { for (const t of this.tiles.values()) if (t.state === "bad") t.state = "wait"; }

  private drop(t: Tile) { this.group.remove(t.mesh); t.mesh.geometry.dispose(); t.mesh.material.map?.dispose(); t.mesh.material.dispose(); }

  private tile(ix: number, iy: number): Tile {
    const { sector: s, west, north, cell } = this.info, n = s / cell, x0 = west + ix * s, z0 = north + iy * s, pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = x0 + i * cell, z = z0 + j * cell; pos.push(x, this.terrain.bare(x, z) + 0.22, z); uv.push(i / n, 1 - j / n); }
    // la misma diagonal que la malla del suelo: si no, asomaría entre medias
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1; idx.push(a, c, b, b, c, c + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    mesh.renderOrder = 2;
    this.group.add(mesh);
    return { mesh, used: 0, state: "wait", ix, iy };
  }

  private async fetch(t: Tile) {
    const { sector: s, west, north, origin: [ox, oz] } = this.info, e = ox + west + t.ix * s, n = oz - north - t.iy * s;
    t.state = "busy"; this.busy++;
    try {
      const map = await new THREE.TextureLoader().setCrossOrigin("anonymous").loadAsync(`${SERVICE}&BBOX=${e},${n - s},${e + s},${n}&WIDTH=${PX}&HEIGHT=${PX}`);
      map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
      t.mesh.material.map = map; t.mesh.material.needsUpdate = true; t.state = "ready";
    } catch { t.state = "bad"; }
    this.busy--; this.onChange();
  }
}
