extends Node
## Datos estáticos del juego: especies, herramientas, vehículos, máquinas, piezas y zonas.
## Todo el equilibrio económico vive aquí (ver docs/BALANCE.md).

const CELL := 2.0          ## lado de la celda de construcción (m)
const LEVEL_H := 2.8       ## altura de cada planta (m)
const BELT_Y := 0.75       ## altura de cintas, entradas y salidas (m)

## h: altura (m) · r: radio en la base (m) · price: monedas/m³ · density: kg/m³ de juego
var species := {
	"pino": {"name": "Pino", "icon": "pino", "shape": "conifer", "h": [6.5, 9.5], "r": [0.12, 0.19], "price": 100.0, "density": 300.0, "hard": 1.0,
		"bark": "8a5a3a", "wood": "ecc68a", "leaf": ["2f7a4a", "6db35a"], "pattern": 1},
	"abedul": {"name": "Abedul", "icon": "bosque", "shape": "slim", "h": [7.5, 10.5], "r": [0.13, 0.22], "price": 150.0, "density": 330.0, "hard": 1.25,
		"bark": "ece7dc", "wood": "f3dcae", "leaf": ["7fae3e", "c9d95a"], "pattern": 2},
	"arce": {"name": "Arce", "icon": "brote", "shape": "round", "h": [7.0, 9.5], "r": [0.18, 0.28], "price": 190.0, "density": 370.0, "hard": 1.5,
		"bark": "86604a", "wood": "f0c08c", "leaf": ["c9502e", "f0a03c"], "pattern": 1},
	"roble": {"name": "Roble", "icon": "roble", "shape": "wide", "h": [7.5, 11.0], "r": [0.25, 0.40], "price": 230.0, "density": 420.0, "hard": 1.9,
		"bark": "6b5140", "wood": "d9a866", "leaf": ["4c7f36", "93b04a"], "pattern": 1},
	"nogal": {"name": "Nogal", "icon": "roble", "shape": "round", "h": [7.0, 9.5], "r": [0.24, 0.36], "price": 380.0, "density": 440.0, "hard": 2.2,
		"bark": "4a3a34", "wood": "8a5a3c", "leaf": ["2f6a5a", "5f9f7a"], "pattern": 1},
	"secuoya": {"name": "Secuoya", "icon": "pino", "shape": "giant", "h": [17.0, 25.0], "r": [0.48, 0.92], "price": 300.0, "density": 340.0, "hard": 2.4,
		"bark": "a4553a", "wood": "d98a5f", "leaf": ["24604a", "4f9a62"], "pattern": 1},
}

## mult: valor por m³ respecto al tronco
var kinds := {
	"log": {"name": "Tronco", "icon": "tronco", "mult": 1.0},
	"branch": {"name": "Rama", "icon": "rama", "mult": 0.6},
	"plank": {"name": "Tablón", "icon": "tablon", "mult": 2.0},
	"refined": {"name": "Madera refinada", "icon": "viga", "mult": 3.6},
	"chips": {"name": "Astillas", "icon": "astillas", "mult": 0.9},
	"briquette": {"name": "Briqueta", "icon": "briqueta", "mult": 2.1},
}

## power: trabajo por golpe (hacha) o por segundo (motosierra) · cap: diámetro máximo (m)
var tools := {
	"hacha_vieja": {"name": "Hacha vieja", "icon": "hacha", "type": "axe", "power": 1.7, "rate": 0.80, "cap": 0.40, "price": 0, "color": "a8a096"},
	"hacha_acero": {"name": "Hacha de acero", "icon": "hacha", "type": "axe", "power": 3.0, "rate": 0.70, "cap": 0.58, "price": 160, "color": "d9503f"},
	"hacha_forestal": {"name": "Hacha forestal", "icon": "hacha", "type": "axe", "power": 5.2, "rate": 0.66, "cap": 0.82, "price": 900, "color": "f2b134"},
	"motosierra": {"name": "Motosierra", "icon": "motosierra", "type": "saw", "power": 11.0, "rate": 1.0, "cap": 1.05, "price": 3200, "color": "ee7d33"},
	"motosierra_pro": {"name": "Motosierra pro", "icon": "motosierra", "type": "saw", "power": 26.0, "rate": 1.0, "cap": 2.2, "price": 15000, "color": "2f8f6b"},
}

