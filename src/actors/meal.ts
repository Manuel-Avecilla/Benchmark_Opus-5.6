import * as THREE from "three";
import { finished } from "./fleet";
import type { Hold } from "./humans";
import { Shape } from "./shape";

export type FoodId = "pizza" | "hamburguesa" | "refresco" | "manzana" | "bocadillo" | "napolitana" | "fichas" | "gazpacho";
/** Lo que hace una comida: repone, y durante un tiempo sube el tope de salud y de estamina. */
export interface Food { id: FoodId; name: string; price: number; heal: number; hp: number; stamina: number; seconds: number }
export const FOODS: Record<FoodId, Food> = {
  pizza: { id: "pizza", name: "Pizza", price: 9, heal: 100, hp: 50, stamina: 50, seconds: 180 },
  hamburguesa: { id: "hamburguesa", name: "Hamburguesa", price: 7, heal: 60, hp: 30, stamina: 30, seconds: 120 },
  refresco: { id: "refresco", name: "Refresco", price: 2, heal: 10, hp: 0, stamina: 50, seconds: 60 },
  manzana: { id: "manzana", name: "Manzana", price: 1, heal: 25, hp: 0, stamina: 20, seconds: 60 },
  bocadillo: { id: "bocadillo", name: "Bocadillo", price: 4, heal: 40, hp: 20, stamina: 20, seconds: 120 },
  gazpacho: { id: "gazpacho", name: "Gazpacho", price: 2, heal: 30, hp: 0, stamina: 50, seconds: 90 },
  napolitana: { id: "napolitana", name: "Napolitana de chocolate", price: 2, heal: 30, hp: 10, stamina: 40, seconds: 90 },
  fichas: { id: "fichas", name: "Fichas de queso", price: 5, heal: 50, hp: 20, stamina: 40, seconds: 120 },
};
const LAST = 2.6;

/** Lo que el jugador se está comiendo: lo lleva en la mano y se lo acerca a la boca. */
export class Meal {
  readonly group = new THREE.Group();
  private models: Record<FoodId, THREE.Mesh>;
  private what: FoodId | null = null; private left = 0;
  onBite: (drink: boolean) => void = () => {};

  constructor() {
    const make = (draw: (s: Shape) => void) => { const s = new Shape(); draw(s); const m = new THREE.Mesh(s.build(), finished(false)); m.visible = false; m.castShadow = true; this.group.add(m); return m; };
    this.models = {
      pizza: make((s) => { s.grid([[[-0.075, 0.02, 0.05], [0, 0.02, -0.15]], [[0.075, 0.02, 0.05], [0, 0.02, -0.15]]], [0xeab94a, 0, 0], [0, 0, 0]); s.grid([[[-0.075, 0.008, 0.05], [0, 0.008, -0.15]], [[0.075, 0.008, 0.05], [0, 0.008, -0.15]]], [0xc98a3c, 0, 0], [0, 1, 0]); s.tube([-0.08, 0.018, 0.055], [0.08, 0.018, 0.055], 0.016, [0xb9712c, 0, 0], 6); for (const [x, z] of [[-0.025, 0.01], [0.03, 0], [0, -0.06]]) s.tube([x, 0.02, z], [x, 0.025, z], 0.017, [0xb33222, 0, 0], 8); }),
      hamburguesa: make((s) => { s.blob(0.062, 0.042, 0.062, 0, 0.045, 0, [0xd98a35, 0, 0.2]); s.tube([0, 0.03, 0], [0, 0.044, 0], 0.066, [0x5f9c3a, 0, 0], 10); s.tube([0, 0.008, 0], [0, 0.032, 0], 0.06, [0x5b2f1c, 0, 0], 10); s.tube([0, -0.018, 0], [0, 0.01, 0], 0.058, [0xcf8030, 0, 0], 10); }),
      manzana: make((s) => { s.blob(0.045, 0.043, 0.045, 0, 0.02, 0, [0xc4281f, 0, 0.4]); s.tube([0, 0.055, 0], [0.008, 0.085, 0], 0.004, [0x4a3018, 0, 0], 5); }),
      bocadillo: make((s) => { s.blob(0.04, 0.03, 0.13, 0, 0.035, 0, [0xd49a4a, 0, 0.1]); s.blob(0.044, 0.012, 0.128, 0, 0.018, 0, [0xa8332a, 0, 0]); s.blob(0.04, 0.025, 0.13, 0, 0, 0, [0xc98a3c, 0, 0.1]); }),
      gazpacho: make((s) => { s.box(0.07, 0.15, 0.07, 0, 0.005, 0, [0xc93a22, 0, 0.2]); s.box(0.072, 0.05, 0.072, 0, -0.01, 0, [0xf4efe2, 0, 0.2]); s.box(0.07, 0.03, 0.012, 0, 0.092, 0, [0x5a8a34, 0, 0.2]); s.tube([0.018, 0.08, 0.02], [0.018, 0.1, 0.02], 0.014, [0xf4efe2, 0, 0.2], 8); }),
      napolitana: make((s) => { s.box(0.075, 0.035, 0.13, 0, 0.012, 0, [0xc98232, 0, 0.35]); for (const z of [-0.045, 0, 0.045]) s.box(0.078, 0.006, 0.012, 0, 0.031, z, [0xe2a858, 0, 0.3]); for (const x of [-0.018, 0.018]) s.tube([x, 0.012, -0.07], [x, 0.012, 0.07], 0.008, [0x3a1d10, 0, 0.2], 6); }),
      fichas: make((s) => { for (const [x, y, z] of [[0, 0, 0], [0.006, 0.024, -0.004], [-0.004, 0.048, 0.003]]) { s.tube([x, y, z], [x, y + 0.021, z], 0.046, [0xc98a3c, 0, 0.2], 14); s.tube([x, y + 0.021, z], [x, y + 0.024, z], 0.034, [0xf0c153, 0, 0.3], 14); } }),
      refresco: make((s) => { s.tube([0, -0.07, 0], [0, 0.07, 0], 0.033, [0xf3efe6, 0, 0.2], 12, 0.043); s.tube([0, -0.03, 0], [0, 0.03, 0], 0.039, [0xd2362a, 0, 0.2], 12, 0.042); s.tube([0, 0.07, 0], [0, 0.082, 0], 0.046, [0xffffff, 0, 0.2], 12); s.tube([0, 0.08, 0], [0.015, 0.17, -0.02], 0.005, [0xd2362a, 0, 0], 5); }),
    };
  }

  start(what: FoodId) { this.what = what; this.left = LAST; }
  stop() { this.what = null; this.left = 0; }
  get eating() { return this.what !== null; }
  update(dt: number) {
    if (!this.what) return;
    const before = Math.ceil(this.left / 0.85);
    if ((this.left -= dt) <= 0) { this.what = null; return; }
    if (Math.ceil(this.left / 0.85) !== before) this.onBite(this.what === "refresco" || this.what === "gazpacho");
  }
  /** Postura de quien come: la mano, a la boca. */
  readonly hold: Hold = { grip: "phone", aim: 0, pitch: 0, kick: 0, swing: 0, reload: 0 };
  draw(hand: THREE.Vector3, heading: number, shown: boolean) {
    for (const [id, m] of Object.entries(this.models)) { m.visible = shown && id === this.what; if (m.visible) { m.position.copy(hand); m.position.y += 0.05; m.rotation.y = heading + Math.PI; } }
  }
}
