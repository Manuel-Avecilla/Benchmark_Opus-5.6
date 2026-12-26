// Prueba del editor del mapa con ratón y teclado: calles, muros, suelo, goma, pincel, fachadas, forma de los edificios, limpieza, historia, ficheros y borrador.
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { preview } from "vite";
const { chromium } = createRequire(import.meta.url)("playwright");

const server = await preview({ preview: { port: 4197 } });
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1100, height: 640 } });
const errors = [], checks = {};
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const ready = async () => {
  await page.waitForFunction(() => document.querySelector("#begin:not(:disabled)"), null, { timeout: 60000 });
  // sin esperar a que acabe la intro, que tapa el menú medio minuto
  await page.addStyleTag({ content: "#intro { display: none !important; } body:has(#editor:not([hidden])) #menu { display: none !important; }" });
  await page.evaluate(() => { document.querySelector("#menu").hidden = false; });
  await page.click("#edit"); await page.waitForFunction(() => window.editor?.doc);
};
await page.goto(server.resolvedUrls.local[0]);
await ready();

const look = (x, z, dist, pitch = 1.1) => page.evaluate((v) => { Object.assign(window.editor.orbit, v, { goal: null }); window.game.tick(0.016); }, { x, z, dist, pitch, yaw: 0 });
const drag = async (...list) => { const q = await page.evaluate((l) => l.map((p) => window.editor.screen(...p)), list); await page.mouse.move(...q[0]); await page.mouse.down(); for (const p of q.slice(1)) await page.mouse.move(...p, { steps: 4 }); await page.mouse.up(); };
const click = async (x, z) => { await page.mouse.move(...(await page.evaluate((q) => window.editor.screen(...q), [x, z]))); await page.mouse.down(); await page.mouse.up(); };
const data = (k) => page.click(`#editor [data-k="${k}"]`);
/** Cómo está el mapa junto a la calle Aveiro. Antes espera a que el suelo esté rehecho. */
const state = () => page.evaluate(async () => {
  const { world } = window.game, { doc } = window.editor, { scene, terrain, walls, streets, grounds } = world;
  await world.edit(doc.now);
  let hash = 0; for (const v of terrain.classes) hash = (Math.imul(hash, 31) + v) | 0;
  let area = 0, corners = 0;
  for (const m of grounds.children) corners += m.geometry.index.count;
  { const m = grounds.getObjectByName("4,12"), p = m.geometry.attributes.position, i = m.geometry.index, end = m.userData.plain ?? i.count; for (let k = 0; k < end; k += 3) { const [a, b, c] = [0, 1, 2].map((q) => i.getX(k + q)); area += Math.abs((p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a)) - (p.getX(c) - p.getX(a)) * (p.getZ(b) - p.getZ(a))) / 2e4; } }
  // alguien que anda hacia el norte: ¿pasa?
  const stopped = (x) => { const p = { x, z: 80 }; for (let i = 0; i < 280; i++) { p.z -= 0.05; walls.push(p, 0.3, terrain.height(p.x, p.z)); } return p.z > 68; };
  const near = (o) => Math.hypot(o.x + 300, o.z - 80) < 30;
  // sin importar en qué orden están los sectores
  let skin = 0; for (const m of world.buildings.children) { let one = 0; for (const k of ["layer", "tint"]) for (const v of m.geometry.attributes[k].array) one = (Math.imul(one, 31) + v) | 0; skin = (skin + one) | 0; }
  return { skin, hash, corners, area, count: doc.count, width: streets.nearest(-304.4, 76, 10).e.w, cars: scene.cars.filter(near).length, trees: scene.trees.filter(near).length, wall: stopped(-288.5), gap: stopped(-285), ground: terrain.surface(-285, 90), tar: terrain.surface(-301, 76), edges: streets.edges.filter((e) => !e.gone).length };
});

