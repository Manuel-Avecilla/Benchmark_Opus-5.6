import * as THREE from "three";
import { random } from "../core/math";
import type { Sign, Terrain, WorldInfo, Letters } from "./data";
import { Surface } from "./data";
import type { Walls } from "./collision";
import type { StreetMap } from "./streets";

const CHUNK = 300;

/** Agrupa posiciones por zonas para que el recorte por cámara y distancia sea eficaz. */
function chunks<T>(items: T[], at: (t: T) => [number, number]) {
  const map = new Map<string, T[]>();
  for (const it of items) {
    const [x, z] = at(it), k = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
    const list = map.get(k);
    if (list) list.push(it); else map.set(k, [it]);
  }
  return map.values();
}

const SPECIES = 5; // frondoso, naranjo, pino, palmera y olivo, en el orden de tools/street.py
function treeTexture() {
  const c = document.createElement("canvas");
  c.width = 128 * SPECIES; c.height = 128;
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
  trunk(0, 60, 8, 74, "#5a4330"); crown(0, 48, 46, 42, 420, 10, [0.82, 1.18, 0.5]);
  trunk(1, 61, 6, 84, "#6b5a45"); crown(1, 56, 44, 40, 460, 9, [0.55, 1.05, 0.38]);
  for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, q = Math.sqrt(rnd()) * 36; g.fillStyle = "#e08a1e"; g.fillRect(128 + 64 + Math.cos(a) * q, 58 + Math.sin(a) * q * 0.9, 4, 4); }
  trunk(2, 60, 8, 44, "#6e4a35"); g.fillStyle = "#6e4a35"; g.fillRect(256 + 40, 46, 48, 4); crown(2, 32, 54, 22, 420, 8, [0.62, 1.05, 0.48]);
  trunk(3, 60, 7, 40, "#7a6248"); for (let y = 44; y < 128; y += 6) { g.fillStyle = "#5d4934"; g.fillRect(384 + 60, y, 7, 2); }
  for (let i = 0; i < 15; i++) {
    const a = Math.PI * (0.98 + (i / 14) * 1.04), l = 46 + rnd() * 10;
    for (let t = 0; t < 1; t += 0.03) { const v = 60 + rnd() * 40, x = 64 + Math.cos(a) * l * t, y = 38 + Math.sin(a) * l * t * 0.7 + t * t * 34; g.fillStyle = `rgb(${v * 0.75 | 0},${v * 1.1 | 0},${v * 0.45 | 0})`; g.fillRect(384 + x - 3, y - 2, 6, 7 - t * 3); }
  }
  trunk(4, 57, 14, 76, "#75695a"); crown(4, 54, 48, 34, 440, 8, [0.95, 1.12, 0.82]);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const TALL = [1, 0.9, 1.35, 1.9, 0.85];
