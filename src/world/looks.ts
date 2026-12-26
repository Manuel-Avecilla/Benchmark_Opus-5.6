import { Tex } from "./textures";

/** Fachada de una promoción. Módulos de `step` metros; uno de cada `every` es terraza (`bay`). */
export interface Look {
  /** Colores de muro; con varios, cada portal o casa toma uno. */
  wall: string[];
  win: Tex; step: number; /** Alto de todo lo que va sobre la planta baja, si no son plantas corrientes. */ rise?: number;
  bay?: Tex; bayWall?: string; every?: number; /** Solo terrazas en las esquinas. */ corners?: boolean; /** Vuelo de la terraza en metros. */ out?: number;
  /** Testeros ciegos (caras norte y sur) con franja de celosía. */
  side?: string[];
  /** Franja del testero, si no es de celosía, y su color cuando no es el del testero. */
  strip?: Tex; stripWall?: string;
  /** Si se da, los testeros no son las caras norte y sur, sino las de menos de tantos metros. */
  ends?: number;
  ground: Tex; groundWall?: string; shops?: boolean;
  /** Color de la cornisa o del pretil. */
  trim?: string;
  /** Color de las fachadas que dan a un patio interior. */
  court?: string;
  /** Casetones de escalera en la cubierta. */
  caps?: string;
}

const HOUSE = { step: 5.5, win: Tex.HouseUp, ground: Tex.HouseGarage };

