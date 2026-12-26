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
const slides = [];
page.on("response", (r) => { const m = r.url().match(/intro\/(\d+)\.webp/); if (m) slides.push([Number(m[1]), r.status()]); });
// la hora de comienzo la apunta la página: desde aquí llegaría tarde con el equipo cargado
await page.addInitScript(() => new MutationObserver((_, o) => { if (document.querySelector("#intro.on")) { window.introAt = Date.now(); o.disconnect(); } }).observe(document, { subtree: true, childList: true, attributes: true }));
await page.goto(server.resolvedUrls.local[0]);
await page.waitForSelector("#intro.on");
const intro = await page.evaluate(() => window.introAt);
await page.waitForFunction(() => document.querySelector("#begin:not(:disabled)"), null, { timeout: 60000 });

const result = await page.evaluate(() => {
  const g = window.game, out = {}, key = (c, d) => dispatchEvent(new KeyboardEvent(d ? "keydown" : "keyup", { code: c }));
  const { streets, terrain, walls } = g.world;
  const start = (x, z) => { g.begin({ x, z }); g.running = false; };
  g.pause(); g.police.active = false; // la policía tiene su propia prueba
  // a pie: avanza y nunca atraviesa muros
  start(-193, 18);
  let { x, z } = g.player;
  key("KeyW", 1); g.simulate(3); key("KeyW", 0);
  out.walked = Math.hypot(g.player.x - x, g.player.z - z);
  let crossed = 0;
  key("ShiftLeft", 1); key("KeyW", 1);
  for (let i = 0; i < 400; i++) {
    g.yaw = i * 2.4; g.idle = 0; const a = { x: g.player.x, z: g.player.z };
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
  g.useDoor(); g.simulate(4); out.entered = g.car === car && car.keys;
  g.player.safe = 1e9; // los choques que siguen miden otra cosa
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
  // bicicleta: tranquila, a tope, sin daños al chocar
  const ride = (kind, keys, seconds, speed) => {
    const v = g.traffic.cars.find((c) => c.kind === kind && !c.driver);
    if (!v) return null;
    const e = streets.edges.filter((e) => e.c === "tertiary" && e.len > 110 && streets.inside(streets.at(e, e.len / 2).x, streets.at(e, e.len / 2).z))[2], p = streets.at(e, 5);
    v.x = p.x; v.z = p.z; v.heading = p.a; v.vf = speed || 0; v.vl = 0;
    keys.forEach((k) => key(k, 1)); let top = 0;
    for (let t = 0; t < seconds; t += 1 / 60) { v.step(1 / 60, { gas: keys.includes("ShiftLeft") ? 1 : 0.65, steer: 0, brake: false }, g.world); top = Math.max(top, v.vf); }
    keys.forEach((k) => key(k, 0));
    return top;
  };
  for (let i = 0, spots = [[-193, 18], [60, 140], [240, 320], [-401, -956], [-300, -400]]; i < spots.length && !g.traffic.cars.some((c) => c.kind === "bicicleta"); i++) { start(...spots[i]); g.simulate(1); }
  out.bikes = g.traffic.cars.filter((c) => c.kind === "bicicleta").length;
  out.easy = ride("bicicleta", [], 8); out.hard = ride("bicicleta", ["ShiftLeft"], 8);
  // golpes por cada lado: abolladura donde toca, humo y pérdida de velocidad punta
  const probe = g.traffic.cars.find((c) => c.kind === "berlina" && !c.driver) ?? car;
  probe.damage = 0; probe.dents.fill(0);
  const blow = (nx, nz, vf, vl) => { probe.vf = vf; probe.vl = vl; probe.bounce(nx, nz, 0, 0.2); };
  blow(-probe.fx, -probe.fz, 16, 0); blow(probe.fx, probe.fz, -9, 0);
  blow(-probe.fz * -1, probe.fx * -1, 0, 12); blow(-probe.fz, probe.fx, 0, -12);
  out.dents = [...probe.dents];
  probe.damage = 0.9; probe.vf = probe.vl = 0; g.simulate(1); out.puffs = g.smoke.puffs.length;
  // cruces a dos niveles: se pasa por encima y por debajo sin saltar de nivel ni chocar
  out.levels = g.world.info.decks.filter((d) => !d.foot).map((d) => {
    const i = d.o[0] >> 1, m = (d.o[0] + d.o[1]) >> 1, at = (k) => [d.p[2 * k], d.p[2 * k + 1]];
    const [ax, az] = at(0), a = Math.atan2(-(at(1)[0] - ax), -(at(1)[1] - az));
    g.player.place(ax, az, a, g.world);
    // a pie, siguiendo el eje del tablero por arriba
    let high = 0, y = g.player.y;
    for (let k = 1; k < d.y.length; k++) {
      const [x, z] = at(k), l = Math.hypot(x - g.player.x, z - g.player.z) || 1, dir = [(x - g.player.x) / l, (z - g.player.z) / l];
      for (let n = 0; n < 200 && Math.hypot(x - g.player.x, z - g.player.z) > 0.4; n++) g.player.step(1 / 60, dir[0], dir[1], true, false, g.world);
      if (Math.abs(g.player.y - d.y[k]) < 0.6) high++;
    }
    // las vías inferiores marcadas, por debajo
    const [mx, mz] = at(m), low = terrain.bare(mx, mz);
    return { over: high / (d.y.length - 1), gap: d.y[m] - low, surfaceBelow: terrain.height(mx, mz, low), low };
  });
  // pasarela del metro: entrar por un extremo, cruzar la autovía y bajar por el otro, por rampas y por escaleras; y pasar por debajo
  const foot = g.world.info.decks.filter((d) => d.foot), points = (d) => d.y.map((_, i) => [d.p[2 * i], d.p[2 * i + 1]]);
  const [span, southRamp, northRamp, southSteps, northSteps] = foot.map(points);
  const beyond = ([[ax, az], [bx, bz]]) => { const l = Math.hypot(ax - bx, az - bz); return [ax + (ax - bx) / l * 3, az + (az - bz) / l * 3]; };
  const walk = (path) => {
    const pl = g.player; pl.place(...path[0], 0, g.world); let top = pl.y - terrain.bare(pl.x, pl.z), reached = 0;
    for (const [x, z] of path.slice(1)) {
      let n = 0;
      for (; n < 200 && Math.hypot(x - pl.x, z - pl.z) > 0.5; n++) { const l = Math.hypot(x - pl.x, z - pl.z); pl.step(1 / 60, (x - pl.x) / l, (z - pl.z) / l, false, false, g.world); }
      if (n < 200) reached++;
      top = Math.max(top, pl.y - terrain.bare(pl.x, pl.z));
    }
    return { reached: reached / (path.length - 1), top, end: Math.abs(pl.y - terrain.height(pl.x, pl.z)) };
  };
  out.footbridge = [[southRamp, northRamp], [southSteps, northSteps]].map(([a, b]) => { const up = [...a].reverse(), full = [...up, ...span, ...b]; return walk([beyond(up), ...full, beyond([...full].reverse())]); });
  out.underpass = [0.35, 0.6, 0.8].map((s) => {
    const [a, b] = [span[0], span.at(-1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, m = [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s];
    return walk(Array.from({ length: 13 }, (_, i) => [m[0] + nx * (i - 6), m[1] + nz * (i - 6)]));
  });
  out.tunnel = streets.edges.filter((e) => e.u).map((e) => {
    const p = streets.at(e, 0), q = streets.at(e, e.len), l = e.len, pl = g.player;
    const ux = (q.x - p.x) / l, uz = (q.z - p.z) / l;
    pl.place(p.x - ux * 6, p.z - uz * 6, 0, g.world);
    for (let n = 0; n < 900 && (pl.x - p.x) * ux + (pl.z - p.z) * uz < l + 5; n++) pl.step(1 / 60, ux, uz, true, false, g.world);
    return { passed: (pl.x - p.x) * ux + (pl.z - p.z) * uz >= l + 4.9, level: Math.abs(pl.y - terrain.bare(pl.x, pl.z)) };
  });
  // vallas: a la carrera y de frente, ninguna se atraviesa; y las zonas de paso quedan accesibles
  out.fences = 0; out.leaks = 0;
  g.world.info.fences.forEach(([kind, p], i) => {
    if (i % 9 || [13, 15, 16].includes(kind)) return; // las puertas de parcela, de pista y de recinto se abren
    const dx = p[2] - p[0], dz = p[3] - p[1], l = Math.hypot(dx, dz);
    if (l < 25) return;
    const mx = (p[0] + p[2]) / 20, mz = (p[1] + p[3]) / 20, nx = -dz / l, nz = dx / l;
    g.player.place(mx + nx, mz + nz, 0, g.world);
    if ((g.player.x - mx) * nx + (g.player.z - mz) * nz < 0.2) return;
    for (let n = 0; n < 40; n++) g.player.step(1 / 60, -nx, -nz, true, false, g.world);
    out.fences++;
    if ((g.player.x - mx) * nx + (g.player.z - mz) * nz < 0 && Math.abs((g.player.x - mx) * dx + (g.player.z - mz) * dz) / l < l / 20) out.leaks++;
  });
  // día y noche: las luces solo se ven a oscuras, y un minuto real es una hora de juego
  const lit = (h) => { g.light.set(h); g.world.draw(g.camera.position); let n = 0; g.world.group.traverse((o) => { if (o.userData.night && o.visible) n++; }); return n; };
  g.camera.position.set(-60, 60, -340);
  out.lights = { noon: lit(13), night: lit(0) };
  g.light.set(23.5); g.light.advance(60); out.clock = g.light.clock; g.light.set(10);
  // descampados: hierba baja y ninguna malla ni muro con hierba seca a los dos lados
  g.camera.position.set(-840, 40, 1560); g.world.draw(g.camera.position); out.scrub = g.world.scrub.mesh.count;
  out.wildFence = 0;
  // las rejas de colegios, deporte y parques sí lindan con descampados; mallas, muretes y tapias no pintan nada en ellos
  for (const [kind, p] of g.world.info.fences) if ([0, 2, 4].includes(kind)) for (let k = 0; k + 3 < p.length; k += 2) {
    const dx = (p[k + 2] - p[k]) / 10, dz = (p[k + 3] - p[k + 1]) / 10, l = Math.hypot(dx, dz) || 1, x = (p[k] + p[k + 2]) / 20, z = (p[k + 1] + p[k + 3]) / 20;
    if ([1.5, 4, -1.5, -4].every((o) => g.world.terrain.surface(x - dz / l * o, z + dx / l * o) === 12)) out.wildFence += l;
  }
  // límites: golf y Hielotrón dentro, universidad fuera, contorno sin esquinas y calles cortadas con valla en vez de a cuchillo
  const st = g.world.streets, P = st.poly, turn = (i) => { const [a, b, c] = [P[(i + P.length - 1) % P.length], P[i], P[(i + 1) % P.length]], d = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]); return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); };
  out.rim = { golf: st.inside(1200, -1540) && st.zone(1200, -1540), ice: st.inside(-795, -1060) && st.zone(-795, -1060), upo: st.inside(-600, -1700), sharp: Math.max(...P.map((_, i) => turn(i))), shut: g.world.info.extras.filter((p) => p[0] === "cortada").length, flags: g.world.info.extras.filter((p) => p[0] === "bandera").length, open: st.edges.filter((e) => !e.x && /residential|tertiary|secondary/.test(e.c) && !/Autov/.test(e.n) && st.inside(e.p[0], e.p[1]) !== st.inside(e.p[e.p.length - 2], e.p[e.p.length - 1])).length };
  // en mitad del golf no hay ninguna calle cerca: se puede empezar allí y la policía no rompe nada
  g.begin({ x: 1240, z: -1530, a: 0 }, true); g.police.heat = 408; g.simulate(4); g.police.heat = 0; g.begin({ x: 1240, z: -1530 }, true);
  // aparcamientos: llenos; al acercarse, los coches son de verdad y se conducen; al alejarse, vuelven a su plaza
  const lot = g.traffic.parked, crowd = (s) => lot.near(s.x, s.z, 12).length, home = lot.near(-330, -410, 25).sort((a, b) => crowd(b) - crowd(a))[0];
  out.parkedCars = lot.count;
  start(home.x, home.z); g.player.place(home.x + Math.cos(home.a) * 1.25, home.z - Math.sin(home.a) * 1.25, 0, g.world); g.simulate(0.5);
  const by = lot.near(g.player.x, g.player.z, 14);
  out.woken = by.length; out.dormant = by.filter((s) => !lot.taken.has(s.id)).length;
  out.inPlace = Math.max(...g.traffic.cars.filter((c) => lot.near(c.x, c.z, 0.2).length).map((c) => c.speed));
  g.player.place(home.x + 120, home.z - 160, 0, g.world); g.simulate(1);
  out.asleep = !lot.taken.has(home.id);
  // cada tipo de vehículo se coge, acelera, gira, frena y se deja sin quedar dentro de él
  out.fleet = {};
  const Any = g.traffic.cars[0].constructor, free = g.traffic.constructor.prototype.update;
  for (const kind of window.VEHICLES) {
    start(-410, 175); g.traffic.update = () => {}; g.traffic.cars.length = g.traffic.people.length = 0;
    const v = new Any(kind, 1, -410, 175, Math.PI / 2); v.settle(g.world, 0); g.traffic.cars.push(v);
    g.player.place(v.x, v.z - v.spec.width / 2 - 0.6, 0, g.world); g.simulate(0.2); g.useDoor(); g.player.safe = 1e9;
    const r = out.fleet[kind] = { in: g.car === v, top: 0 }, h = v.heading, limit = v.spec.top;
    key("KeyW", 1); for (let i = 0; i < 40; i++) { g.simulate(0.05); r.top = Math.max(r.top, v.speed); }
    key("KeyA", 1); g.simulate(0.6); key("KeyA", 0); key("KeyW", 0); r.turn = Math.abs(v.heading - h);
    key("KeyS", 1); for (let i = 0; i < 180 && v.speed > 0.6 && v.vf > 0; i++) g.simulate(0.01); key("KeyS", 0); v.fwd = 0; r.stop = v.speed;
    g.simulate(0.3); g.useDoor(); g.simulate(0.2);
    const dx = g.player.x - v.x, dz = g.player.z - v.z;
    r.out = !g.car && Math.abs(dx * v.fz - dz * v.fx) > v.spec.width / 2; r.limit = limit;
    g.vehicles.draw(g.traffic.cars, g.humans, g.camera.position);
  }
  {
  delete g.traffic.update; g.traffic.populate = () => {};
  // armas: cada una hace su daño, las balas no cruzan muros y los vehículos arden y explotan
  const c = g.combat, W = window.WEAPONS.map((w) => w.id), arm = (id) => { c.index = W.indexOf(id); c.owned.fill(true); c.mags[W.indexOf("granada")] = 99; }, hold = (b, s) => { g.input.down.add(b); g.simulate(s); g.input.down.delete(b); g.simulate(0.02); };
  const field = (id) => { start(-410, 190); g.traffic.cars.length = 0; g.traffic.people.length = 0; g.player.place(-410, 190, 0, g.world); g.yaw = 0; g.pitch = 0; arm(id); g.simulate(0.6); for (let i = 0; i < 40; i++) g.follow(0.05); };
  const person = (dx, dz) => { const x = g.player.x + dx, z = g.player.z + dz, e = streets.nearest(x, z, 200); return g.traffic.spawn({ x, z, y: terrain.height(x, z), a: 0, e: e.e, dir: 1, side: 1, s: e.s, look: window.randomLook(1), v: 0 }); };
  const make = (kind, dx, dz) => { const v = new Any(kind, 1, g.player.x + dx, g.player.z + dz, 1.2); v.settle(g.world, 0); g.traffic.cars.push(v); return v; };
  const frozen = (p, f) => { const { x, z } = p; f(() => { p.x = x; p.z = z; }); };
  out.guns = {};
  for (const id of W) {
    if (id === "electrica") continue; // no mata: la comprueba la otra prueba
    field(id);
    const near = ["punos", "bate", "porra"].includes(id), dist = near ? -1.1 : id === "granada" ? -15 : -9, p = person(0, dist);
    g.pitch = near || id === "granada" ? 0 : 0.03; for (let i = 0; i < 20; i++) g.follow(0.05);
    frozen(p, (back) => { for (let i = 0; i < 24 && !p.dead; i++) { back(); hold("Mouse0", 0.1); back(); g.simulate(0.3); } });
    out.guns[id] = p.dead > 0;
  }
  field("fusil"); const target = make("utilitario", 0, -14), beside = make("berlina", 3.5, -17), van = make("bicicleta", -20, -14); g.pitch = 0.07; for (let i = 0; i < 20; i++) g.follow(0.05);
  for (let i = 0; i < 40 && !target.burn; i++) hold("Mouse0", 0.5);
  const lit0 = target.burn > 0; g.simulate(5.5);
  out.blast = { lit: lit0, wreck: target.wreck, beside: beside.damage, far: van.hop + van.damage, scraps: g.effects.scraps.length, closed: (g.player.x = target.x + 1.5, g.player.z = target.z, g.reachable() !== target) };
  // muro de por medio: ni balas ni onda expansiva
  const wall = (() => { for (const [k, p] of g.world.info.fences) if (k === 4) for (let i = 0; i + 3 < p.length; i += 2) { const dx = (p[i + 2] - p[i]) / 10, dz = (p[i + 3] - p[i + 1]) / 10, l = Math.hypot(dx, dz); if (l > 20) return { x: (p[i] + p[i + 2]) / 20, z: (p[i + 1] + p[i + 3]) / 20, nx: -dz / l, nz: dx / l }; } })();
  const wy = terrain.height(wall.x, wall.z), ray = (y) => walls.shot(wall.x + wall.nx * 2, wy + y, wall.z + wall.nz * 2, wall.x - wall.nx * 2, wy + y, wall.z - wall.nz * 2);
  out.cover = { low: ray(1), high: ray(3.5) };
  // quien conduce: abatido, su coche se para y se le puede quitar
  field("pistola"); const cab = make("taxi", 0, -10); cab.driver = window.randomLook(2); cab.vf = 6; g.traffic.killDriver(cab, 0, 0); g.simulate(3);
  out.slumped = !!cab.corpse && !cab.driver && cab.speed < 0.1;
  g.player.place(cab.x + cab.fz * 1.5, cab.z - cab.fx * 1.5, 0, g.world); g.simulate(0.2); g.useDoor(); out.slumped &&= g.car === cab && !cab.corpse && g.traffic.people.some((p) => p.dead);
  // explota con el jugador dentro: sale despedido, se levanta y sigue
  cab.damage = 1; g.simulate(5.2); const flung = !g.car && cab.wreck && g.player.low > 0; g.simulate(3); out.flung = flung && g.player.down <= 0 && g.player.low < 0.05 && Number.isFinite(g.player.y);
  // al ajustar la resolución no queda ningún fotograma vacío
  { const order = [], { draw, resize } = g; g.draw = () => { order.push("d"); draw.call(g); }; g.resize = () => { order.push("r"); resize.call(g); }; g.frame = 40; g.adaptTimer = 9; g.tick(0.016); g.draw = draw; g.resize = resize; g.frame = 16; out.flicker = order.join(""); }
  // rueda con Tab
  g.running = true; c.index = 0; key("Tab", 1); g.tick(0.016); const opened = !document.getElementById("wheel").hidden; g.input.dx = 0; g.input.dy = 80; g.tick(0.016); key("Tab", 0); g.tick(0.016); g.running = false;
  out.wheel = opened && document.getElementById("wheel").hidden && W[c.index] === "fusil"; c.index = 0;
  }
  delete g.traffic.update; delete g.traffic.populate; out.restored = g.traffic.update === free;
  // tráfico: casi todos los coches deben seguir en marcha tras un minuto
  start(-60, -340); const t0 = performance.now(); g.simulate(60);
  out.msPerStep = (performance.now() - t0) / 3600;
  const d = g.traffic.drivers;
  out.drivers = d.length; out.people = g.traffic.people.length;
  out.adults = g.traffic.people.every((p) => p.look.tall >= 0.89);
  const crowdLooks = g.traffic.people.map((p) => p.look);
  out.looks = new Set(crowdLooks.map((l) => [l.parts, l.top, l.legs, l.tall.toFixed(2)].join())).size;
  out.moving = d.filter((x) => x.stuck < 4).length;
  const off = d.map((x) => { const n = streets.nearest(x.car.x, x.car.z); return n ? n.d - n.e.w / 2 : 99; });
  out.offRoad = off.filter((v) => v > 1.5).length;
  return out;
});
// la intro dura al menos 30 s y deja un menú con un único comienzo, junto al cartel de entrada
await page.waitForFunction(() => !document.getElementById("menu").hidden && !document.getElementById("intro"), null, { timeout: 60000 });
result.intro = (Date.now() - intro) / 1000;
result.slides = slides;
result.entrance = await page.evaluate(() => {
  const { game: g } = window, buttons = document.querySelectorAll("#menu button.start");
  buttons[0].click(); g.running = false;
  const s = g.world.info.landmarks.letters[0];
  return { buttons: buttons.length, toSign: Math.hypot(g.player.x - (s.a[0] + s.b[0]) / 2, g.player.z - (s.a[1] + s.b[1]) / 2), surface: g.world.terrain.surface(g.player.x, g.player.z) };
});
// lo colocado a partir de capturas: mobiliario presente, pantallas acústicas que cierran el paso y letras
result.details = await page.evaluate(() => {
  const { world } = window.game, names = new Set(), screens = world.info.fences.filter(([k]) => k === 7 || k === 8);
  world.group.traverse((o) => o.name && names.add(o.name));
  let open = 0;
  for (const [, p] of screens) for (let i = 0; i + 3 < p.length; i += 2) {
    const x = (p[i] + p[i + 2]) / 20, z = (p[i + 1] + p[i + 3]) / 20, dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = Math.hypot(dx, dz);
    const y = world.terrain.bare(x, z) + 0.5;
    if (world.walls.shot(x - (dz / l) * 2, y, z + (dx / l) * 2, x + (dz / l) * 2, y, z - (dx / l) * 2) === 1) open++;
  }
  // cada parada, con marquesina o solo con poste, se abre hacia su calle, y ningún coche aparcado pisa hierba de descampado
  let askew = 0; const stops = { bus: 0, parada: 0 };
  world.group.traverse((o) => { if (o.name in stops) for (let i = 0; i < o.count; i++) {
    const m = o.instanceMatrix.array.slice(i * 16, i * 16 + 16), [x, z, fx, fz] = [m[12], m[14], -m[8], -m[10]], n = world.streets.nearest(x, z), c = world.streets.at(n.e, n.s);
    stops[o.name]++; if (((c.x - x) * fx + (c.z - z) * fz) / n.d < 0.9) askew++;
  } });
  const cars = world.info.cars; let field = 0, lots = cars.length / 4;
  for (let i = 0; i < cars.length; i += 4) if (world.terrain.surface(cars[i] / 10, cars[i + 1] / 10) === 12) field++;
  const count = (s) => { let n = 0; for (let x = -600; x < 700; x += 3) for (let z = -900; z < 900; z += 3) if (world.terrain.surface(x, z) === s) n++; return n; };
  // contenedores repartidos por las calles: en la fila de aparcamiento o en la acera, sin pisar el carril ni un coche
  const BINS = ["contenedor", "papel", "envases", "vidrio", "ropa"], noted = world.info.extras.filter((e) => BINS.includes(e[0])), bins = { n: 0, bad: 0 };
  world.group.traverse((m) => { if (m.isInstancedMesh && BINS.includes(m.name)) for (let i = 0; i < m.count; i++) {
    const x = m.instanceMatrix.array[i * 16 + 12], z = m.instanceMatrix.array[i * 16 + 14], r = world.streets.nearest(x, z, 20);
    if (noted.some((e) => Math.hypot(e[1] / 10 - x, e[2] / 10 - z) < 0.3)) continue;
    bins.n++; if ((r && r.d < r.e.w / 2) || game.traffic.parked.near(x, z, 1.5).length) bins.bad++;
  } });
  return { bins, askew, stops, field, lots, signs: new Set(world.info.landmarks.letters.map((l) => l.c)).size, missing: ["hito", "separador", "media_esfera", "portada", "surtidor", "vidrio", "ropa", "pilares", "porteria", "canasta", "red"].filter((n) => !names.has(n)), screens: screens.length, open, words: world.info.words.length,
    // piscinas y patios privados que salen de la ortofoto, en metros cuadrados de una muestra de cada 9
    water: count(6), yards: count(13) };
});
result.ui = await page.evaluate(() => ({
  fonts: ["400 20px 'Bowlby One'", "600 20px 'Barlow Condensed'"].every((f) => document.fonts.check(f)),
  emoji: /\p{Extended_Pictographic}/u.test(document.body.innerText + [...document.querySelectorAll(".panel")].map((e) => e.textContent).join("").replace("©", "")),
  icons: [...document.querySelectorAll("svg use")].filter((u) => !document.querySelector(u.getAttribute("href"))).length,
}));
console.log(JSON.stringify(result, null, 1), errors);
const checks = {
  "sin errores": !errors.length, "intro de 30 segundos": result.intro >= 30, "láminas de la intro": slides.length > 3 && slides[0][0] === 4 && slides.every(([, status]) => status === 200) && new Set(slides.map(([n]) => n)).size === slides.length, "empieza junto al cartel": result.entrance.buttons === 1 && result.entrance.toSign < 14 && result.entrance.surface !== 0, "camina": result.walked > 5, "no atraviesa muros": result.crossed === 0, "pisa el suelo": result.onGround < 0.3,
  "sube al coche": result.entered, "acelera": result.topSpeed > 8, "no sale del mapa": result.escaped === 0, "baja del coche": result.exited,
  "hay bicicletas": result.bikes > 0, "la bicicleta pedalea": result.easy > 4 && result.hard > result.easy + 1 && result.hard < 11,
  "todos los vehículos se conducen": Object.keys(result.fleet).length === 23 && result.restored && Object.values(result.fleet).every((v) => v.in && v.out && v.top > Math.min(3, v.limit * 0.2) && v.turn > 0.1 && v.stop < 1),
  "todas las armas abaten": Object.keys(result.guns).length === 9 && Object.values(result.guns).every(Boolean), "los vehículos arden y explotan": result.blast.lit && result.blast.wreck && result.blast.beside > 0.1 && result.blast.far === 0 && result.blast.closed,
  "los muros cubren": result.cover.low < 0.7 && result.cover.high === 1, "conductor abatido": result.slumped, "sale despedido y se levanta": result.flung, "rueda de armas": result.wheel, "sin parpadeo al ajustar la resolución": result.flicker === "rd", "sin niños en la calle": result.adults,
  "letra propia, iconos y sin emojis": result.ui.fonts && !result.ui.emoji && result.ui.icons === 0,
  "abolla el lado golpeado": result.dents.every((d) => d > 0.2), "sale humo": result.puffs > 2,
  "aparcamientos llenos": result.parkedCars > 3000 && result.woken > 8 && result.dormant === 0 && result.inPlace < 0.1 && result.asleep,
  "detalles de las capturas": !result.details.missing.length && result.details.screens > 5 && result.details.open === 0 && result.details.words > 3,
  "patios y piscinas de la ortofoto": result.details.water > 300 && result.details.yards > 20000,
  "marquesinas de cara a la calle": result.details.stops.bus > 15 && result.details.stops.parada > 20 && result.details.askew === 0, "aparcamientos sin hierba": result.details.lots > 3000 && result.details.field === 0, "carteles del mismo color": result.details.signs === 1,
  "contenedores fuera del carril": result.details.bins.n > 200 && result.details.bins.bad <= 3,
  "las vallas frenan": result.fences > 50 && result.leaks === 0,
  "luces solo de noche": result.lights.noon === 0 && result.lights.night > 3, "pasa el tiempo": result.clock === "00:30",
  "límites redondeados, con golf y Hielotrón": /Golf/.test(result.rim.golf) && result.rim.ice === "Hielotrón" && !result.rim.upo && result.rim.sharp < 0.6 && result.rim.shut > 20 && result.rim.flags > 14 && result.rim.open === 0,
  "descampados con hierba y sin muros": result.scrub > 200 && result.wildFence < 5, "vecinos distintos": result.looks > result.people * 0.9,
  "se cruza por encima": result.levels.length === 3 && result.levels.every((l) => l.over > 0.95 && l.gap > 2.5),
  "se cruza la pasarela": result.footbridge.every((f) => f.reached === 1 && f.top > 4.5 && f.end < 0.3),
  "se pasa bajo la pasarela": result.underpass.every((f) => f.reached === 1 && f.top < 1),
  "se cruza por debajo": result.tunnel.length > 0 && result.tunnel.every((t) => t.passed && t.level < 0.6),
  "hay tráfico": result.drivers >= 5, "hay peatones": result.people >= 4, "el tráfico circula": result.moving >= result.drivers * 0.7,
  "por la calzada": result.offRoad <= result.drivers * 0.2, "simulación ligera": result.msPerStep < 4,
};
for (const [name, ok] of Object.entries(checks)) console.log(ok ? "  ok  " : " FALLA", name);
await browser.close();
await server.close();
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
