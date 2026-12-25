import * as THREE from "three";
import { clamp, lerp, random } from "../core/math";

/** Lo que el ciclo cambia en los materiales del mundo: 0 de día, 1 de noche. Lo comparten los sombreadores. */
export const NIGHT = { value: 0 };
/** Parte de las ventanas que quedan encendidas. */
export const LIT = { value: 0 };

/** Una hora de juego dura un minuto: el día completo, 24. */
const HOURS_PER_SECOND = 1 / 60;
const SUNRISE = 7, SUNSET = 20.7;

/** hora, sol o luna (color, fuerza), cielo y suelo del ambiente (colores, fuerza), cénit, horizonte, nubes, noche */
const KEYS: [number, number, number, number, number, number, number, number, number, number][] = [
  [0, 0x8fa8dc, 0.3, 0x46598c, 0x3c3846, 0.62, 0x03060f, 0x0c1322, 0x161c2c, 1],
  [5.6, 0x8fa8dc, 0.28, 0x4c5e92, 0x423c48, 0.68, 0x060c1c, 0x141b2e, 0x20273c, 1],
  [6.9, 0xff9d5c, 0.02, 0x8f94ac, 0x7a675c, 1.4, 0x33507f, 0xc79a86, 0xc9a09a, 0.75],
  [7.8, 0xffc387, 1.6, 0xb9c4d6, 0xad9678, 1.7, 0x4682bd, 0xe6cfae, 0xffe6cd, 0.05],
  [10, 0xfff0d2, 2.5, 0xd6e6f5, 0xcdb995, 2.1, 0x3f8fd2, 0xb9d4e6, 0xffffff, 0],
  [17, 0xfff0d2, 2.5, 0xd6e6f5, 0xcdb995, 2.1, 0x3f8fd2, 0xb9d4e6, 0xffffff, 0],
  [19.3, 0xffc07a, 1.9, 0xc9c6cf, 0xb59871, 1.8, 0x3f78b4, 0xe9c79c, 0xffdcb8, 0.08],
  [20.6, 0xff8246, 0.03, 0x9a8ea6, 0x7d6558, 1.4, 0x2f4474, 0xd98a63, 0xcf8a78, 0.7],
  [21.6, 0x8fa8dc, 0.22, 0x4e5a8c, 0x423c48, 0.72, 0x080e20, 0x1c1d30, 0x26283c, 1],
  [24, 0x8fa8dc, 0.3, 0x46598c, 0x3c3846, 0.62, 0x03060f, 0x0c1322, 0x161c2c, 1],
];

