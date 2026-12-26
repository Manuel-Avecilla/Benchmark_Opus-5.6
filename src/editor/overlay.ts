import { BAYS, lotPlan, spotIn, type Space } from "../map/bays";
import { GROUNDS, isClosed, type Feature, type Item, type Road, type Street, type Zone } from "../map/edits";
import { along, areaOf, mitres, square, sweptBy, triangles, type Pt } from "../map/shapes";
import type { Building } from "../world/data";
import type { Editor, Section } from "./editor";
import { pose, ringsOf } from "../world/reshape";
import { outlineOf, spotOf } from "../map/ramps";
import { adrift } from "../map/shift";
import { figureOf } from "../world/figures";
import { corners, edges, tall } from "./pick";

const SUN = "#f2b134", WHITE = "#fff", INK = "rgba(20,14,26,.9)", RED = "#ef5a3c", TEXT = '600 15px "Barlow Condensed", "Arial Narrow", sans-serif';
const num = (v: number) => v.toLocaleString("es-ES", { maximumFractionDigits: 1 });

/** Dibujo de líneas, asas y medidas por encima del mapa. */
export class Overlay {
  readonly canvas = document.createElement("canvas");
  private g = this.canvas.getContext("2d")!;

  constructor(private ed: Editor) {}

  draw() {
    const { ed, g, canvas: c } = this, d = Math.min(devicePixelRatio, 2), W = innerWidth, H = innerHeight;
    if (c.width !== W * d || c.height !== H * d) { c.width = W * d; c.height = H * d; }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
    g.lineJoin = g.lineCap = "round"; g.font = TEXT; g.textAlign = "center"; g.textBaseline = "middle";
    const f = ed.view(), { tool, draft, cursor } = ed;
    // lo cambiado a mano que no se distingue a simple vista
    if (tool === "zona" || tool === "aparcar" || (tool === "elegir" && !f)) for (const o of ed.doc.now.add) if ((o.t === "borrado" && !o.r) || o.t === "recinto") this.shape(o, "rgba(255,255,255,.35)", 1.5);
    if (tool === "edificio" || f?.t === "edificio") this.ruins();
    if (tool === "calle") this.joints();
    if (tool === "calle" || tool === "elegir") this.knots();
    if (ed.striking) this.slots();
    if (tool === "borrar") { if (ed.hover && !ed.press) this.doomed(ed.hover); }
    else if (ed.hover?.t === "edificio") { if (!(ed.sel?.t === "edificio" && ed.building === ed.hover.o)) this.house(ed.hover.o, ed.style ? SUN : WHITE, 2); }
    else if (ed.hover && !ed.temp) { if (ed.hover.t === "coche") this.ring(ed.hover.o.x, ed.hover.o.z, 2.4, WHITE); else { const h = ed.viewOf(ed.hover); if (h && h.id + JSON.stringify(h) !== (f?.id ?? "") + JSON.stringify(f)) this.shape(h, WHITE, 2.5); } }
    if (ed.sel?.t === "coche") { const o = ed.world.scene.cars.find((k) => k.key === ed.sel!.key); if (o) this.ring(o.x, o.z, 2.4, SUN); }
    if (f?.t === "edificio" && f.gone) this.plot(ed.world.building(f.key)!, SUN);
    else if (ed.building) { this.house(ed.building, SUN, 2.5, ed.molding ? null : ed.walls(ed.building)); if (ed.temp?.t === "edificio") { if (ed.roofing) this.roof(ed.building); this.moved(ed.building); this.raised(ed.building); } }
    else if (f) {
      this.shape(f, SUN, 3);
      if (f.t === "calle" || f.t === "via") this.section(ed.section(f, ed.sel!.at), f); else if ("p" in f && ed.temp) this.sizes(f.p, isClosed(f));
    }
    if (ed.reach && f?.t === "calle") { const line = ed.axis(f), tip = line[ed.reach.end ? line.length - 1 : 0]; this.path([tip, ed.reach.to], false, SUN, 3, [8, 6]); this.sizes([tip, ed.reach.to], false); }
    for (const { g: k, at, up } of ed.grips()) this.grip(at, k.k, (k.k === "punto" && k.i === ed.vertex) || (k.k === "esquina" && k.i === ed.vertex && k.ring === ed.ring), up, k.k === "punta" ? k.end : 0);
    if (tool === "zona" || tool === "suelo" || tool === "muro" || tool === "aparcar" || tool === "marca" || tool === "calle" || ed.cutting) this.sketch();
    if (ed.tip) this.rubber();
    if (ed.planting && tool !== "pegatina" && draft.length && cursor) this.path([draft[0], cursor], false, WHITE, 1.5, [5, 5]);
    if (tool === "hueco") {
      const from = ed.breaching;
      if (from) { this.dot(from, SUN); if (cursor && ed.snapped) this.path([from, cursor], false, RED, 4); }
      if (cursor && ed.snapped) this.dot(cursor, WHITE);
    }
  }

