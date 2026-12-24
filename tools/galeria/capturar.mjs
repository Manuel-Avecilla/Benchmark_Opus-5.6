// Captura las escenas de la galería. Uso: node tools/galeria/capturar.mjs carpeta [ancho] [escena…]
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "vite";
const { chromium } = createRequire(import.meta.url)("playwright");

const [out, width = "2880", ...only] = process.argv.slice(2), W = Number(width), H = Math.round(W / 1.5);
mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: 0, hmr: false }, logLevel: "error" });
await server.listen();
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 160, height: 100 } });
page.on("pageerror", (e) => console.error("error:", e.message));
await page.goto(server.resolvedUrls.local[0]);
await page.waitForFunction(() => document.querySelector("#begin:not(:disabled)"), null, { timeout: 90000 });
// que terminen de llegar los sectores lejanos
await page.waitForFunction(() => window.game.world.done.size >= window.game.world.info.sectors.length, null, { timeout: 60000 });
await page.evaluate(() => { window.game.pause(); window.game.tick = () => {}; });
const names = await page.evaluate(async () => { window.studio = await import("/tools/galeria/escenas.ts"); return Object.keys(window.studio.SCENES); });
for (const name of names.filter((n) => !only.length || only.some((o) => n.startsWith(o)))) {
  try {
    const shot = await page.evaluate(([n, w, h]) => window.studio.shoot(window.game, n, w, h), [name, W, H]);
    for (const k of ["color", "depth"]) writeFileSync(`${out}/${name}_${k}.png`, Buffer.from(shot[k], "base64"));
    console.log(name);
  } catch (e) { console.error(name, e.message.split("\n")[0]); }
}
await browser.close();
await server.close();
