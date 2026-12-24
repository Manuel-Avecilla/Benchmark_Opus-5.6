// Escenas de la galería: posa personas y vehículos en sitios reales del mapa y captura color y profundidad.
// Lo carga capturar.mjs dentro del juego; no forma parte de la web publicada.
import * as THREE from "three";
import { cadence, type Hold, type Look, type Pose, randomLook } from "../../src/actors/humans";
import { HERO } from "../../src/actors/player";
import { Vehicle } from "../../src/actors/vehicle";

interface Actor { x: number; z: number; a: number; look: Look; pose?: Pose; go?: number; phase?: number; hold?: Partial<Hold>; dog?: number; y?: number }
interface Shot { hour: number; eye: [number, number, number]; at: [number, number, number]; fov: number; people?: Actor[]; gun?: string; /** Sin matas de hierba seca, que tapan a quien está sentado. */ bare?: boolean }
type Scene = (g: Stage) => Shot;

const [CAP, MANE, SKIRT, BACKPACK, BAG, GLASSES, BEARD] = [1, 2, 3, 4, 5, 6, 7].map((part) => 1 << part);
const neighbour = (seed: number, own: Partial<Look> = {}): Look => ({ ...randomLook(seed), ...own });
/** Punto a `f` metros por delante y `r` a la derecha de alguien que mira a `a`. */
const from = (p: { x: number; z: number; a: number }, f: number, r: number) => ({ x: p.x - Math.sin(p.a) * f + Math.cos(p.a) * r, z: p.z - Math.cos(p.a) * f - Math.sin(p.a) * r });

/** El juego, parado y con acceso a sus piezas. */
class Stage {
  constructor(readonly game: any) {}
  ground(x: number, z: number) { return this.game.world.terrain.height(x, z); }
  street(name: string, s: number, off: number, dir = 1) {
    const list = this.game.world.streets.edges.filter((e: any) => e.n === name).sort((a: any, b: any) => b.len - a.len), p = this.game.world.streets.at(list[0], s * list[0].len, off);
    return { x: p.x, z: p.z, a: dir > 0 ? p.a : p.a + Math.PI };
  }
  /** `paint` es el número de color dentro de los del modelo. */
  car(kind: string, paint: number, at: { x: number; z: number; a: number }, driver: Look | null = null, speed = 0, steer = 0) {
    const v = new Vehicle(kind, paint, at.x, at.z, at.a) as any;
    v.settle(this.game.world, 0);
    v.driver = driver; v.vf = speed; v.steer = steer;
    this.game.traffic.cars.push(v);
    return v;
  }
  /** Posición de los muebles urbanos de un tipo. */
  props(kind: string) {
    const out: { x: number; z: number; a: number }[] = [], m = new THREE.Matrix4();
    this.game.world.group.traverse((o: any) => { if (o.name === kind) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); const e = m.elements; out.push({ x: e[12], z: e[14], a: Math.atan2(e[8], e[10]) }); } });
    return out;
  }
  closest(kind: string, x: number, z: number) { return this.props(kind).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; }
}

const eye = (g: Stage, p: { x: number; z: number }, h: number): [number, number, number] => [p.x, g.ground(p.x, p.z) + h, p.z];

