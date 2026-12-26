import * as THREE from "three";
import { keyOf, type Car, type Thing } from "../map/compose";
import { Surface, type Terrain, type WorldInfo } from "./data";
import { Layer, type Solid } from "./layer";
import { builtOf, coats, figureOf } from "./figures";
import { LAMPS, lampSpots, merge } from "./props";
import type { StreetMap } from "./streets";

type Spot = [number, number, number];
const paint = (g: THREE.BufferGeometry, hex: number) => {
  const c = new THREE.Color(hex), n = g.attributes.position.count;
  g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
  return g;
};
const box = (w: number, h: number, d: number, x: number, y: number, z: number, hex: number) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
const disc = (r: number, y: number, z: number, hex: number) => paint(new THREE.CylinderGeometry(r, r, 0.04, 12).rotateX(Math.PI / 2).translate(0, y, z), hex);
/** Contenedor de carga lateral: tapa a dos aguas y barras de acero a los lados. */
const skip = (body: number, lid: number) => [box(1.9, 1.25, 1.2, 0, 0.74, 0, body), box(1.98, 0.1, 1.28, 0, 1.4, 0, lid), paint(new THREE.CylinderGeometry(0.7, 0.7, 1.94, 4, 1).rotateZ(Math.PI / 2).rotateX(Math.PI / 4).scale(1, 0.62, 0.9).translate(0, 1.4, 0), lid),
  ...[-1, 1].flatMap((s) => [box(0.05, 1.1, 0.1, s * 1.02, 0.95, 0.3, 0xb4b8ba), box(0.05, 0.1, 0.7, s * 1.02, 1.45, 0, 0xb4b8ba)]), box(1.1, 0.16, 0.04, 0, 1.2, -0.62, 0x1a1a1a), box(1.7, 0.14, 1, 0, 0.07, 0, 0x26282a)];
