import { drivable, WEAPONS } from "../actors/weapons";

const NS = "http://www.w3.org/2000/svg", R0 = 92, R1 = 208, STEP = (Math.PI * 2) / WEAPONS.length;
const el = <K extends keyof SVGElementTagNameMap>(tag: K, at: Record<string, string | number>, into: Element) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, String(at[k])); into.append(e); return e; };

/** Rueda de armas: se abre mientras se mantiene Tab y se elige moviendo el ratón. */
export class Wheel {
  open = false; choice = 0;
  private x = 0; private y = 0;
  private root = document.getElementById("wheel")!;
  private slices: SVGGElement[];

  constructor() {
    const svg = this.root.querySelector("svg")!;
    this.slices = WEAPONS.map((w, i) => {
      const g = el("g", {}, svg), a = i * STEP - Math.PI / 2, gap = 0.018, p = (r: number, t: number) => `${(Math.cos(t) * r).toFixed(1)} ${(Math.sin(t) * r).toFixed(1)}`, s = STEP / 2 - gap;
      el("path", { d: `M${p(R0, a - s)}L${p(R1, a - s)}A${R1} ${R1} 0 0 1 ${p(R1, a + s)}L${p(R0, a + s)}A${R0} ${R0} 0 0 0 ${p(R0, a - s)}Z` }, g);
      el("use", { href: `#w-${w.id}`, x: Math.cos(a) * 150 - 40, y: Math.sin(a) * 150 - 20, width: 80, height: 40 }, g);
      return g;
    });
  }

  show(current: number) { this.open = true; this.choice = current; this.x = this.y = 0; this.root.hidden = false; }
  hide() { this.open = false; this.root.hidden = true; }

  move(dx: number, dy: number) {
    this.x += dx; this.y += dy;
    const l = Math.hypot(this.x, this.y);
    if (l > 90) { this.x *= 90 / l; this.y *= 90 / l; }
    if (l > 26) { const n = WEAPONS.length; this.choice = (Math.round((Math.atan2(this.y, this.x) + Math.PI / 2) / STEP) + n) % n; }
  }

  draw(mags: number[], owned: boolean[], driving: boolean) {
    const w = WEAPONS[this.choice];
    this.slices.forEach((g, i) => { g.classList.toggle("on", i === this.choice); g.classList.toggle("off", !owned[i] || (driving && !drivable(WEAPONS[i]))); });
    this.root.querySelector("b")!.textContent = w.name;
    this.root.querySelector("span")!.textContent = !owned[this.choice] ? "No la tienes" : driving && !drivable(w) ? "A pie" : w.single ? String(mags[this.choice]) : w.mag ? `${mags[this.choice]} / ${w.mag}` : "";
  }
}
