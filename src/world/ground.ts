import * as THREE from "three";
import { Surface, type GroundData } from "./data";
import { OWN } from "../map/repave";
import { groundLayer, MEAN, Tex } from "./textures";

/** Texturas lisas que hacen de otra cuando se le cambia el color: las que ya vienen teñidas o son demasiado oscuras. */
const SMOOTH: Partial<Record<number, Tex>> = { [Surface.Water]: Tex.Pitch, [Surface.Track]: Tex.Pitch, [Surface.Cycle]: Tex.Pitch };
/** Capa y tinte con los que un suelo queda del color pedido. */
export function dye(cls: Surface, variant: number, color: number[]): { layer: number; tint: number[] } {
  let layer = SMOOTH[cls] ?? groundLayer(cls, variant);
  if (cls === Surface.Asphalt && color.some((v, k) => v > MEAN[layer][k] * 1.05)) layer = Tex.YardPlain;
  return { layer, tint: color.map((v, k) => Math.min(255, (v / MEAN[layer][k]) * 255)) };
}

/** Suelo de un sector. Los vértices llegan en centímetros (int16) y se escalan con la matriz del objeto. */
export function groundMesh(d: GroundData, material: THREE.Material) {
  const raw = new Int16Array(d.vertices), bytes = new Uint8Array(d.vertices);
  const layer = new Uint8Array(d.count), tint = new Uint8Array(d.count * 3), pos = new Int16Array(d.count * 4);
  for (let i = 0; i < d.count; i++) {
    const cls = raw[i * 6 + 3] & ~OWN, c = i * 12 + 8;
    pos.set([raw[i * 6], raw[i * 6 + 1], raw[i * 6 + 2], 0], i * 4);
    if (raw[i * 6 + 3] & OWN) { const own = dye(cls, bytes[c + 3], [bytes[c], bytes[c + 1], bytes[c + 2]]); layer[i] = own.layer; tint.set(own.tint, i * 3); continue; }
    const [r, g, b] = [bytes[c], bytes[c + 1], bytes[c + 2]], grey = (r + g + b) / 3, wild = cls === Surface.Water && r < 255;
    // canal y lagunas: traen su color y van sobre una textura lisa; el azul es solo de las piscinas
    layer[i] = groundLayer(wild ? Surface.Pitch : cls, bytes[c + 3]);
    // el terreno, el césped y las pistas toman su tono de la ortofoto; el resto, el de su textura; marcas y bordillos traen el suyo
    const tone = (real: number, k: number) => {
      if (cls === Surface.Grass) return g >= r - 3 ? [real * 1.2 + 6, real * 1.32 + 12, real * 0.86][k] : [real * 1.2 + 4, real * 1.28 + 6, real * 0.82][k]; // el agostado se queda pajizo
      if (cls === Surface.Pitch) return real * 1.25 + 12;
      if (cls === Surface.Base) return grey + (real - grey) * 1.1 + grey * 0.25 + 12;
      if (cls === Surface.Yard) return (real * 0.75 + grey * 0.25) * 1.12 + 4;
      if (cls === Surface.Asphalt && bytes[c + 3] === 4) return [186, 183, 176][k]; // aparcamiento de hormigón
      return cls === Surface.Paint || cls === Surface.Kerb || wild ? real : 255;
    };
    [r, g, b].forEach((real, k) => { tint[i * 3 + k] = Math.max(0, Math.min(255, tone(real, k))); });
  }
  const g = new THREE.BufferGeometry();
  const inter = new THREE.InterleavedBuffer(pos, 4);
  g.setAttribute("position", new THREE.InterleavedBufferAttribute(inter, 3, 0));
  g.setAttribute("layer", new THREE.BufferAttribute(layer, 1));
  g.setAttribute("tint", new THREE.BufferAttribute(tint, 3, true));
  g.setIndex(new THREE.BufferAttribute(d.index, 1));
  const mesh = new THREE.Mesh(g, material);
  mesh.scale.setScalar(0.01);
  mesh.receiveShadow = true;
  // marcas y bordillos vienen al final de la lista: de lejos no se distinguen y se dejan sin dibujar
  const cls = (i: number) => raw[d.index[i] * 6 + 3];
  let plain = d.index.length;
  while (plain > 0 && (cls(plain - 3) === Surface.Paint || cls(plain - 3) === Surface.Kerb)) plain -= 3;
  mesh.userData.plain = plain;
  return mesh;
}