const cone = (r0: number, r1: number, h: number, y: number, n: number, hex: number, x = 0, z = 0) => paint(new THREE.CylinderGeometry(r0, r1, h, n).translate(x, y, z), hex);
/** Portería: marco blanco y red en listones finos. */
const goal = (w: number, h: number, d: number) => {
  const white = 0xf2f2ee, net = 0xc9cdca;
  return [box(0.12, h, 0.12, -w / 2, h / 2, 0, white), box(0.12, h, 0.12, w / 2, h / 2, 0, white), box(w + 0.12, 0.12, 0.12, 0, h, 0, white),
    ...[-1, 1].flatMap((s) => [box(0.06, h * 0.96, 0.06, (s * w) / 2, h / 2, d, net), box(0.05, 0.05, d, (s * w) / 2, h, d / 2, net), box(0.05, 0.05, d, (s * w) / 2, 0.05, d / 2, net)]),
    ...Array.from({ length: Math.round(w / 0.6) }, (_, k) => box(0.02, h, 0.02, -w / 2 + (k + 0.5) * 0.6, h / 2, d, net)), ...[0.25, 0.5, 0.75, 1].map((k) => box(w, 0.02, 0.02, 0, h * k, d, net))];
};
const MODELS: Record<string, () => THREE.BufferGeometry[]> = {
  // marquesina: la espalda mira a +z; panel lateral y poste con la señal de parada
  parada: () => [box(0.09, 2.7, 0.09, 0, 1.35, 0, 0x2b2f33), box(0.52, 0.72, 0.06, 0.3, 1.75, 0, 0x2b2f33), box(0.44, 0.62, 0.07, 0.3, 1.76, 0, 0xe6e8e6), box(0.36, 0.3, 0.05, 0, 2.8, 0, 0x2f6b4f)],
  bus: () => [box(3.7, 0.12, 1.5, 0, 2.5, 0, 0x2f6b4f), box(3.5, 1.75, 0.05, 0, 1.4, 0.62, 0x9fb8c0), box(3.5, 0.06, 0.08, 0, 0.5, 0.62, 0x33383a), ...[[-1.72, 0.62], [1.72, 0.62], [-1.72, -0.5], [1.72, -0.5]].map(([x, z]) => box(0.08, 2.5, 0.08, x, 1.25, z, 0x33383a)),
    box(0.12, 1.7, 0.95, 1.72, 1.35, 0.08, 0x33383a), box(0.14, 1.5, 0.75, 1.72, 1.35, 0.08, 0xe9e6dc), box(2.3, 0.07, 0.4, -0.35, 0.48, 0.32, 0x8a5a33), box(0.07, 0.46, 0.34, -1.3, 0.24, 0.32, 0x33383a), box(0.07, 0.46, 0.34, 0.6, 0.24, 0.32, 0x33383a),
    box(0.07, 2.7, 0.07, 2.6, 1.35, -0.45, 0x888888), box(0.06, 0.62, 0.5, 2.6, 2.45, -0.45, 0x1d5fae), box(0.08, 0.34, 0.34, 2.6, 2.48, -0.45, 0xf2f2ee)],
  semaforo: () => [box(0.12, 3, 0.12, 0, 1.5, 0, 0x2b2b2b), box(0.32, 0.95, 0.28, 0, 3.2, 0, 0x1a1a1a), box(0.2, 0.2, 0.32, 0, 3.5, 0, 0xc22f22), box(0.2, 0.2, 0.32, 0, 3.2, 0, 0xc79a22), box(0.2, 0.2, 0.32, 0, 2.9, 0, 0x2fa04a)],
  stop: () => [box(0.07, 2.4, 0.07, 0, 1.2, 0, 0x888888), paint(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 8).rotateX(Math.PI / 2).translate(0, 2.4, 0), 0xb8231c)],
  ceda: () => [box(0.07, 2.4, 0.07, 0, 1.2, 0, 0x888888), paint(new THREE.CylinderGeometry(0.45, 0.45, 0.05, 3).rotateX(Math.PI / 2).rotateZ(Math.PI).translate(0, 2.3, 0), 0xe8e2d6)],
  fuente: () => [box(0.35, 0.95, 0.35, 0, 0.47, 0, 0x3c5a48), box(0.5, 0.08, 0.5, 0, 0.95, 0, 0x8a8f8c), box(0.6, 0.06, 0.6, 0, 0.03, 0, 0x9a948a)],
  hidrante: () => [box(0.24, 0.7, 0.24, 0, 0.35, 0, 0xb3261e), box(0.42, 0.14, 0.14, 0, 0.5, 0, 0xb3261e), box(0.2, 0.1, 0.2, 0, 0.75, 0, 0xd8d3c8)],
  aparcabicis: () => [-1.2, -0.4, 0.4, 1.2].flatMap((x) => [box(0.05, 0.8, 0.05, x, 0.4, -0.35, 0x9aa0a2), box(0.05, 0.8, 0.05, x, 0.4, 0.35, 0x9aa0a2), box(0.05, 0.05, 0.75, x, 0.8, 0, 0x9aa0a2)]),
  contenedor: () => skip(0x4d9a3c, 0x3f8431),
  banco: () => [box(1.7, 0.06, 0.42, 0, 0.45, 0, 0x7a5236), box(1.7, 0.32, 0.05, 0, 0.72, 0.22, 0x7a5236), box(0.07, 0.45, 0.42, -0.7, 0.22, 0, 0x2b2b2b), box(0.07, 0.45, 0.42, 0.7, 0.22, 0, 0x2b2b2b)],
  // de chapa pintada: respaldo de tres paños, con las lamas en diagonal hacia el centro, y asiento de tres tramos
  banco_metal: () => {
    const ink = 0x3a3d3b, lean = -0.2, back = (g: THREE.BufferGeometry) => paint(g.rotateX(-lean).translate(0, 0.46, 0.2), ink), bar = (w: number, h: number, d: number, x: number, y: number, tilt = 0) => back(new THREE.BoxGeometry(w, h, d).rotateZ(tilt).translate(x, y, 0));
    // lamas de los paños de los lados: caen hacia fuera y se cortan donde acaba el paño
    const slat = (side: number, k: number) => { const W = 0.52, H = 0.32, t = Math.atan2(H, W), c = (k - 2.5) * 0.115, lo = Math.max(-W / 2, (c - H / 2) / Math.tan(t)), hi = Math.min(W / 2, (c + H / 2) / Math.tan(t)), mid = (lo + hi) / 2; return hi - lo < 0.06 ? [] : [bar((hi - lo) / Math.cos(t), 0.034, 0.018, side * (0.59 + mid), 0.24 + c - mid * Math.tan(t), -side * t)]; };
    return [bar(1.8, 0.05, 0.05, 0, 0.44), bar(1.8, 0.035, 0.03, 0, 0.06), ...[-0.88, -0.3, 0.3, 0.88].map((x) => bar(0.05, 0.44, 0.045, x, 0.23)), ...[0.13, 0.2, 0.27, 0.34].map((y) => bar(0.56, 0.034, 0.018, 0, y)), ...[-1, 1].flatMap((s) => [0, 1, 2, 3, 4, 5].flatMap((k) => slat(s, k))),
      box(1.8, 0.045, 0.035, 0, 0.45, -0.24, ink), box(1.8, 0.045, 0.035, 0, 0.45, 0.2, ink), ...[-0.89, -0.3, 0.3, 0.89].map((x) => box(0.045, 0.045, 0.44, x, 0.45, -0.02, ink)), ...[-0.595, 0, 0.595].flatMap((x) => [0, 1, 2, 3, 4].map((k) => box(0.55, 0.02, 0.05, x, 0.46, -0.18 + k * 0.08, 0x454947))),
      ...[-0.84, 0.84].flatMap((x) => [paint(new THREE.BoxGeometry(0.045, 0.47, 0.045).rotateX(0.13).translate(x, 0.22, -0.22), ink), paint(new THREE.BoxGeometry(0.045, 0.47, 0.045).rotateX(-0.13).translate(x, 0.22, 0.2), ink), box(0.09, 0.02, 0.1, x, 0.01, -0.25, ink), box(0.09, 0.02, 0.1, x, 0.01, 0.23, ink), paint(new THREE.BoxGeometry(0.025, 0.2, 0.025).rotateX(-0.8).translate(x, 0.36, -0.13), ink)])];
  },
  // colgada de un poste con cabeza redonda; las esquinas de abajo, romas
  papelera_poste: () => {
    const ink = 0x4a4f4a, dark = 0x23282a, s = new THREE.Shape([[-0.17, 0.23], [-0.17, -0.18], [-0.12, -0.24], [0.12, -0.24], [0.17, -0.18], [0.17, 0.23]].map(([x, y]) => new THREE.Vector2(x, y)));
    return [cone(0.035, 0.035, 1.42, 0.71, 10, 0x6a6e69), cone(0.045, 0.045, 0.04, 1.4, 10, 0x6a6e69), paint(new THREE.SphereGeometry(0.043, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.42, 0), 0x6a6e69), cone(0.09, 0.09, 0.02, 0.01, 10, 0x6a6e69),
      paint(new THREE.ExtrudeGeometry(s, { depth: 0.28, bevelEnabled: false }).translate(0.24, 0.92, -0.14), ink), box(0.38, 0.12, 0.31, 0.24, 1.16, 0, dark), box(0.3, 0.02, 0.23, 0.24, 1.225, 0, 0x0f1112), box(0.06, 0.05, 0.05, 0.05, 1.08, 0, 0x6a6e69), box(0.06, 0.05, 0.05, 0.05, 0.8, 0, 0x6a6e69), ...[-0.07, 0.07].map((z) => box(0.012, 0.035, 0.02, 0.412, 0.78, z, dark))];
  },
  juegos: () => [    // columpio y tobogán
    ...[-1.6, 1.6].flatMap((x) => [box(0.1, 2.3, 0.1, x - 1.4, 1.15, -0.5, 0xc8452f), box(0.1, 2.3, 0.1, x - 1.4, 1.15, 0.5, 0xc8452f)]), box(3.4, 0.1, 0.1, -1.4, 2.3, 0, 0xe0a92e), box(0.5, 0.05, 0.25, -2.2, 0.5, 0, 0x222222), box(0.5, 0.05, 0.25, -0.6, 0.5, 0, 0x222222),
    ...[-2.4, -2, -0.8, -0.4].map((x) => box(0.02, 1.8, 0.02, x, 1.4, 0, 0x777777)),
    box(0.9, 0.08, 0.9, 2.4, 1.4, -1, 0x3b7fb5), ...[[2, -1.4], [2.8, -1.4], [2, -0.6], [2.8, -0.6]].map(([x, z]) => box(0.08, 1.9, 0.08, x, 0.95, z, 0x3b7fb5)), paint(new THREE.BoxGeometry(0.6, 0.06, 2.4).rotateX(0.62).translate(2.4, 0.72, 0.45), 0xe0a92e)],
  paso: () => [box(0.07, 2.7, 0.07, 0, 1.35, 0, 0x888888), box(0.6, 0.6, 0.05, 0, 2.5, -0.03, 0x1d5fae), paint(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 3).rotateX(-Math.PI / 2).translate(0, 2.47, -0.06), 0xf2f2ee), box(0.09, 0.2, 0.03, 0, 2.47, -0.08, 0x222222)],
  limite: () => [box(0.07, 2.5, 0.07, 0, 1.25, 0, 0x888888), disc(0.36, 2.3, -0.03, 0xc22a22), disc(0.27, 2.3, -0.055, 0xf4f2ec), box(0.08, 0.2, 0.02, -0.08, 2.3, -0.08, 0x1b1b1b), box(0.12, 0.2, 0.02, 0.09, 2.3, -0.08, 0x1b1b1b), box(0.05, 0.1, 0.02, 0.09, 2.3, -0.09, 0xf4f2ec)],
  aparcar: () => [box(0.07, 2.5, 0.07, 0, 1.25, 0, 0x888888), disc(0.34, 2.3, -0.03, 0xc22a22), disc(0.26, 2.3, -0.055, 0x23539c), paint(new THREE.BoxGeometry(0.07, 0.6, 0.02).rotateZ(0.78).translate(0, 2.3, -0.08), 0xc22a22)],
  papelera: () => [paint(new THREE.CylinderGeometry(0.2, 0.17, 0.55, 8).translate(0, 0.68, 0), 0x3f6b52), box(0.06, 1.05, 0.06, 0, 0.52, 0.22, 0x2c4438), paint(new THREE.CylinderGeometry(0.21, 0.21, 0.05, 8).translate(0, 0.96, 0), 0x2c4438)],
  bolardo: () => [paint(new THREE.CylinderGeometry(0.06, 0.07, 0.85, 6).translate(0, 0.42, 0), 0x2f3a36), paint(new THREE.CylinderGeometry(0.065, 0.065, 0.06, 6).translate(0, 0.74, 0), 0xd9d9d2)],
  armario: () => [box(0.9, 1.25, 0.38, 0, 0.7, 0, 0xb9bbb4), box(0.94, 0.08, 0.42, 0, 1.34, 0, 0x9da09a), box(0.02, 1.05, 0.4, 0, 0.7, 0, 0x8a8d87), box(0.96, 0.12, 0.44, 0, 0.06, 0, 0x85837c)],
  buzon: () => [box(0.52, 0.85, 0.42, 0, 0.88, 0, 0xe3b51f), paint(new THREE.CylinderGeometry(0.21, 0.21, 0.52, 8, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).translate(0, 1.3, 0), 0xe3b51f), box(0.36, 0.05, 0.02, 0, 1.18, -0.215, 0x2a2a2a), box(0.4, 0.46, 0.34, 0, 0.23, 0, 0x6d6a62)],
  // iglú
  vidrio: () => [cone(0.86, 0.78, 0.9, 0.55, 12, 0x2f7f49), paint(new THREE.SphereGeometry(0.86, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.02, 1).translate(0, 1, 0), 0x379155), cone(0.62, 0.62, 0.12, 0.06, 10, 0x25282a), cone(0.1, 0.14, 0.2, 1.93, 6, 0xb4b8ba), ...[0, 1, 2, 3].map((k) => paint(new THREE.BoxGeometry(0.3, 0.26, 0.12).translate(0, 1.35, -0.76).rotateY((k * Math.PI) / 2), 0x1c1c1c))],
  ropa: () => [box(1.15, 1.95, 1.05, 0, 1, 0, 0x57b33a), box(1.19, 0.1, 1.09, 0, 2, 0, 0x3f8a2a), box(0.75, 0.42, 0.06, 0, 1.55, -0.54, 0xb4b8ba), box(0.8, 0.5, 0.03, 0, 0.8, -0.535, 0xf0efe8)],
  // hito flexible, separador de carril y media esfera
  hito: () => [cone(0.09, 0.1, 0.75, 0.38, 8, 0x2a62b5), cone(0.105, 0.105, 0.09, 0.6, 8, 0xeef0f0), cone(0.105, 0.105, 0.09, 0.42, 8, 0xeef0f0), cone(0.16, 0.18, 0.04, 0.02, 8, 0x2a62b5)],
  separador: () => [paint(new THREE.CylinderGeometry(0.1, 0.27, 0.16, 4, 1).rotateY(Math.PI / 4).scale(4.6, 1, 0.9).translate(0, 0.08, 0), 0x2f6cc4)],
  // calle cortada: barrera de plástico en dos piezas y, en medio, señal con panel
  corte: () => [0, 1].flatMap((k) => [box(1, 0.3, 0.56, k - 0.5, 0.15, 0, k ? 0xe9e7e0 : 0xc8392b), box(1, 0.55, 0.26, k - 0.5, 0.57, 0, k ? 0xe9e7e0 : 0xc8392b)]),
  cortada: () => [box(0.07, 2.3, 0.07, -0.5, 1.15, 0, 0x888888), box(0.07, 2.3, 0.07, 0.5, 1.15, 0, 0x888888), box(1.7, 0.36, 0.05, 0, 1.2, -0.05, 0xf2f0ea), ...[-0.6, -0.2, 0.2, 0.6].map((x) => box(0.2, 0.36, 0.02, x, 1.2, -0.085, 0xc8392b)), disc(0.42, 2.1, -0.05, 0xc22a22), disc(0.31, 2.1, -0.075, 0xf4f2ec)],
  // hoyo del campo de golf
  bandera: () => [box(0.035, 2.2, 0.035, 0, 1.1, 0, 0xf2f0ea), paint(new THREE.CylinderGeometry(0.26, 0.26, 0.02, 3).scale(1.3, 1, 1).rotateX(Math.PI / 2).translate(0.24, 2, 0), 0xd8362a), cone(0.07, 0.07, 0.02, 0.012, 8, 0x1d2420)],
  escombro: () => [[0.7, 0.3, 0.5, 0, 0.1, 0, 0.3], [0.4, 0.35, 0.35, 0.6, 0.12, 0.3, 1.1], [0.5, 0.18, 0.7, -0.5, 0.08, 0.4, 2], [0.25, 0.2, 0.3, 0.1, 0.08, 0.8, 0.7]].map(([w, h, d, x, y, z, a], i) => paint(new THREE.BoxGeometry(w, h, d).rotateY(a).rotateZ(0.25 - i * 0.14).translate(x, y, z), [0xa39e92, 0x8f8a80, 0xb0a99b, 0x9c6a52][i])),
  // porterías (la boca mira a −z), canasta y red de tenis
  porteria: () => goal(7.32, 2.44, 1.9),
  porteria_sala: () => goal(3, 2, 1),
  canasta: () => [box(0.14, 3.1, 0.14, 0, 1.55, 0.5, 0x2f5d8c), box(0.1, 0.1, 1, 0, 3, 0.05, 0x2f5d8c), box(1.8, 1.05, 0.05, 0, 3.4, -0.45, 0xf0f0ea), box(0.6, 0.45, 0.02, 0, 3.3, -0.485, 0xc8452f), box(0.52, 0.45, 0.03, 0, 3.3, -0.495, 0xf0f0ea), paint(new THREE.TorusGeometry(0.23, 0.02, 4, 10).rotateX(Math.PI / 2).translate(0, 3.05, -0.74), 0xd8532c), cone(0.22, 0.13, 0.4, 2.84, 8, 0xe8e8e4, 0, -0.74)],
  red: () => [box(12.6, 0.06, 0.03, 0, 0.94, 0, 0xf2f2ee), box(12.6, 0.8, 0.015, 0, 0.5, 0, 0x2c3a38), box(0.09, 1.07, 0.09, -6.3, 0.53, 0, 0x2c4438), box(0.09, 1.07, 0.09, 6.3, 0.53, 0, 0x2c4438)],
  // seto recortado en bola, más oscuro por abajo
  seto: () => {
    const g = new THREE.SphereGeometry(2.4, 16, 10).scale(1, 0.72, 1).translate(0, 1.15, 0), p = g.attributes.position, lit = new THREE.Color(0x5d8440), shade = new THREE.Color(0x2c4a26), c = new THREE.Color();
    g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => c.lerpColors(shade, lit, Math.min(1, Math.max(0, p.getY(i) / 2.9 + ((i * 7) % 5) * 0.05 - 0.1))).toArray()).flat(), 3));
    return [g];
  },
  media_esfera: () => [paint(new THREE.SphereGeometry(0.24, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0xe9e7e0)],
  // puerta de parque: tres pilares blancos con remate piramidal y dos hojas abiertas hacia dentro
  portada: () => [...[-3.4, 0, 3.4].flatMap((x) => [box(0.75, 2.9, 0.75, x, 1.45, 0, 0xf2f0ea), box(0.95, 0.14, 0.95, x, 2.95, 0, 0xe2ded4), paint(new THREE.CylinderGeometry(0, 0.6, 0.5, 4).rotateY(Math.PI / 4).translate(x, 3.27, 0), 0xf2f0ea)]),
    ...[-2.9, -0.5, 0.5, 2.9].flatMap((x) => [...[0, 1, 2, 3, 4, 5].map((k) => box(0.04, 2, 0.04, x, 1.1, 0.5 + k * 0.24, 0x23302b)), box(0.05, 0.06, 1.35, x, 0.2, 1.05, 0x23302b), box(0.05, 0.06, 1.35, x, 2.05, 1.05, 0x23302b)]),
    ...[-5.6, 5.6].map((x) => box(3.6, 0.75, 0.3, x, 0.37, 0, 0xc9834f))],
  // verja de comunidad: pilares de albero con remate piramidal sobre zócalo de barro
  pilares: () => [...[[-7.6, 0.62, 2.1], [-4.1, 0.86, 3], [4.1, 0.86, 3], [6.9, 0.62, 2.1]].flatMap(([x, w, h]) => [box(w * 1.9, 0.95, w * 1.9, x, 0.47, 0, 0xc98a62), box(w * 1.7, h - 0.95, w * 1.7, x, 0.95 + (h - 0.95) / 2, 0, 0xe2ae45), box(w * 1.95, 0.14, w * 1.95, x, h, 0, 0xd39c38), paint(new THREE.CylinderGeometry(0, w * 1.2, w * 1.6, 4).rotateY(Math.PI / 4).translate(x, h + w * 0.86, 0), 0xe9bb58)]),
    ...[-6.6, -6.2, -5.8, -5.4].map((x) => box(0.05, 1.9, 0.05, x, 1.05, 0, 0x23272a)), box(1.7, 0.7, 0.05, -5.9, 0.45, 0, 0x23272a), box(1.7, 0.06, 0.06, -5.9, 1.98, 0, 0x23272a), box(0.62, 0.62, 0.04, 4.1, 2.05, 0.75, 0xeceae2), box(0.4, 0.4, 0.04, -4.1, 1.95, 0.75, 0xc8623c)],
  surtidor: () => [box(3.6, 0.16, 1.1, 0, 0.08, 0, 0xc9c6bd), box(0.95, 1.75, 0.5, 0, 1.03, 0, 0xf0efec), box(0.97, 0.3, 0.52, 0, 1.75, 0, 0xd8532c), box(0.55, 0.32, 0.54, 0, 1.35, 0, 0x26333d), ...[-0.55, 0.55].map((x) => box(0.1, 0.4, 0.2, x, 1, 0, 0x222222)), ...[-1.55, 1.55].map((x) => cone(0.08, 0.08, 0.95, 0.55, 6, 0xd8532c, x))],
  papel: () => skip(0x2f66ad, 0x26548f),
  envases: () => skip(0xe0ba2c, 0xc4a022),
  macetero: () => [paint(new THREE.CylinderGeometry(0.55, 0.42, 0.6, 8).translate(0, 0.3, 0), 0xb8ab97), paint(new THREE.IcosahedronGeometry(0.5, 0).translate(0, 0.86, 0), 0x47703c), box(0.12, 0.12, 0.12, 0.3, 1.1, -0.2, 0xd2445a), box(0.12, 0.12, 0.12, -0.25, 1.15, 0.15, 0xd2445a), box(0.12, 0.12, 0.12, 0.05, 1.05, -0.4, 0xe9b0c0)],
  // mesa con sombrilla y cuatro sillas
  terraza: () => [paint(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 10).translate(0, 0.74, 0), 0xd9d7cf), paint(new THREE.CylinderGeometry(0.035, 0.035, 2.4, 5).translate(0, 1.2, 0), 0xb9b9b4), paint(new THREE.ConeGeometry(1.45, 0.5, 8).translate(0, 2.45, 0), 0xe6dcc4), paint(new THREE.CylinderGeometry(0.26, 0.3, 0.1, 8).translate(0, 0.05, 0), 0x55524c),
    ...[0, 1, 2, 3].flatMap((k) => [[0.42, 0.05, 0.42, 0, 0.45, 0.85], [0.42, 0.42, 0.05, 0, 0.72, 1.05], [0.05, 0.45, 0.05, 0.17, 0.22, 0.68], [0.05, 0.45, 0.05, -0.17, 0.22, 1]].map(([w, h, d, x, y, z]) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z).rotateY((k * Math.PI) / 2 + 0.5), 0x8c3b2e)))],
  kiosco: () => [box(2.2, 2.3, 1.7, 0, 1.15, 0, 0x2f5d4a), box(2.8, 0.16, 2.5, 0, 2.42, -0.2, 0x24483a), box(1.8, 0.95, 0.06, 0, 1.55, -0.86, 0x2a3338), box(2, 0.08, 0.5, 0, 1.02, -1.05, 0xc9c2b2), ...[-0.6, 0, 0.6].map((x, i) => box(0.42, 0.55, 0.03, x, 0.6, -0.87, [0xd9d2c0, 0xc46a4a, 0x6f94b4][i]))],
  metro: () => [box(0.18, 4.6, 0.18, 0, 2.3, 0, 0x333333), box(1.3, 1.3, 0.2, 0, 4.9, 0, 0x2f7d4a)],
};
/** Mobiliario que se puede colocar a mano, con su nombre. */
export const CATALOGUE: [string, [string, string][]][] = [
  ["Contenedores", [["contenedor", "Orgánica"], ["papel", "Papel"], ["envases", "Envases"], ["vidrio", "Vidrio"], ["ropa", "Ropa"], ["papelera", "Papelera"], ["papelera_poste", "Papelera de poste"]]],
  ["Alumbrado", [["farola", "Farola"], ["globo", "Farola de globo"]]],
  ["Calle", [["banco", "Banco"], ["banco_metal", "Banco de chapa"], ["bolardo", "Bolardo"], ["hito", "Hito flexible"], ["macetero", "Macetero"], ["fuente", "Fuente"], ["hidrante", "Hidrante"], ["aparcabicis", "Aparcabicis"], ["buzon", "Buzón"], ["armario", "Armario eléctrico"], ["kiosco", "Quiosco"], ["terraza", "Mesa de bar"], ["seto", "Seto en bola"], ["corte", "Barrera"]]],
  ["Señales", [["semaforo", "Semáforo"], ["stop", "Stop"], ["ceda", "Ceda el paso"], ["paso", "Paso de peatones"], ["limite", "Límite de velocidad"], ["aparcar", "Prohibido aparcar"], ["cortada", "Calle cortada"], ["bus", "Marquesina"], ["parada", "Parada de bus"], ["separador", "Separador de carril"], ["media_esfera", "Media esfera"]]],
  ["Juegos y deporte", [["juegos", "Columpio y tobogán"], ["porteria", "Portería"], ["porteria_sala", "Portería de sala"], ["canasta", "Canasta"], ["red", "Red de tenis"]]],
];
const MODELS_CACHE = new Map<string, THREE.BufferGeometry>();
/** Modelo de un mueble, ya fundido en una pieza. */
export const model = (kind: string) => { let g = MODELS_CACHE.get(kind); if (!g) MODELS_CACHE.set(kind, (g = merge(MODELS[kind]()))); return g; };
export const known = (kind: string) => kind in MODELS || LAMPS.has(kind) || !!figureOf(kind);
/** Lo que ocupa un mueble: ancho, alto, fondo y a qué altura empieza. */
export function sizeOf(kind: string): { w: number; h: number; d: number; y: number } {
  if (LAMPS.has(kind)) return { w: 0.6, h: kind === "globo" ? 3.5 : 6, d: 0.6, y: 0 };
  let box = builtOf(kind)?.box;
  if (!box) { if (!(kind in MODELS)) return { w: 1, h: 1, d: 1, y: 0 }; const g = model(kind); if (!g.boundingBox) g.computeBoundingBox(); box = g.boundingBox!; }
  return { w: 2 * Math.max(-box.min.x, box.max.x), h: box.max.y - box.min.y, d: 2 * Math.max(-box.min.z, box.max.z), y: box.min.y };
}

