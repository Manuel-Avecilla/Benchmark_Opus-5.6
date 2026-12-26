import * as THREE from "three";
import { random } from "../core/math";
import type { Barrier } from "../map/compose";
import type { Terrain } from "./data";
import { Layer, type Solid } from "./layer";

/** Alto total, alto y grueso de la parte de obra, y metros por repetición, en el orden de tools/street.py. */
export const KINDS: { h: number; solid: number; thick: number; span: number; open?: boolean }[] = [
  { h: 3, solid: 0, thick: 0, span: 2 }, // malla de pista
  { h: 2, solid: 0.6, thick: 0.2, span: 2 }, // reja de recinto
  { h: 1.7, solid: 0.95, thick: 0.22, span: 2 }, // murete de jardín
  { h: 0.9, solid: 0, thick: 0, span: 1.6 }, // valla de juegos
  { h: 1.9, solid: 1.9, thick: 0.2, span: 3 }, // tapia encalada
  { h: 1.3, solid: 1.3, thick: 0.7, span: 2 }, // seto
  { h: 0.75, solid: 0, thick: 0, span: 2 }, // quitamiedos
  { h: 3.6, solid: 3.6, thick: 0.22, span: 4 }, // pantalla acústica de hormigón
  { h: 3.6, solid: 0.9, thick: 0.22, span: 4 }, // pantalla acústica transparente
  { h: 2.1, solid: 0.85, thick: 0.28, span: 2 }, // verja verde sobre ladrillo y banda blanca
  { h: 3.6, solid: 1.8, thick: 0.25, span: 2 }, // malla verde sobre muro de bloque
  { h: 1.9, solid: 0, thick: 0, span: 2 }, // malla baja de parque
  { h: 2, solid: 2, thick: 0.08, span: 3.2 }, // portón de cochera
  { h: 2, solid: 2, thick: 0.08, span: 1.1, open: true }, // puerta de parcela: cede al empujarla
  { h: 3.6, solid: 1.8, thick: 0.3, span: 3 }, // malla sobre muro de hormigón de la vía
  { h: 3, solid: 0, thick: 0, span: 1.2, open: true }, // puerta de malla de una pista
  { h: 2, solid: 0, thick: 0, span: 1.2, open: true }, // puerta de reja de un recinto, de una o más hojas
];
/** Medidas de un cerramiento. Si se le cambia el alto, la parte de obra crece con él. */
export const sizeOf = ({ k, h }: Pick<Barrier, "k" | "h">) => { const o = KINDS[k], by = h ? h / o.h : 1; return h ? { ...o, h, solid: o.solid * by } : o; };
const S = 64, CHUNK = 200;

