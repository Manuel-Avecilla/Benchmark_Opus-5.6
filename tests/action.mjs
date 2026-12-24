// Policía, salud, peleas, pájaros, sonido y fluidez, en Chromium. Uso: npm run build && npm test
import { createRequire } from "node:module";
import { preview } from "vite";
const { chromium } = createRequire(import.meta.url)("playwright");

const server = await preview({ preview: { port: 4198 } });
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(server.resolvedUrls.local[0]);
await page.waitForFunction(() => document.querySelector("#begin:not(:disabled)"), null, { timeout: 60000 });

const result = await page.evaluate(async () => {
  const g = window.game, out = {}, { streets, terrain } = g.world, tick = g.tick.bind(g);
  g.tick = () => {}; g.draw = () => {}; g.pause(); // nada de lo que se mide aquí se dibuja
   g.tour = -1;
  const start = (x, z) => { g.begin({ x, z }); g.running = false; g.simulate(2); };
  const hot = (n) => { g.police.heat = [20, 60, 130, 240, 400][n - 1] + 8; };
  // de una a cinco estrellas: cada nivel manda más patrullas, que llegan, se bajan y hacen daño
  out.levels = [1, 2, 3, 4, 5].map((n) => {
    start(-193, 18); hot(n);
    const r = { stars: g.police.stars, cars: 0, agents: 0, arrived: 0, hurt: 0, held: 0 };
    for (let t = 0; t < 60 && !r.hurt && !r.held; t += 0.5) { hot(n); g.simulate(0.5); r.cars = Math.max(r.cars, g.traffic.drivers.filter((d) => d.cop).length); r.agents = Math.max(r.agents, g.police.agents().length); if (r.agents && !r.arrived) r.arrived = t; if (g.player.hp < 100) r.hurt = t; if (g.player.busted) r.held = t; }
    return r;
  });
  // los delitos suben la búsqueda y, lejos de su vista, se acaba
  start(-193, 18); const crimes = [];
  for (let i = 0; i < 12; i++) { g.police.crime("explosión"); crimes.push(g.police.stars); } out.crimes = crimes;
  g.police.heat = 65; g.simulate(3); g.traffic.reset(); g.police.met = true; g.traffic.populate = () => {}; g.police.send = () => {};
  g.simulate(5); out.searching = g.police.searching; g.simulate(35); out.calm = g.police.stars === 0 && !g.traffic.chase; delete g.traffic.populate; delete g.police.send;
  // a pie firme y sin defenderse, acaba eliminado; se anuncia, y vuelve sano junto a un centro de salud
  start(-193, 18); hot(5);
  let alive = 0; for (; alive < 90 && !g.player.dead && !g.player.busted; alive += 0.5) { hot(5); g.simulate(0.5); }
  out.died = g.player.dead > 0; const over = document.getElementById("over");
  g.running = true; for (let i = 0; i < 90; i++) tick(1 / 60); out.title = over.classList.contains("on") && over.textContent;
  for (let i = 0; i < 260; i++) tick(1 / 60); g.running = false;
  const care = g.world.info.signs.filter((s) => /^Centro (de Salud|Médico)/.test(s.n));
  out.back = { hp: g.player.hp, stars: g.police.stars, off: !over.classList.contains("on"), away: Math.min(...care.map((s) => Math.hypot(s.x / 10 - g.player.x, s.z / 10 - g.player.z))) };
  // quien se queda quieto ante la porra acaba detenido, y sale junto al punto de policía
  start(-193, 18); hot(1); let still = 0; for (; still < 90 && !g.player.busted; still += 0.5) { hot(1); g.simulate(0.5); }
  out.held = { busted: g.player.busted > 0, hp: g.player.hp };
  g.running = true; for (let i = 0; i < 90; i++) tick(1 / 60); out.held.title = over.classList.contains("on") && over.textContent;
  for (let i = 0; i < 260; i++) tick(1 / 60); g.running = false;
  Object.assign(out.held, { off: !over.classList.contains("on"), stars: g.police.stars, free: !g.player.out, away: Math.hypot(g.player.x + 472, g.player.z + 975) });
  // pistola eléctrica y porra: aturden al jugador y a los vecinos sin matarlos
  const plain = (n) => { start(-410, 190); g.traffic.populate = () => {}; g.police.send = () => {}; g.traffic.people.length = g.traffic.cars.length = g.traffic.drivers.length = 0; g.player.place(-410, 190, 0, g.world); g.player.safe = 0; hot(n); };
  const near = streets.nearest(-410, 190, 200), body = (look, dz, a = 0) => g.traffic.spawn({ x: -410, z: 190 + dz, y: terrain.height(-410, 190 + dz), a, e: near.e, dir: 1, side: 1, s: near.s, look, v: 0 });
  const agent = (arm, dz, a) => { const p = body(window.copLook(5), dz, a); p.foe = g.foes.make(true, arm); return p; };
  plain(1); const volt = agent("electrica", -5, Math.PI); let shots = 0; g.input.down.add("KeyS"); for (let i = 0; i < 40 && !g.player.stunned; i++, shots++) { volt.z = g.player.z - 5; g.combat.hostile(volt, volt.foe.arm, g.player.y + 1.15); g.simulate(0.05); }
  const at = g.player.z; g.simulate(0.8); out.shock = { shots, down: g.player.down > 0, moved: Math.abs(g.player.z - at), hp: g.player.hp }; g.input.down.clear();
  plain(1); agent("porra", -1, Math.PI); for (let i = 0; i < 12; i++) g.player.club(); out.clubbed = g.player.stunned;
  // si echa a andar, se zafa
  plain(1); agent("porra", -1, Math.PI); g.simulate(0.9); const part = g.foes.arrest; g.yaw = Math.PI; g.input.down.add("KeyW"); g.input.down.add("ShiftLeft"); g.simulate(1.5); g.input.down.clear(); out.slip = { part, after: g.foes.arrest, busted: g.player.busted };
  const W = window.WEAPONS.map((w) => w.id); out.stuns = {};
  for (const id of ["electrica", "porra"]) { plain(1); g.police.heat = 0; g.police.active = false; g.yaw = 0; g.pitch = 0.03; g.combat.index = W.indexOf(id); g.simulate(0.6); for (let i = 0; i < 40; i++) g.follow(0.05); const p = body(window.randomLook(1), id === "porra" ? -1.1 : -6), { x, z } = p; if (id === "electrica") p.x = g.camera.position.x; for (let i = 0; i < 6 && p.down <= 0; i++) { p.z = z; if (id === "porra") p.x = x; g.input.down.add("Mouse0"); g.simulate(0.1); g.input.down.delete("Mouse0"); g.simulate(0.4); } out.stuns[id] = p.down > 1 && !p.dead; }
  g.police.active = true; g.combat.index = 0;
  // conos: de frente lo ve, de espaldas no, y un muro lo tapa
  const watch = (a) => { plain(2); g.police.met = true; g.police.hidden = 5; const p = agent("pistola", -20, a); p.look = window.copLook(6); let seen = false; for (let i = 0; i < 6; i++) { p.a = a; p.x = -410; p.z = 170; g.simulate(0.1); seen ||= p.foe.eyes; } return { seen, hidden: g.police.hidden, cone: g.police.marks().find((m) => m.x === p.x)?.cone.length }; };
  out.cones = { front: watch(Math.PI), back: watch(0) };
  delete g.traffic.populate; delete g.police.send; start(-193, 18); for (let i = 0; i < 40 && !out.clipped; i++) { hot(3); g.simulate(1); out.clipped = g.police.marks().some((m) => m.cone.some((p) => Math.hypot(p.x - m.x, p.z - m.z) < 35)); }
  delete g.traffic.populate; delete g.police.send;
  // golpeados: unos se defienden y otros huyen
  start(-410, 190); g.police.active = false; g.traffic.populate = () => {}; g.traffic.people.length = g.traffic.cars.length = 0; g.player.place(-410, 190, 0, g.world);
  const person = (i, dz) => g.traffic.spawn({ x: -410, z: 190 + dz, y: terrain.height(-410, 190 + dz), a: 0, e: near.e, dir: 1, side: 1, s: near.s, look: window.randomLook(i), v: 1 });
  const crowd = Array.from({ length: 60 }, (_, i) => person(i, -1)); crowd.forEach((p) => g.combat.onMelee(p));
  out.brave = crowd.filter((p) => p.foe).length / crowd.length; const fighter = crowd.find((p) => p.foe);
  g.traffic.people = [fighter]; g.simulate(5); out.punched = 100 - g.player.hp;
  delete g.traffic.populate; g.police.active = true;
  // palomas: hay, y echan a volar con un ruido
  start(-60, -340); g.light.set(10); for (let i = 0; i < 40 && !g.birds.flocks.some((f) => !f.air); i++) g.simulate(1);
  const flock = g.birds.flocks.find((f) => !f.air); if (flock) { g.combat.onNoise(flock.x, flock.z, 40); const y = flock.birds[0].y; g.simulate(1.5); out.birds = { n: flock.birds.length, up: flock.birds[0].y - y, sky: g.birds.sky.length }; }
  // a 144 Hz, cada fotograma avanza lo mismo: ni repite posición ni la salta
  start(-410, 190); g.traffic.populate = () => {}; g.traffic.people.length = g.traffic.cars.length = 0; g.player.place(-410, 190, 0, g.world); g.yaw = 0; g.input.down.add("KeyW"); g.running = true; for (let i = 0; i < 200; i++) tick(1 / 144);
  const track = []; g.draw = () => track.push(g.player.z); for (let i = 0; i < 60; i++) tick(1 / 144); g.draw = () => {}; g.input.down.clear(); g.running = false; delete g.traffic.populate;
  const steps = track.slice(1).map((z, i) => track[i] - z); out.smooth = { min: Math.min(...steps), max: Math.max(...steps) };
  // cada motor y cada arma suenan distinto, sin saturar ni callarse
  const listen = async (name, length, play) => {
    const c = new OfflineAudioContext(1, 44100 * length, 44100), s = new g.sound.constructor(); s.start(c);
    for (let t = 0; t < length - 0.02; t += 0.05) c.suspend(t).then(() => { play(s, t); c.resume(); });
    const d = (await c.startRendering()).getChannelData(0); let peak = 0, late = 0, turns = 0, low = 0, soft = 0, all = 0;
    for (let i = 1; i < d.length; i++) { peak = Math.max(peak, Math.abs(d[i])); if (d[i] * d[i - 1] < 0) turns++; soft += (d[i] - soft) * 0.03; low += soft * soft; all += d[i] * d[i]; late += i * d[i] * d[i]; }
    return { name, peak, low: low / all, late: late / all / 44.1, mark: `${Math.round(turns / length / 40)}/${Math.round((low / all) * 20)}` };
  };
  out.engines = []; for (const kind of window.VEHICLES) if (!["bicicleta", "patinete"].includes(kind)) out.engines.push(await listen(kind, 0.6, (s) => s.drive(kind, 0.4, 14, 1, 0, false, 0.05)));
  out.shots = []; for (const w of ["pistola", "subfusil", "escopeta", "fusil", "lanzacohetes"]) out.shots.push(await listen(w, 0.6, (s, t) => t > 0.08 && t < 0.12 && s.shot(w)));
  out.skid = [await listen("agarre", 0.5, (s) => s.drive("berlina", 0.4, 18, 0, 0, false, 0.05)), await listen("derrape", 0.5, (s) => s.drive("berlina", 0.4, 18, 0, 8, false, 0.05))].map((r) => r.mark);
  // coste con cinco estrellas
  start(-60, -340); const t0 = performance.now(); for (let i = 0; i < 30; i++) { hot(5); g.player.hp = 100; g.simulate(0.5); } out.msPerStep = (performance.now() - t0) / 900;
  return out;
});
console.log(JSON.stringify(result, null, 1), errors);
const { levels, back } = result;
const checks = {
  "sin errores": !errors.length,
  "de una a cinco estrellas": levels.every((l, i) => l.stars === i + 1) && result.crimes.at(-1) === 5 && result.crimes.every((s, i, a) => !i || s >= a[i - 1]),
  "la policía llega y ataca": levels.every((l) => l.cars && l.agents && (l.hurt || l.held)) && levels.slice(3).every((l) => l.hurt), "más estrellas, más patrullas": levels[4].cars > levels[0].cars,
  "se le puede despistar": result.searching && result.calm,
  "puede morir": result.died, "pantalla de eliminado": result.title === "Eliminado", "vuelve junto a un centro de salud": back.hp === 100 && back.stars === 0 && back.off && back.away < 60,
  "detiene a quien se queda quieto": result.held.busted, "pantalla de detenido": result.held.title === "Detenido", "vuelve junto al punto de policía": result.held.off && result.held.free && !result.held.stars && result.held.away < 60,
  "la policía aturde": result.shock.down && result.shock.shots < 40 && result.shock.moved < 0.1 && result.shock.hp > 0 && result.clubbed, "se zafa si se mueve": result.slip.part > 0.2 && !result.slip.busted && result.slip.after < result.slip.part,
  "pistola eléctrica y porra aturden": result.stuns.electrica && result.stuns.porra,
  "conos de visión": result.cones.front.seen && result.cones.front.hidden < 1 && !result.cones.back.seen && result.cones.back.hidden > 5 && result.cones.front.cone > 5 && result.clipped,
  "algunos se defienden": result.brave > 0.2 && result.brave < 0.7 && result.punched > 5,
  "palomas": result.birds?.n > 3 && result.birds.up > 1 && result.birds.sky > 5,
  "movimiento continuo a 144 Hz": result.smooth.min > 0 && result.smooth.max < result.smooth.min * 1.3,
  "cada motor, su sonido": new Set(result.engines.map((e) => e.mark)).size >= 12 && result.engines.every((e) => e.peak > 0.03 && e.peak < 0.7),
  "cada arma, su sonido": result.shots.every((a, i) => result.shots.every((b, j) => j <= i || Math.abs(a.low - b.low) > 0.05 || Math.abs(a.late - b.late) > 5 || Math.abs(a.peak - b.peak) > 0.15)) && result.shots.every((e) => e.peak > 0.2 && e.peak < 1.1), "chirrido al derrapar": result.skid[0] !== result.skid[1],
  "simulación ligera": result.msPerStep < 4,
};
for (const [name, ok] of Object.entries(checks)) console.log(ok ? "  ok  " : " FALLA", name);
await browser.close();
await server.close();
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
