import * as THREE from "three";
import { type Finish, Shape, type V3 } from "./shape";
import { length, write } from "./livery";
import { DELIVERY, SPECS } from "./specs";

const PAINT: Finish = [0xffffff, 1, 1], BLACK: Finish = [0x17181a, 0, 0.1], SEAT: Finish = [0x211d1b, 0, 0.05], STEEL: Finish = [0x9a9ea0, 0, 0.7], ENGINE: Finish = [0x5c6063, 0, 0.4], CHROME: Finish = [0xc9cdcf, 0, 1], LAMP: Finish = [0xf6f3e4, 0, 1], RED: Finish = [0xb5160f, 0, 0.8], AMBER: Finish = [0xe07b14, 0, 0.7], PLATE: Finish = [0xf4f4ee, 0, 0], SMOKED: Finish = [0x2a3a44, 0, 1];

/** Pieza alargada: secciones elípticas [z, y, medio ancho, medio alto] unidas con suavidad. */
function hull(s: Shape, sections: number[][], f: Finish) {
  const RING = s.coarse ? 5 : 10;
  const mid = sections[sections.length >> 1], rows = sections.map(([z, y, w, h]) => Array.from({ length: RING + 1 }, (_, i): V3 => { const a = (i / RING) * 2 * Math.PI; return [Math.sin(a) * w, y + Math.cos(a) * h, z]; }));
  s.grid(rows, f, [0, mid[1], mid[0]]);
}
/** Guardabarros: arco sobre la rueda entre dos ángulos, en radianes desde delante. */
function guard(s: Shape, z: number, r: number, w: number, a0: number, a1: number, f: Finish) {
  const n = 7;
  s.grid(Array.from({ length: n }, (_, i) => { const a = a0 + ((a1 - a0) * i) / (n - 1); return [[-w, 0.03], [-w * 0.6, 0], [w * 0.6, 0], [w, 0.03]].map(([x, d]): V3 => [x, r + Math.sin(a) * (r * 1.14 - d), z - Math.cos(a) * (r * 1.14 - d)]); }), f, [0, r, z]);
}
function mirrored(s: Shape, build: () => void) { const n = s.size; build(); s.mirror(n); }

