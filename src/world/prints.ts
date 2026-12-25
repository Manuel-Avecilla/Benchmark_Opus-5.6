import * as THREE from "three";
import type { V3 } from "../actors/shape";

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;
export type Bake = (p: V3, n: V3) => number;
const SIZE = 2048, GAP = 4;
export const DISPLAY = '"Bowlby One", Impact, sans-serif', TEXT = '"Barlow Condensed", "Arial Narrow", sans-serif';

/** Superficies impresas (suelos, paneles, cartas, carteles): todos los dibujos de un local en una textura y una sola malla. */
export class Prints {
  private canvas = document.createElement("canvas"); private g: CanvasRenderingContext2D;
  private x = GAP; private y = GAP; private row = 0;
  private pos: number[] = []; private uv: number[] = []; private col: number[] = [];

  constructor(private bake: Bake) { this.canvas.width = this.canvas.height = SIZE; this.g = this.canvas.getContext("2d")!; }

  /** Reserva un hueco y dibuja en él. Devuelve su sitio en la textura. */
  cell(w: number, h: number, draw: Draw): number[] {
    if (this.x + w + GAP > SIZE) { this.x = GAP; this.y += this.row + GAP * 2; this.row = 0; }
    if (this.y + h > SIZE) throw new Error("no caben más dibujos");
    const { g, x, y } = this;
    // el borde repetido evita que se cuele el vecino al reducir
    for (const k of [GAP, 0]) { g.save(); g.beginPath(); g.rect(x - k, y - k, w + 2 * k, h + 2 * k); g.clip(); g.translate(x - k, y - k); g.scale((w + 2 * k) / w, (h + 2 * k) / h); g.lineWidth = 2; g.textAlign = "center"; g.textBaseline = "middle"; draw(g, w, h); g.restore(); }
    this.x += w + GAP * 2; this.row = Math.max(this.row, h);
    return [x / SIZE, 1 - (y + h) / SIZE, (x + w) / SIZE, 1 - y / SIZE];
  }

  /** Cuadro visto de frente: esquina inferior izquierda, lado hacia la derecha y lado hacia arriba. `glow`, brillo fijo. */
  quad(o: V3, u: V3, v: V3, [u0, v0, u1, v1]: number[], glow?: number) {
    const long = (a: V3) => (glow ? 1 : Math.max(1, Math.round(Math.hypot(...a) / 1.1))), I = long(u), J = long(v);
    const c: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...c), n: V3 = [c[0] / l, c[1] / l, c[2] / l];
    for (let i = 0; i < I; i++) for (let j = 0; j < J; j++) for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) {
      const s = a / I, t = b / J, p: V3 = [o[0] + u[0] * s + v[0] * t, o[1] + u[1] * s + v[1] * t, o[2] + u[2] * s + v[2] * t], k = glow ?? this.bake(p, n);
      this.pos.push(...p); this.uv.push(u0 + (u1 - u0) * s, v0 + (v1 - v0) * t); this.col.push(k, k, k);
    }
  }

  mesh() {
    const geo = new THREE.BufferGeometry(), map = new THREE.CanvasTexture(this.canvas);
    geo.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2)); geo.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, vertexColors: true, alphaTest: 0.4 }));
  }
}

/* ——— Dibujos comunes ——— */
export const fill = (color: string): Draw => (g, w, h) => { g.fillStyle = color; g.fillRect(0, 0, w, h); };
export function words(g: CanvasRenderingContext2D, text: string, x: number, y: number, px: number, color: string, font = DISPLAY, max?: number) { g.fillStyle = color; g.font = `${font === DISPLAY ? 400 : 600} ${px}px ${font}`; g.fillText(text, x, y, max); }
/** Tablones de madera, a lo largo del ancho. */
export const planks = (base: string, long: number, thick: number, seed = 1): Draw => (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let y = 0, r = 0; y < h; y += thick, r++) for (let x = -rnd() * long; x < w; x += long) {
    g.fillStyle = rnd() < 0.5 ? `rgba(60,36,16,${rnd() * 0.22})` : `rgba(255,240,215,${rnd() * 0.2})`; g.fillRect(x, y, long, thick);
    g.strokeStyle = "rgba(70,45,25,.16)"; g.lineWidth = 1; for (let k = 0; k < 3; k++) { const q = y + rnd() * thick; g.beginPath(); g.moveTo(x, q); g.lineTo(x + long, q + (rnd() - 0.5) * 3); g.stroke(); }
    g.strokeStyle = "rgba(45,28,14,.5)"; g.strokeRect(x, y, long, thick);
  }
};
export const tiles = (base: string, joint: string, side: number): Draw => (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += side) for (let y = 0; y < h; y += side) { g.fillStyle = `rgba(0,0,0,${((x * 7 + y * 13) % 11) / 150})`; g.fillRect(x, y, side, side); g.strokeStyle = joint; g.lineWidth = 1.5; g.strokeRect(x, y, side, side); }
};
const round = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | number[], color: string) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };

