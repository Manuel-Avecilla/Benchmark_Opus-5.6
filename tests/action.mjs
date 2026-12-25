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
  // patrullas a la vez en catorce segundos, sin que lo detengan ni lo hieran antes de contarlas
  out.fleet = [1, 5].map((n) => { start(-193, 18); let most = 0; const cuff = g.foes.onArrest; g.foes.onArrest = () => {}; g.player.safe = 1e9; for (let t = 0; t < 14; t += 0.5) { hot(n); g.simulate(0.5); most = Math.max(most, g.traffic.cars.filter((c) => c.siren).length); } g.foes.onArrest = cuff; g.player.safe = 0; return most; });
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
  out.shots = []; for (const w of ["pistola", "subfusil", "escopeta", "fusil", "lanzacohetes"]) out.shots.push(await listen(w, 1.2, (s, t) => t > 0.08 && t < 0.12 && s.shot(w)));
  out.skid = [await listen("agarre", 0.5, (s) => s.drive("berlina", 0.4, 18, 0, 0, false, 0.05)), await listen("derrape", 0.5, (s) => s.drive("berlina", 0.4, 18, 0, 8, false, 0.05))].map((r) => r.mark);
  // empieza con las manos vacías; compra si le llega, y conserva lo comprado al caer
  g.police.active = false; g.begin({ x: -193, z: 18 }, true); g.running = false; g.simulate(1);
  const shop = out.shop = { empty: g.combat.owned.filter(Boolean).length === 1 && g.loot.money === 0, sites: g.dealers.list.length };
  shop.ground = g.dealers.list.every((d) => terrain.surface(d.x, d.z) === 12 && streets.inside(d.x, d.z) && Math.abs(terrain.height(d.at.x, d.at.z) - d.y) < 0.6 && streets.nearest(d.x, d.z, 90)?.d < 70);
  shop.reach = g.dealers.list.every((d) => { g.player.place(d.at.x, d.at.z, 0, g.world); return g.dealers.near(g.player.x, g.player.z) === d; });
  const press = (code) => { g.input.taps.add(code); tick(1 / 60); };
  g.running = true; press("KeyE"); shop.open = g.shop.open; const wait = g.traffic.timer; press("Enter"); shop.poor = g.combat.owned.filter(Boolean).length === 1;
  g.loot.money = 1000; press("Enter"); shop.bought = g.combat.owned[W.indexOf("bate")] && g.loot.money === 920; press("Enter"); shop.once = g.loot.money === 920; shop.still = g.traffic.timer === wait;
  while (g.shop.root.querySelector(".on use").getAttribute("href") !== "#w-granada") press("KeyS"); press("Enter"); press("Enter"); shop.units = g.combat.mags[W.indexOf("granada")]; press("KeyE"); shop.shut = !g.shop.open; g.running = false;
  g.begin({ x: -193, z: 18 }); shop.kept = g.combat.owned[W.indexOf("bate")] && g.loot.money === 620;
  // locales con interior: se entra andando, se pide, la comida sube los topes un rato y con la policía detrás no atienden
  g.police.active = true; const V = g.interiors.rooms.map((r) => r.v), on = (v, x, z) => { const M = g.interiors.rooms[V.indexOf(v)].group.matrix.elements; return { x: M[0] * x + M[8] * z + M[12], z: M[2] * x + M[10] * z + M[14] }; };
  const walk = (v, ...to) => { for (const q of to) { const t = on(v, ...q); for (let i = 0; i < 80; i++) { const dx = t.x - g.player.x, dz = t.z - g.player.z; if (Math.hypot(dx, dz) < 0.3) break; g.yaw = Math.atan2(-dx, -dz); g.input.down.add("KeyW"); g.simulate(0.1); } g.input.down.clear(); } };
  const doors = { pepepizza: [[-4, 3.8], [1.2, 3.8], [6, 3.8]], pacoburger: [[6.5, -4], [6.5, 1.2], [6.6, 6]], mercao: [[-4, 7.3], [1.2, 7.3], [1.9, 11.3]] };
  out.venues = V.map((v) => {
    const [outside, enter, mid] = doors[v.id], s = on(v, ...outside), r = { id: v.id };
    g.begin({ ...s, a: 0 }); g.running = false; g.traffic.people.length = g.traffic.cars.length = 0; walk(v, enter); r.in = g.indoors?.id; walk(v, mid, v.order); r.floor = Math.abs(g.player.y - v.level) < 0.02;
    g.combat.owned.fill(true); g.combat.index = W.indexOf("pistola"); g.combat.mags[g.combat.index] = 9; g.input.down.add("Mouse0"); g.simulate(0.5); g.input.down.clear(); r.quiet = g.combat.mags[g.combat.index] === 9; g.combat.index = 0;
    g.police.heat = 0; g.running = true; g.loot.money = 0; g.player.hp = 40; press("KeyE"); press("Enter"); r.poor = g.player.hp < 45 && g.shop.open; g.loot.money = 20; press("Enter"); r.paid = 20 - g.loot.money; r.max = g.player.maxHp; r.hp = g.player.hp; r.stamina = g.player.stamina; r.eating = g.meal.eating && !g.shop.open; r.hud = !document.getElementById("fed").hidden;
    press("KeyE"); press("ArrowUp"); press("Enter"); r.drink = g.player.maxStamina; g.running = false; g.player.fed.hpFor = g.player.fed.staminaFor = 0.1; g.simulate(8); r.after = [g.player.hp, g.player.stamina, g.player.maxHp];
    // la barra y los muebles paran el paso
    walk(v, v.clerk); r.barred = Math.hypot(g.player.x - on(v, ...v.clerk).x, g.player.z - on(v, ...v.clerk).z) > 1.2;
    walk(v, v.order); g.police.heat = 28; g.running = true; press("KeyE"); r.refused = !g.shop.open; g.running = false;
    // un agente que lo ha visto entrar, entra detrás
    walk(v, mid); g.police.send = () => {}; g.foes.onArrest = () => { r.caught = true; }; const cop = g.traffic.spawn({ ...s, y: terrain.height(s.x, s.z), a: 0, e: near.e, dir: 1, side: 1, s: near.s, look: window.copLook(5), v: 0 }); cop.foe = g.foes.make(true, "porra"); g.player.safe = 1e9;
    for (let i = 0; i < 24 && !r.near; i++) { g.police.heat = 28; g.simulate(0.5); r.near = Math.hypot(cop.x - g.player.x, cop.z - g.player.z) < 1.8; }
    delete g.police.send; g.player.safe = 0; g.foes.onArrest = (by) => g.taken(by); g.police.reset(); g.traffic.people.length = 0; g.running = true; tick(1 / 60); g.running = false; g.sound.chase(false, false, 9); walk(v, enter, outside); r.out = g.indoors === null; return r;
  });
  out.brands = g.world.info.signs.filter((s) => /telepizza|burger king|mercadona/i.test(s.n)).length + g.world.info.words.filter((s) => /mercadona/i.test(s.t)).length; g.combat.disarm(); g.loot.money = 0; g.police.active = false;
  // GPS: se marca pulsando en el mapa, la ruta va por calles sin ir en contra, se rehace al salirse y termina al llegar
  const gps = out.gps = {}, G = g.gps, me = { x: -150, z: -700, heading: 0 }, wrong = (r) => { let bad = 0; for (let i = 1; i < r.cum.length; i++) { const x = (r.p[2 * i] + r.p[2 * i - 2]) / 2, z = (r.p[2 * i + 1] + r.p[2 * i - 1]) / 2, a = Math.atan2(r.p[2 * i - 2] - r.p[2 * i], r.p[2 * i - 1] - r.p[2 * i + 1]); if (!streets.near(x, z, 45).some((e) => { for (let k = 1; k < e.cum.length; k++) { const ax = e.p[2 * k - 2], az = e.p[2 * k - 1], dx = e.p[2 * k] - ax, dz = e.p[2 * k + 1] - az, l = Math.hypot(dx, dz) || 1, t = ((x - ax) * dx + (z - az) * dz) / l; if (t > -0.1 && t < l + 0.1 && Math.abs((x - ax) * dz - (z - az) * dx) / l < 0.1 && Math.abs(Math.cos(a - Math.atan2(-dx, -dz))) > 0.99 && (!e.o || Math.cos(a - Math.atan2(-dx, -dz)) > 0)) return true; } return false; })) bad++; } return bad; };
  gps.tried = gps.found = gps.bad = gps.long = 0; const spots = streets.edges.filter((e) => e.len > 40 && !/motorway|trunk/.test(e.c) && streets.inside(streets.at(e, 20).x, streets.at(e, 20).z)); const t1 = performance.now();
  for (let i = 0; i < 60; i++) { const a = streets.at(spots[(i * 37) % spots.length], 20), b = streets.at(spots[(i * 101 + 13) % spots.length], 20); gps.tried++; if (!G.set(b.x, b.z, { x: a.x, z: a.z, heading: a.a }, true)) continue; gps.found++; gps.bad += wrong(G.route) ? 1 : 0; const n = G.route.p.length; if (Math.hypot(G.route.p[n - 2] - b.x, G.route.p[n - 1] - b.z) > 1) gps.long++; }
  gps.ms = (performance.now() - t1) / 60; gps.outside = G.set(5000, 5000, me, true); G.set(390, -20, me, false); const first = G.route; for (let i = 0; i < 20; i++) G.update(0.1, me, false); gps.kept = G.route === first; const off = streets.at(spots[(5 * 101 + 13) % spots.length], 20); for (let i = 0; i < 20; i++) G.update(0.1, { ...off, heading: 0 }, false); gps.again = G.route !== first && Math.hypot(G.route.p[0] - off.x, G.route.p[1] - off.z) < 15; gps.shown = !document.getElementById("gps").hidden;
  let rang = 0; const bell = G.onArrive; G.onArrive = () => rang++; const q = G.route, end = { x: q.p[q.p.length - 2], z: q.p[q.p.length - 1], heading: 0 }; for (let s = 0; s < q.len && G.target; s += 5) { let i = 1; while (i < q.cum.length - 1 && q.cum[i] < s) i++; const k = (s - q.cum[i - 1]) / (q.cum[i] - q.cum[i - 1] || 1); G.update(0.1, { x: q.p[2 * i - 2] + (q.p[2 * i] - q.p[2 * i - 2]) * k, z: q.p[2 * i - 1] + (q.p[2 * i + 1] - q.p[2 * i - 1]) * k, heading: 0 }, false); } G.update(0.1, end, false); G.onArrive = bell; gps.arrived = rang === 1 && !G.target && document.getElementById("gps").hidden;
  document.getElementById("pause").hidden = false; g.map.zoom = 1; g.map.open(-150, -700, 0, g.pins); const big = document.getElementById("map"), click = (dx, dz, button = 0) => { for (const type of ["pointerdown", "pointerup"]) big.dispatchEvent(new PointerEvent(type, { clientX: big.clientWidth / 2 + dx, clientY: big.clientHeight / 2 + dz, button, pointerId: 1 })); }; big.setPointerCapture = () => {};
  click(60, 80); gps.click = G.target && Math.hypot(G.target.x + 90, G.target.z + 620) < 2; click(62, 80); gps.unclick = !G.target; click(60, 80); click(0, 0, 2); gps.right = !G.target; document.getElementById("pause").hidden = true;
  // dinero: robar por la espalda, no de frente ni corriendo, y lo que sueltan los muertos
  const alone = () => { start(-410, 190); g.traffic.populate = () => {}; g.traffic.people.length = g.traffic.cars.length = g.traffic.drivers.length = 0; g.player.place(-410, 190, 0, g.world); g.loot.money = 0; };
  const rob = (a) => { alone(); const p = body(window.randomLook(3), -1.2, a); g.input.down.add("KeyE"); g.simulate(1.3); g.input.down.clear(); return { p, got: g.loot.money }; };
  const back2 = rob(0); out.lift = { back: back2.got, front: rob(Math.PI).got }; alone(); back2.p.x = -410; back2.p.z = 188.8; back2.p.foe = undefined; back2.p.fear = 0; g.traffic.people.push(back2.p); g.input.down.add("KeyE"); g.simulate(1.3); g.input.down.clear(); out.lift.twice = g.loot.money;
  alone(); const rich = body(window.randomLook(4), -4); g.traffic.wound(rich, 999, 0, 0); g.simulate(1); out.wads = g.loot.wads.length; for (const w of [...g.loot.wads]) { g.player.place(w.x, w.z, 0, g.world); g.simulate(0.2); } out.cash = g.loot.money;
  // blindado: delante no se abre; detrás, sí, y suelta el dinero y a los vigilantes
  const armoured = (behind, id = "granada") => {
    alone(); const near2 = streets.nearest(-410, 178, 200), v = g.traffic.rouse({ id: 1e6, kind: "blindado", paint: 0, x: -410, z: 178, a: 0 }); g.traffic.woken.delete(1e6); v.driver = window.guardLook(1); v.mate = window.guardLook(2); v.parked = false; g.traffic.drivers.push({ car: v, e: near2.e, dir: 1, s: near2.s, stuck: 0, fear: 0, route: Math.random }); g.traffic.drive = () => {};
    g.player.place(-398, 184, 0, g.world); if (id === "fusil") for (let i = 0; i < 30; i++) g.combat.wound({ t: 1, what: "vehículo", car: v }, 36, { x: 0, y: 0, z: -1 }, 1, { x: -410, y: v.y + 1, z: 181 }); else g.combat.explode(-410, v.y + 0.3, behind ? 182.2 : 173.5);
    const r = { open: v.open, wads: g.loot.wads.length, sum: g.loot.wads.reduce((a, w) => a + w.amount, 0), wreck: v.wreck }; g.simulate(0.5); r.guards = g.traffic.people.filter((p) => p.foe?.guard).length; delete g.traffic.drive; return r; };
  out.van = { front: armoured(false), rear: armoured(true), shot: armoured(true, "fusil") };
  delete g.traffic.populate; let seen = 0; start(-193, 18); for (; seen < 240 && !g.traffic.cars.some((c) => c.kind === "blindado"); seen += 2) g.simulate(2); out.van.seen = seen;
  // estamina: se agota corriendo, obliga a ir al paso y se recupera
  alone(); g.input.down.add("KeyW"); g.input.down.add("ShiftLeft"); g.yaw = Math.PI / 2; const st = out.breath = { full: g.player.stamina }; for (let i = 0; i < 40 && !g.player.winded; i++) { g.simulate(0.5); if (i === 6) st.run = g.player.speed; g.player.x = -410; } g.simulate(0.4); st.tired = g.player.speed; g.input.down.clear(); g.simulate(3); st.back = g.player.stamina; st.ok = !g.player.winded; g.running = true; tick(1 / 60); g.running = false; st.bar = document.querySelector("#stamina i").style.transform;
  delete g.traffic.populate; g.police.active = true;
  // cerraduras: sin ganzúa rompe la ventanilla, salta la alarma y hace el puente; con ella, entra sin ruido
  const Car = g.traffic.rouse({ id: 1e6 + 1, kind: "berlina", paint: 0, x: -410, z: 170, a: 0 }).constructor;
  const put = (kind, x, z, a = 0, paint = 0) => { const v = new Car(kind, paint, x, z, a).shut(); v.settle(g.world, 0); g.traffic.cars.push(v); return v; };
  const steal = (pick, kind = "berlina") => {
    alone(); g.police.reset(); g.police.active = true; g.locks.pick = pick; const v = put(kind, -410, 188); g.player.place(-411.6, 188, 0, g.world); g.player.safe = 1e9;
    g.useDoor(); const r = { straight: g.car === v }; g.simulate(pick ? 1.9 : 0.8); Object.assign(r, { in: g.car === v, keys: v.keys, broken: v.broken, alarm: v.alarm > 0, stars: g.police.stars });
    g.input.down.add("KeyW"); g.simulate(0.8); r.still = v.speed; g.simulate(3.5); r.go = v.speed; r.quiet = v.alarm <= 0; g.input.down.clear(); g.police.active = false; g.police.reset(); return r;
  };
  out.break = { smash: steal(false), pick: steal(true), bike: steal(false, "moto") };
  const boots = (pick) => { let got = 0, open = 0; for (let i = 0; i < 30; i++) { alone(); g.locks.pick = pick; const v = put("utilitario", -410, 186, 0, 9); g.player.place(-410, 188.6, 0, g.world); g.simulate(0.1); g.input.down.add("KeyE"); g.simulate(2.6); g.input.down.clear(); open += v.boot; got += g.loot.money > 0; } return { open, got }; };
  out.boots = { with: boots(true), without: boots(false) }; g.locks.pick = false;
  // choques: despacio no pasa nada; deprisa duele, y muy deprisa sale despedido
  const slam = (kind, v0) => { alone(); const o = put("camion", -410, 172, Math.PI / 2), v = put(kind, -410, 180); o.spec.mass; v.keys = true; v.locked = false; g.board(v); g.player.safe = 0; v.vf = v0; const z = g.player.z; let far = 0; for (let i = 0; i < 90; i++) { g.simulate(1 / 60); far = Math.max(far, z - g.player.z); } return { out: !g.car, lost: 100 - g.player.hp, dead: g.player.dead > 0, far, glass: v.broken }; };
  const many = (kind, v0) => Array.from({ length: 12 }, () => slam(kind, v0)); out.slam = { slow: slam("berlina", 6), mid: slam("berlina", 20), fast: many("berlina", 44), bike: slam("moto", 17), mad: slam("moto", 55) };
  // si se aleja mucho, salen patrullas de calles cercanas; librarse cuesta más
  delete g.traffic.populate; start(-193, 18); g.police.active = true; hot(3); g.simulate(8); g.player.place(-60, -340, 0, g.world); g.player.safe = 1e9; g.police.known = g.police.hunt = { x: -60, z: -340 }; g.police.hidden = 0;
  let near4 = 0; for (; near4 < 20 && !g.traffic.drivers.some((d) => d.cop && Math.hypot(d.car.x - g.player.x, d.car.z - g.player.z) < 100); near4 += 0.5) { hot(3); g.simulate(0.5); } out.fresh = near4;
  // control de carretera
  const avenue = streets.edges.filter((e) => /primary|secondary|tertiary/.test(e.c) && e.w > 7.5 && e.len > 60); let shut = 0, tried = 0;
  for (const e of avenue.slice(0, 60)) { const p = streets.at(e, 2); if (!streets.inside(p.x, p.z)) continue; tried++; g.traffic.reset(); g.player.place(p.x, p.z, p.a, g.world); if (g.police.barrier(3, { x: p.x, z: p.z, heading: p.a }, { x: -Math.sin(p.a), z: -Math.cos(p.a) })) { shut++; if (g.police.agents().length < 2) shut = -99; } } out.barrier = { shut, tried };
  // música: empieza con la búsqueda, y el empalme del bucle no se oye
  g.sound.start(); for (let i = 0; i < 100 && !g.sound.theme; i++) await new Promise((r) => setTimeout(r, 50));
  const song = g.sound.theme; start(-193, 18); const m = out.music = { before: !!g.sound.tune }; hot(2); g.running = true; tick(1 / 60); m.on = g.sound.tune?.level; m.loop = g.sound.tune?.s.loop;
  if (song) { const { loopStart: a, loopEnd: b } = g.sound.tune.s, d = song.getChannelData(0), R = song.sampleRate, i = Math.round(a * R), j = Math.round(b * R), n = Math.round(R * 0.4); let ab = 0, aa = 0, bb = 0; for (let k = 0; k < n; k++) { ab += d[i + k] * d[j + k]; aa += d[i + k] ** 2; bb += d[j + k] ** 2; } m.seam = ab / Math.sqrt(aa * bb); m.jump = Math.abs(d[i] - d[j]); m.length = b - a; }
  g.police.reset(); tick(1 / 60); m.off = g.sound.tune.level === 0; g.running = false; g.sound.chase(false, false, 9); m.gone = !g.sound.tune;
  out.alarms = [await listen("ulula", 0.8, (s) => s.alarm([{ x: 0, z: -3 }])), await listen("bocina", 0.8, (s) => s.alarm([undefined, { x: 0, z: -3 }]))];
  g.police.active = true;
  // coste con cinco estrellas
  start(-60, -340); const t0 = performance.now(); for (let i = 0; i < 30; i++) { hot(5); g.player.hp = 100; g.simulate(0.5); } out.msPerStep = (performance.now() - t0) / 900;
  return out;
});
console.log(JSON.stringify(result, null, 1), errors);
const { levels, back } = result;
const checks = {
  "sin errores": !errors.length,
  "de una a cinco estrellas": levels.every((l, i) => l.stars === i + 1) && result.crimes.at(-1) === 5 && result.crimes.every((s, i, a) => !i || s >= a[i - 1]),
  "la policía llega y ataca": levels.every((l) => l.cars && l.agents && (l.hurt || l.held)) && levels.slice(3).every((l) => l.hurt), "más estrellas, más patrullas": result.fleet[1] > result.fleet[0],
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
  "empieza sin armas ni dinero": result.shop.empty, "autocaravanas en descampados con acceso": result.shop.sites >= 5 && result.shop.ground && result.shop.reach,
  "se entra en PepePizza, PacoBurger y Mercao": result.venues.every((v) => v.in === v.id && v.floor && v.barred && v.out), "dentro no se disparan armas": result.venues.every((v) => v.quiet),
  "la comida cuesta y sube salud y estamina": result.venues.every((v) => v.poor && v.eating && v.hud && v.drink === 150) && result.venues[0].paid === 9 && result.venues[0].max === 150 && result.venues[0].hp === 150 && result.venues[1].paid === 7 && result.venues[1].max === 130 && result.venues[1].stamina >= 130 && result.venues[2].paid === 4 && result.venues[2].max === 120, "el efecto se pasa": result.venues.every((v) => v.after.every((n) => n === 100)),
  "no atienden con la policía detrás, y los agentes entran": result.venues.every((v) => v.refused && v.near), "sin marcas originales en los locales": result.brands === 0,
  "GPS: rutas sin ir en contra": result.gps.found === result.gps.tried && result.gps.bad === 0 && result.gps.long === 0 && !result.gps.outside, "GPS: se rehace y termina al llegar": result.gps.kept && result.gps.again && result.gps.shown && result.gps.arrived, "GPS: se marca y se quita en el mapa": result.gps.click && result.gps.unclick && result.gps.right,
  "comprar armas": result.shop.open && result.shop.poor && result.shop.bought && result.shop.once && result.shop.still && result.shop.units === 2 && result.shop.shut && result.shop.kept,
  "robar por la espalda": result.lift.back >= 15 && result.lift.front === 0 && result.lift.twice === 0, "los muertos sueltan dinero": result.wads > 0 && result.cash >= 15,
  "blindado: solo cede por detrás": !result.van.front.open && !result.van.shot.open && result.van.rear.open && result.van.rear.wads > 5 && result.van.rear.sum >= 2400 && result.van.rear.guards === 2, "circulan blindados": result.van.seen < 240,
  "estamina": result.breath.full === 100 && result.breath.run > 5.5 && result.breath.tired < 3.2 && result.breath.back > 35 && result.breath.ok && /scaleX\(0\.\d/.test(result.breath.bar),
  "roba coches rompiendo la ventanilla": !result.break.smash.straight && result.break.smash.in && !result.break.smash.keys && result.break.smash.broken === 1 && result.break.smash.alarm && result.break.smash.stars >= 1 && result.break.smash.still < 0.3 && result.break.smash.go > 3 && result.break.smash.quiet,
  "con ganzúa, sin romper ni ruido": result.break.pick.in && !result.break.pick.broken && !result.break.pick.alarm && !result.break.pick.stars && result.break.pick.go > 3, "a las motos se les hace el puente": result.break.bike.straight && !result.break.bike.keys && !result.break.bike.broken && result.break.bike.go > 3,
  "maleteros con ganzúa": result.boots.with.open === 30 && result.boots.with.got > 8 && result.boots.with.got < 30 && result.boots.without.open === 0,
  "los choques hacen daño": !result.slam.slow.lost && !result.slam.slow.out && result.slam.mid.lost > 5, "sale despedido a gran velocidad": result.slam.fast.some((s) => s.out && s.far > 6 && s.glass & 2 && s.lost > 50) && result.slam.bike.out && result.slam.bike.lost > 15 && result.slam.mad.dead,
  "patrullas nuevas si se aleja": result.fresh < 12, "controles en la calle": result.barrier.shut > 5,
  "música en la persecución": !result.music.before && result.music.on > 0 && result.music.loop && result.music.off && result.music.gone, "bucle sin empalme": result.music.seam > 0.95 && result.music.jump < 0.05,
  "alarmas distintas": result.alarms.every((a) => a.peak > 0.03 && a.peak < 0.6) && result.alarms[0].mark !== result.alarms[1].mark,
  "simulación ligera": result.msPerStep < 4,
};
for (const [name, ok] of Object.entries(checks)) console.log(ok ? "  ok  " : " FALLA", name);
await browser.close();
await server.close();
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
