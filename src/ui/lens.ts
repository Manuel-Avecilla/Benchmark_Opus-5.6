import * as THREE from "three";
import { clamp, damp } from "../core/math";

/** Lo que manda en la imagen en cada fotograma. */
export interface Mood { /** Velocidad al volante, en m/s. */ speed: number; /** Aturdido por una descarga. */ volts: boolean; /** Sin aliento. */ tired: boolean; /** Con las manos en un delito. */ guilty: boolean }

/** Cercanía de la cámara: cuánto se separa a pie y al volante. */
export const RANGES = [{ name: "Cámara cercana", foot: 0.7, car: 0.74 }, { name: "Cámara media", foot: 1, car: 1 }, { name: "Cámara lejana", foot: 1.6, car: 1.5 }];
/** Metros por segundo a los que empieza el efecto de velocidad y a los que es completo. */
const FAST = [19, 42], HOLD = 2.4;
const CALM = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0.3 : 1;

/** Efectos de la cámara: temblor, viñetas de color y desenfoque de los lados con la velocidad. */
export class Lens {
  /** De 0 a 1, lo que pide la velocidad. */
  rush = 0;
  private tremor = 0; private white = 0; private held = 0; private clock = 0;
  private shown = new Map<string, number>();
  private shot: THREE.FramebufferTexture | null = null; private size = new THREE.Vector2();
  readonly blur: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor() {
    const g = new THREE.BufferGeometry(), uniforms = { shot: { value: null as THREE.Texture | null }, k: { value: 0 } };
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    // se dibuja lo último: copia lo ya pintado y lo repite corrido hacia el centro, solo por los lados
    this.blur = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, uniforms,
      vertexShader: "varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: `varying vec2 vUv; uniform sampler2D shot; uniform float k;
        void main() {
          vec2 d = vUv - vec2(0.5, 0.47);
          float edge = smoothstep(0.2, 0.52, length(d * vec2(1.0, 0.62)));
          if (edge < 0.01) discard;
          vec2 step = d * edge * k * 0.017;
          // el arranque al azar evita que se vean copias sueltas
          float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
          vec3 c = vec3(0.0);
          for (int i = 0; i < 8; i++) c += texture2D(shot, vUv - step * (float(i) + n)).rgb;
          gl_FragColor = vec4(c / 8.0, min(1.0, edge * k * 2.5));
        }`,
    }));
    this.blur.renderOrder = 1e6; this.blur.frustumCulled = false; this.blur.visible = false;
    this.blur.onBeforeRender = (renderer) => {
      const { x, y } = renderer.getDrawingBufferSize(this.size), w = Math.floor(x), h = Math.floor(y);
      if (!this.shot || this.shot.image.width !== w || this.shot.image.height !== h) { this.shot?.dispose(); this.shot = new THREE.FramebufferTexture(w, h); this.shot.minFilter = this.shot.magFilter = THREE.LinearFilter; uniforms.shot.value = this.shot; }
      renderer.copyFramebufferToTexture(this.shot);
    };
  }

  reset() { this.rush = this.tremor = this.white = this.held = 0; this.blur.visible = false; for (const id of this.shown.keys()) this.veil(id, 0); }
  /** Una explosión a tantos metros. */
  blast(away: number) { const k = clamp(1.25 - away / 60, 0, 1); this.tremor = Math.max(this.tremor, k); this.white = Math.max(this.white, k); }
  /** Un delito de guante blanco: los bordes se oscurecen un momento. */
  crime() { this.held = HOLD; }

  private veil(id: string, k: number) { if (this.shown.get(id) === k) return; this.shown.set(id, k); document.getElementById(id)!.style.opacity = k.toFixed(3); }

  update(dt: number, m: Mood) {
    this.clock += dt; this.held -= dt;
    this.tremor = Math.max(m.volts ? 0.3 : 0, this.tremor - dt * 0.85); this.white = Math.max(0, this.white - dt * 1.3);
    this.rush = damp(this.rush, clamp((m.speed - FAST[0]) / (FAST[1] - FAST[0]), 0, 1), 3, dt);
    const ease = (id: string, on: boolean, rate: number) => { const to = Number(on), k = damp(this.shown.get(id) ?? 0, to, rate, dt); this.veil(id, Math.abs(k - to) < 0.03 ? to : k); };
    this.veil("flash", this.white ** 1.5);
    // la descarga parpadea; el cansancio y el delito entran y salen despacio
    this.veil("stun", m.volts ? 0.75 + 0.25 * Math.sin(this.clock * 21) * Math.sin(this.clock * 7) : Math.max(0, (this.shown.get("stun") ?? 0) - dt * 2.5));
    ease("tired", m.tired, 2.2); ease("cold", m.tired, 2.2); ease("guilty", m.guilty || this.held > 0, m.guilty || this.held > 0 ? 5 : 2);
    this.blur.visible = this.rush > 0.03; this.blur.material.uniforms.k.value = this.rush;
  }

  /** Sacude la cámara ya colocada: ondas de varias frecuencias, igual a cualquier número de FPS. */
  shake(camera: THREE.Camera, extra: number) {
    const k = Math.max(this.tremor ** 1.6, extra * 0.5) * CALM, t = this.clock, wave = (a: number, b: number, c: number) => Math.sin(t * a + c) * 0.6 + Math.sin(t * b + c * 2.7) * 0.4;
    if (k < 0.002) return;
    camera.rotateX(wave(61, 97, 0) * k * 0.034); camera.rotateY(wave(53, 89, 1.9) * k * 0.034); camera.rotateZ(wave(47, 71, 4.1) * k * 0.026);
  }
}
