// Prueba del editor del mapa con ratón y teclado: calles, muros, suelo, limpieza, historia, ficheros y borrador.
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
  await page.click("#edit"); await page.waitForFunction(() => window.editor);
};
await page.goto(server.resolvedUrls.local[0]);
await ready();

const look = (x, z, dist, pitch = 1.1) => page.evaluate((v) => { Object.assign(window.editor.orbit, v, { goal: null }); window.game.tick(0.016); }, { x, z, dist, pitch, yaw: 0 });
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
  return { hash, corners, area, count: doc.count, width: streets.nearest(-304.4, 76, 10).e.w, cars: scene.cars.filter(near).length, trees: scene.trees.filter(near).length, wall: stopped(-288.5), gap: stopped(-285), ground: terrain.surface(-285, 90), tar: terrain.surface(-301, 76), edges: streets.edges.filter((e) => !e.gone).length };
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
