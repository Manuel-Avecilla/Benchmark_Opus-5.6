import type { Mark } from "../actors/sight";
import { Surface } from "../world/data";
import type { World } from "../world/world";
import type { Gps } from "./gps";

const DISPLAY = '"Bowlby One", Impact, sans-serif', TEXT = '"Barlow Condensed", "Arial Narrow", sans-serif', OUTSIDE = "#6b5f4a";
/** Texto con contorno negro, como el del resto de la interfaz. */
function lettering(g: CanvasRenderingContext2D, text: string, x: number, y: number, font: string, fill: string) {
  g.font = font; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
  g.strokeStyle = "#000"; g.lineWidth = 5; g.strokeText(text, x, y); g.fillStyle = fill; g.fillText(text, x, y);
}

const RES = 2; // metros por píxel del plano
/** Un color por clase de suelo, en el orden de Surface. */
const COLORS = ["#c3b189", "#f4f0e6", "#d6cbb5", "#93ab66", "#dcc7a4", "#b06a4c", "#5db4cb", "#cbb48c", "#c08a70", "#777", "#fff", "#fff", "#bfb07a", "#d3c8b2", "#7f9c4c", "#c9b46c"];

/** Símbolo del documento, para dibujarlo en un lienzo. */
const shape = (id: string) => new Path2D([...document.querySelectorAll(`#${id} path`)].map((p) => p.getAttribute("d")).join(""));
/** Lugares y vehículos que se señalan en el mapa. */
export interface Pin { x: number; z: number; icon: "i-caravana" | "i-blindado" | "i-pizza" | "i-burger" | "i-mercao" | "i-banco" | "i-caja" | "i-moto"; /** Cerrado: se ve apagado. */ off?: boolean; /** Si queda fuera del radar, se ve en el borde. */ far?: boolean }

/** Las entregas llevan su propia señal: la del destino la taparía. */
const marked = (pins: Pin[], t: { x: number; z: number }) => pins.some((p) => (p.icon === "i-caja" || p.icon === "i-moto") && Math.hypot(p.x - t.x, p.z - t.z) < 2);

/** Plano cenital común al radar y al mapa de pausa. */
export class MapView {
  private plan = document.createElement("canvas");
  private radar: CanvasRenderingContext2D;
  zoom = 1.4; cx = 0; cz = 0;

  constructor(private world: World, radar: HTMLCanvasElement, private big: HTMLCanvasElement, private gps: Gps) {
    this.radar = radar.getContext("2d")!;
    this.paint();
    this.controls();
  }

  /** Huellas de los edificios, en decímetros. */
  readonly rings: number[][][] = [];
  /** El mapa ha cambiado: el plano se rehace la próxima vez que haga falta. */
  stale = false;
  refresh() { if (this.stale) { this.stale = false; this.paint(); this.fill(this.rings); } }

  private paint() {
    const { info, terrain, streets } = this.world, [W, H] = info.size, w = W / RES, h = H / RES;
    this.plan.width = w; this.plan.height = h;
    const g = this.plan.getContext("2d")!, img = g.createImageData(w, h), parse = (c: string) => { const n = parseInt(c.length === 4 ? c.slice(1).replace(/./g, "$&$&") : c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }, rgb = COLORS.map(parse);
    // las calles del golf no son pistas de tierra batida: cada zona con nombre da su color
    const court = (x: number, z: number) => { const own = streets.places.find((p) => streets.inside(x, z, p.poly)); return own ? parse(own.color) : rgb[Surface.Pitch]; };
    for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) { const cls = terrain.classes[y * RES * W + x * RES], c = cls === Surface.Pitch ? court(info.west + x * RES, info.north + y * RES) : rgb[cls]; img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255; }
    g.putImageData(img, 0, 0);
    g.setTransform(1 / RES, 0, 0, 1 / RES, -info.west / RES, -info.north / RES);
    // fuera del límite jugable se apaga poco a poco hasta el color del fondo: el borde no es un corte
    const edge = new Path2D(); edge.rect(info.west - 400, info.north - 400, W + 800, H + 800);
    streets.poly.forEach(([x, z], i) => (i ? edge.lineTo(x, z) : edge.moveTo(x, z))); edge.closePath();
    g.fillStyle = OUTSIDE;
    for (const [blur, alpha] of [[9, 0.5], [45, 0.72]]) { g.filter = `blur(${blur}px)`; g.globalAlpha = alpha; g.fill(edge, "evenodd"); }
    g.filter = "none"; g.globalAlpha = 1;
    // y el rectángulo de datos se funde también con el fondo
    for (const [x0, z0, x1, z1] of [[0, 0, 1, 0], [W, 0, W - 1, 0], [0, 0, 0, 1], [0, H, 0, H - 1]]) {
      const fade = g.createLinearGradient(info.west + x0, info.north + z0, info.west + x0 + (x1 - x0) * 160, info.north + z0 + (z1 - z0) * 160);
      fade.addColorStop(0, OUTSIDE); fade.addColorStop(1, `${OUTSIDE}00`);
      g.fillStyle = fade; g.fillRect(info.west, info.north, W, H);
    }
  }

