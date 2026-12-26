import { lotPlan } from "../map/bays";
import { SHORTEST } from "../map/graph";
import { KINDS } from "../world/fences";
import { foot, trimmed, twirl } from "./roads";
import { formOf, GROUNDS, HIGHEST, newId, type Bay, type Cap, type Slopes, type Facade, type Feature, type Ground, type Road, type Side, type Street } from "../map/edits";
import { ringsOf } from "../world/reshape";
import { adrift, FARTHEST, steepest } from "../map/shift";
import { lengthOf } from "../map/shapes";
import { figureKind, pack, SHELVES, unpack, type Figure } from "../map/figures";
import { clamp } from "../core/math";
import { figureOf } from "../world/figures";
import { LAMPS } from "../world/props";
import { across } from "../world/roofs";
import { portrait, SHEETS, STICKERS } from "../world/stickers";
import { cm, tidy } from "./doc";
import { sizeFor, type Slope } from "./stamps";
import { facade } from "../world/buildings";
import { CATALOGUE } from "../world/furniture";
import { COVERS, FACES, MODELS, type Dress } from "../world/skins";
import { groundLayer, pavings } from "../world/textures";
import type { Editor, Section } from "./editor";
import { portraits } from "./models";
import { BAY_NAMES, COURTS, FENCES, FILL, icon, MARKS, TONES, TOOLS, TREES } from "./names";
import type { Kind } from "./pick";
import { Swatches } from "./swatches";
import { button, check, choice, h, num, paints, shelf, slider, type Child } from "./widgets";
import "./editor.css";

const LAYERS: [string, string, Kind[]][] = [["edificios", "Edificios", []], ["arboles", "Árboles", ["arbol"]], ["vallas", "Muros y vallas", ["muro"]], ["muebles", "Mobiliario", ["objeto"]], ["coches", "Coches", ["coche"]]];
const NAMES: Record<Feature["t"] | "coche", string> = { muro: "Muro o valla", arbol: "Árbol", objeto: "Mobiliario", suelo: "Suelo", calle: "Calle", via: "Calle nueva", fila: "Fila de aparcamiento", recinto: "Explanada", marca: "Marca vial", borrado: "Marcas borradas", edificio: "Edificio", corte: "División de una calle", union: "Unión de calles", plaza: "Plaza quitada", pegatina: "Pegatina", rampa: "Vado o paso elevado", coche: "Coche aparcado" };

/** Colores de fachada que ya salen en el juego. */
const PAINTS = ["#f7f3ea", "#f4ecd9", "#e3d3b2", "#efe0bd", "#ecd9ac", "#ebb060", "#ead3ae", "#e0a88c", "#dda893", "#d3a184", "#cc8a70", "#b86f4c", "#a85f45", "#96383a", "#d5d6d3", "#a39d93", "#7b8084", "#4a3b35", "#3f9a62", "#1f7d60", "#7fc4cf"];
const TILES = ["#f3f1ec", "#d8d4ca", "#a9a398", "#7b8084", "#c98d62", "#b5654a", "#a33a40", "#8f7466", "#5d744a", "#3a4a66"];
const BROOM = [["muros", "Muros y vallas"], ["arboles", "Árboles"], ["objetos", "Mobiliario"], ["coches", "Coches y filas de aparcamiento"], ["marcas", "Marcas viales y pegatinas"], ["suelo", "Suelo cambiado a mano y vados"]] as const;

/** Barras y ficha del editor. Se vuelve a escribir entera cada vez que cambia algo: es pequeña y así nunca enseña un dato viejo. */
export class Panel {
  readonly root = h("div", { id: "bars" });
  private top = h("header"); private rail = h("nav"); private side = h("aside"); private hint = h("output");
  private off = new Set<string>(); private open: "" | "capas" | "foto" = ""; private sure = false; private trace = false;
  private pictures = new Map<string, string>(); private swatches: Swatches;
  private message = "";

  constructor(private ed: Editor) { this.swatches = new Swatches(ed.world.textures); this.root.append(this.top, this.rail, this.side, this.hint); }

  // ——— piezas ———

  private button = button; private slider = slider; private choice = choice; private check = check; private paints = paints;
  /** Catálogo con una foto de cada pieza. */
  private shelf<T extends string | number>(list: [T, string][], now: T, prefix: string, set: (v: T) => void, photo = (v: T) => this.pictures.get(prefix + v), kind = "") { return shelf(list, now, prefix, set, photo, kind); }
  private grounds(now: string, set: (k: Ground) => void): HTMLElement;
  private grounds(now: string, set: (k: Ground | "original") => void, back: true): HTMLElement;
  private grounds(now: string, set: (k: never) => void, back = false) {
    return h("div", { className: "shelf flat" }, ...[...FILL, ...(back ? ["original" as const] : [])].map((k) => { const b = h("button", { onclick: () => set(k as never), className: k === now ? "on" : "", data: `g${k}` }, k === "original" ? h("i", { className: "undo" }, icon("undo")) : h("i", { style: `background:${GROUNDS[k].swatch}` }), h("span", {}, k === "original" ? "Original" : GROUNDS[k].name)); b.setAttribute("aria-pressed", String(k === now)); return b; }));
  }
  /** Modelos de baldosa o de firme de un suelo, si tiene más de uno. */
  private slabs(k: Ground | "original", now: number | undefined, set: (m: number | undefined) => void) {
    if (k === "original" || k === "hormigon") return null;
    const { cls } = GROUNDS[k], list = pavings(cls).filter(([i]) => k !== "asfalto" || i !== 4), free = GROUNDS[k].variant < 0;
    if (list.length < 2) return null;
    return h("div", { className: "field" }, h("span", {}, "Modelo"), this.shelf<number>([...(free ? [[-1, "El de la calle"] as [number, string]] : []), ...list.map(([i], n): [number, string] => [i, `Modelo ${n + 1}`])], now ?? GROUNDS[k].variant, "s", (m) => set(m < 0 ? undefined : m), (m) => (m < 0 ? undefined : this.swatches.tex(groundLayer(cls, m), k === "patio" ? "#d3c8b2" : undefined)), "slabs"));
  }
  /** Tono de un suelo: el de serie, uno del muestrario u otro cualquiera. */
  private tones(k: Ground | "original", now: string | undefined, set: (c: string | undefined) => void) {
    if (k === "original") return null;
    if (k === "pista") return this.courts(now, set);
    const box = this.paints("Tono", now ?? GROUNDS[k].swatch, TONES[k] ?? [], set);
    if (!now) box.querySelectorAll(".on").forEach((e) => { e.classList.remove("on"); e.setAttribute("aria-pressed", "false"); });
    box.append(this.button("", "Tono de serie", () => set(undefined), { on: !now }));
    return box;
  }
  /** Alto de un muro. */
  private rise(k: number, h: number | undefined, set: (v: number, done: boolean) => void) { return this.slider("Alto", h || KINDS[k].h, 0.3, 8, 0.05, "m", set); }
  private courts(now: string | undefined, set: (c: string) => void) { return this.choice("Color de la pista", COURTS, now ?? COURTS[0][0], set); }

