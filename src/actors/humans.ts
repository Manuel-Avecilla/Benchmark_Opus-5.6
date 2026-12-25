import * as THREE from "three";
import { clamp, damp, lerp, random, wrap } from "../core/math";
import { BONES, bodyGeometry, HIP, NECK, Part, SHIN, SHOULDER, SOLE, THIGH, UPPER_ARM } from "./body";

export interface Look {
  skin: number; hair: number; top: number; legs: number; shoes: number; tall: number;
  /** Antebrazo y pantorrilla, si van al aire; color de gorra, falda y bolsos; complementos (bits de Part); y grosor del tronco. */
  sleeve?: number; calf?: number; extra?: number; parts?: number; girth?: number;
}
export type Pose = "walk" | "air" | "drive" | "ride" | "pedal" | "scoot" | "fall" | "sit" | "slump" | "seat";
/**
 * Lo que hacen los brazos con un arma, por encima de la postura: `aim` y `kick` de 0 a 1 (con los puños, `aim` es la guardia),
 * `pitch` en radianes, `swing` de 1 (empieza el golpe) a 0, `reload` de 0 a 1 mientras recarga y `blow`, el golpe que toca: derecha, izquierda o patada.
 */
export interface Hold { grip: "fist" | "melee" | "one" | "two" | "shoulder" | "throw" | "phone" | "bound" | "cuff" | "up" | "carry"; aim: number; pitch: number; kick: number; swing: number; reload: number; blow?: number }
const MAX = 60, COLORS = 8, WIDTH = BONES * 3 + COLORS;

const TOPS = [0xb23a2e, 0x2e5fa3, 0xeae6da, 0x3f7a4c, 0xd9a531, 0x5b4a7d, 0x333333, 0xd98a9a, 0x7fa8c4, 0x8c2f45, 0xc9c0ad, 0x2f6f73, 0xe07b45, 0x55603a];
const BOTTOMS = [0x26324a, 0x4a3c2c, 0x1e1e22, 0x7c7463, 0x5a78a0, 0xb8a888, 0x3c4238, 0x6b2f36];
const EXTRAS = [0xa8261f, 0x24477a, 0x2a2a2a, 0xd8d3c4, 0x6b4a2a, 0x3c6b4a, 0xc9576f, 0xe0a92e];
/** Vecinos adultos de toda edad, con manga corta o larga, falda, gorra, gafas, mochila… Sin niños: en este juego se dispara a la gente. */
export function randomLook(seed: number): Look {
  const r = random(seed), pick = (a: number[]) => a[Math.floor(r() * a.length)], bit = (part: number, chance: number) => (r() < chance ? 1 << part : 0);
  const age = r(), old = age > 0.8, she = r() < 0.5, skin = pick([0xe0ac84, 0xc98f66, 0xf0c39c, 0xd8a078, 0x8d5a3b, 0x5f3d28]), legs = pick(BOTTOMS), top = pick(TOPS);
  const skirt = she ? bit(Part.Skirt, 0.35) : 0, bare = skirt || r() < (old ? 0.08 : 0.3);
  return {
    skin, top, legs: skirt ? skin : legs, tall: (she ? 0.9 : 0.96) + r() * 0.1,
    hair: old ? pick([0xb9b7b2, 0x8c8c88, 0xd6d4ce]) : pick([0x1d1510, 0x3b2616, 0x6b4a2a, 0xb98d4f, 0x7a3b20, 0x241d1b]),
    shoes: pick([0x1c1a19, 0x5a3a22, 0xd8d6cf, 0x33415c, 0xb23a2e]), extra: skirt ? pick(BOTTOMS.concat(TOPS)) : pick(EXTRAS),
    sleeve: r() < 0.6 ? skin : top, calf: bare ? skin : legs, girth: (she ? 0.88 : 0.96) + r() * (old ? 0.3 : 0.2),
    parts: skirt | (she ? bit(Part.Mane, 0.75) | bit(Part.Bag, 0.45) : bit(Part.Cap, 0.25) | bit(Part.Beard, 0.28)) | bit(Part.Glasses, old ? 0.5 : 0.18) | (skirt ? 0 : bit(Part.Backpack, 0.18)),
  };
}