const first = await state();
checks["empieza sin cambios"] = first.count === 0;
await look(-295, 78, 75);
await click(-304.4, 76);
await data("Calzada#"); await page.keyboard.press("Control+a"); await page.keyboard.type("7"); await page.keyboard.press("Enter");
const wide = await state();
checks["ensanchar una calle"] = wide.width === 7 && first.width < 5 && wide.hash !== first.hash;
await data("Aparcamiento Lado Bbateria");
const bays = await state();
checks["poner aparcamiento en batería"] = bays.cars > first.cars + 6 && bays.tar === 1;
checks["el suelo no deja huecos ni se solapa"] = Math.abs(bays.area - first.area) < 0.5;
await page.keyboard.press("Escape");
await page.keyboard.press("4"); await click(-292, 72); await click(-280, 72); await page.keyboard.press("Enter");
const wall = await state();
checks["un muro nuevo cierra el paso"] = wall.wall && wall.gap && !bays.wall;
await page.keyboard.press("5"); await click(-286.5, 72); await click(-283.5, 72);
const gap = await state();
checks["y un hueco lo abre"] = gap.wall && !gap.gap;
await page.keyboard.press("3"); await data("gcesped"); for (const q of [[-290, 84], [-281, 84], [-281, 94], [-290, 92]]) await click(...q); await page.keyboard.press("Enter");
checks["cambiar el suelo de una zona"] = (await state()).ground === 3;
await page.keyboard.press("7"); await click(-294, 78);
checks["plantar un árbol"] = (await state()).trees === first.trees + 1;

const [file] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Control+s")]), saved = JSON.parse(await readFile(await file.path(), "utf8"));
const before = await state();
checks["guardar el fichero"] = file.suggestedFilename() === "edits.json" && saved.v === 1 && saved.add.length === before.count;

await page.keyboard.press("0"); for (const q of [[-318, 62], [-270, 62], [-270, 100], [-318, 100]]) await click(...q); await page.keyboard.press("Enter");
const swept = await state();
checks["limpiar una zona"] = !swept.wall && swept.trees < before.trees;
await page.keyboard.press("Control+z");
const undone = await state();
checks["deshacer lo deja igual"] = undone.hash === before.hash && undone.trees === before.trees && undone.wall;
for (let i = 0; i < 12; i++) await page.keyboard.press("Control+z");
const zero = await state();
checks["deshacer todo devuelve el mapa original"] = zero.count === 0 && zero.hash === first.hash && zero.corners === first.corners && zero.cars === first.cars && !zero.wall && zero.width === first.width;

// goma: un muro del mapa, una fila de coches y una pasada que lo corta todo
const spot = await page.evaluate(() => { const { world } = window.game, { scene } = world, c = scene.cars.find((o) => world.painted({ x0: o.x - 2, z0: o.z - 2, x1: o.x + 2, z1: o.z + 2 }, () => true) && scene.cars.filter((q) => Math.hypot(q.x - o.x, q.z - o.z) < 9).length > 5 && !scene.trees.some((t) => Math.hypot(t.x - o.x, t.z - o.z) < 14)); return [c.x, c.z]; });
const around = () => page.evaluate(([x, z]) => { const { world } = window.game; return { cars: world.scene.cars.filter((c) => Math.hypot(c.x - x, c.z - z) < 60).length, lines: world.painted({ x0: x - 2, z0: z - 2, x1: x + 2, z1: z + 2 }, () => true) }; }, spot);
await look(...spot, 50, 1.4);
const parked = await around();
await page.keyboard.press("g"); await click(...spot); await state();
const cleared = await around();
checks["borrar una fila de coches con sus rayas"] = parked.cars - cleared.cars > 2 && parked.lines && !cleared.lines;
await page.keyboard.press("Control+z");
const fence = await page.evaluate(() => { const { scene, buildings } = window.game.world; const f = scene.fences.find((o) => o.k === 4 && o.p.length === 4 && Math.hypot(o.p[2] - o.p[0], o.p[3] - o.p[1]) > 120 && !scene.trees.some((t) => Math.hypot(t.x - (o.p[0] + o.p[2]) / 20, t.z - (o.p[1] + o.p[3]) / 20) < 8)); return { key: f.key, a: [f.p[0] / 10, f.p[1] / 10], b: [f.p[2] / 10, f.p[3] / 10] }; });
const mid = [(fence.a[0] + fence.b[0]) / 2, (fence.a[1] + fence.b[1]) / 2], dir = [fence.b[0] - fence.a[0], fence.b[1] - fence.a[1]].map((v) => v / Math.hypot(fence.b[0] - fence.a[0], fence.b[1] - fence.a[1]));
const length = () => page.evaluate(([m]) => window.game.world.scene.fences.filter((f) => f.k === 4).reduce((s, f) => { for (let i = 2; i < f.p.length; i += 2) if (Math.hypot((f.p[i] + f.p[i - 2]) / 20 - m[0], (f.p[i + 1] + f.p[i - 1]) / 20 - m[1]) < 40) s += Math.hypot(f.p[i] - f.p[i - 2], f.p[i + 1] - f.p[i - 1]) / 10; return s; }, 0), [mid]);
await look(...mid, 40, 1.5);
const whole = await length();
await drag([mid[0] - dir[1] * 3, mid[1] + dir[0] * 3], [mid[0] + dir[1] * 3, mid[1] - dir[0] * 3]);
const cut = whole - (await length());
await page.keyboard.press("Control+z"); await click(...mid);
checks["la goma corta un muro del mapa y un clic lo quita"] = cut > 2.5 && cut < 6 && (await page.evaluate((k) => window.editor.doc.now.drop.includes(k), fence.key));
await page.keyboard.press("Control+z");