  private shoot() {
    if (this.pictures.size) return;
    const line = (k: number): [number, number][] => { const w = k === 12 ? 2.6 : k === 13 || k === 15 || k === 16 ? 1.1 : 4; return [[-w / 2, 0], [w / 2, 0]]; };
    const jobs: [string, NonNullable<Parameters<Editor["models"]["show"]>[0]>][] = [
      ...FENCES.map(([k]): [string, { fences: { k: number; p: number[]; key: string }[] }] => [`m${k}`, { fences: [{ k, p: line(k).flat().map((v) => v * 10), key: "" }] }]),
      ...TREES.map(([, r], k): [string, { trees: { k: number; x: number; z: number; r: number; seed: number; key: string }[] }] => [`a${k}`, { trees: [{ k, x: 0, z: 0, r, seed: 1, key: "" }] }]),
      ...CATALOGUE.flatMap(([, l]) => l).map(([k]): [string, { things: { k: string; x: number; z: number; a: number; key: string }[] }] => [`o${k}`, { things: [{ k, x: 0, z: 0, a: 0, key: "" }] }]),
    ];
    try { portraits(this.ed.world.textures, jobs, (j) => j[1]).forEach((src, i) => this.pictures.set(jobs[i][0], src)); } catch (e) { console.warn("Catálogo sin fotos:", e); for (const [k] of jobs) this.pictures.set(k, ""); }
  }

  private portraits = new WeakMap<Figure, string>();
  /** Foto de cada figura. Se vuelve a hacer cuando cambia. */
  private figures(): Figure[] {
    const { world } = this.ed, list = world.shelf, fresh = list.filter((f) => !this.portraits.has(f));
    if (fresh.length) try { portraits(world.textures, fresh, (f) => ({ things: [{ k: figureKind(f.id), x: 0, z: 0, a: Math.PI, key: "" }] })).forEach((src, i) => this.portraits.set(fresh[i], src)); } catch (e) { console.warn("Figuras sin foto:", e); }
    return list;
  }
  /** Las figuras, repartidas por estantes. */
  private stall(now: string, set: (k: string) => void): Node[] {
    const list = this.figures(), of = new Map(list.map((f) => [figureKind(f.id), f]));
    return SHELVES.flatMap(([g, name]) => { const own = list.filter((f) => f.g === g); return own.length ? [h("h3", {}, name), this.shelf(own.map((f): [string, string] => [figureKind(f.id), f.n]), now, "o", set, (k) => this.portraits.get(of.get(k)!))] : []; });
  }
  /** Muebles del juego y, al final, las figuras. */
  private goods(now: string, set: (k: string) => void): Node[] { return [...CATALOGUE.flatMap(([name, list]) => [h("h3", {}, name), this.shelf(list, now, "o", set)]), ...this.stall(now, set)]; }

  // ——— capas y foto ———

  shown(k: Kind) { return !LAYERS.some(([id, , kinds]) => this.off.has(id) && kinds.includes(k)); }
  /** Enseña u oculta cada capa; con `all`, las enseña todas sin olvidar las que estaban apagadas. */
  layers(all = false) {
    const { world, traffic } = this.ed.game, on = (k: string) => all || !(this.off.has(k) || (this.trace && this.ed.photo.on && (k === "edificios" || k === "arboles")));
    world.buildings.visible = on("edificios"); world.forest.group.visible = on("arboles"); world.fences.group.visible = on("vallas"); world.furniture.group.visible = world.stickers.group.visible = world.lamps.group.visible = on("muebles"); traffic.parked.group.visible = on("coches");
  }
  togglePhoto() { const { photo } = this.ed; photo.on = !photo.on; this.open = photo.on ? "foto" : ""; this.draw(); }

  // ——— pantalla ———

  draw() {
    const focus = (document.activeElement as HTMLElement | null)?.dataset.k, scroll = this.side.scrollTop;
    this.layers(); this.header(); this.tools();
    this.side.replaceChildren(...this.card(), this.foot()); this.side.scrollTop = scroll;
    this.status();
    if (focus) [...this.root.querySelectorAll<HTMLElement>("[data-k]")].find((e) => e.dataset.k === focus)?.focus({ preventScroll: true });
  }