/** Moto deportiva, escúter, ciclomotor, bicicleta o patinete, en versión de cerca o de lejos. */
export function bikeModel(kind: string, fine: boolean) {
  const s = new Shape(!fine), { axle, wheel: r, tyre = 0.1 } = SPECS[kind], f = -axle;
  // de lejos las ruedas van incluidas y no giran
  if (!fine) for (const z of [-axle, axle]) s.add(new THREE.TorusGeometry(r - tyre / 2, tyre / 2, 3, 10).rotateY(Math.PI / 2).translate(0, r, z), BLACK);
  if (kind === "bicicleta") {
    const T = 0.02;
    s.tube([0, 0.82, -0.36], [0, 0.3, 0.02], T, PAINT, 8); s.tube([0, 0.9, -0.38], [0, 0.86, 0.2], T, PAINT, 8); s.tube([0, 0.3, 0.02], [0, 0.93, 0.22], T, PAINT, 8);
    mirrored(s, () => { s.tube([0.05, 0.3, 0.02], [0.055, r, axle], 0.012, PAINT); s.tube([0.02, 0.84, 0.2], [0.055, r, axle], 0.012, PAINT); s.tube([0.045, 0.7, -0.415], [0.05, r, f], 0.016, PAINT); });
    s.tube([0, 0.7, -0.415], [0, 1.0, -0.4], 0.024, STEEL, 8); s.tube([0, 1.0, -0.4], [0, 1.05, -0.47], 0.018, STEEL);
    s.tube([-0.27, 1.05, -0.46], [0.27, 1.05, -0.46], 0.013, STEEL); mirrored(s, () => { s.tube([0.17, 1.05, -0.46], [0.29, 1.05, -0.45], 0.019, BLACK); s.tube([0.16, 1.03, -0.5], [0.24, 1.02, -0.52], 0.007, STEEL, 4); });
    hull(s, [[0.1, 0.95, 0.02, 0.012], [0.18, 0.955, 0.035, 0.022], [0.3, 0.96, 0.075, 0.03], [0.36, 0.965, 0.06, 0.02]], SEAT); s.tube([0, 0.9, 0.21], [0, 0.95, 0.24], 0.014, STEEL);
    s.add(new THREE.TorusGeometry(0.085, 0.01, 4, 16).rotateY(Math.PI / 2).translate(0.06, 0.3, 0.02), STEEL); s.tube([0.06, 0.385, 0.02], [0.06, r + 0.035, axle], 0.006, BLACK, 4); s.tube([0.06, 0.215, 0.02], [0.06, r - 0.035, axle], 0.006, BLACK, 4);
    s.box(0.018, 0.17, 0.025, 0.085, 0.23, 0.02, STEEL); s.box(0.018, 0.17, 0.025, -0.085, 0.37, 0.02, STEEL); s.box(0.09, 0.02, 0.08, 0.14, 0.15, 0.02, BLACK); s.box(0.09, 0.02, 0.08, -0.14, 0.45, 0.02, BLACK);
    guard(s, axle, r, 0.03, 1.1, 2.7, BLACK); s.box(0.05, 0.05, 0.03, 0, 0.8, 0.27, RED); s.box(0.06, 0.06, 0.05, 0, 0.98, -0.51, LAMP);
    // portabultos
    mirrored(s, () => { s.tube([0.05, 0.75, 0.3], [0.05, 0.75, 0.75], 0.007, STEEL, 4); s.tube([0.05, 0.75, 0.7], [0.055, r, axle], 0.007, STEEL, 4); });
    return s.build();
  }
  if (kind === "patinete") {
    hull(s, [[-0.3, 0.15, 0.05, 0.03], [-0.24, 0.15, 0.085, 0.035], [0.3, 0.15, 0.085, 0.035], [0.36, 0.15, 0.04, 0.03]], PAINT); s.box(0.15, 0.008, 0.5, 0, 0.187, 0.03, BLACK);
    s.tube([0, 0.15, -0.28], [0, 0.26, f + 0.05], 0.032, PAINT, 8); s.tube([0, 0.2, f + 0.03], [0, 1.08, f + 0.17], 0.024, PAINT, 8); s.tube([-0.22, 1.08, f + 0.17], [0.22, 1.08, f + 0.17], 0.014, STEEL);
    mirrored(s, () => { s.tube([0.13, 1.08, f + 0.17], [0.23, 1.08, f + 0.17], 0.02, BLACK); s.box(0.018, 0.16, 0.05, 0.045, 0.17, f, PAINT); });
    s.box(0.08, 0.03, 0.09, 0, 1.1, f + 0.15, SMOKED, 0.4); s.box(0.05, 0.05, 0.03, 0, 0.98, f + 0.12, LAMP); guard(s, axle, r, 0.035, 1.2, 3, BLACK); s.box(0.05, 0.03, 0.02, 0, 0.25, axle + 0.08, RED);
    return s.build();
  }

  const load = DELIVERY[kind], scooter = kind === "escuter" || !!load, sport = kind === "moto", bar = scooter ? 1.02 : 1.0, head = f + (sport ? 0.34 : 0.26);
  // horquilla, manillar, espejos e intermitentes
  mirrored(s, () => {
    s.tube([scooter ? 0.07 : 0.095, r, f], [0.075, bar - 0.12, head], sport ? 0.03 : 0.02, STEEL, 8); s.box(0.03, 0.1, 0.05, 0.1, r + 0.06, f + 0.03, ENGINE);
    s.tube([0.05, bar - 0.05, head], [0.3, bar, head + 0.05], 0.015, STEEL); s.tube([0.2, bar - 0.02, head + 0.03], [0.32, bar, head + 0.06], 0.022, BLACK, 8); s.tube([0.17, bar - 0.01, head - 0.03], [0.27, bar, head - 0.03], 0.007, STEEL, 4);
    s.tube([0.2, bar, head + 0.02], [0.27, bar + 0.2, head - 0.02], 0.008, BLACK, 4); s.blob(0.065, 0.045, 0.02, 0.28, bar + 0.22, head - 0.02, BLACK); s.disc(0.045, 0.28, bar + 0.22, head + 0.005, CHROME, "z", 1);
    s.blob(0.03, 0.025, 0.03, sport ? 0.17 : 0.15, sport ? 0.86 : 0.82, head - 0.1, AMBER, 0, 6); s.blob(0.03, 0.025, 0.03, 0.13, 0.72, axle + 0.16, AMBER, 0, 6);
  });
  guard(s, f, r, sport ? 0.075 : 0.065, 0.7, 2.5, PAINT);
  s.box(0.17, 0.13, 0.015, 0, scooter ? 0.52 : 0.6, axle + (sport ? 0.27 : 0.22), PLATE, -0.25); s.box(0.12, 0.03, 0.018, 0, scooter ? 0.52 : 0.6, axle + (sport ? 0.275 : 0.225), BLACK, -0.25);
  if (scooter) {
    // escudo, plataforma y carenado trasero de una pieza
    s.grid([-0.2, -0.13, 0, 0.13, 0.2].map((x) => [[0.3, 0.1], [0.55, 0.02], [0.8, 0.03], [0.96, 0.1]].map(([y, z]): V3 => [x * (y > 0.9 ? 0.6 : 1), y, head - 0.05 + z - (0.2 - Math.abs(x)) * 0.35])), PAINT, [0, 0.6, head + 0.6]);
    s.grid([-0.2, 0, 0.2].map((x) => [[0.3, 0.12], [0.6, 0.04], [0.95, 0.12]].map(([y, z]): V3 => [x * (y > 0.9 ? 0.6 : 1), y, head - 0.04 + z])), BLACK, [0, 0.6, head - 0.8]);
    s.box(0.36, 0.06, 0.4, 0, 0.29, -0.06, PAINT); s.box(0.3, 0.012, 0.36, 0, 0.327, -0.06, BLACK);
    hull(s, [[0.1, 0.5, 0.12, 0.2], [0.18, 0.54, 0.18, 0.24], [0.5, 0.58, 0.2, 0.18], [0.8, 0.62, 0.13, 0.1], [0.9, 0.63, 0.05, 0.05]], PAINT);
    hull(s, [[0.08, 0.78, 0.08, 0.03], [0.16, 0.8, 0.13, 0.05], [0.45, 0.82, 0.15, 0.055], [0.8, 0.84, 0.12, 0.045], [0.86, 0.84, 0.06, 0.02]], SEAT);
    s.blob(0.13, 0.1, 0.1, 0, bar - 0.03, head - 0.03, PAINT); s.disc(0.085, 0, bar - 0.03, head - 0.135, CHROME, "z", -1, 14); s.disc(0.07, 0, bar - 0.03, head - 0.14, LAMP, "z", -1, 14);
    s.blob(0.07, 0.045, 0.03, 0, 0.66, 0.9, RED); s.blob(0.09, 0.09, 0.16, -0.12, 0.27, axle - 0.05, ENGINE); s.tube([0.15, 0.28, 0.35], [0.17, 0.32, axle + 0.2], 0.045, ENGINE, 8);
    if (load) {
      // cajón isotermo sobre el portabultos, rotulado por los lados y por detrás
      const BOX: Finish = [load.box, 0, 0.4], INK: Finish = [load.ink, 0, 0.3], y0 = 0.93, high = 0.46, z0 = 0.56, z1 = 1.06, w = 0.25, mid = (z0 + z1) / 2, from: V3 = [0, y0 + high / 2, mid];
      s.box(0.34, 0.04, 0.42, 0, y0 - 0.03, mid - 0.02, BLACK); s.box(w * 2, high, z1 - z0, 0, y0 + high / 2, mid, BOX); s.box(w * 2 + 0.02, 0.05, z1 - z0 + 0.02, 0, y0 + high, mid, INK);
      const size = 0.105, line = (wide: number, room: number, put: (u: number, v: number) => V3) => { if (s.coarse) return; const k = room / length(load.text, size, 1); write(s, load.text, size, k, INK, from, (u, v) => put(u - wide, v)); };
      for (const side of [-1, 1]) line(0.21, 0.42, (u, v) => [side * (w + 0.006), y0 + 0.17 + v, mid - side * u]);
      line(0.21, 0.42, (u, v) => [u, y0 + 0.17 + v, z1 + 0.006]);
      return s.build();
    }
    s.tube([-0.12, 0.98, 0.95], [0.12, 0.98, 0.95], 0.01, CHROME); mirrored(s, () => s.tube([0.12, 0.98, 0.95], [0.1, 0.8, 0.8], 0.01, CHROME));
    return s.build();
  }
  // chasis y motor
  mirrored(s, () => { s.tube([0.05, 0.82, head + 0.05], [0.11, 0.42, 0.25], sport ? 0.03 : 0.02, ENGINE); s.tube([0.08, 0.36, 0.2], [0.09, r, axle], sport ? 0.032 : 0.022, ENGINE); s.tube([0.07, 0.42, axle - 0.02], [0.09, 0.72, axle - 0.12], 0.024, sport ? RED : CHROME, 8); s.tube([0.1, 0.32, 0.12], [0.19, 0.32, 0.12], 0.015, BLACK, 5); });
  if (sport) {
    s.box(0.3, 0.26, 0.36, 0, 0.42, -0.02, ENGINE, 0, 0.9); for (let k = 0; k < 5; k++) s.box(0.28, 0.014, 0.24, 0, 0.55 + k * 0.03, -0.12, STEEL, -0.35);
    mirrored(s, () => { s.disc(0.085, 0.155, 0.42, 0.05, STEEL, "x", 1, 12);
      // carenado con hueco para el motor
      s.grid([[0.62, 0.13], [0.8, 0.2], [0.92, 0.17]].map(([y, x]) => [head - 0.32, head - 0.12, head + 0.16, 0.0].map((z, i): V3 => [x * [0.45, 0.95, 1, 0.75][i], y - i * 0.012, z])), PAINT, [0, 0.75, 0]);
      s.grid([[0.34, 0.12], [0.62, 0.13]].map(([y, x]) => [head - 0.14, head + 0.1, 0.05].map((z, i): V3 => [x + i * 0.02, y, z + (0.62 - y) * 0.5])), PAINT, [0, 0.5, 0]); });
    hull(s, [[head - 0.36, 0.78, 0.05, 0.06], [head - 0.28, 0.84, 0.13, 0.1], [head - 0.12, 0.9, 0.16, 0.1], [head + 0.02, 0.92, 0.12, 0.06]], PAINT);
    s.grid([-0.12, -0.06, 0, 0.06, 0.12].map((x) => [[0.92, -0.24], [1.04, -0.13], [1.12, 0.0]].map(([y, z]): V3 => [x, y, head + z + Math.abs(x) * 0.7])), SMOKED, [0, 0.95, head + 0.5]);
    mirrored(s, () => s.grid([0.02, 0.07, 0.115].map((x) => [0.78, 0.84].map((y): V3 => [x, y + x * 0.25, head - 0.4 + x * 0.75])), LAMP, [0, 0.8, 0.2]));
    hull(s, [[-0.34, 0.86, 0.1, 0.07], [-0.24, 0.9, 0.16, 0.11], [0, 0.88, 0.15, 0.11], [0.14, 0.82, 0.09, 0.07]], PAINT);
    hull(s, [[0.08, 0.82, 0.09, 0.04], [0.2, 0.82, 0.13, 0.045], [0.38, 0.86, 0.12, 0.05], [0.66, 0.93, 0.1, 0.04], [0.74, 0.94, 0.05, 0.02]], SEAT);
    hull(s, [[0.1, 0.72, 0.09, 0.08], [0.4, 0.78, 0.13, 0.07], [0.75, 0.88, 0.09, 0.05], [0.92, 0.93, 0.03, 0.02]], PAINT); s.box(0.12, 0.04, 0.03, 0, 0.9, 0.9, RED);
    s.tube([0.12, 0.3, -0.1], [0.16, 0.32, 0.4], 0.025, STEEL, 8); s.tube([0.16, 0.32, 0.4], [0.2, 0.55, 0.88], 0.05, STEEL, 10); s.disc(0.03, 0.2, 0.55, 0.89, BLACK, "z", 1);
  } else {
    s.tube([0, 0.3, 0.05], [0, 0.46, -0.1], 0.075, ENGINE, 10); for (let k = 0; k < 4; k++) s.tube([0, 0.37 + k * 0.026, -0.02 - k * 0.022], [0, 0.382 + k * 0.026, -0.03 - k * 0.022], 0.1, STEEL, 10); s.blob(0.11, 0.1, 0.14, 0, 0.3, 0.1, ENGINE);
    hull(s, [[-0.36, 0.7, 0.05, 0.05], [-0.26, 0.74, 0.12, 0.09], [0, 0.74, 0.12, 0.09], [0.12, 0.7, 0.07, 0.06]], PAINT);
    mirrored(s, () => s.grid([0.02, 0.06].map((o) => [[0.05, 0.62], [0.35, 0.66], [0.5, 0.6]].map(([z, y]): V3 => [0.11, y - o * 2, z])), PAINT, [0, 0.6, 0.3]));
    hull(s, [[0.02, 0.78, 0.07, 0.03], [0.12, 0.8, 0.12, 0.045], [0.45, 0.82, 0.13, 0.05], [0.76, 0.83, 0.1, 0.035], [0.82, 0.83, 0.05, 0.02]], SEAT); guard(s, axle, r, 0.065, 0.9, 2.9, PAINT);
    s.blob(0.1, 0.1, 0.08, 0, 0.87, head - 0.08, BLACK); s.disc(0.088, 0, 0.87, head - 0.155, CHROME, "z", -1, 14); s.disc(0.074, 0, 0.87, head - 0.16, LAMP, "z", -1, 14); s.blob(0.05, 0.035, 0.03, 0, 0.7, axle + 0.24, RED);
    s.tube([0.1, 0.26, 0], [0.13, 0.28, 0.45], 0.02, CHROME, 8); s.tube([0.13, 0.28, 0.4], [0.15, 0.32, 0.86], 0.036, CHROME, 10);
  }
  return s.build();
}