## bed: caja útil [centro, tamaño] en local · wheels: [z] por eje
var vehicles := {
	"camioneta": {"name": "Camioneta", "icon": "camion", "price": 750, "mass": 1300.0, "engine": 9500.0, "max_speed": 15.0, "steer": 0.52,
		"wheel_r": 0.40, "track": 0.84, "axles": [-1.38, 1.38], "names": [["wheel_fl", "wheel_fr"], ["wheel_rl", "wheel_rr"]], "travel": 0.26,
		"bed": [Vector3(0, 1.4, 1.35), Vector3(1.9, 1.6, 3.0)], "len": 4.8, "cam": 9.0,
		"boxes": [[Vector3(0, .62, 0), Vector3(1.6, .34, 4.4)], [Vector3(0, .9, -1.55), Vector3(1.8, .5, 1.4)], [Vector3(0, 1.3, -.44), Vector3(1.7, 1.1, 1.1)],
			[Vector3(0, .76, 1.25), Vector3(1.8, .10, 2.5)], [Vector3(-.93, 1.03, 1.18), Vector3(.12, .42, 2.24)], [Vector3(.93, 1.03, 1.18), Vector3(.12, .42, 2.24)], [Vector3(0, 1.03, .10), Vector3(1.8, .46, .1)]]},
	"camion": {"name": "Camión maderero", "icon": "camion", "price": 7500, "mass": 3800.0, "engine": 30000.0, "max_speed": 15.0, "steer": 0.46,
		"wheel_r": 0.50, "track": 0.98, "axles": [-2.85, 1.75, 2.95], "names": [["wheel_fl", "wheel_fr"], ["wheel_ml", "wheel_mr"], ["wheel_rl", "wheel_rr"]], "travel": 0.30,
		"bed": [Vector3(0, 1.95, 1.2), Vector3(2.4, 2.0, 6.4)], "len": 8.4, "cam": 12.5,
		"boxes": [[Vector3(0, .85, 0), Vector3(1.4, .3, 7.8)], [Vector3(0, 1.7, -3.05), Vector3(2.3, 1.9, 1.8)], [Vector3(0, 1.05, 1.15), Vector3(2.44, .14, 5.9)],
			[Vector3(0, 1.72, -1.74), Vector3(2.44, 1.2, .12)], [Vector3(-1.19, 1.62, 1.35), Vector3(.10, 1.05, 5.0)], [Vector3(1.19, 1.62, 1.35), Vector3(.10, 1.05, 5.0)]]},
	"camion_grua": {"name": "Camión grúa", "icon": "grua", "price": 32000, "mass": 5200.0, "engine": 42000.0, "max_speed": 15.0, "steer": 0.44, "crane": 14000.0,
		"wheel_r": 0.50, "track": 0.98, "axles": [-3.85, 3.25, 4.45], "names": [["wheel_fl", "wheel_fr"], ["wheel_ml", "wheel_mr"], ["wheel_rl", "wheel_rr"]], "travel": 0.30,
		"bed": [Vector3(0, 2.1, 2.1), Vector3(2.4, 2.4, 7.6)], "len": 10.9, "cam": 14.5,
		"boxes": [[Vector3(0, .85, .3), Vector3(1.4, .3, 10.3)], [Vector3(0, 1.7, -4.05), Vector3(2.3, 1.9, 1.8)], [Vector3(0, 1.05, 2.08), Vector3(2.44, .14, 7.05)], [Vector3(0, 1.7, -2.25), Vector3(.9, 1.5, .9)],
			[Vector3(0, 1.72, -1.39), Vector3(2.44, 1.2, .12)], [Vector3(-1.19, 1.62, 2.2), Vector3(.10, 1.05, 6.4)], [Vector3(1.19, 1.62, 2.2), Vector3(.10, 1.05, 6.4)]]},
}