export const SCENES: Record<string, Scene> = {
  "01_banco_parque": (g) => {
    const b = { x: 18.6, z: 439.3, a: 3.19 };
    return { hour: 16.4, bare: true, eye: eye(g, from(b, 2.7, 1.5), 1.2), at: eye(g, from(b, 0, 0.45), 1.12), fov: 48, people: [{ ...from(b, 0, -0.3), a: b.a, pose: "sit", look: neighbour(4, { skin: 0xe0ac84, hair: 0x3b2616, top: 0xb23a2e, sleeve: 0xe0ac84, legs: 0x26324a, calf: 0x26324a, parts: MANE }) }] };
  },
  "02_paseo_perro": (g) => {
    const p = { x: -513, z: -150, a: 3.0 };
    return { hour: 16.8, eye: eye(g, from(p, 3.3, -1.6), 0.95), at: eye(g, from(p, 0.2, 0.55), 1.0), fov: 50, people: [{ ...p, go: 1.4, phase: 0.9, dog: 5, look: neighbour(9, { skin: 0xc98f66, hair: 0x3b2616, top: 0x2f6f73, sleeve: 0xc98f66, legs: 0xb8a888, calf: 0xb8a888, parts: CAP | BEARD, extra: 0xa8261f }) }] };
  },
  "03_moto": (g) => {
    const p = g.street("Avenida Montequinto", 0.55, 1.4);
    g.car("moto", 0, p, HERO, 15, 0.05);
    g.car("berlina", 5, from(p, -16, 0.6), neighbour(3), 10);
    g.car("taxi", 0, from(p, -30, -0.6), neighbour(6), 10);
    return { hour: 15.5, eye: eye(g, from(p, 2.5, 1.7), 0.6), at: eye(g, from(p, -0.2, -0.35), 1.02), fov: 56 };
  },
  "04_bici_cartel": (g) => {
    g.car("bicicleta", 4, { x: -143, z: -724.3, a: Math.PI + 0.45 }, HERO, 4, 0.05);
    return { hour: 10.4, eye: eye(g, { x: -138.4, z: -721.6 }, 1.1), at: [-152, g.ground(-150, -721) + 1.9, -722.5], fov: 59 };
  },
  "05_terraza": (g) => {
    const bar = g.game.world.info.signs.find((s: any) => s.n === "Un Poquito"), t = g.closest("terraza", bar.x / 10, bar.z / 10);
    const chair = (k: number) => { const a = t.a + (k * Math.PI) / 2 + 0.5; return { x: t.x + Math.sin(a) * 0.85, z: t.z + Math.cos(a) * 0.85, a }; }, view = chair(0.62);
    return {
      hour: 13, eye: eye(g, { x: t.x - Math.sin(view.a) * 2.9, z: t.z - Math.cos(view.a) * 2.9 }, 1.3), at: eye(g, t, 1.22), fov: 56,
      people: [{ ...chair(0), pose: "sit", look: neighbour(21, { skin: 0xe0ac84, hair: 0x3b2616, top: 0xeae6da, parts: BEARD }) }, { ...chair(1), pose: "sit", look: neighbour(35, { skin: 0xf0c39c, top: 0xb23a2e, sleeve: 0xf0c39c, legs: 0x26324a, parts: MANE, hair: 0x6b4a2a }) }],
    };
  },
  "06_parada_autobus": (g) => {
    const s = g.closest("bus", 0, -290), up = (f: number, r: number, turn = 0) => ({ ...from(s, f, r), a: s.a + turn });
    const n = g.game.world.streets.nearest(s.x, s.z, 20), kerb = n.d - n.e.w / 2;
    g.car("autobus", 0, { ...from(s, kerb + 1.5, 10.5), a: s.a + Math.PI / 2 }, neighbour(8), 3);
    return {
      hour: 9.5, eye: eye(g, from(s, 3.9, -3.7), 1.5), at: eye(g, from(s, 1.9, 1.8), 1.4), fov: 66,
      people: [{ ...up(-0.32, -1.1), pose: "sit", look: neighbour(12, { hair: 0xb9b7b2, top: 0x5b4a7d, legs: 0x4a3c2c, calf: 0x4a3c2c, parts: MANE }) }, { ...up(0.7, 2.1, -0.9), look: neighbour(17, { parts: BACKPACK, top: 0xd9a531 }) }, { ...up(1.5, 0.3, -0.2), look: neighbour(26, { parts: BAG | MANE, top: 0x2e5fa3 }) }],
    };
  },
  "07_deportivo_torres": (g) => {
    const p = { x: -205.5, z: -396, a: 1.95 };
    g.car("deportivo", 0, p);
    return { hour: 15.6, eye: eye(g, from(p, 3.3, 3.5), 0.62), at: eye(g, from(p, 0.2, 0.7), 1.6), fov: 60, people: [{ ...from(p, 0.7, 1.4), a: p.a - 1.2, look: HERO }] };
  },
  "08_explosion": (g) => {
    const p = g.street("Avenida de Europa", 0.45, 1.2), wreck = from(p, -13, 2.6), v = g.car("berlina", 5, { ...wreck, a: p.a + 0.7 });
    v.damage = 1; v.wreck = true; v.burn = 6;
    const { effects, traffic, smoke } = g.game, y = g.ground(wreck.x, wreck.z);
    for (let t = 0; t < 2.2; t += 1 / 30) smoke.update(1 / 30, traffic.cars);
    effects.blast(wreck.x, y, wreck.z);
    for (let t = 0; t < 0.22; t += 1 / 60) { effects.update(1 / 60); smoke.update(1 / 60, traffic.cars); }
    return { hour: 15, eye: eye(g, from(p, 2.7, 0.7), 0.85), at: eye(g, from(p, -2, -0.35), 1.45), fov: 56, gun: "fusil", people: [{ ...p, look: HERO, go: 1.9, phase: 1.2, hold: { grip: "two" } }] };
  },
  "09_parroquia": (g) => {
    const p = { x: -110.2, z: -341.2, a: 1.5 };
    return {
      hour: 11.5, eye: eye(g, { x: -112.4, z: -345.6 }, 1.25), at: [-112.8, g.ground(-113, -333) + 3.1, -333], fov: 68,
      people: [{ ...p, look: neighbour(44, { skin: 0xe0ac84, hair: 0x3b2616, parts: SKIRT | MANE | BAG, top: 0x8c2f45, extra: 0x26324a }) }, { ...from(p, 1.05, 0.1), a: p.a + Math.PI, look: neighbour(51, { hair: 0x8c8c88, parts: CAP, top: 0x7fa8c4 }) }, { x: -115.6, z: -339.3, a: 2.7, go: 1.3, phase: 2, look: neighbour(60, { top: 0x3f7a4c, parts: 0 }) }],
    };
  },
  "10_noche": (g) => {
    const p = g.street("Avenida de los Pinos", 0.5, 1.8);
    g.car("deportivo", 1, p, HERO, 17, 0.12);
    g.car("taxi", 0, from(p, -17, 0.2), neighbour(6), 14);
    return { hour: 22, eye: eye(g, from(p, 4.4, 3.4), 0.8), at: eye(g, from(p, -0.6, -0.4), 1.15), fov: 60 };
  },
};