// lo que no se puede atravesar: tramos a lo largo del modelo [desde, hasta, hacia atrás]
const SOLID: Record<string, [number, number, number?][]> = { bus: [[-1.75, 1.75, 0.62]], pilares: [[-8.2, -3.3], [3.3, 7.5]], seto: [[-1.9, 1.9]], portada: [[-7.4, -3], [-0.4, 0.4], [3, 7.4]], surtidor: [[-1.8, 1.8]], red: [[-6.3, 6.3]], corte: [[-1.05, 1.05]] };
/** Los contenedores tampoco, pero no tapan la vista: la cámara pasa por encima. */
const BINS = new Set(["contenedor", "papel", "envases", "vidrio", "ropa"]);
const LIMIT: Record<string, number> = { bandera: 320, bolardo: 90 }, CHUNK = 300;

/** Mobiliario en pie, con sus choques. */
export function thingLayer(terrain: Terrain, walls: Solid, texture: THREE.DataArrayTexture) {
  const skins = coats(texture);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), m = new THREE.Matrix4(), grow = new THREE.Vector3();
  const layer = new Layer<Thing>(walls, (t) => `${t.k},${Math.floor(t.x / CHUNK)},${Math.floor(t.z / CHUNK)}`, (t) => [[t.x, t.z]], (part, wall) => {
    const kind = part[0].k, figure = figureOf(kind), built = builtOf(kind), meshes = built ? built.parts.map((p) => { const o = new THREE.InstancedMesh(p.geo, skins[p.coat], part.length); o.castShadow = p.coat === "solid"; return o; }) : [new THREE.InstancedMesh(model(kind), mat, part.length)];
    if (!built) meshes[0].castShadow = true;
    part.forEach(({ x, z, a, y = 0, s: big = 1 }, i) => {
      const foot = terrain.height(x, z) + y;
      m.makeRotationY(a).scale(grow.setScalar(big)).setPosition(x, foot, z);
      for (const mesh of meshes) mesh.setMatrixAt(i, m);
      const c = Math.cos(a), s = Math.sin(a), to = (u: number, v: number): [number, number] => [x + c * u + s * v, z - s * u + c * v];
      for (const [from, end, back = 0] of y > 2 ? [] : SOLID[kind] ?? []) wall(...to(from * big, back * big), ...to(end * big, back * big));
      if (BINS.has(kind) && y < 2) wall(...to(-big, 0), ...to(big, 0), -999, 999);
      // una figura maciza cierra el paso a la altura a la que está: por debajo de un toldo se pasa
      if (figure?.solid && built) { const { min, max } = built.box, c = [[min.x, min.z], [max.x, min.z], [max.x, max.z], [min.x, max.z]].map(([u, v]) => to(u * big, v * big)); c.forEach((p, k) => wall(...p, ...c[(k + 1) % 4], foot + min.y * big - 1.7, foot + max.y * big - 0.25)); }
    });
    // lo grande se ve de más lejos
    const wide = built ? Math.max(170, Math.min(500, built.box.getSize(grow).length() * 40)) : LIMIT[kind] ?? 170;
    for (const mesh of meshes) { mesh.computeBoundingSphere(); mesh.name = kind; mesh.userData.limit = wide; }
    return meshes;
  });
  return { group: layer.group, set: (list: Thing[], stale?: Parameters<typeof layer.set>[1]) => layer.set(list.filter((t) => !LAMPS.has(t.k) && known(t.k)), stale) };
}

