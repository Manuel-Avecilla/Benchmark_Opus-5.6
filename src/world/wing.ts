import * as THREE from "three";
import type { V3 } from "../actors/shape";
import type { Room } from "./interiors";

/** Fachada que sale en ángulo de la del local: su arranque, hacia dónde corre y hacia dónde mira, en los ejes del local. */
export class Wing {
  private spin: number;
  constructor(private r: Room, private o: [number, number], private d: [number, number], private n: [number, number]) { this.spin = Math.atan2(-d[1], d[0]); }
  at(s: number, out: number): [number, number] { return [this.o[0] + this.d[0] * s + this.n[0] * out, this.o[1] + this.d[1] * s + this.n[1] * out]; }
  slab(s0: number, s1: number, y0: number, y1: number, out: number, color: number, shine = 0.1) { const [x, z] = this.at((s0 + s1) / 2, out / 2); this.r.outside.add(new THREE.BoxGeometry(s1 - s0, y1 - y0, out).rotateY(this.spin).translate(x, (y0 + y1) / 2, z), [color, 0, shine]); }
  panel(s: number, y: number, w: number, h: number, cell: number[], out: number, glow = 1) { const [x, z] = this.at(s, out), u: V3 = [this.n[1] * w, 0, -this.n[0] * w]; this.r.prints.quad([x - u[0] / 2, y, z - u[2] / 2], u, [0, h, 0], cell, glow); }
}
