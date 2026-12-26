import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { clamp } from "../core/math";
import { newId } from "../map/edits";
import { BODIES, LARGEST, MOST, SHELVES, type Body, type Figure, type Piece, type Triple } from "../map/figures";
import { simple, type Pt } from "../map/shapes";
import { assemble, coats, poseOf, spanOf, WRAPS, wrapOf } from "../world/figures";
import { cm } from "./doc";
import { Swatches } from "./swatches";
import { button, check, choice, h, num, paints, shelf, slider, type Child } from "./widgets";

const PAINTS = ["#ffffff", "#d9d5cb", "#a3a39e", "#6b6e70", "#3a3d3b", "#17181a", "#c8362c", "#e07a2f", "#f2b134", "#f4e2a0", "#5f8a3c", "#1f7d60", "#7fc4cf", "#2f6fae", "#22386b", "#7a4a86", "#8a5a36", "#c79a6b"];
/** Medidas con las que sale cada pieza: ancho, alto y fondo. */
const FRESH: Partial<Record<Body, Triple>> = { cilindro: [0.6, 1, 0.6], tubo: [0.6, 1, 0.6], hexagono: [0.8, 0.8, 0.8], aro: [1, 1, 0.15], arco: [2, 2, 0.4], perfil: [1.5, 1.5, 0.2], cuna: [1, 0.6, 1], prisma: [1, 0.6, 1], semiesfera: [1, 0.5, 1] };
const FIRST: Pt[] = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.1], [0, 0.5], [-0.5, 0.1]];
const MODES = [["translate", "Mover", "M"], ["rotate", "Girar", "G"], ["scale", "Estirar", "E"]] as const;
const AXES: [string, string, string] = ["Ancho", "Alto", "Fondo"];
const RAD = Math.PI / 180, PAST = 80;
type Draft = Pick<Figure, "n" | "g" | "solid" | "wall" | "parts">;

/** Taller de figuras: se componen con piezas sencillas en una vista propia, con su escala y su historia. */
export class Workshop {
  readonly root = h("div", { id: "workshop" });
  private top = h("header"); private rack = h("nav"); private side = h("aside"); private hint = h("output"); private view = h("div", { className: "view" });
  private now: Draft; private id: string; private pick = -1; private snap = true; private sure = false;
  private past: Draft[] = []; private future: Draft[] = [];
  private renderer = new THREE.WebGLRenderer({ antialias: true }); private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(40, 1, 0.05, 300);
  private orbit: OrbitControls; private gizmo: TransformControls; private pivot = new THREE.Object3D(); private coats; private swatches: Swatches;
  private meshes: THREE.Group[] = []; private outline = new THREE.Box3Helper(new THREE.Box3(), 0xf2b134); private frame = 0; private listening = new AbortController();
  /** Mandos abiertos en la ficha: el catálogo de dibujos ocupa mucho. */
  private wraps = false;

