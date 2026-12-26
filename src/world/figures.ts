import * as THREE from "three";
import { FIGURE, type Body, type Figure, type Piece } from "../map/figures";
import type { Pt } from "../map/shapes";
import { faceOf, FACES } from "./skins";
import { Tex, worldMaterial } from "./textures";

/** Dibujos del juego con los que se puede forrar una pieza, además de los de las fachadas: clave, capa, nombre y metros por repetición. */
const CLOTHS: [string, [string, Tex, string][]][] = [["Suelos y cubiertas", [["teja", Tex.RoofTile, "Teja"], ["solares", Tex.Solar, "Placa solar"], ["hierba", Tex.Grass, "Césped"], ["losa", Tex.SidewalkB, "Baldosa"], ["patio", Tex.YardTile, "Losa de patio"], ["mar", Tex.Water, "Agua"]]]];
export const WRAPS = [...FACES, ...CLOTHS];
const CLOTH = new Map(CLOTHS.flatMap(([, l]) => l.map(([k, t]): [string, Tex] => [k, t])));
export const wrapOf = (k: string | undefined): Tex | undefined => (k === undefined ? undefined : faceOf(k) ?? CLOTH.get(k));
/** Metros de cada repetición si no se dice otra cosa: una ventana ocupa tres; un ladrillo o una teja, bastante menos. */
const SMALL = new Set(["ladrillo", "ladrillo_fino", "piedra", "granito", "lamas", "chapa", "nave", "nervada", "celosia", ...CLOTH.keys()]);
export const spanOf = (p: Piece) => p.e ?? (p.t && SMALL.has(p.t) ? 1.5 : 3);

/** Extruye una silueta de −0,5 a 0,5 un metro de fondo. */
const extrude = (outline: Pt[]) => new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y))), { depth: 1, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, -0.5);
const arch: Pt[] = [[-0.5, -0.5], ...Array.from({ length: 11 }, (_, i): Pt => [-Math.cos((i / 10) * Math.PI) * 0.5, Math.sin((i / 10) * Math.PI) * 0.5]), [0.5, -0.5], [0.34, -0.5], ...Array.from({ length: 11 }, (_, i): Pt => [Math.cos((i / 10) * Math.PI) * 0.34, Math.sin((i / 10) * Math.PI) * 0.34]), [-0.34, -0.5]];
/** Cada cuerpo, en un cubo de un metro. */
const SHAPES: Record<Exclude<Body, "perfil">, () => THREE.BufferGeometry> = {
  caja: () => new THREE.BoxGeometry(1, 1, 1), cilindro: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 16), cono: () => new THREE.ConeGeometry(0.5, 1, 16), esfera: () => new THREE.SphereGeometry(0.5, 16, 10),
  semiesfera: () => new THREE.SphereGeometry(0.5, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 2, 1).translate(0, -0.5, 0), piramide: () => new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4),
  cuna: () => extrude([[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5]]).rotateY(-Math.PI / 2), prisma: () => extrude([[-0.5, -0.5], [0.5, -0.5], [0, 0.5]]), hexagono: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
  tubo: () => new THREE.LatheGeometry([[0.4, -0.5], [0.5, -0.5], [0.5, 0.5], [0.4, 0.5], [0.4, -0.5]].map(([x, y]) => new THREE.Vector2(x, y)), 16), aro: () => new THREE.TorusGeometry(0.42, 0.08, 6, 20).scale(1, 1, 6.25), arco: () => extrude(arch),
};
const made = new Map<Body, THREE.BufferGeometry>();
/** Geometría de una pieza sin escalar ni girar, con sus triángulos sueltos. */
export function bodyOf(p: Piece): THREE.BufferGeometry {
  if (p.k === "perfil") return loose(extrude(p.o!));
  let g = made.get(p.k);
  if (!g) made.set(p.k, (g = loose(SHAPES[p.k]())));
  return g;
}
const loose = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);
const RAD = Math.PI / 180;
/** Dónde va cada pieza dentro de la figura. */
export const poseOf = ({ p, s, r = [0, 0, 0] }: Piece) => new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * RAD, r[1] * RAD, r[2] * RAD, "YXZ")), new THREE.Vector3(...s));

