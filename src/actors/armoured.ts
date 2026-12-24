import * as THREE from "three";
import { lerp } from "../core/math";
import { length, write } from "./livery";
import { type Finish, Shape, type V3 } from "./shape";
import { SPECS } from "./specs";

const PAINT: Finish = [0xffffff, 1, 0.8], INK: Finish = [0x16171a, 0, 0.3], PLASTIC: Finish = [0x25272a, 0, 0.12], BLACK: Finish = [0x0d0e10, 0, 0], RUBBER: Finish = [0x17181a, 0, 0], METAL: Finish = [0x8d9193, 0, 0.5], STEP: Finish = [0xb4b8ba, 0, 0.6];
const LAMP: Finish = [0xf6f3e4, 0, 1], RED: Finish = [0xb5160f, 0, 0.8], AMBER: Finish = [0xe07b14, 0, 0.7], PLATE: Finish = [0xf4f4ee, 0, 0], GLASS: Finish = [0x1f2a30, 0, 1], INSIDE: Finish = [0x4c4f52, 0, 0], NOTES: Finish = [0x6f9a62, 0, 0.1];
/** Alto del costado en cada punto, de delante a atrás: capó corto, parabrisas tendido y caja. */
const LINE: [number, number][] = [[-3, 1.02], [-2.86, 1.18], [-2.08, 1.36], [-1.5, 2.36], [-1.38, 2.5], [3, 2.5]];
const SILL = 0.5, ROOF = 2.62;
const at = (z: number) => { for (let i = 1; i < LINE.length; i++) if (z <= LINE[i][0]) { const [a, b] = [LINE[i - 1], LINE[i]]; return lerp(a[1], b[1], (z - a[0]) / (b[0] - a[0])); } return 2.5; };

