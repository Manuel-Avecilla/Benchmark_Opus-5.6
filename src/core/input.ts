/** Teclado y ratón. Las teclas de un solo toque se leen con `tapped` y se consumen. */
export class Input {
  private down = new Set<string>();
  private taps = new Set<string>();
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
    addEventListener("mousemove", (e) => {
      if (document.pointerLockElement !== canvas) return;
      this.dx += e.movementX;
      this.dy += e.movementY;
    });
  }

  held(...codes: string[]) { return codes.some((c) => this.down.has(c)); }
  axis(neg: string[], pos: string[]) { return Number(this.held(...pos)) - Number(this.held(...neg)); }
  tapped(code: string) { return this.taps.delete(code); }
  endFrame() { this.taps.clear(); this.dx = this.dy = 0; }
}