// pincel: pinta, y el suelo original vuelve igual
await look(-295, 78, 75);
await page.keyboard.press("b"); await data("gasfalto"); await drag([-290, 90], [-280, 90]);
const inked = await state();
await data("goriginal"); await data("Ancho#"); await page.keyboard.press("Control+a"); await page.keyboard.type("8"); await page.keyboard.press("Enter"); await drag([-293, 90], [-277, 90]);
const back = await state();
checks["pintar el suelo con el pincel"] = inked.ground === 1 && first.ground !== 1 && Math.abs(inked.area - first.area) < 0.5;
checks["el pincel devuelve el suelo original"] = back.hash === first.hash && Math.abs(back.area - first.area) < 0.5;
await page.keyboard.press("Control+z"); await page.keyboard.press("Control+z");

// punta cuadrada y figuras: la esquina que un pincel redondo no llena, un rectángulo entero y solo su borde
const kind = (...l) => page.evaluate((q) => q.map((p) => window.game.world.terrain.surface(...p)), l);
await data("gcesped"); await data("Ancho#"); await page.keyboard.press("Control+a"); await page.keyboard.type("6"); await page.keyboard.press("Enter");
await data("Puntacuadrada"); await data("Lados segúnvista"); await drag([-286, 88], [-285.95, 88]); await state();
const [corner] = await kind([-283.6, 90.4]);
await page.keyboard.press("Control+z"); await data("Puntaredonda"); await drag([-286, 88], [-285.95, 88]); await state();
const [blunt] = await kind([-283.6, 90.4]);
checks["la punta cuadrada llena las esquinas"] = corner === 3 && blunt !== 3;
await page.keyboard.press("Control+z"); await data("Qué pintarelleno"); await data("Lados segúnvista"); await drag([-291, 92], [-281, 82]); await state();
const full = await kind([-286, 87], [-290, 83], [-292.5, 87]);
await page.keyboard.press("Control+z"); await data("Qué pintaborde"); await data("Ancho#"); await page.keyboard.press("Control+a"); await page.keyboard.type("2"); await page.keyboard.press("Enter"); await drag([-291, 92], [-281, 82]); await state();
const edge = await kind([-286, 87], [-286, 82], [-291, 87], [-286, 92]);
checks["pintar un rectángulo y un perímetro"] = full.join() === `3,3,${(await kind([-292.5, 87]))[0]}` && full[2] !== 3 && edge[0] !== 3 && edge.slice(1).every((k) => k === 3);
await page.keyboard.press("Control+z"); await data("Qué pintalinea"); await page.keyboard.down("Shift"); await drag([-291, 87], [-281, 87.6]); await page.keyboard.up("Shift");
checks["pintar una línea recta"] = await page.evaluate(() => { const f = window.editor.doc.now.add.at(-1); return f.p.length === 2 && f.r === 1 && Math.abs(Math.hypot(f.p[1][0] - f.p[0][0], f.p[1][1] - f.p[0][1]) - 10) < 0.6; });
await page.keyboard.press("Control+z"); await data("Qué pintalibre");

// mover una calle: el suelo encaja, el tráfico va con ella y deshacer la devuelve
await page.keyboard.press("1"); await click(-304.4, 76);
const grip = (k) => page.evaluate((q) => { const { g, at, up } = window.editor.grips().find((o) => o.g.k === q); return { g, at, up }; }, k);
const lane = () => page.evaluate(() => { const { streets } = window.game.world, n = streets.nearest(-304.4, 76, 10); return streets.at(n.e, n.s).x; });
const axis = (await grip("eje")).at, x0 = await lane();
await drag(axis, [axis[0] + 1.5, axis[1]]);
const pushed = await state(), x1 = await lane();
checks["mover una calle de lado"] = Math.abs(x1 - x0 - 1.5) < 0.2 && pushed.hash !== first.hash && Math.abs(pushed.area - first.area) < 0.5 && Math.abs(pushed.width - first.width) < 0.01;
await page.keyboard.press("Control+z");
const settled = await state();
checks["y devolverla a su sitio"] = settled.hash === first.hash && settled.corners === first.corners && Math.abs((await lane()) - x0) < 0.01;
await page.keyboard.press("Escape");

