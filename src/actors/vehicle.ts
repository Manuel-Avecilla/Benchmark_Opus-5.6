import { clamp, damp, lerp } from "../core/math";
import type { World } from "../world/world";
import { Surface } from "../world/data";
import type { Look } from "./humans";
import { SPECS, type Spec } from "./specs";

export interface Controls { gas: number; steer: number; brake: boolean }

/** Conducción arcade: velocidad longitudinal y lateral, con adherencia que se pierde con el freno de mano. */
export class Vehicle {
  readonly spec: Spec;
  heading: number;
  vf = 0; // avance
  vl = 0; // deslizamiento lateral hacia la derecha
  steer = 0;
  /** Giro de los pedales. */
  crank = 0;
  y = 0; pitch = 0; roll = 0; spin = 0; lean = 0;
  damage = 0;
  /** Abolladuras de 0 a 1: delante, detrás, izquierda y derecha. */
  readonly dents: [number, number, number, number] = [0, 0, 0, 0];
  driver: Look | null = null;
  /** Quien va al lado. */
  mate: Look | null = null;
  /** Con la sirena y las luces puestas. */
  siren = false;
  /** Cuánto patinan las ruedas, en m/s, y si es sobre tierra o hierba. */
  slip = 0; loose = false;
  /** Conductor abatido que sigue en su asiento. */
  corpse: Look | null = null;
  /** Segundos ardiendo antes de explotar; una vez calcinado, los que le quedan de fuego. */
  burn = 0; wreck = false;
  /** Salto de una explosión: altura, velocidad vertical y vuelco, que se deshace al caer. */
  hop = 0; vh = 0; tumble = 0;
  player = false;
  /** Puertas traseras reventadas. */
  open = false;
  parked = true;
  /** Cerrado con llave, y si quien lo conduce puede arrancarlo; sin llaves hay que hacer el puente. */
  locked = false; keys = true;
  /** Lunas rotas: 1, ventanilla izquierda; 2, parabrisas; 4, ventanilla derecha. */
  broken = 0;
  /** Maletero forzado. */
  boot = false;
  /** Segundos que le quedan a la alarma, y si algo lo acaba de golpear. */
  alarm = 0; rattled = false;
  touched = false;
  /** No desaparece por lejos que quede. */
  kept = false;
  private offsets: number[];
  impact = 0; // golpe del último paso, para sonido y daños

  constructor(readonly kind: string, readonly paint: number, public x: number, public z: number, heading: number) {
    this.spec = SPECS[kind];
    this.heading = heading;
    // tantos como hagan falta para no dejar huecos en los vehículos largos
    const o = this.spec.length / 2 - this.radius, n = Math.max(this.spec.bike ? 2 : 3, Math.ceil(this.spec.length / (this.radius * 2)));
    this.offsets = Array.from({ length: n }, (_, i) => o - (2 * o * i) / (n - 1));
  }

  /** Aparcado por su dueño: cerrado y sin llaves. */
  shut() { this.locked = !this.spec.bike; this.keys = !!this.spec.pedal; return this; }

  get fx() { return -Math.sin(this.heading); }
  get fz() { return -Math.cos(this.heading); }
  get radius() { return this.spec.width / 2 + 0.06; }
  get speed() { return Math.hypot(this.vf, this.vl); }
  /** Centros de los círculos con los que choca, de delante a atrás. */
  circles() {
    return this.offsets;
  }

