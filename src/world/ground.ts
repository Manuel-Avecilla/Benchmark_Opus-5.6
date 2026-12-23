import * as THREE from "three";
import { Surface, type GroundData } from "./data";

/** Suelo de un sector. Los vértices llegan en centímetros (int16) y se escalan con la matriz del objeto. */
export function groundMesh(d: GroundData, material: THREE.Material) {
  const raw = new Int16Array(d.vertices), bytes = new Uint8Array(d.vertices);
  const layer = new Uint8Array(d.count), tint = new Uint8Array(d.count * 3), pos = new Int16Array(d.count * 4);
  for (let i = 0; i < d.count; i++) {
    const cls = raw[i * 6 + 3], c = i * 12 + 8;
    pos.set([raw[i * 6], raw[i * 6 + 1], raw[i * 6 + 2], 0], i * 4);
    layer[i] = cls;
    for (let k = 0; k < 3; k++) {
      const real = bytes[c + k];
      // el terreno y las pistas toman su tono de la ortofoto; el césped, solo en parte; el resto, el de su textura
      tint[i * 3 + k] = cls === Surface.Base || cls === Surface.Pitch ? Math.min(255, real * 1.25 + 12) : cls === Surface.Grass ? Math.min(255, 150 + real * 0.6) : 255;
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
  return mesh;
}
