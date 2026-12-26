import * as THREE from "three";
import { random } from "../core/math";
import type { Plant, Thing } from "../map/compose";
import type { Sign, Terrain } from "./data";
import { Surface } from "./data";
import { Layer, type Solid } from "./layer";
import { glowMaterial, glowQuad, joinGlow } from "./lights";
import type { StreetMap } from "./streets";

const CHUNK = 300;

/** Agrupa posiciones por zonas para que el recorte por cámara y distancia sea eficaz. */
export function chunks<T>(items: T[], at: (t: T) => [number, number]) {
  const map = new Map<string, T[]>();
  for (const it of items) {
    const [x, z] = at(it), k = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
    const list = map.get(k);
    if (list) list.push(it); else map.set(k, [it]);
  }
  return map.values();
}

/**
 * Especies en el orden de tools/street.py: frondoso, naranjo, pino, palmera, olivo, jacaranda, plátano de sombra, ciprés,
 * arbolito con tutor, melia, adelfa, arbusto, lavanda, ciruelo rojo y palmera de abanico. Ancho por metro de copa, y alto: base y por metro de copa.
 */
export const SIZES = [[1.25, 2.4, 1.35], [1.25, 1.6, 0.95], [1.2, 3.6, 1.6], [1.2, 4.2, 1.2], [1.25, 1.3, 1], [1.25, 2.8, 1.35], [1.25, 3.2, 1.6], [1.9, 3.4, 1.6], [1.1, 2.2, 0.6], [1.25, 2.4, 1.2], [1.2, 0.5, 1.1], [1.2, 0.3, 0.9], [1.2, 0.15, 0.9], [1.25, 1.8, 1], [1.5, 6.4, 1]];
const SPECIES = SIZES.length, FIRST_BUSH = 10, LAST_BUSH = 12;
function treeTexture() {
  const c = document.createElement("canvas");
  c.width = 128 * SPECIES; c.height = 256; // abajo, la copa vista desde arriba
  const g = c.getContext("2d")!, rnd = random(9);
  /** Copa de manchas dentro de una elipse; más clara arriba. */
  const crown = (k: number, cy: number, rx: number, ry: number, n: number, size: number, [r, gr, b]: number[]) => {
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.28, q = Math.sqrt(rnd()), y = cy + Math.sin(a) * q * ry, l = 46 + rnd() * 34 + (cy - y) * 0.35;
      g.fillStyle = `rgb(${l * r | 0},${l * gr | 0},${l * b | 0})`;
      g.fillRect(k * 128 + 64 + Math.cos(a) * q * rx - size / 2, y - size / 2, size, size * 0.9);
    }
  };
  const trunk = (k: number, x: number, w: number, top: number, color: string) => { g.fillStyle = color; g.fillRect(k * 128 + x, top, w, 128 - top); };
  const branch = (k: number, x0: number, y0: number, x1: number, y1: number, w: number, color: string) => { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.moveTo(k * 128 + x0, y0); g.lineTo(k * 128 + x1, y1); g.stroke(); };
  /** Flores o frutos salpicados por la copa. */
  const dots = (k: number, cy: number, rx: number, ry: number, n: number, size: number, colors: string[]) => {
    for (let i = 0; i < n; i++) { const a = rnd() * 6.28, q = Math.sqrt(rnd()); g.fillStyle = colors[i % colors.length]; g.fillRect(k * 128 + 64 + Math.cos(a) * q * rx, cy + Math.sin(a) * q * ry, size, size); }
  };
  trunk(0, 60, 8, 74, "#5a4330"); crown(0, 48, 46, 42, 420, 10, [0.82, 1.18, 0.5]);
  trunk(1, 61, 6, 84, "#6b5a45"); crown(1, 56, 44, 40, 460, 9, [0.55, 1.05, 0.38]); dots(1, 58, 36, 32, 26, 4, ["#e08a1e"]);
  trunk(2, 60, 8, 44, "#6e4a35"); g.fillStyle = "#6e4a35"; g.fillRect(256 + 40, 46, 48, 4); crown(2, 32, 54, 22, 420, 8, [0.62, 1.05, 0.48]);
  trunk(3, 60, 7, 40, "#7a6248"); for (let y = 44; y < 128; y += 6) { g.fillStyle = "#5d4934"; g.fillRect(384 + 60, y, 7, 2); }
  for (let i = 0; i < 15; i++) {
    const a = Math.PI * (0.98 + (i / 14) * 1.04), l = 46 + rnd() * 10;
    for (let t = 0; t < 1; t += 0.03) { const v = 60 + rnd() * 40, x = 64 + Math.cos(a) * l * t, y = 38 + Math.sin(a) * l * t * 0.7 + t * t * 34; g.fillStyle = `rgb(${v * 0.75 | 0},${v * 1.1 | 0},${v * 0.45 | 0})`; g.fillRect(384 + x - 3, y - 2, 6, 7 - t * 3); }
  }
  trunk(4, 57, 14, 76, "#75695a"); crown(4, 54, 48, 34, 440, 8, [0.95, 1.12, 0.82]);
  // jacaranda: ramas a la vista, copa abierta y flor lila
  trunk(5, 61, 6, 70, "#6a5a4c"); branch(5, 64, 78, 36, 44, 4, "#6a5a4c"); branch(5, 64, 74, 92, 40, 4, "#6a5a4c"); crown(5, 42, 50, 32, 230, 8, [0.8, 1.12, 0.55]); dots(5, 40, 50, 31, 240, 6, ["#8d74b8", "#a48bc9", "#75609c"]);
  // plátano: tronco claro a manchas y copa alta
  trunk(6, 59, 9, 66, "#a59c86"); g.fillStyle = "#7d745f"; for (let y = 76; y < 126; y += 9) g.fillRect(768 + 59 + (y % 5), y, 4, 5); crown(6, 40, 44, 38, 430, 11, [0.98, 1.3, 0.5]);
  // ciprés
  trunk(7, 61, 6, 112, "#5a4432"); for (let y = 4; y < 118; y += 3) { const w = 15 * Math.sin(Math.min(1, (y - 2) / 60) * 1.57) * (y > 100 ? 0.9 : 1); for (let x = -w; x < w; x += 5) { const v = 34 + rnd() * 26; g.fillStyle = `rgb(${v * 0.6 | 0},${v * 1.08 | 0},${v * 0.55 | 0})`; g.fillRect(896 + 64 + x, y, 6, 5); } }
  // arbolito recién plantado, con sus dos tutores
  trunk(8, 62, 3, 50, "#6b5038"); trunk(8, 50, 3, 74, "#a07a50"); trunk(8, 75, 3, 74, "#a07a50"); g.fillStyle = "#a07a50"; g.fillRect(1024 + 50, 80, 28, 3); crown(8, 34, 27, 28, 170, 8, [0.9, 1.3, 0.5]);
  trunk(9, 60, 8, 72, "#54443a"); crown(9, 48, 52, 32, 420, 9, [1.05, 1.32, 0.42]); dots(9, 52, 46, 28, 60, 3, ["#c9b25a"]);
  // matas: la copa llega al suelo
  crown(10, 74, 50, 50, 420, 9, [0.66, 1.1, 0.5]); dots(10, 62, 46, 42, 90, 6, ["#d9678f", "#f0b6c8", "#c44a72"]);
  crown(11, 82, 54, 44, 460, 9, [0.75, 1.18, 0.48]);
  for (let i = 0; i < 150; i++) { const x = 64 + (rnd() - 0.5) * 100, y = 40 + rnd() * 40 + Math.abs(x - 64) * 0.5, v = 80 + rnd() * 40; g.fillStyle = `rgb(${v * 0.85 | 0},${v | 0},${v * 0.72 | 0})`; g.fillRect(1536 + x, y, 3, 128 - y); g.fillStyle = i % 2 ? "#7e6cae" : "#9a88c4"; g.fillRect(1536 + x - 1, y - 8, 5, 12); }
  trunk(13, 61, 6, 78, "#4a352c"); crown(13, 50, 44, 40, 420, 9, [1.2, 0.62, 0.72]);
  // palmera de abanico: penacho redondo y falda de hojas secas
  trunk(14, 59, 10, 48, "#8a7862"); for (let y = 66; y < 128; y += 5) { g.fillStyle = "#6f5f4c"; g.fillRect(1792 + 59, y, 10, 1); }
  for (let i = 0; i < 260; i++) { const y = 40 + rnd() * 30, w = 17 - (y - 40) * 0.3, x = (rnd() - 0.5) * 2 * w, v = 110 + rnd() * 60; g.fillStyle = `rgb(${v | 0},${v * 0.8 | 0},${v * 0.52 | 0})`; g.fillRect(1792 + 64 + x, y, 2, 7); }
  for (let i = 0; i < 17; i++) {
    // cada hoja es un abanico al final de su peciolo
    const a = Math.PI * (0.9 + (i / 16) * 1.2), far = i % 2 ? 30 : 21, x = 64 + Math.cos(a) * far, y = 40 + Math.sin(a) * far * 0.85;
    branch(14, 64, 42, x, y, 2, "#7f8a52");
    for (let k = -4; k <= 4; k++) { const b = a + k * 0.3; branch(14, x, y, x + Math.cos(b) * 15, y + Math.sin(b) * 14 + Math.abs(k) * 0.8, 2, ["#4c6a35", "#658245", "#7d9a56"][(i + k + 9) % 3]); }
  }
  for (let k = 0; k < SPECIES; k++) {
    const cx = k * 128 + 64, cy = 192;
    if (k === 3 || k === 14) { // hojas de palmera en abanico
      for (let i = 0; i < 17; i++) { const a = i / 17 * 6.283, l = 50 + rnd() * 10; for (let q = 4; q < l; q += 3) { const v = 58 + rnd() * 34 + q * 0.3; g.fillStyle = `rgb(${v * 0.75 | 0},${v * 1.08 | 0},${v * 0.45 | 0})`; g.fillRect(cx + Math.cos(a) * q - 4, cy + Math.sin(a) * q - 4, 8, 8); } }
      continue;
    }
    // el color es el de su alzado, más claro hacia el centro
    const from = g.getImageData(k * 128 + 24, 20, 80, 60).data, reach = k === 7 ? 28 : k === 8 ? 36 : 58;
    for (let i = 0; i < 620; i++) {
      const a = rnd() * 6.283, q = 1 - Math.sqrt(i / 620), edge = reach * (0.86 + 0.14 * Math.sin(a * 5 + k) * Math.cos(a * 3)), r = q * edge + rnd() * 9;
      let p = (rnd() * 4800 | 0) * 4;
      for (let n = 0; n < 6 && from[p + 3] < 200; n++) p = (rnd() * 4800 | 0) * 4;
      if (from[p + 3] < 200) continue;
      const l = 1.34 - q * 0.44;
      g.fillStyle = `rgb(${from[p] * l | 0},${from[p + 1] * l | 0},${from[p + 2] * l | 0})`;
      g.fillRect(cx + Math.cos(a) * Math.min(r, 59) - 5, cy + Math.sin(a) * Math.min(r, 59) - 5, 10, 10);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Árboles detectados en la ortofoto y arbustos plantados: tres planos cruzados, como en la época, y la copa cerrada por arriba con una pirámide baja. */
export function treeLayer(terrain: Terrain, walls: Solid) {
  const plane = new THREE.PlaneGeometry(2.2, 2.2);
  plane.translate(0, 1.05, 0);
  const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let k = 0; k < 3; k++) {
    const p = plane.clone().rotateY((k * Math.PI) / 3), base = pos.length / 3;
    pos.push(...p.attributes.position.array); uv.push(...p.attributes.uv.array);
    for (let i = 0; i < 4; i++) nor.push(0, 1, 0);
    idx.push(...Array.from(p.index!.array, (i) => i + base));
  }
  for (let i = 1; i < uv.length; i += 2) uv[i] = 0.5 + uv[i] / 2; // el alzado, en la mitad de arriba
  const top = pos.length / 3;
  for (const [x, z] of [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x * 0.92, x ? 1.18 : 1.74, z * 0.92); uv.push(0.5 + x * 0.48, 0.25 + z * 0.24); nor.push(0, 1, 0); }
  idx.push(...[1, 2, 3, 4].flatMap((i) => [top, top + (i % 4) + 1, top + i]));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geo.setIndex(idx);
  const mat = new THREE.MeshLambertMaterial({ map: treeTexture(), alphaTest: 0.5, side: THREE.DoubleSide });
  // sin invertir la normal en la cara trasera: la copa se ilumina por igual
  const pick = (s: { vertexShader: string }) => { s.vertexShader = s.vertexShader.replace("void main() {", "attribute float species;\nvoid main() {").replace("#include <uv_vertex>", `#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv.x = (vMapUv.x + species) / ${SPECIES}.0;\n#endif`); };
  // la sombra necesita la misma silueta
  const depth = new THREE.MeshDepthMaterial({ map: mat.map, alphaTest: 0.5, side: THREE.DoubleSide });
  depth.onBeforeCompile = pick;
  // la tapa de la copa solo se ve por arriba: desde debajo sería una lámina oscura
  mat.onBeforeCompile = (s) => { pick(s); s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", "if (!gl_FrontFacing && vMapUv.y < 0.5) discard;\n#include <map_fragment>").replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;"); };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const bush = (t: Plant) => t.k >= FIRST_BUSH && t.k <= LAST_BUSH;
  // las matas son bajas: se dejan de dibujar mucho antes que los árboles
  return new Layer<Plant>(walls, (t) => `${bush(t)},${Math.floor(t.x / CHUNK)},${Math.floor(t.z / CHUNK)}`, (t) => [[t.x, t.z]], (part) => {
    const mesh = new THREE.InstancedMesh(geo.clone(), mat, part.length), species = new Float32Array(part.length);
    mesh.customDepthMaterial = depth;
    part.forEach(({ k: kind, x, z, r, seed }, k) => {
      const rnd = random(seed);
      q.setFromAxisAngle(up, rnd() * 3);
      m.compose(new THREE.Vector3(x, terrain.bare(x, z), z), q, new THREE.Vector3(r * SIZES[kind][0], ((SIZES[kind][1] + r * SIZES[kind][2]) * (0.88 + rnd() * 0.28)) / 2.1, r * SIZES[kind][0]));
      species[k] = kind;
      mesh.setMatrixAt(k, m);
      mesh.setColorAt(k, col.setHSL(0.24 + rnd() * 0.06, 0.25, 0.72 + rnd() * 0.2));
    });
    mesh.userData.limit = bush(part[0]) ? 190 : 620; mesh.userData.own = true;
    mesh.geometry.setAttribute("species", new THREE.InstancedBufferAttribute(species, 1));
    mesh.computeBoundingSphere();
    mesh.castShadow = true;
    return [mesh];
  });
}

/** Mobiliario que da luz. */
export const LAMPS = new Set(["farola", "globo"]);
interface Lamp { mesh: THREE.InstancedMesh; glow: THREE.InstancedMesh; i: number; x: number; y: number; z: number; /** Punto de luz. */ hx: number; hz: number; fallen: boolean }
/** Sitios de las farolas de calle, una cada 27 m y a un lado y a otro. Son decorado: su posición exacta no consta en los datos. */
export function lampSpots(streets: StreetMap, terrain: Terrain) {
  const spots: { x: number; z: number; a: number }[] = [];
  for (const e of streets.edges) {
    if (!["residential", "secondary", "tertiary", "unclassified", "living_street"].includes(e.c) || e.len < 14) continue;
    let side = 1;
    for (let s = 9; s < e.len - 6; s += 27) {
      side = -side;
      const p = streets.at(e, s, side * (e.w / 2 + 0.7));
      if (terrain.surface(p.x, p.z) !== Surface.Sidewalk || !streets.inside(p.x, p.z) || terrain.deck(p.x, p.z) > -Infinity) continue;
      // el brazo, hacia la calzada
      spots.push({ x: p.x, z: p.z, a: p.a + (side * Math.PI) / 2 });
    }
  }
  return spots;
}

/** Farolas por las aceras y de globo en los parques. */
export class Lamps {
  readonly group = new THREE.Group();
  private grid = new Map<string, Lamp[]>();
  private list: Thing[] = [];
  private sets: (() => void)[] = [];

  constructor(private terrain: Terrain) {
    const pole = new THREE.CylinderGeometry(0.05, 0.09, 6, 5).translate(0, 3, 0);
    const arm = new THREE.BoxGeometry(0.08, 0.08, 1.4).translate(0, 6, -0.6);
    const head = new THREE.BoxGeometry(0.28, 0.14, 0.6).translate(0, 5.95, -1.3);
    const post = new THREE.CylinderGeometry(0.05, 0.08, 3.3, 5).translate(0, 1.65, 0), foot = new THREE.CylinderGeometry(0.13, 0.16, 0.5, 6).translate(0, 0.25, 0), globe = new THREE.IcosahedronGeometry(0.24, 1).translate(0, 3.5, 0);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), light = glowMaterial();
    light.side = THREE.DoubleSide;
    const color = (g: THREE.BufferGeometry, hex: number) => { const c = new THREE.Color(hex); g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3)); return g; };
    // charco de luz en el suelo, y halo en la lámpara
    const glow = (r: number, y: number, z: number, h: number, k: number) => joinGlow([
      glowQuad([[-r, 0.1, z - r], [r, 0.1, z - r], [r, 0.1, z + r], [-r, 0.1, z + r]], 0xff9c3e, k),
      glowQuad([[-h, y - h, z], [h, y - h, z], [h, y + h, z], [-h, y + h, z]], 0xffb558), glowQuad([[0, y - h, z - h], [0, y - h, z + h], [0, y + h, z + h], [0, y + h, z - h]], 0xffb558),
    ]);
    const farolaBody = merge([color(pole, 0x4d5652), color(arm, 0x4d5652), color(head, 0xc9c6b8)]), farolaGlow = glow(8, 5.9, -1.3, 0.75, 0.6);
    this.sets.push(() => this.place("farola", farolaBody, mat, farolaGlow, light, 5.9, 1.3));
    const globoBody = merge([color(post, 0x2c3a33), color(foot, 0x2c3a33), color(globe, 0xe9e6da)]), globoGlow = glow(5.5, 3.5, 0, 0.7, 0.55);
    this.sets.push(() => this.place("globo", globoBody, mat, globoGlow, light, 3.5, 0));
  }

  /** Toma las farolas del mapa y las pone todas en pie. */
  set(things: Thing[], moved: boolean) {
    const list = things.filter((t) => LAMPS.has(t.k));
    if (!moved && list.length === this.list.length && list.every((t, i) => t === this.list[i])) return;
    this.list = list; this.grid.clear();
    for (const m of [...this.group.children]) { this.group.remove(m); (m as THREE.InstancedMesh).dispose(); }
    for (const f of this.sets) f();
  }

  private place(kind: string, geo: THREE.BufferGeometry, mat: THREE.Material, glowGeo: THREE.BufferGeometry, light: THREE.Material, high: number, reach: number) {
    const { terrain } = this, spots = this.list.filter((t) => t.k === kind), m = new THREE.Matrix4(), tilt = new THREE.Matrix4(), normal = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
    for (const part of chunks(spots, (s) => [s.x, s.z])) {
      const mesh = new THREE.InstancedMesh(geo, mat, part.length), glow = new THREE.InstancedMesh(glowGeo, light, part.length);
      part.forEach((s, i) => {
        const y = terrain.height(s.x, s.z);
        m.makeRotationY(s.a).setPosition(s.x, y, s.z);
        mesh.setMatrixAt(i, m);
        // el charco sigue la cuesta
        normal.set(terrain.bare(s.x - 4, s.z) - terrain.bare(s.x + 4, s.z), 8, terrain.bare(s.x, s.z - 4) - terrain.bare(s.x, s.z + 4)).normalize();
        tilt.makeRotationFromQuaternion(q.setFromUnitVectors(up, normal)).setPosition(s.x, y, s.z);
        glow.setMatrixAt(i, tilt.multiply(m.makeRotationY(s.a)));
        const k = `${Math.floor(s.x / 10)},${Math.floor(s.z / 10)}`;
        const cell = this.grid.get(k), item: Lamp = { mesh, glow, i, x: s.x, y: y + high, z: s.z, hx: s.x - Math.sin(s.a) * reach, hz: s.z - Math.cos(s.a) * reach, fallen: false };
        if (cell) cell.push(item); else this.grid.set(k, [item]);
      });
      mesh.computeBoundingSphere(); glow.computeBoundingSphere();
      mesh.castShadow = true;
      mesh.userData.limit = 240; glow.userData.limit = 330; glow.userData.night = true;
      this.group.add(mesh, glow);
    }
  }

  /** Farola en pie más próxima, para que alumbre de verdad. */
  nearest(x: number, z: number) {
    let best: { x: number; y: number; z: number; d: number } | null = null;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const l of this.grid.get(`${Math.floor(x / 10) + i},${Math.floor(z / 10) + j}`) ?? []) {
      const d = Math.hypot(l.hx - x, l.hz - z);
      if (!l.fallen && (!best || d < best.d)) best = { x: l.hx, y: l.y, z: l.hz, d };
    }
    return best;
  }

  /** Tumba la farola que toque un vehículo, en la dirección del golpe. */
  hit(x: number, z: number, r: number, heading: number): boolean {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const l of this.grid.get(`${Math.floor(x / 10) + i},${Math.floor(z / 10) + j}`) ?? []) {
        if (l.fallen || Math.hypot(l.x - x, l.z - z) > r + 0.15) continue;
        l.fallen = true;
        const m = new THREE.Matrix4();
        l.mesh.getMatrixAt(l.i, m);
        const p = new THREE.Vector3().setFromMatrixPosition(m);
        const axis = new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading));
        m.setPosition(0, 0, 0).premultiply(new THREE.Matrix4().makeRotationAxis(axis, 1.5)).setPosition(p.x, p.y + 0.15, p.z);
        l.mesh.setMatrixAt(l.i, m);
        l.mesh.instanceMatrix.needsUpdate = true;
        l.glow.setMatrixAt(l.i, m.makeScale(0, 0, 0)); l.glow.instanceMatrix.needsUpdate = true;
        return true;
      }
    }
    return false;
  }
}