/** Árboles detectados en la ortofoto: tres planos cruzados, como en la época. */
export function trees(data: Int16Array, terrain: Terrain) {
  const plane = new THREE.PlaneGeometry(2.2, 2.2);
  plane.translate(0, 1.05, 0);
  const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let k = 0; k < 3; k++) {
    const p = plane.clone().rotateY((k * Math.PI) / 3), base = pos.length / 3;
    pos.push(...p.attributes.position.array); uv.push(...p.attributes.uv.array);
    for (let i = 0; i < 4; i++) nor.push(0, 1, 0);
    idx.push(...Array.from(p.index!.array, (i) => i + base));
  }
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
  mat.onBeforeCompile = (s) => { pick(s); s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;"); };
  const group = new THREE.Group(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const list = Array.from({ length: data.length / 3 }, (_, i) => i * 3);
  const clear = list.filter((i) => terrain.deck(data[i] / 10, data[i + 1] / 10) === -Infinity);
  for (const part of chunks(clear, (i) => [data[i] / 10, data[i + 1] / 10])) {
    const mesh = new THREE.InstancedMesh(geo.clone(), mat, part.length), species = new Float32Array(part.length);
    mesh.customDepthMaterial = depth;
    part.forEach((i, k) => {
      const kind = Math.floor(data[i + 2] / 1000), x = data[i] / 10, z = data[i + 1] / 10, r = (data[i + 2] % 1000) / 10, rnd = random(i + 1);
      q.setFromAxisAngle(up, rnd() * 3);
      m.compose(new THREE.Vector3(x, terrain.bare(x, z), z), q, new THREE.Vector3(r * 1.25, (r + 1.7) * (0.95 + rnd() * 0.3) * TALL[kind], r * 1.25));
      species[k] = kind;
      mesh.setMatrixAt(k, m);
      mesh.setColorAt(k, col.setHSL(0.24 + rnd() * 0.06, 0.25, 0.72 + rnd() * 0.2));
    });
    mesh.geometry.setAttribute("species", new THREE.InstancedBufferAttribute(species, 1));
    mesh.computeBoundingSphere();
    mesh.castShadow = true;
    group.add(mesh);
  }
  return group;
}

/** Farolas a intervalos regulares por las aceras. Son decorado: su posición exacta no consta en los datos. */
export class Lamps {
  readonly group = new THREE.Group();
  private grid = new Map<string, { mesh: THREE.InstancedMesh; i: number; x: number; z: number; fallen: boolean }[]>();

  constructor(streets: StreetMap, terrain: Terrain) {
    const spots: { x: number; z: number; a: number }[] = [];
    for (const e of streets.edges) {
      if (!["residential", "secondary", "tertiary", "unclassified", "living_street"].includes(e.c) || e.len < 14) continue;
      let side = 1;
      for (let s = 9; s < e.len - 6; s += 27) {
        side = -side;
        const p = streets.at(e, s, side * (e.w / 2 + 0.7));
        if (terrain.surface(p.x, p.z) !== Surface.Sidewalk || !streets.inside(p.x, p.z) || terrain.deck(p.x, p.z) > -Infinity) continue;
        spots.push({ x: p.x, z: p.z, a: p.a + (side > 0 ? 0 : Math.PI) });
      }
    }
    const pole = new THREE.CylinderGeometry(0.05, 0.09, 6, 5).translate(0, 3, 0);
    const arm = new THREE.BoxGeometry(0.08, 0.08, 1.4).translate(0, 6, -0.6);
    const head = new THREE.BoxGeometry(0.28, 0.14, 0.6).translate(0, 5.95, -1.3);
    const geo = merge([pole, arm, head]);
    const mat = new THREE.MeshLambertMaterial({ color: 0x4d5652, flatShading: true });
    const m = new THREE.Matrix4();
    for (const part of chunks(spots, (s) => [s.x, s.z])) {
      const mesh = new THREE.InstancedMesh(geo, mat, part.length);
      part.forEach((s, i) => {
        m.makeRotationY(s.a).setPosition(s.x, terrain.height(s.x, s.z), s.z);
        mesh.setMatrixAt(i, m);
        const k = `${Math.floor(s.x / 10)},${Math.floor(s.z / 10)}`;
        const cell = this.grid.get(k), item = { mesh, i, x: s.x, z: s.z, fallen: false };
        if (cell) cell.push(item); else this.grid.set(k, [item]);
      });
      mesh.computeBoundingSphere();
      mesh.castShadow = true;
      this.group.add(mesh);
    }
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
/** Muros de entrada con el nombre del barrio en letras. */
export function letterWalls(list: Letters[], walls: Walls) {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#d9a08a"; g.fillRect(0, 0, 512, 128);
  g.fillStyle = "#1c1816"; g.font = '900 76px Rockwell, "Roboto Slab", Georgia, serif'; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(list[0]?.t ?? "", 256, 60, 470);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const front = new THREE.MeshLambertMaterial({ map }), plain = new THREE.MeshLambertMaterial({ color: "#d9a08a" }), group = new THREE.Group();
  for (const s of list) {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], len = Math.hypot(dx, dz);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, s.h + 0.6, 0.6), [plain, plain, plain, plain, front, plain]);
    mesh.position.set((s.a[0] + s.b[0]) / 2, s.y + s.h / 2 - 0.3, (s.a[1] + s.b[1]) / 2);
    mesh.rotation.y = Math.atan2(-dz, dx);
    mesh.castShadow = mesh.receiveShadow = true;
    walls.add(s.a[0], s.a[1], s.b[0], s.b[1]);
    group.add(mesh);
  }
  return group;
}

