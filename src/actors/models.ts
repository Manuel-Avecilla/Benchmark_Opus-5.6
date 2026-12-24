import * as THREE from "three";
import { TessellateModifier } from "three/examples/jsm/modifiers/TessellateModifier.js";
import { merge } from "../world/props";

export interface Spec {
  name: string; bike?: boolean; /** Se mueve a pedales: sin motor, humo ni abolladuras. */ pedal?: boolean; length: number; width: number; wheel: number; axle: number; track: number;
  power: number; top: number; grip: number; turn: number; mass: number; seat: [number, number, number];
}
export const SPECS: Record<string, Spec> = {
  utilitario: { name: "Quintillo", length: 3.7, width: 1.65, wheel: 0.29, axle: 1.18, track: 0.72, power: 7, top: 38, grip: 7, turn: 0.62, mass: 1, seat: [-0.36, -0.02, 0.15] },
  berlina: { name: "Giralda GL", length: 4.5, width: 1.75, wheel: 0.31, axle: 1.38, track: 0.77, power: 8, top: 46, grip: 7, turn: 0.56, mass: 1.3, seat: [-0.38, -0.02, 0.1] },
  deportivo: { name: "Albero GT", length: 4.2, width: 1.82, wheel: 0.33, axle: 1.3, track: 0.8, power: 13, top: 62, grip: 9, turn: 0.55, mass: 1.2, seat: [-0.38, -0.26, 0.3] },
  furgoneta: { name: "Reparto", length: 4.7, width: 1.85, wheel: 0.33, axle: 1.5, track: 0.8, power: 6, top: 35, grip: 5.5, turn: 0.52, mass: 1.8, seat: [-0.42, 0.42, -0.75] },
  ciclomotor: { name: "Chicharra 49", bike: true, length: 1.75, width: 0.6, wheel: 0.27, axle: 0.6, track: 0, power: 5, top: 17, grip: 9, turn: 0.75, mass: 0.35, seat: [0, 0, 0.2] },
  moto: { name: "Azahar 600", bike: true, length: 2.05, width: 0.65, wheel: 0.32, axle: 0.7, track: 0, power: 14, top: 58, grip: 9, turn: 0.55, mass: 0.45, seat: [0, 0.05, 0.2] },
  bicicleta: { name: "Bicicleta", bike: true, pedal: true, length: 1.7, width: 0.55, wheel: 0.34, axle: 0.53, track: 0, power: 3.4, top: 10.5, grip: 10, turn: 0.8, mass: 0.12, seat: [0, 0.17, 0.2] },
};
export const PAINTS = [0xe9e7e0, 0x9aa0a3, 0x2a2c30, 0xa8261f, 0x24477a, 0x3c6b4a, 0xc9a24b, 0x7c8f9b];

