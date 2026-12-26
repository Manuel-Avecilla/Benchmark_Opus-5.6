import { copLook, guardLook } from "./actors/foes";
import { randomLook } from "./actors/humans";
import { SPECS } from "./actors/specs";
import { WEAPONS } from "./actors/weapons";
import type { Editor } from "./editor/editor";
import { Game, type Start } from "./game";
import { metres } from "./ui/gps";
import { Intro } from "./ui/intro";
import { World } from "./world/world";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("game");

/** Único punto de partida: la acera junto al cartel de entrada a Montequinto, mirando hacia él. */
const START: Start = { x: -150.6, z: -709, a: 0.02 };
const intro = new Intro();

async function boot() {
  // la carga ocupa el hilo principal: que empiece con la primera lámina ya en pantalla
  await intro.shown;
  // el radar y el mapa escriben en un lienzo: la letra tiene que estar antes
  await Promise.all(['400 17px "Bowlby One"', '600 15px "Barlow Condensed"'].map((f) => document.fonts.load(f))).catch(() => {});
  const world = await World.load();
  const game = new Game(world, canvas);
  Object.assign(window, { game, VEHICLES: Object.keys(SPECS), WEAPONS, randomLook, copLook, guardLook });
  world.prefer(START.x, START.z);
  void world.loadAll();

  const show = (id: "menu" | "pause" | "editor" | null) => { $("menu").hidden = id !== "menu"; $("pause").hidden = id !== "pause"; $("hud").hidden = id !== null; };
  // en Chrome y Edge se pide el movimiento directo del ratón: no depende del cursor, que puede topar con el borde. En Firefox esa opción da problemas
  const capture = (options?: object) => Promise.resolve((canvas.requestPointerLock as (o?: object) => unknown).call(canvas, options));
  const lock = () => {
    if (document.pointerLockElement === canvas) return;
    if ("userAgentData" in navigator) capture({ unadjustedMovement: true }).catch((e) => { if (e?.name === "NotSupportedError") return capture(); }).catch(() => {});
    else capture().catch(() => {});
  };
  const pause = () => { if (!game.running) return; game.pause(); show("pause"); const w = game.where; game.map.open(w.x, w.z, w.heading, game.pins, !!game.car); told(true); };
  const resume = () => { game.resume(); show(null); lock(); };

  // al pie del mapa, lo que se puede hacer o a cuánto queda el destino
  const told = (ok: boolean) => { const { gps } = game; $("route").textContent = !ok ? "Ahí no se puede llegar" : gps.target ? `Destino a ${metres(gps.left)}. Pulsa sobre la señal para quitarla` : "Pulsa en el mapa para marcar un destino"; };
  game.map.onMark = told;

  const begin = $<HTMLButtonElement>("begin");
  begin.onclick = () => { begin.blur(); intro.hush(); game.begin(START, true); show(null); lock(); };
  $("resume").onclick = resume;
  $("quit").onclick = () => { game.halt(); $("reedit").hidden = true; show("menu"); };
  // el editor solo se descarga si se usa
  let editor: Editor | null = null;
  const edit = async (at?: { x: number; z: number }) => {
    try { editor ??= new (await import("./editor/editor")).Editor(game, $("editor")); } catch (e) { console.error(e); $("status").textContent = "No se ha podido abrir el editor."; return; }
    editor.onExit = () => { $("reedit").hidden = true; show("menu"); };
    editor.onPlay = (from) => { $("reedit").hidden = false; intro.hush(); game.begin(from, true); show(null); lock(); };
    show("editor"); editor.open(at);
    Object.assign(window, { editor });
  };
  $("edit").onclick = () => { $("edit").blur(); intro.hush(); void edit(); };
  $("reedit").onclick = () => { const { x, z } = game.where; void edit({ x, z }); };
  // en el menú solo hay un panel abierto a la vez
  const tabs = [...document.querySelectorAll<HTMLButtonElement>("[data-panel]")];
  for (const t of tabs) t.onclick = () => { for (const o of tabs) { const open = o === t && $(o.dataset.panel!).hidden; $(o.dataset.panel!).hidden = !open; o.setAttribute("aria-expanded", String(open)); } };
  for (const z of document.querySelectorAll<HTMLButtonElement>("[data-zoom]")) z.onclick = () => game.map.scale({ "1": 1.4, "-1": 1 / 1.4 }[z.dataset.zoom!] ?? 0);
  document.addEventListener("pointerlockchange", () => { if (!document.pointerLockElement) pause(); });
  addEventListener("keydown", (e) => { if (e.code === "Escape" || e.code === "KeyP") pause(); });
  // M abre el mapa y lo cierra
  addEventListener("keydown", (e) => { if (e.code !== "KeyM" || e.repeat) return; if (game.running) { pause(); document.exitPointerLock?.(); } else if (!$("pause").hidden) resume(); });
  canvas.addEventListener("click", () => { if (game.running) lock(); });

  // la música de la pausa calla si se cambia de pestaña
  document.addEventListener("visibilitychange", () => { if (!$("pause").hidden) void game.sound.ambient(!document.hidden); });

  let last = performance.now(), ready = false;
  const loop = (now: number) => {
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    game.tick(dt, intro.open);
    if (!ready) {
      const total = world.info.sectors.length, left = world.loading;
      ready = left === 0;
      intro.progress(1 - left / total);
      if (ready) {
        begin.disabled = $<HTMLButtonElement>("edit").disabled = false;
        $("status").textContent = world.failed ? `Faltan ${world.failed} zonas por un error de carga.` : "";
        void intro.finish(() => { show("menu"); begin.focus(); });
      }
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

boot().catch((e) => {
  console.error(e);
  intro.cancel();
  $("menu").hidden = false;
  $("status").textContent = "No se ha podido cargar el juego. Comprueba que lo abres desde un servidor local y con un navegador actualizado.";
});
