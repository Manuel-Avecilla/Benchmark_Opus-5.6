// Prueba de las obras del editor: quitar, girar, elevar y dar altura a edificios, altura de muros, recortar, partir y unir calles, plazas sueltas, hierba y tonos.
import { bench } from "./bench.mjs";

const { page, checks, ready, look, drag, click, data, state, close } = await bench(4198);
const doc = () => page.evaluate(() => window.editor.doc.now), undo = () => page.keyboard.press("Control+z");
const type = async (k, v) => { await data(`${k}#`); await page.keyboard.press("Control+a"); await page.keyboard.type(String(v)); await page.keyboard.press("Enter"); };
/** Vuelve al mapa sin cambios y comprueba que es el mismo. */
const clean = async () => { while ((await doc()).add.length + (await doc()).drop.length) await undo(); const s = await state(); return s.hash === first.hash && s.corners === first.corners && s.edges === first.edges && s.skin === first.skin; };
const first = await state();

// edificios: más alto, fuera y de vuelta
const spot = await page.evaluate(() => { const { world } = window.game; const b = [...world.blocks.values()].flatMap((o) => o.list).find((o) => o.k === 1 && o.b === undefined && o.r.length === 1 && o.r[0].length === 8 && world.stack(o).length === 1), r = b.r[0]; return { x: (r[0] + r[2] + r[4] + r[6]) / 40, z: (r[1] + r[3] + r[5] + r[7]) / 40, h: b.t - b.g }; });
const house = () => page.evaluate(({ x, z }) => { const { world } = window.game, [b] = world.footprints.at(x, z), p = { x: x + 40, z }; for (let i = 0; i < 800; i++) { p.x -= 0.05; world.walls.push(p, 0.3, world.terrain.height(p.x, p.z)); } return { t: b?.t, f: b?.f, floor: world.terrain.surface(x, z), gone: world.ruins(x, z).length }; }, spot);
await look(spot.x, spot.z, spot.h + 60, 1.5); await page.keyboard.press("t");
await page.mouse.move(550, 320); await page.mouse.down(); await page.mouse.up();
await data("Qué cambiarforma");
const low = await house();
await data("Una planta más"); await state();
const high = await house();
checks["dar una planta más a un edificio"] = Math.abs(high.t - low.t - 3) < 0.02 && high.f === low.f + 1;
await data("Alto original"); await state();
checks["y devolverle su alto"] = (await doc()).add.length === 0 && Math.abs((await house()).t - low.t) < 0.01;
await data("Quitar el edificio"); await state();
const razed = await house();
await data("ghierba"); await state();
const lawn = await house();
checks["quitar un edificio y elegir qué queda"] = razed.t === undefined && razed.gone === 1 && lawn.floor === 14;
await data("Recuperar el edificio");
checks["y recuperarlo"] = (await state()).skin === first.skin && (await house()).t === low.t;
await clean();
const shop = await page.evaluate(() => { const { game, editor } = window, { world } = game, { cx, cz } = game.interiors.rooms[2]; let tried = 0; for (const [key] of world.homes) if (world.footprints.at(cx, cz).includes(world.building(key))) { tried++; editor.raze({ id: "", t: "edificio", key }); } return { tried, same: editor.doc.now.add.length === 0 }; });
checks["los locales con interior no se quitan"] = shop.tried > 0 && shop.same;

