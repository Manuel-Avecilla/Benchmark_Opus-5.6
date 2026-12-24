import type { Combat } from "../actors/combat";
import type { Loot } from "../actors/loot";
import { WEAPONS } from "../actors/weapons";
import type { Input } from "../core/input";
import { euros } from "./hud";

const GOODS = WEAPONS.map((w, i) => ({ w, i })).filter(({ w }) => w.price).sort((a, b) => a.w.price! - b.w.price!);

/** Mostrador de una autocaravana. Se maneja sin soltar el ratón: rueda o W y S para elegir, clic para comprar. */
export class Shop {
  open = false;
  private at = 0;
  private root = document.getElementById("shop")!;
  private rows: HTMLElement[];

  constructor(private combat: Combat, private loot: Loot) {
    const list = this.root.querySelector("ul")!;
    this.rows = GOODS.map(({ w }) => {
      const li = document.createElement("li");
      li.innerHTML = `<svg aria-hidden="true"><use href="#w-${w.id}"/></svg><b></b><span></span>`;
      li.querySelector("b")!.textContent = w.name;
      list.append(li);
      return li;
    });
  }

  show() { this.open = true; this.at = 0; this.root.hidden = false; this.draw(); }
  hide() { this.open = false; this.root.hidden = true; }

  update(input: Input) {
    const step = Math.sign(input.wheel) + Number(input.tapped("KeyS") || input.tapped("ArrowDown")) - Number(input.tapped("KeyW") || input.tapped("ArrowUp"));
    if (step) { this.at = (this.at + step + GOODS.length) % GOODS.length; this.draw(); }
    if (input.tapped("Mouse0") || input.tapped("Enter") || input.tapped("Space")) this.buy();
    if (input.tapped("KeyE") || input.tapped("KeyF")) this.hide();
  }

  private has(i: number) { return this.combat.owned[i] && !WEAPONS[i].single; }
  buy() {
    const { w, i } = GOODS[this.at];
    if (this.has(i)) return;
    if (this.loot.pay(w.price!)) this.combat.gain(i);
    else { const row = this.rows[this.at]; row.classList.remove("no"); void row.offsetWidth; row.classList.add("no"); }
    this.draw();
  }

  private draw() {
    this.root.querySelector("header span")!.textContent = euros(this.loot.money);
    GOODS.forEach(({ w, i }, k) => {
      const li = this.rows[k], n = w.single && this.combat.owned[i] ? ` (tienes ${this.combat.mags[i]})` : "";
      li.classList.toggle("on", k === this.at); li.classList.toggle("dear", !this.has(i) && w.price! > this.loot.money); li.classList.toggle("mine", this.has(i));
      li.lastElementChild!.textContent = this.has(i) ? "Comprada" : euros(w.price!) + n;
    });
  }
}