  /** Los edificios se añaden al plano a medida que se cargan sus sectores. */
  addBuildings(rings: number[][][]) { for (const r of rings) this.rings.push(r); this.fill(rings); }
  /** Un edificio ha cambiado de planta. */
  swap(old: number[][], now: number[][]) { const i = this.rings.indexOf(old); if (i >= 0) this.rings[i] = now; this.stale = true; }
  private fill(rings: number[][][]) {
    const g = this.plan.getContext("2d")!;
    g.fillStyle = "#8b6f58";
    g.beginPath();
    for (const b of rings) for (const r of b) { for (let i = 0; i < r.length; i += 2) i ? g.lineTo(r[i] / 10, r[i + 1] / 10) : g.moveTo(r[0] / 10, r[1] / 10); g.closePath(); }
    g.fill("evenodd");
  }

  drawRadar(x: number, z: number, yaw: number, marker: number, driving: boolean, marks: Mark[] = [], pins: Pin[] = []) {
    const g = this.radar, R = 100, scale = driving ? 0.62 : 0.95, { info } = this.world;
    // el lienzo tiene el doble de puntos que las unidades en que se dibuja
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.save();
    g.beginPath(); g.arc(R, R, R, 0, 7); g.clip();
    g.fillStyle = OUTSIDE; g.fillRect(0, 0, 200, 200);
    g.translate(R, R); g.rotate(yaw); g.scale(scale, scale); g.translate(-x, -z);
    g.drawImage(this.plan, info.west, info.north, info.size[0], info.size[1]);
    this.gps.trace(g); this.line(g, 5.5 / scale);
    // lo que ve cada agente, recortado por los muros: azul, y rojo si lo tiene a la vista
    for (const m of marks) if (m.cone.length) { g.beginPath(); g.moveTo(m.x, m.z); for (const p of m.cone) g.lineTo(p.x, p.z); g.closePath(); g.fillStyle = m.sees ? "rgba(226,56,36,.5)" : "rgba(30,96,255,.42)"; g.strokeStyle = m.sees ? "rgba(150,20,8,.8)" : "rgba(12,50,160,.75)"; g.lineWidth = 1 / scale; g.fill(); g.stroke(); }
    // la policía, en azul; la que queda fuera, en el borde
    for (const m of marks) { const dx = m.x - x, dz = m.z - z, k = Math.min(1, 92 / scale / (Math.hypot(dx, dz) || 1)); g.beginPath(); g.arc(x + dx * k, z + dz * k, 5.5 / scale, 0, 7); g.fillStyle = "#2f6fe0"; g.strokeStyle = "#000"; g.lineWidth = 2.5 / scale; g.fill(); g.stroke(); }
    g.restore();
    for (const p of pins) {
      const dx = (p.x - x) * scale, dz = (p.z - z) * scale, d = Math.hypot(dx, dz) || 1, k = d > 86 ? 86 / d : 1;
      if (k < 1 && !p.far) continue;
      this.pin(g, R + (dx * Math.cos(yaw) - dz * Math.sin(yaw)) * k, R + (dx * Math.sin(yaw) + dz * Math.cos(yaw)) * k, 10, p);
    }
    const t = this.gps.target;
    if (t && !marked(pins, t)) { const dx = (t.x - x) * scale, dz = (t.z - z) * scale, k = Math.min(1, 88 / (Math.hypot(dx, dz) || 1)); this.goal(g, R + (dx * Math.cos(yaw) - dz * Math.sin(yaw)) * k, R + (dx * Math.sin(yaw) + dz * Math.cos(yaw)) * k, 7); }
    lettering(g, "N", R + Math.sin(yaw) * 84, R - Math.cos(yaw) * 84, `400 17px ${DISPLAY}`, "#fff");
    g.save(); g.translate(R, R); g.rotate(marker); this.arrow(g, 9); g.restore();
  }
  /** Trazo de la ruta, con borde. */
  private line(g: CanvasRenderingContext2D, w: number) { if (!this.gps.route) return; g.lineJoin = g.lineCap = "round"; g.strokeStyle = "#3a1456"; g.lineWidth = w * 1.6; g.stroke(); g.strokeStyle = "#b44cf0"; g.lineWidth = w; g.stroke(); g.lineCap = "butt"; }
  /** Señal del destino. */
  private goal(g: CanvasRenderingContext2D, x: number, y: number, r: number) { g.beginPath(); g.moveTo(x, y - r * 1.35); g.lineTo(x + r * 1.35, y); g.lineTo(x, y + r * 1.35); g.lineTo(x - r * 1.35, y); g.closePath(); g.fillStyle = "#b44cf0"; g.strokeStyle = "#000"; g.lineWidth = r * 0.7; g.lineJoin = "round"; g.stroke(); g.fill(); g.beginPath(); g.arc(x, y, r * 0.42, 0, 7); g.fillStyle = "#fff"; g.fill(); }
  private icons = new Map<string, Path2D>();
  private pin(g: CanvasRenderingContext2D, x: number, y: number, r: number, { icon, off }: Pin) {
    let path = this.icons.get(icon);
    if (!path) this.icons.set(icon, (path = shape(icon)));
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = off ? "#8a8378" : icon === "i-caja" || icon === "i-moto" ? "#f29a3a" : icon === "i-blindado" ? "#f6c500" : "#f4f0e6"; g.strokeStyle = "#000"; g.lineWidth = r * 0.22; g.fill(); g.stroke();
    g.save(); g.translate(x, y); g.scale(r / 15, r / 15); g.translate(-12, -12); g.fillStyle = "#1b1710"; g.fill(path, "evenodd"); g.restore();
  }
  private arrow(g: CanvasRenderingContext2D, s: number) {
    g.beginPath(); g.moveTo(0, -s * 1.3); g.lineTo(s, s); g.lineTo(0, s * 0.5); g.lineTo(-s, s); g.closePath();
    g.fillStyle = "#fff"; g.strokeStyle = "#000"; g.lineWidth = 4; g.lineJoin = "round"; g.stroke(); g.fill();
  }

