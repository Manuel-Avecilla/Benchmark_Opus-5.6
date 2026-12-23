import { Tex } from "./textures";

/** Fachada de una promoción. Módulos de `step` metros; uno de cada `every` es terraza (`bay`). */
export interface Look {
  /** Colores de muro; con varios, cada portal o casa toma uno. */
  wall: string[];
  win: Tex; step: number;
  bay?: Tex; bayWall?: string; every?: number; /** Vuelo de la terraza en metros. */ out?: number;
  /** Testeros ciegos (caras norte y sur) con franja de celosía. */
  side?: string[];
  ground: Tex; groundWall?: string; shops?: boolean;
  /** Color de la cornisa o del pretil. */
  trim?: string;
  /** Casetones de escalera en la cubierta. */
  caps?: string;
  gable?: boolean;
}

const HOUSE = { step: 5.5, win: Tex.HouseUp, ground: Tex.HouseGarage };

export const LOOKS: Record<string, Look> = {
  // bloques y torres
  verdiblanco: { wall: ["#1f7d60", "#1f7d60", "#1f7d60", "#8a7358", "#9c3f3c", "#d9c38c"], win: Tex.Strips, step: 5, bay: Tex.Glazed, every: 3, ground: Tex.Strips, caps: "#e8e4dc" },
  torre_verde: { wall: ["#cdb88f", "#cdb88f", "#c3b083"], win: Tex.WinSmall, step: 4, bay: Tex.DarkBay, every: 3, side: ["#1f8a63", "#1f8a63", "#b3a56a"], ground: Tex.BlockPortal, trim: "#1f8a63", caps: "#cbb78f" },
  salmon: { wall: ["#e0a88c", "#dda186"], win: Tex.WinPanel, step: 4, bay: Tex.Awning, every: 4, out: 0.7, ground: Tex.BlockPortal, caps: "#f0ebe6" },
  torre_burdeos: { wall: ["#8e2f40", "#8e2f40", "#94364a"], win: Tex.WinSmall, step: 4, bay: Tex.Glazed, bayWall: "#c9b9b4", every: 3, ground: Tex.BlockPortal, caps: "#a33a48" },
  torre_rosa: { wall: ["#c39a86"], win: Tex.WinSmall, step: 4.5, bay: Tex.Glazed, bayWall: "#5b4643", every: 2, out: 0.8, ground: Tex.DarkBase, groundWall: "#8f7466", caps: "#d8a072" },
  blanco: { wall: ["#eceae6"], win: Tex.WinSmall, step: 4.5, bay: Tex.Glazed, bayWall: "#b9a59b", every: 3, ground: Tex.BlockPortal, shops: true, caps: "#f3f1ec" },
  blanco_bajo: { wall: ["#efece6"], win: Tex.BlockUp, step: 5, bay: Tex.Glazed, bayWall: "#efece6", every: 3, out: 0.6, ground: Tex.BlockPortal, shops: true, caps: "#f3f1ec" },
  crema: { wall: ["#e3d3b2", "#e6d9bf", "#dfbf98"], win: Tex.BlockUp, step: 5, bay: Tex.OpenBay, every: 4, ground: Tex.BlockPortal, shops: true, caps: "#f0ebe0" },
  bicolor: { wall: ["#ddd6cc", "#c98f6b", "#ddd6cc", "#cf8a5c"], win: Tex.BlockUp, step: 5, bay: Tex.Glazed, every: 3, ground: Tex.BlockPortal, shops: true, caps: "#f0ede6" },
  espana: { wall: ["#ddcfae", "#ddcfae", "#e4d8bb", "#b9795a"], win: Tex.BlockUp, step: 5, bay: Tex.OpenBay, every: 3, ground: Tex.BlockPortal, groundWall: "#c08a66", shops: true, trim: "#b9795a" },
  ladrillo_galerias: { wall: ["#bf8468"], win: Tex.BrickUp, step: 5, bay: Tex.Glazed, bayWall: "#dedbd6", every: 3, out: 0.8, ground: Tex.BrickPortal, caps: "#f0ede8" },
  ladrillo_oscuro: { wall: ["#a86f5b"], win: Tex.BrickUpB, step: 5, bay: Tex.DarkBay, every: 2, out: 0.7, ground: Tex.BrickPortal, caps: "#b87058" },
  ladrillo_bandas: { wall: ["#b5644a"], win: Tex.BrickUp, step: 5, bay: Tex.Glazed, bayWall: "#e9e5df", every: 3, ground: Tex.BrickPortal, caps: "#efece6" },
  avenida: { wall: ["#bf7a62"], win: Tex.BrickUp, step: 5, bay: Tex.OpenBay, every: 3, out: 0.8, ground: Tex.BrickPortal, groundWall: "#9c5a46", shops: true, caps: "#eeeae4" },
  cinequinto: { wall: ["#cf7050"], win: Tex.BlockUp, step: 5, bay: Tex.DarkBay, every: 2, ground: Tex.DarkBase, groundWall: "#55504c", caps: "#ecebe8" },
  parroquia: { wall: ["#bd7a5e"], win: Tex.Plain, step: 6, ground: Tex.TallWindow, trim: "#e6ded0" },
  hacienda: { wall: ["#f6f4ee"], win: Tex.HouseUp, step: 6, ground: Tex.HouseDoor, gable: true },
  pabellon: { wall: ["#ead08e"], win: Tex.Pavilion, step: 5, ground: Tex.Pavilion, gable: true },
  // viviendas en hilera y chalés
  casa_blanca: { ...HOUSE, wall: ["#f5f2ea", "#f5f2ea", "#f2ede0"] },
  casa_mixta: { ...HOUSE, wall: ["#f3efe4", "#ecd9a8", "#e6c27c", "#e9c9c4", "#f3efe4", "#d79a72", "#ece2cb"], win: Tex.WinRed, ground: Tex.HouseDoor },
  casa_beis: { ...HOUSE, wall: ["#ecd9b4", "#e8cfa3", "#efe0c4"], win: Tex.HouseUpB },
  casa_salmon: { ...HOUSE, wall: ["#ebbfa6", "#e8b79c", "#edc6b0"] },
  casa_ladrillo: { ...HOUSE, wall: ["#cc8a70", "#c98268"], win: Tex.BrickTrim },
  casa_albero: { ...HOUSE, wall: ["#ebb060", "#e8a855", "#edc27e"], win: Tex.HouseUpB },
  casa_teja_roja: { ...HOUSE, wall: ["#e6b096", "#f4efe6"] },
};