function texture() {
  const c = document.createElement("canvas");
  c.width = S; c.height = S * KINDS.length;
  const g = c.getContext("2d")!, rnd = random(4);
  const bars = (row: number, step: number, w: number, from: number, colors: string[]) => { for (let x = 0, i = 0; x < S; x += step, i++) { g.fillStyle = colors[i % colors.length]; g.fillRect(x, row * S + from, w, S - from); } };
  const rail = (row: number, y: number, h: number, color: string) => { g.fillStyle = color; g.fillRect(0, row * S + y, S, h); };
  const masonry = (row: number, ratio: number, color: number) => {
    const y = Math.round(S * (1 - ratio));
    for (let i = y; i < S; i += 2) for (let x = 0; x < S; x += 2) { const v = color + rnd() * 14 | 0; g.fillStyle = `rgb(${v},${v - 5},${v - 14})`; g.fillRect(x, row * S + i, 2, 2); }
    rail(row, y, 3, "#b9a88f");
  };
  // malla: rombos y postes
  g.strokeStyle = "#5f7a66"; g.lineWidth = 1;
  for (let i = -S; i < S; i += 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + S, S); g.moveTo(i + S, 0); g.lineTo(i, S); g.stroke(); }
  bars(0, S, 4, 0, ["#3f5a48"]); rail(0, 0, 3, "#3f5a48"); rail(0, 61, 3, "#3f5a48");
  bars(1, 6, 2, 2, ["#2b332f"]); rail(1, 4, 3, "#2b332f"); rail(1, 38, 2, "#2b332f"); masonry(1, 0.3, 205);
  bars(2, 7, 2, 2, ["#26231f"]); rail(2, 3, 3, "#26231f"); masonry(2, 0.56, 226);
  bars(3, 8, 5, 6, ["#c8452f", "#e0a92e", "#3b7fb5", "#5a9a4a"]); rail(3, 14, 5, "#b98a55"); rail(3, 48, 5, "#b98a55");
  masonry(4, 1, 222); g.fillStyle = "rgba(120,104,84,0.35)"; for (let i = 0; i < 26; i++) g.fillRect(rnd() * S, 4 * S + 40 + rnd() * 24, 2 + rnd() * 5, 2);
  for (let i = 0; i < S; i += 4) for (let x = 0; x < S; x += 4) { const v = 34 + rnd() * 38; g.fillStyle = `rgb(${v * 0.72 | 0},${v * 1.35 | 0},${v * 0.5 | 0})`; g.fillRect(x, 5 * S + i, 4, 4); }
  bars(6, 32, 5, 20, ["#7d8386"]); rail(6, 3, 24, "#a9afb1"); rail(6, 9, 3, "#7b8184"); rail(6, 18, 3, "#7b8184");
  // pantallas acústicas: hormigón entre postes de acero, y paño transparente con las rayas que ven las aves
  const steel = (row: number) => { g.fillStyle = "#8b9296"; g.fillRect(0, row * S, 3, S); g.fillStyle = "#6c7377"; g.fillRect(3, row * S, 1, S); };
  masonry(7, 1, 176); for (const y of [16, 32, 48]) rail(7, y, 1, "#8f8a80"); steel(7);
  for (let y = 5; y < 48; y += 5) rail(8, y, 1, "#b9c8cb");
  rail(8, 0, 2, "#8b9296"); masonry(8, 0.25, 176); steel(8);
  const blocks = (row: number, from: number, color: string, joint: string, w: number, h: number) => { rail(row, from, S - from, color); g.fillStyle = joint; for (let y = from, r = 0; y < S; y += h, r++) { g.fillRect(0, row * S + y, S, 1); for (let x = r % 2 ? w / 2 : 0; x < S; x += w) g.fillRect(x, row * S + y, 1, h); } };
  bars(9, 7, 2, 1, ["#1f6b4a"]); rail(9, 4, 2, "#1f6b4a"); rail(9, 34, 2, "#1f6b4a"); blocks(9, 38, "#a5492f", "#8a3b26", 8, 3); rail(9, 53, 11, "#e6e2d8");
  const mesh = (row: number, to: number) => { g.save(); g.beginPath(); g.rect(0, row * S, S, to); g.clip(); g.strokeStyle = "#2f7a56"; for (let i = -S; i < S; i += 6) { g.beginPath(); g.moveTo(i, row * S); g.lineTo(i + S, row * S + S); g.moveTo(i + S, row * S); g.lineTo(i, row * S + S); g.stroke(); } g.restore(); bars(row, S, 3, 0, ["#1f5f42"]); rail(row, 0, 2, "#1f5f42"); };
  // portón y puerta: chapa pintada con cuarterones y su marco claro
  const leaf = (row: number, color: string, dark: string, step: number) => { rail(row, 0, S, color); g.fillStyle = dark; for (let x = 0; x < S; x += step) g.fillRect(x, row * S + 6, 1, S - 10); rail(row, 5, 2, dark); rail(row, 34, 2, dark); g.fillStyle = "#e4ddcf"; g.fillRect(0, row * S, 3, S); g.fillRect(S - 3, row * S, 3, S); };
  leaf(12, "#5b4a3d", "#3f332a", 5); leaf(13, "#54463b", "#372d26", 9); g.fillStyle = "#c9b27a"; g.fillRect(48, 13 * S + 30, 5, 4);
  mesh(14, 32); masonry(14, 0.5, 186); g.fillStyle = "#9b978d"; g.fillRect(0, 14 * S + 32, 1, 32); mesh(10, 32); blocks(10, 32, "#c9ad84", "#a98f69", 16, 6); mesh(11, S);
  // puertas de malla y de reja: la hoja, con su bastidor y su cerradura
  const frame = (row: number, color: string) => { rail(row, 0, 4, color); rail(row, 58, 4, color); rail(row, 30, 3, color); g.fillStyle = color; g.fillRect(0, row * S, 4, S); g.fillRect(S - 4, row * S, 4, S); g.fillStyle = "#c9b27a"; g.fillRect(52, row * S + 28, 6, 7); };
  g.save(); g.beginPath(); g.rect(0, 15 * S, S, S); g.clip(); g.strokeStyle = "#5f7a66";
  for (let i = -S; i < S; i += 12) { g.beginPath(); g.moveTo(i, 15 * S); g.lineTo(i + S, 16 * S); g.moveTo(i + S, 15 * S); g.lineTo(i, 16 * S); g.stroke(); }
  g.restore(); frame(15, "#3f5a48");
  bars(16, 9, 3, 0, ["#2b332f"]); frame(16, "#2b332f");
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter;
  t.anisotropy = 4;
  return t;
}