/** Radianes de ciclo por metro: al correr, cada zancada cubre más terreno. Sin esto los pies patinan. */
export const cadence = (speed: number) => lerp(5, 2.1, clamp((speed - 1.4) / 5, 0, 1));
const RUN = 6.4;
const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * Paso de una pierna con la cadera a `hip` metros: mientras apoya, el pie retrocede justo lo que avanza el cuerpo; después
 * vuela hacia delante. Devuelve los ángulos de muslo y rodilla que llevan el tobillo a ese punto, y la inclinación del pie.
 */
function step(p: number, speed: number, go: number, run: number, hip: number) {
  const ground = lerp(0.56, 0.3, run), length = ((2 * Math.PI) / cadence(speed)) * ground * go, front = length * 0.45, turn = (p - Math.PI) / (2 * Math.PI) + ground / 2, u = turn - Math.floor(turn);
  const push = 0.75 + 0.2 * run;
  let z: number, y = SOLE, f: number;
  if (u < ground) {
    const s = u / ground, late = smooth(clamp((s - 0.55) / 0.45, 0, 1));
    z = front - length * s; f = 0.2 * (1 - smooth(clamp(s / 0.2, 0, 1))) - push * late;
  } else {
    const s = (u - ground) / (1 - ground);
    z = front - length * (1 - smooth(s)); f = lerp(-push, 0.2, smooth(clamp(s / 0.75, 0, 1)));
    y += Math.sin(Math.PI * Math.min(1, s * 1.05)) * (0.05 + 0.3 * run) * go;
  }
  // de puntillas, el tobillo sube y se adelanta girando sobre los dedos
  f *= go; if (f < 0) { y += 0.14 * Math.sin(-f); z += 0.14 * (1 - Math.cos(f)); }
  const down = hip - y, bend = Math.acos(clamp(Math.hypot(z, down) / (THIGH + SHIN), 0.2, 0.9995)), aim = Math.atan2(z, down);
  return { t: aim + bend, k: 2 * bend, f };
}

/** Valor en `t` de una secuencia de fotogramas clave [momento, valor], con entradas y salidas suaves. */
function keys(t: number, ...k: [number, number][]) {
  let i = 1;
  while (i < k.length - 1 && t > k[i][0]) i++;
  return lerp(k[i - 1][1], k[i][1], smooth(clamp((t - k[i - 1][0]) / (k[i][0] - k[i - 1][0]), 0, 1)));
}