/** Furgón blindado «Tunsagur»: chapa plana, aristas y ventanillas mínimas. Con `open`, la caja se ve por dentro. */
export function armoured(fine: boolean, open: boolean): { body: THREE.BufferGeometry; glass: THREE.BufferGeometry | null } {
  const { width, wheel, axle } = SPECS.blindado, s = new Shape(), g = new Shape(), W = width / 2, L = 3, R = wheel + 0.1, core: V3 = [0, 1.2, 0];
  /** El morro es más estrecho que la caja. */
  const half = (z: number) => (z < -2.86 ? lerp(W - 0.26, W - 0.12, (z + 3) / 0.14) : z < -1.5 ? lerp(W - 0.12, W, (z + 2.86) / 1.36) : W);
  /** Cara plana: cada una con su normal, para que las aristas se marquen. */
  const flat = (a: V3, b: V3, c: V3, d: V3, f: Finish, into = s, from = core) => into.grid([[a, b], [d, c]], f, from);
  const both = (draw: () => void) => { const n = s.size, m = g.size; draw(); s.mirror(n); g.mirror(m); };

  both(() => {
    const cols: [number, number][] = LINE.map(([z]) => [z, SILL]);
    for (const a of [-axle, axle]) {
      for (let i = cols.length - 1; i >= 0; i--) if (Math.abs(cols[i][0] - a) <= R + 0.02) cols.splice(i, 1);
      const n = fine ? 8 : 3;
      cols.push([a - R - 0.004, SILL], [a + R + 0.004, SILL]);
      for (let k = 0; k <= n; k++) cols.push([a - R * Math.cos((k * Math.PI) / n), Math.max(SILL, wheel + R * Math.sin((k * Math.PI) / n))]);
    }
    cols.sort((p, q) => p[0] - q[0]);
    for (let i = 1; i < cols.length; i++) {
      const [[z0, y0], [z1, y1]] = [cols[i - 1], cols[i]], x0 = half(z0), x1 = half(z1);
      flat([x0, y0, z0], [x0, at(z0), z0], [x1, at(z1), z1], [x1, y1, z1], PAINT);
    }
    // aristas biseladas del techo y del capó
    flat([W, 2.5, -1.38], [W - 0.16, ROOF, -1.3], [W - 0.16, ROOF, L], [W, 2.5, L], PAINT);
    flat([0, ROOF, -1.3], [W - 0.16, ROOF, -1.3], [W - 0.16, ROOF, L], [0, ROOF, L], PAINT);
    flat([0, 2.5, -1.38], [W, 2.5, -1.38], [W - 0.16, ROOF, -1.3], [0, ROOF, -1.3], PAINT);
    for (let i = 1; i < LINE.length - 1; i++) { const [[z0, y0], [z1, y1]] = [LINE[i - 1], LINE[i]]; flat([0, y0 + 0.03, z0], [half(z0), y0, z0], [half(z1), y1, z1], [0, y1 + 0.03, z1], PAINT); }
    // frontal: parrilla negra, faros, intermitente y paragolpes
    flat([0, SILL, -L], [half(-L), SILL, -L], [half(-L), 1.02, -L], [0, 1.05, -L], PAINT);
    s.box(0.36, 0.16, 0.05, 0.78, 0.88, -2.97, LAMP); s.box(0.1, 0.12, 0.06, 0.79, 0.7, -2.96, AMBER);
    s.box(0.54, 0.24, 0.03, 0.27, 0.84, -3.01, BLACK); s.box(1, 0.22, 0.3, 0.5, 0.5, -3, PLASTIC); s.box(0.12, 0.22, 0.6, 0.93, 0.5, -2.75, PLASTIC);
    // parabrisas partido y ventanillas pequeñas, blindadas
    const pane = (z0: number, z1: number, y0: number, y1: number, slant = 0) => {
      flat([W + 0.012, y0, z0], [W + 0.012, y1, z0 + slant], [W + 0.012, y1, z1], [W + 0.012, y0, z1], GLASS);
      if (fine) { flat([W + 0.022, y0 + 0.02, z0 + 0.02], [W + 0.022, y1 - 0.02, z0 + slant + 0.02], [W + 0.022, y1 - 0.02, z1 - 0.02], [W + 0.022, y0 + 0.02, z1 - 0.02], GLASS, g); }
    };
    const shield = (lift: number, m: number, into: Shape) => { const p = (k: number, x: number): V3 => { const z = lerp(-2.08, -1.5, k); return [x, lerp(1.39, 2.4, k) + lift, z - lift]; }; flat(p(0.07 + m, 0.04 + m), p(0.07 + m, 0.93 - m), p(0.93 - m, 0.97 - m), p(0.93 - m, 0.04 + m), GLASS, into); };
    shield(0.012, 0, s); if (fine) shield(0.022, 0.015, g);
    pane(-1.38, -0.72, 1.55, 2.2, 0); pane(-0.3, 0.02, 1.72, 2.06);
    s.box(0.2, 0.36, 0.1, W + 0.16, 1.62, -1.55, PLASTIC);
    // bajos, peldaños y pasos de rueda
    s.box(0.08, 0.14, 2.3, W - 0.05, SILL - 0.05, 0, PLASTIC); s.box(0.1, 0.05, 0.5, W, 0.44, -0.98, STEP);
    for (const a of [-axle, axle]) {
      s.add(new THREE.CircleGeometry(R, 12, 0, Math.PI).rotateY(Math.PI / 2).translate(half(a) - 0.42, wheel, a), BLACK);
      const arc = Array.from({ length: 9 }, (_, k): [number, number] => [a - R * Math.cos((k * Math.PI) / 8), Math.max(SILL, wheel + R * Math.sin((k * Math.PI) / 8))]);
      s.grid(arc.map(([z, y]) => [half(z), half(a) - 0.43].map((x): V3 => [x, y, z])), BLACK, [half(a) - 0.2, wheel, a], true);
      if (!fine) { s.disc(wheel + 0.02, half(a) + 0.01, wheel, a, RUBBER, "x", 1, 10); s.disc(wheel * 0.58, half(a) + 0.02, wheel, a, METAL, "x", 1, 6); }
    }
    s.box(0.16, 0.34, 0.03, W - 0.14, 0.95, L + 0.01, RED); s.box(0.16, 0.1, 0.035, W - 0.14, 1.2, L + 0.01, AMBER); s.box(W, 0.18, 0.24, W / 2, 0.5, L + 0.02, PLASTIC);
    if (!fine) return;
    // juntas de las puertas, bisagras, tiradores y rejilla
    for (const [z, y0, y1] of [[-1.44, 0.6, 2.42], [-0.62, 0.6, 2.42], [-0.42, 0.62, 2.18], [0.22, 0.62, 2.18]]) s.box(0.012, y1 - y0, 0.018, W + 0.004, (y0 + y1) / 2, z, INK);
    for (const z of [-1.03, -0.1]) s.box(0.012, 0.018, z < -0.5 ? 0.82 : 0.64, W + 0.004, z < -0.5 ? 2.42 : 2.18, z, INK);
    for (const z of [-0.72, 0.12]) s.box(0.05, 0.05, 0.16, W + 0.02, 1.32, z, METAL);
    for (const z of [-0.95, 0.5]) { s.box(0.02, 0.2, 0.3, W + 0.008, 0.72, z, STEP); for (let k = 0; k < 3; k++) s.box(0.024, 0.02, 0.26, W + 0.01, 0.66 + k * 0.06, z, PLASTIC); }
    s.disc(0.045, W + 0.008, 1.42, 0.32, METAL, "x", 1);
    for (let k = 0; k < 3; k++) s.box(0.5, 0.018, 0.02, 0.27, 0.77 + k * 0.07, -3.03, PLASTIC);
    s.tube([W - 0.3, ROOF, 2.7], [W - 0.3, ROOF + 0.1, 2.7], 0.06, AMBER, 8);
  });
  s.box(0.52, 0.12, 0.02, 0, 0.56, -3.16, PLATE); s.box(0.52, 0.12, 0.02, 0, 0.68, L + 0.03, PLATE); s.box(0.9, 0.12, 0.6, 0, ROOF + 0.05, 0.4, PAINT);

  // trasera: marco, y las dos hojas cerradas o abiertas de par en par
  const D = 0.86, low = 0.78, high = 2.36;
  both(() => { for (const [x0, x1, y0, y1] of [[D, W, SILL, 2.5], [0, D, SILL, low], [0, D, high, ROOF]]) flat([x0, y0, L], [x1, y0, L], [x1 === W && y1 === 2.5 ? W : x1, y1, L], [x0, y1, L], PAINT); flat([D, 2.5, L], [W, 2.5, L], [W - 0.16, ROOF, L], [D, ROOF, L], PAINT); });
  if (open) {
    const z0 = 0.5, hub: V3 = [0, 1.5, 1.8], X = D, scorch: Finish = [0x2a2724, 0, 0];
    for (const [a, b, c, d] of [[[-X, low, z0], [X, low, z0], [X, low, L], [-X, low, L]], [[-X, high, z0], [X, high, z0], [X, high, L], [-X, high, L]], [[-X, low, z0], [-X, high, z0], [-X, high, L], [-X, low, L]], [[X, low, z0], [X, high, z0], [X, high, L], [X, low, L]], [[-X, low, z0], [X, low, z0], [X, high, z0], [-X, high, z0]]] as V3[][]) s.grid([[a, b], [d, c]], INSIDE, hub, true);
    both(() => {
      // la hoja, vencida hacia fuera y chamuscada
      s.box(0.09, high - low, D, W - 0.02, (low + high) / 2 - 0.05, L + D / 2 - 0.02, PAINT, 0.07); s.box(0.02, high - low - 0.2, D - 0.16, W - 0.08, (low + high) / 2 - 0.05, L + D / 2, scorch, 0.07);
      s.box(0.34, 0.04, 2.2, X - 0.18, 1.5, 1.7, METAL); for (const [z, y] of [[0.8, 1.52], [1.35, 1.52], [2, 1.52], [1.1, 0.8], [1.8, 0.8]]) s.box(0.26, 0.14, 0.36, X - 0.2, y + 0.07, z, NOTES);
    });
  } else both(() => {
    flat([0, low, L + 0.012], [D, low, L + 0.012], [D, high, L + 0.012], [0, high, L + 0.012], PAINT);
    s.box(0.24, 0.2, 0.02, 0.43, 1.92, L + 0.02, GLASS);
    if (!fine) return;
    s.box(0.012, high - low, 0.02, 0.006, (low + high) / 2, L + 0.02, INK); s.box(0.014, high - low, 0.02, D, (low + high) / 2, L + 0.016, INK);
    for (const y of [low, high]) s.box(D, 0.014, 0.02, D / 2, y, L + 0.016, INK);
    s.tube([0.1, 0.9, L + 0.05], [0.1, 2.2, L + 0.05], 0.018, METAL, 5); for (const y of [1.05, 1.6, 2.15]) s.box(0.07, 0.12, 0.07, D + 0.02, y, L + 0.03, METAL);
  });

  // rótulos: en cada costado se lee de izquierda a derecha
  const NAME = "TUNSAGUR", size = 0.36, wide = 1.04, run = length(NAME, size, wide);
  for (const side of [-1, 1]) {
    const on = (z: number, y: number, k = 0): V3 => [side * (W + 0.01 + k * 0.004), y, z], put = (z0: number, w: number, y: number) => (u: number, v: number) => on(side > 0 ? z0 + w - u : z0 + u, y + v);
    if (!fine) { flat(on(0.3, 1.2), on(0.3, 1.46), on(2.85, 1.46), on(2.85, 1.2), INK); s.disc(0.27, side * (W + 0.01), 1.94, 1.6, INK, "x", side, 8); continue; }
    write(s, NAME, size, wide, INK, core, put(0.38, run, 1.12), 0.25);
    write(s, "05 005", 0.13, 1, INK, core, put(-0.38, length("05 005", 0.13, 1), 2.28), 0.2);
    tuna(s, (u, v, k) => on(1.62 - side * u, 1.95 + v, k), 0.32);
  }
  if (fine) {
    const w = length(NAME, 0.3, 1.1), top = (x: number, z: number): V3 => [x, ROOF + 0.008, z];
    write(s, NAME, 0.3, 1.1, INK, core, (u, v) => top(0.15 - v, 1.9 + w / 2 - u), 0.24);
    // sobre el capó, el emblema se ve desde delante
    tuna(s, (u, v, k) => [-u, 1.275 + v * 0.225 + 0.035 + k * 0.003, -2.47 + v], 0.21);
  }
  return { body: s.build(), glass: fine ? g.build() : null };
}

