import * as THREE from "three";
import { Surface, type GroundData } from "./data";
import { groundLayer } from "./textures";

/** Suelo de un sector. Los vértices llegan en centímetros (int16) y se escalan con la matriz del objeto. */
export function groundMesh(d: GroundData, material: THREE.Material) {
  const raw = new Int16Array(d.vertices), bytes = new Uint8Array(d.vertices);
  const layer = new Uint8Array(d.count), tint = new Uint8Array(d.count * 3), pos = new Int16Array(d.count * 4);
  for (let i = 0; i < d.count; i++) {
    const cls = raw[i * 6 + 3], c = i * 12 + 8;
    pos.set([raw[i * 6], raw[i * 6 + 1], raw[i * 6 + 2], 0], i * 4);
    layer[i] = groundLayer(cls, bytes[c + 3]);
    // donde la foto es verde, el césped se aviva; donde está agostado, se queda pajizo
    const green = Math.max(0, bytes[c + 1] - bytes[c]) * 1.5 + (bytes[c + 1] >= bytes[c] ? 12 : 0);
    for (let k = 0; k < 3; k++) {
      const real = bytes[c + k];
      // el terreno, el césped y las pistas toman su tono de la ortofoto; el resto, el de su textura; marcas y bordillos traen el suyo
      tint[i * 3 + k] = cls === Surface.Base || cls === Surface.Pitch ? Math.min(255, real * 1.25 + 12) : cls === Surface.Grass ? Math.min(255, ((real + (k === 1 ? green : 0)) * 1.35 + 14) * (k === 2 ? 0.66 : 1)) : cls === Surface.Yard ? Math.min(250, (real * 0.75 + (bytes[c] + bytes[c + 1] + bytes[c + 2]) * 0.083) * 1.2 + 6) : cls === Surface.Paint || cls === Surface.Kerb ? real : 255;
    }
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