// edificios: girarlos y elevarlos, con lo que tienen encima
const base = await page.evaluate(() => {
  const { world } = window.game, middle = (o) => { const q = world.footprints.box(o); return [(q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2]; };
  const all = new Map([...world.blocks.values()].flatMap((o) => o.list).map((o) => [o, `e:${o.r[0].slice(0, 4)},${o.r[0].length}${o.b === undefined ? "" : `,${o.b}`}`]));
  const b = [...all.keys()].find((o) => { if (o.b !== undefined || o.t - o.g > 15 || o.p?.includes(1) || o.r.length > 1) return false; const s = world.stack(o).filter((q) => q !== o); return s.length === 1 && s[0].b > o.g + 3 && world.footprints.at(...middle(o)).includes(o); });
  const [x, z] = middle(b); return { x, z, h: b.t - b.g, keys: world.stack(b).map((o) => all.get(o)) };
});
/** El edificio y lo que tiene encima: esquinas, alturas y si se puede cruzar por debajo. */
const tower = () => page.evaluate((keys) => {
  const { world } = window.game, [b, top] = keys.map((k) => world.building(k)), at = (o, i) => [o.r[0][2 * i] / 10, o.r[0][2 * i + 1] / 10], p = at(b, 0), q = at(b, 1), n = at(top, 0), l = Math.hypot(q[0] - p[0], q[1] - p[1]), m = [p[0] + (q[0] - p[0]) * 0.27, p[1] + (q[1] - p[1]) * 0.27], u = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l];
  // de fuera hacia dentro por la primera pared, a la altura del suelo o a la que se diga
  const enter = (y) => { const w = { x: m[0] + u[0] * 0.8, z: m[1] + u[1] * 0.8 }, g = world.terrain.height(w.x, w.z); for (let i = 0; i < 40; i++) { w.x -= u[0] * 0.05; w.z -= u[1] * 0.05; world.walls.push(w, 0.3, g + y); } return (w.x - m[0]) * u[0] + (w.z - m[1]) * u[1] < -0.5; };
  return { a: Math.atan2(q[1] - p[1], q[0] - p[0]), l, gap: Math.hypot(n[0] - p[0], n[1] - p[1]), up: top.b - b.t, t: b.t, posts: b.o?.length ?? 0, under: enter(0), above: enter(4) };
}, base.keys);
const swept = (a, b) => ((((b.a - a.a) * 180) / Math.PI + 540) % 360) - 180, rigid = (a, b) => Math.abs(a.l - b.l) < 0.05 && Math.abs(a.gap - b.gap) < 0.05 && Math.abs(a.up - b.up) < 0.02;
await look(base.x, base.z, base.h + 60, 1.5); await page.keyboard.press("t");
await page.evaluate((key) => window.editor.select({ t: "edificio", key, at: [0, 0] }), base.keys[0]);
await data("Qué cambiarforma");
const still = await tower();
await type("Girar", 30); await state();
const spun = await tower();
checks["girar un edificio con lo que tiene encima"] = Math.abs(swept(still, spun) - 30) < 0.3 && rigid(still, spun) && !spun.under;
await page.keyboard.press("r"); await state();
checks["y otros 15 grados con la R"] = Math.abs(swept(still, await tower()) - 45) < 0.3;
await type("Elevar o bajar", 5); await state();
const plinth = await tower();
await data("Debajopilares"); await state();
const poles = await tower();
await data("Debajoaire"); await state();
const afloat = await tower();
checks["elevarlo sobre un muro"] = Math.abs(plinth.t - still.t - 5) < 0.02 && rigid(still, plinth) && !plinth.under;
checks["sobre pilares, o en el aire, y pasar por debajo"] = poles.posts > 9 && !afloat.posts && poles.under && afloat.under && !poles.above && !afloat.above;
await page.reload(); await ready();
const saved = (await doc()).add.find((f) => f.foot);
checks["el giro y la altura siguen ahí al recargar"] = saved?.turn === 45 && saved.lift === 5 && saved.foot === "aire";
await page.evaluate(() => window.editor.discard()); await state();
await look(base.x, base.z, base.h + 45, 0.9); await page.keyboard.press("t");
await page.evaluate((key) => window.editor.select({ t: "edificio", key, at: [0, 0] }), base.keys[0]); await data("Qué cambiarforma");
await type("Elevar o bajar", -2); await state();
const sunk = await tower();
checks["bajarlo"] = Math.abs(sunk.t - still.t + 2) < 0.02 && rigid(still, sunk) && !sunk.under;
const pull = async (k, dx, dy) => { const [x, y] = await page.evaluate((n) => { const { at, up } = window.editor.grips().find((o) => o.g.k === n); return window.editor.screen(...at, up); }, k); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y + dy / 2); await page.mouse.move(x + dx, y + dy); await page.mouse.up(); await state(); };
await pull("nivel", 0, -40);
const lifted = await tower();
await pull("rumbo", 60, 40);
const dragged = await tower();
checks["subirlo y girarlo arrastrando"] = lifted.t > sunk.t + 0.5 && swept(still, dragged) > 5 && rigid(still, dragged) && Math.abs(dragged.t - lifted.t) < 0.02;
await data("Quitar el giro"); await data("A su altura original");
checks["y dejarlo como estaba"] = (await state()).skin === first.skin && (await doc()).add.length === 0;
await page.keyboard.press("Escape"); await page.keyboard.press("Escape");

