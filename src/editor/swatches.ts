import type { DataArrayTexture } from "three";
import { LOOKS } from "../world/looks";
import { Tex } from "../world/textures";

const S = 64;
/** Muestras de las texturas del juego, teñidas como en el mapa. */
export class Swatches {
  private data: Uint8Array; private made = new Map<string, string>();
  private one = Object.assign(document.createElement("canvas"), { width: S, height: S }); private sheet = document.createElement("canvas");

  constructor(texture: DataArrayTexture) { this.data = texture.image.data as Uint8Array; }

  private keep(key: string, make: () => string) { let src = this.made.get(key); if (!src) { if (this.made.size > 900) this.made.clear(); this.made.set(key, (src = make())); } return src; }
  /** Dibuja una textura en `one`. El alfa dice cuánto se tiñe cada punto. */
  private stamp(tex: Tex, color: string) {
    const g = this.one.getContext("2d")!, im = g.createImageData(S, S), n = parseInt(color.slice(1), 16), tint = [n >> 16, (n >> 8) & 255, n & 255];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const a = ((tex * S + S - 1 - y) * S + x) * 4, b = (y * S + x) * 4, k = this.data[a + 3] / 255; for (let i = 0; i < 3; i++) im.data[b + i] = this.data[a + i] * (1 - k + (k * tint[i]) / 255); im.data[b + 3] = 255; }
    g.putImageData(im, 0, 0);
    return this.one;
  }
  tex(tex: Tex, color = "#ffffff") { return this.keep(`${tex}${color}`, () => this.stamp(tex, color).toDataURL()); }
  /** Trozo de fachada de una promoción: tres plantas y el bajo. */
  look(name: string) {
    return this.keep(name, () => {
      const l = LOOKS[name], wall = l.wall[0], W = 4, H = 3, c = this.sheet, g = (c.width = W * S, c.height = H * S, c.getContext("2d")!), put = (t: Tex, color: string, x: number, y: number) => g.drawImage(this.stamp(t, color), x * S, y * S);
      for (let x = 0; x < W; x++) {
        const bay = l.bay && x % (l.every ?? 4) === (l.corners ? 0 : 1);
        for (let y = 0; y < H - 1; y++) put(bay ? l.bay! : l.win, bay ? l.bayWall ?? wall : wall, x, y);
        put(l.shops ? [Tex.ShopA, l.ground, Tex.ShopC, Tex.Shutter][x] : l.ground, l.groundWall ?? wall, x, H - 1);
      }
      if (l.trim) { g.fillStyle = l.trim; g.fillRect(0, 0, c.width, 10); }
      return c.toDataURL("image/webp", 0.85);
    });
  }
}