/** Hombro (`a`), codo (`b`) y giro hacia dentro de un brazo que lleva algo en la mano. */
function armed(h: Hold, right: boolean, free: { a: number; b: number }) {
  const mix = (r: number[], a: number[]) => ({ a: lerp(r[0], a[0], h.aim), b: lerp(r[1], a[1], h.aim), in: lerp(r[2], a[2], h.aim) }), P = Math.PI / 2 + h.pitch + h.kick * 0.12, loose = [free.a, free.b, 0], t = 1 - h.swing;
  if (h.grip === "phone") return right ? { a: 0.62, b: 1.75, in: 0.35 } : { a: free.a, b: free.b, in: 0 };
  // esposado, las manos a la espalda; y quien esposa, las manos por delante
  if (h.grip === "bound") return { a: -0.62, b: 0.3, in: -0.62 };
  if (h.grip === "cuff") return { a: 0.72, b: 0.62, in: 0.32 };
  // manos arriba; y con una caja en brazos
  if (h.grip === "up") return { a: 2.1, b: 0.95, in: -0.15 };
  if (h.grip === "carry") return { a: 0.5, b: 1.12, in: 0.12 };
  if (h.reload > 0) {
    // la izquierda baja a por el cargador, lo encaja y monta el arma
    const l = h.reload;
    return right ? { a: 0.75 + 0.06 * Math.sin(l * 19), b: 0.95, in: 0.25 }
      : { a: keys(l, [0, 0.95], [0.3, 0.1], [0.55, 0.95], [0.72, 1.05], [0.85, 0.8], [1, 0.95]), b: keys(l, [0, 0.9], [0.3, 0.75], [0.55, 0.95], [0.72, 1.05], [0.85, 1.25], [1, 0.9]), in: keys(l, [0, 0.7], [0.3, 0.1], [0.55, 0.7], [1, 0.7]) };
  }
  if (h.grip === "one") return right ? mix(loose, [P, 0.03, 0.1]) : mix(loose, [P - 0.2, 0.3, 0.52]);
  if (h.grip === "two") return right ? mix([0.12, 1.15, 0.1], [P - 0.75, 0.95, 0.05]) : mix([0.6, 0.85, 0.5], [P - 0.2, 0.25, 0.42]);
  if (h.grip === "shoulder") return right ? mix([0.12, 1.15, 0.1], [0.75 + h.pitch, 1.35, 0]) : mix([0.6, 0.85, 0.5], [P - 0.55, 0.75, 0.5]);
  if (h.grip === "fist") {
    const guard = mix(loose, right ? [0.62, 2.05, 0.3] : [0.85, 1.85, 0.32]), hits = h.swing > 0 && (h.blow === 1) !== right && h.blow !== 2;
    if (!hits) return guard;
    const reach = keys(t, [0, 0], [0.22, -0.25], [0.45, 1], [0.6, 1], [1, 0]);
    return { a: lerp(guard.a, 1.6, reach), b: lerp(guard.b, 0.06, reach), in: lerp(guard.in, 0.12, reach) };
  }
  if (!right) return h.grip === "melee" && h.swing > 0 ? { a: free.a + 0.5 * Math.sin(Math.PI * t), b: 0.9, in: 0.2 } : { a: free.a, b: free.b, in: 0 };
  const rest = h.grip === "melee" ? lerp(free.a + 0.1, 0.55, h.aim) : free.a, elbow = h.grip === "melee" ? lerp(0.5, 1.3, h.aim) : free.b;
  if (!h.swing) return { a: rest, b: elbow, in: 0 };
  return { a: keys(t, [0, rest], [0.34, 2.75], [0.6, 0.75], [0.72, 0.62], [1, rest]), b: keys(t, [0, elbow], [0.34, 1.25], [0.6, 0.12], [0.72, 0.15], [1, elbow]), in: keys(t, [0, 0], [0.34, -0.15], [0.6, 0.35], [1, 0]) };
}

/** Valores de una postura: por pierna y brazo, muslo, rodilla, pie, hombro, codo y giro del brazo; y después, el tronco. */
const LIMB = 6, HIPS = 12, TILT = 13, SPREAD = 14, OUT = 15, YAW = 16, ROLL = 17, CHEST = 18, TURN = 19, SIDE = 20, NOD = 21, FACE = 22, SIZE = 23;

/**
 * Lo que recuerda el cuerpo de una persona entre fotogramas. Al cambiar de postura parte de la anterior, y si a la vez cambia
 * de sitio (subir a un coche, salir despedido) recorre el tramo; además arrastra la inercia de arrancar, frenar, girar y caer.
 */
class Motion {
  readonly now = new Float32Array(SIZE); readonly from = new Float32Array(SIZE);
  pose: Pose = "walk"; clock = -9; t = 1; span = 0.2;
  x = 0; y = 0; z = 0; heading = 0; speed = 0;
  /** Desfase que queda por recorrer desde el sitio anterior. */
  ox = 0; oy = 0; oz = 0; oh = 0;
  turn = 0; push = 0; fall = 0; land = 0; jolt = 0; volt = 0; side = 1; rest = 0; shuffle = 0; gaze = 0;
  /** Hacia dónde quiere mirar la cabeza, respecto al cuerpo. */
  look: number | null = null;
}
const motions = new WeakMap<Look, Motion>();
const motionOf = (look: Look) => { let m = motions.get(look); if (!m) motions.set(look, (m = new Motion())); return m; };
/** Encaja un golpe: el tronco se sacude y se rehace solo. */
export function flinch(look: Look, force = 1) { const m = motionOf(look); m.jolt = Math.min(1, m.jolt * 0.5 + force); m.side = -m.side; }
/** Se sacude por una descarga durante unos segundos. */
export function shock(look: Look, seconds: number) { motionOf(look).volt = seconds; }
/** Vuelve la cabeza hacia un ángulo respecto al cuerpo; si queda a la espalda, no lo sigue. */
export function glance(look: Look, angle: number) { const a = wrap(angle); motionOf(look).look = Math.abs(a) < 1.9 ? clamp(a, -1.1, 1.1) : null; }

