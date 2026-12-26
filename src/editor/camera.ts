import * as THREE from "three";
import { clamp } from "../core/math";
import type { Pt } from "../map/shapes";
import type { Terrain } from "../world/data";

const TOP = Math.PI / 2 - 0.001;

/** Cámara del editor: gira y se acerca alrededor de un punto del suelo. */
export class Orbit {
  x = 0; z = 0; dist = 140; yaw = 0; pitch = 0.95;
  private ray = new THREE.Raycaster(); private v = new THREE.Vector3(); private ndc = new THREE.Vector2();
  /** Giro al que va la vista al cambiar entre planta y perspectiva. */
  private goal: { yaw: number; pitch: number } | null = null;

  constructor(readonly camera: THREE.PerspectiveCamera, private terrain: Terrain) {}

  get flat() { return (this.goal?.pitch ?? this.pitch) > 1.5; }
  /** Vista de plano, con el norte arriba, o en perspectiva. */
  plan(yes: boolean) { this.goal = yes ? { yaw: 0, pitch: TOP } : { yaw: this.yaw, pitch: 0.95 }; }

  apply(dt: number, limits: { x0: number; z0: number; x1: number; z1: number }) {
    if (this.goal) {
      const k = 1 - Math.exp(-14 * dt), turn = Math.atan2(Math.sin(this.goal.yaw - this.yaw), Math.cos(this.goal.yaw - this.yaw));
      this.yaw += turn * k; this.pitch += (this.goal.pitch - this.pitch) * k;
      if (Math.abs(turn) + Math.abs(this.goal.pitch - this.pitch) < 0.002) { this.yaw = this.goal.yaw; this.pitch = this.goal.pitch; this.goal = null; }
    }
    this.x = clamp(this.x, limits.x0, limits.x1); this.z = clamp(this.z, limits.z0, limits.z1);
    const y = this.terrain.bare(this.x, this.z), c = Math.cos(this.pitch) * this.dist, cam = this.camera;
    cam.position.set(this.x + Math.sin(this.yaw) * c, y + Math.sin(this.pitch) * this.dist, this.z + Math.cos(this.yaw) * c);
    cam.position.y = Math.max(cam.position.y, this.terrain.bare(cam.position.x, cam.position.z) + 1.5);
    // en planta la vertical ya no dice qué es arriba: lo dice el giro
    cam.up.set(-Math.sin(this.yaw) * Math.sin(this.pitch), Math.cos(this.pitch), -Math.cos(this.yaw) * Math.sin(this.pitch));
    cam.lookAt(this.x, y, this.z); cam.updateMatrixWorld(); cam.up.set(0, 1, 0);
  }

  turn(dx: number, dy: number) { this.goal = null; this.yaw -= dx * 0.006; this.pitch = clamp(this.pitch + dy * 0.005, 0.12, TOP); }
  /** Desplazamiento en metros respecto a la vista. */
  slide(right: number, ahead: number) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); this.x += c * right - s * ahead; this.z += -s * right - c * ahead; }

  /** Punto del suelo bajo el cursor. */
  ground(sx: number, sy: number, w: number, h: number): Pt | null {
    this.ray.setFromCamera(this.ndc.set((sx / w) * 2 - 1, 1 - (sy / h) * 2), this.camera);
    const { origin: o, direction: d } = this.ray.ray;
    if (d.y > -0.01) return null;
    let y = this.terrain.bare(this.x, this.z), x = 0, z = 0;
    for (let i = 0; i < 6; i++) { const t = (y - o.y) / d.y; x = o.x + d.x * t; z = o.z + d.z * t; y = this.terrain.bare(x, z) + 0.1; }
    return Math.hypot(x - o.x, z - o.z) > 2500 ? null : [x, z];
  }

  /** Punto bajo el cursor a una altura dada. */
  level(sx: number, sy: number, y: number, w: number, h: number): Pt | null {
    this.ray.setFromCamera(this.ndc.set((sx / w) * 2 - 1, 1 - (sy / h) * 2), this.camera);
    const { origin: o, direction: d } = this.ray.ray, t = (y - o.y) / d.y;
    return t > 0 && t < 2500 ? [o.x + d.x * t, o.z + d.z * t] : null;
  }

  /** Lo primero que tapa la vista, si hay algo. */
  blocked(sx: number, sy: number, w: number, h: number, by: THREE.Object3D) {
    if (!by.visible) return undefined;
    this.ray.setFromCamera(this.ndc.set((sx / w) * 2 - 1, 1 - (sy / h) * 2), this.camera);
    return this.ray.intersectObjects(by.children.filter((o) => o.visible), false)[0];
  }

  /** Mueve el suelo para que `at` quede bajo el cursor. */
  hold(at: Pt, sx: number, sy: number, w: number, h: number) { const now = this.ground(sx, sy, w, h); if (now) { this.x += at[0] - now[0]; this.z += at[1] - now[1]; } }
  zoom(steps: number, sx: number, sy: number, w: number, h: number) {
    const at = this.ground(sx, sy, w, h);
    this.dist = clamp(this.dist * Math.pow(1.18, steps), 8, 1100);
    if (at) { this.apply(0, { x0: -1e6, z0: -1e6, x1: 1e6, z1: 1e6 }); this.hold(at, sx, sy, w, h); }
  }

  /** Posición en pantalla; nulo si queda detrás. */
  screen(x: number, y: number, z: number, w: number, h: number): Pt | null {
    this.v.set(x, y, z).project(this.camera);
    return this.v.z > 1 || this.v.z < -1 ? null : [((this.v.x + 1) / 2) * w, ((1 - this.v.y) / 2) * h];
  }
}