/** Sol, luna, cielo y ambiente según la hora. */
export class Daylight {
  /** Empieza de mañana. */
  hour = 10;
  readonly group = new THREE.Group();
  readonly sun = new THREE.DirectionalLight(0xffffff, 1);
  readonly sky: THREE.Mesh;
  readonly fog: THREE.Fog;
  private ambient = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  private clouds: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private dir = new THREE.Vector3();
  private a = new THREE.Color(); private b = new THREE.Color();
  private uniforms = { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() }, glow: { value: new THREE.Color() }, night: NIGHT };

  constructor(private view: number) {
    this.fog = new THREE.Fog(0xffffff, 260, view);
    this.sky = this.dome();
    this.clouds = makeClouds(view);
    this.sky.add(this.clouds);
    const s = this.sun.shadow;
    s.mapSize.set(2048, 2048); s.camera.left = s.camera.bottom = -75; s.camera.right = s.camera.top = 75; s.camera.near = 10; s.camera.far = 420; s.bias = -0.0006; s.normalBias = 0.06;
    this.sun.castShadow = true;
    this.group.add(this.sun, this.sun.target, this.ambient, this.sky);
    this.apply();
  }

  /** Reloj en horas y minutos, a saltos de cinco como un cartel de la calle. */
  get clock() { const m = Math.floor(this.hour * 12) * 5; return `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; }

  advance(seconds: number) { this.set(this.hour + seconds * HOURS_PER_SECOND); }
  set(hour: number) { this.hour = ((hour % 24) + 24) % 24; this.apply(); }

  private apply() {
    const h = this.hour, i = Math.max(1, KEYS.findIndex((k) => k[0] > h)), p = KEYS[i - 1], q = KEYS[i], t = (h - p[0]) / (q[0] - p[0]);
    const mix = (c: THREE.Color, k: number) => c.setHex(p[k]).lerp(this.b.setHex(q[k]), t);
    mix(this.sun.color, 1); this.sun.intensity = lerp(p[2], q[2], t);
    mix(this.ambient.color, 3); mix(this.ambient.groundColor, 4); this.ambient.intensity = lerp(p[5], q[5], t);
    mix(this.uniforms.top.value, 6); mix(this.uniforms.low.value, 7); mix(this.clouds.material.color, 8);
    this.fog.color.copy(this.uniforms.low.value);
    NIGHT.value = lerp(p[9], q[9], t); LIT.value = NIGHT.value * (h > 12 ? lerp(0.55, 0.3, clamp((h - 22) / 2, 0, 1)) : h < 5 ? lerp(0.3, 0.07, clamp(h / 2, 0, 1)) : lerp(0.07, 0.3, clamp(h - 5, 0, 1)));
    // de este a oeste pasando por el sur; de noche la luna hace el mismo camino. A saltos de un cuarto de grado para que la sombra no tiemble
    const day = h > SUNRISE && h < SUNSET, night = 24 - SUNSET + SUNRISE;
    const turn = Math.round((day ? (h - SUNRISE) / (SUNSET - SUNRISE) : ((h - SUNSET + 24) % 24) / night) * 720) / 720 * Math.PI;
    this.dir.set(Math.cos(turn), 0.16 + Math.sin(turn) * 1.5, 0.35 + 0.5 * Math.sin(turn)).normalize();
    this.uniforms.sunDir.value.copy(this.dir);
    this.uniforms.glow.value.copy(day ? this.a.copy(this.sun.color) : this.a.setHex(0xdfe6f5)).multiplyScalar(day ? 1 : NIGHT.value);
  }

  /** La sombra acompaña al jugador a saltos de un metro para que no tiemble. */
  follow(at: THREE.Vector3, eye: THREE.Vector3) {
    this.sun.target.position.set(Math.round(at.x), Math.round(at.y), Math.round(at.z));
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.dir, 190);
    this.sky.position.copy(eye);
  }

  /** Cúpula con degradado, disco del sol o la luna y estrellas. */
  private dome() {
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.uniforms,
      vertexShader: "varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `varying vec3 vDir; uniform vec3 top, low, sunDir, glow; uniform float night;
        float hash(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); }
        void main() {
          vec3 d = normalize(vDir); float near = dot(d, sunDir);
          vec3 c = mix(low, top, pow(clamp(d.y, 0.0, 1.0), 0.6));
          c += glow * (pow(max(near, 0.0), 24.0) * 0.16 * (1.0 - night) + smoothstep(0.9993, 0.9996, near));
          vec3 cell = floor(d * 130.0);
          float star = step(0.985, hash(cell)) * smoothstep(0.45, 0.1, length(fract(d * 130.0) - 0.5));
          c += vec3(star * smoothstep(0.75, 1.0, night) * clamp(d.y * 4.0, 0.0, 1.0));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    return new THREE.Mesh(new THREE.SphereGeometry(this.view * 1.3, 16, 12), material);
  }
}

/** Nubes de buen tiempo, quietas: carteles en una sola malla, colgados de la cúpula del cielo. */
function makeClouds(view: number) {
  const KINDS = 4, W = 256, H = 128, canvas = document.createElement("canvas"), rnd = random(21);
  canvas.width = W; canvas.height = H * KINDS;
  const c = canvas.getContext("2d")!;
  for (let k = 0; k < KINDS; k++) {
    const puffs = Array.from({ length: 26 }, () => { const x = (rnd() + rnd()) / 2, r = 12 + rnd() * 20 * (1 - Math.abs(x - 0.5) * 1.6); return { x: 34 + x * (W - 68), y: H * 0.7 - rnd() * 46 * (1 - Math.abs(x - 0.5) * 1.9), r }; });
    // primero la panza en sombra, y encima lo que da el sol
    for (const [color, drop, size] of [["198,211,226", 7, 1], ["236,241,247", 0, 0.95], ["255,255,255", -6, 0.72]] as const) for (const p of puffs) {
      const y = k * H + Math.min(p.y + drop, H * 0.78), r = p.r * size, g = c.createRadialGradient(p.x, y, r * 0.25, p.x, y, r);
      g.addColorStop(0, `rgba(${color},0.85)`); g.addColorStop(1, `rgba(${color},0)`);
      c.fillStyle = g; c.fillRect(p.x - r, y - r, r * 2, r * 2);
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], COUNT = 22, R = view * 1.2, m = new THREE.Matrix4(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < COUNT; i++) {
    const a = ((i + rnd() * 0.8) / COUNT) * Math.PI * 2 * 3, h = 0.13 + rnd() * 0.5, w = (300 + rnd() * 380) * (0.6 + h), at = new THREE.Vector3(Math.cos(a) * Math.cos(h), Math.sin(h), Math.sin(a) * Math.cos(h)).multiplyScalar(R), k = i % KINDS;
    m.lookAt(new THREE.Vector3(), at, up).setPosition(at);
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { v.set((x * w) / 2, (y * w) / 4.6, 0).applyMatrix4(m); pos.push(v.x, v.y, v.z); uv.push((x + 1) / 2, (KINDS - 1 - k + 0.01 + ((y + 1) / 2) * 0.98) / KINDS); }
    idx.push(4 * i, 4 * i + 1, 4 * i + 2, 4 * i, 4 * i + 2, 4 * i + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, fog: false, depthWrite: false }));
}
