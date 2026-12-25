import type { Sound } from "../core/audio";
import type { Interiors } from "../world/interiors";
import { toWorld, type Venue, type VenueId, VENUES } from "../world/venues";
import type { Combat, Sight } from "./combat";
import type { Loot } from "./loot";
import type { Player } from "./player";
import type { Police } from "./police";

/** Lo que hay en la caja de cada local: mínimo y máximo, en euros. A ojo. */
const TILL: Record<VenueId, [number, number]> = { pepepizza: [180, 320], pacoburger: [220, 380], mercao: [500, 850], lili: [500, 850], menos: [500, 850], menos2: [500, 850], damas: [200, 340], beibi: [1400, 2300], lacaka: [1400, 2300] };
/** Segundos encañonando hasta que suelta el dinero, los que aguanta quieto si se le deja de apuntar, los que cierra el local y los que suena la alarma. */
const THREAT = 3.5, NERVE = 2, CLOSED = 300, RING = 25;
/** Metros desde los que se le puede encañonar, y cuánto se puede desviar la mira de su pecho. */
const REACH = 9, WIDE = 0.6;

/** Atracos a los locales: se apunta a quien atiende, suelta el dinero y, al irse el jugador, el local cierra un rato. */
export class Heist {
  /** Local donde tiene a la gente con las manos en alto; `done`, si ya ha soltado el dinero. */
  scene: Venue | null = null; done = false;
  /** Ya hay un cajero reventado: aunque no toque la ventanilla, el local cierra al irse. */
  private hit = false;
  /** Cuánto le falta para ceder, de 0 a 1. */
  fear = 0;
  /** Segundos que le quedan a cada local para abrir. */
  readonly closed = new Map<VenueId, number>();
  /** Ha robado en un local. */
  onRob: (v: Venue) => void = () => {};
  private lull = 0; private ringing = 0;

  constructor(private interiors: Interiors, private loot: Loot, private police: Police, private sound: Sound) {}

  /** Al empezar de nuevo abren todos; al caer o ser detenido, lo robado sigue cerrado. */
  reset(fresh: boolean) {
    if (fresh) for (const v of VENUES) this.open(v);
    else if (this.scene && (this.done || this.hit)) this.shut(this.scene);
    this.end();
  }
  private end() { if (this.scene) this.interiors.scare(this.scene, false); this.scene = null; this.done = this.hit = false; this.fear = this.lull = 0; }
  private open(v: Venue) { this.closed.delete(v.id); this.interiors.close(v, false); }
  private shut(v: Venue) { this.closed.set(v.id, CLOSED); this.interiors.close(v, true); }

  /** Dónde suena la alarma. */
  get bell() { return this.ringing > 0 && this.last ? this.last : null; }
  private last: { x: number; z: number } | null = null;

  /** Un tiro dentro acaba de convencerlo. */
  shot() { if (this.scene && !this.done) this.fear += 0.35; }

  /** Ha reventado un cajero dentro: todos con las manos en alto. */
  breach(v: Venue) { if (!this.scene) { this.scene = v; this.interiors.scare(v, true); } this.hit = true; }

  /** Tiene la mira sobre quien atiende, con un arma que asuste a distancia. */
  private aimed(v: Venue, p: Player, combat: Combat, { eye, dir }: Sight) {
    if (!combat.threat || p.down > 0 || p.out) return false;
    const c = toWorld(v, ...v.clerk), x = c.x - eye.x, y = v.level + 1.2 - eye.y, z = c.z - eye.z, along = x * dir.x + y * dir.y + z * dir.z;
    return along > 0 && Math.hypot(c.x - p.x, c.z - p.z) < REACH && Math.hypot(x - dir.x * along, y - dir.y * along, z - dir.z * along) < WIDE;
  }

  update(dt: number, indoors: Venue | null, p: Player, combat: Combat, sight: Sight) {
    this.ringing -= dt;
    for (const [id, left] of this.closed) if (left > dt) this.closed.set(id, left - dt); else this.open(VENUES.find((v) => v.id === id)!);
    const on = indoors && this.aimed(indoors, p, combat, sight);
    if (on && !this.scene) { this.scene = indoors; this.interiors.scare(indoors, true); this.sound.grunt(0.5, toWorld(indoors, ...indoors.clerk)); }
    const v = this.scene;
    if (!v) return;
    if ((this.done || this.hit) && indoors !== v) { this.shut(v); this.end(); return; }
    if (this.done) return;
    if (on) { this.lull = 0; this.fear += dt / THREAT; } else if (this.hit) this.fear = 0; else if ((this.lull += dt) > NERVE || indoors !== v) { this.end(); this.police.crime("amenaza"); return; }
    if (this.fear < 1) return;
    const at = toWorld(v, ...v.order), [low, high] = TILL[v.id];
    this.done = true; this.fear = 0; this.last = at; this.ringing = RING;
    this.loot.drop(at.x, v.level, at.z, Math.round((low + Math.random() * (high - low)) / 5) * 5, 4);
    this.police.crime(v.atms ? "banco" : "atraco"); this.onRob(v);
  }
}