// muros
await look(-295, 78, 75); await page.keyboard.press("4"); await data("m0"); await type("Alto", 3.5); await click(-292, 86); await click(-280, 86); await page.keyboard.press("Enter"); await state();
const wall = (await doc()).add[0], over = (h) => page.evaluate((y) => { const { walls, terrain } = window.game.world, p = { x: -286, z: 90 }, g = terrain.height(p.x, p.z); for (let i = 0; i < 160; i++) { p.z -= 0.05; walls.push(p, 0.3, g + y); } return p.z < 84; }, h);
checks["levantar un muro de 3,5 m"] = wall.t === "muro" && wall.h === 3.5 && !(await over(2.8)) && (await over(3.8));
await page.keyboard.press("Escape"); await click(-286, 86); await type("Alto", 1); await state();
checks["y rebajarlo"] = (await doc()).add[0].h === 1 && (await over(2.8)) && !(await over(0));
await clean();

// calles: largo
await page.keyboard.press("2"); await click(-304.4, 76);
const at = (end) => page.evaluate((k) => window.editor.grips().find((o) => o.g.k === "punta" && o.g.end === k).at, end);
const road = (x, z) => page.evaluate(([a, b]) => { const n = window.game.world.streets.nearest(a, b, 3); return n && n.d < 3 && !n.e.gone ? n.e.id : null; }, [x, z]);
const under = () => page.evaluate(() => window.game.world.terrain.surface(-304.1, 71)), tar = await under();
const from = await at(0), whole = await road(-304.2, 72);
await drag(from, [-304.4, 78]);
const short = await state(), cut = (await doc()).add[0].ends;
checks["acortar una calle por el principio"] = cut[0] > 14 && cut[1] === 0 && whole !== null && (await road(-304.2, 72)) === null && (await under()) !== tar && short.edges === first.edges;
await undo();
const tip = await at(1); await drag(tip, [tip[0] + 14, tip[1] + 14]); const long = await state();
checks["alargarla con un tramo nuevo"] = (await doc()).add.some((f) => f.t === "via" && f.n) && long.edges > first.edges;
checks["y deshacer las deja igual"] = await clean();
// dividir y juntar
await page.keyboard.press("2"); await click(-304.4, 76); await data("Aparcamiento Lado Bbateria"); await data("Dividir por aquí"); await type("Calzada", 8);
const two = await state(), parts = await page.evaluate(() => { const { streets } = window.game.world; return [streets.nearest(-303.8, 68, 5).e, streets.nearest(-300.5, 94, 9).e].map((e) => [e.id, e.w]); });
checks["dividir una calle en dos independientes"] = two.edges === first.edges + 1 && parts[0][0] !== parts[1][0] && parts[0][1] !== 8 && parts[1][1] === 8 && (await doc()).add.filter((f) => f.t === "calle").every((f) => f.l.bay === "bateria");
await data("Juntar con la otra parte");
checks["y volver a juntarlas"] = (await state()).edges === first.edges && (await doc()).add.every((f) => f.t === "calle") && (await doc()).add.length === 1;
await clean();
// unir: la calle Aveiro, recortada tres metros y luego diez, con la que tenía delante
const ends = (x, z) => page.evaluate(([a, b]) => { const { joints } = window.game.world.streets; return [...joints.values()].map((j) => [Math.hypot(j.x - a, j.z - b), j.n]).sort((p, q) => p[0] - q[0])[0][1]; }, [x, z]);
const join = async (cut) => {
  await page.evaluate((v) => window.editor.doc.set({ v: 1, drop: [], add: [{ id: "a1", t: "calle", key: "-3034,609;-2793,1075;6", ends: [v, 0] }] }), cut); await state();
  const tip = await page.evaluate(() => { const { streets } = window.game.world, { e } = streets.nearest(-304.4, 76, 5), q = streets.at(e, 0); return [q.x, q.z]; }), before = await ends(...tip);
  await look(-303, 66, 45, 1.4); await page.evaluate(() => { window.editor.use("elegir"); window.editor.use("calle"); }); await data("Unir dos calles"); await click(...tip); await click(-303.4, 60.9); await state();
  return { tip, before, after: await ends(...tip), t: (await doc()).add[1]?.t };
};
const touch = await join(3), linked = await join(10);
checks["unir dos calles que casi se tocan"] = touch.before === 1 && touch.after > 2 && touch.t === "union";
checks["unir dos calles separadas con un tramo"] = linked.before === 1 && linked.after === 2 && linked.t === "via" && (await clean());

