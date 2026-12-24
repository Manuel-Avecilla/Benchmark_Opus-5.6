import * as THREE from "three";
import { random } from "../core/math";
import type { Walls } from "./collision";
import type { WorldInfo } from "./data";

const SERIF = 'Rockwell, "Roboto Slab", Georgia, serif', SANS = '"Trebuchet MS", sans-serif';

function drawing(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d")!);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** Muros de entrada, letras sobre fachada y murales de las pantallas acústicas. */
export function lettering(info: WorldInfo, walls: Walls) {
  const group = new THREE.Group();
  // cada muro tiene su color; las letras miran al lado desde el que se lee de a hacia b
  for (const s of info.landmarks.letters) {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], len = Math.hypot(dx, dz);
    const map = drawing(512, 128, (g) => {
      g.fillStyle = s.c; g.fillRect(0, 0, 512, 128);
      g.fillStyle = "#1c1816"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `900 76px ${SERIF}`;
      g.fillText(s.t, 256, s.s ? 52 : 60, 470);
      if (s.s) { g.font = `700 20px ${SERIF}`; g.fillText(s.s, 420, 106, 150); }
    });
    const front = new THREE.MeshLambertMaterial({ map }), plain = new THREE.MeshLambertMaterial({ color: s.c });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, s.h + 0.6, 0.6), [plain, plain, plain, plain, front, plain]);
    mesh.position.set((s.a[0] + s.b[0]) / 2, s.y + s.h / 2 - 0.3, (s.a[1] + s.b[1]) / 2);
    mesh.rotation.y = Math.atan2(-dz, dx);
    mesh.castShadow = mesh.receiveShadow = true;
    walls.add(s.a[0], s.a[1], s.b[0], s.b[1]);
    group.add(mesh);
  }
  for (const w of info.words) {
    const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], len = Math.hypot(dx, dz), W = Math.max(64, Math.round((64 * len) / w.h));
    const map = drawing(W, 64, (g) => { g.fillStyle = w.c; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `700 52px ${SANS}`; g.fillText(w.t, W / 2, 34, W - 4); });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(len, w.h), new THREE.MeshLambertMaterial({ map, alphaTest: 0.35 }));
    mesh.position.set((w.a[0] + w.b[0]) / 2, w.y + w.h / 2, (w.a[1] + w.b[1]) / 2);
    mesh.rotation.y = Math.atan2(-dz, dx);
    group.add(mesh);
  }
  group.add(murals(info.murals));
  return group;
}

const MURALS = 4;
/** Pinturas inventadas: solo imitan que las pantallas están pintadas, no las obras reales. */
function murals(list: WorldInfo["murals"]) {
  const W = 192, H = 64, rnd = random(31);
  const map = drawing(W, H * MURALS, (g) => {
    const SETS = [["#2c5f8a", "#e8b23a", "#d8573c", "#f1e8d4"], ["#3d7a55", "#efc9a0", "#8a3d5c", "#2a2f45"], ["#7a4a8c", "#5bb0b8", "#f0d35a", "#33303a"], ["#c9502f", "#f3e3c0", "#2f7f86", "#20242e"]];
    SETS.forEach(([back, ...inks], k) => {
      const y = k * H;
      g.save(); g.beginPath(); g.rect(0, y, W, H); g.clip();
      g.fillStyle = back; g.fillRect(0, y, W, H);
      for (let i = 0; i < 9; i++) {
        g.fillStyle = g.strokeStyle = inks[i % 3]; g.lineWidth = 3 + rnd() * 5;
        const x = i * 30 + rnd() * 14, r = 9 + rnd() * 20;
        g.beginPath();
        if (i % 3 === 0) { g.arc(x, y + 34, r, 0, 6.3); g.fill(); }
        else if (i % 3 === 1) { g.moveTo(x - r, y + H); g.lineTo(x, y + 8 + rnd() * 14); g.lineTo(x + r, y + H); g.fill(); }
        else { g.moveTo(x - 34, y + 20 + rnd() * 24); g.bezierCurveTo(x - 10, y - 8, x + 12, y + 76, x + 40, y + 20); g.stroke(); }
      }
      g.restore();
    });
  });
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  list.forEach(([ax, az, ay, bx, bz, by], i) => {
    const len = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / len, nz = (bx - ax) / len;
    // una pintura por paño y cara, a ras de la pantalla
    const n = Math.max(1, Math.round(len / 7));
    for (const side of [1, -1]) for (let k = 0; k < n; k++) {
      const row = (i + k + (side > 0 ? 0 : 2)) % MURALS, b = pos.length / 3, o = 0.14 * side;
      const at = (t: number, h: number) => pos.push(ax + (bx - ax) * t + nx * o, ay + (by - ay) * t + h, az + (bz - az) * t + nz * o);
      const s = (k + 0.06) / n, e = (k + 0.94) / n, [p, q] = side > 0 ? [s, e] : [e, s];
      at(p, 0.2); at(q, 0.2); at(q, 2.5); at(p, 2.5);
      const v0 = 1 - (row + 0.98) / MURALS, v1 = 1 - (row + 0.02) / MURALS;
      uv.push(0, v0, 1, v0, 1, v1, 0, v1);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map }));
}