/** Cerramientos: una malla por zona de 200 m, con sus colisiones. */
export function fenceLayer(terrain: Terrain, walls: Solid) {
  const rows = KINDS.length, mat = new THREE.MeshLambertMaterial({ map: texture(), alphaTest: 0.4, side: THREE.DoubleSide });
  // las dos caras se iluminan con la normal guardada
  mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;"); };
  // cada tramo largo cae en la zona de su primer punto
  const zone = ({ p }: Barrier) => `${Math.floor(p[0] / 10 / CHUNK)},${Math.floor(p[1] / 10 / CHUNK)}`;
  const points = ({ p }: Barrier) => Array.from({ length: p.length / 2 }, (_, i): [number, number] => [p[2 * i] / 10, p[2 * i + 1] / 10]);
  return new Layer<Barrier>(walls, zone, points, (list, wall) => {
    const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [];
    for (const f of list) {
      const { k: kind, p } = f, k = sizeOf(f);
      let run = 0;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const x0 = p[i] / 10, z0 = p[i + 1] / 10, dx = p[i + 2] / 10 - x0, dz = p[i + 3] / 10 - z0, len = Math.hypot(dx, dz);
        if (len < 0.05) continue;
        const g0 = terrain.bare(x0, z0), g1 = terrain.bare(x0 + dx, z0 + dz);
        // con tope de altura: la pasarela y los puentes cruzan por encima
        if (!k.open) wall(x0, z0, x0 + dx, z0 + dz, Math.min(g0, g1) - 2, Math.max(g0, g1) + Math.max(2, f.h ?? 0), (g0 + g1) / 2 + k.solid);
        const n = Math.ceil(len / 8), nx = -dz / len, nz = dx / len;
        for (let s = 0; s < n; s++) {
          const ax = x0 + (dx * s) / n, az = z0 + (dz * s) / n, bx = x0 + (dx * (s + 1)) / n, bz = z0 + (dz * (s + 1)) / n;
          const ya = terrain.height(ax, az) - 0.05, yb = terrain.height(bx, bz) - 0.05, u0 = run / k.span, u1 = (run += len / n) / k.span;
          const quad = (off: number, y0: number, y1: number, v0: number, v1: number, side: number) => {
            const o = pos.length / 3, ox = nx * off, oz = nz * off;
            pos.push(ax + ox, ya + y0, az + oz, bx + ox, yb + y0, bz + oz, bx + ox, yb + y1, bz + oz, ax + ox, ya + y1, az + oz);
            uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
            for (let q = 0; q < 4; q++) nor.push(nx * side, 0.3, nz * side);
            idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
          };
          // en v, la fila 0 está arriba; medio píxel de margen para no mezclar filas
          const v = (h: number) => (rows - 1 - kind + Math.min(0.992, Math.max(0.008, h / k.h))) / rows;
          if (k.solid < k.h) quad(0, k.solid, k.h, v(k.solid), v(k.h), 1);
          if (k.solid) {
            quad(k.thick / 2, 0, k.solid, v(0), v(k.solid - 0.06), 1);
            quad(-k.thick / 2, 0, k.solid, v(0), v(k.solid - 0.06), -1);
            const o = pos.length / 3, t = k.thick / 2;
            pos.push(ax + nx * t, ya + k.solid, az + nz * t, bx + nx * t, yb + k.solid, bz + nz * t, bx - nx * t, yb + k.solid, bz - nz * t, ax - nx * t, ya + k.solid, az - nz * t);
            for (let q = 0; q < 4; q++) { uv.push(0.5, v(k.solid - 0.05)); nor.push(0, 1, 0); }
            idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
          }
        }
      }
    }
    if (!pos.length) return [];
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.limit = 300; mesh.userData.own = true;
    return [mesh];
  });
}
