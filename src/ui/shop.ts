import type { Combat } from "../actors/combat";
import { type Locks, PICK_PRICE } from "../actors/locks";
import type { Loot } from "../actors/loot";
import { WEAPONS } from "../actors/weapons";
import type { Input } from "../core/input";
import { euros } from "./hud";

/** Algo que se vende: `units`, cuántas tiene, si se compra por unidades. */
interface Good { id: string; name: string; price: number; owned: () => boolean; units?: () => number; take: () => void }

/** Mostrador de una autocaravana. Se maneja sin soltar el ratón: rueda o W y S para elegir, clic para comprar. */
export class Shop {
  open = false;
  private at = 0;
  private root = document.getElementById("shop")!;
  private rows: HTMLElement[]; private goods: Good[];

  constructor(combat: Combat, private loot: Loot, locks: Locks) {
    this.goods = [
      { id: "ganzua", name: "Ganzúa", price: PICK_PRICE, owned: () => locks.pick, take: () => { locks.pick = true; } },
      ...WEAPONS.flatMap(({ id, name, price, single }, i): Good[] => price ? [{ id, name, price, owned: () => combat.owned[i] && !single, units: single ? () => (combat.owned[i] ? combat.mags[i] : 0) : undefined, take: () => combat.gain(i) }] : []),
    ].sort((a, b) => a.price - b.price);
    const list = this.root.querySelector("ul")!;
    this.rows = this.goods.map((w) => {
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
    if (step) { this.at = (this.at + step + this.goods.length) % this.goods.length; this.draw(); }
    if (input.tapped("Mouse0") || input.tapped("Enter") || input.tapped("Space")) this.buy();
    if (input.tapped("KeyE") || input.tapped("KeyF")) this.hide();
  }

  buy() {
    const g = this.goods[this.at];
    if (g.owned()) return;
    if (this.loot.pay(g.price)) g.take();
    else { const row = this.rows[this.at]; row.classList.remove("no"); void row.offsetWidth; row.classList.add("no"); }
    this.draw();
  }

  private draw() {
    this.root.querySelector("header span")!.textContent = euros(this.loot.money);
    this.goods.forEach((g, k) => {
      const li = this.rows[k], mine = g.owned(), n = g.units?.();
      li.classList.toggle("on", k === this.at); li.classList.toggle("dear", !mine && g.price > this.loot.money); li.classList.toggle("mine", mine);
      li.lastElementChild!.textContent = mine ? "Comprada" : euros(g.price) + (n ? ` (tienes ${n})` : "");
    });
  }
}