## size: huella en celdas [ancho X, largo Z] mirando a -Z · rate: m³/s · boxes: colisión
var machines := {
	"cinta": {"name": "Cinta", "icon": "flecha", "price": 60, "size": [1, 1], "boxes": [[Vector3(0, .37, 0), Vector3(1.9, .74, 2.0)]]},
	"cortadora": {"name": "Cortadora", "icon": "sierra", "price": 1400, "size": [1, 2], "rate": 0.035, "accept": ["log"], "max_d": 0.72, "yield": 0.80, "boxes": [[Vector3(0, .32, 0), Vector3(1.9, .64, 3.9)], [Vector3(0, 1.35, 0), Vector3(1.86, 1.5, 2.4)]]},
	"cortadora_xl": {"name": "Cortadora industrial", "icon": "sierra", "price": 16000, "size": [1, 3], "rate": 0.16, "accept": ["log"], "max_d": 2.0, "yield": 0.85, "boxes": [[Vector3(0, .32, 0), Vector3(1.9, .64, 5.9)], [Vector3(0, 1.7, 0), Vector3(1.94, 2.2, 3.6)]]},
	"refinadora": {"name": "Refinadora", "icon": "viga", "price": 3200, "size": [1, 2], "rate": 0.045, "accept": ["plank"], "max_d": 2.0, "yield": 0.90, "boxes": [[Vector3(0, .32, 0), Vector3(1.9, .64, 3.9)], [Vector3(0, 1.35, 0), Vector3(1.86, 1.5, 2.4)]]},
	"trituradora": {"name": "Trituradora", "icon": "astillas", "price": 1600, "size": [1, 1], "rate": 0.05, "accept": ["branch", "log", "plank"], "max_d": 0.5, "yield": 1.0, "boxes": [[Vector3(0, .32, 0), Vector3(1.9, .64, 1.9)], [Vector3(0, 1.4, 0), Vector3(1.7, 1.6, 1.4)]]},
	"prensa": {"name": "Prensa", "icon": "prensa", "price": 2800, "size": [1, 2], "rate": 0.05, "accept": ["chips"], "max_d": 2.0, "yield": 0.92, "boxes": [[Vector3(0, .32, 0), Vector3(1.9, .64, 3.9)], [Vector3(0, 1.6, 0), Vector3(1.8, 2.0, 2.8)]]},
	"clasificadora": {"name": "Clasificadora", "icon": "filtro", "price": 2000, "size": [1, 1], "boxes": [[Vector3(0, .36, 0), Vector3(1.9, .70, 1.9)], [Vector3(0, 1.92, 0), Vector3(1.9, .3, 1.9)]]},
	"almacen": {"name": "Almacén", "icon": "almacen", "price": 1200, "size": [3, 2], "accept": ["log", "branch", "plank", "refined", "chips", "briquette"], "max_d": 9.0, "boxes": [[Vector3(0, 1.7, 0), Vector3(5.6, 3.4, 3.3)], [Vector3(0, .3, 0), Vector3(1.7, .7, 3.9)]]},
}

## slot: floor | edge | corner | object | roof | stairs · wood: m³ de madera refinada · pack: plano necesario
var pieces := {
	"suelo": {"name": "Suelo", "icon": "suelo", "slot": "floor", "wood": 0.05, "pack": "basico", "boxes": [[Vector3(0, .035, 0), Vector3(2, .07, 2)]]},
	"pared": {"name": "Pared", "icon": "pared", "slot": "edge", "wood": 0.08, "pack": "basico", "boxes": [[Vector3(0, 1.4, 0), Vector3(2, 2.8, .14)]]},
	"pared_puerta": {"name": "Puerta", "icon": "puerta", "slot": "edge", "wood": 0.08, "pack": "basico", "boxes": [[Vector3(-.83, 1.4, 0), Vector3(.34, 2.8, .16)], [Vector3(.83, 1.4, 0), Vector3(.34, 2.8, .16)], [Vector3(0, 2.55, 0), Vector3(1.4, .5, .16)]]},
	"pared_porton": {"name": "Portón", "icon": "abierto", "slot": "edge", "wood": 0.05, "pack": "basico", "boxes": [[Vector3(-.93, 1.4, 0), Vector3(.14, 2.8, .2)], [Vector3(.93, 1.4, 0), Vector3(.14, 2.8, .2)], [Vector3(0, 2.55, 0), Vector3(1.8, .5, .16)]]},
	"pilar": {"name": "Pilar", "icon": "pilar", "slot": "corner", "wood": 0.05, "pack": "basico", "boxes": [[Vector3(0, 1.4, 0), Vector3(.26, 2.8, .26)]]},
	"techo_plano": {"name": "Techo plano", "icon": "suelo", "slot": "roof", "wood": 0.07, "pack": "basico", "boxes": [[Vector3(0, .05, 0), Vector3(2, .14, 2)]]},
	"pared_ventana": {"name": "Ventana", "icon": "ventana", "slot": "edge", "wood": 0.07, "pack": "taller", "boxes": [[Vector3(0, 1.4, 0), Vector3(2, 2.8, .14)]]},
	"techo_inclinado": {"name": "Tejado", "icon": "techo", "slot": "roof", "wood": 0.09, "pack": "taller", "boxes": [], "ramp": [Vector3(0, .56, 0), Vector3(2, .12, 2.3), -27.5]},
	"techo_hastial": {"name": "Hastial", "icon": "arriba", "slot": "gable", "wood": 0.03, "pack": "taller", "boxes": [[Vector3(-.4, .35, 0), Vector3(1.0, .6, .1)]]},
	"escalera": {"name": "Escalera", "icon": "escalera", "slot": "stairs", "wood": 0.12, "pack": "taller", "boxes": [], "ramp": [Vector3(0, 1.31, 0), Vector3(1.7, .12, 4.9), -35.0], "size": [1, 2]},
	"valla": {"name": "Valla", "icon": "valla", "slot": "edge", "wood": 0.02, "pack": "decoracion", "boxes": [[Vector3(0, .5, 0), Vector3(2, 1.0, .1)]]},
	"farol": {"name": "Farol", "icon": "farol", "slot": "object", "wood": 0.02, "pack": "decoracion", "boxes": [[Vector3(0, 1.3, 0), Vector3(.2, 2.6, .2)]]},
	"banco": {"name": "Banco", "icon": "banco", "slot": "object", "wood": 0.03, "pack": "decoracion", "boxes": [[Vector3(0, .35, 0), Vector3(1.6, .7, .5)]]},
	"maceta": {"name": "Maceta", "icon": "maceta", "slot": "object", "wood": 0.02, "pack": "decoracion", "boxes": [[Vector3(0, .3, 0), Vector3(1.3, .6, .5)]]},
}

