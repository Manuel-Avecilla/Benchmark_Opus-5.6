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
      if (e.repeat) return;
      this.down.add(e.code);
      this.taps.add(e.code);
      if (["Space", "Tab", "ArrowUp", "ArrowDown"].includes(e.code)) e.preventDefault();
    });
    addEventListener("keyup", (e) => this.down.delete(e.code));
    addEventListener("blur", () => this.down.clear());
    // los botones solo cuentan con el ratón capturado: el clic que lo captura no dispara
    addEventListener("mousedown", (e) => { if (document.pointerLockElement === canvas) { this.down.add(`Mouse${e.button}`); this.taps.add(`Mouse${e.button}`); } });
    addEventListener("mouseup", (e) => this.down.delete(`Mouse${e.button}`));
    addEventListener("contextmenu", (e) => { if (e.target === canvas || document.pointerLockElement) e.preventDefault(); });
    addEventListener("wheel", (e) => { if (document.pointerLockElement === canvas) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener("pointerlockchange", () => { for (const b of ["Mouse0", "Mouse1", "Mouse2", "Tab"]) this.down.delete(b); });
    addEventListener("mousemove", (e) => {
      if (document.pointerLockElement !== canvas) return;
      this.dx += e.movementX;
      this.dy += e.movementY;
    });
  }

  held(...codes: string[]) { return codes.some((c) => this.down.has(c)); }
  /** Con las dos direcciones pisadas manda la última: al cambiar de lado deprisa se solapan un instante. */
  axis(neg: string[], pos: string[]) { let v = 0; for (const c of this.down) if (pos.includes(c)) v = 1; else if (neg.includes(c)) v = -1; return v; }
  tapped(code: string) { return this.taps.delete(code); }
  endFrame() { this.taps.clear(); this.wheel = this.dx = this.dy = 0; }
}