// fachadas
await page.keyboard.press("t");
const house = await page.evaluate(() => { const { world } = window.game, b = [...world.blocks.values()].flatMap((o) => o.list).filter((o) => o.k === 1 && !o.l && o.b === undefined && o.r.length === 1).sort((p, q) => q.t - q.g - p.t + p.g)[0], r = b.r[0], n = r.length / 2; let x = 0, z = 0; for (let i = 0; i < n; i++) { x += r[2 * i] / 10 / n; z += r[2 * i + 1] / 10 / n; } return { x, z, h: b.t - b.g }; });
await look(house.x, house.z, house.h + 60, 1.5);
await page.mouse.move(550, 320); await page.mouse.down(); await page.mouse.up();
await data("Qué cambiarwin"); await data("facristalada"); await data("Qué cambiarcolor"); await data("Pared#1f7d60");
const dressed = await state();
checks["cambiar la fachada de un edificio"] = dressed.skin !== first.skin && dressed.count === 1 && (await page.evaluate(() => { const [f] = window.editor.doc.now.add; return f.t === "edificio" && f.win === "acristalada" && f.wall === "#1f7d60"; }));
await data("Volver al original");
const bare = await state();
checks["y devolverle la suya"] = bare.skin === first.skin && bare.count === 0;

// forma de los edificios: mover, llevar una pared y recortar uno sencillo que no toque a otros
await page.keyboard.press("Escape");
const lot = await page.evaluate(() => { const { world } = window.game, { scene } = world, free = (b, x, z) => world.footprints.around({ x0: x - 22, z0: z - 22, x1: x + 22, z1: z + 22 }).length === 1 && !scene.fences.some((f) => f.p.some((v, i) => i % 2 === 0 && Math.hypot(v / 10 - x, f.p[i + 1] / 10 - z) < 22)) && !scene.trees.some((t) => Math.hypot(t.x - x, t.z - z) < 14) && !scene.cars.some((c) => Math.hypot(c.x - x, c.z - z) < 14);
  for (const { list } of world.blocks.values()) for (const b of list) { const r = b.r[0]; if (b.b !== undefined || r.length !== 8 || b.r.length > 1 || b.t - b.g > 12) continue; const x = (r[0] + r[2] + r[4] + r[6]) / 40, z = (r[1] + r[3] + r[5] + r[7]) / 40; const wide = Math.hypot(r[0] / 10 - x, r[1] / 10 - z); if (wide > 5 && wide < 12 && free(b, x, z)) return { x, z, h: b.t - b.g }; } });
