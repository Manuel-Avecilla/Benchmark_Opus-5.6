import * as THREE from "three";
import type { Sound } from "../core/audio";
import * as beibi from "../world/beibi";
import * as lacaka from "../world/lacaka";
import { fill, TEXT, words } from "../world/prints";
import { axis, toWorld, type Venue, type VenueId, VENUES, WAY } from "../world/venues";
import type { Effects } from "./effects";
import type { Loot } from "./loot";
import type { Police } from "./police";

/** Daño que aguanta (cinco balas de pistola), dinero que guarda, segundos hasta que lo arreglan y los que suena su alarma. A ojo. */
const TOUGH = 170, CASH: [number, number] = [300, 650], REPAIR = 300, RING = 25;
/** Frente del cajero (ancho, base y alto, en metros) y a cuánto de él tiene que dar la bala. */
const W = 0.88, Y = 0.88, H = 0.96, DEEP = 0.45;
/** Metros a los que alcanza una explosión, y a los que tiene que estar el jugador para que vengan a arreglarlo. */
const BLAST = 4, AWAY = 40;

export interface Cashpoint { v: Venue; /** Está dentro del local. */ inside: boolean; x: number; y: number; z: number; /** Hacia dónde mira. */ nx: number; nz: number; hurt: number; /** Lo que le queda roto. */ broken: number }

/** Cajeros automáticos, dentro y en la fachada: a tiros se revientan y sueltan los billetes. */
export class Cashpoints {
  readonly list: Cashpoint[];
  readonly group = new THREE.Group();
  /** Ha reventado uno. */
  onBurst: (c: Cashpoint) => void = () => {};
  private mesh: THREE.Mesh; private ringing = 0; private last: Cashpoint | null = null;

  constructor(private loot: Loot, private police: Police, private sound: Sound, private effects: Effects) {
    const pos: number[] = [];
    this.list = VENUES.flatMap((v) => (v.atms ?? []).map(([x, z, to]) => {
      const [dx, dz] = typeof to === "string" ? WAY[to] : to, at = toWorld(v, x, z), a = toWorld(v, x - (dz * W) / 2, z + (dx * W) / 2), b = toWorld(v, x + (dz * W) / 2, z - (dx * W) / 2), lo = v.level + Y, hi = lo + H;
      for (const [q, y] of [[a, lo], [b, lo], [b, hi], [a, lo], [b, hi], [a, hi]] as const) pos.push(q.x, y, q.z);
      const [ux, uz] = axis(v, 0), [wx, wz] = axis(v, 1);
      return { v, inside: x > 0 && z > 0 && x < v.size[0] && z < v.size[1], x: at.x, y: lo + H / 2, z: at.z, nx: ux * dx + wx * dz, nz: uz * dx + wz * dz, hurt: 0, broken: 0 };
    }));
    const geo = new THREE.BufferGeometry(), map = new THREE.CanvasTexture(faces());
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(this.list.length * 12), 2));
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map })); this.group.add(this.mesh); this.paint();
  }

  /** Pantalla encendida o destrozada. */
  private paint() {
    const uv = this.mesh.geometry.attributes.uv;
    this.list.forEach((c, i) => { const u = c.broken > 0 ? 0.5 : 0, row = SCREENS.findIndex(([id]) => id === c.v.id), n = SCREENS.length; [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]].forEach(([a, b], j) => uv.setXY(i * 6 + j, u + a / 2, 1 - (row + 1 - b) / n)); });
    uv.needsUpdate = true;
  }

  reset(fresh: boolean) { this.ringing = 0; if (fresh) { for (const c of this.list) c.hurt = c.broken = 0; this.paint(); } }
  get bell() { return this.ringing > 0 ? this.last : null; }
  /** El que tiene delante, si funciona. */
  facing(x: number, z: number) { return this.list.find((c) => !c.broken && Math.hypot(c.x + c.nx - x, c.z + c.nz - z) < 1.6) ?? null; }

  /** Una bala da en un muro: si ahí hay un cajero y viene de frente, le hace daño. */
  hit(x: number, y: number, z: number, d: { x: number; z: number }, damage: number) {
    const c = this.list.find((c) => {
      const dx = x - c.x, dz = z - c.z, out = dx * c.nx + dz * c.nz;
      return Math.abs(out) < DEEP && Math.hypot(dx - c.nx * out, dz - c.nz * out) < W / 2 + 0.12 && Math.abs(y - c.y) < H / 2 + 0.25 && d.x * c.nx + d.z * c.nz < 0;
    });
    if (!c) return false;
    this.effects.sparks(x + c.nx * 0.05, y, z + c.nz * 0.05, 6); this.sound.impact("chapa", { x, z });
    this.harm(c, damage);
    return true;
  }
  blast(x: number, y: number, z: number) { for (const c of this.list) if (Math.hypot(c.x - x, c.y - y, c.z - z) < BLAST && (x - c.x) * c.nx + (z - c.z) * c.nz > -0.3) this.harm(c, TOUGH); }

  private harm(c: Cashpoint, damage: number) {
    if (c.broken || (c.hurt += damage) < TOUGH) return;
    c.broken = REPAIR; c.hurt = 0; this.ringing = RING; this.last = c; this.paint();
    const x = c.x + c.nx * 0.2, z = c.z + c.nz * 0.2;
    this.effects.glass(x, c.y + 0.2, z, 18); this.effects.sparks(x, c.y, z, 16); this.effects.volt(x, c.y, z, 8); for (let i = 0; i < 4; i++) this.effects.dust(x, c.y + i * 0.1, z, 0.3);
    this.sound.glass(c); this.sound.spark();
    this.loot.drop(c.x + c.nx * 0.45, c.v.level + 0.4, c.z + c.nz * 0.45, Math.round((CASH[0] + Math.random() * (CASH[1] - CASH[0])) / 5) * 5, 5, c.nx * 1.6, c.nz * 1.6);
    this.police.crime("cajero"); this.onBurst(c);
  }

  update(dt: number, p: { x: number; z: number }) {
    this.ringing -= dt;
    let fixed = false;
    for (const c of this.list) if (c.broken) {
      const far = Math.hypot(c.x - p.x, c.z - p.z);
      c.broken = Math.max(far < AWAY ? 0.1 : 0, c.broken - dt);
      if (!c.broken) fixed = true;
      // los cables sueltos siguen chispeando
      else if (far < 25 && Math.random() < dt * 0.8) this.effects.volt(c.x + c.nx * 0.08, c.y - 0.1, c.z + c.nz * 0.08, 3);
    }
    if (fixed) this.paint();
  }
}