export const LOOKS: Record<string, Look> = {
  // bloques y torres
  verdiblanco: { wall: ["#1f7d60", "#1f7d60", "#1f7d60", "#8a7358", "#9c3f3c", "#d9c38c"], win: Tex.Strips, step: 5, bay: Tex.Glazed, every: 3, ground: Tex.Strips, caps: "#e8e4dc" },
  torre_verde: { wall: ["#cdb88f", "#cdb88f", "#c3b083"], win: Tex.WinSmall, step: 4, bay: Tex.DarkBay, every: 3, side: ["#3f9a62", "#35875a"], stripWall: "#dcdad2", ground: Tex.BlockPortal, trim: "#3f9a62", caps: "#cbb78f" },
  torre_oliva: { wall: ["#cdb88f", "#c3b083"], win: Tex.WinSmall, step: 4, bay: Tex.DarkBay, every: 3, side: ["#9c9a55"], strip: Tex.Lattice, stripWall: "#dcdad2", ground: Tex.BlockPortal, trim: "#9c9a55", caps: "#cbb78f" },
  salmon: { wall: ["#e0a88c", "#dda186"], win: Tex.WinPanel, step: 4, bay: Tex.Awning, every: 4, out: 0.7, ground: Tex.BlockPortal, caps: "#f0ebe6" },
  torre_burdeos: { wall: ["#96383a", "#96383a", "#a03a36"], win: Tex.WinSmall, step: 4, bay: Tex.Glazed, bayWall: "#d9b98a", every: 3, ground: Tex.BlockPortal, shops: true, caps: "#a33a40" },
  torre_rosa: { wall: ["#c39a86"], win: Tex.WinSmall, step: 4.5, bay: Tex.Glazed, bayWall: "#5b4643", every: 2, out: 0.8, ground: Tex.DarkBase, groundWall: "#8f7466", caps: "#d8a072" },
  blanco: { wall: ["#eceae6"], win: Tex.WinSmall, step: 4.5, bay: Tex.Glazed, bayWall: "#b9a59b", every: 3, ground: Tex.BlockPortal, shops: true, caps: "#f3f1ec" },
  blanco_patio: { wall: ["#eceae6"], win: Tex.WinSmall, step: 4.5, bay: Tex.Glazed, bayWall: "#b9a59b", every: 3, ground: Tex.BlockPortal, shops: true, caps: "#f3f1ec", court: "#c8913f" },
  blanco_bajo: { wall: ["#efece6"], win: Tex.BlockUp, step: 5, bay: Tex.Glazed, bayWall: "#efece6", every: 3, out: 0.6, ground: Tex.BlockPortal, shops: true, caps: "#f3f1ec" },
  crema: { wall: ["#e3d3b2", "#e6d9bf", "#dfbf98"], win: Tex.BlockUp, step: 5, bay: Tex.OpenBay, every: 4, ground: Tex.BlockPortal, shops: true, caps: "#f0ebe0" },
  crema_rejas: { wall: ["#ecd9ac"], win: Tex.Barred, step: 4, bay: Tex.OpenBay, corners: true, ground: Tex.BlockPortal, shops: true, caps: "#f0e6cc" },
  tacito: { wall: ["#e0a083"], win: Tex.BrickDark, step: 4, bay: Tex.SteelBay, every: 4, corners: true, out: 0.5, ground: Tex.DarkBase, groundWall: "#4a3b35", trim: "#e0a083" },
  bicolor: { wall: ["#e9e4dc", "#e2c3ab", "#e9e4dc", "#d3a07e"], win: Tex.BlockUp, step: 5, bay: Tex.Glazed, every: 3, ground: Tex.BlockPortal, shops: true, caps: "#f0ede6" },
  espana: { wall: ["#cf9a78", "#ddcfae", "#ece5d5", "#e4d8bb"], win: Tex.BlockUp, step: 5, bay: Tex.OpenBay, every: 3, ground: Tex.BlockPortal, groundWall: "#c08a66", shops: true, trim: "#b9795a" },
  espana_puerta: { wall: ["#c07a56"], win: Tex.BrickUp, step: 5, ground: Tex.BrickUp, trim: "#a9664a" },
  espadana: { wall: ["#c07a56"], win: Tex.Colonnade, step: 3, ground: Tex.Colonnade, trim: "#a9664a" },
  ladrillo_oscuro: { wall: ["#a86f5b"], win: Tex.BrickUpB, step: 5, bay: Tex.DarkBay, every: 2, out: 0.7, ground: Tex.BrickPortal, caps: "#b87058" },
  ladrillo_bandas: { wall: ["#b5644a"], win: Tex.BrickUp, step: 5, bay: Tex.Glazed, bayWall: "#e9e5df", every: 3, ground: Tex.BrickPortal, caps: "#efece6" },
  avenida: { wall: ["#bf7a62"], win: Tex.BrickUp, step: 5, bay: Tex.OpenBay, every: 3, out: 0.8, ground: Tex.BrickPortal, groundWall: "#9c5a46", shops: true, caps: "#eeeae4" },
  cinequinto: { wall: ["#cf7050"], win: Tex.BlockUp, step: 5, bay: Tex.DarkBay, every: 2, ground: Tex.DarkBase, groundWall: "#55504c", caps: "#ecebe8" },
  parroquia: { wall: ["#cf8a5c"], win: Tex.BrickWall, step: 3, ground: Tex.BrickWall, trim: "#e6ded0" },
  hacienda: { wall: ["#f6f4ee"], win: Tex.HouseUp, step: 6, ground: Tex.HouseDoor },
  pabellon: { wall: ["#ead08e"], win: Tex.Pavilion, step: 5, ground: Tex.Pavilion },
  portada: { wall: ["#f0e6cc"], win: Tex.Plain, step: 5, ground: Tex.Gate },
  portada_madera: { wall: ["#f0e6cc"], win: Tex.Plain, step: 4.6, ground: Tex.Gate },
  portada_lisa: { wall: ["#f0e6cc"], win: Tex.Plain, step: 5, ground: Tex.Plain },
  quiosco_pintado: { wall: ["#7fc4cf"], win: Tex.Plain, step: 5, ground: Tex.Plain, trim: "#c98ab4" },
  vidriera: { wall: ["#e9e6de"], win: Tex.Curtain, step: 3, ground: Tex.Curtain, trim: "#d8d4c8" },
  centro_salmon: { wall: ["#d99a78"], win: Tex.PairWin, step: 5, ground: Tex.PairWin, trim: "#c9c2b6" },
  tambor: { wall: ["#cfc3b4"], win: Tex.WinSmall, step: 3.4, ground: Tex.WinSmall, trim: "#bdb2a4" },
  cesar_augusto: { wall: ["#e0c49c", "#d9bc94"], win: Tex.WinRed, step: 5, bay: Tex.Glazed, bayWall: "#5d8a62", every: 4, side: ["#5d8a62"], ends: 16, ground: Tex.WinRed, trim: "#4f8a5a", caps: "#e4d6bd" },
  nave_gris: { wall: ["#d5d6d2", "#c9ccc9"], win: Tex.Plain, step: 8, ground: Tex.Shutter, trim: "#b4b8b6" },
  nave_blanca: { wall: ["#eeeeea"], win: Tex.Panel, step: 8, ground: Tex.Shutter, trim: "#c9cdca" },
  verdeladrillo: { wall: ["#dcbd9c", "#d8b896"], win: Tex.BrickUp, step: 5, bay: Tex.Glazed, every: 4, side: ["#8ba04c"], ends: 18, stripWall: "#eceae2", ground: Tex.BrickUpB, trim: "#7d9a50", caps: "#e8e4dc" },
  torre_parda: { wall: ["#ece8df"], win: Tex.WinSmall, step: 4.5, bay: Tex.OpenBay, bayWall: "#7a5140", every: 2, out: 0.8, side: ["#ead8cc"], strip: Tex.WinSmall, ground: Tex.DarkBase, groundWall: "#8a5a46", shops: true, trim: "#7a5140", caps: "#e4d6bd" },
  ladrillo_ojos: { wall: ["#d79a78"], win: Tex.BrickUp, step: 5, bay: Tex.Glazed, bayWall: "#ece9e2", every: 2, out: 0.8, side: ["#d79a78"], ends: 18, strip: Tex.Porthole, ground: Tex.BrickPortal, groundWall: "#e4e0d6", trim: "#ece9e2", caps: "#f0ede8" },
  blanco_verde: { wall: ["#f1eee7"], win: Tex.GreenWin, step: 5, bay: Tex.Glazed, bayWall: "#f1eee7", every: 4, out: 0.6, ground: Tex.BlockPortal, shops: true, trim: "#e4dfd3", caps: "#f3f1ec" },
  esquina_fronton: { wall: ["#d2a183"], win: Tex.BrickUp, step: 4, ground: Tex.DarkBase, groundWall: "#8d5f4a", shops: true, trim: "#e4d8bb" },
  comercio_bajo: { wall: ["#efe9de"], win: Tex.Plain, step: 5, ground: Tex.Shutter, shops: true, trim: "#b4463e" },
  casona: { wall: ["#d9c3a0"], win: Tex.Plain, step: 6, ground: Tex.HouseDoor, trim: "#a87a5e" },
  // edificios singulares (tools/sites.json)
  gasolinera: { wall: ["#e6e4df"], win: Tex.Curtain, step: 6, ground: Tex.Plain, trim: "#d9d7d1" },
  pabellon_piedra: { wall: ["#a39d93"], win: Tex.GreyStone, step: 4.5, ground: Tex.GreyStone, trim: "#8b867e" },
  caseta: { wall: ["#efeeea"], win: Tex.Plain, step: 3, ground: Tex.Louvre },
  metro_condequinto: { wall: ["#c3c7c9"], win: Tex.Panel, step: 5, ground: Tex.Colonnade, trim: "#a9aeb1" },
  metro_olivar: { wall: ["#f1f0eb"], win: Tex.WinSmall, step: 8, ground: Tex.Plain, trim: "#8d9296" },
  metro_caja: { wall: ["#7b8084"], win: Tex.Louvre, step: 3, ground: Tex.Louvre },
  metro_entrada: { wall: ["#7b8084"], win: Tex.Curtain, step: 4, ground: Tex.Curtain },
  lili_nave: { wall: ["#a9a398"], win: Tex.Ribbed, step: 4, ground: Tex.Ribbed },
  mampara: { wall: ["#ffffff"], win: Tex.Curtain, step: 6, ground: Tex.Curtain },
  mastil: { wall: ["#e8e6e0"], win: Tex.Plain, step: 4, ground: Tex.Plain },
  instituto_gris: { wall: ["#bdbbb4"], win: Tex.PairWin, step: 4.5, ground: Tex.PairWin, groundWall: "#a3a29d", trim: "#d08a50" },
  torre_escuela: { wall: ["#b8694a"], win: Tex.BrickUp, step: 5, ground: Tex.BrickWall, trim: "#d08a50" },
  gimnasio_gris: { wall: ["#dcdcd8"], win: Tex.Ribbon, step: 5, ground: Tex.Plain },
  ladrillo_liso: { wall: ["#b5654a"], win: Tex.BrickWall, step: 3, ground: Tex.BrickWall },
  colegio_claro: { wall: ["#c4c3bd"], win: Tex.PairWin, step: 4.5, ground: Tex.PairWin, trim: "#c9b9a4" },
  colegio_blanco: { wall: ["#f2f1ec"], win: Tex.PairWin, step: 5, ground: Tex.PairWin },
  colegio_crema: { wall: ["#e8dec6"], win: Tex.PairWin, step: 5, ground: Tex.PairWin },
  colegio_pilotis: { wall: ["#f3f2ee"], win: Tex.Ribbon, step: 5, ground: Tex.Colonnade },
  colegio_rosa: { wall: ["#f1e6e2"], win: Tex.Ribbon, step: 5, ground: Tex.PairWin, groundWall: "#e2b9b0" },
  mirador_rosa: { wall: ["#efdcd6"], win: Tex.Slits, step: 3, ground: Tex.Slits },
  colegio_rojo: { wall: ["#b4543f"], win: Tex.BrickUpB, step: 5, ground: Tex.BrickUp, trim: "#d9cfc4" },
  colegio_bandas: { wall: ["#b4543f"], win: Tex.Ribbon, step: 5, ground: Tex.Ribbon, groundWall: "#efece6", trim: "#efece6" },
  colegio_arcos: { wall: ["#f1efe9"], win: Tex.PairWin, step: 5, ground: Tex.PairWin, trim: "#fbfaf6" },
  colegio_olivar: { wall: ["#f1efe8"], win: Tex.Ribbon, step: 5, ground: Tex.PairWin, groundWall: "#e6ebee", trim: "#d9915a" },
  escuela_ladrillo: { wall: ["#b5583f"], win: Tex.BrickTrim, step: 6, ground: Tex.BrickTrim, trim: "#f1eee7" },
  escolapios_blanco: { wall: ["#f3f2ee"], win: Tex.Ribbon, step: 5, ground: Tex.PairWin },
  escolapios_porche: { wall: ["#f3f2ee"], win: Tex.Ribbon, step: 5, ground: Tex.Colonnade },
  ladrillo_ocre: { wall: ["#c98d62"], win: Tex.BrickUp, step: 6, ground: Tex.BrickUp, trim: "#eee9de" },
  pabellon_ocre: { wall: ["#efece2"], win: Tex.Panel, step: 6, ground: Tex.BrickWall, groundWall: "#c98d62" },
  pabellon_blanco: { wall: ["#f1f0ec"], win: Tex.Panel, step: 6, ground: Tex.Panel },
  polideportivo: { wall: ["#e2cf94"], win: Tex.Panel, step: 6, ground: Tex.Slits },
  gimnasio_blanco: { wall: ["#efefeb"], win: Tex.Ribbon, step: 6, ground: Tex.Panel },
  gimnasio_verde: { wall: ["#dccfac"], win: Tex.Plain, step: 6, ground: Tex.Plain },
  gimnasio_pizarra: { wall: ["#e6e2d8"], win: Tex.Slits, step: 6, ground: Tex.Slits },
  biblioteca: { wall: ["#f7f1e2"], win: Tex.StoneWin, step: 4.5, ground: Tex.StoneWin },
  biblioteca_baja: { wall: ["#f7f1e2"], win: Tex.Stone, step: 5, ground: Tex.Stone },
  central_ladrillo: { wall: ["#b89274"], win: Tex.Pilaster, step: 6, ground: Tex.Pilaster },
  supermercado: { wall: ["#f1f0ec"], win: Tex.Banded, step: 6, ground: Tex.Banded, trim: "#f1f0ec" },
  supermercado_nave: { wall: ["#efeeea"], win: Tex.Banded, step: 6, ground: Tex.Banded },
  instituto_blanco: { wall: ["#f3f2ee"], win: Tex.Ribbon, step: 5, ground: Tex.Ribbon },
  escalera_acristalada: { wall: ["#f3f2ee"], win: Tex.Curtain, step: 4, ground: Tex.Curtain },
  acuatico_ladrillo: { wall: ["#bb6c4c"], win: Tex.BrickUp, step: 6, ground: Tex.BrickWall, trim: "#d5d0c6" },
  acuatico_gris: { wall: ["#cfd3d4"], win: Tex.Curtain, step: 6, ground: Tex.Curtain },
  mayor_amarillo: { wall: ["#dba450"], win: Tex.WinSmall, step: 4, bay: Tex.OpenBay, every: 3, ground: Tex.PairWin },
  mayor_naranja: { wall: ["#cf7a42", "#d58a4c"], win: Tex.WinSmall, step: 4, bay: Tex.OpenBay, every: 2, ground: Tex.PairWin },
  dialisis: { wall: ["#ead8bf"], win: Tex.PairWin, step: 5, ground: Tex.PairWin, trim: "#b0564a" },
  galeria_teja: { wall: ["#c8724c"], win: Tex.Louvre, step: 5, ground: Tex.DarkBase, shops: true },
  galeria_losas: { wall: ["#c6c3bb"], win: Tex.SlabBand, step: 3.4, rise: 4.6, ground: Tex.DarkBase, groundWall: "#c8724c", shops: true, trim: "#b9b6ae" },
  galeria_gris: { wall: ["#b2b1ac"], win: Tex.Plain, step: 6, ground: Tex.Plain },
  mas_golf: { wall: ["#eae7de"], win: Tex.Plain, step: 6, ground: Tex.Plain, trim: "#b9b5a9" },
  club_blanco: { wall: ["#f4f3ef"], win: Tex.Slits, step: 5, ground: Tex.Slits },
  nave_ocre: { wall: ["#cb8457"], win: Tex.Pilaster, step: 6, ground: Tex.Pilaster, trim: "#d9d4c8" },
  metroquinto: { wall: ["#b9714f"], win: Tex.Ribbon, step: 5, ground: Tex.BrickPortal, shops: true, trim: "#d9834f" },
  cine_gris: { wall: ["#9c9a96"], win: Tex.Panel, step: 6, ground: Tex.DarkBase, groundWall: "#5b5754", shops: true },
  cine_blanco: { wall: ["#ebeae6"], win: Tex.Panel, step: 6, ground: Tex.Panel, trim: "#3a4a66" },
  mercado: { wall: ["#cd8e66"], win: Tex.BrickWall, step: 5, ground: Tex.Pilaster, trim: "#b97a56" },
  guarderia: { wall: ["#b9704e"], win: Tex.BrickUp, step: 5, ground: Tex.BrickUp },
  // viviendas en hilera y chalés
  casa_blanca: { ...HOUSE, wall: ["#f5f2ea", "#f5f2ea", "#f2ede0"] },
  casa_moderna: { ...HOUSE, wall: ["#f7f6f2", "#f7f6f2", "#f1efe9", "#e9e2d6"] },
  casa_mixta: { ...HOUSE, wall: ["#f5f2ea", "#f3efe4", "#f5f2ea", "#efe2ca", "#f5f2ea", "#e2b49c", "#f2ece0", "#ecdcc8"], win: Tex.WinRed, ground: Tex.HouseDoor },
  casa_beis: { ...HOUSE, wall: ["#f6deaa", "#f3d79a", "#f7e5bf"], win: Tex.HouseUpB },
  casa_salmon: { ...HOUSE, wall: ["#ebbfa6", "#e8b79c", "#edc6b0"] },
  casa_ladrillo: { ...HOUSE, wall: ["#cc8a70", "#c98268"], win: Tex.BrickTrim },
  casa_rosada: { ...HOUSE, wall: ["#dda893", "#d7a08a", "#e0b09c"] },
  casa_albero: { ...HOUSE, wall: ["#ebb060", "#e8a855", "#edc27e"], win: Tex.HouseUpB },
  casa_teja_roja: { ...HOUSE, wall: ["#e6b096", "#f4efe6"] },
};
