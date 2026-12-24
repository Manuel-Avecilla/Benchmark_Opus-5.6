import * as THREE from "three";
import type { Vehicle } from "../actors/vehicle";
import { NIGHT } from "./daylight";

const MAX = 110, FAR = 190;

/** Mancha de luz sobre el suelo: se suma a lo que hay debajo y desaparece de día. */
export function glowMaterial() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!, r = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  r.addColorStop(0, "#fff"); r.addColorStop(0.35, "#8a8a8a"); r.addColorStop(1, "#000");
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uNight = NIGHT;
    // la niebla, en una mezcla aditiva, tiene que apagar y no aclarar
    s.fragmentShader = s.fragmentShader.replace("void main() {", "uniform float uNight;\nvoid main() {").replace("#include <fog_fragment>", "#ifdef USE_FOG\ngl_FragColor.rgb *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);\n#endif\ngl_FragColor.rgb *= uNight;");
  };
  return mat;
}

/** Cuadro con textura completa y un color: esquinas en orden. */
export function glowQuad(corners: number[][], color: number, k = 1) {
  const c = new THREE.Color(color).multiplyScalar(k), g = new THREE.BufferGeometry(), at = [0, 1, 2, 0, 2, 3], uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
  g.setAttribute("position", new THREE.Float32BufferAttribute(at.flatMap((i) => corners[i]), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(at.flatMap((i) => uv[i]), 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(at.flatMap(() => [c.r, c.g, c.b]), 3));
  return g;
}
export function joinGlow(parts: THREE.BufferGeometry[]) {
  const out = new THREE.BufferGeometry();
  for (const [name, n] of [["position", 3], ["uv", 2], ["color", 3]] as const) out.setAttribute(name, new THREE.Float32BufferAttribute(parts.flatMap((p) => [...p.attributes[name].array]), n));
  return out;
}

/** Faros y pilotos de los vehículos con conductor, y las dos luces de verdad: los faros del jugador y la farola más próxima. */
export class NightLights {
  readonly group = new THREE.Group();
  private cars: THREE.InstancedMesh;
  private beam = new THREE.SpotLight(0xfff0cf, 0, 46, 0.52, 0.6, 1.1);
  private lamp = new THREE.PointLight(0xffc98a, 0, 17, 1.2);
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, "YXZ"); private p = new THREE.Vector3(); private s = new THREE.Vector3();

  constructor() {
    // medidas de un coche de 1 × 1 m; cada instancia lo estira al suyo
    const face = (x: number, z: number, color: number, r: number, k: number) => glowQuad([[x - r, 0.62 - r * 1.6, z], [x + r, 0.62 - r * 1.6, z], [x + r, 0.62 + r * 1.6, z], [x - r, 0.62 + r * 1.6, z]], color, k);
    const geo = joinGlow([
      ...[-0.34, 0.34].flatMap((x) => [face(x, -0.52, 0xfff2d0, 0.2, 1.2), face(x, 0.52, 0xff2a14, 0.15, 1)]),
      glowQuad([[-1.6, 0.06, -4.2], [1.6, 0.06, -4.2], [1.2, 0.06, -0.3], [-1.2, 0.06, -0.3]], 0xffe9bd, 0.42),
    ]);
    const mat = glowMaterial();
    mat.side = THREE.DoubleSide;
    this.cars = new THREE.InstancedMesh(geo, mat, MAX);
    this.cars.frustumCulled = false;
    this.group.add(this.cars, this.beam, this.beam.target, this.lamp);
  }

  draw(list: Vehicle[], own: Vehicle | null, lamp: { x: number; y: number; z: number; d: number } | null, eye: THREE.Vector3, flash: { x: number; y: number; z: number; k: number }) {
    const night = NIGHT.value;
    let n = 0;
    if (night > 0.02) for (const v of list) {
      if (!v.driver || v.spec.pedal || n >= MAX || Math.hypot(v.x - eye.x, v.z - eye.z) > FAR) continue;
      this.m.compose(this.p.set(v.x, v.y, v.z), this.q.setFromEuler(this.e.set(v.pitch, v.heading, 0)), this.s.set(v.spec.width, (v.spec.lamp ?? 0.62) / 0.62, v.spec.length));
      this.cars.setMatrixAt(n++, this.m);
    }
    this.cars.count = n; this.cars.visible = n > 0; this.cars.instanceMatrix.needsUpdate = true;
    // las luces siguen en la escena aunque estén apagadas: quitarlas obligaría a recompilar todos los materiales
    this.beam.intensity = own && !own.spec.pedal ? night * 60 : 0;
    if (own) {
      this.beam.position.set(own.x + own.fx * own.spec.length * 0.4, own.y + 1, own.z + own.fz * own.spec.length * 0.4);
      this.beam.target.position.set(own.x + own.fx * 20, own.y - 0.5, own.z + own.fz * 20);
    }
    // se apaga al llegar a medio camino de la siguiente, donde cambia de farola
    this.lamp.intensity = lamp ? night * 26 * Math.max(0, 1 - lamp.d / 13.5) : 0;
    if (lamp) this.lamp.position.set(lamp.x, lamp.y, lamp.z);
    // un disparo o una explosión toman prestada la luz de la farola: añadir otra encarecería todos los materiales
    const blast = flash.k > 0.01;
    if (blast) { this.lamp.position.set(flash.x, flash.y, flash.z); this.lamp.intensity = flash.k ** 2 * (flash.k > 0.35 ? 260 : 70); }
    this.lamp.distance = blast && flash.k > 0.35 ? 38 : 17; this.lamp.color.setHex(blast ? 0xffa04a : 0xffc98a);
  }
}
