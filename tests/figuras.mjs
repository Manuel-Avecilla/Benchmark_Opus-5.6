// Prueba del editor: tejados, giro de calles, bancos y papeleras, pegatinas, vados y pasos elevados, y el taller de figuras.
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bench } from "./bench.mjs";

const { page, checks, ready, look, drag, click, data, state, close } = await bench(4199);
const doc = () => page.evaluate(() => window.editor.doc.now), undo = () => page.keyboard.press("Control+z");
const type = async (k, v) => { await data(`${k}#`); await page.keyboard.press("Control+a"); await page.keyboard.type(String(v)); await page.keyboard.press("Enter"); };
const count = async () => { const d = await doc(); return d.add.length + d.drop.length + (d.figures?.length ?? 0); };
/** Vuelve al mapa sin cambios y comprueba que es el mismo. */
const clean = async () => { for (let i = 0; i < 2; i++) await page.keyboard.press("Escape"); while (await count()) await undo(); const s = await state(); return s.hash === first.hash && s.corners === first.corners && s.edges === first.edges && s.skin === first.skin; };
const first = await state(), X = -304.4, Z = 76;
const height = (x, z) => page.evaluate(([a, b]) => window.game.world.terrain.height(a, b) - window.game.world.terrain.bare(a, b), [x, z]);

// tejados
const spot = await page.evaluate(() => { const { world } = window.game, b = [...world.blocks.values()].flatMap((o) => o.list).find((o) => o.b === undefined && o.r.length === 1 && o.r[0].length === 8 && !o.q && !(o.p ?? []).includes(1) && world.stack(o).length === 1 && o.t - o.g < 6 && Math.hypot(o.r[0][0] - o.r[0][4], o.r[0][1] - o.r[0][5]) < 300 && Math.hypot(o.r[0][0] - o.r[0][4], o.r[0][1] - o.r[0][5]) > 150), r = b.r[0]; return { x: (r[0] + r[4]) / 20, z: (r[1] + r[5]) / 20, h: b.t - b.g }; });
const roof = () => page.evaluate(({ x, z }) => { const [b] = window.game.world.footprints.at(x, z); return { q: b.q ? Math.max(...b.q[0].filter((_, i) => i % 3 === 2)) / 100 : 0, u: !!b.u, flat: b.flat ?? 0, a: b.a }; }, spot);
await look(spot.x, spot.z, 45, 0.7); await page.keyboard.press("t");
await page.mouse.click(...(await page.evaluate(({ x, z, h }) => window.editor.screen(x, z, h), spot)));
await data("Qué cambiartejado"); await data("tejadouna"); await data("tejadodos"); await state();
const two = await roof();
await data("tejadocuatro"); await type("Alto del tejado", 3); await state();
const four = await roof();
checks["cambiar la forma de un tejado"] = two.q > 0.5 && two.u && Math.abs(four.q - 3) < 0.3;
const top = await page.evaluate(() => { const [g] = window.editor.grips(); return window.editor.screen(...g.at, g.up); });
await page.mouse.move(...top); await page.mouse.down(); await page.mouse.move(top[0], top[1] - 20); await page.mouse.move(top[0], top[1] - 40); await page.mouse.up(); await state();
checks["subir la cumbrera arrastrando"] = (await roof()).q > four.q + 0.5;
let odd = 0;
for (const k of ["una", "mansarda", "boveda", "sierra"]) { await data(`tejado${k}`); await state(); if ((await roof()).q < 0.5) odd++; }
await data("tejadoplano"); await type("Pretil", 1.4); await state();
const flat = await roof();
checks["las siete formas, azotea incluida"] = !odd && flat.flat === 1 && flat.a === 1.4 && !flat.q;
await data("Tejado original");
checks["y volver al suyo"] = (await state()).skin === first.skin && (await count()) === 0;
await clean();

