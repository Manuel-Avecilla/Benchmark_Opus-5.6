import { clamp, damp, dampAngle } from "../core/math";
import type { World } from "../world/world";
import type { Look } from "./humans";

/** Protagonista: hombre con cazadora ocre, original del juego. */
export const HERO: Look = { skin: 0xc98f66, hair: 0x20160f, top: 0x8a5a24, legs: 0x2b3448, tall: 1.02 };
const R = 0.34;

export class Player {
  x = 0; y = 0; z = 0; heading = 0; speed = 0; phase = 0;
  private vy = 0;
  grounded = true;

  place(x: number, z: number, heading: number, world: World, y = -Infinity) {
    this.x = x; this.z = z; this.heading = heading; this.speed = 0; this.vy = 0;
    world.walls.push(this, R, y);
    this.y = world.terrain.height(this.x, this.z, y);
  }

  /** `mx`, `mz`: dirección deseada en el mundo, ya relativa a la cámara. */
  step(dt: number, mx: number, mz: number, run: boolean, jump: boolean, world: World) {
    const want = Math.hypot(mx, mz) > 0.1 ? (run ? 6.4 : 2.4) : 0;
    this.speed = damp(this.speed, want, want ? 8 : 12, dt);
    if (want) this.heading = dampAngle(this.heading, Math.atan2(-mx, -mz), 11, dt);
    this.x -= Math.sin(this.heading) * this.speed * dt;
    this.z -= Math.cos(this.heading) * this.speed * dt;
    world.walls.push(this, R, this.y);
    const ground = world.terrain.height(this.x, this.z, this.y);
    if (this.grounded && jump) { this.vy = 4.6; this.grounded = false; }
    if (this.grounded) this.y = damp(this.y, ground, 18, dt);
    else {
      this.vy -= 13 * dt;
      this.y += this.vy * dt;
      if (this.y <= ground) { this.y = ground; this.vy = 0; this.grounded = true; }
    }
    this.phase += this.speed * dt * (run ? 1.9 : 2.7);
  }

  get stride() { return this.grounded ? clamp(this.speed / 6.4, 0, 1) : 0.8; }
}
