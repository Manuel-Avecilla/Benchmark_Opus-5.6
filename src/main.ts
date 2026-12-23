import { Game, type Start } from "./game";
import { World } from "./world/world";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("game");

/** Puntos de partida: posición real de cada lugar respecto al origen del mapa. */
const STARTS: Start[] = [
  { name: "Edificio España", x: -193, z: 18 },
  { name: "Metro Condequinto", x: -401, z: -956 },
  { name: "Metro Europa", x: -334, z: 36 },
  { name: "Olivar de Quintos", x: -640, z: 934 },
];

async function boot() {
  const world = await World.load();
  const game = new Game(world, canvas);
  Object.assign(window, { game });
  void world.loadAll();

  const show = (id: "menu" | "pause" | null) => { $("menu").hidden = id !== "menu"; $("pause").hidden = id !== "pause"; $("hud").hidden = id !== null; };
  const lock = () => { const r = canvas.requestPointerLock?.() as unknown as Promise<void> | undefined; r?.catch?.(() => {}); };
  const pause = () => { if (!game.running) return; game.pause(); show("pause"); const w = game.where; game.map.open(w.x, w.z, w.heading); };

  for (const s of STARTS) {
    const b = document.createElement("button");
    b.textContent = s.name;
    b.disabled = true;
    b.onclick = () => { b.blur(); game.begin(s); show(null); lock(); };
    $("starts").append(b);
  }
  $("resume").onclick = () => { game.running = true; show(null); lock(); };
  $("quit").onclick = () => { game.car = null; game.traffic.reset(); show("menu"); };
  document.addEventListener("pointerlockchange", () => { if (!document.pointerLockElement) pause(); });
  addEventListener("keydown", (e) => { if (e.code === "Escape" || e.code === "KeyP") pause(); });
  canvas.addEventListener("click", () => { if (game.running) lock(); });

  let last = performance.now(), ready = false;
  const loop = (now: number) => {
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    game.tick(dt);
    if (!ready) {
      const total = world.info.sectors.length, left = world.loading;
      ready = left === 0;
      $("status").textContent = ready ? (world.failed ? `Elige dónde empezar (faltan ${world.failed} zonas por un error de carga)` : "Elige dónde empezar") : `Cargando Montequinto… ${Math.round(100 * (1 - left / total))} %`;
      if (ready) $("starts").querySelectorAll("button").forEach((b) => (b.disabled = false));
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

boot().catch((e) => {
  console.error(e);
  $("status").textContent = "No se ha podido cargar el juego. Comprueba que lo abres desde un servidor local y con un navegador actualizado.";
});