  step(dt: number, c: Controls, world: World) {
    this.impact = 0;
    const s = this.spec, surface = world.terrain.surface(this.x, this.z, this.y);
    const rough = surface === Surface.Base || surface === Surface.Wild || surface === Surface.Grass || surface === Surface.Meadow || surface === Surface.Straw || surface === Surface.Track ? 0.62 : 1;
    // en bicicleta, el esfuerzo limita la velocidad: c.gas < 1 es pedalear tranquilo
    const max = s.top * rough * (1 - this.damage * 0.35) * (s.pedal && c.gas > 0 ? c.gas : 1);
    // acelerar, frenar o dar marcha atrás según el sentido de la marcha
    if (c.gas > 0) this.vf += (this.vf < 0 ? 16 : s.power * (1 - clamp(this.vf / max, 0, 1) ** 1.6)) * c.gas * dt;
    else if (c.gas < 0) this.vf += (this.vf > 0.5 ? -15 : this.vf > -9 ? -5 : 0) * -c.gas * dt;
    if (this.vf > max) this.vf = damp(this.vf, max, 1.5, dt);
    this.vf -= clamp(this.vf, -1, 1) * (c.gas ? 0.2 : 1.6) * dt + this.vf * (rough < 1 ? 0.12 : 0.03) * dt;
    if (c.brake) this.vf -= Math.sign(this.vf) * Math.min(Math.abs(this.vf), 9 * dt);
    // derrape: de lado, con las ruedas bloqueadas o quemando rueda al salir
    this.loose = rough < 1;
    this.slip = s.pedal ? 0 : Math.abs(this.vl) + (c.brake && Math.abs(this.vf) > 3 ? 3.5 : 0) + (c.gas < 0 && this.vf > 11 ? 2.6 : 0) + (c.gas > 0.9 && Math.abs(this.vf) < 4 && s.power > 9 ? 3 : 0);
    // pendiente
    const ahead = world.terrain.height(this.x + this.fx * 2, this.z + this.fz * 2, this.y) - world.terrain.height(this.x - this.fx * 2, this.z - this.fz * 2, this.y);
    if (Math.abs(this.vf) > 0.4 || c.gas) this.vf -= clamp(ahead / 4, -0.4, 0.4) * 5 * dt;

    this.steer = damp(this.steer, c.steer, c.steer ? 5 : 9, dt);
    const lock = s.turn / (1 + Math.abs(this.vf) * 0.055);
    const yaw = -(this.vf / (s.axle * 2)) * Math.tan(this.steer * lock) * (c.brake ? 1.35 : 1);
    this.heading += yaw * dt;
    // al girar, parte del avance se convierte en deslizamiento y la adherencia lo devuelve
    this.vl = clamp(this.vl + yaw * this.vf * dt * (c.brake ? 0.9 : 0.35), -14, 14);
    this.vl = damp(this.vl, 0, s.grip * rough * (c.brake ? 0.22 : 1), dt);

    const rx = -this.fz, rz = this.fx;
    this.x += (this.fx * this.vf + rx * this.vl) * dt;
    this.z += (this.fz * this.vf + rz * this.vl) * dt;
    this.collide(world);
    this.settle(world, dt);
    this.spin += (this.vf / s.wheel) * dt;
    if (c.gas > 0) this.crank += (this.vf / s.wheel) * 0.4 * dt;
  }

  private collide(world: World) {
    for (const o of this.circles()) {
      const p = { x: this.x + this.fx * o, z: this.z + this.fz * o }, px = p.x, pz = p.z;
      const hit = world.walls.push(p, this.radius, this.y);
      if (hit) {
        this.x += p.x - px; this.z += p.z - pz;
        this.bounce(hit.nx, hit.nz, o, 0.25);
      }
      if (this.speed > 3 && Math.abs(this.y - world.terrain.bare(this.x, this.z)) < 1 && world.lamps.hit(p.x, p.z, this.radius, this.heading)) { this.vf *= 0.82; this.impact = Math.max(this.impact, 4); }
    }
  }

