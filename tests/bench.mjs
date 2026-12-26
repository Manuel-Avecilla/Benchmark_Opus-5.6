// Banco de las pruebas del editor: abre el juego en un navegador, entra en el editor y lo maneja con ratón y teclado.
import { createRequire } from "node:module";
import { preview } from "vite";
const { chromium } = createRequire(import.meta.url)("playwright");

export async function bench(port) {
  const server = await preview({ preview: { port } });
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await browser.newPage({ viewport: { width: 1100, height: 640 } });
  page.setDefaultTimeout(20000);
  const errors = [], checks = {};
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const ready = async () => {
    await page.waitForFunction(() => document.querySelector("#begin:not(:disabled)"), null, { timeout: 60000 });
    // sin esperar a que acabe la intro, que tapa el menú medio minuto
    await page.addStyleTag({ content: "#intro { display: none !important; } body:has(#editor:not([hidden])) #menu { display: none !important; }" });
    await page.evaluate(() => { document.querySelector("#menu").hidden = false; });
    await page.click("#edit"); await page.waitForFunction(() => window.editor?.doc, null, { timeout: 30000 });
  };
  // capturar el ratón tarda lo que quiera el navegador, y al soltarlo el juego se pausa
  await page.addInitScript(() => { HTMLCanvasElement.prototype.requestPointerLock = () => Promise.resolve(); });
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
  /** Escribe los resultados y termina. `detail` se enseña si algo falla. */
  const close = async (detail) => {
    checks["sin errores"] = errors.length === 0;
    const bad = Object.values(checks).includes(false);
    for (const [name, ok] of Object.entries(checks)) console.log(ok ? "  ok  " : " FALLA", name);
    if (bad) console.log(JSON.stringify({ errors, ...detail }, null, 1));
    await browser.close(); await server.close();
    process.exit(bad ? 1 : 0);
  };
  return { page, checks, ready, look, drag, click, data, state, close };
}
