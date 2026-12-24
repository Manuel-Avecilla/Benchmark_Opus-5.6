import * as THREE from "three";

/** Medidas del cuerpo en metros, de pie y con los brazos caídos. */
export const HIP = 0.9, THIGH = 0.41, SHIN = 0.41, SOLE = 0.08, NECK = 1.47, UPPER_ARM = 0.28;
export const SHOULDER = [0.205, 1.38];
/** Cadera, pecho, cabeza y, por parejas izquierda-derecha: brazos, antebrazos, muslos, piernas y pies. */
export const BONES = 13;
const SKIN = 0, HAIR = 1, TOP = 2, LEGS = 3, SHOES = 4, EXTRA = 5, SLEEVE = 6, CALF = 7;
/** Prendas y complementos que cada persona lleva o no. */
export const enum Part { Cap = 1, Mane, Skirt, Backpack, Bag, Glasses, Beard }

/** Anillo de una extremidad: centro, semiejes, y huesos (primero, segundo y peso del segundo). */
interface Ring { x: number; y: number; z: number; rx: number; rz: number; a: number; b?: number; w?: number; /** Color propio de este anillo. */ c?: number }

/** Cuerpo de una sola malla: tubos de anillos cuyos extremos quedan metidos unos dentro de otros. */
export function bodyGeometry() {
  const pos: number[] = [], bone: number[] = [], idx: number[] = [], parts: number[] = [];
  /** Articulación de cada hueso en reposo. */
  const origin = (b: number): [number, number, number] => {
    const s = b % 2 ? -1 : 1; // 3, 5, 7… son los izquierdos
    if (b === 0) return [0, HIP, 0];
    if (b === 1) return [0, HIP + 0.12, 0];
    if (b === 2) return [0, NECK, 0];
    if (b <= 4) return [s * SHOULDER[0], SHOULDER[1], 0];
    if (b <= 6) return [s * SHOULDER[0], SHOULDER[1] - UPPER_ARM, 0];
    return [s * 0.095, b <= 8 ? HIP : b <= 10 ? HIP - THIGH : HIP - THIGH - SHIN, 0];
  };
  const tube = (rings: Ring[], color: number, sides = 8, square = 1, part = 0) => {
    const base = pos.length / 3, n = rings.length;
    const add = (r: Ring, x: number, z: number) => { pos.push(x, r.y, z); bone.push(r.a, r.b ?? r.a, r.w ?? 0, r.c ?? color); parts.push(part); };
    for (const r of rings) for (let i = 0; i < sides; i++) {
      const t = ((i + 0.5) / sides) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
      add(r, r.x + r.rx * Math.sign(c) * Math.abs(c) ** square, r.z + r.rz * Math.sign(s) * Math.abs(s) ** square);
    }
    for (let k = 0; k < n - 1; k++) for (let i = 0; i < sides; i++) { const j = (i + 1) % sides, u = base + k * sides, v = u + sides; idx.push(u + i, u + j, v + j, u + i, v + j, v + i); }
    // tapas; los anillos van de arriba abajo
    for (const [r, k, flip] of [[rings[0], 0, true], [rings[n - 1], n - 1, false]] as const) {
      const m = pos.length / 3, u = base + k * sides;
      add(r, r.x, r.z);
      for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; idx.push(...(flip ? [m, u + j, u + i] : [m, u + i, u + j])); }
    }
  };
  tube([
    { x: 0, y: 1.475, z: 0.005, rx: 0.07, rz: 0.065, a: 1 }, { x: 0, y: 1.445, z: 0.005, rx: 0.135, rz: 0.085, a: 1 }, { x: 0, y: 1.4, z: 0.005, rx: 0.2, rz: 0.11, a: 1 },
    { x: 0, y: 1.28, z: -0.005, rx: 0.205, rz: 0.13, a: 1 }, { x: 0, y: 1.12, z: 0, rx: 0.175, rz: 0.115, a: 0, b: 1, w: 0.8 }, { x: 0, y: 1.0, z: 0, rx: 0.17, rz: 0.115, a: 0, b: 1, w: 0.3 },
    { x: 0, y: 0.92, z: 0.005, rx: 0.182, rz: 0.125, a: 0 },
  ], TOP, 10, 0.85);
  tube([{ x: 0, y: 0.95, z: 0.005, rx: 0.168, rz: 0.112, a: 0 }, { x: 0, y: 0.86, z: 0.01, rx: 0.18, rz: 0.122, a: 0 }, { x: 0, y: 0.79, z: 0.005, rx: 0.12, rz: 0.09, a: 0 }], LEGS, 10, 0.85);
  // cuello, cabeza, nariz, orejas, ojos y pelo
  tube([{ x: 0, y: 1.56, z: 0, rx: 0.055, rz: 0.058, a: 2 }, { x: 0, y: 1.5, z: 0.002, rx: 0.056, rz: 0.058, a: 2 }, { x: 0, y: 1.44, z: 0.005, rx: 0.066, rz: 0.066, a: 1 }], SKIN);
  tube([
    { x: 0, y: 1.755, z: 0.005, rx: 0.04, rz: 0.05, a: 2 }, { x: 0, y: 1.735, z: 0.003, rx: 0.075, rz: 0.09, a: 2 }, { x: 0, y: 1.67, z: 0, rx: 0.092, rz: 0.11, a: 2 },
    { x: 0, y: 1.6, z: -0.004, rx: 0.086, rz: 0.104, a: 2 }, { x: 0, y: 1.545, z: -0.018, rx: 0.062, rz: 0.08, a: 2 }, { x: 0, y: 1.522, z: -0.03, rx: 0.035, rz: 0.048, a: 2 },
  ], SKIN, 10);
  tube([{ x: 0, y: 1.655, z: -0.1, rx: 0.01, rz: 0.012, a: 2 }, { x: 0, y: 1.61, z: -0.11, rx: 0.017, rz: 0.022, a: 2 }], SKIN, 4);
  for (const s of [-1, 1]) {
    tube([{ x: s * 0.093, y: 1.655, z: 0.012, rx: 0.01, rz: 0.02, a: 2 }, { x: s * 0.09, y: 1.6, z: 0.008, rx: 0.008, rz: 0.012, a: 2 }], SKIN, 4);
    tube([{ x: s * 0.036, y: 1.66, z: -0.095, rx: 0.014, rz: 0.014, a: 2 }, { x: s * 0.036, y: 1.643, z: -0.096, rx: 0.014, rz: 0.014, a: 2 }], HAIR, 4);
  }
  tube([
    { x: 0, y: 1.785, z: 0.012, rx: 0.045, rz: 0.055, a: 2 }, { x: 0, y: 1.758, z: 0.01, rx: 0.086, rz: 0.102, a: 2 }, { x: 0, y: 1.7, z: 0.014, rx: 0.103, rz: 0.116, a: 2 },
    { x: 0, y: 1.655, z: 0.045, rx: 0.1, rz: 0.088, a: 2 }, { x: 0, y: 1.56, z: 0.062, rx: 0.07, rz: 0.055, a: 2 },
  ], HAIR, 10);
  for (const [i, s] of [-1, 1].entries()) {
    const arm = 3 + i, fore = 5 + i, leg = 7 + i, shin = 9 + i, foot = 11 + i, x = s * SHOULDER[0], h = s * 0.095, knee = HIP - THIGH, ankle = knee - SHIN, elbow = SHOULDER[1] - UPPER_ARM;
    tube([
      { x: x - s * 0.02, y: 1.435, z: 0, rx: 0.035, rz: 0.045, a: 1, b: arm, w: 0.5 }, { x: x + s * 0.005, y: 1.415, z: 0, rx: 0.058, rz: 0.066, a: 1, b: arm, w: 0.7 }, { x: x + s * 0.012, y: 1.36, z: 0, rx: 0.062, rz: 0.068, a: arm },
      { x: x + s * 0.008, y: 1.22, z: 0, rx: 0.052, rz: 0.056, a: arm }, { x, y: elbow + 0.04, z: 0, rx: 0.047, rz: 0.05, a: arm, b: fore, w: 0.2 }, { x, y: elbow, z: 0, rx: 0.046, rz: 0.049, a: arm, b: fore, w: 0.5 },
      { x, y: elbow - 0.03, z: 0, rx: 0.045, rz: 0.048, a: arm, b: fore, w: 0.8, c: SLEEVE }, { x, y: elbow - 0.23, z: 0, rx: 0.037, rz: 0.041, a: fore, c: SLEEVE },
    ], TOP);
    // mano con el pulgar hacia delante
    tube([{ x, y: elbow - 0.21, z: 0, rx: 0.024, rz: 0.03, a: fore }, { x, y: elbow - 0.27, z: -0.004, rx: 0.026, rz: 0.044, a: fore }, { x, y: elbow - 0.33, z: -0.006, rx: 0.022, rz: 0.04, a: fore }, { x: x - s * 0.006, y: elbow - 0.38, z: -0.004, rx: 0.014, rz: 0.026, a: fore }], SKIN, 6);
    tube([{ x: x - s * 0.008, y: elbow - 0.25, z: -0.03, rx: 0.013, rz: 0.015, a: fore }, { x: x - s * 0.012, y: elbow - 0.32, z: -0.055, rx: 0.01, rz: 0.012, a: fore }], SKIN, 4);
    tube([
      { x: h * 0.85, y: 0.95, z: 0.005, rx: 0.07, rz: 0.1, a: 0 }, { x: h * 0.95, y: 0.87, z: 0.006, rx: 0.085, rz: 0.11, a: 0, b: leg, w: 0.55 }, { x: h, y: 0.77, z: 0.004, rx: 0.084, rz: 0.098, a: leg },
      { x: h, y: 0.62, z: 0, rx: 0.07, rz: 0.08, a: leg }, { x: h, y: knee + 0.05, z: -0.003, rx: 0.061, rz: 0.068, a: leg, b: shin, w: 0.15 }, { x: h, y: knee, z: -0.005, rx: 0.059, rz: 0.066, a: leg, b: shin, w: 0.5 },
      { x: h, y: knee - 0.05, z: 0, rx: 0.057, rz: 0.064, a: leg, b: shin, w: 0.85, c: CALF }, { x: h, y: knee - 0.16, z: 0.01, rx: 0.058, rz: 0.066, a: shin, c: CALF }, { x: h, y: ankle + 0.01, z: 0.006, rx: 0.053, rz: 0.062, a: shin, c: CALF },
    ], LEGS);
    // zapato: tobillo, empeine y suela
    tube([
      { x: h, y: ankle + 0.05, z: 0.006, rx: 0.038, rz: 0.044, a: shin, b: foot, w: 0.5 }, { x: h, y: ankle + 0.01, z: -0.006, rx: 0.042, rz: 0.062, a: foot }, { x: h, y: ankle - 0.03, z: -0.045, rx: 0.047, rz: 0.115, a: foot },
      { x: h, y: 0.022, z: -0.05, rx: 0.051, rz: 0.138, a: foot }, { x: h, y: 0, z: -0.05, rx: 0.049, rz: 0.134, a: foot },
    ], SHOES, 8, 0.7);
  }
  // gorra con visera, melena, falda, mochila, bolso con su correa, gafas y barba
  tube([{ x: 0, y: 1.8, z: 0.01, rx: 0.06, rz: 0.07, a: 2 }, { x: 0, y: 1.775, z: 0.01, rx: 0.1, rz: 0.116, a: 2 }, { x: 0, y: 1.715, z: 0.01, rx: 0.112, rz: 0.128, a: 2 }], EXTRA, 10, 1, Part.Cap);
  tube([{ x: 0, y: 1.728, z: -0.15, rx: 0.08, rz: 0.07, a: 2 }, { x: 0, y: 1.712, z: -0.155, rx: 0.082, rz: 0.075, a: 2 }], EXTRA, 8, 1, Part.Cap);
  tube([{ x: 0, y: 1.74, z: 0.03, rx: 0.106, rz: 0.1, a: 2 }, { x: 0, y: 1.62, z: 0.055, rx: 0.118, rz: 0.085, a: 2 }, { x: 0, y: 1.46, z: 0.1, rx: 0.115, rz: 0.055, a: 2, b: 1, w: 0.5 }, { x: 0, y: 1.32, z: 0.13, rx: 0.085, rz: 0.035, a: 1 }], HAIR, 8, 1, Part.Mane);
  tube([{ x: 0, y: 1.02, z: 0, rx: 0.176, rz: 0.12, a: 0 }, { x: 0, y: 0.88, z: 0, rx: 0.205, rz: 0.155, a: 0 }, { x: 0, y: 0.55, z: 0, rx: 0.25, rz: 0.25, a: 0 }], EXTRA, 10, 1, Part.Skirt);
  tube([{ x: 0, y: 1.42, z: 0.19, rx: 0.11, rz: 0.06, a: 1 }, { x: 0, y: 1.36, z: 0.2, rx: 0.15, rz: 0.085, a: 1 }, { x: 0, y: 1.08, z: 0.2, rx: 0.155, rz: 0.095, a: 1 }, { x: 0, y: 1.03, z: 0.19, rx: 0.13, rz: 0.07, a: 1 }], EXTRA, 8, 0.6, Part.Backpack);
  tube([{ x: 0.27, y: 1.0, z: 0.02, rx: 0.035, rz: 0.11, a: 0 }, { x: 0.285, y: 0.8, z: 0.02, rx: 0.05, rz: 0.15, a: 0 }], EXTRA, 8, 0.6, Part.Bag);
  tube([{ x: 0.15, y: 1.445, z: 0, rx: 0.018, rz: 0.1, a: 1 }, { x: 0.23, y: 1.2, z: 0, rx: 0.014, rz: 0.145, a: 1 }, { x: 0.27, y: 0.99, z: 0.01, rx: 0.012, rz: 0.1, a: 0 }], EXTRA, 6, 1, Part.Bag);
  tube([{ x: 0, y: 1.667, z: -0.02, rx: 0.1, rz: 0.1, a: 2 }, { x: 0, y: 1.645, z: -0.02, rx: 0.099, rz: 0.1, a: 2 }], HAIR, 10, 0.7, Part.Glasses);
  tube([{ x: 0, y: 1.6, z: -0.02, rx: 0.084, rz: 0.096, a: 2 }, { x: 0, y: 1.55, z: -0.03, rx: 0.07, rz: 0.084, a: 2 }, { x: 0, y: 1.505, z: -0.045, rx: 0.036, rz: 0.05, a: 2 }], HAIR, 8, 1, Part.Beard);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.setAttribute("bone", new THREE.Float32BufferAttribute(bone, 4));
  geo.setAttribute("part", new THREE.Float32BufferAttribute(parts, 1));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(1), 3));
  geo.userData.origins = Array.from({ length: BONES }, (_, b) => origin(b));
  return geo;
}
