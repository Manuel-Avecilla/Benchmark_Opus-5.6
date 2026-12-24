import * as THREE from "three";
import { bikeModel } from "./bikes";
import { BOOTS, carModel, LIFTED, OPEN, wheelModel } from "./cars";
import type { Humans } from "./humans";
import { paintOf, SPECS } from "./specs";
import type { Vehicle } from "./vehicle";

/**
 * Acabado de los vehículos: solo se tiñe la chapa, y lo que brilla refleja el horizonte, el cielo y el sol sin mapa de
 * reflexión. El color del cielo sale de la niebla, así que sigue la hora del día.
 */
export function finished(glass: boolean, dents?: THREE.DataTexture) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: glass, depthWrite: !glass, shadowSide: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    if (dents) s.uniforms.uDents = { value: dents };
    s.vertexShader = s.vertexShader
      .replace("void main() {", `attribute vec2 finish; varying float vShine; ${dents ? "uniform highp sampler2D uDents; varying float vHole;" : ""}\nvoid main() { vShine = finish.y;`)
      .replace("#include <color_vertex>", `vColor = vec4(color, 1.0);
        #ifdef USE_BATCHING_COLOR
          vColor.rgb *= mix(vec3(1.0), getBatchingColor(getIndirectIndex(gl_DrawID)).rgb, finish.x);
        #endif
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb *= instanceColor.rgb;
        #endif`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        ${dents ? `int slot = int(getIndirectIndex(gl_DrawID));
        vec4 dent = texelFetch(uDents, ivec2(0, slot), 0), size = texelFetch(uDents, ivec2(1, slot), 0);
        if (dent != vec4(0.0)) {
          vec3 bump = sin(position.yzx * 7.3 + position.zxy * 5.1);
          float front = smoothstep(0.4, 1.0, -position.z / size.x) * dent.x, back = smoothstep(0.4, 1.0, position.z / size.x) * dent.y;
          float left = smoothstep(0.5, 1.0, -position.x / size.y) * dent.z, right = smoothstep(0.5, 1.0, position.x / size.y) * dent.w;
          transformed.z += front * (0.27 + 0.14 * bump.x) - back * (0.27 + 0.14 * bump.x);
          transformed.y += (front + back) * 0.12 * bump.y;
          transformed.x += (left - right) * (0.15 + 0.1 * bump.z);
        }
        // lunas rotas: 1, ventanilla izquierda; 2, parabrisas; 4, ventanilla derecha
        int broken = int(size.w / 10.0); float edge = mod(size.w, 10.0) - 5.0;
        vHole = ((broken & 1) != 0 && normal.x < -0.6) || ((broken & 4) != 0 && normal.x > 0.6) ? edge - position.z : (broken & 2) != 0 && normal.z < -0.25 && abs(normal.x) < 0.6 ? 1.0 : -1.0;
        // calcinado: todo negro y sin brillo
        if (size.z > 0.5) { vColor.rgb = vColor.rgb * 0.05 + vec3(0.012 + 0.02 * fract(sin(dot(floor(position * 9.0), vec3(12.9, 78.2, 37.7))) * 4375.5)); vShine *= 0.06; }` : ""}`);
    s.fragmentShader = s.fragmentShader.replace("void main() {", `varying float vShine; ${glass && dents ? "varying float vHole;" : ""}\nvoid main() { ${glass && dents ? "if (vHole > 0.0) discard;" : ""}`).replace("#include <opaque_fragment>", `
      vec3 eye = normalize(vViewPosition), ray = reflect(-eye, normal);
      float up = inverseTransformDirection(ray, viewMatrix).y, rim = pow(1.0 - max(dot(eye, normal), 0.0), 3.0);
      vec3 sky = vec3(0.6);
      #ifdef USE_FOG
        sky = fogColor;
      #endif
      sky = mix(sky * vec3(0.3, 0.28, 0.25), mix(sky, sky * vec3(0.5, 0.68, 1.0), clamp(up * 1.6, 0.0, 1.0)), smoothstep(-0.06, 0.05, up));
      outgoingLight += sky * (0.025 + 0.36 * rim) * vShine;
      #if NUM_DIR_LIGHTS > 0
        float glint = pow(max(dot(ray, directionalLights[0].direction), 0.0), 90.0) * vShine * 0.9;
        outgoingLight += directionalLights[0].color * glint * 0.4;
        ${glass ? "diffuseColor.a = clamp(0.4 + rim * 0.5 + glint, 0.0, 0.95);" : ""}
      #endif
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `vehicle${glass}${!!dents}`;
  return m;
}

/** Todos los modelos en una sola llamada de dibujo; cada uno se descarta por su cuenta si no se ve. */
class Batch {
  readonly mesh: THREE.BatchedMesh;
  private ids = new Map<string, number>();
  private slots: number[] = [];
  private n = 0;
  private c = new THREE.Color();

  constructor(models: Map<string, THREE.BufferGeometry>, material: THREE.Material, readonly max: number) {
    const total = [...models.values()].reduce((a, g) => a + g.attributes.position.count, 0);
    this.mesh = new THREE.BatchedMesh(max, total, 0, material);
    this.mesh.sortObjects = false; this.mesh.frustumCulled = false;
    for (const [kind, g] of models) { const id = this.mesh.addGeometry(g); this.ids.set(kind, id); this.mesh.getBoundingSphereAt(id, new THREE.Sphere()); }
    const first = this.ids.values().next().value!;
    for (let i = 0; i < max; i++) { this.slots.push(this.mesh.addInstance(first)); this.mesh.setVisibleAt(i, false); }
    this.mesh.setColorAt(0, this.c);
  }

  begin() { this.n = 0; }
  /** Devuelve la posición ocupada, o −1 si está lleno. */
  put(kind: string, m: THREE.Matrix4, color: number, dim = 1) {
    if (this.n >= this.max) return -1;
    const i = this.slots[this.n++];
    this.mesh.setGeometryIdAt(i, this.ids.get(kind)!); this.mesh.setMatrixAt(i, m); this.mesh.setColorAt(i, this.c.setHex(color).multiplyScalar(dim)); this.mesh.setVisibleAt(i, true);
    return i;
  }
  end() { for (let i = this.n; i < this.max && this.mesh.getVisibleAt(this.slots[i]); i++) this.mesh.setVisibleAt(this.slots[i], false); this.mesh.visible = this.n > 0; }
}

let far: Map<string, THREE.BufferGeometry> | undefined;
/** Vehículos lejanos y coches de relleno: modelo ligero en una llamada. */
export function distantFleet(max: number) {
  far ??= new Map(Object.keys(SPECS).map((k) => [k, SPECS[k].bike ? bikeModel(k, false) : carModel(k, false).body]));
  const b = new Batch(far, finished(false), max);
  b.mesh.castShadow = true;
  return b;
}

const MAX = 110, FAR = 170, FINE = 14, CLOSE = 26;

/** Dibuja los vehículos: los más próximos al detalle y el resto con el modelo ligero. */
export class VehicleRenderer {
  readonly group = new THREE.Group();
  private bodies: Batch; private panes: Batch; private rest = distantFleet(MAX);
  private wheels = new Map<string, THREE.InstancedMesh>();
  private data = new Float32Array(MAX * 8);
  private dents = new THREE.DataTexture(this.data, 2, MAX, THREE.RGBAFormat, THREE.FloatType);
  private m = new THREE.Matrix4(); private w = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, "YXZ"); private e2 = new THREE.Euler(0, 0, 0, "YXZ");
  private p = new THREE.Vector3(); private s = new THREE.Vector3(1, 1, 1); private c = new THREE.Color();

  constructor() {
    const bodies = new Map<string, THREE.BufferGeometry>(), panes = new Map<string, THREE.BufferGeometry>();
    for (const kind of [...Object.keys(SPECS), OPEN, ...[...BOOTS].map((k) => k + LIFTED)]) {
      if (SPECS[kind]?.bike) { bodies.set(kind, bikeModel(kind, true)); continue; }
      const { body, glass } = carModel(kind, true);
      bodies.set(kind, body); panes.set(kind, glass!);
    }
    this.bodies = new Batch(bodies, finished(false, this.dents), MAX); this.panes = new Batch(panes, finished(true, this.dents), MAX);
    this.bodies.mesh.castShadow = true; this.panes.mesh.renderOrder = 1;
    this.group.add(this.bodies.mesh, this.panes.mesh, this.rest.mesh);
    const mat = finished(false);
    for (const rim of ["llanta", "chapa", "moto", "radios"] as const) { const w = new THREE.InstancedMesh(wheelModel(rim), mat, MAX * 4); w.frustumCulled = false; w.setColorAt(0, this.c.setHex(0xffffff)); this.wheels.set(rim, w); this.group.add(w); }
  }

  draw(list: Vehicle[], humans: Humans, eye: THREE.Vector3) {
    const all = [this.bodies, this.panes, this.rest];
    for (const b of all) b.begin();
    for (const w of this.wheels.values()) w.count = 0;
    const seen = list.map((v) => ({ v, d: Math.hypot(v.x - eye.x, v.z - eye.z) })).filter((o) => o.d < FAR).sort((a, b) => a.d - b.d);
    for (const [i, { v, d }] of seen.entries()) {
      const s = v.spec, hurt = v.dents.some((k) => k > 0), fine = v.player || (s.bike ? d < 18 : (i < FINE && d < CLOSE + s.length) || ((hurt || v.open || v.boot || v.broken) && d < 90)), color = v.wreck ? 0x16130f : paintOf(v.kind, v.paint), dim = 1 - v.damage * 0.35, model = v.open ? OPEN : v.boot ? v.kind + LIFTED : v.kind;
      this.m.compose(this.p.set(v.x, v.y + v.hop, v.z), this.q.setFromEuler(this.e.set(v.pitch, v.heading, v.roll + v.lean + v.tumble * Math.min(1, v.hop * 0.5))), this.s.set(1, 1, 1));
      if (fine) {
        this.dent(this.bodies.put(model, this.m, color, dim), v);
        // los cristales van en su propio lote: ocupan la misma posición si se llenan en el mismo orden
        if (!s.bike && !v.wreck) this.dent(this.panes.put(model, this.m, 0xffffff), v);
      } else this.rest.put(v.kind, this.m, color, dim);
      if (fine) this.roll(v);
      if ((v.driver ?? v.corpse) && (d < 60 || s.bike)) {
        this.p.set(...s.seat).applyMatrix4(this.m);
        humans.draw(this.p.x, this.p.y, this.p.z, v.heading, (v.driver ?? v.corpse)!, v.driver && (v.keys || s.bike) ? s.pose ?? "drive" : "slump", s.pedal && s.pose === "pedal" ? v.crank : v.steer, Math.abs(v.vf), s.bike ? v.lean : 0);
      }
      if (v.mate && d < 45) { this.p.set(-s.seat[0], s.seat[1], s.seat[2]).applyMatrix4(this.m); humans.draw(this.p.x, this.p.y, this.p.z, v.heading, v.mate, "seat"); }
    }
    for (const b of all) b.end();
    this.dents.needsUpdate = true;
    for (const w of this.wheels.values()) { w.visible = w.count > 0; w.instanceMatrix.needsUpdate = true; if (w.instanceColor) w.instanceColor.needsUpdate = true; }
  }

  private dent(slot: number, v: Vehicle) {
    if (slot >= 0) this.data.set([...v.dents, v.spec.length / 2, v.spec.width / 2, v.wreck ? 1 : 0, v.broken * 10 + v.spec.seat[2] + 5.2], slot * 8);
  }
  private roll(v: Vehicle) {
    const s = v.spec, wheel = this.wheels.get(s.rim ?? "llanta")!, tyre = s.tyre ?? 0.19;
    for (const z of [-s.axle, s.axle]) for (const x of s.bike ? [0] : [tyre / 2 - s.width / 2 + 0.045, s.width / 2 - tyre / 2 - 0.045]) {
      this.w.makeRotationFromEuler(this.e2.set(-v.spin, z < 0 ? -v.steer * 0.45 : 0, 0)).scale(this.s.set(tyre, s.wheel, s.wheel)).setPosition(x, s.wheel, z).premultiply(this.m);
      wheel.setColorAt(wheel.count, this.c.setHex(v.wreck ? 0x1c1815 : 0xffffff)); wheel.setMatrixAt(wheel.count++, this.w);
    }
  }
}