/** Tronco de pirámide entre dos rectángulos horizontales: [ancho, z delantera, z trasera, y]. */
function frustum(lo: number[], hi: number[]) {
  const c = ([w, f, b, y]: number[]) => [[-w / 2, y, f], [w / 2, y, f], [w / 2, y, b], [-w / 2, y, b]];
  const a = c(lo), b = c(hi), pos: number[] = [];
  const quad = (p: number[], q: number[], r: number[], s: number[]) => pos.push(...p, ...q, ...r, ...p, ...r, ...s);
  quad(b[3], b[2], b[1], b[0]); quad(a[0], a[1], a[2], a[3]);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(a[j], a[i], b[i], b[j]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
/** Tubo entre dos puntos del plano central, con desplazamiento lateral opcional. */
function tube(z0: number, y0: number, z1: number, y1: number, r = 0.022, x = 0) {
  const len = Math.hypot(z1 - z0, y1 - y0);
  return new THREE.CylinderGeometry(r, r, len, 5).rotateX(Math.atan2(z1 - z0, y1 - y0)).translate(x, (y0 + y1) / 2, (z0 + z1) / 2);
}
function tone(g: THREE.BufferGeometry, hex: number) {
  const flat = g.index ? g.toNonIndexed() : g, c = new THREE.Color(hex), n = flat.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  flat.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return flat;
}

/** Medidas y volúmenes principales de un turismo o una furgoneta. */
function shell(kind: string) {
  const s = SPECS[kind], L = s.length / 2, W = s.width;
  const van = kind === "furgoneta", sport = kind === "deportivo", hatch = kind === "utilitario";
  const sill = 0.24, belt = van ? 1.0 : sport ? 0.68 : 0.82, top = van ? 2.0 : sport ? 1.18 : 1.42;
  const front = van ? -L + 0.5 : hatch ? -L + 0.85 : -L + 1.25, rear = van || hatch ? L - 0.08 : L - 0.75;
  const rf = front + (van ? 0.45 : 0.62), rr = rear - (van ? 0.05 : hatch ? 0.35 : 0.5), rw = W - (van ? 0.2 : 0.42);
  const nose = belt - (sport ? 0.14 : 0.08);
  const at = (t: number, inset: number) => [W - 0.08 + (rw - W + 0.08) * t + inset, front + (rf - front) * t, rear + (rr - rear) * t, belt + (top - belt) * t];
  const paint = [
    frustum([W - 0.06, -L + 0.04, L - 0.04, sill], [W, -L, L, 0.52]),
    frustum([W, -L, L, 0.52], [W - 0.08, -L + 0.1, L - 0.06, nose]),
    frustum([W - 0.1, -L + 0.3, L - 0.1, nose - 0.01], [W - 0.12, front - 0.05, rear + 0.02, belt]),
    frustum(at(0.86, 0.01), at(1, 0)),
  ];
  return { van, sport, W, L, belt, top, front, rear, rw, nose, at, paint };
}

/** Coche de relleno: los mismos volúmenes en una sola malla de unos 90 triángulos. La chapa es blanca y se tiñe por instancia. */
export function parkedGeometry(kind: string) {
  const { W, L, nose, at, paint } = shell(kind), s = SPECS[kind], face = (w: number, h: number, x: number, y: number, z: number, hex: number) => tone(new THREE.PlaneGeometry(w, h).rotateY(z < 0 ? Math.PI : 0).translate(x, y, z), hex);
  const parts = [...paint.map((g) => tone(g, 0xffffff)), tone(frustum(at(0, -0.02), at(0.88, -0.02)), 0x2a363e)];
  for (const x of [-1, 1]) {
    parts.push(face(0.32, 0.14, x * (W / 2 - 0.24), nose - 0.13, -L - 0.01, 0xfff3cf), face(0.28, 0.15, x * (W / 2 - 0.2), nose - 0.13, L + 0.01, 0xb81c14));
    for (const z of [-s.axle, s.axle]) parts.push(tone(new THREE.CircleGeometry(s.wheel + 0.03, 8).rotateY((x * Math.PI) / 2).translate(x * (W / 2 + 0.02), s.wheel, z), 0x1b1b1b));
  }
  return merge(parts);
}

/** Devuelve la chapa (se tiñe por vehículo) y el resto de piezas (color propio). */
export function vehicleGeometry(kind: string): { paint: THREE.BufferGeometry; bent?: THREE.BufferGeometry; trim: THREE.BufferGeometry } {
  const s = SPECS[kind];
  if (s.pedal) {
    const f = -s.axle, r = s.axle, w = s.wheel;
    return {
      paint: merge([tube(-0.36, 0.82, 0.02, 0.3), tube(-0.38, 0.9, 0.2, 0.86), tube(0.02, 0.3, 0.22, 0.92), ...[-0.05, 0.05].flatMap((x) => [tube(0.02, 0.3, r, w, 0.014, x), tube(0.2, 0.84, r, w, 0.014, x), tube(f, w, -0.4, 0.86, 0.018, x)])]),
      trim: merge([tone(box(0.16, 0.05, 0.26, 0, 0.95, 0.25), 0x1b1b1b), tone(tube(-0.38, 0.86, -0.43, 1.05), 0x888888), tone(box(0.54, 0.035, 0.035, 0, 1.05, -0.44), 0x222222), tone(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 10).rotateZ(Math.PI / 2).translate(0.07, 0.3, 0.02), 0x777777), tone(box(0.09, 0.02, 0.09, 0.12, 0.16, 0.02), 0x222222), tone(box(0.09, 0.02, 0.09, -0.12, 0.44, 0.02), 0x222222), tone(box(0.05, 0.05, 0.03, 0, 0.78, 0.29), 0xc02018)]),
    };
  }
  if (s.bike) {
    const big = kind === "moto";
    return {
      paint: merge([frustum([0.2, -0.35, 0.2, 0.55], [0.3, -0.3, 0.15, 0.86]), box(0.22, 0.14, 0.4, 0, 0.72, 0.62), box(0.14, 0.05, 0.5, 0, s.wheel * 2 + 0.06, -s.axle), ...(big ? [frustum([0.34, -0.72, -0.35, 0.75], [0.2, -0.55, -0.35, 1.08])] : [box(0.36, 0.5, 0.05, 0, 0.62, -0.42)])]),
      trim: merge([tone(box(0.24, 0.1, 0.75, 0, 0.8, 0.35), 0x191919), tone(box(0.22, 0.3, 0.5, 0, 0.42, 0), 0x55585a), tone(box(0.62, 0.04, 0.05, 0, 1.02, -0.45), 0x222222), tone(new THREE.CylinderGeometry(0.035, 0.035, 0.85, 5).rotateX(0.42).translate(0, 0.62, -s.axle + 0.17), 0x999999), tone(box(0.18, 0.16, 0.08, 0, 0.9, big ? -0.74 : -0.62), 0xfff2c4), tone(box(0.12, 0.08, 0.04, 0, 0.72, 0.84), 0xc02018), tone(new THREE.CylinderGeometry(0.05, 0.06, 0.6, 6).rotateX(Math.PI / 2).translate(0.17, 0.34, 0.5), 0x8c8c8c)]),
    };
  }
  const { van, sport, W, L, belt, top, front, rear, rw, nose, at, paint } = shell(kind);
  // montantes y paneles de la carrocería cerrada
  for (const t of van ? [0.42] : [0.52]) {
    const z = front + (rear - front) * t;
    for (const x of [-1, 1]) paint.push(box(0.05, (top - belt) * 0.94, van ? 2.2 : 0.09, x * (W + rw) / 4 - x * 0.015, (belt + top) / 2, van ? z + 0.75 : z).applyMatrix4(new THREE.Matrix4()));
  }
  if (sport) paint.push(box(W - 0.25, 0.05, 0.28, 0, belt + 0.22, L - 0.2));
  const trim = [
    tone(frustum(at(0, -0.02), at(0.88, -0.02)), 0x1f2b33),
    tone(box(W + 0.02, 0.16, 0.12, 0, 0.36, -L), 0x2b2b2b), tone(box(W + 0.02, 0.16, 0.12, 0, 0.36, L), 0x2b2b2b),
    tone(box(0.5, 0.11, 0.03, 0, 0.4, L + 0.07), 0xf1f1ea), tone(box(0.5, 0.11, 0.03, 0, 0.4, -L - 0.07), 0xf1f1ea),
    tone(box(W * 0.5, 0.12, 0.04, 0, nose - 0.13, -L + 0.03), 0x151515),
  ];
  for (const x of [-1, 1]) {
    trim.push(tone(box(0.32, 0.14, 0.06, x * (W / 2 - 0.24), nose - 0.13, -L + 0.03), 0xfff3cf));
    trim.push(tone(box(0.28, 0.15, 0.05, x * (W / 2 - 0.2), nose - 0.13, L - 0.03), 0xb81c14));
    trim.push(tone(box(0.14, 0.1, 0.08, x * (W / 2 + 0.05), belt + 0.06, front + 0.3), 0x222222));
    for (const z of [-s.axle, s.axle]) trim.push(tone(new THREE.CylinderGeometry(s.wheel + 0.07, s.wheel + 0.07, 0.06, 10).rotateZ(Math.PI / 2).translate(x * (W / 2 - 0.02), s.wheel, z), 0x141414));
  }
  // la chapa subdividida, para los que están abollados
  const body = merge(paint);
  return { paint: body, bent: new TessellateModifier(0.75, 3).modify(body.clone()), trim: merge(trim) };
}

export function wheelGeometry() {
  return merge([tone(new THREE.CylinderGeometry(1, 1, 1, 12).rotateZ(Math.PI / 2), 0x1b1b1b), tone(new THREE.CylinderGeometry(0.6, 0.6, 1.06, 6).rotateZ(Math.PI / 2), 0xb9bcbd)]);
}

/** Rueda de bicicleta: aro fino y radios, con el mismo tamaño unidad que wheelGeometry. */
export function spokedWheelGeometry() {
  const spokes = Array.from({ length: 5 }, (_, i) => tone(new THREE.BoxGeometry(0.12, 1.86, 0.03).rotateX((i * Math.PI) / 5), 0xaab0b3));
  return merge([tone(new THREE.TorusGeometry(0.94, 0.07, 5, 18).rotateY(Math.PI / 2).scale(4, 1, 1), 0x1b1b1b), tone(new THREE.CylinderGeometry(0.1, 0.1, 0.8, 6).rotateZ(Math.PI / 2), 0x888888), ...spokes]);
}