  constructor(texture: THREE.DataArrayTexture, figure: Figure | undefined, private done: (f: Figure | null) => void) {
    this.id = figure?.id ?? newId();
    this.now = figure ? { n: figure.n, g: figure.g, solid: figure.solid, wall: figure.wall, parts: figure.parts } : { n: "Figura nueva", g: "objeto", solid: 1, parts: [] };
    this.coats = coats(texture); this.swatches = new Swatches(texture);
    const { scene, camera, renderer } = this;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setClearColor(0x8fa3ad);
    const sun = new THREE.DirectionalLight(0xfff2dc, 2.4), grid = new THREE.GridHelper(20, 20, 0x4b5a62, 0x71838c);
    sun.position.set(-4, 7, -6); scene.add(sun, new THREE.HemisphereLight(0xdfeaff, 0x8a7a60, 1.7), grid, person(), front(), this.pivot, this.outline);
    this.pivot.rotation.order = "YXZ"; this.outline.visible = false;
    camera.position.set(-3.2, 2.7, -5.4);
    this.view.append(renderer.domElement); renderer.domElement.tabIndex = -1;
    this.orbit = new OrbitControls(camera, renderer.domElement); this.orbit.target.set(0, 0.9, 0); this.orbit.maxDistance = 90; this.orbit.minDistance = 0.4; this.orbit.maxPolarAngle = Math.PI * 0.62;
    this.gizmo = new TransformControls(camera, renderer.domElement); this.gizmo.setSize(0.85); scene.add(this.gizmo.getHelper()); this.snapping();
    let from: Draft | null = null;
    this.gizmo.addEventListener("dragging-changed", (e) => { this.orbit.enabled = !e.value; if (e.value) from = this.now; else if (from && from !== this.now) { const to = this.now; this.now = from; this.set(to); } });
    this.gizmo.addEventListener("objectChange", () => { if (this.pick >= 0 && this.gizmo.dragging) this.show(this.pick, this.posed()); });
    const { signal } = this.listening, c = renderer.domElement;
    let down: Pt | null = null;
    c.addEventListener("pointerdown", (e) => { (document.activeElement as HTMLElement | null)?.blur(); down = this.gizmo.axis ? null : [e.clientX, e.clientY]; }, { signal });
    c.addEventListener("pointerup", (e) => { if (down && e.button === 0 && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 4) this.select(this.under(e)); down = null; }, { signal });
    c.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });
    addEventListener("keydown", (e) => this.key(e), { signal });
    this.root.setAttribute("role", "dialog"); this.root.setAttribute("aria-label", "Taller de figuras");
    this.root.append(this.top, this.rack, this.view, this.side, this.hint);
    this.rebuild(); this.draw();
    if (this.meshes.length) this.whole();
    const loop = () => { this.frame = requestAnimationFrame(loop); this.fit(); this.orbit.update(); renderer.render(scene, camera); };
    loop();
  }

  close() {
    cancelAnimationFrame(this.frame); this.listening.abort(); this.gizmo.dispose(); this.orbit.dispose();
    for (const m of this.meshes) clear(m);
    this.renderer.dispose(); this.renderer.forceContextLoss(); this.root.remove();
  }
  private fit() {
    const { clientWidth: w, clientHeight: t } = this.view, c = this.renderer.domElement;
    if (!w || (c.clientWidth === w && c.clientHeight === t)) return;
    this.renderer.setSize(w, t); this.camera.aspect = w / t; this.camera.updateProjectionMatrix();
  }

  // ——— piezas ———

  private get part(): Piece | undefined { return this.now.parts[this.pick]; }
  /** Cambia la figura y guarda la versión anterior. */
  private set(next: Draft) { this.past.push(this.now); if (this.past.length > PAST) this.past.shift(); this.future = []; this.move(next); }
  private move(next: Draft) { this.now = next; if (this.pick >= next.parts.length) this.pick = -1; this.rebuild(); this.draw(); }
  private undo() { const e = this.past.pop(); if (e) { this.future.push(this.now); this.move(e); } }
  private redo() { const e = this.future.pop(); if (e) { this.past.push(this.now); this.move(e); } }
  /** Cambia la pieza elegida. Sin `done`, solo la enseña. */
  private alter(change: Partial<Piece>, done = true) {
    const p = this.part;
    if (!p) return;
    const next = { ...p, ...change };
    if (done) this.set({ ...this.now, parts: this.now.parts.map((o, i) => (i === this.pick ? next : o)) }); else { this.build(this.pick, next); this.hold(next); }
  }
  /** Enseña una pieza mientras se arrastra, sin apuntarla todavía en la historia. */
  private show(i: number, p: Piece) { this.now = { ...this.now, parts: this.now.parts.map((o, k) => (k === i ? p : o)) }; this.build(i, p); this.frameOf(i); this.sheet(); }
  private build(i: number, p: Piece) {
    const g = this.meshes[i];
    clear(g);
    for (const { geo, coat } of assemble([p]).parts) g.add(new THREE.Mesh(geo, this.coats[coat]));
  }
  private rebuild() {
    for (const m of this.meshes) { clear(m); this.scene.remove(m); }
    this.meshes = this.now.parts.map(() => new THREE.Group());
    this.meshes.forEach((m, i) => { m.userData.i = i; this.scene.add(m); this.build(i, this.now.parts[i]); });
    this.hold(this.part);
  }
  /** Pone los mandos sobre una pieza. */
  private hold(p: Piece | undefined) {
    this.outline.visible = !!p;
    if (!p) { this.gizmo.detach(); return; }
    this.pivot.position.set(...p.p); this.pivot.scale.set(...p.s); const [x, y, z] = p.r ?? [0, 0, 0]; this.pivot.rotation.set(x * RAD, y * RAD, z * RAD);
    this.gizmo.attach(this.pivot); this.frameOf(this.pick);
  }
  private frameOf(i: number) { this.outline.box.setFromObject(this.meshes[i]).expandByScalar(0.01); }
  /** La pieza tal como la dejan los mandos. */
  private posed(): Piece {
    const { position: p, scale: s, rotation: r } = this.pivot, own = this.part!, at = (v: number) => clamp(cm(v), -LARGEST, LARGEST), size = (v: number) => clamp(cm(Math.abs(v)), 0.02, LARGEST), deg = (v: number) => Math.round((v / RAD) * 10) / 10;
    if (this.gizmo.mode === "translate") return { ...own, p: [at(p.x), at(p.y), at(p.z)] };
    if (this.gizmo.mode === "scale") return { ...own, s: [size(s.x), size(s.y), size(s.z)] };
    return { ...own, r: [deg(r.x), deg(r.y), deg(r.z)] };
  }
  private select(i: number) { this.pick = i; this.hold(this.part); this.draw(); }
  private under(e: PointerEvent) {
    const b = this.renderer.domElement.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), this.camera);
    return (ray.intersectObjects(this.meshes, true)[0]?.object.parent?.userData.i as number | undefined) ?? -1;
  }
  private snapping() { this.gizmo.setTranslationSnap(this.snap ? 0.05 : null); this.gizmo.setScaleSnap(this.snap ? 0.05 : null); this.gizmo.setRotationSnap(this.snap ? 15 * RAD : null); }

  private add(k: Body) {
    if (this.now.parts.length >= MOST) return;
    const s = FRESH[k] ?? [1, 1, 1], last = this.part;
    // sale al lado de la elegida, y del mismo color
    this.pick = this.now.parts.length;
    this.set({ ...this.now, parts: [...this.now.parts, { k, p: last ? [cm(clamp(last.p[0] - last.s[0] / 2 - s[0] / 2 - 0.1, -LARGEST, LARGEST)), s[1] / 2, last.p[2]] : [0, s[1] / 2, 0], s, c: last?.c ?? "#d9d5cb", ...(k === "perfil" ? { o: FIRST } : {}) }] });
    this.reveal();
  }
  /** Pone la vista de forma que quepa toda la figura. */
  private whole() {
    const { camera, orbit } = this, box = new THREE.Box3(), way = camera.position.clone().sub(orbit.target).normalize();
    for (const m of this.meshes) box.expandByObject(m);
    const far = box.getSize(new THREE.Vector3()).length() * 1.25 + 1.5;
    box.getCenter(orbit.target); camera.position.copy(orbit.target).addScaledVector(way, Math.max(far, 4));
  }
  /** Si la pieza elegida se sale de la vista, la aleja. */
  private reveal() {
    this.camera.updateMatrixWorld();
    const at = new THREE.Vector3(...this.part!.p).project(this.camera);
    if (Math.abs(at.x) > 0.7 || Math.abs(at.y) > 0.7 || at.z > 1) this.whole();
  }
  private twin(mirror: boolean) {
    const p = this.part;
    if (!p || this.now.parts.length >= MOST) return;
    this.pick = this.now.parts.length;
    const r = p.r ?? [0, 0, 0], next: Piece = mirror ? { ...p, p: [-p.p[0], p.p[1], p.p[2]], ...(p.r ? { r: [r[0], -r[1], -r[2]] } : {}), ...(p.o ? { o: p.o.map(([x, y]): Pt => [-x, y]).reverse() } : {}) } : { ...p, p: [cm(Math.max(-LARGEST, p.p[0] - 0.3)), p.p[1], p.p[2]] };
    this.set({ ...this.now, parts: [...this.now.parts, next] });
  }
  private drop() { if (this.pick < 0) return; const { pick } = this; this.pick = -1; this.set({ ...this.now, parts: this.now.parts.filter((_, i) => i !== pick) }); }
  /** Deja la pieza apoyada en el suelo. */
  private rest() { const p = this.part; if (p) this.alter({ p: [p.p[0], cm(p.p[1] - assemble([p]).box.min.y), p.p[2]] }); }

  private save() { const { n, g, solid, wall, parts } = this.now; if (parts.length) this.done({ id: this.id, n: n.trim() || "Figura", g, ...(solid ? { solid } : {}), ...(wall ? { wall } : {}), parts }); }
  private leave() { if (!this.past.length || this.sure) { this.done(null); return; } this.sure = true; this.draw(); setTimeout(() => { this.sure = false; if (this.root.isConnected) this.draw(); }, 4000); }

  private key(e: KeyboardEvent) {
    if ((e.target as Element).matches?.("input:not([type=range]):not([type=checkbox])")) { if (e.code === "Escape" || e.code === "Enter") (e.target as HTMLElement).blur(); return; }
    const mod = e.ctrlKey || e.metaKey, { code } = e;
    if (mod) {
      if (code === "KeyZ") { e.preventDefault(); if (e.shiftKey) this.redo(); else this.undo(); } else if (code === "KeyY") { e.preventDefault(); this.redo(); } else if (code === "KeyD") { e.preventDefault(); this.twin(false); } else if (code === "KeyS") { e.preventDefault(); this.save(); }
      return;
    }
    const mode = MODES.find((m) => `Key${m[2]}` === code);
    if (mode) { this.gizmo.setMode(mode[0]); this.draw(); } else if (code === "Delete" || code === "Backspace") this.drop(); else if (code === "Escape") { if (this.pick >= 0) this.select(-1); else this.leave(); }
  }

  // ——— mandos ———

  private draw() {
    const focus = (document.activeElement as HTMLElement | null)?.dataset.k, { now } = this;
    const name = h("input", { type: "text", value: now.n, maxLength: 40, data: "figura" }); name.setAttribute("aria-label", "Nombre de la figura"); name.onchange = () => this.set({ ...now, n: name.value });
    this.top.replaceChildren(h("h1", {}, "Taller de figuras"), name,
      button("undo", "Deshacer", () => this.undo(), { off: !this.past.length, bare: true, key: "Ctrl+Z" }), button("redo", "Rehacer", () => this.redo(), { off: !this.future.length, bare: true, key: "Ctrl+Y" }),
      h("span", { className: "gap" }), button("salir", this.sure ? "Pulsa otra vez para salir sin guardar" : "Salir", () => this.leave()), button("guardar", "Guardar figura", () => this.save(), { off: !now.parts.length, loud: true, key: "Ctrl+S" }));
    this.rack.replaceChildren(h("h3", {}, "Añadir"), ...BODIES.map(([k, n]) => button(`b_${k}`, n, () => this.add(k), { off: now.parts.length >= MOST })));
    this.sheet();
    this.hint.replaceChildren(h("b", {}, !now.parts.length ? "Añade una pieza para empezar" : this.part ? "Arrastra las flechas. Supr la borra, Ctrl+D la duplica" : "Haz clic en una pieza para cambiarla"), h("span", {}, "Arrastrar: girar la vista", h("i"), "Botón derecho: mover la vista", h("i"), "Rueda: acercar"));
    if (focus) [...this.root.querySelectorAll<HTMLElement>("[data-k]")].find((e) => e.dataset.k === focus)?.focus({ preventScroll: true });
  }
  private sheet() {
    const { now, part: p } = this, scroll = this.side.scrollTop, box = p ? null : assembleSize(now.parts);
    this.side.replaceChildren(...(p ? this.sheetOf(p) : [
      h("h2", {}, "La figura"), box && h("p", {}, `${num(box.x, 2)} × ${num(box.z, 2)} m de planta y ${num(box.y, 2)} m de alto`),
      choice("Dónde sale en el catálogo", SHELVES, now.g, (g) => this.set({ ...now, g })),
      check("No se puede atravesar", !!now.solid, (v) => this.set({ ...now, solid: v ? 1 : undefined })), check("Se pega a las fachadas", !!now.wall, (v) => this.set({ ...now, wall: v ? 1 : undefined })),
      now.wall && h("p", {}, "La flecha amarilla es el frente. Lo de atrás queda contra la pared."),
      now.parts.length > 0 && h("h3", {}, `Piezas: ${now.parts.length}`), h("div", { className: "list" }, ...now.parts.map((o, i) => { const b = button(`b_${o.k}`, `${BODIES.find((k) => k[0] === o.k)![1]} ${i + 1}`, () => this.select(i)); b.append(h("i", { style: `background:${o.c}` })); return b; })),
    ] as Child[]).filter((c): c is Node => !!c && typeof c !== "string"));
    this.side.scrollTop = scroll;
  }
  /** Tres números seguidos, uno por eje. */
  private three(label: string, names: [string, string, string], v: Triple, lo: number, hi: number, step: number, set: (v: Triple) => void) {
    return h("div", { className: "field" }, h("span", {}, label), h("div", { className: "three" }, ...names.map((n, i) => { const e = h("input", { type: "number", value: String(v[i]), min: String(lo), max: String(hi), step: String(step), data: `${label} ${n}` }); e.setAttribute("aria-label", `${label}: ${n}`); e.onchange = () => { const x = Number(e.value); if (e.value === "" || !Number.isFinite(x)) { e.value = String(v[i]); return; } set(v.map((o, k) => (k === i ? clamp(cm(x), lo, hi) : o)) as Triple); }; return h("label", {}, h("small", {}, n), e); })));
  }
  private sheetOf(p: Piece): Child[] {
    const mode = this.gizmo.mode, wrap = WRAPS.flatMap((g) => g[1]).find((l) => l[0] === p.t);
    return [
      h("h2", {}, BODIES.find((b) => b[0] === p.k)![1]),
      choice("Con las flechas", MODES.map(([k, n]): [string, string] => [k, n]), mode, (m) => { this.gizmo.setMode(m as typeof mode); this.draw(); }, "modo"),
      check("De 5 en 5 cm y de 15 en 15 grados", this.snap, (v) => { this.snap = v; this.snapping(); }),
      h("div", { className: "acts" }, button("mas", "Duplicar", () => this.twin(false), { key: "Ctrl+D" }), button("voltear", "Copia en espejo", () => this.twin(true)), button("bajar", "Apoyar en el suelo", () => this.rest()), button("borrar", "Borrar", () => this.drop(), { key: "Supr" })),
      this.three("Medidas", AXES, p.s, 0.02, LARGEST, 0.05, (s) => this.alter({ s })),
      this.three("Sitio", ["Lado", "Altura", "Fondo"], p.p, -LARGEST, LARGEST, 0.05, (v) => this.alter({ p: v })),
      this.three("Giro", ["Cabeceo", "Rumbo", "Ladeo"], p.r ?? [0, 0, 0], -360, 360, 5, (r) => this.alter({ r })),
      p.k === "perfil" && this.stencil(p),
      paints("Color", p.c, PAINTS, (c) => this.alter({ c })),
      choice<string>("Acabado", [["", "Opaco"], ["cristal", "Cristal"], ["luz", "Luz"]], p.m ?? "", (m) => this.alter({ m: (m || undefined) as Piece["m"], ...(m ? { t: undefined } : {}) }), "acabado"),
      !p.m && h("div", { className: "acts" }, button("capas", wrap ? `Dibujo: ${wrap[2]}` : "Ponerle un dibujo", () => { this.wraps = !this.wraps; this.sheet(); }, { on: this.wraps }), p.t && button("undo", "Quitar el dibujo", () => this.alter({ t: undefined, e: undefined }))),
      !p.m && p.t && slider("Tamaño del dibujo", spanOf(p), 0.1, 10, 0.1, "m", (e, done) => this.alter({ e }, done)),
      ...(this.wraps && !p.m ? WRAPS.flatMap(([name, list]) => [h("h3", {}, name), shelf(list.map(([k, , n]): [string, string] => [k, n]), p.t ?? "", "w", (t) => this.alter({ t }), (k) => this.swatches.tex(wrapOf(k)!, p.c), "faces")]) : []),
    ];
  }
  /** Silueta de una pieza, que se dibuja punto a punto. */
  private stencil(p: Piece) {
    const S = 260, M = 14, c = h("canvas", { width: S * 2, height: S * 2 }), g = c.getContext("2d")!, wide = S - 2 * M, to = ([x, y]: Pt): Pt => [M + (x + 0.5) * wide, M + (0.5 - y) * wide];
    let line = p.o!, hold = -1;
    const paint = () => {
      g.setTransform(2, 0, 0, 2, 0, 0); g.fillStyle = "#23262b"; g.fillRect(0, 0, S, S); g.lineWidth = 1;
      for (let i = 0; i <= 10; i++) { const v = M + (i / 10) * wide; g.strokeStyle = i % 5 ? "rgba(255,255,255,.1)" : "rgba(255,255,255,.28)"; g.beginPath(); g.moveTo(v, M); g.lineTo(v, S - M); g.moveTo(M, v); g.lineTo(S - M, v); g.stroke(); }
      g.beginPath(); line.forEach((q, i) => (i ? g.lineTo(...to(q)) : g.moveTo(...to(q)))); g.closePath(); g.fillStyle = `${p.c}99`; g.fill(); g.strokeStyle = "#f2b134"; g.lineWidth = 2; g.stroke();
      line.forEach((q, i) => { const [x, y] = to(q); g.fillStyle = i === hold ? "#f2b134" : "#fff"; g.fillRect(x - 5, y - 5, 10, 10); });
    };
    const spot = (e: PointerEvent | MouseEvent): Pt => { const b = c.getBoundingClientRect(), f = (v: number) => clamp(Math.round(v * 40) / 40, -0.5, 0.5); return [f(((e.clientX - b.left) / b.width) * S / wide - M / wide - 0.5), f(0.5 - ((e.clientY - b.top) / b.height) * S / wide + M / wide)]; };
    const near = (q: Pt, r: number) => { let best = r, k = -1; line.forEach((o, i) => { const d = Math.hypot(o[0] - q[0], o[1] - q[1]); if (d < best) { best = d; k = i; } }); return k; };
    const keep = () => { hold = -1; if (line.length > 2 && simple(line.map(([x, y]): Pt => [x * 10, y * 10]), 0.05)) { if (line !== p.o) this.alter({ o: line }); else paint(); } else { line = p.o!; paint(); } };
    c.onpointerdown = (e) => {
      const q = spot(e);
      if (e.button === 2) { const k = near(q, 0.06); if (k >= 0 && line.length > 3) { line = line.filter((_, i) => i !== k); keep(); } return; }
      c.setPointerCapture(e.pointerId); hold = near(q, 0.06);
      // lejos de un punto se crea otro en el lado más cercano
      if (hold < 0 && line.length < 60) { const d = line.map((a, i) => { const b = line[(i + 1) % line.length], l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, t = clamp(((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / l2, 0, 1); return Math.hypot(q[0] - a[0] - (b[0] - a[0]) * t, q[1] - a[1] - (b[1] - a[1]) * t); }), i = d.indexOf(Math.min(...d)); line = [...line.slice(0, i + 1), q, ...line.slice(i + 1)]; hold = i + 1; }
      paint();
    };
    c.onpointermove = (e) => { if (hold >= 0) { const q = spot(e); line = line.map((o, i) => (i === hold ? q : o)); paint(); } };
    c.onpointerup = () => { if (hold >= 0) keep(); };
    c.oncontextmenu = (e) => e.preventDefault();
    c.dataset.k = "silueta"; c.setAttribute("aria-label", "Silueta de la pieza"); paint();
    return h("div", { className: "field" }, h("span", {}, "Silueta"), c, h("small", {}, "Arrastra un punto para moverlo o un lado para crear otro. Botón derecho: borrar el punto."));
  }
}

const clear = (g: THREE.Group) => { for (const m of g.children as THREE.Mesh[]) m.geometry.dispose(); g.clear(); };
/** Medidas de toda la figura, sin montarla. */
function assembleSize(parts: Piece[]) {
  if (!parts.length) return null;
  const box = new THREE.Box3(), v = new THREE.Vector3();
  for (const p of parts) { const m = poseOf(p); for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) box.expandByPoint(v.set(x, y, z).applyMatrix4(m)); }
  return box.getSize(new THREE.Vector3());
}
/** Alguien de 1,75 m, para hacerse una idea del tamaño. */
function person() {
  const g = new THREE.Group(), mat = new THREE.MeshLambertMaterial({ color: 0x4b5a62, transparent: true, opacity: 0.55 }), put = (geo: THREE.BufferGeometry, x: number, y: number) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, 0); g.add(m); };
  put(new THREE.SphereGeometry(0.12, 12, 10), 0, 1.63); put(new THREE.CapsuleGeometry(0.18, 0.38, 4, 10), 0, 1.13); for (const s of [-1, 1]) { put(new THREE.CapsuleGeometry(0.075, 0.68, 3, 8), s * 0.09, 0.42); put(new THREE.CapsuleGeometry(0.05, 0.5, 3, 8), s * 0.25, 1.12); }
  g.position.set(1.6, 0, 0.6);
  return g;
}
/** Flecha en el suelo que marca el frente. */
function front() {
  const s = new THREE.Shape([[-0.07, 0], [0.07, 0], [0.07, 0.5], [0.2, 0.5], [0, 0.8], [-0.2, 0.5], [-0.07, 0.5]].map(([x, y]) => new THREE.Vector2(x, y))), m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: 0xf2b134, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.set(0, 0.01, -2.2);
  return m;
}