/** El emblema: un atún dentro de un aro, con meridianos de globo terráqueo. */
function tuna(s: Shape, put: (u: number, v: number, k: number) => V3, r: number) {
  const from: V3 = [0, 1, 0], N = 20, ring = (r0: number, r1: number, squash = 1) => s.grid(Array.from({ length: N + 1 }, (_, i) => { const a = (i * 2 * Math.PI) / N, c = Math.cos(a), t = Math.sin(a); return [put(c * r0 * squash, t * r0, 0), put(c * r1 * squash + (squash < 1 ? c * r * 0.03 : 0), t * r1, 0)]; }), INK, from);
  ring(r * 0.9, r); ring(r * 0.92, r * 0.95, 0.5);
  const fish = (pts: [number, number, number][]) => s.grid(pts.map(([u, a, b]) => [put(u * r, a * r, 1), put(u * r, b * r, 1)]), INK, from);
  fish([[-0.78, -0.03, 0.03], [-0.6, -0.17, 0.17], [-0.3, -0.27, 0.27], [0, -0.26, 0.26], [0.3, -0.16, 0.16], [0.56, -0.04, 0.04], [0.8, -0.3, 0.3]]);
  fish([[-0.12, 0.2, 0.22], [0.06, 0.2, 0.48], [0.14, 0.18, 0.26]]); fish([[0, -0.24, -0.2], [0.16, -0.44, -0.2], [0.24, -0.24, -0.16]]);
  s.grid(Array.from({ length: 7 }, (_, i) => { const a = (i * Math.PI) / 3; return [put(-0.56 * r, 0.05 * r, 2), put((-0.56 + Math.cos(a) * 0.045) * r, (0.05 + Math.sin(a) * 0.045) * r, 2)]; }), [0xf6c500, 0, 0.4], from);
}
