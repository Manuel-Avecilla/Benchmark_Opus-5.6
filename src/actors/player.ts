import { damp, dampAngle } from "../core/math";
import type { World } from "../world/world";
import { cadence, flinch, type Look } from "./humans";

/** Protagonista: hombre con cazadora ocre, original del juego. */
export const HERO: Look = { skin: 0xc98f66, hair: 0x20160f, top: 0x8a5a24, legs: 0x2b3448, shoes: 0x4a2f1d, tall: 1.02 };
const R = 0.34;

export class Player {
  x = 0; y = 0; z = 0; heading = 0; speed = 0; phase = 0;
  private vy = 0;
  grounded = true;
  /** Segundos que le quedan en el suelo tras una explosión, y cuánto se le ve caído. */
  down = 0; low = 0;
  /** Salud de 0 a 100: sin golpes durante unos segundos, se recupera. `dead` cuenta los segundos desde que cae. */
  hp = 100; dead = 0; unhurt = 9;
  /** Segundos sin poder recibir daño, y de dónde vino el último. */
  safe = 0; from = 0;
  onHurt: (amount: number) => void = () => {};
  private vx = 0; private vz = 0;

  place(x: number, z: number, heading: number, world: World, y = -Infinity) {
    this.x = x; this.z = z; this.heading = heading; this.speed = 0; this.vy = this.down = this.low = 0; this.grounded = true;
    world.walls.push(this, R, y);
    this.y = world.terrain.height(this.x, this.z, y);
  }

  heal() { this.hp = 100; this.dead = this.down = this.low = 0; this.unhurt = 9; this.safe = 1; }
  /** Paso del tiempo para la salud, también al volante. */
  rest(dt: number) { this.safe -= dt; this.unhurt += dt; if (this.dead) this.dead += dt; else if (this.unhurt > 7) this.hp = Math.min(100, this.hp + 9 * dt); }
  /** Recibe daño desde un punto. */
  hurt(amount: number, x = this.x, z = this.z) {
    if (this.dead || this.safe > 0) return;
    this.hp = Math.max(0, this.hp - amount); this.unhurt = 0; this.from = Math.atan2(-(x - this.x), -(z - this.z));
    flinch(HERO, Math.min(1, 0.35 + amount / 25)); this.onHurt(amount);
    if (this.hp <= 0) { this.dead = 0.001; this.speed = 0; if (this.down <= 0) { const d = Math.hypot(this.x - x, this.z - z) || 1; this.vx = ((this.x - x) / d) * 1.6; this.vz = ((this.z - z) / d) * 1.6; this.vy = 0; } }
  }
  /** Una explosión lo tira al suelo; se levanta solo, si sigue vivo. */
  knock(vx: number, vz: number, vy: number) { this.vx = vx; this.vz = vz; this.vy = vy; this.down = 1.9; this.speed = 0; this.grounded = false; }

  /** `mx`, `mz`: dirección deseada en el mundo, ya relativa a la cámara. Con `face`, camina sin dejar de mirar a ese rumbo. */
  step(dt: number, mx: number, mz: number, run: boolean, jump: boolean, world: World, face?: number) {
    this.rest(dt);
    if (this.dead) this.down = 1;
    this.low = damp(this.low, this.down > 0.45 ? 1 : 0, this.down > 0.45 ? 10 : 5, dt);
    if (this.down > 0) {
      this.down -= dt; this.vy -= 13 * dt;
      this.x += this.vx * dt; this.z += this.vz * dt; this.y += this.vy * dt;
      world.walls.push(this, R, this.y);
      const ground = world.terrain.height(this.x, this.z, this.y);
      if (this.y <= ground) { this.y = ground; this.vy = 0; this.grounded = true; this.vx *= 1 - 5 * dt; this.vz *= 1 - 5 * dt; }
      return;
    }
    const want = Math.hypot(mx, mz) > 0.1 ? (face !== undefined ? 2.2 : run ? 6.4 : 2.4) : 0;
    this.speed = damp(this.speed, want, want ? 8 : 12, dt);
    if (face !== undefined) this.heading = dampAngle(this.heading, face, 22, dt);
    else if (want) this.heading = dampAngle(this.heading, Math.atan2(-mx, -mz), 11, dt);
    const way = face !== undefined && want ? Math.atan2(-mx, -mz) : this.heading, back = Math.cos(way - this.heading) < -0.1 ? -1 : 1;
    this.x -= Math.sin(way) * this.speed * dt;
    this.z -= Math.cos(way) * this.speed * dt;
    world.walls.push(this, R, this.y);
    const ground = world.terrain.height(this.x, this.z, this.y);
    if (this.grounded && jump) { this.vy = 4.6; this.grounded = false; }
    if (this.grounded) this.y = damp(this.y, ground, 18, dt);
    else {
      this.vy -= 13 * dt;
      this.y += this.vy * dt;
      if (this.y <= ground) { this.y = ground; this.vy = 0; this.grounded = true; }
    }
    this.phase += back * this.speed * dt * cadence(this.speed);
  }
}
