import { findRoute, type Route, type Turn } from "../world/route";
import type { StreetMap } from "../world/streets";

const $ = (id: string) => document.getElementById(id)!;
const ORDER = ["primera", "segunda", "tercera", "cuarta", "quinta", "sexta"];
/** Metros redondeados como en un navegador. */
export const metres = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1).replace(".", ",")} km` : `${Math.max(0, Math.round(m / 10) * 10)} m`);
interface Me { x: number; z: number; heading: number }

/** Destino marcado en el mapa y el camino hasta él, que se rehace si el jugador se sale. */
export class Gps {
  target: { x: number; z: number } | null = null;
  route: Route | null = null;
  /** Metros ya recorridos de la ruta. */
  done = 0;
  onArrive: () => void = () => {};
  private driving = false; private wait = 0;

  constructor(private streets: StreetMap) {}

  /** Marca un destino. Devuelve si se puede llegar: fuera de los límites del mapa, no. */
  set(x: number, z: number, me: Me, driving: boolean) {
    if (!this.streets.inside(x, z)) return false;
    this.target = { x, z }; this.driving = driving; this.plan(me);
    if (!this.route) this.clear();
    return !!this.route;
  }
  clear() { this.target = this.route = null; this.done = 0; $("gps").hidden = true; }
  private plan(me: Me) { this.route = findRoute(this.streets, me, this.target!, this.driving); this.done = 0; this.wait = 1; }
  get left() { return this.route ? this.route.len - this.done : 0; }

  update(dt: number, me: Me, driving: boolean) {
    const t = this.target, r = this.route;
    if (!t || !r) return;
    this.wait -= dt;
    const n = r.p.length, end = Math.hypot(r.p[n - 2] - me.x, r.p[n - 1] - me.z);
    if (Math.hypot(t.x - me.x, t.z - me.z) < 9 || (end < 9 && this.left < 25)) { this.clear(); this.onArrive(); return; }
    // por dónde va: el punto más cercano de lo que queda, sin saltar a un tramo lejano que pase al lado
    let best = Infinity, at = this.done;
    for (let i = 1; i < r.cum.length; i++) {
      if (r.cum[i] < this.done - 15) continue;
      if (r.cum[i - 1] > this.done + 120) break;
      const ax = r.p[2 * i - 2], az = r.p[2 * i - 1], dx = r.p[2 * i] - ax, dz = r.p[2 * i + 1] - az, l2 = dx * dx + dz * dz || 1, k = Math.min(1, Math.max(0, ((me.x - ax) * dx + (me.z - az) * dz) / l2)), d = Math.hypot(me.x - ax - dx * k, me.z - az - dz * k);
      if (d < best - 0.5) { best = d; at = r.cum[i - 1] + k * Math.sqrt(l2); }
    }
    this.done = at;
    if (this.wait <= 0 && (driving !== this.driving || (best > 28 && this.strayed(me)))) { this.driving = driving; this.plan(me); if (!this.route) { this.clear(); return; } }
    this.show();
  }
  /** Fuera de la ruta de verdad: hay otra calle más cerca, no es que ande por una plaza. */
  private strayed(me: Me) { return !!this.streets.nearest(me.x, me.z, 40) || this.wait < -6; }

  private last = "";
  private show() {
    const r = this.route!, next = r.steps.find((s) => s.at > this.done - 3), turn: Turn | "end" = next?.turn ?? "end", d = (next?.at ?? r.len) - this.done;
    const say = { left: "Gira a la izquierda", right: "Gira a la derecha", back: "Da la vuelta", round: `Rotonda, ${ORDER[Math.max(1, next?.exit ?? 1) - 1] ?? "última"} salida`, end: d > 60 ? "Sigue hasta tu destino" : "Estás llegando" }[turn];
    const text = [turn, metres(d), say, next?.street ?? "", next ? metres(this.left) : ""], key = text.join("|");
    $("gps").hidden = false;
    if (key === this.last) return;
    this.last = key;
    $("gps").querySelector("use")!.setAttribute("href", `#g-${turn}`);
    ["gps-far", "gps-say", "gps-street", "gps-left"].forEach((id, i) => ($(id).textContent = text[i + 1]));
  }

  /** Lo que queda de ruta, como trazo listo para pintar. */
  trace(g: CanvasRenderingContext2D, x: (v: number) => number = (v) => v, z: (v: number) => number = (v) => v) {
    const r = this.route, t = this.target;
    if (!r || !t) return;
    let i = 1; while (i < r.cum.length - 1 && r.cum[i] <= this.done) i++;
    const l = r.cum[i] - r.cum[i - 1] || 1, k = Math.min(1, Math.max(0, (this.done - r.cum[i - 1]) / l));
    g.beginPath(); g.moveTo(x(r.p[2 * i - 2] + (r.p[2 * i] - r.p[2 * i - 2]) * k), z(r.p[2 * i - 1] + (r.p[2 * i + 1] - r.p[2 * i - 1]) * k));
    for (; i < r.cum.length; i++) g.lineTo(x(r.p[2 * i]), z(r.p[2 * i + 1]));
  }
}