  /** Plantas de los edificios quitados. */
  private ruins() { for (const { key, gone } of this.ed.world.scene.dresses.values()) { const b = gone && this.ed.world.building(key); if (b) this.plot(b, "rgba(239,90,60,.8)"); } }
  private plot(b: Building, color: string) { for (const r of ringsOf(b.from ?? b)) this.path(r, true, color, 2, [6, 6]); }
  /** Dónde se juntan las calles: un punto, un cruce; un aro rojo, una punta suelta; en amarillo, lo puesto a mano. */
  private joints() {
    const { ed, g } = this, { x, z, dist } = ed.orbit;
    if (dist < 500) for (const j of ed.world.streets.joints.values()) {
      if (Math.abs(j.x - x) > dist * 1.6 || Math.abs(j.z - z) > dist * 1.6) continue;
      const q = ed.screen(j.x, j.z);
      if (!q) continue;
      g.beginPath(); g.arc(...q, j.n > 1 ? 4 : 5, 0, 7); g.lineWidth = 2;
      if (j.n > 1) { g.fillStyle = "#8fc7ff"; g.strokeStyle = "#000"; g.fill(); } else g.strokeStyle = RED;
      g.stroke();
    }
  }
  /** Divisiones y uniones hechas a mano, y la unión que se está haciendo. */
  private knots() {
    const { ed } = this;
    for (const f of ed.doc.now.add) if (f.t === "corte" || f.t === "union") this.knot([f.x, f.z], ed.sel?.id === f.id || (ed.hover?.t === "nudo" && ed.hover.o.id === f.id) ? WHITE : SUN);
    const { hooked, cursor } = ed;
    if (hooked) { if (cursor) this.path([hooked.at, cursor], false, SUN, 2.5, [8, 6]); this.knot(hooked.at, SUN); }
  }
  private knot([x, z]: Pt, color: string) { const q = this.ed.screen(x, z), { g } = this; if (!q) return; g.beginPath(); g.moveTo(q[0], q[1] - 9); g.lineTo(q[0] + 9, q[1]); g.lineTo(q[0], q[1] + 9); g.lineTo(q[0] - 9, q[1]); g.closePath(); g.fillStyle = color; g.strokeStyle = "#000"; g.lineWidth = 2; g.fill(); g.stroke(); }
  /** Plazas quitadas, y la que se quitaría o devolvería ahora. */
  private slots() {
    const { ed } = this, { slot } = ed, { x, z, dist } = ed.orbit, back = ed.doc.now.add.find((f) => f.t === "plaza" && f.id === slot?.id);
    for (const f of ed.doc.now.add) if (f.t === "plaza" && !f.car && Math.abs(f.x - x) < dist * 1.6 && Math.abs(f.z - z) < dist * 1.6) this.space(f, f === back ? SUN : "rgba(255,255,255,.7)", f === back ? 3 : 1.5, [5, 4]);
    for (const f of ed.struck) this.space(f, RED, 3);
    if (slot && !back && !ed.press?.moved) this.space(slot, RED, 3);
  }
  private space(s: Space, color: string, width: number, dash: number[] = []) {
    const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => spotIn(s, (u * s.w) / 2, (v * s.l) / 2));
    this.path(p, true, color, width, dash); this.path([p[0], p[2]], false, color, width * 0.6, dash); this.path([p[1], p[3]], false, color, width * 0.6, dash);
  }

  /** Punta de la goma o del pincel, y lo que lleva recorrido. */
  private rubber() {
    const { ed, g } = this, { cursor, draft, tool, tip: r, opt } = ed, k = opt.pincel.k, color = tool === "borrar" ? "#ef5a3c" : k === "original" ? "#78c8ff" : ed.tone(k).c ?? GROUNDS[k].swatch;
    const line = draft.length ? draft : ed.straight ? [ed.last!, cursor!] : [], zone = tool === "pincel" && line.length ? ed.painted(line) : null, free = tool === "borrar" || !ed.figure;
    if (line.length && (zone || tool === "borrar")) {
      // el ancho del trazo cambia con la distancia a la cámara: se dibuja tramo a tramo
      g.save(); g.globalAlpha = tool === "borrar" ? 0.4 : 0.75; g.fillStyle = color; g.beginPath();
      for (const q of zone ? this.pieces(zone) : sweptBy(line, r)) { const pts = q.map(([x, z]) => ed.screen(x, z)); if (pts.some((s) => !s)) continue; pts.forEach((s, i) => (i ? g.lineTo(...s!) : g.moveTo(...s!))); g.closePath(); }
      g.fill("nonzero"); g.restore();
    }
    // en una figura importan sus medidas, y dónde están sus puntas
    if (!free && line.length > 1) { const side = zone && zone.p.length > 3 ? [[zone.p[0], zone.p[1]], [zone.p[1], zone.p[2]]] : [[line[0], line[1]]]; for (const [a, b] of side) { const m = ed.screen((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); if (m) this.tag(`${num(Math.hypot(a[0] - b[0], a[1] - b[1]))} m`, m[0], m[1] - 14); } }
    if (cursor && ed.snapped) { const q = ed.screen(...cursor); if (q) { g.strokeStyle = SUN; g.lineWidth = 2; g.strokeRect(q[0] - 6, q[1] - 6, 12, 12); } }
    if (cursor) { const tip = tool === "pincel" ? (opt.pincel.figura === "relleno" ? null : ed.painted([cursor])) : null; if (tip?.a !== undefined) this.path(square(cursor, r, tip.a), true, WHITE, 2); else if (tool === "borrar" || tip) this.ring(cursor[0], cursor[1], r, tool === "borrar" ? RED : WHITE, 2); if (tool === "pincel" && !line.length) { const q = ed.screen(...cursor); if (q) { g.beginPath(); g.arc(...q, 5, 0, 7); g.fillStyle = color; g.fill(); } } }
  }
  /** Piezas de suelo que ocupa una zona o una pincelada. */
  private pieces(f: Zone) { return f.r ? sweptBy(f.p, f.r, f.a) : triangles(f.p); }
  /** Lo que se ha movido, girado o elevado un edificio mientras se arrastra. */
  private moved(b: Building) {
    const { ed } = this, f = ed.temp, m = f?.t === "edificio" ? f.move : undefined, q = b.r[0], at = ed.screen(q[0] / 10, q[1] / 10, b.t - ed.world.terrain.bare(q[0] / 10, q[1] / 10));
    if (!at || f?.t !== "edificio") return;
    const text = ed.press?.act === "mover" && m ? `${num(Math.hypot(...m))} m desde su sitio` : ed.grip?.k === "rumbo" ? `${num(f.turn ?? 0)}°` : ed.grip?.k === "nivel" ? `${(f.lift ?? 0) > 0 ? "+" : ""}${num(f.lift ?? 0)} m` : "";
    if (text) this.tag(text, at[0], at[1] - 22);
  }
  /** Alto que va a tener un edificio mientras se cambia. */
  private raised(b: Building) {
    const { ed } = this, f = ed.temp, q = ringsOf(b)[0][0], at = ed.screen(...q, b.t - ed.world.terrain.bare(...q));
    if (at && f?.t === "edificio" && !ed.press && !ed.roofing) this.tag(`${num(ed.tallness(b))} m, ${b.f === 1 ? "una planta" : `${b.f} plantas`}`, at[0], at[1] - 22);
  }
  /** Lo que se llevaría un clic de la goma. */
  private doomed(h: NonNullable<Editor["hover"]>) {
    const { ed } = this, row = ed.doomed(h);
    if (row) { for (const c of row) this.ring(c.x, c.z, 1.7, RED, 2.5); if (row.length > 1) { const q = ed.screen(...(ed.cursor ?? [row[0].x, row[0].z])); if (q) this.tag(`${row.length} coches y sus rayas`, q[0], q[1] - 26); } }
    else if (h.t === "coche") this.ring(h.o.x, h.o.z, 2.4, RED);
    else if (h.t === "edificio") this.house(h.o, RED, 3);
    else if (h.t === "muro" && ed.opt.goma.tramo && ed.cursor) { const [, , a, b] = ed.stretch(h.o, ed.cursor); this.path([a, b], false, RED, 4); }
    else { const f = ed.viewOf(h); if (f) this.shape(f, RED, 3.5); }
  }
  /** Aristas de un edificio; con `only`, solo las de esas paredes van gruesas. */
  private house(b: Building, color: string, width: number, only: number[] | null = null) {
    const { g, ed } = this, { terrain } = ed.world, all = edges(b), bold = width;
    if (only) width = 1;
    const at = ([x, z]: Pt, y: number) => ed.screen(x, z, y - terrain.bare(x, z)), low = b.b ?? (b.air ? b.sill! : b.g), wall = (e: { a: Pt; b: Pt }) => [at(e.a, low), at(e.b, low), at(e.b, b.t), at(e.a, b.t)];
    const draw = (pts: (Pt | null)[], close: boolean) => { if (pts.some((q) => !q)) return; g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(...q!) : g.moveTo(...q!))); if (close) g.closePath(); g.strokeStyle = "rgba(0,0,0,.5)"; g.lineWidth = width + 2; g.stroke(); g.strokeStyle = color; g.lineWidth = width; g.stroke(); };
    for (const e of all) { draw([at(e.a, b.t), at(e.b, b.t)], false); draw([at(e.a, low), at(e.b, low)], false); if (Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) > 1.5) draw([at(e.a, low), at(e.a, b.t)], false); }
    width = bold + 1;
    for (const i of only ?? []) { const q = wall(all[i]); if (q.some((s) => !s)) continue; draw(q, true); }
  }

  /** Lo que se está trazando, con la forma que va a tener. */
  private sketch() {
    const { ed } = this, { draft, cursor, tool } = ed;
    if (cursor && ed.snapped) { const q = ed.screen(...cursor); if (q) { this.g.strokeStyle = SUN; this.g.lineWidth = 2; this.g.strokeRect(q[0] - 6, q[1] - 6, 12, 12); } }
    if (!draft.length || !cursor || ed.press) { if (cursor && !ed.snapped && !ed.hover && tool !== "calle") this.dot(cursor, WHITE, 2.5); return; }
    const p = [...draft, cursor], { closed } = ed, f = ed.cutting || tool === "zona" || (closed && p.length < 3) ? null : ed.shape(p);
    if (f && f.t !== "muro") this.shape(f, WHITE, 2, true);
    if (tool === "zona" && p.length > 2) this.fill(p, ed.opt.accion === "vaciar" ? "rgba(239,90,60,.25)" : "rgba(120,200,255,.25)");
    const two = ed.cutting ? ed.pieces(p) : null, whole = ed.view();
    if (two && whole?.t === "edificio") this.fill(two[1][0].map(pose(ed.world.building(whole.key)!, whole).to), "rgba(239,90,60,.45)");
    this.path(p, closed && p.length > 2, tool === "zona" ? RED : SUN, 2);
    for (const q of draft) this.dot(q, SUN);
    this.sizes(p, closed);
  }

  /** Medida del último tramo y total. */
  private sizes(p: Pt[], closed: boolean) {
    const { ed } = this, n = p.length, a = p[n - 2], b = p[n - 1], m = ed.screen((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), q = ed.screen(...b);
    if (m && !ed.temp) this.tag(`${num(Math.hypot(a[0] - b[0], a[1] - b[1]))} m`, m[0], m[1] - 14);
    if (q && (n > 2 || ed.temp)) this.tag(ed.measure(p, closed), q[0] + 14, q[1] + 24);
  }

  /** Línea en pantalla: se trocea para que siga el terreno y se corta en lo que queda detrás. */
  private trace(p: Pt[], closed: boolean) {
    const { g, ed } = this, line = closed ? [...p, p[0]] : p;
    let on = false;
    g.beginPath();
    const to = (x: number, z: number) => { const q = ed.screen(x, z); if (!q) { on = false; return; } if (on) g.lineTo(...q); else g.moveTo(...q); on = true; };
    to(...line[0]);
    for (let i = 1; i < line.length; i++) { const [ax, az] = line[i - 1], [bx, bz] = line[i], n = Math.min(40, Math.ceil(Math.hypot(bx - ax, bz - az) / 8)) || 1; for (let k = 1; k <= n; k++) to(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n); }
  }
  private path(p: Pt[], closed: boolean, color: string, width: number, dash: number[] = []) {
    const { g } = this;
    this.trace(p, closed);
    g.setLineDash(dash); g.strokeStyle = "rgba(0,0,0,.55)"; g.lineWidth = width + 2; g.stroke(); g.strokeStyle = color; g.lineWidth = width; g.stroke(); g.setLineDash([]);
  }
  private fill(p: Pt[], color: string) { this.trace(p, true); this.g.fillStyle = color; this.g.fill(); }
  private dot([x, z]: Pt, color: string, r = 4) { const q = this.ed.screen(x, z); if (!q) return; const { g } = this; g.beginPath(); g.arc(...q, r, 0, 7); g.fillStyle = color; g.strokeStyle = "#000"; g.lineWidth = 1.5; g.fill(); g.stroke(); }
  private ring(x: number, z: number, r: number, color: string, width = 3) { this.path(Array.from({ length: 24 }, (_, i): Pt => [x + Math.cos((i / 24) * 6.283) * r, z + Math.sin((i / 24) * 6.283) * r]), true, color, width); }
  private tag(text: string, x: number, y: number) { const { g } = this, w = g.measureText(text).width + 12; g.fillStyle = INK; g.fillRect(x - w / 2, y - 10, w, 20); g.fillStyle = WHITE; g.fillText(text, x, y + 1); }
  private grip(at: Pt, kind: string, on: boolean, up?: number, end = 0) {
    const q = this.ed.screen(...at, up), { g } = this;
    if (!q) return;
    // las dos puntas de una calle, con su nombre
    if (kind === "punta") { g.beginPath(); g.arc(...q, 9, 0, 7); g.fillStyle = SUN; g.strokeStyle = "#000"; g.lineWidth = 2; g.fill(); g.stroke(); this.tag(end ? "Final" : "Principio", q[0], q[1] - 22); return; }
    g.beginPath(); g.fillStyle = on ? SUN : WHITE; g.strokeStyle = "#000"; g.lineWidth = 2;
    if (kind === "timon" || kind === "cumbre" || kind === "rumbo" || kind === "nivel") { const q0 = q; g.arc(...q0, 11, 0, 7); g.fillStyle = SUN; g.fill(); g.stroke(); g.beginPath(); g.lineWidth = 2; if (kind === "cumbre" || kind === "nivel") { g.moveTo(q0[0] - 4, q0[1] - 3); g.lineTo(q0[0], q0[1] - 7); g.lineTo(q0[0] + 4, q0[1] - 3); g.moveTo(q0[0] - 4, q0[1] + 3); g.lineTo(q0[0], q0[1] + 7); g.lineTo(q0[0] + 4, q0[1] + 3); } else { g.arc(...q0, 5.5, -2.6, 1.6); g.lineTo(q0[0] + 3.5, q0[1] + 7.5); } g.stroke(); return; }
    if (kind === "punto" || kind === "esquina" || kind === "ancho" || kind === "largo") g.rect(q[0] - 5, q[1] - 5, 10, 10); else if (kind === "eje") { g.moveTo(q[0], q[1] - 10); g.lineTo(q[0] + 10, q[1]); g.lineTo(q[0], q[1] + 10); g.lineTo(q[0] - 10, q[1]); g.closePath(); } else g.arc(...q, kind === "medio" ? 3.5 : kind === "pared" ? 5 : 7, 0, 7);
    if (kind === "medio") g.globalAlpha = 0.8;
    g.fill(); g.stroke(); g.globalAlpha = 1;
  }

  /** Contorno de un cambio. */
  private shape(f: Feature, color: string, width: number, full = false) {
    switch (f.t) {
      case "arbol": this.ring(f.x, f.z, f.r, color, width); { const { ed } = this, a = ed.screen(f.x, f.z), b = ed.screen(f.x, f.z, tall({ ...f, key: "", seed: 0 })); if (a && b) { const { g } = this; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.strokeStyle = color; g.lineWidth = 1.5; g.setLineDash([3, 4]); g.stroke(); g.setLineDash([]); } } break;
      case "objeto": if (figureOf(f.k) || f.y || f.s) { this.crate(f, color, width); break; } this.ring(f.x, f.z, 1.1, color, width); this.path([[f.x, f.z], [f.x + Math.sin(f.a) * 1.1, f.z + Math.cos(f.a) * 1.1]], false, color, width); break;
      case "suelo": if (f.r && f.a !== undefined) { this.blocks(f, color, width); break; } if (f.r) { this.stroke(f.p, f.r, color, width); break; } if (full && f.k !== "original") this.fill(f.p, `${GROUNDS[f.k].swatch}aa`); this.path(f.p, true, color, width); break;
      case "recinto": this.path(f.p, true, color, width); if (full && Math.abs(areaOf(f.p)) < 40000) for (const s of lotPlan(f).stripes) this.path([s.p[0], s.p[2]], false, "rgba(255,255,255,.8)", 1); break;
      case "borrado": if (f.r) { this.stroke(f.p, f.r, color, width); break; } this.path(f.p, true, color, width, [6, 6]); break;
      case "fila": {
        this.path(f.p, false, color, width);
        const { deep, step } = BAYS[f.k], n = mitres(f.p), far = f.p.map(([x, z], i): Pt => [x + n[i][0] * deep * f.side, z + n[i][1] * deep * f.side]);
        this.path(far, false, color, 1.5);
        for (const q of along(f.p, step, 0)) this.path([[q.x, q.z], [q.x - q.dz * deep * f.side, q.z + q.dx * deep * f.side]], false, color, 1);
        break;
      }
      case "pegatina": case "rampa": this.path(outlineOf(f), true, color, width); if (f.t === "rampa" && f.k === "elevado") for (const k of [-1, 1]) this.path([spotOf(f, -f.w / 2, (k * f.d) / 2), spotOf(f, f.w / 2, (k * f.d) / 2)], false, color, 1.5, [5, 5]); break;
      case "calle": case "via": this.road(f, color, width); break;
      case "edificio": break;
      case "corte": case "union": this.knot([f.x, f.z], color); break;
      case "plaza": this.space(f, color, width); break;
      default: this.path(f.p, false, color, width);
    }
  }

  /** Caja que ocupa una figura, con una flecha en su frente. */
  private crate(f: Item, color: string, width: number) {
    const { g, ed } = this, c = corners(f).map(([x, z, y]) => ed.screen(x, z, y));
    g.beginPath();
    for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) if (c[a] && c[b]) { g.moveTo(...c[a]!); g.lineTo(...c[b]!); }
    g.strokeStyle = "rgba(0,0,0,.5)"; g.lineWidth = width + 1; g.stroke(); g.strokeStyle = color; g.lineWidth = width - 1; g.stroke();
  }
  /** Tejado que va a tener un edificio, con sus faldones sombreados. */
  private roof(b: Building) {
    if (!b.q) return;
    const { g, ed } = this, { terrain } = ed.world, eye = ed.orbit.camera.position, [v, index] = b.q, faces: { d: number; p: Pt[]; k: number }[] = [];
    for (let i = 0; i < index.length; i += 3) {
      const t = [0, 1, 2].map((k) => { const n = index[i + k] * 3; return [v[n] / 10, b.t + v[n + 2] / 100, v[n + 1] / 10]; }), p = t.map(([x, y, z]) => ed.screen(x, z, y - terrain.bare(x, z)));
      if (p.some((q) => !q)) continue;
      const [ux, uy, uz] = [0, 1, 2].map((k) => t[1][k] - t[0][k]), [wx, wy, wz] = [0, 1, 2].map((k) => t[2][k] - t[0][k]), nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = (Math.hypot(nx, ny, nz) || 1) * Math.sign(ny || 1);
      faces.push({ d: t.reduce((s, q) => s + Math.hypot(q[0] - eye.x, q[1] - eye.y, q[2] - eye.z), 0), p: p as Pt[], k: 62 + ((nx * -0.5 + ny * 0.6 + nz * 0.35) / l) * 26 });
    }
    for (const f of faces.sort((m, n) => n.d - m.d)) { g.beginPath(); f.p.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.closePath(); g.fillStyle = g.strokeStyle = `hsl(38 85% ${f.k}%)`; g.lineWidth = 1; g.fill(); g.stroke(); }
  }
  /** Pincelada cuadrada: su mancha y, si es de un solo trazo, el borde. */
  private blocks(f: Zone, color: string, width: number) {
    const { g } = this, parts = this.pieces(f);
    g.save(); g.globalAlpha = 0.35; g.fillStyle = color; g.beginPath();
    for (const p of parts) { const pts = p.map(([x, z]) => this.ed.screen(x, z)); if (pts.some((s) => !s)) continue; pts.forEach((s, i) => (i ? g.lineTo(...s!) : g.moveTo(...s!))); g.closePath(); }
    g.fill("nonzero"); g.restore();
    if (parts.length === 1) this.path(parts[0], true, color, width);
  }
  /** Borde de una pincelada. */
  private stroke(p: Pt[], r: number, color: string, width: number) {
    if (p.length < 2) { this.ring(...p[0], r, color, width); return; }
    const n = mitres(p), side = (d: number) => p.map(([x, z], i): Pt => [x + n[i][0] * d, z + n[i][1] * d]), cap = (at: Pt, k: number, turn: number) => Array.from({ length: 7 }, (_, i): Pt => { const a = Math.atan2(n[k][1], n[k][0]) + turn + (i / 8 + 0.0625) * Math.PI; return [at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r]; });
    this.path([...side(-r), ...cap(p[p.length - 1], p.length - 1, Math.PI), ...side(r).reverse(), ...cap(p[0], 0, 0)], true, color, width);
  }

  private road(f: Road | Street, color: string, width: number) {
    const { ed } = this, p = ed.axis(f), n = mitres(p), s = ed.sides(f), line = (d: number) => p.map(([x, z], i): Pt => [x + n[i][0] * d, z + n[i][1] * d]), gone = f.t === "calle" && f.gone;
    if (gone) { this.path(p, false, RED, width, [8, 8]); return; }
    for (const side of [1, -1]) {
      const h = side > 0 ? s.r : s.l, deep = h.bay === "no" ? 0 : BAYS[h.bay].deep;
      this.path(line((s.w / 2) * side), false, color, width);
      if (deep) this.path(line((s.w / 2 + deep) * side), false, "#8fc7ff", 1.5, [6, 5]);
      // el borde de una acera que no se ha tocado es el que tiene en el mapa
      const own = f.t === "calle" ? f[side > 0 ? "r" : "l"]?.walk ?? (f.carry && adrift(f) ? h.walk : undefined) : h.walk;
      if (own) this.path(line((s.w / 2 + deep + own) * side), false, color, 1.5, [2, 5]);
      else if (own === undefined && f.t === "calle") {
        const m = ed.world.composer.profile(ed.world.composer.lane(f.key)!);
        const off = adrift(f) ? ed.world.composer.offsets(f, ed.doc.now.add.filter((o): o is Road => o.t === "calle")) : null;
        let run: Pt[] = [];
        const [head, tail] = f.ends ?? [0, 0], last = m.cum.length - 1;
        m.cuts[side > 0 ? 0 : 1].forEach((c, i, all) => { if (!c.cross && m.cum[i] >= head && m.cum[i] <= m.cum[last] - tail && c.out > s.w / 2 + 0.3 + (off ? off[i] * side : 0)) run.push([m.line[i][0] + m.right[i][0] * c.out * side, m.line[i][1] + m.right[i][1] * c.out * side]); if ((c.cross || i === all.length - 1) && run.length) { if (run.length > 1) this.path(run, false, color, 1.5, [2, 5]); run = []; } });
      }
    }
    // sentido de la marcha
    const one = f.one ?? (f.t === "calle" && ed.world.composer.lane(f.key)?.o ? 1 : 0);
    for (const q of along(p, 24, 12)) for (const k of one ? [one] : [1, -1]) { const x = q.x - (one ? 0 : q.dz * s.w * 0.22 * k), z = q.z + (one ? 0 : q.dx * s.w * 0.22 * k), a = (u: number, v: number): Pt => [x + q.dx * u * k - q.dz * v, z + q.dz * u * k + q.dx * v]; this.path([a(-1.5, 0), a(1.5, 0)], false, "rgba(255,255,255,.8)", 1.5); this.path([a(0.6, 0.8), a(1.5, 0), a(0.6, -0.8)], false, "rgba(255,255,255,.8)", 1.5); }
  }

  /** Corte de la calle con la medida de cada parte y el nombre de cada lado. */
  private section(s: Section, f: Road | Street) {
    if (f.t === "calle" && f.gone) return;
    const { ed } = this, at = (d: number): Pt => [s.x + s.nx * d, s.z + s.nz * d], marks: { a: number; b: number }[] = [{ a: -s.w / 2, b: s.w / 2 }];
    for (const side of [1, -1]) { const h = side > 0 ? s.r : s.l, deep = s.deep(h), e = s.w / 2; if (deep) marks.push({ a: e * side, b: (e + deep) * side }); if (h.walk) marks.push({ a: (e + deep) * side, b: (e + deep + h.walk) * side }); const q = ed.screen(...at((e + deep + h.walk) * side + side * (1 + ed.scale * 16))); if (q) { const { g } = this; g.beginPath(); g.arc(...q, 11, 0, 7); g.fillStyle = SUN; g.fill(); g.fillStyle = "#111"; g.fillText(side > 0 ? "A" : "B", q[0], q[1] + 1); } }
    this.path([at(Math.min(...marks.flatMap((m) => [m.a, m.b]))), at(Math.max(...marks.flatMap((m) => [m.a, m.b])))], false, SUN, 2);
    for (const m of marks) { const p = ed.screen(...at(m.a)), q = ed.screen(...at(m.b)); if (p && q && Math.hypot(p[0] - q[0], p[1] - q[1]) > 26) this.tag(num(Math.abs(m.b - m.a)), (p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 16); }
  }
}
