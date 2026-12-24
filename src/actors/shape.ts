import * as THREE from "three";

export type V3 = [number, number, number];
/** Color, si se tiñe con el color del vehículo y cuánto brilla. */
export type Finish = [color: number, paint: number, shine: number];

/** Acumula piezas de un modelo con normal, color y acabado por vértice. */
export class Shape {
  /** Con `coarse`, las piezas curvas se hacen con la mitad de lados. */
  constructor(readonly coarse = false) {}
  private sides(n: number) { return this.coarse ? Math.max(3, n >> 1) : n; }
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private fin: number[] = [];
  private c = new THREE.Color();
  get size() { return this.pos.length / 3; }

  private vertex(p: V3, n: V3, f: Finish) {
    this.pos.push(...p); this.nor.push(...n); this.c.setHex(f[0]); this.col.push(this.c.r, this.c.g, this.c.b); this.fin.push(f[1], f[2]);
  }

  /** Superficie suave por una malla de puntos. Mira hacia fuera de `from`, o hacia él con `inward`. */
  grid(p: V3[][], f: Finish, from: V3, inward = false, skip?: (i: number, j: number) => boolean) {
    const I = p.length, J = p[0].length, sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const n = p.map((row, i) => row.map((_, j) => {
      const v = cross(sub(p[Math.min(I - 1, i + 1)][j], p[Math.max(0, i - 1)][j]), sub(p[i][Math.min(J - 1, j + 1)], p[i][Math.max(0, j - 1)])), l = Math.hypot(...v) || 1;
      return [v[0] / l, v[1] / l, v[2] / l] as V3;
    }));
    let out = 0;
    for (let i = 0; i < I; i++) for (let j = 0; j < J; j++) { const d = sub(p[i][j], from), a = n[i][j]; out += a[0] * d[0] + a[1] * d[1] + a[2] * d[2]; }
    const flip = out < 0 !== inward;
    if (flip) for (const row of n) for (const v of row) { v[0] *= -1; v[1] *= -1; v[2] *= -1; }
    for (let i = 0; i + 1 < I; i++) for (let j = 0; j + 1 < J; j++) {
      if (skip?.(i, j)) continue;
      const q = flip ? [[i, j], [i, j + 1], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i + 1, j]] : [[i, j], [i + 1, j + 1], [i, j + 1], [i, j], [i + 1, j], [i + 1, j + 1]];
      for (const [a, b] of q) this.vertex(p[a][b], n[a][b], f);
    }
  }

  add(g: THREE.BufferGeometry, f: Finish) {
    const flat = g.index ? g.toNonIndexed() : g, p = flat.attributes.position, n = flat.attributes.normal;
    for (let i = 0; i < p.count; i++) this.vertex([p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)], f);
  }
  /** Caja con giro opcional sobre el eje transversal; `top` estrecha la cara de arriba. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, f: Finish, tilt = 0, top = 1) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (top !== 1) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * top, p.getY(i), p.getZ(i) * top); g.computeVertexNormals(); }
    this.add(g.rotateX(tilt).translate(x, y, z), f);
  }
  /** Tubo recto entre dos puntos, con radio distinto en cada extremo si hace falta. */
  tube(a: V3, b: V3, r: number, f: Finish, sides = 6, r1 = r) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), g = new THREE.CylinderGeometry(r1, r, d.length(), this.sides(sides), 1, this.coarse);
    this.add(g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), f);
  }
  /** Volumen redondeado. */
  blob(rx: number, ry: number, rz: number, x: number, y: number, z: number, f: Finish, tilt = 0, detail = 8) {
    this.add(new THREE.SphereGeometry(1, this.sides(detail), Math.ceil(this.sides(detail) * 0.7)).scale(rx, ry, rz).rotateX(tilt).translate(x, y, z), f);
  }
  /** Disco vertical que mira hacia delante (−1), atrás (1) o a un lado. */
  disc(r: number, x: number, y: number, z: number, f: Finish, facing: "z" | "x", sign: number, sides = 10) {
    this.add(new THREE.CircleGeometry(r, this.sides(sides)).rotateY(facing === "z" ? (sign < 0 ? Math.PI : 0) : (sign * Math.PI) / 2).translate(x, y, z), f);
  }

  /** Repite al otro lado lo añadido desde el vértice `from`. */
  mirror(from: number) {
    const end = this.size;
    for (let t = from; t < end; t += 3) for (const v of [t, t + 2, t + 1]) {
      this.pos.push(-this.pos[v * 3], this.pos[v * 3 + 1], this.pos[v * 3 + 2]); this.nor.push(-this.nor[v * 3], this.nor[v * 3 + 1], this.nor[v * 3 + 2]);
      for (let k = 0; k < 3; k++) this.col.push(this.col[v * 3 + k]);
      this.fin.push(this.fin[v * 2], this.fin[v * 2 + 1]);
    }
  }
  /** Deforma todo lo añadido. */
  warp(f: (x: number, y: number, z: number) => number) { for (let i = 0; i < this.pos.length; i += 3) this.pos[i + 2] = f(this.pos[i], this.pos[i + 1], this.pos[i + 2]); }

  build() {
    const g = new THREE.BufferGeometry();
    for (const [name, data, n] of [["position", this.pos, 3], ["normal", this.nor, 3], ["color", this.col, 3], ["finish", this.fin, 2]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(data, n));
    return g;
  }
}
