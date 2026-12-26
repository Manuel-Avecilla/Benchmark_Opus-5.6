import * as THREE from "three";
import { random } from "../core/math";
import { Surface, type Terrain } from "./data";

const REACH = 46, STEP = 1.15, MAX = 5200, MOVE = 5;
/** La textura de las matas es neutra: este es el tono de las secas. */
const DRY = new THREE.Color().setRGB(1, 0.86, 0.56, THREE.SRGBColorSpace), LEAF = new THREE.Color();

/** Hierba: seca y a manchas en los descampados, tupida donde se ha plantado. Matas bajas alrededor de la cámara, siempre las mismas en cada sitio. */
export class Scrub {
  readonly mesh: THREE.InstancedMesh;
  private at = new THREE.Vector2(Infinity, 0);
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private c = new THREE.Color();

  /** Color que se ha pedido para el suelo de un punto, si es otro. */
  tone: (x: number, z: number) => [number, number, number] | null = () => null;
  /** El suelo ha cambiado: se vuelve a plantar. */
  refresh() { this.at.x = Infinity; }

  constructor(private terrain: Terrain) {
    const canvas = document.createElement("canvas"), rnd = random(31);
    canvas.width = 64; canvas.height = 32;
    const g = canvas.getContext("2d")!;
    for (let i = 0; i < 46; i++) {
      const x = 6 + rnd() * 52, h = 9 + rnd() * 21, lean = (rnd() - 0.5) * 12, v = 165 + rnd() * 75;
      g.strokeStyle = `rgb(${v | 0},${v | 0},${v | 0})`; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x, 32); g.quadraticCurveTo(x, 32 - h * 0.6, x + lean, 32 - h); g.stroke();
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [];
    for (const [dx, dz] of [[0.5, 0.1], [-0.15, 0.5]]) {
      const o = pos.length / 3;
      pos.push(-dx, 0, -dz, dx, 0, dz, dx, 0.5, dz, -dx, 0.5, -dz); uv.push(0, 0, 1, 0, 1, 1, 0, 1); nor.push(...Array(4).fill([0, 1, 0]).flat()); idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); geo.setIndex(idx);
    const mat = new THREE.MeshLambertMaterial({ map, alphaTest: 0.35, side: THREE.DoubleSide });
    mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;"); };
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX);
    this.mesh.setColorAt(0, this.c);
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.count = 0;
  }

  /** Hay hierba plantada, o descampados con otro color: solo entonces se mira punto a punto. */
  lush = false;

  draw(eye: THREE.Vector3) {
    if (Math.hypot(eye.x - this.at.x, eye.z - this.at.y) < MOVE) return;
    this.at.set(eye.x, eye.z);
    let n = 0;
    for (let i = Math.floor((eye.x - REACH) / STEP); i <= (eye.x + REACH) / STEP; i++) for (let j = Math.floor((eye.z - REACH) / STEP); j <= (eye.z + REACH) / STEP && n < MAX; j++) {
      const rnd = random((i * 73856093) ^ (j * 19349663)), x = (i + rnd()) * STEP, z = (j + rnd()) * STEP, d = Math.hypot(x - eye.x, z - eye.z);
      // a manchas: claros de tierra entre la hierba
      const patch = Math.sin(x * 0.11 + Math.sin(z * 0.07) * 2) + Math.sin(z * 0.13 + Math.sin(x * 0.05) * 2);
      if (d > REACH) continue;
      const bare = rnd() * 2.6 - 1.1 > patch, kind = bare && !this.lush ? Surface.Base : this.terrain.surface(x, z), full = kind === Surface.Meadow || kind === Surface.Straw;
      if (!full && (bare || kind !== Surface.Wild)) continue;
      // al borde del radio salen más bajas, para que no aparezcan de golpe
      const size = 0.55 + rnd() * 0.75, tall = size * (0.6 + rnd() * 0.5) * Math.min(1, (REACH - d) / 8);
      this.m.compose(this.p.set(x, this.terrain.height(x, z) - 0.02, z), this.q.setFromEuler(this.e.set(0, rnd() * 6.28, 0)), this.s.set(size * 1.3, tall, size * 1.3));
      this.mesh.setMatrixAt(n, this.m);
      const own = this.lush ? this.tone(x, z) : null, a = rnd(), b = rnd();
      if (own) this.c.copy(LEAF.setRGB(own[0] / 255, own[1] / 255, own[2] / 255, THREE.SRGBColorSpace)).multiplyScalar(1.2 + b * 0.8);
      else if (kind === Surface.Meadow) this.c.setHSL(0.21 + a * 0.07, 0.52, 0.27 + b * 0.17);
      else this.c.setHSL(0.1 + a * 0.05, 0.3, 0.62 + b * 0.28).multiply(DRY);
      this.mesh.setColorAt(n++, this.c);
    }
    this.mesh.count = n; this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true;
  }
}