// girar una calle, entera, por partes y una nueva
const axis = (z) => page.evaluate(([x, v]) => { const n = window.game.world.streets.nearest(x, v, 14), o = window.game.world.streets.at(n.e, n.s); return { x: o.x, a: o.a }; }, [X, z]);
await look(X, Z, 90, 1.2); await page.keyboard.press("2"); await click(X, Z);
const straight = await axis(Z);
await type("Girar", 12); await state();
const round = await axis(Z);
checks["girar una calle"] = Math.abs(Math.abs(round.a - straight.a) - (12 * Math.PI) / 180) < 0.09 && Math.abs(round.x - straight.x) < 0.8;
await data("Quitar el giro"); await data("Qué se mueveaqui"); await type("Largo que gira", 16); await type("Girar", 25); await state();
const part = await axis(Z), turned = (await doc()).add[0];
checks["girar solo una parte"] = turned.turn.length === 1 && turned.turn[0].l === 16 && Math.abs(part.a - straight.a) > 0.25;
await data("Qué se muevetodo");
checks["y dejarla como estaba"] = await clean();
await look(-291, 78, 60, 1.2); await page.keyboard.press("2"); await data("Trazar una calle nueva"); await click(-297, 78); await click(-285, 78); await page.keyboard.press("Enter"); await type("Girar", 90); await state();
const via = (await doc()).add.find((f) => f.t === "via");
checks["girar una calle nueva"] = Math.abs(via.p[0][0] - via.p[1][0]) < 0.3 && Math.abs(Math.abs(via.p[0][1] - via.p[1][1]) - 12) < 0.5;
await clean();

// bancos y papeleras
await look(-294, 78, 30, 1); await page.keyboard.press("8"); await data("obanco_metal"); await click(-294, 78); await data("opapelera_poste"); await click(-291, 78); await state();
checks["poner el banco de chapa y la papelera de poste"] = (await page.evaluate(() => ["banco_metal", "papelera_poste"].map((k) => window.game.world.furniture.group.children.some((m) => m.name === k)))).every(Boolean);
await page.keyboard.press("1"); await page.keyboard.press("Escape"); await click(-294, 78); await type("Tamaño", 1.5); await type("Altura", 0.5); await state();
checks["agrandar un mueble y subirlo"] = (({ s, y }) => s === 1.5 && y === 0.5)((await doc()).add[0]);
await clean();

// pegatinas
await look(X, Z, 30, 1.1); await page.keyboard.press("n"); await data("predonda"); await click(X, Z + 4); await data("pstop"); await click(X, Z + 8); await state();
const painted = () => page.evaluate(() => window.game.world.stickers.group.children.reduce((n, m) => n + m.geometry.index.count / 3, 0));
const before = (await doc()).add;
await page.keyboard.press("1"); await click(X, Z + 8); await type("Ancho", 3); await state();
const some = await painted();
checks["pegar una alcantarilla y un stop"] = before.length === 2 && before.every((f) => f.t === "pegatina") && some > 2 && (await doc()).add[1].w === 3;
await page.keyboard.press("Escape"); await page.keyboard.press("g"); await click(X, Z + 4); await state();
checks["y despegarla con la goma"] = (await doc()).add.length === 1 && (await painted()) < some;
await clean();

// vados y pasos elevados
const kerb = await page.evaluate(([x, z]) => window.game.world.kerb(x + 5, z, 12), [X, Z]);
await look(X, Z, 30, 1.1); await page.keyboard.press("n"); await data("Qué ponesvado"); await click(kerb.x + 0.2, kerb.z); await state();
const ramp = (await doc()).add[0], into = [ramp.x + Math.sin(ramp.a) * 0.15, ramp.z + Math.cos(ramp.a) * 0.15], back = [ramp.x + Math.sin(ramp.a) * (ramp.d + 0.5), ramp.z + Math.cos(ramp.a) * (ramp.d + 0.5)];
const dip = await height(...into), walk = await height(...back);
checks["rebajar un bordillo"] = ramp.k === "vado" && dip < 0.05 && Math.abs(walk - 0.12) < 0.005;
await data("Qué poneselevado"); await click(X, Z - 6); await state();
const hump = (await doc()).add[1];
checks["levantar un paso de peatones"] = hump.k === "elevado" && Math.abs((await height(hump.x, hump.z)) - 0.1) < 0.005 && (await height(hump.x, hump.z + 8)) === 0;
await page.keyboard.press("1"); await click(hump.x, hump.z); await type("Largo de la meseta", 6); await state();
checks["y alargarlo"] = Math.abs((await height(hump.x, hump.z + 2.7)) - 0.1) < 0.005;
checks["al quitarlos queda el suelo de antes"] = (await clean()) && (await height(...into)) > 0.1;