/**
 * Todas las personas en una sola malla con esqueleto. Cada fila de la textura guarda los huesos y los colores de una
 * persona; el sombreador mezcla dos huesos por vértice, así que las articulaciones se doblan sin abrir huecos.
 */
export class Humans {
  readonly group = new THREE.Group();
  private mesh: THREE.InstancedMesh;
  private data = new Float32Array(WIDTH * MAX * 4);
  private tex = new THREE.DataTexture(this.data, WIDTH, MAX, THREE.RGBAFormat, THREE.FloatType);
  private n = 0; private clock = 0;
  private aim = new Float32Array(SIZE);
  /** Mano derecha de la última persona dibujada con un arma, y ángulo de su antebrazo desde la vertical. */
  readonly hand = new THREE.Vector3(); forearm = 0;
  private origins: [number, number, number][];
  private root = new THREE.Matrix4(); private bones = Array.from({ length: BONES }, () => new THREE.Matrix4());
  private c = new THREE.Color(); private e = new THREE.Euler(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3(1, 1, 1);

  constructor() {
    const rig = (shader: THREE.WebGLProgramParametersWithUniforms, color: boolean) => {
      shader.uniforms.rig = { value: this.tex };
      shader.vertexShader = shader.vertexShader
        .replace("void main() {", `uniform highp sampler2D rig;
          attribute vec4 bone; // hueso, segundo hueso, peso del segundo, color
          attribute float part; // complemento, o 0 si es el propio cuerpo
          mat4 limb(float i) { int c = int(i + 0.5) * 3; vec4 a = texelFetch(rig, ivec2(c, gl_InstanceID), 0), b = texelFetch(rig, ivec2(c + 1, gl_InstanceID), 0), d = texelFetch(rig, ivec2(c + 2, gl_InstanceID), 0);
            return mat4(a.x, b.x, d.x, 0.0, a.y, b.y, d.y, 0.0, a.z, b.z, d.z, 0.0, a.w, b.w, d.w, 1.0); }
          void main() { mat4 pose = limb(bone.x) * (1.0 - bone.z) + limb(bone.y) * bone.z;
            float girth = texelFetch(rig, ivec2(${BONES * 3 + 1}, gl_InstanceID), 0).a, wears = texelFetch(rig, ivec2(${BONES * 3}, gl_InstanceID), 0).a;
            // lo que no lleva puesto se recoge en un punto
            float worn = part < 0.5 ? 1.0 : mod(floor(wears / exp2(part)), 2.0);`)
        .replace("#include <beginnormal_vertex>", "vec3 objectNormal = mat3(pose) * normal;")
        .replace("#include <begin_vertex>", "vec3 transformed = (pose * vec4(position * (bone.x < 1.5 ? vec3(girth, 1.0, girth) : vec3(1.0)), 1.0)).xyz * worn;")
        .replace("#include <color_vertex>", color ? `vColor = vec4(texelFetch(rig, ivec2(${BONES * 3} + int(bone.w + 0.5), gl_InstanceID), 0).rgb, 1.0);` : "#include <color_vertex>");
    };
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), depth = new THREE.MeshDepthMaterial();
    mat.onBeforeCompile = (s) => rig(s, true);
    depth.onBeforeCompile = (s) => rig(s, false);
    const body = bodyGeometry();
    this.origins = body.userData.origins;
    this.mesh = new THREE.InstancedMesh(body, mat, MAX);
    this.mesh.customDepthMaterial = depth;
    for (let i = 0; i < MAX; i++) this.mesh.setMatrixAt(i, this.root);
    this.mesh.frustumCulled = false; this.mesh.castShadow = true;
    this.group.add(this.mesh);
  }

