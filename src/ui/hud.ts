import type { Combat } from "../actors/combat";
import type { Player } from "../actors/player";
import type { Vehicle } from "../actors/vehicle";
import type { Daylight } from "../world/daylight";

const $ = (id: string) => document.getElementById(id)!;
const icon = (box: HTMLElement, name: string) => { const use = box.querySelector("use")!, id = `#i-${name}`; if (use.getAttribute("href") !== id) use.setAttribute("href", id); };
const write = (e: Element, text: string) => { if (e.textContent !== text) e.textContent = text; };
const euro = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 0, useGrouping: "always" as unknown as boolean });
export const euros = (n: number) => `${euro.format(n)} €`;
const fill = (id: string, k: number) => { ($(id).querySelector("i") as HTMLElement).style.transform = `scaleX(${k.toFixed(3)})`; };
/** Del blanco al rojo según el daño. */
const HEALTH = ["#fff", "#f2d27a", "#f29a3a", "#e2452c"];

/** Marcadores en pantalla: solo lo que hace falta en cada momento. */
export class Hud {
  private red = 0;
  private place = ""; private shown = 0; private named = 0; private locate = 0;
  /** Lo anunciado es el vehículo: se quita al bajar. */
  private aboard = false;
  /** Lo último ganado o gastado, y segundos que sigue a la vista. */
  private won = 0; private winning = 0;

  reset() { this.place = ""; this.shown = this.named = this.locate = this.red = this.won = this.winning = 0; this.over(); this.chase(0, 0); }
  /** Un golpe tiñe de rojo los bordes. */
  hurt(amount: number) { this.red = Math.min(1, Math.max(this.red, 0.2 + amount / 30)); }
  /** Pantalla de eliminado o detenido; sin rótulo, la quita. */
  over(title?: "Eliminado" | "Detenido") { const o = $("over"); o.classList.toggle("on", !!title); if (title) { o.classList.toggle("held", title === "Detenido"); write(o.firstElementChild!, title); } }
  /** Lo que falta para librarse y para que lo esposen. */
  chase(evaded: number, arrest: number) {
    for (const [id, k] of [["evade", evaded], ["arrest", arrest]] as const) { $(id).hidden = k <= 0; fill(id, k); }
  }
  earned(amount: number) { this.won = this.winning > 0 && Math.sign(this.won) === Math.sign(amount) ? this.won + amount : amount; this.winning = 2.5; }
  /** Dinero, y lo que se acaba de ganar o gastar. */
  purse(dt: number, money: number) {
    const [now, change] = $("money").children;
    write(now, euros(money)); change.classList.toggle("on", (this.winning -= dt) > 0);
    if (this.winning > 0) { write(change, (this.won > 0 ? "+" : "−") + euros(Math.abs(this.won))); change.classList.toggle("spent", this.won < 0); }
  }
  /** Barras de vida y estamina, y estrellas de búsqueda. */
  alive(dt: number, { hp, stamina, winded, maxHp, maxStamina, fed }: Player, stars: number, searching: boolean) {
    this.red = Math.max(hp < 25 && hp > 0 ? 0.35 : 0, this.red - dt * 1.4);
    $("hurt").style.opacity = this.red.toFixed(2);
    // con la comida el tope sube y la barra se alarga
    for (const [id, now, top] of [["health", hp, maxHp], ["stamina", stamina, maxStamina]] as const) { fill(id, Math.min(1, now / top)); ($(id).lastElementChild as HTMLElement).style.width = `${top * 1.5}px`; }
    const left = Math.max(fed.hpFor, fed.staminaFor);
    $("fed").hidden = left <= 0;
    if (left > 0) { const use = $("fed").querySelector("use")!, id = `#w-${fed.last}`, s = Math.ceil(left); if (use.getAttribute("href") !== id) use.setAttribute("href", id); write($("fed").lastElementChild!, `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`); }
    $("health").classList.toggle("low", hp < 25); $("stamina").classList.toggle("low", winded);
    $("stars").hidden = !stars; $("stars").classList.toggle("search", searching);
    [...$("stars").children].forEach((s, i) => s.classList.toggle("on", i < stars));
  }
  /** Lo que queda del reparto. */
  job(text: string, back: boolean) { $("job").hidden = !text; if (text) { icon($("job"), back ? "moto" : "caja"); write($("job").lastElementChild!, text); } }
  /** Al subir se anuncia el modelo. */
  boarded(v: Vehicle) { $("car").textContent = v.spec.name; this.named = 3.5; this.aboard = true; }
  /** Aviso breve en el mismo sitio, también a pie. */
  say(text: string) { $("car").textContent = text; this.named = 1.6; this.aboard = false; }

  /** Arma, munición y mira. La mira solo aparece con un arma de fuego y se abre al acertar. */
  combat(c: Combat, driving: boolean, picking: boolean) {
    const w = c.weapon(driving), box = $("weapon"), use = box.querySelector("use")!, id = `#w-${w.id}`;
    box.hidden = w.grip === "fist" || (driving && c.aim < 0.2);
    const count = w.single ? c.mags[c.index] : w.mag ? c.ammo(driving) : 0;
    if (use.getAttribute("href") !== id) use.setAttribute("href", id);
    write(box.lastElementChild!, !w.mag && !w.single ? "" : c.reloading > 0 ? "--" : String(count));
    $("cross").toggleAttribute("hidden", picking || (driving ? c.aim < 0.2 || w.grip === "fist" : !c.gun));
    $("cross").classList.toggle("hit", c.marked < 0.12);
  }

  update(dt: number, light: Daylight, car: Vehicle | null, hint: [key: string, text: string] | null, lift: number, where: () => { street: string; zone: string }) {
    write($("clock").lastElementChild!, light.clock);
    icon($("clock"), light.hour >= 7 && light.hour < 21 ? "sun" : "moon");

    $("speed").hidden = !car;
    if (car) {
      icon($("speed"), kindOf(car));
      write($("speed").children[1], String(Math.round(car.speed * 3.6)));
      ($("speed").firstElementChild as SVGElement).style.color = HEALTH[Math.min(3, Math.floor(car.damage * 4))];
    }
    $("hint").hidden = !hint;
    if (hint) { ($("hint").children[0] as HTMLElement).hidden = !hint[0]; write($("hint").children[0], hint[0]); write($("hint").children[1], hint[1]); }
    $("lift").hidden = lift <= 0; fill("lift", lift);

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
    $("car").classList.toggle("on", (this.named -= dt) > 0 && (!!car || !this.aboard));
  }
}

function kindOf(v: Vehicle) { return v.spec.pose === "pedal" || v.spec.pose === "scoot" ? "bici" : v.spec.bike ? "moto" : "coche"; }