var packs := {
	"basico": {"name": "Planos básicos", "icon": "plano", "price": 0},
	"taller": {"name": "Planos de taller", "icon": "techo", "price": 900},
	"decoracion": {"name": "Planos de decoración", "icon": "maceta", "price": 500},
	"prefab": {"name": "Planos de naves", "icon": "casa", "price": 2500},
}

## Estructuras prediseñadas: tamaño en celdas; las piezas se generan en Prefabs.build()
var prefabs := {
	"cobertizo": {"name": "Cobertizo", "icon": "casa", "size": [2, 2], "pack": "prefab"},
	"nave": {"name": "Nave taller", "icon": "fabrica", "size": [3, 4], "pack": "prefab"},
}

## Requisitos: price en monedas · volume m³ vendidos en total · cap diámetro que debe cortar alguna herramienta propia
var zones := {
	"pinar": {"name": "Pinar de la Cabaña", "center": Vector2(0, 92), "mix": {"pino": 1.0}, "count": 78, "price": 0, "grass": ["7fb35a", "95c267"]},
	"abedular": {"name": "Abedular Dorado", "center": Vector2(-118, -5), "mix": {"abedul": 0.68, "arce": 0.32}, "count": 66, "price": 600, "volume": 2.0, "cap": 0.5, "grass": ["a3b551", "c0c566"]},
	"robledal": {"name": "Robledal Viejo", "center": Vector2(0, -100), "mix": {"roble": 0.76, "nogal": 0.24}, "count": 58, "price": 4000, "volume": 12.0, "cap": 0.8, "grass": ["84994a", "9fae5a"]},
	"secuoyas": {"name": "Valle de las Secuoyas", "center": Vector2(118, -5), "mix": {"secuoya": 0.86, "nogal": 0.14}, "count": 42, "price": 22000, "volume": 45.0, "cap": 1.0, "grass": ["5b8f5c", "7aa866"]},
}

## Puertas físicas entre zonas (posición y orientación en GeoMap.GATES)
var gates := {
	"g_abedular": {"zone": "abedular", "needs": ""},
	"g_robledal": {"zone": "robledal", "needs": "abedular"},
	"g_secuoyas": {"zone": "secuoyas", "needs": "robledal"},
	"g_secuoyas_sur": {"zone": "secuoyas", "needs": "robledal"},
	"g_puente": {"zone": "robledal", "needs": "robledal", "price": 5000, "name": "Puente del Lago", "icon": "puente"},
}

## size en celdas
var parcels := {
	"p_pinar": {"name": "Parcela del Pinar", "zone": "pinar", "center": Vector2(52, 108), "size": Vector2i(12, 10), "price": 1000},
	"p_abedular": {"name": "Parcela del Abedular", "zone": "abedular", "center": Vector2(-136, 24), "size": Vector2i(12, 12), "price": 3500},
	"p_robledal": {"name": "Parcela del Robledal", "zone": "robledal", "center": Vector2(34, -122), "size": Vector2i(16, 14), "price": 12000},
	"p_secuoyas": {"name": "Parcela de las Secuoyas", "zone": "secuoyas", "center": Vector2(138, -40), "size": Vector2i(16, 16), "price": 45000},
}


func item(id: String) -> Dictionary:
	for t in [tools, vehicles, machines, pieces, packs, prefabs]:
		if t.has(id):
			return t[id]
	return {}


## Trabajo necesario para cortar una sección de diámetro d.
func cut_work(species_id: String, d: float) -> float:
	return maxf(1.0, species[species_id]["hard"] * pow(d / 0.3, 1.6) * 8.0)