  /** Anula la velocidad contra la normal y gira el morro según dónde se ha golpeado. */
  bounce(nx: number, nz: number, offset: number, restitution: number, other = 0) {
    const rx = -this.fz, rz = this.fx, vx = this.fx * this.vf + rx * this.vl, vz = this.fz * this.vf + rz * this.vl;
    const into = vx * nx + vz * nz - other;
    if (into >= 0) return;
    const j = -into * (1 + restitution), ax = vx + nx * j, az = vz + nz * j;
    this.vf = (ax * this.fx + az * this.fz) * 0.985;
    this.vl = ax * rx + az * rz;
    this.heading += clamp((nx * rx + nz * rz) * -offset * -into * 0.006, -0.06, 0.06);
    this.impact = Math.max(this.impact, -into);
    if (-into < 4 || this.spec.pedal) return;
    // cuanto más pesado, más aguanta
    this.damage = Math.min(1, this.damage + ((-into - 4) * 0.016) / Math.max(1, this.spec.mass * 0.6));
    // la normal apunta desde el obstáculo hacia el coche: el lado golpeado es el contrario
    const f = nx * this.fx + nz * this.fz, r = nx * rx + nz * rz, side = Math.abs(f) > 0.6 ? (f < 0 ? 0 : 1) : r > 0 ? 2 : 3;
    this.dents[side] = Math.min(1, this.dents[side] + (-into - 3) * 0.05);
  }

  /** Vuelo tras una explosión. */
  fly(dt: number) {
    if (!this.vh && !this.hop) return;
    this.vh -= 14 * dt; this.hop += this.vh * dt;
    if (this.hop <= 0) { this.hop = 0; this.vh = this.vh < -3 ? -this.vh * 0.25 : 0; }
  }

  /** Apoya las ruedas en el terreno y calcula la inclinación. */
  settle(world: World, dt: number) {
    const t = world.terrain, a = this.spec.axle, w = this.spec.track || 0.3, rx = -this.fz, rz = this.fx;
    const h = (f: number, r: number) => t.height(this.x + this.fx * f + rx * r, this.z + this.fz * f + rz * r, this.y);
    const fl = h(a, -w), fr = h(a, w), bl = h(-a, -w), br = h(-a, w), k = dt > 0 ? 1 - Math.exp(-14 * dt) : 1;
    this.y = lerp(this.y, (fl + fr + bl + br) / 4, k);
    this.pitch = lerp(this.pitch, Math.atan2(fl + fr - bl - br, 4 * a) , k);
    this.roll = this.spec.bike ? 0 : lerp(this.roll, Math.atan2(fr + br - fl - bl, 4 * w), k);
    const want = this.spec.bike ? clamp(-this.steer * this.vf * 0.035, -0.65, 0.65) : clamp(this.steer * this.vf * 0.0022, -0.05, 0.05);
    this.lean = damp(this.lean, want, 7, dt);
  }
}

/** Choque entre dos vehículos por círculos, con reparto según la masa. */
export function crash(a: Vehicle, b: Vehicle) {
  const reach = (a.spec.length + b.spec.length) / 2 + 0.3;
  if (Math.abs(a.y - b.y) > 2 || Math.hypot(a.x - b.x, a.z - b.z) > reach) return;
  for (const i of a.circles()) for (const j of b.circles()) {
    const dx = a.x + a.fx * i - b.x - b.fx * j, dz = a.z + a.fz * i - b.z - b.fz * j, d = Math.hypot(dx, dz), r = a.radius + b.radius;
    if (d >= r || d < 1e-4) continue;
    const nx = dx / d, nz = dz / d, share = b.spec.mass / (a.spec.mass + b.spec.mass);
    a.x += nx * (r - d) * share; a.z += nz * (r - d) * share;
    b.x -= nx * (r - d) * (1 - share); b.z -= nz * (r - d) * (1 - share);
    const along = (v: Vehicle) => (v.fx * v.vf - v.fz * v.vl) * nx + (v.fz * v.vf + v.fx * v.vl) * nz;
    const va = along(a), vb = along(b);
    if (va - vb >= 0) continue;
    const mean = (va * a.spec.mass + vb * b.spec.mass) / (a.spec.mass + b.spec.mass);
    a.bounce(nx, nz, i, 0.1, mean); b.bounce(-nx, -nz, j, 0.1, -mean);
    b.touched = a.touched = true;
  }
}
