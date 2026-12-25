import type { Combat } from "../actors/combat";
import { type Locks, PICK_PRICE } from "../actors/locks";
import type { Loot } from "../actors/loot";
import { type Food, FOODS } from "../actors/meal";
import { WEAPONS } from "../actors/weapons";
import type { Input } from "../core/input";
import type { VenueId } from "../world/venues";
import { euros } from "./hud";

/** Algo que se vende: `note`, lo que hace; `owned`, si ya no se puede comprar otra; `units`, cuántas tiene. */
export interface Good { id: string; name: string; price: number; note?: string; owned?: () => boolean; units?: () => number; take: () => void; /** Lo que se lee en vez del precio. */ tag?: string }
export interface Menu { title: string; goods: Good[] }

/** Lo que venden las autocaravanas. */
export const arms = (combat: Combat, locks: Locks): Menu => ({
  title: "Autocaravana",
  goods: [
    { id: "ganzua", name: "Ganzúa", price: PICK_PRICE, owned: () => locks.pick, take: () => { locks.pick = true; } },
    ...WEAPONS.flatMap(({ id, name, price, single }, i): Good[] => price ? [{ id, name, price, owned: () => combat.owned[i] && !single, units: single ? () => (combat.owned[i] ? combat.mags[i] : 0) : undefined, take: () => combat.gain(i) }] : []),
  ].sort((a, b) => a.price - b.price),
});

const CARTA: Record<VenueId, Food[]> = { pepepizza: [FOODS.pizza, FOODS.refresco], pacoburger: [FOODS.hamburguesa, FOODS.refresco], mercao: [FOODS.bocadillo, FOODS.manzana, { ...FOODS.refresco, price: 1 }], lili: [FOODS.napolitana, FOODS.manzana, { ...FOODS.refresco, price: 1 }], menos: [FOODS.gazpacho, FOODS.manzana, { ...FOODS.refresco, price: 1 }], menos2: [FOODS.napolitana, FOODS.gazpacho, { ...FOODS.refresco, price: 1 }], damas: [FOODS.pizza, FOODS.fichas, FOODS.refresco], beibi: [], lacaka: [] };
const effect = (f: Food) => `${f.hp ? (f.hp === f.stamina ? `Salud y estamina +${f.hp}` : `Salud +${f.hp}, estamina +${f.stamina}`) : `Estamina +${f.stamina}`}, ${f.seconds / 60} min`;
/** La carta de un local. */
export const carta = (id: VenueId, title: string, eat: (f: Food) => void): Menu => ({ title, goods: CARTA[id].map((f) => ({ id: f.id, name: f.name, price: f.price, note: effect(f), take: () => eat(f) })) });

/** Mostrador. Se maneja sin soltar el ratón: rueda o W y S para elegir, clic para comprar. */
export class Shop {
  open = false;
  private at = 0; private menu: Menu = { title: "", goods: [] };
  private root = document.getElementById("shop")!;
  private rows: HTMLElement[] = [];

  constructor(private loot: Loot) {}

  show(menu: Menu) {
    this.open = true; this.at = 0; this.menu = menu;
    this.root.querySelector("header b")!.textContent = menu.title;
    this.rows = menu.goods.map((w) => {
      const li = document.createElement("li");
      li.innerHTML = `<svg aria-hidden="true"><use href="#w-${w.id}"/></svg><div><b></b><small></small></div><span></span>`;
      li.querySelector("b")!.textContent = w.name; li.querySelector("small")!.textContent = w.note ?? "";
      return li;
    });
    this.root.querySelector("ul")!.replaceChildren(...this.rows);
    this.root.hidden = false; this.draw();
  }
  hide() { this.open = false; this.root.hidden = true; }

  update(input: Input) {
    const n = this.rows.length, step = Math.sign(input.wheel) + Number(input.tapped("KeyS") || input.tapped("ArrowDown")) - Number(input.tapped("KeyW") || input.tapped("ArrowUp"));
    if (step) { this.at = (this.at + step + n) % n; this.draw(); }
    if (input.tapped("Mouse0") || input.tapped("Enter") || input.tapped("Space")) this.buy();
    if (input.tapped("KeyE") || input.tapped("KeyF")) this.hide();
  }

  buy() {
    const g = this.menu.goods[this.at];
    if (g.owned?.()) return;
    if (!g.price || this.loot.pay(g.price)) g.take();
    else { const row = this.rows[this.at]; row.classList.remove("no"); void row.offsetWidth; row.classList.add("no"); }
    if (this.open) this.draw();
  }

  private draw() {
    this.root.querySelector("header span")!.textContent = euros(this.loot.money);
    this.menu.goods.forEach((g, k) => {
      const li = this.rows[k], mine = !!g.owned?.(), n = g.units?.();
      li.classList.toggle("on", k === this.at); li.classList.toggle("dear", !mine && g.price > this.loot.money); li.classList.toggle("mine", mine);
      li.lastElementChild!.textContent = mine ? "Comprada" : g.tag ? g.tag : euros(g.price) + (n ? ` (tienes ${n})` : "");
    });
  }
}
