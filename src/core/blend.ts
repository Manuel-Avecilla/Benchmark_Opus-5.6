/**
 * La física va a pasos fijos de 1/60 s y la pantalla a su ritmo. Entre un paso y otro se dibuja una posición intermedia,
 * que se deshace después: sin esto, a 75 o 144 Hz unos fotogramas repiten posición y otros la saltan.
 */
export class Blend {
  private items: { o: Record<string, number>; keys: readonly string[]; from: number[]; now: number[] }[] = [];
  begin() { this.items.length = 0; }
  /** Guarda cómo está algo antes de dar un paso. Las dos primeras claves son su posición. */
  save(o: object, keys: readonly string[]) { const r = o as Record<string, number>; this.items.push({ o: r, keys, from: keys.map((k) => r[k]), now: [] }); }
  /** Coloca todo a una fracción `t` del último paso. */
  apply(t: number) {
    for (const i of this.items) {
      i.now = i.keys.map((k) => i.o[k]);
      // un salto grande es un cambio de sitio, no un movimiento
      if (Math.abs(i.now[0] - i.from[0]) + Math.abs(i.now[1] - i.from[1]) > 2) continue;
      i.keys.forEach((k, n) => { i.o[k] = i.from[n] + (i.now[n] - i.from[n]) * t; });
    }
  }
  restore() { for (const i of this.items) i.keys.forEach((k, n) => { i.o[k] = i.now[n]; }); }
}
