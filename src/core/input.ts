/** Teclado y ratón. Las teclas de un solo toque se leen con `tapped` y se consumen. */
export class Input {
  private down = new Set<string>();
  private taps = new Set<string>();
  /** Pasos de la rueda del ratón. */
  wheel = 0;
  dx = 0;
  dy = 0;

  constructor(canvas: HTMLCanvasElement) {
    addEventListener("keydown", (e) => {
      // lo que se escribe en un campo no mueve nada
      if (e.repeat || (e.target as Element).matches?.("input, select")) return;
      this.down.add(e.code);
      this.taps.add(e.code);
      if (["Space", "Tab", "ArrowUp", "ArrowDown"].includes(e.code)) e.preventDefault();
    });
    addEventListener("keyup", (e) => this.down.delete(e.code));
    addEventListener("blur", () => this.down.clear());
    // los botones solo cuentan con el ratón capturado: el clic que lo captura no dispara
    addEventListener("mousedown", (e) => { if (document.pointerLockElement === canvas) { e.preventDefault(); this.down.add(`Mouse${e.button}`); this.taps.add(`Mouse${e.button}`); } });
    addEventListener("mouseup", (e) => this.down.delete(`Mouse${e.button}`));
    addEventListener("contextmenu", (e) => { if (e.target === canvas || document.pointerLockElement) e.preventDefault(); });
    addEventListener("wheel", (e) => { if (document.pointerLockElement === canvas) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener("pointerlockchange", () => { for (const b of ["Mouse0", "Mouse1", "Mouse2", "Tab"]) this.down.delete(b); });
    addEventListener("mousemove", (e) => {
      if (document.pointerLockElement !== canvas) return;
      this.move(e.movementX, e.movementY, e.timeStamp);
    });
  }

  /** Sentido y ritmo de los últimos movimientos, y un salto en espera de confirmarse. */
  private flow = 0; private odd: [number, number] | null = null; private last = 0;
  /** Al recolocar el cursor, algunos navegadores cuelan un salto suelto en sentido contrario que frena el giro. Un cambio de sentido de verdad continúa; ese no. */
  private move(x: number, y: number, time: number) {
    if (time - this.last > 80) { this.flow = 0; this.odd = null; }
    this.last = time;
    if (this.odd) { if (x * this.odd[0] > 0) { this.dx += this.odd[0]; this.dy += this.odd[1]; this.flow = 0; } this.odd = null; }
    else if (Math.abs(x) > 40 && x * this.flow < 0 && Math.abs(this.flow) > 6 && Math.abs(x) > Math.abs(this.flow) * 2) { this.odd = [x, y]; return; }
    this.flow = this.flow * 0.7 + x * 0.3;
    this.dx += x; this.dy += y;
  }

  held(...codes: string[]) { return codes.some((c) => this.down.has(c)); }
  /** Con las dos direcciones pisadas manda la última: al cambiar de lado deprisa se solapan un instante. */
  axis(neg: string[], pos: string[]) { let v = 0; for (const c of this.down) if (pos.includes(c)) v = 1; else if (neg.includes(c)) v = -1; return v; }
  tapped(code: string) { return this.taps.delete(code); }
  endFrame() { this.taps.clear(); this.wheel = this.dx = this.dy = 0; }
}
