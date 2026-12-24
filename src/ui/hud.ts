import type { Combat } from "../actors/combat";
import type { Vehicle } from "../actors/vehicle";
import type { Daylight } from "../world/daylight";

const $ = (id: string) => document.getElementById(id)!;
const icon = (box: HTMLElement, name: string) => { const use = box.querySelector("use")!, id = `#i-${name}`; if (use.getAttribute("href") !== id) use.setAttribute("href", id); };
const write = (e: Element, text: string) => { if (e.textContent !== text) e.textContent = text; };
/** Del blanco al rojo según el daño. */
const HEALTH = ["#fff", "#f2d27a", "#f29a3a", "#e2452c"];

/** Marcadores en pantalla: solo lo que hace falta en cada momento. */
export class Hud {
  private red = 0;
  private place = ""; private shown = 0; private named = 0; private locate = 0;

  reset() { this.place = ""; this.shown = this.named = this.locate = this.red = 0; this.over(); this.chase(0, 0, false); }
  /** Un golpe tiñe de rojo los bordes. */
  hurt(amount: number) { this.red = Math.min(1, Math.max(this.red, 0.2 + amount / 30)); }
  /** Pantalla de eliminado o detenido; sin rótulo, la quita. */
  over(title?: "Eliminado" | "Detenido") { const o = $("over"); o.classList.toggle("on", !!title); if (title) { o.classList.toggle("held", title === "Detenido"); write(o.firstElementChild!, title); } }
  /** Lo que falta para librarse, para que lo esposen, y si está aturdido. */
  chase(evaded: number, arrest: number, stunned: boolean) {
    for (const [id, k] of [["evade", evaded], ["arrest", arrest]] as const) { $(id).hidden = k <= 0; ($(id).querySelector("i") as HTMLElement).style.transform = `scaleX(${k.toFixed(3)})`; }
    $("stun").classList.toggle("on", stunned);
  }
  /** Salud y estrellas de búsqueda. */
  alive(dt: number, hp: number, stars: number, searching: boolean) {
    this.red = Math.max(hp < 25 && hp > 0 ? 0.35 : 0, this.red - dt * 1.4);
    $("hurt").style.opacity = this.red.toFixed(2);
    write($("health").lastElementChild!, String(Math.ceil(hp))); $("health").classList.toggle("low", hp < 25);
    $("stars").hidden = !stars; $("stars").classList.toggle("search", searching);
    [...$("stars").children].forEach((s, i) => s.classList.toggle("on", i < stars));
  }
  /** Al subir se anuncia el modelo. */
  boarded(v: Vehicle) { $("car").textContent = v.spec.name; this.named = 3.5; }

  /** Arma, munición y mira. La mira solo aparece con un arma de fuego y se abre al acertar. */
  combat(c: Combat, driving: boolean, picking: boolean) {
    const w = c.weapon(driving), box = $("weapon"), use = box.querySelector("use")!, id = `#w-${w.id}`;
    box.hidden = w.grip === "fist" || (driving && c.aim < 0.2);
    if (use.getAttribute("href") !== id) use.setAttribute("href", id);
    write(box.lastElementChild!, !w.mag ? "" : c.reloading > 0 ? "--" : String(c.ammo(driving)));
    $("cross").toggleAttribute("hidden", picking || (driving ? c.aim < 0.2 : !c.gun));
    $("cross").classList.toggle("hit", c.marked < 0.12);
  }

  update(dt: number, light: Daylight, car: Vehicle | null, near: Vehicle | null, where: () => { street: string; zone: string }) {
    write($("clock").lastElementChild!, light.clock);
    icon($("clock"), light.hour >= 7 && light.hour < 21 ? "sun" : "moon");

    $("speed").hidden = !car;
    if (car) {
      icon($("speed"), kindOf(car));
      write($("speed").children[1], String(Math.round(car.speed * 3.6)));
      ($("speed").firstElementChild as SVGElement).style.color = HEALTH[Math.min(3, Math.floor(car.damage * 4))];
    }
    $("hint").hidden = !near;
    if (near) { write($("hint").children[0], "F"); write($("hint").children[1], near.driver ? `Quitar ${near.spec.name}` : near.spec.name); }

    if ((this.locate -= dt) <= 0) {
      this.locate = 0.4;
      const { street, zone } = where(), name = street || zone;
      if (name !== this.place && (street || !this.place)) {
        this.place = name; this.shown = 4;
        $("street").textContent = name; $("zone").textContent = street ? zone : "";
      }
    }
    const on = (this.shown -= dt) > 0;
    $("street").classList.toggle("on", on); $("zone").classList.toggle("on", on);
    $("car").classList.toggle("on", (this.named -= dt) > 0 && !!car);
  }
}

function kindOf(v: Vehicle) { return v.spec.pose === "pedal" || v.spec.pose === "scoot" ? "bici" : v.spec.bike ? "moto" : "coche"; }