export function pizza(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const disc = (k: number, c: string, dx = 0, dy = 0) => { g.fillStyle = c; g.beginPath(); g.arc(x + dx * r, y + dy * r, k * r, 0, 7); g.fill(); };
  disc(1, "#b9712c"); disc(0.9, "#d99a45"); disc(0.82, "#b3301f"); disc(0.76, "#f0c153");
  for (const [a, d] of [[0.2, 0.5], [1.3, 0.55], [2.4, 0.48], [3.4, 0.56], [4.4, 0.5], [5.5, 0.55], [0.9, 0.08]]) { disc(0.15, "#8e1d16", Math.cos(a) * d, Math.sin(a) * d); disc(0.12, "#c33c2a", Math.cos(a) * d, Math.sin(a) * d); }
  for (const a of [0.7, 1.9, 3, 4, 5]) disc(0.06, "#2f6b2f", Math.cos(a) * 0.32, Math.sin(a) * 0.32);
}
export function burger(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  round(g, x - r, y - r * 0.78, r * 2, r * 0.72, [r * 0.8, r * 0.8, r * 0.15, r * 0.15], "#d98a35");
  g.fillStyle = "#f7e3b4"; for (const [a, b] of [[-0.45, -0.5], [-0.1, -0.62], [0.3, -0.52], [0.55, -0.32], [-0.68, -0.28], [0.05, -0.34]]) { g.beginPath(); g.ellipse(x + a * r, y + b * r, r * 0.07, r * 0.045, 0.4, 0, 7); g.fill(); }
  g.fillStyle = "#5f9c3a"; g.beginPath(); g.moveTo(x - r * 1.06, y - r * 0.08); for (let i = 0; i <= 8; i++) g.lineTo(x - r * 1.06 + (i * r * 2.12) / 8, y + r * (i % 2 ? 0.12 : 0)); g.lineTo(x + r * 1.06, y - r * 0.08); g.fill();
  round(g, x - r * 0.98, y + r * 0.02, r * 1.96, r * 0.13, 3, "#cf3b2a"); round(g, x - r, y + r * 0.13, r * 2, r * 0.1, 2, "#f3bf3a");
  round(g, x - r * 1.02, y + r * 0.2, r * 2.04, r * 0.24, r * 0.1, "#5b2f1c"); round(g, x - r, y + r * 0.46, r * 2, r * 0.32, [r * 0.08, r * 0.08, r * 0.3, r * 0.3], "#cf8030");
}
export function cup(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  g.fillStyle = "#f3efe6"; g.beginPath(); g.moveTo(x - r * 0.55, y - r * 0.6); g.lineTo(x + r * 0.55, y - r * 0.6); g.lineTo(x + r * 0.4, y + r); g.lineTo(x - r * 0.4, y + r); g.fill();
  g.fillStyle = color; g.fillRect(x - r * 0.5, y - r * 0.1, r, r * 0.55); g.fillStyle = "#fff"; g.fillRect(x - r * 0.62, y - r * 0.75, r * 1.24, r * 0.18);
  g.strokeStyle = color; g.lineWidth = r * 0.12; g.beginPath(); g.moveTo(x, y - r * 0.7); g.lineTo(x + r * 0.2, y - r * 1.3); g.lineTo(x + r * 0.5, y - r * 1.38); g.stroke();
}
export const frame = (color: string, inner: string, body: Draw): Draw => (g, w, h) => { fill(color)(g, w, h); const m = Math.min(w, h) * 0.06; g.fillStyle = inner; g.fillRect(m, m, w - 2 * m, h - 2 * m); body(g, w, h); };
/** Pepe, el pizzero: bigote y gorro dentro de una porción. */
export function pepe(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.fillStyle = "#fff"; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  g.fillStyle = "#b51f2b"; g.beginPath(); g.arc(x, y, r * 0.92, 0, 7); g.fill();
  round(g, x - r * 0.4, y - r * 0.12, r * 0.8, r * 0.75, r * 0.36, "#e0ac84");
  g.fillStyle = "#fff"; for (const a of [-0.32, 0, 0.32]) { g.beginPath(); g.arc(x + a * r, y - r * 0.5, r * 0.26, 0, 7); g.fill(); } g.fillRect(x - r * 0.42, y - r * 0.45, r * 0.84, r * 0.38);
  g.fillStyle = "#241612"; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(x + s * r * 0.21, y + r * 0.27, r * 0.25, r * 0.1, s * 0.35, 0, 7); g.fill(); g.beginPath(); g.arc(x + s * r * 0.16, y + r * 0.06, r * 0.05, 0, 7); g.fill(); }
}
/** Paco: una hamburguesa con gorra campera. */
export function paco(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.fillStyle = "#f6ead0"; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = "#1f6b4a"; g.lineWidth = r * 0.1; g.beginPath(); g.arc(x, y, r * 0.92, 0, 7); g.stroke();
  burger(g, x, y + r * 0.2, r * 0.58);
  g.fillStyle = "#2b2b2f"; g.beginPath(); g.ellipse(x - r * 0.04, y - r * 0.3, r * 0.6, r * 0.26, -0.12, 0, 7); g.fill(); g.beginPath(); g.ellipse(x + r * 0.3, y - r * 0.2, r * 0.42, r * 0.09, 0.12, 0, 7); g.fill();
}
