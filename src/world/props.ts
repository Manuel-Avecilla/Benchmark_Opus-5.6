import * as THREE from "three";
import { random } from "../core/math";
import type { Sign, Terrain, WorldInfo } from "./data";
import { Surface } from "./data";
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

function treeTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!, rnd = random(9);
  g.fillStyle = "#5a4330"; g.fillRect(60, 74, 8, 54);
  for (let i = 0; i < 420; i++) {
    const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 46, y = 48 + Math.sin(a) * r * 0.92;
    const l = 46 + rnd() * 34 + (48 - y) * 0.35;
    g.fillStyle = `rgb(${l * 0.82 | 0},${l * 1.18 | 0},${l * 0.5 | 0})`;
    g.fillRect(64 + Math.cos(a) * r - 5, y - 5, 10, 9);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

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
  mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;"); };
  const group = new THREE.Group(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const list = Array.from({ length: data.length / 3 }, (_, i) => i * 3);
  const clear = list.filter((i) => terrain.deck(data[i] / 10, data[i + 1] / 10) === -Infinity);
  for (const part of chunks(clear, (i) => [data[i] / 10, data[i + 1] / 10])) {
    const mesh = new THREE.InstancedMesh(geo, mat, part.length);
    part.forEach((i, k) => {
      const x = data[i] / 10, z = data[i + 1] / 10, r = data[i + 2] / 10, rnd = random(i + 1);
      q.setFromAxisAngle(up, rnd() * 3);
      m.compose(new THREE.Vector3(x, terrain.bare(x, z), z), q, new THREE.Vector3(r * 1.25, (r + 1.7) * (0.95 + rnd() * 0.3), r * 1.25));
      mesh.setMatrixAt(k, m);
      mesh.setColorAt(k, col.setHSL(0.24 + rnd() * 0.06, 0.25, 0.72 + rnd() * 0.2));
    });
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
    const x = s.x / 10, z = s.z / 10, w = Math.min(s.w, Math.max(2.4, s.n.length * 0.42)) / 2, h = w * 2 * H / W;
    const nx = Math.sin(s.a), nz = Math.cos(s.a), y = terrain.height(x + nx * 2, z + nz * 2) + 2.75;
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
export function streetFurniture(info: WorldInfo, terrain: Terrain, streets: StreetMap) {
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
  const stations = info.metro.filter((s) => s[0] === "station" && streets.inside(s[1] / 10, s[2] / 10));
  place("metro", stations.map((s) => beside(s[1] / 10, s[2] / 10, 3.2)));
  return group;
}