/** Lo que se lee en los cajeros de cada banco. */
const SCREENS: [VenueId, (g: CanvasRenderingContext2D) => void][] = [["beibi", beibi.screen], ["lacaka", lacaka.screen]];

/** Una fila por banco, con los dos frentes: funcionando y reventado. */
function faces() {
  const c = document.createElement("canvas"), g = c.getContext("2d")!; c.width = 768; c.height = 420 * SCREENS.length; g.textAlign = "center"; g.textBaseline = "middle";
  const body = () => {
    fill("#c3c8cc")(g, 384, 420); g.strokeStyle = "#8d9499"; g.lineWidth = 4; g.strokeRect(2, 2, 380, 416);
    g.fillStyle = "#23262b"; g.fillRect(24, 22, 236, 176);
    g.fillStyle = "#2a2d33"; g.fillRect(282, 34, 80, 20); g.fillStyle = "#3fd07a"; g.fillRect(286, 58, 72, 5); words(g, "tarjeta", 322, 78, 18, "#33373d", TEXT);
    g.fillStyle = "#2a2d33"; g.fillRect(282, 110, 80, 12); words(g, "recibo", 322, 136, 18, "#33373d", TEXT);
    g.fillStyle = "#8f969b"; g.fillRect(96, 216, 192, 116); for (let i = 0; i < 12; i++) { const x = 104 + (i % 4) * 46, y = 222 + Math.floor(i / 4) * 36; g.fillStyle = i % 4 === 3 ? ["#d0453a", "#e2b43a", "#3d9a55"][Math.floor(i / 4)] : "#e9ecee"; g.fillRect(x, y, 39, 29); if (i % 4 < 3) words(g, String(Math.floor(i / 4) * 3 + (i % 4) + 1), x + 20, y + 16, 21, "#22262b", TEXT); }
    g.fillStyle = "#6e767c"; g.fillRect(56, 350, 272, 48); g.fillStyle = "#1a1c20"; g.fillRect(68, 364, 248, 18);
  };
  SCREENS.forEach(([, screen], i) => {
    g.save(); g.translate(0, 420 * i); g.beginPath(); g.rect(0, 0, 384, 420); g.clip(); body(); g.translate(34, 32); screen(g); g.restore();
    g.save(); g.translate(384, 420 * i); g.beginPath(); g.rect(0, 0, 384, 420); g.clip(); body();
    g.fillStyle = "#08090b"; g.fillRect(34, 32, 216, 156); g.strokeStyle = "#7f98a8"; g.lineWidth = 2;
    for (let i = 0; i < 13; i++) { const a = i * 0.483, l = 60 + ((i * 37) % 70); g.beginPath(); g.moveTo(128, 104); g.lineTo(128 + Math.cos(a) * l * 0.5, 104 + Math.sin(a + 0.12) * l * 0.5); g.lineTo(128 + Math.cos(a + 0.1) * l, 104 + Math.sin(a) * l); g.stroke(); }
    for (const [x, y] of [[128, 104], [205, 60], [330, 190], [70, 255], [180, 300], [300, 260], [340, 330]]) { g.fillStyle = "#e4e7e8"; g.beginPath(); g.arc(x, y, 15, 0, 7); g.fill(); g.fillStyle = "#0c0d10"; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); }
    // la boca de los billetes, abierta a la fuerza
    g.fillStyle = "#0b0c0e"; g.beginPath(); g.moveTo(40, 344); g.lineTo(120, 332); g.lineTo(250, 340); g.lineTo(346, 336); g.lineTo(336, 408); g.lineTo(200, 398); g.lineTo(60, 412); g.fill(); g.strokeStyle = "#8d9499"; g.lineWidth = 5; g.stroke();
    for (const [x, a] of [[110, 0.2], [190, -0.15], [262, 0.35]]) { g.save(); g.translate(x, 372); g.rotate(a); g.fillStyle = "#8fbf7e"; g.fillRect(-28, -9, 56, 18); g.fillStyle = "#5f9a55"; g.fillRect(-8, -9, 16, 18); g.restore(); }
    for (const [x, c] of [[150, "#c23a2e"], [210, "#d9b04a"], [226, "#3a66b0"]] as const) { g.strokeStyle = c; g.lineWidth = 4; g.beginPath(); g.moveTo(x, 190); g.quadraticCurveTo(x + 18, 230, x - 8, 262); g.stroke(); }
    g.restore();
  });
  return c;
}
