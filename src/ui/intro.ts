const $ = (id: string) => document.getElementById(id)!;
const wait = (seconds: number) => new Promise<void>((r) => setTimeout(r, seconds * 1000));
const file = (name: string) => `${import.meta.env.BASE_URL}intro/${name}`;

const BLACK = 1.5, SHORTEST = 30, SLIDE = 6, FADE = 1.4;
/** Láminas 1 a 9, las originales; 10 a 19, las de la galería. */
const ORIGINAL = 9, GALLERY = 10;
/** Orden de esta visita: abre siempre la primera y después se alternan las dos series, barajadas, porque en 30 s solo caben cinco. */
function shuffled() {
  const mix = (from: number, n: number) => Array.from({ length: n }, (_, i) => ({ n: from + i, r: Math.random() })).sort((a, b) => a.r - b.r).map((s) => s.n);
  const old = [1, ...mix(2, ORIGINAL - 1)], own = mix(ORIGINAL + 1, GALLERY);
  return own.flatMap((n, i) => i < old.length ? [old[i], n] : [n]);
}
/** Recorridos de cámara sobre las láminas: escala y desplazamiento (%) al empezar y al acabar. */
const MOVES = [[1.08, 0, 0, 1.2, -2, 1], [1.16, -5, 0, 1.16, 5, 0], [1.2, 2, -2, 1.08, 0, 0], [1.16, 5, 1, 1.16, -5, -1], [1.1, 0, 3, 1.2, 0, -4]];

/** Música en bucle: cada vuelta entra mientras se apaga la anterior. */
class Music {
  readonly ctx = new AudioContext();
  private out = this.ctx.createGain();
  private buffer: AudioBuffer | null = null;
  /** Se resuelve siempre: si la música no llega, la intro sigue en silencio. */
  readonly loaded = fetch(file("musica.mp3")).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((b) => this.ctx.decodeAudioData(b)).then((b) => { this.buffer = b; }, (e) => console.warn("Intro sin música:", e));

  constructor() {
    this.out.gain.value = 0.8;
    this.out.connect(this.ctx.destination);
  }

  async play() {
    await this.loaded;
    if (!this.buffer || this.ctx.state === "closed") return;
    // con el audio bloqueado el reloj está parado: empieza por el principio cuando el navegador lo permita
    const start = this.ctx.currentTime + 0.05;
    this.turn(start, 0.5); this.turn(start + this.buffer.duration - 2.5, 2);
  }

  private turn(at: number, rise: number) {
    const length = this.buffer!.duration, s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = this.buffer; s.connect(g); g.connect(this.out);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(1, at + rise);
    g.gain.setValueAtTime(1, at + length - 2.5); g.gain.linearRampToValueAtTime(0, at + length - 0.5);
    s.start(at);
    s.onended = () => { if (this.ctx.state !== "closed") this.turn(at + 2 * (length - 2.5), 2); };
  }

  async stop() {
    if (this.ctx.state === "closed") return;
    this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4);
    if (this.ctx.state === "running") await wait(2);
    await this.ctx.close();
  }
}

/** Pantalla de carga: negro, música y láminas en movimiento, sin fin hasta que el juego está listo. */
export class Intro {
  /** Mientras tapa el juego. */
  open = true;
  /** Ya se ve la primera lámina. */
  readonly shown: Promise<void>;
  private music = new Music();
  private began = Infinity;
  private load = 0;
  private order = shuffled();
  private abort!: () => void;
  private aborted = new Promise<void>((r) => (this.abort = r));

  constructor() {
    const notice = $("unmute");
    const wake = (e: Event) => { if (!(e.target as Element | null)?.closest?.("button")) void this.music.ctx.resume().catch(() => {}); };
    const hint = () => {
      const state = this.music.ctx.state;
      notice.hidden = state !== "suspended";
      if (state !== "suspended") for (const k of ["pointerdown", "keydown"]) removeEventListener(k, wake);
    };
    for (const k of ["pointerdown", "keydown"]) addEventListener(k, wake);
    this.music.ctx.onstatechange = hint;
    hint();
    this.shown = this.begin();
  }

  private async begin() {
    const first = this.image(0);
    // el negro dura lo justo; con una red lenta, no espera más de cinco segundos
    await Promise.all([wait(BLACK), Promise.race([Promise.all([first, this.music.loaded]), wait(5)])]);
    if (!this.open) return;
    this.began = performance.now();
    $("intro").classList.add("on");
    void this.music.play();
    void this.slides(first);
    this.draw();
  }

  private async image(i: number) {
    const img = new Image();
    img.src = file(`${this.order[i % this.order.length]}.webp`); img.alt = "";
    return img.decode().then(() => img, () => null);
  }

  private async slides(next: Promise<HTMLImageElement | null>) {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let old: HTMLImageElement | null = null;
    for (let i = 0; this.open; i++) {
      const img = await next;
      next = this.image(i + 1);
      if (img) {
        const [s0, x0, y0, s1, x1, y1] = MOVES[i % MOVES.length], gone = old;
        $("slides").append(img);
        img.animate({ opacity: [0, 1] }, { duration: FADE * 1000, easing: "ease-in-out" });
        if (!still) img.animate({ transform: [`scale(${s0}) translate(${x0}%, ${y0}%)`, `scale(${s1}) translate(${x1}%, ${y1}%)`] }, { duration: (SLIDE + FADE * 2) * 1000, fill: "forwards" });
        if (gone) setTimeout(() => gone.remove(), FADE * 1000 + 200);
        old = img;
      }
      await wait(SLIDE);
    }
  }

  /** Parte del juego ya cargada, de 0 a 1. */
  progress(share: number) { this.load = share; }

  private draw() {
    if (!this.open) return;
    // la barra no llega al final antes que la propia intro
    $("bar").style.transform = `scaleX(${Math.min(this.load, (performance.now() - this.began) / 1000 / SHORTEST)})`;
    setTimeout(() => this.draw(), 200);
  }

  /** Con el juego listo, espera a cumplir el tiempo mínimo, funde a negro y deja paso al menú. */
  async finish(menu: () => void) {
    await this.shown;
    await Promise.race([wait(Math.max(0, SHORTEST - (performance.now() - this.began) / 1000)), this.aborted]);
    if (!this.open) return;
    $("intro").classList.remove("on");
    await wait(0.9);
    this.open = false;
    menu();
    $("intro").classList.add("out");
    await wait(0.9);
    $("intro").remove();
  }

  /** La carga ha fallado: quita la intro sin esperar. */
  cancel() { this.open = false; this.abort(); $("intro").remove(); void this.music.stop(); }

  /** Empieza la partida: la música se apaga. */
  hush() { void this.music.stop(); }
}