  /** `dt`: tiempo de juego desde el dibujo anterior. */
  begin(dt = 0) { this.n = 0; this.clock += dt; }
  end() { this.mesh.count = this.n; this.tex.needsUpdate = true; }

  /** Coloca un hueso respecto a otro: posición de la articulación y giro. */
  private joint(i: number, parent: THREE.Matrix4, x: number, y: number, z: number, rx: number, ry = 0, rz = 0) {
    return this.bones[i].compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz, "YXZ")), this.s.setScalar(1)).premultiply(parent);
  }

  /**
   * Dibuja una persona. `phase` avanza con la distancia recorrida según `cadence` (al volante, giro del volante; en bicicleta,
   * de los pedales); `amount` es la velocidad en m/s, y al caer, cuánto ha caído (0 a 1).
   */
  draw(x: number, y: number, z: number, heading: number, look: Look, pose: Pose, phase = 0, amount = 0, lean = 0, hold?: Hold) {
    if (this.n >= MAX) return;
    const m = motionOf(look), dt = this.clock - m.clock, moved = Math.hypot(x - m.x, z - m.z), fresh = dt > 0.6 || moved > 4.5 || Math.abs(y - m.y) > 4;
    const seed = (look.top ^ look.legs ^ look.hair) % 97, down = pose === "fall" ? amount : 0;
    let speed = pose === "walk" ? amount : 0;
    if (fresh) { m.t = 1; m.turn = m.push = m.fall = m.land = m.jolt = m.volt = m.gaze = m.ox = m.oy = m.oz = m.oh = 0; m.speed = speed; m.rest = Number(amount < 0.6); m.pose = pose; }
    else if (dt > 0) {
      const flying = pose === "air" || m.pose === "air";
      if (pose !== m.pose) {
        const seats = pose === "drive" || pose === "ride" || pose === "pedal" || pose === "scoot" || pose === "seat" || m.pose === "drive" || m.pose === "ride" || m.pose === "pedal" || m.pose === "scoot";
        const left = 1 - smooth(m.t);
        if (moved > 0.35) { m.ox = m.x + m.ox * left - x; m.oy = m.y + m.oy * left - y; m.oz = m.z + m.oz * left - z; m.oh = wrap(m.heading + m.oh * left - heading); } else m.ox = m.oy = m.oz = m.oh = 0;
        if (m.pose === "air" && pose === "walk") m.land = clamp(-m.fall / 8, 0, 1);
        m.from.set(m.now); m.t = 0; m.span = seats ? 0.42 : pose === "sit" || m.pose === "sit" ? 0.5 : 0.16; m.pose = pose;
      } else {
        m.turn = damp(m.turn, clamp(wrap(heading - m.heading) / dt, -8, 8), 9, dt);
        m.push = damp(m.push, clamp((speed - m.speed) / dt, -14, 14), 8, dt);
      }
      m.fall = flying ? damp(m.fall, clamp((y - m.y) / dt, -12, 12), 14, dt) : 0;
      m.t = Math.min(1, m.t + dt / m.span); m.land = damp(m.land, 0, 6.5, dt); m.jolt = damp(m.jolt, 0, 7, dt); m.rest = damp(m.rest, Number(amount < 0.6), 7, dt);
      // de vez en cuando mira a un lado; corriendo, siempre al frente
      const idle = Math.sin(this.clock * 0.37 + seed) * Math.sin(this.clock * 0.23 + seed * 2.1), wander = Math.abs(idle) > 0.45 ? Math.sign(idle) * 0.55 : 0;
      m.gaze = damp(m.gaze, m.look ?? (speed < 2.6 ? wander : 0), 5, dt);
      m.speed = speed;
    }
    m.x = x; m.y = y; m.z = z; m.heading = heading; m.clock = this.clock; m.look = null;
    const e = smooth(m.t), left = 1 - e;
    // al girar en el sitio, los pies acompañan con pasos cortos
    if (pose === "walk" && speed < 0.5 && Math.abs(m.turn) > 0.7) { speed = Math.max(speed, Math.min(0.75, Math.abs(m.turn) * 0.2)); m.shuffle += Math.max(0, dt) * 7; }
    phase = pose === "walk" ? phase + m.shuffle : phase;
    const bank = pose === "walk" ? clamp(m.turn * amount * 0.016, -0.17, 0.17) : 0;
    this.root.compose(this.p.set(x + m.ox * left, y + m.oy * left + down * 0.14, z + m.oz * left), this.q.setFromEuler(this.e.set(down * 1.5, heading + m.oh * left, lean + bank, "YXZ")), this.s.setScalar(look.tall));

    const go = clamp(speed / 0.9, 0, 1), run = clamp((speed - 2.6) / (RUN - 2.6), 0, 1), still = 1 - go, breath = Math.sin(this.clock * 1.45 + seed) * still, fight = hold?.grip === "fist" || hold?.grip === "melee" ? hold.aim : 0;
    // cada cual anda a su manera: más o menos braceo y contoneo
    const own = (seed % 10) / 10, wide = go * Math.min(0.72, Math.PI / cadence(speed) / 1.7) * (0.85 + own * 0.3), beat = Math.sin(phase);
    // de pie, la cadera casi estira la pierna; al andar sube al pasar sobre el pie, y al correr, en el vuelo
    const stand = SOLE + lerp(0.814, 0.785 - 0.035 * run, go) + go * (0.024 - 0.055 * run) * Math.cos(2 * phase) - m.land * 0.24 - fight * 0.05 - Math.abs(m.push) * 0.003 * go;
    // ángulos de cada pierna y brazo, positivos hacia delante: muslo, rodilla, pie, brazo y codo
    const rise = clamp(m.fall / 4.6, -1, 1), hump = Math.sin(Math.PI * clamp(down, 0, 1)), limb = [-1, 1].map((s) => {
      const p = phase + (s > 0 ? 0 : Math.PI), sin = Math.sin(p), foot = s < 0 ? m.rest : 0;
      // parado sobre dos ruedas, apoya el pie izquierdo
      if (pose === "pedal") { const t = 0.95 + sin * 0.38; return { t: lerp(t, 0.12, foot), k: lerp(t + 0.28 - sin * 0.2, 0.08, foot), f: 0, a: 0.8, b: 0.16 }; }
      if (pose === "scoot") return { t: lerp(s > 0 ? 0.2 : 0.02, 0.1, foot), k: s > 0 ? 0.3 : 0.06, f: 0, a: 0.72, b: 0.42 };
      if (pose === "ride") return { t: lerp(1.3, 0.35, foot), k: lerp(1.75, 0.3, foot), f: 0, a: 1.05 - s * phase * 0.12, b: 0.25 + s * phase * 0.1 };
      if (pose === "sit") return { t: 1.5, k: 1.5 + s * 0.08, f: 0, a: 0.5 + breath * 0.01, b: 0.75 };
      if (pose === "seat") return { t: 1.8, k: 0.95, f: 0.2, a: 0.42, b: 0.85 };
      if (pose === "slump") return { t: 1.32, k: 1.5, f: 0.2, a: 0.95, b: 0.2 };
      // las manos siguen el aro del volante
      if (pose === "drive") return { t: 1.8, k: 0.95 - (s > 0 ? 0.12 : 0), f: 0.2, a: 0.8 - s * phase * 0.3, b: 0.6 + s * phase * 0.22 };
      // sube encogiendo una pierna y baja estirando las dos para recibir el suelo
      if (pose === "air") return { t: lerp(s > 0 ? 0.45 : 0.25, s > 0 ? 1.0 : 0.05, (rise + 1) / 2), k: lerp(0.5, s > 0 ? 1.35 : 0.75, (rise + 1) / 2), f: -0.4 * Math.max(0, rise + 0.4), a: s > 0 ? lerp(0.5, -0.6, (rise + 1) / 2) : lerp(0.6, 0.95, (rise + 1) / 2), b: lerp(0.45, 1, (rise + 1) / 2) };
      // cae y se levanta doblando las rodillas y ayudándose con las manos
      if (pose === "fall") return { t: 0.12 + s * 0.14 * down + hump * (0.95 + s * 0.25), k: 0.2 + 0.25 * down + hump * (1.5 + s * 0.2), f: -0.9 * down, a: lerp(2.0 + s * 0.35, -0.7, hump * 0.75) * Math.min(1, down * 2), b: 0.5 + hump * 0.3 };
      return {
        ...step(p, speed, go, run, stand),
        // el antebrazo va a remolque del brazo
        a: -wide * (0.75 + 0.35 * run) * sin + breath * 0.012 + m.land * 0.35, b: 0.14 + go * 0.16 + run * 1.05 - go * Math.sin(p - 0.6) * (0.16 + 0.14 * run) + m.land * 0.4,
      };
    });
    const arms = hold && down < 0.5 ? limb.map((l, i) => armed(hold, i === 1, l)) : null, t = hold ? 1 - hold.swing : 0;
    // golpes: el tronco acompaña al puño, y la patada levanta la pierna derecha
    const swings = hold && hold.swing > 0, punch = swings && hold.grip === "fist" ? keys(t, [0, 0], [0.22, -0.35], [0.45, 1], [0.6, 1], [1, 0]) : 0, chop = swings && hold.grip !== "fist" ? keys(t, [0, 0], [0.34, -0.8], [0.62, 1], [1, 0]) : 0;
    const twist = hold?.blow === 2 ? 0 : punch * (hold?.blow === 1 ? -0.5 : 0.5) + chop * 0.4, boot = hold?.grip === "fist" && hold.blow === 2 ? keys(t, [0, 0], [0.25, 0.5], [0.5, 1], [0.62, 1], [1, 0]) * Number(swings) : 0;
    if (boot > 0) { limb[1].t = lerp(limb[1].t, 1.45, boot); limb[1].k = lerp(limb[1].k, 0.12, Math.max(0, boot * 2 - 1)) + 1.5 * (boot < 0.5 ? boot * 2 : 2 - boot * 2); limb[1].f = 0.35 * boot; }
    // en las demás posturas la cadera baja lo justo para que el pie más bajo toque el suelo
    const reach = limb.map((l) => THIGH * Math.cos(l.t) + SHIN * Math.cos(l.t - l.k) + SOLE + Math.max(0, -Math.sin(l.f)) * 0.14);
    const inside = pose === "drive" || pose === "slump" || pose === "seat", astride = pose === "ride" || pose === "pedal";
    const v = this.aim;
    limb.forEach((l, i) => { const a = arms?.[i]; v.set([l.t, l.k, l.f, a?.a ?? l.a, a?.b ?? l.b, a?.in ?? 0], i * LIMB); });
    v[HIPS] = inside ? 0.42 : pose === "sit" ? 0.52 / look.tall : astride ? 0.8 : pose === "walk" ? stand : lerp(Math.max(...reach), HIP, down);
    v[TILT] = (pose === "slump" ? -0.75 : pose === "pedal" ? -0.45 : pose === "ride" ? -0.25 : pose === "air" ? -0.15 - 0.12 * rise : pose === "fall" ? -0.7 * hump : -0.04 * go - 0.2 * run - fight * 0.12) - clamp(m.push * 0.02, -0.14, 0.2) * Number(pose === "walk") - m.land * 0.45 + boot * 0.3;
    v[SPREAD] = pose === "ride" ? 0.32 : fight * 0.1; v[OUT] = inside || astride ? -0.02 : 0.07 + 0.05 * run + m.land * 0.3 + (pose === "air" ? 0.35 : 0) + own * 0.03 * still;
    v[YAW] = -beat * wide * 0.2 + twist * 0.35 - fight * 0.22; v[ROLL] = Math.cos(phase) * (0.028 + 0.028 * own) * go + Math.sin(this.clock * 0.5 + seed) * 0.018 * still * Number(pose === "walk");
    v[CHEST] = beat * wide * 0.46 + twist * 0.65 + fight * 0.05; v[TURN] = pose === "walk" ? clamp(m.turn * 0.05, -0.2, 0.2) : 0;
    // el peso pasa al pie de apoyo
    v[SIDE] = pose === "walk" ? -Math.cos(phase) * 0.026 * go * (1 - run * 0.5) + Math.sin(this.clock * 0.5 + seed) * 0.022 * still : 0;
    v[NOD] = (hold?.grip === "phone" ? -0.35 : 0) + Math.cos(2 * phase + 0.6) * 0.02 * go + breath * 0.01; v[FACE] = hold && hold.aim > 0.5 ? 0 : m.gaze * (pose === "fall" || pose === "slump" ? 0 : 1);
    if (m.volt > 0) { m.volt -= Math.max(0, dt); const k = Math.min(1, m.volt * 2) * 0.2; for (let i = 0; i < HIPS; i++) v[i] += Math.sin(this.clock * 58 + i * 2.3) * k; v[NOD] += Math.sin(this.clock * 47) * k; v[CHEST] += Math.sin(this.clock * 41) * k * 0.5; }
    const w = m.now, quick = fresh ? 1 : 1 - Math.exp(-30 * Math.max(0, dt));
    for (let i = 0; i < SIZE; i++) {
      const goal = m.t < 1 ? lerp(m.from[i], v[i], e) : v[i];
      // los brazos llegan siempre con un pelo de retraso: ni el arma ni el braceo dan tirones
      w[i] = i < HIPS && i % LIMB > 2 ? lerp(w[i], goal, quick) : goal;
    }

    const tilt = w[TILT], jolt = m.jolt * m.side;
    const pelvis = this.joint(0, this.root, w[SIDE], w[HIPS], 0, tilt * 0.35, w[YAW], w[ROLL]);
    const chest = this.joint(1, pelvis, 0, 0.12, 0, tilt * 0.65 + breath * 0.012 + m.jolt * 0.28, w[CHEST] + w[TURN] + jolt * 0.35, -w[ROLL] * 0.9);
    this.joint(2, chest, 0, NECK - HIP - 0.12, 0, -tilt * 0.85 + w[NOD] + m.jolt * 0.3, w[FACE] + w[TURN] - w[YAW] - w[CHEST] + jolt * 0.3);
    if (hold) this.forearm = w[LIMB + 3] + w[LIMB + 4];
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, l = i * LIMB;
      const upper = this.joint(3 + i, chest, s * SHOULDER[0], SHOULDER[1] - HIP - 0.12, 0, w[l + 3] - tilt * (arms ? 1 : 0.6), s * w[l + 5] - (arms ? w[CHEST] * 0.6 : 0), s * w[OUT]);
      this.joint(5 + i, upper, 0, -UPPER_ARM, 0, w[l + 4], 0, s * -0.06);
      const thigh = this.joint(7 + i, pelvis, s * 0.095, 0, 0, w[l] - tilt * 0.35, -w[YAW] * 0.6, s * (w[SPREAD] + 0.015) - w[ROLL] - w[SIDE] / 0.82);
      const shin = this.joint(9 + i, thigh, 0, -THIGH, 0, -w[l + 1], 0, -s * w[SPREAD]);
      this.joint(11 + i, shin, 0, -SHIN, 0, w[l + 2] - w[l] + w[l + 1]);
    }
    if (hold) this.hand.set(0, -0.31, -0.01).applyMatrix4(this.bones[6]);
    let o = this.n++ * WIDTH * 4;
    this.bones.forEach(({ elements: m }, i) => {
      const [ox, oy, oz] = this.origins[i];
      for (let r = 0; r < 3; r++, o += 4) { this.data[o] = m[r]; this.data[o + 1] = m[4 + r]; this.data[o + 2] = m[8 + r]; this.data[o + 3] = m[12 + r] - m[r] * ox - m[4 + r] * oy - m[8 + r] * oz; }
    });
    const first = o;
    for (const hex of [look.skin, look.hair, look.top, look.legs, look.shoes, look.extra ?? 0, look.sleeve ?? look.top, look.calf ?? look.legs]) { this.c.setHex(hex); this.data[o] = this.c.r; this.data[o + 1] = this.c.g; this.data[o + 2] = this.c.b; o += 4; }
    this.data[first + 3] = look.parts ?? 0; this.data[first + 7] = look.girth ?? 1;
  }
}