// plazas sueltas: del mapa y de una calle cambiada a mano
const lot = await page.evaluate(() => { const { world } = window.game, { scene } = world, near = (o, r) => scene.cars.filter((q) => Math.hypot(q.x - o.x, q.z - o.z) < r).length; const o = scene.cars.find((c) => near(c, 9) > 5 && !scene.trees.some((t) => Math.hypot(t.x - c.x, t.z - c.z) < 14) && world.painted({ x0: c.x - 2, z0: c.z - 2, x1: c.x + 2, z1: c.z + 2 }, () => true)); return [o.x, o.z]; });
const parked = () => page.evaluate(([x, z]) => { const { scene } = window.game.world, near = scene.cars.map((c) => Math.hypot(c.x - x, c.z - z)); return [near.filter((d) => d < 1).length, near.filter((d) => d < 12).length]; }, lot);
await look(lot[0], lot[1], 45, 1.4); await page.evaluate(() => window.editor.use("aparcar")); await data("Forma de aparcarquitar"); await page.waitForTimeout(300);
const packed = await parked(); await click(...lot); await state(); const freed = await parked(); await click(...lot); await state();
checks["quitar una sola plaza de una fila"] = packed[0] === 1 && freed[0] === 0 && freed[1] === packed[1] - 1;
checks["y volver a ponerla con otro clic"] = (await parked())[1] === packed[1] && (await clean());
await look(-295, 78, 75); await page.keyboard.press("2"); await click(-304.4, 76); await data("Aparcamiento Lado Bbateria"); await state();
const row = await page.evaluate(() => window.game.world.scene.spaces.filter((s) => Math.hypot(s.x + 301, s.z - 80) < 12).map((s) => [s.x, s.z]));
await page.evaluate(() => window.editor.use("aparcar")); await drag(row[1], row[2], row[3]); await state();
const kept = await page.evaluate(() => window.game.world.scene.spaces.filter((s) => Math.hypot(s.x + 301, s.z - 80) < 12).length);
checks["arrastrar quita varias"] = row.length > 4 && kept <= row.length - 2 && (await doc()).add.filter((f) => f.t === "plaza").length === row.length - kept;
await clean();

// hierba y tonos
await page.keyboard.press("b"); await data("Qué pintarelleno"); await data("Lados segúnvista");
await data("ghierbaseca"); await drag([-292, 92], [-288, 84]); await data("gdescampado"); await data("Tono#a37d55"); await drag([-286, 92], [-280, 84]); await state();
const [dry, dyed] = (await doc()).add, floor = await page.evaluate(() => { const { terrain, scrub } = window.game.world; return [terrain.surface(-290, 88), scrub.lush, scrub.tone(-283, 88)]; });
checks["pintar hierba seca y un descampado de otro tono"] = dry.k === "hierbaseca" && dry.c === undefined && dyed.c === "#a37d55" && floor[0] === 15 && floor[1] && floor[2]?.length === 3;
const kept2 = await state(); await page.reload(); await ready(); const again = await state();
checks["todo sigue ahí al recargar"] = again.hash === kept2.hash && again.count === 2 && Math.abs(again.area - kept2.area) < 0.01;
await data("Descartar"); await data("Pulsa otra vez para descartar");
checks["y descartarlo deja el mapa como estaba"] = (await state()).hash === first.hash;
await close({ base, still, spun, plinth, poles, afloat, saved, sunk, lifted, dragged, low, high, razed, lawn, shop, wall, cut, whole, parts, two: two.edges, first, touch, linked, tar, kept2, again, packed, freed, row: row.length, kept, floor });