export function signs(list: Sign[], terrain: Terrain) {
  const W = 256, H = 40, COLS = 8, rows = Math.ceil(list.length / COLS);
  const c = document.createElement("canvas");
  c.width = W * COLS; c.height = H * rows;
  const g = c.getContext("2d")!, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  g.textAlign = "center"; g.textBaseline = "middle";
  list.forEach((s, i) => {
    const cx = (i % COLS) * W, cy = Math.floor(i / COLS) * H, [bg, fg] = s.c === "pharmacy" ? ["#0c7a43", "#fff"] : s.r === 2 ? ["#efe7d4", "#3a2a1a"] : SIGN_COLORS[[...s.n].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 6];
    g.fillStyle = bg; g.fillRect(cx, cy, W, H);
    g.strokeStyle = fg; g.lineWidth = 2; g.strokeRect(cx + 3, cy + 3, W - 6, H - 6);
    g.fillStyle = fg;
    let size = 26;
    do { g.font = `700 ${size}px "Trebuchet MS", sans-serif`; size--; } while (size > 9 && g.measureText(s.n).width > W - 20);
    g.fillText(s.n, cx + W / 2, cy + H / 2 + 1, W - 16);
    const x = s.x / 10, z = s.z / 10, w = Math.min(s.w, 5.6, Math.max(2.4, s.n.length * 0.42)) / 2, h = w * 2 * H / W;
    const nx = Math.sin(s.a), nz = Math.cos(s.a), y = terrain.height(x + nx * 2, z + nz * 2) + 2.2 + s.u * 0.92;
    const px = x + nx * 0.14, pz = z + nz * 0.14, b = pos.length / 3;
    pos.push(px - nz * w, y, pz + nx * w, px + nz * w, y, pz - nx * w, px + nz * w, y + h, pz - nx * w, px - nz * w, y + h, pz + nx * w);
    const u0 = cx / c.width, u1 = (cx + W) / c.width, v0 = 1 - (cy + H) / c.height, v1 = 1 - cy / c.height;
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }));
}