// taller de figuras
const shop = (k) => page.click(`#workshop [data-k="${k}"]`), dir = await mkdtemp(join(tmpdir(), "figuras-"));
const solid = () => page.evaluate(() => { const { walls, terrain } = window.game.world, p = { x: -286, z: 84 }; for (let i = 0; i < 200; i++) { p.z -= 0.05; walls.push(p, 0.3, terrain.height(p.x, p.z)); } return p.z > 77; });
await look(-288, 78, 40, 1); await page.keyboard.press("m"); await data("Crear una figura"); await shop("Caja");
await page.fill('#workshop [data-k="Medidas Ancho"]', "3"); await page.keyboard.press("Enter"); await shop("Color#c8362c"); await shop("Esfera"); await shop("Copia en espejo"); await page.keyboard.press("Delete");
await page.fill('#workshop [data-k="figura"]', "Mojón"); await page.keyboard.press("Enter"); await shop("Guardar figura");
const made = (await doc()).figures?.[0];
checks["crear una figura en el taller"] = made?.n === "Mojón" && made.parts.length === 2 && made.parts[0].s[0] === 3 && made.parts[0].c === "#c8362c" && !(await page.$("#workshop"));
await click(-286, 78); await state();
checks["colocarla y chocar con ella"] = (await doc()).add[0]?.k === `figura:${made.id}` && (await solid());
await page.click('#editor [data-k="Cambiar"]'); await shop("Caja 1"); await shop("acabadocristal"); await shop("Guardar figura"); await state();
checks["al cambiarla cambian las colocadas"] = (await doc()).figures[0].parts[0].m === "cristal" && (await page.evaluate(() => window.game.world.furniture.group.children.filter((m) => m.name.startsWith("figura:")).length)) === 2;
const save = async (k) => { const [d] = await Promise.all([page.waitForEvent("download"), data(k)]), to = join(dir, d.suggestedFilename()); await d.saveAs(to); return { to, text: JSON.parse(await readFile(to, "utf8")) }; };
const one = await save("Exportar"), all = await save("Exportar todas");
checks["exportar una figura, o todas"] = one.to.endsWith("mojon.json") && one.text.figures.length === 1 && all.text.figures.length > 3 && all.text.figures.some((f) => f.id === made.id);
await data("Borrar la figura"); await state();
checks["al borrarla se van las colocadas"] = !(await doc()).figures && (await doc()).add.length === 0 && !(await solid());
await clean();
await page.keyboard.press("m"); await page.setInputFiles('#editor [data-k="figuras"]', one.to); await page.waitForFunction(() => window.editor.doc.now.figures?.length === 1);
checks["importarla la deja en el catálogo"] = !!(await page.$(`#editor [data-k="ofigura:${made.id}"]`));
await writeFile(join(dir, "malo.json"), '{"tipo":"figuras","v":1,"figures":[{"id":"x","parts":[{"k":"caja","p":[0,0],"s":[1,1,1],"c":"red"}]}]}');
await page.setInputFiles('#editor [data-k="figuras"]', join(dir, "malo.json")); await page.waitForFunction(() => /no es de figuras/.test(document.querySelector("#bars > output").textContent));
checks["un fichero que no vale se rechaza"] = (await doc()).figures.length === 1;
await rm(dir, { recursive: true });

// las del juego, contra una fachada, y al recargar
const wall = await page.evaluate(() => { const { world } = window.game, r = world.footprints.at(-309.5, 76)[0]; return !!r; });
await look(-306, 76, 25, 0.35); await page.evaluate(() => { window.editor.orbit.yaw = Math.PI / 2; window.game.tick(0.016); });
await data("ofigura:escaparate"); await page.evaluate(() => 0);
await page.mouse.move(500, 300); await page.mouse.click(520, 300); await state();
const front = (await doc()).add[0], against = front && (await page.evaluate(({ x, z, a }) => { const f = window.game.world.footprints, at = (d) => f.has(x + Math.sin(a) * d, z + Math.cos(a) * d); return at(0.5) && !at(-0.5); }, front));
checks["un escaparate se pega a la fachada, de cara a la calle"] = wall && !!against;
await page.waitForTimeout(300); await page.reload(); await ready();
checks["todo sigue ahí al recargar"] = (await doc()).figures.length === 1 && (await doc()).add[0]?.k === "figura:escaparate" && (await page.evaluate(() => window.game.world.furniture.group.children.some((m) => m.name === "figura:escaparate")));
await page.evaluate(() => window.editor.discard());
const last = await state();
checks["sin cambios, el mapa es el mismo"] = last.hash === first.hash && last.skin === first.skin && last.edges === first.edges;

await close({ spot, two, four, flat, straight, round, part, turned, via, ramp, dip, walk, hump, made, front, first, last });