/** Triángulos de una parte de la figura, con el formato de worldMaterial. */
class Mesh {
  pos: number[] = []; uv: number[] = []; layer: number[] = []; tint: number[] = [];
  add(piece: Piece) {
    const g = bodyOf(piece), a = g.attributes.position, m = poseOf(piece), v = new THREE.Vector3(), { s } = piece, tex = wrapOf(piece.t), n = parseInt(piece.c.slice(1), 16), rgb = [n >> 16, (n >> 8) & 255, n & 255], each = spanOf(piece);
    // un dibujo se repite un número entero de veces en cada cara
    const fit = (size: number) => Math.max(1, Math.round(size / each));
    for (let i = 0; i < a.count; i += 3) {
      const q = [0, 1, 2].map((k) => [a.getX(i + k), a.getY(i + k), a.getZ(i + k)]), e = [0, 1, 2].map((k) => (q[1][k] - q[0][k]) * s[k]), f = [0, 1, 2].map((k) => (q[2][k] - q[0][k]) * s[k]), nx = e[1] * f[2] - e[2] * f[1], ny = e[2] * f[0] - e[0] * f[2], nz = e[0] * f[1] - e[1] * f[0], [ax, ay, az] = [nx, ny, nz].map(Math.abs);
      for (const [x, y, z] of q) {
        v.set(x, y, z).applyMatrix4(m); this.pos.push(v.x, v.y, v.z); this.layer.push(tex ?? Tex.Plain); this.tint.push(...rgb);
        // la cara de delante y las de los lados se leen bien desde fuera
        if (ay > ax && ay > az) this.uv.push((x + 0.5) * fit(s[0]), (0.5 - z) * fit(s[2])); else if (ax > az) this.uv.push((0.5 + (nx > 0 ? -z : z)) * fit(s[2]), (y + 0.5) * fit(s[1])); else this.uv.push((0.5 + (nz > 0 ? x : -x)) * fit(s[0]), (y + 0.5) * fit(s[1]));
      }
    }
  }
  geometry() {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute("wuv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("layer", new THREE.BufferAttribute(new Uint8Array(this.layer), 1)); g.setAttribute("tint", new THREE.BufferAttribute(new Uint8Array(this.tint), 3, true));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.tint.map((c) => Math.pow(c / 255, 2.2)), 3));
    return g;
  }
}
/** Materiales de las figuras: opaco, cristal y luz. */
export interface Coats { solid: THREE.Material; glass: THREE.Material; glow: THREE.Material }
export function coats(texture: THREE.DataArrayTexture): Coats {
  const solid = worldMaterial(texture, false);
  solid.side = THREE.DoubleSide;
  return { solid, glass: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide }), glow: new THREE.MeshBasicMaterial({ vertexColors: true }) };
}
/** Una figura ya montada: una malla por acabado y la caja que la contiene. */
export interface Built { parts: { geo: THREE.BufferGeometry; coat: keyof Coats }[]; box: THREE.Box3 }
export function assemble(parts: Piece[]): Built {
  const coat = { solid: new Mesh(), glass: new Mesh(), glow: new Mesh() }, box = new THREE.Box3();
  for (const p of parts) coat[p.m === "cristal" ? "glass" : p.m === "luz" ? "glow" : "solid"].add(p);
  const list = (["solid", "glass", "glow"] as const).flatMap((k) => { const geo = coat[k].geometry(); if (!geo) return []; geo.computeBoundingBox(); box.union(geo.boundingBox!); return [{ geo, coat: k }]; });
  return { parts: list, box };
}

/** Las figuras que hay ahora: las del juego y las hechas en el editor, que mandan si comparten identificador. */
const shelf = new Map<string, Figure>(), built = new Map<string, { of: Figure; is: Built }>();
export function stock(list: Figure[]) {
  shelf.clear();
  for (const f of list) shelf.set(FIGURE + f.id, f);
  for (const [k, { of, is }] of built) if (shelf.get(k) !== of) { is.parts.forEach((p) => p.geo.dispose()); built.delete(k); }
}
export const figureOf = (kind: string) => shelf.get(kind);
export function builtOf(kind: string): Built | undefined {
  const of = shelf.get(kind);
  if (!of) return undefined;
  let b = built.get(kind);
  if (!b) built.set(kind, (b = { of, is: assemble(of.parts) }));
  return b.is;
}