const png = (canvas: HTMLCanvasElement) => canvas.toDataURL("image/png").split(",")[1];

/** Posa la escena y devuelve dos PNG en base64: el color, y el inverso de la distancia en 24 bits. */
export function shoot(game: any, name: string, width: number, height: number) {
  const g = new Stage(game), { renderer, camera, scene, traffic, light, humans, combat, effects, smoke } = game;
  game.begin({ x: -150, z: -700 }); game.pause();
  effects.bits.length = effects.scraps.length = smoke.puffs.length = 0; effects.flash.k = 0;
  const shot = SCENES[name](g), people = shot.people ?? [];
  light.set(shot.hour);
  renderer.setPixelRatio(1); renderer.setSize(width, height, false);
  camera.fov = shot.fov; camera.aspect = width / height; camera.updateProjectionMatrix();
  camera.position.set(...shot.eye); camera.lookAt(...shot.at);
  game.focus.set(shot.at[0], shot.at[1], shot.at[2]);
  const leash = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0x2a1a10 }));
  scene.add(leash);
  traffic.drawPeople = () => {
    traffic.dogs.begin();
    for (const p of people) {
      const y = p.y ?? g.ground(p.x, p.z), still = { grip: "fist", aim: 0, pitch: 0, kick: 0, swing: 0, reload: false, ...p.hold } as Hold;
      humans.draw(p.x, y, p.z, p.a, p.look, p.pose ?? "walk", p.phase ?? 0, p.go ?? 0, 0, p.hold || p.dog !== undefined ? still : undefined);
      if (p.dog === undefined) continue;
      const d = from(p, 1.0, 0.75), dy = g.ground(d.x, d.z), neck = from({ ...d, a: p.a }, 0.3, 0), h = humans.hand;
      traffic.dogs.draw(d.x, dy, d.z, p.a, 1.1, p.dog, 1);
      const mid = new THREE.Vector3((h.x + neck.x) / 2, (h.y + dy + 0.64) / 2 - 0.14, (h.z + neck.z) / 2);
      leash.geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(h.clone(), mid, new THREE.Vector3(neck.x, dy + 0.64, neck.z)), 16, 0.009, 5);
    }
    traffic.dogs.end();
  };
  const scrub = game.world.scrub;
  if (shot.bare) scrub.draw = () => { scrub.mesh.count = 0; };
  const armed = people.find((p) => p.hold);
  if (shot.gun && armed) {
    combat.index = (window as any).WEAPONS.findIndex((w: any) => w.id === shot.gun);
    const draw = combat.draw;
    // el arma se coloca en la mano recién dibujada: primero la persona, después el arma
    combat.draw = (h: any) => { humans.draw(armed.x, g.ground(armed.x, armed.z), armed.z, armed.a, armed.look, "walk", armed.phase, armed.go, 0, { grip: "two", aim: 0, pitch: 0, kick: 0, swing: 0, reload: false }); draw.call(combat, h, { heading: armed.a, low: 0 }, true); people.splice(people.indexOf(armed), 1); combat.draw = draw; };
  }
  game.draw();
  const color = png(renderer.domElement);

  const target = new THREE.WebGLRenderTarget(width, height, { depthTexture: new THREE.DepthTexture(width, height, THREE.FloatType) });
  renderer.setRenderTarget(target); renderer.render(scene, camera); renderer.setRenderTarget(null);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { depth: { value: target.depthTexture }, near: { value: camera.near }, far: { value: camera.far } }, depthTest: false,
    vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    // inverso de la distancia: sobre una cara plana varía en línea recta, así que solo se curva en las aristas
    fragmentShader: `varying vec2 at; uniform sampler2D depth; uniform float near, far;
      void main() { float d = texture2D(depth, at).r, w = clamp(near * (1.0 / near - d * (1.0 / near - 1.0 / far)), 0.0, 0.999999);
        vec3 p = fract(w * vec3(1.0, 255.0, 65025.0)); p -= vec3(p.yz / 255.0, 0.0); gl_FragColor = vec4(p, 1.0); }`,
  }));
  quad.frustumCulled = false;
  const flat = new THREE.Scene(); flat.add(quad);
  renderer.render(flat, camera);
  const depth = png(renderer.domElement);
  target.dispose(); scene.remove(leash); delete traffic.drawPeople; delete scrub.draw; scrub.at.set(Infinity, 0);
  return { color, depth };
}