  private header() {
    const { ed } = this, { doc, orbit, photo } = ed, names = [...new Set(ed.world.composer.streets.edges.map((e) => e.n).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
    const find = h("input", { type: "search", placeholder: "Ir a una calle", data: "buscar" });
    find.setAttribute("list", "streets"); find.setAttribute("aria-label", "Ir a una calle");
    find.onchange = () => { const e = ed.world.composer.streets.edges.filter((o) => o.n.toLocaleLowerCase("es") === find.value.trim().toLocaleLowerCase("es")).sort((a, b) => b.len - a.len)[0]; if (!e) return; const m = ed.world.composer.streets.at(e, e.len / 2); Object.assign(orbit, { x: m.x, z: m.z, dist: Math.min(orbit.dist, 140) }); find.blur(); };
    const pop = (id: "capas" | "foto") => () => { this.open = this.open === id ? "" : id; this.draw(); };
    this.top.replaceChildren(
      h("h1", {}, "Editor del mapa"),
      this.button("undo", "Deshacer", () => doc.undo(), { off: !doc.canUndo, bare: true, key: "Ctrl+Z" }), this.button("redo", "Rehacer", () => doc.redo(), { off: !doc.canRedo, bare: true, key: "Ctrl+Y" }),
      h("label", { className: "find" }, icon("buscar"), find, h("datalist", { id: "streets" }, ...names.map((n) => h("option", { value: n })))),
      this.button("plano", "Planta", () => { orbit.plan(!orbit.flat); this.draw(); }, { on: orbit.flat, key: "P" }),
      h("div", { className: "drop" }, this.button("foto", "Foto aérea", () => (photo.on && this.open !== "foto" ? pop("foto")() : this.togglePhoto()), { on: photo.on, key: "F" }), this.open === "foto" && h("div", { className: "pop" },
        this.slider("Opacidad", photo.opacity, 0.1, 1, 0.05, "%", (v) => { photo.opacity = v; }),
        this.check("Ocultar edificios y árboles", this.trace, (v) => { this.trace = v; this.draw(); }), h("small", {}, "PNOA cedida por © Instituto Geográfico Nacional, CC BY 4.0"))),
      h("div", { className: "drop" }, this.button("capas", "Capas", pop("capas"), { on: this.off.size > 0 }), this.open === "capas" && h("div", { className: "pop" }, ...LAYERS.map(([id, name]) => this.check(name, !this.off.has(id), (v) => { if (v) this.off.delete(id); else this.off.add(id); this.draw(); })))),
      this.button("jugar", "Probar aquí", () => ed.play(), { loud: true }), this.button("salir", "Salir", () => ed.exit()),
    );
  }
  private tools() { const { ed } = this; this.rail.replaceChildren(...TOOLS.map(([id, name, , key]) => this.button(id, name, () => ed.use(id), { on: ed.tool === id, key }))); }

  /** Pie de pantalla: qué se puede hacer ahora. */
  status() {
    const { ed } = this, { left, bad } = ed.photo.on ? ed.photo.status : { left: 0, bad: 0 };
    let text = this.message || ed.note || TOOLS.find((t) => t[0] === ed.tool)![2];
    if (ed.tool === "calle" && ed.opt.trazar) text = "Marca el eje de la calle punto a punto. Doble clic o Intro para terminar";
    if (ed.tool === "calle" && ed.opt.unir) text = ed.hooked ? "Ahora, haz clic en la otra calle" : "Haz clic en la primera calle, donde deba salir la unión";
    if (ed.striking && !this.message && !ed.note) text = "Haz clic en una plaza para quitarla, o arrastra por varias. En una quitada, la devuelve";
    if (ed.cutting) text = "Marca la línea de corte. Doble clic o Intro para cortar, Esc para dejarlo";
    else if (ed.style) text = "Haz clic en los edificios que deben quedar igual. Esc para terminar";
    else if (ed.sel && ed.tool === "elegir" && !this.message && !ed.note) text = ed.sel.t === "calle" || ed.sel.t === "edificio" ? "Supr lo quita. Haz clic en otro elemento, o en el suelo para soltar este" : ed.sel.t === "coche" ? "Supr quita la plaza entera" : ed.sel.t === "corte" || ed.sel.t === "union" ? "Supr lo quita" : "Supr lo borra. Arrástralo para moverlo";
    if (bad) text = "La foto aérea no llega: el servicio del IGN no responde"; else if (left) text = "Cargando la foto aérea";
    this.hint.replaceChildren(h("b", {}, text), h("span", {}, "Botón derecho: girar", h("i"), "Rueda: acercar", h("i"), "W A S D: moverse", ...(ed.cutting || ed.striking || ed.opt.unir ? [] : ["elegir", "arbol", "objeto", "hueco", "borrar", "edificio", "pegatina", "figura"].includes(ed.tool) ? [] : ed.tool === "pincel" ? [h("i"), ed.opt.pincel.figura === "relleno" || ed.opt.pincel.figura === "borde" ? "Mayús: cuadrado" : "Mayús: recto"] : [h("i"), "Mayús: recto", h("i"), "Alt: sin ajustar"])));
  }

  private card(): Node[] {
    const { ed } = this;
    if (ed.sel) return this.inspect();
    const { opt } = ed, title = h("h2", {}, TOOLS.find((t) => t[0] === ed.tool)![1]), again = () => { this.draw(); ed.point(); }, some = (...l: Child[]) => l.filter(Boolean) as Node[];
    if (["muro", "arbol", "objeto"].includes(ed.tool)) this.shoot();
    switch (ed.tool) {
      case "calle": return [title, ...(opt.trazar ? [
        this.slider("Calzada", opt.via.w, 2.5, 24, 0.1, "m", (v) => { opt.via.w = v; }), this.slider("Aceras", opt.via.walk, 0, 15, 0.1, "m", (v) => { opt.via.walk = v; }),
        this.choice("Aparcamiento", BAY_NAMES, opt.via.bay, (v) => { opt.via.bay = v; again(); }), this.button("elegir", "Volver a elegir calles", () => { opt.trazar = false; ed.use("calle"); }),
      ] : opt.unir ? [h("p", {}, "Elige un punto de cada calle. Si se tocan, se crea un cruce; si no, un tramo nuevo entre las dos. Cerca de una punta, la unión sale de ella."), this.button("salir", "Dejar de unir", () => { opt.unir = false; ed.use("calle"); })] : [h("p", {}, "Elige una calle del mapa. Verás su corte con las medidas de la calzada, el aparcamiento y las aceras."), this.button("mas", "Trazar una calle nueva", () => { opt.trazar = true; ed.use("calle"); }), this.button("unir", "Unir dos calles", () => ed.join()), h("p", {}, "Los puntos azules son cruces: ahí las calles están unidas. Un aro rojo es una punta suelta.")])];
      case "borrar": { const { goma } = opt; return some(title, this.slider("Ancho de la goma", goma.r * 2, 0.3, 30, 0.1, "m", (v) => { goma.r = v / 2; }), h("h3", {}, "Qué borra"), ...BROOM.map(([k, name]) => this.check(name, goma.que[k], (v) => { goma.que[k] = v; again(); })), this.check("Calles enteras, solo con un clic", goma.calles, (v) => { goma.calles = v; again(); }), this.check("Edificios, solo con un clic", goma.edificios, (v) => { goma.edificios = v; again(); }),
        h("h3", {}, "Al hacer clic"), goma.que.coches && this.choice("En un coche", [[1, "Toda la fila"], [0, "Solo esa plaza"]], +goma.fila, (v) => { goma.fila = !!v; again(); }), goma.que.muros && this.choice("En un muro", [[0, "Muro entero"], [1, "Solo el tramo"]], +goma.tramo, (v) => { goma.tramo = !!v; again(); }), h("p", {}, "Lo marcado en rojo es lo que se va a borrar. Ctrl+Z lo recupera.")); }
      case "pincel": { const { pincel } = opt, { k } = pincel; return some(title,
        this.choice("Qué pinta", [["libre", "A mano", "libre"], ["linea", "Línea", "linea"], ["relleno", "Rectángulo", "relleno"], ["borde", "Perímetro", "borde"]], pincel.figura, (v) => { pincel.figura = v; ed.last = null; again(); }),
        pincel.figura !== "relleno" && this.choice("Punta", [["redonda", "Redonda", "redonda"], ["cuadrada", "Cuadrada", "cuadrada"]], pincel.punta, (v) => { pincel.punta = v; again(); }),
        (pincel.figura === "relleno" || pincel.figura === "borde" || (pincel.punta === "cuadrada" && pincel.figura === "libre")) && this.choice("Lados según", [["calle", "La calle"], ["vista", "La vista"]], pincel.eje, (v) => { pincel.eje = v; again(); }),
        pincel.figura !== "relleno" && this.slider("Ancho", pincel.r * 2, 0.3, 30, 0.1, "m", (v) => { pincel.r = v / 2; }), this.grounds(k, (v) => { pincel.k = v; again(); }, true), this.tones(k, ed.tone(k).c, (c) => { this.dye(k as Ground, c); again(); }), k !== "original" && this.slabs(k, pincel.m[k], (m) => { pincel.m[k] = m; again(); }),
        h("p", {}, k === "original" ? "Devuelve el suelo que había en el mapa." : k === "hierba" || k === "hierbaseca" ? "Las matas se ven de cerca." : k === "asfalto" ? "Cambia el suelo, no el tráfico. Para que pasen coches, traza una calle en Calles." : { libre: "Con Mayús pintas en línea recta desde la última pincelada.", linea: "Arrastra de un extremo al otro. Con Mayús sale a escuadra.", relleno: "Arrastra de una esquina a la otra. Con Mayús sale un cuadrado.", borde: "Pinta solo el borde de un rectángulo. Arrastra de una esquina a la otra; con Mayús sale un cuadrado." }[pincel.figura]), pincel.figura !== "relleno" && h("p", {}, "Teclas + y −, o Mayús y rueda: cambiar el ancho.")); }
      case "edificio": return some(title, ed.style ? h("p", {}, "Haz clic en los edificios que deben quedar igual.") : h("p", {}, "Elige un edificio. Podrás ponerle otra fachada del juego o cambiar por separado las ventanas, el bajo, los colores y la cubierta."), ed.style && this.button("salir", "Dejar de copiar", () => { ed.style = null; this.draw(); }));
      case "suelo": return [title, this.grounds(opt.suelo, (k) => { opt.suelo = k; again(); }), this.tones(opt.suelo, ed.tone(opt.suelo).c, (c) => { this.dye(opt.suelo, c); again(); })!,
        this.choice("Forma", [["zona", "Contorno"], ["franja", "Franja"]], opt.forma, (v) => { opt.forma = v; ed.use("suelo"); }),
        ...(opt.forma === "franja" ? [this.slider("Ancho", opt.ancho, 0.3, 20, 0.1, "m", (v) => { opt.ancho = v; }), this.choice("Respecto a la línea", [[-1, "Izquierda"], [0, "Centrada"], [1, "Derecha"]], opt.lado, (v) => { opt.lado = v; again(); })] : [])].filter(Boolean);
      case "muro": return [title, this.rise(opt.muro, opt.alto, (v) => { opt.alto = v; }), this.shelf(FENCES, opt.muro, "m", (k) => { opt.muro = k; opt.alto = 0; again(); })];
      case "hueco": return [title, h("p", {}, "Sirve para entradas y pasos. Para poner una puerta en el hueco, usa Muros con Puerta o Portón.")];
      case "aparcar": return [title, this.choice("Qué hacer", [...BAY_NAMES.slice(1) as [Exclude<Bay, "no">, string][], ["recinto", "Explanada"], ["quitar", "Quitar plazas"]], opt.aparcar, (v) => { opt.aparcar = v; ed.use("aparcar"); }, "Forma de aparcar"), ...(opt.aparcar === "quitar" ? [h("p", {}, "Se van la plaza, su coche y sus rayas, y queda el asfalto. Las demás de la fila siguen como están."), h("p", {}, "Para poner una acera o un jardín en el hueco, usa el Pincel.")] : []), opt.aparcar !== "quitar" && this.slider("Plazas ocupadas", opt.llenas, 0, 1, 0.05, "%", (v) => { opt.llenas = v; }), opt.aparcar !== "recinto" && opt.aparcar !== "quitar" && this.button("voltear", "Cambiar de lado", () => { opt.vuelta = !opt.vuelta; again(); }),
        opt.aparcar !== "quitar" && h("p", {}, opt.aparcar === "recinto" ? "Dentro del contorno se reparten filas dobles con sus calles." : "La línea que traces es el bordillo. Las plazas salen hacia un lado.")].filter(Boolean) as Node[];
      case "arbol": return [title, this.shelf(TREES.map(([n], k): [number, string] => [k, n]), opt.arbol, "a", (k) => { opt.arbol = k; opt.copa = TREES[k][1]; again(); }), this.slider("Radio de copa", opt.copa, 0.4, 9, 0.1, "m", (v) => { opt.copa = v; }), this.slider("Separación en hilera", opt.paso, 1, 30, 0.5, "m", (v) => { opt.paso = v; })];
      case "objeto": return [title, ...this.goods(opt.objeto, (k) => { opt.objeto = k; again(); }), this.slider("Separación en fila", opt.hueco, 0.5, 30, 0.1, "m", (v) => { opt.hueco = v; })];
      case "pegatina": return some(title, ...this.stamps(again));
      case "figura": return some(title, ...this.gallery(again));
      case "marca": return [title, this.choice("Tipo", MARKS, opt.marca, (v) => { opt.marca = v; again(); }), h("p", {}, opt.marca === "cebra" ? "Haz clic en un bordillo y luego en el de enfrente." : "Para quitar las que ya hay, usa Borrar.")];
      case "zona": return [title, this.choice("Qué hacer", [["vaciar", "Vaciar"], ["original", "Devolver al original"]], opt.accion, (v) => { opt.accion = v; again(); }), ...(opt.accion === "vaciar" ? BROOM.map(([k, name]) => this.check(name, opt.limpiar[k], (v) => { opt.limpiar[k] = v; })) : [h("p", {}, "Olvida todo lo que hayas quitado o añadido dentro del contorno.")])];
      default: return [title, this.tally()];
    }
  }

  /** Recuento de cambios, cuando no hay nada seleccionado. */
  private tally() {
    const { add, drop, figures } = this.ed.doc.now, n = new Map<string, number>();
    for (const f of add) n.set(NAMES[f.t], (n.get(NAMES[f.t]) ?? 0) + 1);
    if (figures?.length) n.set("Figuras propias", figures.length);
    if (!n.size && !drop.length) return h("p", {}, "Haz clic en un muro, un árbol, un contenedor o una calle del mapa para cambiarlo, o elige una herramienta para añadir algo nuevo.");
    return h("dl", {}, ...[...n].flatMap(([k, v]) => [h("dt", {}, k), h("dd", {}, num(v))]), ...(drop.length ? [h("dt", {}, "Quitados del mapa"), h("dd", {}, num(drop.length))] : []));
  }

  /** Ficha de lo seleccionado. */
  private inspect(): Node[] {
    const { ed } = this, sel = ed.sel!, f = ed.view(), lane = sel.t === "calle" ? ed.world.composer.lane(sel.key!) : null, title = h("h2", {}, lane?.n || NAMES[sel.t]);
    const acts = (...more: Child[]) => h("div", { className: "acts" }, ...more, sel.t !== "calle" && sel.t !== "coche" && sel.t !== "corte" && sel.t !== "union" && this.button("mas", "Duplicar", () => ed.copy(), { key: "Ctrl+D" }), sel.t !== "calle" && this.button("borrar", ed.vertex >= 0 ? "Borrar punto" : "Borrar", () => ed.erase(), { key: "Supr" }));
    if (!f) {
      const { car } = ed, own = car?.id ? ed.doc.get(car.id) : undefined;
      return [title, h("p", {}, "Al quitar la plaza se van también sus rayas. El resto de la fila no cambia."), h("div", { className: "acts" }, this.button("borrar", "Quitar esta plaza", () => ed.vacate(), { key: "Supr" }), this.button("aparcar", "Quitar solo el coche", () => ed.vacate(true)), car && this.button("zona", "Quitar toda la fila", () => ed.clear(car)), own && this.button("elegir", own.t === "calle" || own.t === "via" ? "Elegir su calle" : "Elegir toda la fila", () => ed.select({ t: own.t, id: own.id, ...(own.t === "calle" ? { key: own.key } : {}), at: sel.at })))];
    }
    const live = (next: Feature, done: boolean) => (done ? ed.commit(next) : ed.preview(next));
    if (["muro", "arbol", "objeto"].includes(f.t)) this.shoot();
    switch (f.t) {
      case "calle": case "via": return [title, ...this.street(f, live), ...(f.t === "via" ? [acts()] : [])];
      case "muro": return [title, h("p", {}, `${num(lengthOf(f.p))} m de largo. Arrastra los puntos blancos para darle forma.`), this.rise(f.k, f.h, (v, d) => live({ ...f, h: v }, d)), f.h && f.h !== KINDS[f.k].h ? this.button("undo", "Alto de serie", () => ed.commit({ ...f, h: undefined })) : "", acts(), this.shelf(FENCES, f.k, "m", (k) => ed.commit({ ...f, k, h: undefined }))].filter(Boolean) as Node[];
      case "arbol": return [title, this.slider("Radio de copa", f.r, 0.4, 9, 0.1, "m", (r, d) => live({ ...f, r }, d)), acts(), this.shelf(TREES.map(([n], k): [number, string] => [k, n]), f.k, "a", (k) => ed.commit({ ...f, k }))];
      case "objeto": { const own = figureOf(f.k), lamp = LAMPS.has(f.k); return [title, acts(this.button("girar", "Girar", () => ed.spin(1), { key: "R" }), own && this.button("taller", "Cambiar la figura", () => ed.craft(own))), this.turn(f.a, (a, d) => live({ ...f, a }, d)),
        ...(lamp ? [] : [this.slider("Tamaño", f.s ?? 1, 0.2, 5, 0.05, "×", (v, d) => { const { s: _, ...rest } = f; live(v === 1 ? rest : { ...rest, s: v }, d); }), this.slider("Altura", f.y ?? 0, -3, 30, 0.05, "m", (v, d) => { const { y: _, ...rest } = f; live(v ? { ...rest, y: v } : rest, d); })]), ...this.goods(f.k, (k) => ed.commit({ ...f, k }))]; }
      case "pegatina": return [title, acts(this.button("girar", "Girar", () => ed.spin(1), { key: "R" })), this.turn(f.a, (a, d) => live({ ...f, a }, d)), this.slider("Ancho", f.w, 0.1, 30, 0.05, "m", (w, d) => live({ ...f, w }, d)), this.slider("Largo", f.l, 0.1, 30, 0.05, "m", (l, d) => live({ ...f, l }, d)), ...this.sheets(f.k, (k) => { const [w, l] = sizeFor(k); ed.commit({ ...f, k, w, l }); })];
      case "rampa": return [h("h2", {}, f.k === "vado" ? "Vado peatonal" : "Paso elevado"), h("p", {}, f.k === "vado" ? "Arrástralo a lo largo del bordillo. Los cuadrados cambian su ancho y su fondo." : "Arrástralo a lo largo de la calle. Los cuadrados cambian su ancho y su largo."), acts(), ...this.slope(f, (c, d) => live({ ...f, ...c }, d))];
      case "suelo": return [title, f.r ? this.slider("Ancho", f.r * 2, 0.3, 30, 0.1, "m", (v, d) => live({ ...f, r: v / 2 }, d)) : h("p", {}, ed.measure(f.p, true)), acts(), this.grounds(f.k, (k) => ed.commit({ ...f, k, m: undefined, c: ed.tone(k).c }), true), ...[this.tones(f.k, f.c, (c) => ed.commit({ ...f, c })), this.slabs(f.k, f.m, (m) => ed.commit({ ...f, m }))].filter((n) => !!n)];
      case "edificio": return this.house(f);
      case "fila": return [title, this.choice("Forma de aparcar", BAY_NAMES.slice(1) as [Exclude<Bay, "no">, string][], f.k, (k) => ed.commit({ ...f, k })), this.slider("Plazas ocupadas", f.full, 0, 1, 0.05, "%", (full, d) => live({ ...f, full }, d)), acts(this.button("voltear", "Cambiar de lado", () => ed.commit({ ...f, side: f.side > 0 ? -1 : 1 })))];
      case "recinto": return [title, h("p", {}, `${ed.measure(f.p, true)}, ${lotPlan(f).spaces.length} plazas`), this.slider("Plazas ocupadas", f.full, 0, 1, 0.05, "%", (full, d) => live({ ...f, full }, d)), acts()];
      case "marca": return [title, this.choice("Tipo", MARKS, f.k, (k) => ed.commit({ ...f, k })), acts()];
      case "corte": return [title, h("p", {}, "La calle está partida aquí. Cada parte se elige y se cambia por separado."), h("div", { className: "acts" }, this.button("unir", "Volver a juntar las dos partes", () => ed.erase(), { key: "Supr" }))];
      case "union": return [title, h("p", {}, "Las calles que pasan por aquí están unidas: los coches pueden girar de una a otra."), h("div", { className: "acts" }, this.button("borrar", "Quitar la unión", () => ed.erase(), { key: "Supr" }))];
      default: return [title, acts()];
    }
  }

  private turn(a: number, set: (a: number, done: boolean) => void) { return this.slider("Giro", Math.round((((a * 180) / Math.PI + 360) % 360) * 10) / 10, 0, 360, 1, "°", (v, d) => { const r = (v * Math.PI) / 180; set(Math.atan2(Math.sin(r), Math.cos(r)), d); }); }
  private stickers = new Map<string, string>();
  private sheets(now: string, set: (k: string) => void): Node[] { return SHEETS.flatMap(([name, list]) => [h("h3", {}, name), this.shelf(list.map((k): [string, string] => [k, STICKERS[k].n]), now, "p", set, (k) => { let src = this.stickers.get(k); if (!src) this.stickers.set(k, (src = portrait(k))); return src; })]); }
  /** Medidas y acabados de un vado o de un paso elevado. */
  private slope(r: Slope, set: (c: Partial<Slope>, done: boolean) => void): Node[] {
    const flag = (label: string, k: "studs" | "zebra") => this.check(label, !!r[k], (v) => set({ [k]: v ? 1 : undefined }, true));
    return r.k === "vado" ? [this.slider("Ancho", r.w, 0.6, 30, 0.1, "m", (w, d) => set({ w }, d)), this.slider("Fondo", r.d, 0.4, 6, 0.1, "m", (d, done) => set({ d }, done)), this.slider("Rampas de los lados", r.r, 0.2, 4, 0.1, "m", (v, d) => set({ r: v }, d)),
      this.choice<string>("Bordillo", [["amarillo", "Amarillo"], ["", "Sin pintar"]], r.c ?? "", (c) => set({ c: (c || undefined) as Slope["c"] }, true)), flag("Baldosas de botones", "studs"), this.slider("Baldosa guía", r.g ?? 0, 0, 10, 0.2, "m", (g, d) => set({ g: g || undefined }, d))]
      : [this.slider("Ancho", r.w, 0.6, 30, 0.1, "m", (w, d) => set({ w }, d)), this.slider("Largo de la meseta", r.d, 1, 20, 0.1, "m", (d, done) => set({ d }, done)), this.slider("Largo de las rampas", r.r, 0.4, 4, 0.1, "m", (v, d) => set({ r: v }, d)),
        this.choice<string>("Acabado", [["", "Asfalto"], ["rojo", "Rojo"], ["adoquin", "Adoquín"]], r.c ?? "", (c) => set({ c: (c || undefined) as Slope["c"] }, true)), flag("Franjas de paso de peatones", "zebra")];
  }
  /** Pegatinas, vados y pasos elevados, para colocarlos. */
  private stamps(again: () => void): Node[] {
    const { pegar: o } = this.ed.opt, kind = this.choice("Qué pones", [["pegatina", "Pegatina", "pegatina"], ["vado", "Vado", "vado"], ["elevado", "Paso elevado", "elevado"]], o.que, (v) => { o.que = v; again(); });
    if (o.que === "pegatina") { const [w, l] = sizeFor(o.k); return [kind, this.slider("Ancho", w, 0.1, 30, 0.05, "m", (v) => { o.size[o.k] = [v, sizeFor(o.k)[1]]; }), this.slider("Largo", l, 0.1, 30, 0.05, "m", (v) => { o.size[o.k] = [sizeFor(o.k)[0], v]; }), ...this.sheets(o.k, (k) => { o.k = k; again(); })]; }
    const s = o[o.que], set = (c: Partial<Slope>, done: boolean) => { Object.assign(s, c); if (done) again(); };
    return [kind, h("p", {}, o.que === "vado" ? "Haz clic junto a un bordillo: la acera baja hasta la calzada, con sus baldosas para quien no ve." : "Haz clic en una calle: la calzada sube a la altura de la acera, de bordillo a bordillo."), ...this.slope(s, set).slice(o.que === "elevado" ? 1 : 0)];
  }
  /** Las figuras: crear, colocar, cambiar, exportar e importar. */
  private gallery(again: () => void): Child[] {
    const { ed } = this, { opt } = ed, now = figureOf(opt.figura), own = !!now && !!ed.doc.now.figures?.includes(now), given = !!now && ed.world.figures.some((f) => f.id === now.id), all = ed.world.shelf, file = h("input", { type: "file", accept: ".json,application/json", hidden: true, data: "figuras" });
    file.onchange = async () => { const f = file.files?.[0]; if (!f) return; try { this.take(unpack(JSON.parse(await f.text()))); } catch { this.say("Ese fichero no es de figuras"); } };
    return [
      this.button("mas", "Crear una figura", () => ed.craft(), { loud: true }), ...(all.length ? this.stall(opt.figura, (k) => { opt.figura = k; again(); }) : [h("p", {}, "Aún no hay figuras.")]),
      now && h("h3", {}, now.n), now && h("div", { className: "acts" }, this.button("taller", "Cambiar", () => ed.craft(now)), this.button("copiar", "Duplicar", () => ed.keep([{ ...now, id: newId(), n: `${now.n.slice(0, 32)} (copia)` }])), this.button("guardar", "Exportar", () => this.pack([now], now.n)),
        own && this.button("borrar", given ? "Volver a la del juego" : "Borrar la figura", () => { if (!given) opt.figura = ""; ed.doc.unshape(now.id, given); })),
      now && !own && h("p", {}, "Viene con el juego. Si la cambias, se guarda tu versión entre tus cambios."),
      h("h3", {}, "Ficheros"), h("div", { className: "acts" }, this.button("abrir", "Importar", () => file.click()), this.button("guardar", "Exportar todas", () => this.pack(all, "figuras"), { off: !all.length })), file,
      h("p", {}, "Para que una figura venga ya con el juego, guarda «Exportar todas» como public/figuras.json en el proyecto."),
    ];
  }
  private pack(list: Figure[], name: string) { this.download(pack(list), `${name.toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "figura"}.json`); this.say(list.length > 1 ? `${num(list.length)} figuras guardadas en tus descargas` : "Figura guardada en tus descargas"); }
  /** Registra las figuras de un fichero. */
  private take(list: Figure[]) { const had = new Set(this.ed.world.shelf.map((f) => f.id)), old = list.filter((f) => had.has(f.id)).length, fresh = list.length - old; this.ed.keep(list); this.say([fresh && `${num(fresh)} ${fresh === 1 ? "figura nueva" : "figuras nuevas"}`, old && `${num(old)} ${old === 1 ? "actualizada" : "actualizadas"}`].filter(Boolean).join(" y ")); }

  /** Forma del tejado de un edificio. */
  private roof(f: Facade): Child[] {
    const { ed } = this, b = ed.world.building(f.key)!, plan = ringsOf(ed.world.mould(b, { ...f, cap: undefined, turn: undefined })), c = ed.capOf(f), base = across(plan), ring = plan[0], set = (n: Partial<Cap>, done = true) => ed.roof(f, { ...c, ...n }, done);
    /** Lo que mide la planta de lado a lado, para dar un alto que le vaya. */
    const wide = () => { const t = (base * Math.PI) / 180, d = ring.map(([x, z]) => x * Math.cos(t) + z * Math.sin(t)); return Math.max(...d) - Math.min(...d); }, high = (k: Slopes) => cm(clamp(wide() * { plano: 0, una: 0.18, dos: 0.22, cuatro: 0.22, mansarda: 0.4, boveda: 0.3, sierra: 0.12 }[k], 0.8, 6));
    const swap = (k: Slopes) => { if (k !== c.k) ed.roof(f, k === "plano" ? { k, h: 0.8 } : { k, h: c.k === "plano" || k === "sierra" || c.k === "sierra" ? high(k) : c.h, ...(c.a !== undefined ? { a: c.a } : {}), ...(c.v !== undefined ? { v: c.v } : {}) }, true); };
    const round = c.k === "cuatro" || c.k === "mansarda";
    return [
      this.choice<Slopes>("Forma", [["plano", "Azotea", "t_plano"], ["una", "A un agua", "t_una"], ["dos", "A dos aguas", "t_dos"], ["cuatro", "A cuatro aguas", "t_cuatro"], ["mansarda", "Mansarda", "t_mansarda"], ["boveda", "Bóveda", "t_boveda"], ["sierra", "En sierra", "t_sierra"]], c.k, swap, "tejado"),
      c.k === "plano" ? this.slider("Pretil", c.h, 0, 3, 0.05, "m", (v, d) => set({ h: v }, d)) : this.slider("Alto del tejado", c.h, 0.2, HIGHEST, 0.05, "m", (v, d) => set({ h: v }, d)),
      c.k !== "plano" && !round && this.slider("Dirección", Math.round(((c.a ?? base) - base + 720) % 360), 0, 355, 5, "°", (v, d) => set({ a: Math.round(((base + v) % 360) * 10) / 10 }, d)),
      c.k === "dos" && this.slider("Sitio de la cumbrera", c.s ?? 0.5, 0.1, 0.9, 0.05, "%", (s, d) => set({ s }, d)),
      c.k !== "plano" && this.slider("Alero", c.v ?? 0.35, 0, 1.5, 0.05, "m", (v, d) => set({ v }, d)),
      h("div", { className: "acts" }, c.k !== "plano" && !round && this.button("girar", "Girar 90°", () => set({ a: ((c.a ?? base) + 90) % 360 })), f.cap && this.button("undo", "Tejado original", () => ed.roof(f, undefined, true))),
      h("p", {}, c.k === "plano" ? "Elige otra forma para ponerle faldones." : "Arrastra el círculo amarillo de la cumbrera para subirla o bajarla. La teja, la chapa y el color se eligen en Cubierta."),
    ];
  }

  /** Ficha de un edificio: modelo completo, partes, colores y cubierta. */
  private house(f: Facade): Node[] {
    const { ed } = this, b = ed.building, o = ed.opt.edificio;
    if (!b) return [h("h2", {}, "Edificio")];
    if (f.gone) return [h("h2", {}, b.n || "Edificio"), h("p", {}, "Este edificio está quitado. En su lugar hay:"), this.grounds(f.gone, (gone) => ed.commit({ ...f, gone })), h("div", { className: "acts" }, this.button("undo", "Recuperar el edificio", () => ed.rebuild(f)))];
    const { edge = -1 } = ed.sel!, only = ed.walls(b), now = facade(b, f, only ? edge : undefined), kin = ed.world.siblings(b).length, again = () => this.draw(), pic = (name: string) => this.swatches.look(name);
    // a una pared suelta no se le cambia la cubierta ni el modelo; sin plantas altas, todo es bajo
    const parts = ([["modelo", "Modelos"], ["color", "Colores"], ["win", "Plantas altas"], ["low", now.tall ? "Planta baja" : "Fachada"], ["bay", "Terrazas"], ["tejado", "Tejado"], ["cubierta", "Cubierta"], ["forma", "Alto, sitio y forma"]] as [typeof o.parte, string][]).filter(([k]) => !(only && (k === "modelo" || k === "tejado" || k === "cubierta" || k === "forma")) && !(!now.tall && (k === "win" || k === "bay")) && !(now.only && k === "low"));
    const part = parts.some(([k]) => k === o.parte) ? o.parte : parts[0][0], first = part === "bay" ? "Balcones y terrazas" : part === "low" ? "Puertas y locales" : "Ventanas", body: Child[] = [], faces = (on: string | undefined, set: (k: string) => void) => [...FACES].sort((x, y) => +(y[0] === first) - +(x[0] === first)).flatMap(([name, list]) => [h("h3", {}, name), this.shelf(list.map(([k, , n]): [string, string] => [k, n]), on ?? "", "f", set, (k) => this.swatches.tex(list.find((l) => l[0] === k)![1], part === "low" ? now.base : now.wall), "faces")]);
    o.parte = part;
    if (part === "forma") body.push(...this.form(f));
    else if (part === "tejado") body.push(...this.roof(f));
    else if (part === "modelo") body.push(...MODELS.flatMap(([name, list]) => [h("h3", {}, name), this.shelf(list, f.look ?? b.l ?? "", "l", (look) => { const { id, t, key, roof, top } = f; ed.commit({ id, t, key, look, ...(roof ? { roof } : {}), ...(top ? { top } : {}), ...formOf(f) }); }, pic, "faces")]));
    else if (part === "win") body.push(...faces(now.win, (win) => ed.dress(f, { win })));
    else if (part === "low") body.push(...faces(now.low, (low) => ed.dress(f, { low })));
    else if (part === "bay") body.push(this.button("", "Sin terrazas", () => ed.dress(f, { bay: "no" }), { on: now.bay === "no" }), ...faces(now.bay, (bay) => ed.dress(f, { bay })));
    else if (part === "color") body.push(this.paints("Pared", now.wall, PAINTS, (wall) => ed.dress(f, { wall })), now.tall && !now.only && this.paints("Planta baja", now.base, PAINTS, (base) => ed.dress(f, { base })), !only && this.paints("Cornisa", now.trim, PAINTS, (trim) => ed.commit({ ...f, trim })));
    else body.push(this.shelf(COVERS.map(([k, , n]): [string, string] => [k, n]), now.roof, "r", (roof) => ed.commit({ ...f, roof }), (k) => this.swatches.tex(COVERS.find((c) => c[0] === k)![1], now.top), "faces"), this.paints("Color", now.top, TILES, (top) => ed.commit({ ...f, top })));
    const style = (): Dress => ed.look(b, f);
    return [h("h2", {}, b.n || "Edificio"),
      h("div", { className: "acts" }, this.button("copiar", "Copiar a otros", () => { const d = style(); ed.use("edificio"); ed.select(null); ed.style = d; this.draw(); }), kin > 1 && this.button("edificio", `Aplicar a los ${num(kin)} de la promoción`, () => { const s = ed.sel; ed.wear(ed.world.siblings(b), style()); ed.select(s); }), f.id && this.button("undo", "Volver al original", () => ed.unsettle(f, true)), this.button("borrar", "Quitar el edificio", () => ed.raze(f), { key: ed.vertex >= 0 ? undefined : "Supr" })),
      this.choice("Dónde", [[0, "Todo el edificio"], [1, "Solo esta pared"]], +!!only, (v) => { o.pared = !!v; if (v && edge < 0) this.say("Haz clic en la pared que quieras cambiar"); again(); }),
      this.choice("Qué cambiar", parts, part, (k) => { o.parte = k; this.side.scrollTop = 0; again(); }), ...body.filter(Boolean) as Node[]];
  }

  /** Mover, deformar y recortar un edificio. */
  private form(f: Facade): Child[] {
    const { ed } = this, o = ed.opt.edificio, { other } = ed;
    if (ed.cutting) return [h("p", {}, "Marca la línea de corte punto a punto sobre la cubierta: entra por una pared y sale por otra. Doble clic o Intro para cortar. Lo rojo es lo que se quita."), this.button("salir", "Dejar de recortar", () => { ed.use(ed.tool); })];
    const b = ed.world.building(f.key)!, tall = ed.tallness(b), step = (by: number) => ed.grow(f, tall + by, true), low = ed.lowest(f), { lift = 0, turn = 0 } = f, [down, up] = ed.reachOf(f);
    return [
      this.slider("Alto", tall, low, Math.max(40, Math.ceil(tall + 12)), 0.1, "m", (v, d) => ed.grow(f, v, d)), h("p", {}, `${b.f === 1 ? "Una planta" : `${num(b.f)} plantas`}. Gana o pierde una cada tres metros.`),
      h("div", { className: "acts" }, this.button("subir", "Una planta más", () => step(3)), this.button("bajar", "Una planta menos", () => step(-3), { off: tall < low + 3 }), !!f.high && this.button("undo", "Alto original", () => ed.grow(f, tall - f.high!, true))),
      this.slider("Elevar o bajar", lift, Math.max(down, Math.min(-5, Math.floor(lift - 5))), Math.min(up, Math.max(10, Math.ceil(lift + 5))), 0.05, "m", (v, d) => ed.raise(f, v, d)),
      lift > 0 && b.b === undefined && this.choice<string>("Debajo", [["", "Muro hasta el suelo"], ["pilares", "Pilares"], ["aire", "Nada"]], f.foot ?? "", (v) => ed.commit({ ...f, foot: (v || undefined) as Facade["foot"] })),
      this.slider("Girar", turn, -180, 180, 1, "°", (v, d) => ed.swing(f, v, d)),
      h("div", { className: "acts" }, this.button("girar", "Girar 90°", () => ed.swing(f, turn + 90, true)), !!turn && this.button("undo", "Quitar el giro", () => ed.swing(f, 0, true)), lift !== 0 && this.button("undo", "A su altura original", () => ed.raise(f, 0, true))),
      h("p", {}, "Los dos círculos amarillos lo giran y lo suben o bajan. R lo gira 15°."),
      h("p", {}, "Arrastra el edificio para moverlo, un cuadrado para llevar esa esquina o un círculo para esa pared. Con Mayús se mueve en la dirección de sus muros."),
      this.choice("Los círculos", [["pared", "Mueven la pared"], ["esquina", "Crean una esquina"]], o.punto, (v) => { o.punto = v; this.draw(); }),
      h("div", { className: "acts" }, this.button("recortar", "Recortar con una línea", () => { ed.cutting = true; ed.vertex = -1; this.draw(); ed.point(); }),
        other?.key === f.key && this.button("voltear", "Quedarse con el otro trozo", () => ed.settle(f, { plan: other.plan })),
        ed.vertex >= 0 && this.button("borrar", "Borrar esquina", () => ed.erase(), { key: "Supr" }),
        (f.plan || f.move || turn !== 0) && this.button("undo", "Devolver a su sitio y forma", () => ed.unsettle(f))),
      f.move && h("p", {}, `Está a ${num(Math.hypot(...f.move), 2)} m de su sitio.`),
    ];
  }

  private street(f: Road | Street, live: (f: Feature, done: boolean) => void): Child[] & Node[] {
    const { ed } = this, s = ed.section(f, ed.sel!.at), lane = f.t === "calle" ? ed.world.composer.lane(f.key)! : null, one = f.one ?? (lane?.o ? 1 : 0), out: Node[] = [];
    if (f.t === "calle" && f.gone) return [h("p", {}, "Esta calle está quitada. En su lugar hay:"), this.grounds(f.gone, (gone) => ed.commit({ ...f, gone })), this.button("undo", "Recuperar la calle", () => { const { gone: _, ...rest } = f; if (Object.keys(rest).length > 3) ed.commit(rest as Road); else ed.doc.remove(f.id); })];
    // si es parte de una calle dividida, sus cortes
    const cuts = f.t === "calle" ? ed.cuts(f) : [];
    const joinery = () => h("div", { className: "acts" }, this.button("partir", "Dividir por aquí", () => ed.split(f)), this.button("unir", "Unir con otra calle", () => ed.join([s.x, s.z])), ...cuts.map((c) => this.button("undo", cuts.length < 2 ? "Juntar con la otra parte" : c.end ? "Juntar por el final" : "Juntar por el principio", () => { ed.sel = { t: "corte", id: c.mark.id, at: [c.mark.x, c.mark.z] }; ed.erase(); })));
    if (f.t === "via") { const n = h("input", { type: "text", value: f.n, maxLength: 60, data: "nombre" }); n.onchange = () => ed.commit({ ...f, n: n.value.trim() }); out.push(h("label", { className: "field" }, h("span", {}, "Nombre"), n), h("p", {}, `${num(lengthOf(f.p))} m de largo. Arrastra los puntos blancos para llevar sus puntas a otro sitio.`), ...this.swivel(f, s, live), joinery()); }
    if (f.t === "calle") {
      out.push(this.slider("Mover", s.off, -FARTHEST, FARTHEST, 0.05, "m", (v, d) => live(ed.shift(f, s.s, v), d), Math.abs(s.off) < 0.01 ? "Mover" : `Hacia ${s.off > 0 ? "A" : "B"}`), ...this.swivel(f, s, live));
      if (adrift(f)) out.push(this.choice<number>("Las aceras", [[0, "Se ajustan"], [1, "Van con ella"]], f.carry ?? 0, (v) => { const { carry: _, ...rest } = f; ed.commit(v ? { ...rest, carry: 1 } : rest); }));
      const long = ed.span(f), [head, tail] = f.ends ?? [0, 0], cut = (k: 0 | 1) => (v: number, d: boolean) => live(trimmed(f, k ? [head, v] : [v, tail]), d);
      out.push(h("h3", {}, `Largo: ${num(long - head - tail)} m`), this.slider("Quitar al principio", head, 0, Math.max(0, long - tail - SHORTEST), 0.1, "m", cut(0)), this.slider("Quitar al final", tail, 0, Math.max(0, long - head - SHORTEST), 0.1, "m", cut(1)));
      out.push(h("p", {}, "Arrastra los círculos amarillos: hacia dentro la acortan y hacia fuera la alargan con un tramo nuevo."));
      if (head || tail) out.push(h("div", { className: "field" }, h("span", {}, "En lo quitado queda"), this.grounds(f.rest ?? "tierra", (rest) => ed.commit({ ...f, rest }))));
      out.push(joinery(), h("h3", {}, "Medidas"));
    }
    out.push(this.slider("Calzada", s.w, 2.5, 24, 0.1, "m", (w, d) => live({ ...f, w }, d)));
    for (const [k, name] of [["r", "Lado A"], ["l", "Lado B"]] as const) {
      const side: Side = f[k] ?? {};
      out.push(h("h3", {}, name), this.choice("Aparcamiento", BAY_NAMES, s[k].bay, (bay) => ed.commit({ ...f, [k]: { ...side, bay } }), `Aparcamiento ${name}`), this.slider(`Acera ${name.slice(-1)}`, s[k].walk, 0, 15, 0.1, "m", (walk, d) => live({ ...f, [k]: { ...side, walk } }, d), "Acera"));
    }
    out.push(this.choice<0 | 1 | -1>("Sentido", [[0, "Doble", "doble"], [1, "De ida", "ida"], [-1, "De vuelta", "vuelta"]], one, (v) => ed.commit({ ...f, one: v })));
    if (f.t === "calle") out.push(h("div", { className: "acts" }, lane?.n && f.id && this.button("calle", "Aplicar a toda la calle", () => ed.spread(f)), f.id && this.button("undo", "Volver al original", () => ed.doc.remove(f.id)), this.button("borrar", "Quitar la calle", () => ed.commit({ ...f, gone: "tierra" }))), h("p", {}, "Cada cambio afecta al tramo entre dos cruces. Para moverla, arrastra el rombo del centro o usa el mando: positivo hacia A, negativo hacia B. Aunque gire, sus puntas vuelven a los cruces con otras calles."));
    return out;
  }

  /** Girar una calle, entera o una parte. */
  private swivel(f: Road | Street, s: Section, live: (f: Feature, done: boolean) => void): Node[] {
    const { ed } = this, { opt } = ed, part = opt.tramo === "aqui", all = f.t === "via" ? lengthOf(f.p) : ed.span(f), now = f.t === "calle" ? ed.turnOf(f, s.s) : { s: 0, a: 0, l: part ? opt.trozo : undefined }, most = f.t === "calle" ? steepest(now, all) : 180;
    const spin = (a: number, d: boolean) => { if (f.t === "calle") live(ed.twist(f, s.s, { a }), d); else { const next = twirl(f, foot(f.p, ed.sel!.at).s, a, now.l); live({ ...next, p: tidy(next.p) }, d); } };
    return [
      this.choice(f.t === "calle" ? "Qué se mueve y gira" : "Qué gira", [["todo", "Todo el tramo"], ["aqui", "Solo aquí"]], opt.tramo, (v) => { opt.tramo = v; this.draw(); }, "Qué se mueve"), this.slider("Girar", now.a, -most, most, 0.5, "°", spin),
      ...(part ? [this.slider("Largo que gira", now.l ?? opt.trozo, 6, Math.max(8, Math.min(200, Math.round(all))), 1, "m", (l, d) => { opt.trozo = l; if (f.t === "calle" && now.a) live(ed.twist(f, s.s, { l }), d); else if (d) this.draw(); })] : []),
      ...(f.t === "calle" && now.a ? [this.button("undo", part ? "Quitar este giro" : "Quitar el giro", () => ed.commit(ed.twist(f, s.s, { a: 0 })))] : []), h("p", {}, "Gira alrededor del punto en el que has hecho clic. También puedes arrastrar el círculo con la flecha."),
    ];
  }

  /** Guardar, traer y descartar. */
  private foot() {
    const { ed } = this, { doc } = ed, file = h("input", { type: "file", accept: ".json,application/json", hidden: true }), lost = ed.world.lost;
    file.onchange = async () => { const f = file.files?.[0]; if (!f) return; try { if (JSON.parse(await f.text()).tipo === "figuras") { this.take(unpack(JSON.parse(await f.text()))); return; } await doc.open(f); this.say("Cambios cargados"); } catch { this.say("Ese fichero no es de cambios del mapa"); } };
    const state = doc.full ? "No caben más cambios en este navegador. Guarda el fichero." : !doc.dirty ? (doc.count ? "Igual que el mapa del proyecto" : "Sin cambios") : `${num(doc.count)} ${doc.count === 1 ? "cambio guardado" : "cambios guardados"} en este navegador`;
    return h("footer", {},
      ed.stale && h("div", { className: "warn" }, "El mapa del proyecto ha cambiado desde que empezaste este borrador.", this.button("", "Seguir con mi borrador", () => { ed.stale = false; this.draw(); }), this.button("", "Usar el del proyecto", () => ed.discard())),
      lost > 0 && h("p", { className: "warn" }, `${num(lost)} ${lost === 1 ? "cambio ya no encuentra su elemento" : "cambios ya no encuentran su elemento"} en el mapa.`),
      h("p", {}, state),
      h("div", { className: "acts" }, this.button("guardar", "Guardar fichero", () => this.save(), { off: !doc.count, key: "Ctrl+S" }), this.button("abrir", "Abrir fichero", () => file.click()), doc.dirty && this.button("borrar", this.sure ? "Pulsa otra vez para descartar" : "Descartar", () => { if (this.sure) { this.sure = false; ed.discard(); return; } this.sure = true; this.draw(); setTimeout(() => { if (this.sure) { this.sure = false; this.draw(); } }, 4000); })), file);
  }
  save() {
    this.download(this.ed.doc.now, "edits.json"); this.say("Fichero edits.json guardado en tus descargas");
  }
  private download(what: unknown, name: string) { const url = URL.createObjectURL(new Blob([JSON.stringify(what)], { type: "application/json" })); h("a", { href: url, download: name }).click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  private dye(k: Ground, c: string | undefined) { const { opt } = this.ed; if (k === "pista") { if (c) opt.pista = c; } else if (c) opt.tonos[k] = c; else delete opt.tonos[k]; }
  private timer = 0;
  private say(text: string) { this.message = text; this.status(); clearTimeout(this.timer); this.timer = window.setTimeout(() => { this.message = ""; this.status(); }, 4000); }
}