/**
 * Mobiliario y coches del mapa generado: paradas, semáforos, señales y bocas de metro en su posición de OpenStreetMap;
 * papeleras, reciclaje, terrazas, farolas y demás, repartidos por aceras y bares.
 */
export function furnish(info: WorldInfo, terrain: Terrain, streets: StreetMap): { things: Thing[]; cars: Car[] } {
  const things: Thing[] = [];
  const place = (kind: string, spots: Spot[]) => { for (const [x, z, a] of spots) things.push({ k: kind, x, z, a, key: keyOf.thing(kind, x, z) }); };
  // los nodos están en el eje de la calle: se llevan al borde derecho
  const beside = (x: number, z: number, extra: number): Spot => {
    const n = streets.nearest(x, z, 30);
    if (!n) return [x, z, 0];
    const side = n.d > n.e.w / 2 ? Math.sign(n.side) || 1 : 1, p = streets.at(n.e, n.s, side * Math.max(n.e.w / 2 + extra, n.d));
    return [p.x, p.z, p.a + (side > 0 ? 0 : Math.PI)];
  };
  for (const kind of ["semaforo", "stop", "ceda"])
    place(kind, info.props.filter((p) => p[0] === kind).map((p) => beside(p[1] / 10, p[2] / 10, 0.5)));
  // las señales miran a quien conduce; la marquesina se abre a la calzada
  const [stops, poles] = ["bus", "parada"].map((kind) => info.props.filter((p) => p[0] === kind).map((p): Spot => { const [x, z, a] = beside(p[1] / 10, p[2] / 10, kind === "bus" ? 1.35 : 0.6); return [x, z, a + Math.PI / 2]; }));
  place("bus", stops); place("parada", poles);
  for (const kind of ["fuente", "hidrante", "aparcabicis", "contenedor", "papel", "envases", "banco", "juegos", "hito", "separador", "media_esfera", "seto", "portada", "surtidor", "terraza", "pilares", "ropa", "porteria", "porteria_sala", "canasta", "red", "corte", "cortada", "escombro", "bandera"])
    place(kind, info.extras.filter((p) => p[0] === kind).map((p) => [p[1] / 10, p[2] / 10, p[3]]));
  // contenedores inventados: ocupan sitio en la fila de aparcamiento o, si no la hay, el borde de la acera; nunca el carril
  const bins: Spot[] = [], paper: Spot[] = [], cans: Spot[] = [], glass: Spot[] = [], clothes: Spot[] = [], islands: Spot[] = [];
  for (const e of streets.edges) {
    if (!/residential|unclassified/.test(e.c) || e.w < 5.6 || e.len < 70 || e.id % 3) continue;
    // en una de cada dos, isla completa de reciclaje
    const set = e.id % 2 ? [bins, bins] : [bins, paper, cans, glass, clothes];
    const fits = (from: number, kind: Surface) => set.every((_, n) => [-1.1, 1.1].every((d) => [0.4, 1.7].every((off) => {
      const p = streets.at(e, from + n * 2.2 + d, e.w / 2 + off);
      return streets.inside(p.x, p.z) && terrain.surface(p.x, p.z) === kind && streets.nearest(p.x, p.z, 20)?.e === e;
    })));
    const starts = [0, 6, -6, 12, -12, 18, -18].map((d) => e.len * 0.35 + d).filter((from) => from > 8 && from + set.length * 2.2 < e.len - 8);
    const from = starts.find((f) => fits(f, Surface.Asphalt)) ?? starts.find((f) => fits(f, Surface.Sidewalk));
    if (from === undefined) continue;
    for (const [n, list] of set.entries()) {
      const p = streets.at(e, from + n * 2.2, e.w / 2 + 0.95);
      list.push([p.x, p.z, p.a + Math.PI / 2]); islands.push([p.x, p.z, p.a]);
    }
  }
  // los coches de la fila les dejan el sitio
  const free = (c: Car) => islands.every(([x, z, a]) => {
    const dx = c.x - x, dz = c.z - z, turn = c.a - a, along = Math.abs(dx * Math.sin(a) + dz * Math.cos(a)), across = Math.abs(dx * Math.cos(a) - dz * Math.sin(a));
    return across > 3.5 || along > 1.2 + Math.abs(Math.cos(turn)) * 2.3 + Math.abs(Math.sin(turn)) * 0.9;
  });
  const cars = Array.from({ length: info.cars.length / 4 }, (_, i): Car => { const [x, z, a, seed] = info.cars.subarray(i * 4, i * 4 + 4); return { x: x / 10, z: z / 10, a: a / 1000, seed, key: keyOf.car(x / 10, z / 10) }; }).filter(free);
  place("contenedor", bins); place("papel", paper); place("envases", cans); place("vidrio", glass); place("ropa", clothes);
  const clear = (x: number, z: number) => terrain.surface(x, z) === Surface.Sidewalk && streets.inside(x, z) && terrain.deck(x, z) === -Infinity;
  // señal en los pasos de cebra de OSM, con bolardos en la esquina de la acera
  const zebra: Spot[] = [], posts: Spot[] = [];
  for (const p of info.extras) if (p[0] === "paso") {
    const n = streets.nearest(p[1] / 10, p[2] / 10, 12);
    if (!n) continue;
    for (const side of n.e.o ? [1] : [1, -1]) {
      const at = streets.at(n.e, n.s - side * 2.4, side * (n.e.w / 2 + 0.45));
      if (clear(at.x, at.z)) zebra.push([at.x, at.z, at.a + (side > 0 ? 0 : Math.PI)]);
    }
    for (const side of [1, -1]) for (const s of [-1.5, 0, 1.5]) { const at = streets.at(n.e, n.s + s, side * (n.e.w / 2 + 0.35)); if (clear(at.x, at.z)) posts.push([at.x, at.z, at.a]); }
  }
  place("paso", zebra); place("bolardo", posts);
  // por las aceras, a ritmo propio de cada calle
  const small: Record<string, Spot[]> = { papelera: [], armario: [], buzon: [], limite: [], aparcar: [], macetero: [] };
  for (const e of streets.edges) {
    if (!/residential|tertiary|secondary|living_street/.test(e.c) || e.len < 25) continue;
    const drop = (kind: string, s: number, side: number, off: number, turn = 0) => {
      const p = streets.at(e, s, side * (e.w / 2 + off));
      if (clear(p.x, p.z)) small[kind].push([p.x, p.z, p.a + (side > 0 ? 0 : Math.PI) + turn]);
    };
    for (let s = 16; s < e.len - 8; s += 54) drop("papelera", s, e.id % 2 ? 1 : -1, 0.55, Math.PI / 2);
    if (e.len > 60 && e.id % 4 === 0) drop("armario", e.len * 0.6, -1, 1.5, -Math.PI / 2);
    if (e.len > 80 && e.id % 29 === 0) drop("buzon", e.len * 0.45, 1, 0.7, Math.PI / 2);
    if (e.len > 70 && e.id % 3 === 0) drop(/living/.test(e.c) || e.id % 2 ? "aparcar" : "limite", 12, 1, 0.4);
    if (e.c === "living_street") for (let s = 11; s < e.len - 6; s += 17) drop("macetero", s, e.id % 2 ? -1 : 1, 0.8);
  }
  for (const [kind, list] of Object.entries(small)) place(kind, list);
  place("globo", info.extras.filter((p) => p[0] === "globo").map((p) => [p[1] / 10, p[2] / 10, p[3]]));
  place("farola", lampSpots(streets, terrain).map((p) => [p.x, p.z, p.a]));
  // veladores ante los bares y restaurantes con rótulo, si tienen acera ancha delante
  const tables: Spot[] = [], wide = (x: number, z: number) => [Surface.Sidewalk, Surface.Plaza].includes(terrain.surface(x, z));
  for (const s of info.signs) {
    if (!/bar|cafe|restaurant|pub|fast_food/.test(s.c)) continue;
    const nx = Math.sin(s.a), nz = Math.cos(s.a);
    for (const k of [-1.7, 1.7]) {
      const x = s.x / 10 + nx * 2.6 - nz * k, z = s.z / 10 + nz * 2.6 + nx * k, road = streets.nearest(x, z, 20);
      if (![[0, 0], [1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]].every(([a, b]) => wide(x + a, z + b)) || (road && road.d < road.e.w / 2 + 1.6)) continue;
      tables.push([x, z, s.a + k]);
    }
  }
  place("terraza", tables);
  // un quiosco cerca de cada plaza con nombre
  place("kiosco", info.parks.flatMap(([, x, z], i): Spot[] => {
    if (i % 2) return [];
    for (let r = 4; r < 60; r += 3) for (let a = 0; a < 6.2; a += 0.6) { const px = x / 10 + Math.cos(a) * r, pz = z / 10 + Math.sin(a) * r; if ([[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].every(([u, v]) => terrain.surface(px + u, pz + v) === Surface.Plaza) && streets.inside(px, pz)) return [[px, pz, a]]; }
    return [];
  }));
  const stations = info.metro.filter((s) => s[0] === "station" && streets.inside(s[1] / 10, s[2] / 10));
  place("metro", stations.map((s) => beside(s[1] / 10, s[2] / 10, 0.8)));
  return { things, cars };
}