/** Paradas, semáforos, señales y bocas de metro en su posición de OpenStreetMap. */
export function streetFurniture(info: WorldInfo, terrain: Terrain, streets: StreetMap, walls: Walls) {
  const paint = (g: THREE.BufferGeometry, hex: number) => {
    const c = new THREE.Color(hex), n = g.attributes.position.count;
    g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
    return g;
  };
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, hex: number) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
  const MODELS: Record<string, () => THREE.BufferGeometry[]> = {
    bus: () => [box(3.6, 0.1, 1.4, 0, 2.5, 0, 0x2f6b4f), box(3.6, 2.2, 0.06, 0, 1.3, 0.65, 0x9fb8c0), box(0.08, 2.5, 0.08, -1.7, 1.25, -0.5, 0x333333), box(0.08, 2.5, 0.08, 1.7, 1.25, -0.5, 0x333333), box(2.4, 0.08, 0.4, 0, 0.5, 0.35, 0x8a5a33)],
    semaforo: () => [box(0.12, 3, 0.12, 0, 1.5, 0, 0x2b2b2b), box(0.32, 0.95, 0.28, 0, 3.2, 0, 0x1a1a1a), box(0.2, 0.2, 0.32, 0, 3.5, 0, 0xc22f22), box(0.2, 0.2, 0.32, 0, 3.2, 0, 0xc79a22), box(0.2, 0.2, 0.32, 0, 2.9, 0, 0x2fa04a)],
    stop: () => [box(0.07, 2.4, 0.07, 0, 1.2, 0, 0x888888), paint(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 8).rotateX(Math.PI / 2).translate(0, 2.4, 0), 0xb8231c)],
    ceda: () => [box(0.07, 2.4, 0.07, 0, 1.2, 0, 0x888888), paint(new THREE.CylinderGeometry(0.45, 0.45, 0.05, 3).rotateX(Math.PI / 2).rotateZ(Math.PI).translate(0, 2.3, 0), 0xe8e2d6)],
    fuente: () => [box(0.35, 0.95, 0.35, 0, 0.47, 0, 0x3c5a48), box(0.5, 0.08, 0.5, 0, 0.95, 0, 0x8a8f8c), box(0.6, 0.06, 0.6, 0, 0.03, 0, 0x9a948a)],
    hidrante: () => [box(0.24, 0.7, 0.24, 0, 0.35, 0, 0xb3261e), box(0.42, 0.14, 0.14, 0, 0.5, 0, 0xb3261e), box(0.2, 0.1, 0.2, 0, 0.75, 0, 0xd8d3c8)],
    aparcabicis: () => [-1.2, -0.4, 0.4, 1.2].flatMap((x) => [box(0.05, 0.8, 0.05, x, 0.4, -0.35, 0x9aa0a2), box(0.05, 0.8, 0.05, x, 0.4, 0.35, 0x9aa0a2), box(0.05, 0.05, 0.75, x, 0.8, 0, 0x9aa0a2)]),
    contenedor: () => [box(1.7, 1.15, 1, 0, 0.72, 0, 0x3f5f45), box(1.76, 0.12, 1.06, 0, 1.35, 0, 0x2f4a36), box(0.14, 0.2, 0.9, -0.7, 0.1, 0, 0x222222), box(0.14, 0.2, 0.9, 0.7, 0.1, 0, 0x222222)],
    banco: () => [box(1.7, 0.06, 0.42, 0, 0.45, 0, 0x7a5236), box(1.7, 0.32, 0.05, 0, 0.72, 0.22, 0x7a5236), box(0.07, 0.45, 0.42, -0.7, 0.22, 0, 0x2b2b2b), box(0.07, 0.45, 0.42, 0.7, 0.22, 0, 0x2b2b2b)],
    juegos: () => [
      // columpio y tobogán
      ...[-1.6, 1.6].flatMap((x) => [box(0.1, 2.3, 0.1, x - 1.4, 1.15, -0.5, 0xc8452f), box(0.1, 2.3, 0.1, x - 1.4, 1.15, 0.5, 0xc8452f)]), box(3.4, 0.1, 0.1, -1.4, 2.3, 0, 0xe0a92e), box(0.5, 0.05, 0.25, -2.2, 0.5, 0, 0x222222), box(0.5, 0.05, 0.25, -0.6, 0.5, 0, 0x222222),
      ...[-2.4, -2, -0.8, -0.4].map((x) => box(0.02, 1.8, 0.02, x, 1.4, 0, 0x777777)),
      box(0.9, 0.08, 0.9, 2.4, 1.4, -1, 0x3b7fb5), ...[[2, -1.4], [2.8, -1.4], [2, -0.6], [2.8, -0.6]].map(([x, z]) => box(0.08, 1.9, 0.08, x, 0.95, z, 0x3b7fb5)), paint(new THREE.BoxGeometry(0.6, 0.06, 2.4).rotateX(0.62).translate(2.4, 0.72, 0.45), 0xe0a92e)],
    metro: () => [box(6, 0.25, 4, 0, 3.3, 0, 0x2f7d4a), box(0.2, 3.2, 4, -2.9, 1.6, 0, 0xc9d2d4), box(0.2, 3.2, 4, 2.9, 1.6, 0, 0xc9d2d4), box(6, 3.2, 0.2, 0, 1.6, 1.9, 0x9fb8c0), box(0.18, 5, 0.18, 3.6, 2.5, -2, 0x333333), box(1.3, 1.3, 0.2, 3.6, 5.2, -2, 0x2f7d4a)],
  };
  const group = new THREE.Group(), mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), m = new THREE.Matrix4();
  const place = (kind: string, spots: [number, number, number][]) => {
    if (!spots.length) return;
    const mesh = new THREE.InstancedMesh(merge(MODELS[kind]()), mat, spots.length);
    spots.forEach(([x, z, a], i) => mesh.setMatrixAt(i, m.makeRotationY(a).setPosition(x, terrain.height(x, z), z)));
    mesh.computeBoundingSphere();
    mesh.castShadow = true;
    group.add(mesh);
  };
  // los nodos están en el eje de la calle: se llevan al borde derecho
  const beside = (x: number, z: number, extra: number): [number, number, number] => {
    const n = streets.nearest(x, z, 30);
    if (!n) return [x, z, 0];
    const side = n.d > n.e.w / 2 ? Math.sign(n.side) || 1 : 1, p = streets.at(n.e, n.s, side * Math.max(n.e.w / 2 + extra, n.d));
    return [p.x, p.z, p.a + (side > 0 ? 0 : Math.PI)];
  };
  for (const kind of ["bus", "semaforo", "stop", "ceda"])
    place(kind, info.props.filter((p) => p[0] === kind).map((p) => beside(p[1] / 10, p[2] / 10, kind === "bus" ? 1.3 : 0.5)));
  for (const kind of ["fuente", "hidrante", "aparcabicis", "contenedor", "banco", "juegos"])
    place(kind, info.extras.filter((p) => p[0] === kind).map((p) => [p[1] / 10, p[2] / 10, p[3]]));
  // contenedores inventados, en la banda de aparcamiento de algunas calles
  const bins: [number, number, number][] = [];
  for (const e of streets.edges) {
    if (!/residential|unclassified/.test(e.c) || e.w < 5.6 || e.len < 70 || e.id % 3) continue;
    for (const o of [0, 1.9]) {
      const p = streets.at(e, e.len * 0.35 + o, e.w / 2 - 0.75);
      if (!streets.inside(p.x, p.z)) continue;
      bins.push([p.x, p.z, p.a + Math.PI / 2]);
      const dx = Math.sin(p.a) * 0.85, dz = Math.cos(p.a) * 0.85;
      walls.add(p.x - dx, p.z - dz, p.x + dx, p.z + dz, -999, 999);
    }
  }
  place("contenedor", bins);
  const stations = info.metro.filter((s) => s[0] === "station" && streets.inside(s[1] / 10, s[2] / 10));
  place("metro", stations.map((s) => beside(s[1] / 10, s[2] / 10, 3.2)));
  return group;
}