  private controls() {
    let drag: [number, number] | null = null, moved = 0;
    const redraw = () => this.drawBig();
    this.big.addEventListener("pointerdown", (e) => { drag = [e.clientX, e.clientY]; moved = 0; this.big.setPointerCapture(e.pointerId); });
    this.big.addEventListener("pointerup", (e) => { if (drag && moved < 6) this.mark(e.offsetX, e.offsetY, e.button); drag = null; });
    this.big.addEventListener("contextmenu", (e) => e.preventDefault());
    this.big.addEventListener("pointermove", (e) => { if (!drag || (moved += Math.abs(e.clientX - drag[0]) + Math.abs(e.clientY - drag[1])) < 6) return; this.cx -= (e.clientX - drag[0]) / this.zoom; this.cz -= (e.clientY - drag[1]) / this.zoom; drag = [e.clientX, e.clientY]; redraw(); });
    this.big.addEventListener("wheel", (e) => { e.preventDefault(); this.scale(e.deltaY < 0 ? 1.2 : 1 / 1.2); }, { passive: false });
    addEventListener("resize", () => { if (this.big.clientWidth) redraw(); });
  }

  /** Amplía o reduce; con 0 vuelve a centrar en el jugador. */
  scale(k: number) {
    if (k) this.zoom = Math.min(5, Math.max(0.2, this.zoom * k)); else { this.cx = this.me.x; this.cz = this.me.z; }
    this.drawBig();
  }

