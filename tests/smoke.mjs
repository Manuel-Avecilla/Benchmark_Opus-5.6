// Prueba de extremo a extremo en Chromium: carga, camina, conduce y comprueba límites y tráfico.
// Uso: npm run build && npm test
import { createRequire } from "node:module";
import { preview } from "vite";
const { chromium } = createRequire(import.meta.url)("playwright");

const server = await preview({ preview: { port: 4199 } });
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.goto(server.resolvedUrls.local[0]);
await page.waitForFunction(() => document.querySelector("#starts button:not(:disabled)"), null, { timeout: 60000 });

const result = await page.evaluate(() => {
  const g = window.game, out = {}, key = (c, d) => dispatchEvent(new KeyboardEvent(d ? "keydown" : "keyup", { code: c }));
  const { streets, terrain, walls } = g.world;
  const start = (x, z) => { g.begin({ x, z }); g.running = false; };
  g.pause();
  // a pie: avanza y nunca atraviesa muros
  start(-193, 18);
  let { x, z } = g.player;
  key("KeyW", 1); g.simulate(3); key("KeyW", 0);
  out.walked = Math.hypot(g.player.x - x, g.player.z - z);
  let crossed = 0;
  key("ShiftLeft", 1); key("KeyW", 1);
  for (let i = 0; i < 400; i++) {
    g.yaw = i * 2.4; const a = { x: g.player.x, z: g.player.z };
    g.simulate(0.25);
    if (walls.ray(a.x, a.z, g.player.x, g.player.z) < 1 && Math.hypot(a.x - g.player.x, a.z - g.player.z) < 3) crossed++;
  }
  key("ShiftLeft", 0); key("KeyW", 0);
  out.crossed = crossed;
  out.onGround = Math.abs(g.player.y - terrain.height(g.player.x, g.player.z));
  // sube al coche más próximo y conduce
  start(60, 140); g.simulate(1);
  const car = g.traffic.cars.filter((c) => !c.driver && !c.spec.bike).sort((a, b) => Math.hypot(a.x - g.player.x, a.z - g.player.z) - Math.hypot(b.x - g.player.x, b.z - g.player.z))[0];
  g.player.x = car.x + car.fz * 1.5; g.player.z = car.z - car.fx * 1.5;
  g.useDoor(); out.entered = g.car === car;
  key("KeyW", 1); let top = 0;
  for (let i = 0; i < 40; i++) { g.simulate(0.1); top = Math.max(top, car.speed); }
  out.topSpeed = top;
  // a toda velocidad contra el borde del mapa, en varias direcciones
  let escaped = 0;
  for (let i = 0; i < 12; i++) {
    const roads = streets.edges.filter((e) => e.c === "tertiary" && e.len > 60), e = roads[(i * 7) % roads.length], p = streets.at(e, e.len / 2);
    if (!streets.inside(p.x, p.z)) continue;
    car.x = p.x; car.z = p.z; car.heading = i * 0.52; car.vf = 45; car.damage = 0;
    for (let k = 0; k < 40; k++) { g.simulate(0.2); if (!streets.inside(car.x, car.z)) { escaped++; break; } }
  }
  key("KeyW", 0); out.escaped = escaped;
  car.vf = car.vl = 0; g.useDoor(); out.exited = g.car === null;
  // tráfico: casi todos los coches deben seguir en marcha tras un minuto
  start(-60, -340); const t0 = performance.now(); g.simulate(60);
  out.msPerStep = (performance.now() - t0) / 3600;
  const d = g.traffic.drivers;
  out.drivers = d.length; out.people = g.traffic.people.length;
  out.moving = d.filter((x) => x.stuck < 4).length;
  const off = d.map((x) => { const n = streets.nearest(x.car.x, x.car.z); return n ? n.d - n.e.w / 2 : 99; });
  out.offRoad = off.filter((v) => v > 1.5).length;
  return out;
});
console.log(result, errors);
const checks = {
  "sin errores": !errors.length, "camina": result.walked > 5, "no atraviesa muros": result.crossed === 0, "pisa el suelo": result.onGround < 0.3,
  "sube al coche": result.entered, "acelera": result.topSpeed > 8, "no sale del mapa": result.escaped === 0, "baja del coche": result.exited,
  "hay tráfico": result.drivers >= 5, "hay peatones": result.people >= 4, "el tráfico circula": result.moving >= result.drivers * 0.7,
  "por la calzada": result.offRoad <= result.drivers * 0.2, "simulación ligera": result.msPerStep < 4,
};
for (const [name, ok] of Object.entries(checks)) console.log(ok ? "  ok  " : " FALLA", name);
await browser.close();
await server.close();
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
