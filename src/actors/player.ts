import { damp, dampAngle } from "../core/math";
import type { World } from "../world/world";
import { cadence, flinch, type Look, shock } from "./humans";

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
  /** Aliento de 0 a 100: se gasta al correr, saltar o pedalear fuerte. Agotado, tiene que recuperar un poco para volver a correr. */
  stamina = 100; winded = false; private rested = 0;
  /** Segundos sin poder recibir daño, y de dónde vino el último. */
  safe = 0; from = 0;
  /** Segundos desde que lo detienen. */
  busted = 0;
  /** El último aturdimiento fue por una descarga. */
  volts = false;
  /** Porrazos recientes, segundos de tambaleo y hasta que se le puede volver a aturdir. */
  private dizzy = 0; private stagger = 0; private numb = 0;
  onHurt: (amount: number) => void = () => {}; onStun: () => void = () => {};
  /** Fuera de juego: abatido o detenido. */
  get out() { return this.dead > 0 || this.busted > 0; }
  /** En el suelo y sin control por una descarga o a golpes de porra. */
  get stunned() { return this.down > 0 && this.numb > 0; }
  private vx = 0; private vz = 0;

  place(x: number, z: number, heading: number, world: World, y = -Infinity) {
    this.x = x; this.z = z; this.heading = heading; this.speed = 0; this.vy = this.down = this.low = 0; this.grounded = true;
    world.walls.push(this, R, y);
    this.y = world.terrain.height(this.x, this.z, y);
  }

  heal() { this.hp = this.stamina = 100; this.winded = false; this.dead = this.busted = this.down = this.low = this.dizzy = this.stagger = this.numb = 0; this.unhurt = 9; this.safe = 1; }
  /** Paso del tiempo para la salud, también al volante. */
  rest(dt: number) { this.safe -= dt; if ((this.rested += dt) > 0.7 && !this.out) { this.stamina = Math.min(100, this.stamina + 16 * dt); if (this.stamina > 30) this.winded = false; } this.unhurt += dt; this.numb -= dt; this.stagger -= dt; this.dizzy = Math.max(0, this.dizzy - dt * 0.15); if (this.busted) this.busted += dt; if (this.dead) this.dead += dt; else if (this.unhurt > 7) this.hp = Math.min(100, this.hp + 9 * dt); }
  /** Gasta aliento; dice si le quedaba. */
  spend(amount: number) {
    if (this.winded) return false;
    this.stamina = Math.max(0, this.stamina - amount); this.rested = 0;
    if (!this.stamina) this.winded = true;
    return true;
  }
  /** Recibe daño desde un punto. */
  hurt(amount: number, x = this.x, z = this.z) {
    if (this.out || this.safe > 0) return;
    this.hp = Math.max(0, this.hp - amount); this.unhurt = 0; this.from = Math.atan2(-(x - this.x), -(z - this.z));
    flinch(HERO, Math.min(1, 0.35 + amount / 25)); this.onHurt(amount);
    if (this.hp <= 0) { this.dead = 0.001; this.speed = 0; if (this.down <= 0) { const d = Math.hypot(this.x - x, this.z - z) || 1; this.vx = ((this.x - x) / d) * 1.6; this.vz = ((this.z - z) / d) * 1.6; this.vy = 0; } }
  }
  /** Descarga o porrazo que lo deja en el suelo. Al levantarse tiene un respiro antes de que puedan repetirlo. */
  stun(seconds: number, volts: boolean) {
    if (this.out || this.safe > 0 || this.numb > 0) return;
    this.down = seconds; this.numb = seconds + 2.5; this.vx = this.vz = this.speed = this.dizzy = 0;
    this.volts = volts; if (volts) shock(HERO, seconds); this.onStun();
  }
  /** Un porrazo lo frena; al tercero seguido, cae. */
  club() { this.stagger = 0.45; if (++this.dizzy > 2.4) this.stun(2, false); }
  /** Lo esposan: se queda en pie, quieto. */
  arrest(heading: number) { this.busted = 0.001; this.down = this.speed = 0; this.heading = heading; shock(HERO, 0); }
  /** Una explosión lo tira al suelo; se levanta solo, si sigue vivo. */
  knock(vx: number, vz: number, vy: number) { if (this.busted) return; this.vx = vx; this.vz = vz; this.vy = vy; this.down = 1.9; this.speed = 0; this.grounded = false; }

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
    const moving = Math.hypot(mx, mz) > 0.1;
    run = run && moving && face === undefined && this.spend(8.5 * dt);
    const want = moving ? (face !== undefined ? 2.2 : run ? 6.4 : 2.4) * (this.stagger > 0 ? 0.35 : 1) : 0;
    this.speed = damp(this.speed, want, want ? 8 : 12, dt);
    if (face !== undefined) this.heading = dampAngle(this.heading, face, 22, dt);
    else if (want) this.heading = dampAngle(this.heading, Math.atan2(-mx, -mz), 11, dt);
    const way = face !== undefined && want ? Math.atan2(-mx, -mz) : this.heading, back = Math.cos(way - this.heading) < -0.1 ? -1 : 1;
    this.x -= Math.sin(way) * this.speed * dt;
    this.z -= Math.cos(way) * this.speed * dt;
    world.walls.push(this, R, this.y);
    const ground = world.terrain.height(this.x, this.z, this.y);
    if (this.grounded && jump && this.spend(7)) { this.vy = 4.6; this.grounded = false; }
    if (this.grounded) this.y = damp(this.y, ground, 18, dt);
    else {
      this.vy -= 13 * dt;
      this.y += this.vy * dt;
      if (this.y <= ground) { this.y = ground; this.vy = 0; this.grounded = true; }
    }
    this.phase += back * this.speed * dt * cadence(this.speed);
  }
}