await look(lot.x, lot.z, 60, 1.5);
await page.mouse.move(550, 320); await page.mouse.down(); await page.mouse.up();
const solid = () => page.evaluate(({ x, z }) => { const { walls, footprints, buildings } = window.game.world, b = window.editor.building, r = b.r[0], out = []; for (let i = 0; i < r.length; i += 2) out.push([r[i] / 10, r[i + 1] / 10]);
  const area = Math.abs(out.reduce((s, p, i) => { const q = out[(i + 1) % out.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2, c = [0, 1].map((k) => out.reduce((s, p) => s + p[k], 0) / out.length);
  let shape = 0; for (const m of buildings.children) { let one = 0; const { array } = m.geometry.attributes.position; for (let i = 0; i < array.length; i++) one = (Math.imul(one, 31) + array[i] * 100) | 0; shape = (shape + one) | 0; }
  // alguien que entra andando desde el este se para en la pared
  const p = { x: Math.max(...out.map((q) => q[0])) + 3, z: c[1] }; for (let i = 0; i < 400; i++) { p.x -= 0.05; walls.push(p, 0.3, b.g + 0.6); }
  return { area, c, n: out.length, stop: p.x, shape, here: footprints.at(x, z).includes(b), out }; }, lot);
const roof = async (...l) => page.evaluate((q) => q.map(([x, z]) => window.editor.screen(x, z, window.editor.building.t - window.game.world.terrain.bare(x, z))), l);
const pull = async (a, b) => { const [q, r] = await roof(a, b); await page.mouse.move(...q); await page.mouse.down(); await page.mouse.move(...r, { steps: 4 }); await page.mouse.up(); await state(); };
await data("Qué cambiarforma");
const still = await solid();
await pull(still.c, [still.c[0] + 3, still.c[1]]);
const slid = await solid();
checks["mover un edificio con sus muros"] = Math.abs(slid.c[0] - still.c[0] - 3) < 0.15 && Math.abs(slid.stop - still.stop - 3) < 0.2 && Math.abs(slid.area - still.area) < 0.2 && slid.here;
await page.keyboard.press("Control+z"); await state();
const side = (await grip("pared")).at, away = [side[0] - still.c[0], side[1] - still.c[1]], far = Math.hypot(...away);
await pull(side, [side[0] + (away[0] / far) * 2, side[1] + (away[1] / far) * 2]);
const wider = await solid();
await page.keyboard.press("Control+z"); await state();
await page.click('#editor button:has-text("Recortar")');
const [xs, zs] = [0, 1].map((k) => still.out.map((q) => q[k])), z = still.c[1];
for (const q of await roof([Math.min(...xs) - 1, z], [Math.max(...xs) + 1, z])) { await page.mouse.move(...q); await page.mouse.down(); await page.mouse.up(); }
await page.keyboard.press("Enter"); await state();
const chopped = await solid();
checks["llevar una pared y recortar por una línea"] = wider.area > still.area + 5 && chopped.area < still.area * 0.75 && chopped.area > still.area * 0.45;
await page.click('#editor button:has-text("Devolver a su sitio")'); const same = await state(), shape = await solid();
checks["y el edificio vuelve a ser el que era"] = same.count === 0 && shape.shape === still.shape && same.skin === first.skin && Math.abs(shape.stop - still.stop) < 0.01;
await page.keyboard.press("Escape");
await look(-295, 78, 75);

await page.keyboard.press("2"); await data("Trazar una calle nueva"); await click(-303.6, 72); await click(-262, 72); await page.keyboard.press("Enter");
const street = await state();
checks["una calle nueva entra en el tráfico"] = street.edges > first.edges && (await page.evaluate(() => { const { streets } = window.game.world, n = streets.nearest(-285, 72, 5); return !!n && streets.out[n.e.a].length > 1 && streets.out[n.e.b].length > 1; }));
await page.setInputFiles("#editor input[type=file]", { name: "edits.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(saved)) });
await page.waitForFunction((n) => window.editor.doc.count === n, before.count);
const opened = await state();
checks["abrir el fichero"] = opened.hash === before.hash && opened.width === 7 && opened.wall;
await page.setInputFiles("#editor input[type=file]", { name: "otro.json", mimeType: "application/json", buffer: Buffer.from("{\"x\":1}") });
await page.waitForTimeout(100);
checks["un fichero ajeno no estropea nada"] = (await state()).count === before.count;

await data("Probar aquí");
checks["probar el mapa"] = await page.evaluate(() => { const g = window.game; g.simulate(1); return g.running && !g.editor && !document.querySelector("#hud").hidden && Math.hypot(g.player.x + 295, g.player.z - 78) < 40; });
await page.evaluate(() => { document.exitPointerLock(); window.game.running = true; dispatchEvent(new KeyboardEvent("keydown", { code: "KeyP" })); });
await page.click("#reedit");
checks["volver al editor"] = await page.evaluate(() => !!window.game.editor && window.editor.doc.count > 0);

await page.reload(); await ready();
const again = await state();
checks["el borrador sobrevive a una recarga"] = again.count === before.count && again.hash === before.hash && again.cars === before.cars && again.wall;
await data("Descartar"); await data("Pulsa otra vez para descartar");
const clean = await state();
checks["descartar"] = clean.count === 0 && clean.hash === first.hash && (await page.evaluate(() => localStorage.getItem("quinto-mapa") === null));
checks["sin errores"] = errors.length === 0;

for (const [name, ok] of Object.entries(checks)) console.log(ok ? "  ok  " : " FALLA", name);
if (Object.values(checks).includes(false)) console.log(JSON.stringify({ errors, first, wide, bays, before, undone, zero, opened, again }, null, 1));
await browser.close();
await server.close();
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