  /** Marca el destino donde se pulsa, o en el lugar señalado que haya debajo. Sobre la señal, o con el botón derecho, la quita. */
  private mark(px: number, py: number, button: number) {
    const c = this.big, x = this.cx + (px - c.clientWidth / 2) / this.zoom, z = this.cz + (py - c.clientHeight / 2) / this.zoom, over = (p: { x: number; z: number }, r: number) => Math.hypot(p.x - x, p.z - z) * this.zoom < r, { gps } = this;
    let ok = true;
    if (button === 2 || (gps.target && over(gps.target, 16))) gps.clear();
    else { const to = this.pins.find((p) => over(p, 18)) ?? { x, z }; ok = gps.set(to.x, to.z, { ...this.me, heading: this.me.a }, this.driving); }
    this.onMark(ok); this.drawBig();
  }
  onMark: (ok: boolean) => void = () => {};
  private driving = false;
  private me = { x: 0, z: 0, a: 0 };
  private pins: Pin[] = [];
  open(x: number, z: number, heading: number, pins: Pin[] = [], driving = false) { this.pins = pins; this.driving = driving; this.me = { x, z, a: heading }; this.cx = x; this.cz = z; this.drawBig(); }

  private drawBig() {
    const c = this.big, dpr = devicePixelRatio, w = c.clientWidth, h = c.clientHeight, g = c.getContext("2d")!, { info, streets } = this.world, k = this.zoom;
    c.width = w * dpr; c.height = h * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = OUTSIDE; g.fillRect(0, 0, w, h);
    const sx = (x: number) => (x - this.cx) * k + w / 2, sy = (z: number) => (z - this.cz) * k + h / 2;
    g.drawImage(this.plan, sx(info.west), sy(info.north), info.size[0] * k, info.size[1] * k);
    this.gps.trace(g, sx, sy); this.line(g, 6);
    // nombres: primero las calles largas, sin solaparse
    const boxes: number[][] = [], best = new Map<string, (typeof streets.edges)[number]>();
    for (const e of streets.edges) if (e.n && !e.gone && (best.get(e.n)?.len ?? 0) < e.len) best.set(e.n, e);
    g.font = `600 15px ${TEXT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
    const label = (text: string, x: number, y: number, a: number, fill: string) => {
      const tw = g.measureText(text).width / 2 + 4, bx = Math.abs(Math.cos(a)) * tw + 7, by = Math.abs(Math.sin(a)) * tw + 7;
      if (x < -50 || y < -50 || x > w + 50 || y > h + 50 || boxes.some((b) => Math.abs(b[0] - x) < b[2] + bx && Math.abs(b[1] - y) < b[3] + by)) return;
      boxes.push([x, y, bx, by]);
      g.save(); g.translate(x, y); g.rotate(a); g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 3; g.strokeText(text, 0, 0); g.fillStyle = fill; g.fillText(text, 0, 0); g.restore();
    };
    for (const [, x, z, name] of info.metro) if (name && streets.inside(x / 10, z / 10)) label(`Metro ${name}`, sx(x / 10), sy(z / 10), 0, "#1f6b3a");
    if (k > 0.25) for (const [name, x, z] of info.places) label(name, sx(x / 10), sy(z / 10), 0, "#3f6a1f");
    if (k > 0.5) for (const [name, x, z] of info.parks) label(name, sx(x / 10), sy(z / 10), 0, "#3f6a1f");
    for (const e of [...best.values()].sort((a, b) => b.len - a.len)) {
      if (e.len * k < 34) break;
      const p = streets.at(e, e.len / 2);
      if (!streets.inside(p.x, p.z)) continue;
      let a = Math.atan2(-Math.cos(p.a), -Math.sin(p.a));
      if (a > Math.PI / 2) a -= Math.PI; else if (a < -Math.PI / 2) a += Math.PI;
      label(e.n, sx(p.x), sy(p.z), a, "#2a2118");
    }
    for (const p of this.pins) this.pin(g, sx(p.x), sy(p.z), 15, p);
    if (this.gps.target && !marked(this.pins, this.gps.target)) this.goal(g, sx(this.gps.target.x), sy(this.gps.target.z), 11);
    g.save(); g.translate(sx(this.me.x), sy(this.me.z)); g.rotate(-this.me.a); this.arrow(g, 11); g.restore();
  }
}