export function merge(parts: THREE.BufferGeometry[]) {
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  let colors = false;
  for (const p of parts) {
    const g = p.index ? p.toNonIndexed() : p;
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
    if (g.attributes.color) { colors = true; col.push(...g.attributes.color.array); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  if (colors) out.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return out;
}

const SIGN_COLORS = [["#1f5f3f", "#fff"], ["#8e2420", "#ffe9b8"], ["#f0e6cc", "#3b2413"], ["#1d3f6e", "#fff"], ["#e0a024", "#2a1a08"], ["#2b2b2b", "#f4d35e"]];

/** Rótulos con el nombre real y diseño propio, sin logotipos. */
/** Rótulos de los comercios. `place` los lleva a otro sitio; los que ya no tienen fachada se quitan. */
export function signs(list: Sign[], terrain: Terrain) {
  const W = 256, H = 40, COLS = 8, rows = Math.ceil(list.length / COLS);
  const c = document.createElement("canvas");
  c.width = W * COLS; c.height = H * rows;
  const g = c.getContext("2d")!, uv: number[] = [];
  g.textAlign = "center"; g.textBaseline = "middle";
  list.forEach((s, i) => {
    const cx = (i % COLS) * W, cy = Math.floor(i / COLS) * H, [bg, fg] = s.c === "pharmacy" ? ["#0c7a43", "#fff"] : s.r === 2 ? ["#efe7d4", "#3a2a1a"] : SIGN_COLORS[[...s.n].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 6];
    g.fillStyle = bg; g.fillRect(cx, cy, W, H);
    g.strokeStyle = fg; g.lineWidth = 2; g.strokeRect(cx + 3, cy + 3, W - 6, H - 6);
    g.fillStyle = fg;
    let size = 26;
    do { g.font = `700 ${size}px "Trebuchet MS", sans-serif`; size--; } while (size > 9 && g.measureText(s.n).width > W - 20);
    g.fillText(s.n, cx + W / 2, cy + H / 2 + 1, W - 16);
    const u0 = cx / c.width, u1 = (cx + W) / c.width, v0 = 1 - (cy + H) / c.height, v1 = 1 - cy / c.height;
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
  });
  const shape = (at: (Sign | null)[]) => {
    const pos: number[] = [], idx: number[] = [], geo = new THREE.BufferGeometry();
    at.forEach((s, i) => {
      if (!s) { pos.push(...new Array<number>(12).fill(0)); return; }
      const x = s.x / 10, z = s.z / 10, w = Math.min(s.w, 5.6, Math.max(2.4, s.n.length * 0.42)) / 2, h = w * 2 * H / W, b = i * 4;
      const nx = Math.sin(s.a), nz = Math.cos(s.a), y = terrain.height(x + nx * 2, z + nz * 2) + 2.2 + s.u * 0.92 + (s.y ?? 0), px = x + nx * 0.14, pz = z + nz * 0.14;
      pos.push(px - nz * w, y, pz + nx * w, px + nz * w, y, pz - nx * w, px + nz * w, y + h, pz - nx * w, px - nz * w, y + h, pz + nx * w);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    return geo;
  };
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = new THREE.Mesh(shape(list), new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }));
  return { mesh, place: (at: (Sign | null)[]) => { mesh.geometry.dispose(); mesh.geometry = shape(at); } };
}

/** Torres de alta tensión con sus cables, en su posición real. */
export function pylons(lines: number[][], terrain: Terrain) {
  const pos: number[] = [], bar = (a: number[], b: number[], r: number) => {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), u = new THREE.Vector3(-d.z, 0, d.x);
    if (u.lengthSq() < 0.01) u.set(1, 0, 0);
    u.normalize().multiplyScalar(r);
    const v = u.clone().cross(d).normalize().multiplyScalar(r);
    for (const w of [u, v]) pos.push(a[0] - w.x, a[1] - w.y, a[2] - w.z, a[0] + w.x, a[1] + w.y, a[2] + w.z, b[0] + w.x, b[1] + w.y, b[2] + w.z, a[0] - w.x, a[1] - w.y, a[2] - w.z, b[0] + w.x, b[1] + w.y, b[2] + w.z, b[0] - w.x, b[1] - w.y, b[2] - w.z);
  };
  const H = 34, ARMS = [[21, 6], [26, 7], [31, 5]];
  for (const p of lines) {
    const n = p.length / 2, at = (i: number) => [p[2 * i] / 10, p[2 * i + 1] / 10], tips: number[][][] = [];
    for (let i = 0; i < n; i++) {
      const [x, z] = at(i), [ax, az] = at(Math.max(0, i - 1)), [bx, bz] = at(Math.min(n - 1, i + 1)), l = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l, nz = (bx - ax) / l, y = terrain.bare(x, z);
      const leg = (k: number, h: number) => { const w = 2.6 * (1 - h / H) + 0.35, a = (k + 0.5) * Math.PI / 2; return [x + Math.cos(a) * w, y + h, z + Math.sin(a) * w]; };
      for (let k = 0; k < 4; k++) { bar(leg(k, 0), leg(k, H), 0.13); for (let h = 0; h < 30; h += 6) { bar(leg(k, h), leg(k + 1, h + 6), 0.07); bar(leg(k + 1, h), leg(k, h + 6), 0.07); } }
      tips.push(ARMS.flatMap(([h, w]) => [-1, 1].map((s) => { const tip = [x + nx * w * s, y + h, z + nz * w * s]; bar([x, y + h, z], tip, 0.12); bar([x, y + h + 2, z], tip, 0.08); return [tip[0], tip[1] - 1.6, tip[2]]; })));
    }
    for (let i = 0; i + 1 < n; i++) tips[i].forEach((a, k) => {
      const b = tips[i + 1][k], sag = (t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 28 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
      for (let s = 0; s < 8; s++) bar(sag(s / 8), sag((s + 1) / 8), 0.045);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x8b9092, side: THREE.DoubleSide }));
}
