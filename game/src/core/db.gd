extends Node
## Datos estáticos del juego: especies, herramientas, vehículos, máquinas, piezas y zonas.
## Todo el equilibrio económico vive aquí (ver docs/BALANCE.md).

const CELL := 2.0          ## lado de la celda de construcción (m)
const LEVEL_H := 2.8       ## altura de cada planta (m)
const BELT_Y := 0.75       ## altura de cintas, entradas y salidas (m)

## h: altura (m) · r: radio en la base (m) · price: monedas/m³ · density: kg/m³ de juego
var species := {
	"pino": {"name": "Pino", "icon": "pino", "shape": "conifer", "h": [6.5, 9.5], "r": [0.12, 0.19], "price": 165.0, "density": 300.0, "hard": 1.0,
		"bark": "8a5a3a", "wood": "ecc68a", "leaf": ["2f7a4a", "6db35a"], "pattern": 1},
	"abedul": {"name": "Abedul", "icon": "bosque", "shape": "slim", "h": [7.5, 10.5], "r": [0.13, 0.22], "price": 215.0, "density": 330.0, "hard": 1.25,
		"bark": "ece7dc", "wood": "f3dcae", "leaf": ["7fae3e", "c9d95a"], "pattern": 2},
	"arce": {"name": "Arce", "icon": "brote", "shape": "round", "h": [7.0, 9.5], "r": [0.18, 0.28], "price": 265.0, "density": 370.0, "hard": 1.5,
		"bark": "86604a", "wood": "f0c08c", "leaf": ["c9502e", "f0a03c"], "pattern": 1},
	"roble": {"name": "Roble", "icon": "roble", "shape": "wide", "h": [7.5, 11.0], "r": [0.25, 0.40], "price": 300.0, "density": 420.0, "hard": 1.9,
		"bark": "6b5140", "wood": "d9a866", "leaf": ["4c7f36", "93b04a"], "pattern": 1},
	"nogal": {"name": "Nogal", "icon": "roble", "shape": "round", "h": [7.0, 9.5], "r": [0.24, 0.36], "price": 460.0, "density": 440.0, "hard": 2.2,
		"bark": "4a3a34", "wood": "8a5a3c", "leaf": ["2f6a5a", "5f9f7a"], "pattern": 1},
	"secuoya": {"name": "Secuoya", "icon": "pino", "shape": "giant", "h": [17.0, 25.0], "r": [0.48, 0.92], "price": 350.0, "density": 340.0, "hard": 2.4,
		"bark": "a4553a", "wood": "d98a5f", "leaf": ["24604a", "4f9a62"], "pattern": 1},
}

## mult: valor por m³ respecto al tronco
var kinds := {
	"log": {"name": "Tronco", "icon": "tronco", "mult": 1.0},
	"branch": {"name": "Rama", "icon": "rama", "mult": 0.6},
	"plank": {"name": "Tablón", "icon": "tablon", "mult": 2.4},
	"refined": {"name": "Madera refinada", "icon": "viga", "mult": 4.2},
	"chips": {"name": "Astillas", "icon": "astillas", "mult": 0.9},
	"briquette": {"name": "Briqueta", "icon": "briqueta", "mult": 2.1},
}

## power: trabajo por golpe (hacha) o por segundo (motosierra) · cap: diámetro máximo (m)
var tools := {
	"hacha_vieja": {"name": "Hacha vieja", "icon": "hacha", "type": "axe", "power": 1.7, "rate": 0.80, "cap": 0.40, "len": 0.74, "price": 0, "color": "a8a096"},
	"hacha_acero": {"name": "Hacha de acero", "icon": "hacha", "type": "axe", "power": 3.0, "rate": 0.70, "cap": 0.58, "len": 0.83, "price": 120, "color": "d9503f"},
	"hacha_forestal": {"name": "Hacha forestal", "icon": "hacha", "type": "axe", "power": 5.2, "rate": 0.66, "cap": 0.82, "len": 0.94, "price": 800, "color": "f2b134"},
	"motosierra": {"name": "Motosierra", "icon": "motosierra", "type": "saw", "power": 11.0, "rate": 1.0, "cap": 1.05, "price": 2200, "color": "ee7d33"},
	"motosierra_pro": {"name": "Motosierra pro", "icon": "motosierra", "type": "saw", "power": 26.0, "rate": 1.0, "cap": 2.2, "price": 12000, "color": "2f8f6b"},
}

## bed: caja útil [centro, tamaño] en local · wheels: [z] por eje
## Prima por vender mucha madera de una vez: [m³ mínimos, extra]. A pie se llega a los primeros
## escalones; los altos piden vehículo y remolque.
var bulk := [[0.4, 0.05], [0.8, 0.10], [1.5, 0.15], [3.0, 0.22], [6.0, 0.30], [10.0, 0.40], [16.0, 0.50], [24.0, 0.60]]


func bulk_bonus(volume: float) -> float:
	var out := 0.0
	for s: Array in bulk:
		if volume >= s[0]:
			out = s[1]
	return out


## Siguiente escalón de la prima, o [] si ya es la máxima.
func bulk_next(volume: float) -> Array:
	for s: Array in bulk:
		if volume < s[0]:
			return s
	return []


## Peso máximo (kg) que se carga con el botón automático sin una grúa cerca.
var load_max := 320.0

## inner: interior de la caja [semiancho, z delantera, z trasera, altura del borde, altura del suelo].
var vehicles := {
	"camioneta": {"name": "Camioneta", "icon": "camion", "price": 360, "mass": 1300.0, "engine": 9500.0, "max_speed": 15.0, "steer": 0.52,
		"wheel_r": 0.40, "track": 0.84, "axles": [-1.38, 1.38], "names": [["wheel_fl", "wheel_fr"], ["wheel_rl", "wheel_rr"]], "travel": 0.26,
		"bed": [Vector3(0, 1.4, 1.35), Vector3(1.9, 1.6, 3.0)], "inner": [.86, .17, 2.36, 1.49, 0.81], "len": 4.8, "cam": 9.0, "hitch": Vector3(0, .52, 2.75), "tows": ["remolque_ligero"],
		"boxes": [[Vector3(0, .62, 0), Vector3(1.6, .34, 4.4)], [Vector3(0, .9, -1.55), Vector3(1.8, .5, 1.4)], [Vector3(0, 1.3, -.44), Vector3(1.7, 1.1, 1.1)],
			[Vector3(0, .76, 1.27), Vector3(1.8, .10, 2.42)], [Vector3(-.93, 1.155, 1.27), Vector3(.12, .67, 2.42)], [Vector3(.93, 1.155, 1.27), Vector3(.12, .67, 2.42)], [Vector3(0, 1.03, .10), Vector3(1.8, .46, .1)], [Vector3(0, 1.155, 2.43), Vector3(1.8, .67, .1)]]},
	"camion": {"name": "Camión maderero", "icon": "camion", "price": 7500, "mass": 3800.0, "engine": 30000.0, "max_speed": 15.0, "steer": 0.46,
		"wheel_r": 0.50, "track": 0.98, "axles": [-2.85, 1.75, 2.95], "names": [["wheel_fl", "wheel_fr"], ["wheel_ml", "wheel_mr"], ["wheel_rl", "wheel_rr"]], "travel": 0.30,
		"bed": [Vector3(0, 1.95, 1.2), Vector3(2.4, 2.0, 6.4)], "inner": [1.13, -1.66, 3.99, 2.15, 1.12], "len": 8.4, "cam": 12.5, "hitch": Vector3(0, .72, 4.35), "tows": ["remolque_ligero", "remolque_maderero"],
		"boxes": [[Vector3(0, .85, 0), Vector3(1.4, .3, 7.8)], [Vector3(0, 1.7, -3.05), Vector3(2.3, 1.9, 1.8)], [Vector3(0, 1.05, 1.15), Vector3(2.44, .14, 5.9)],
			[Vector3(0, 1.72, -1.74), Vector3(2.44, 1.2, .12)], [Vector3(-1.19, 1.62, 1.15), Vector3(.10, 1.05, 5.9)], [Vector3(1.19, 1.62, 1.15), Vector3(.10, 1.05, 5.9)], [Vector3(0, 1.62, 4.05), Vector3(2.44, 1.05, .1)]]},
	"camion_grua": {"name": "Camión grúa", "icon": "grua", "price": 45000, "mass": 5200.0, "engine": 42000.0, "max_speed": 15.0, "steer": 0.44, "crane": 14000.0,
		"wheel_r": 0.50, "track": 0.98, "axles": [-3.85, 3.25, 4.45], "names": [["wheel_fl", "wheel_fr"], ["wheel_ml", "wheel_mr"], ["wheel_rl", "wheel_rr"]], "travel": 0.30,
		"bed": [Vector3(0, 2.1, 2.1), Vector3(2.4, 2.4, 7.6)], "inner": [1.13, -1.31, 5.49, 2.15, 1.12], "len": 10.9, "cam": 14.5, "hitch": Vector3(0, .72, 5.85), "tows": ["remolque_ligero", "remolque_maderero", "remolque_gondola"],
		"boxes": [[Vector3(0, .85, .3), Vector3(1.4, .3, 10.3)], [Vector3(0, 1.7, -4.05), Vector3(2.3, 1.9, 1.8)], [Vector3(0, 1.05, 2.08), Vector3(2.44, .14, 7.05)], [Vector3(0, 1.7, -2.25), Vector3(.9, 1.5, .9)],
			[Vector3(0, 1.72, -1.39), Vector3(2.44, 1.2, .12)], [Vector3(-1.19, 1.62, 2.08), Vector3(.10, 1.05, 7.05)], [Vector3(1.19, 1.62, 2.08), Vector3(.10, 1.05, 7.05)], [Vector3(0, 1.62, 5.55), Vector3(2.44, 1.05, .1)]]},
}

## Remolques: coupler es el cabezal que se une a "hitch" del vehículo; "tows" dice quién puede con cuál.
var trailers := {
	"remolque_ligero": {"name": "Remolque ligero", "icon": "remolque", "price": 160, "mass": 340.0,
		"wheel_r": 0.34, "track": 0.97, "axles": [0.50], "names": [["wheel_l", "wheel_r"]], "travel": 0.22, "com": Vector3(0, .5, .22),
		"bed": [Vector3(0, 1.35, .35), Vector3(1.8, 1.6, 3.1)], "inner": [.78, -.93, 1.61, 1.38, 0.74], "len": 4.0, "coupler": Vector3(0, .52, -2.2), "leg": [Vector3(0, .23, -1.75), Vector3(.24, .46, .24)],
		"boxes": [[Vector3(0, .68, .35), Vector3(1.72, .12, 2.7)], [Vector3(-.84, 1.06, .35), Vector3(.10, .64, 2.7)], [Vector3(.84, 1.06, .35), Vector3(.10, .64, 2.7)], [Vector3(0, 1.06, -.98), Vector3(1.72, .64, .1)], [Vector3(0, 1.06, 1.67), Vector3(1.72, .64, .1)], [Vector3(0, .5, -1.6), Vector3(.3, .14, 1.0)]]},
	"remolque_maderero": {"name": "Remolque maderero", "icon": "remolque", "price": 1200, "mass": 1500.0,
		"wheel_r": 0.50, "track": 0.98, "axles": [0.75, 1.9], "names": [["wheel_0l", "wheel_0r"], ["wheel_1l", "wheel_1r"]], "travel": 0.28, "com": Vector3(0, .7, .85),
		"bed": [Vector3(0, 1.95, .15), Vector3(2.4, 2.0, 6.4)], "inner": [1.13, -2.76, 3.09, 2.15, 1.12], "len": 7.6, "coupler": Vector3(0, .72, -4.35), "leg": [Vector3(0, .35, -3.6), Vector3(.24, .70, .24)],
		"boxes": [[Vector3(0, .82, .15), Vector3(1.2, .3, 5.9)], [Vector3(0, 1.05, .15), Vector3(2.44, .14, 6.1)], [Vector3(0, 1.62, -2.84), Vector3(2.44, 1.0, .12)], [Vector3(-1.19, 1.62, .15), Vector3(.10, 1.05, 6.1)], [Vector3(1.19, 1.62, .15), Vector3(.10, 1.05, 6.1)], [Vector3(0, 1.62, 3.15), Vector3(2.44, 1.05, .1)], [Vector3(0, .72, -3.6), Vector3(.4, .16, 1.4)]]},
	"remolque_gondola": {"name": "Góndola forestal", "icon": "remolque", "price": 9000, "mass": 2600.0,
		"wheel_r": 0.50, "track": 0.98, "axles": [0.9, 2.1, 3.3], "names": [["wheel_0l", "wheel_0r"], ["wheel_1l", "wheel_1r"], ["wheel_2l", "wheel_2r"]], "travel": 0.30, "com": Vector3(0, .7, 1.35),
		"bed": [Vector3(0, 2.1, .15), Vector3(2.4, 2.4, 9.2)], "inner": [1.13, -4.16, 4.49, 2.15, 1.12], "len": 10.5, "coupler": Vector3(0, .72, -5.85), "leg": [Vector3(0, .35, -5.1), Vector3(.24, .70, .24)],
		"boxes": [[Vector3(0, .82, .15), Vector3(1.2, .3, 8.7)], [Vector3(0, 1.05, .15), Vector3(2.44, .14, 8.9)], [Vector3(0, 1.62, -4.24), Vector3(2.44, 1.0, .12)], [Vector3(-1.19, 1.62, .15), Vector3(.10, 1.05, 8.9)], [Vector3(1.19, 1.62, .15), Vector3(.10, 1.05, 8.9)], [Vector3(0, 1.62, 4.55), Vector3(2.44, 1.05, .1)], [Vector3(0, .72, -5.0), Vector3(.4, .16, 1.4)]]},
}

## size: huella en celdas [ancho X, largo Z] mirando a -Z · rate: m³/s · boxes: colisión · belt: lleva piezas por un recorrido (Conveyor)
## open: celdas a lo largo (desde la de anclaje) que necesitan hueco en la planta de arriba · height: alto total si no lo dan las cajas
## bay: celdas [ancho, fondo] reservadas delante para el vehículo que se carga
var machines := {
	"cinta": {"name": "Cinta", "icon": "flecha", "price": 40, "size": [1, 1], "belt": true, "boxes": [[Vector3(0, .37, 0), Vector3(1.9, .74, 2.0)]]},
	"curva_izq": {"name": "Curva izquierda", "icon": "izquierda", "price": 120, "size": [2, 2], "belt": true, "boxes": [[Vector3(0, .37, 0), Vector3(3.96, .74, 3.96)]]},
	"curva_der": {"name": "Curva derecha", "icon": "derecha", "price": 120, "size": [2, 2], "belt": true, "boxes": [[Vector3(0, .37, 0), Vector3(3.96, .74, 3.96)]]},
	"cinta_sube": {"name": "Sube planta", "icon": "arriba", "price": 180, "size": [1, 3], "belt": true, "open": [1, 2], "height": 3.6, "ramp": [Vector3(0, 2.02, 0), Vector3(1.9, .24, 5.73), -29.2], "boxes": [[Vector3(0, .37, 2.72), Vector3(1.9, .74, .5)], [Vector3(0, 3.43, -2.72), Vector3(1.9, .24, .5)]]},
	"cinta_baja": {"name": "Baja planta", "icon": "abajo", "price": 180, "size": [1, 3], "belt": true, "open": [0, 1], "height": 3.6, "ramp": [Vector3(0, 2.02, 0), Vector3(1.9, .24, 5.73), 29.2], "boxes": [[Vector3(0, .37, -2.72), Vector3(1.9, .74, .5)], [Vector3(0, 3.43, 2.72), Vector3(1.9, .24, .5)]]},
	"cargador": {"name": "Cargador", "icon": "camion", "price": 350, "size": [1, 2], "bay": [5, 2], "belt": true, "height": 3.2, "ramp": [Vector3(0, 1.51, -.15), Vector3(1.9, .24, 3.91), -26.6], "boxes": [[Vector3(0, .37, 1.78), Vector3(1.9, .74, .4)]]},
	"cortadora": {"name": "Cortadora", "icon": "sierra", "price": 900, "size": [1, 2], "rate": 0.035, "accept": ["log"], "max_d": 0.72, "yield": 0.80, "boxes": [[Vector3(0, .32, 0), Vector3(1.9, .64, 3.9)], [Vector3(0, 1.35, 0), Vector3(1.86, 1.5, 2.4)]]},
	"cortadora_xl": {"name": "Cortadora XL", "icon": "sierra", "price": 14000, "size": [1, 3], "rate": 0.16, "accept": ["log"], "max_d": 2.0, "yield": 0.85, "boxes": [[Vector3(0, .32, 0), Vector3(1.9, .64, 5.9)], [Vector3(0, 1.7, 0), Vector3(1.94, 2.2, 3.6)]]},
	"refinadora": {"name": "Refinadora", "icon": "viga", "price": 2200, "size": [1, 2], "rate": 0.045, "accept": ["plank"], "max_d": 2.0, "yield": 0.90, "boxes": [[Vector3(0, .32, 0), Vector3(1.9, .64, 3.9)], [Vector3(0, 1.35, 0), Vector3(1.86, 1.5, 2.4)]]},
	"trituradora": {"name": "Trituradora", "icon": "astillas", "price": 1100, "size": [1, 1], "rate": 0.05, "accept": ["branch", "log", "plank"], "max_d": 0.5, "yield": 1.0, "boxes": [[Vector3(0, .32, 0), Vector3(1.9, .64, 1.9)], [Vector3(0, 1.4, 0), Vector3(1.7, 1.6, 1.4)]]},
	"prensa": {"name": "Prensa", "icon": "prensa", "price": 1800, "size": [1, 2], "rate": 0.05, "accept": ["chips"], "max_d": 2.0, "yield": 0.92, "boxes": [[Vector3(0, .32, 0), Vector3(1.9, .64, 3.9)], [Vector3(0, 1.6, 0), Vector3(1.8, 2.0, 2.8)]]},
	"clasificadora": {"name": "Clasificadora", "icon": "filtro", "price": 1200, "size": [1, 1], "boxes": [[Vector3(0, .36, 0), Vector3(1.9, .70, 1.9)], [Vector3(0, 1.92, 0), Vector3(1.9, .3, 1.9)]]},
	"almacen": {"name": "Almacén", "icon": "almacen", "price": 900, "size": [3, 2], "accept": ["log", "branch", "plank", "refined", "chips", "briquette"], "max_d": 9.0, "boxes": [[Vector3(0, 1.7, 0), Vector3(5.6, 3.4, 3.3)], [Vector3(0, .3, 0), Vector3(1.7, .7, 3.9)]]},
}

## slot: floor | edge | corner | object | roof | stairs | pad · price: monedas, en las que no gastan madera · wood: m³ de madera refinada · pack: plano necesario
var pieces := {
	"suelo": {"name": "Suelo", "icon": "suelo", "slot": "floor", "wood": 0.05, "pack": "basico", "boxes": [[Vector3(0, .035, 0), Vector3(2, .07, 2)]]},
	"pared": {"name": "Pared", "icon": "pared", "slot": "edge", "wood": 0.08, "pack": "basico", "boxes": [[Vector3(0, 1.4, 0), Vector3(2, 2.8, .14)]]},
	"pared_puerta": {"name": "Puerta", "icon": "puerta", "slot": "edge", "wood": 0.08, "pack": "basico", "boxes": [[Vector3(-.83, 1.4, 0), Vector3(.34, 2.8, .16)], [Vector3(.83, 1.4, 0), Vector3(.34, 2.8, .16)], [Vector3(0, 2.55, 0), Vector3(1.4, .5, .16)]]},
	"pared_porton": {"name": "Portón", "icon": "abierto", "slot": "edge", "wood": 0.05, "pack": "basico", "boxes": [[Vector3(-.93, 1.4, 0), Vector3(.14, 2.8, .2)], [Vector3(.93, 1.4, 0), Vector3(.14, 2.8, .2)], [Vector3(0, 2.55, 0), Vector3(1.8, .5, .16)]]},
	"pilar": {"name": "Pilar", "icon": "pilar", "slot": "corner", "wood": 0.05, "pack": "basico", "boxes": [[Vector3(0, 1.4, 0), Vector3(.26, 2.8, .26)]]},
	"techo_plano": {"name": "Techo plano", "icon": "suelo", "slot": "roof", "wood": 0.07, "pack": "basico", "boxes": [[Vector3(0, .05, 0), Vector3(2, .14, 2)]]},
	"pared_ventana": {"name": "Ventana", "icon": "ventana", "slot": "edge", "wood": 0.07, "pack": "taller", "boxes": [[Vector3(0, 1.4, 0), Vector3(2, 2.8, .14)]]},
	"techo_inclinado": {"name": "Tejado", "icon": "techo", "slot": "roof", "wood": 0.09, "pack": "taller", "boxes": [], "ramp": [Vector3(0, .56, 0), Vector3(2, .12, 2.3), -27.5], "height": 1.2},
	"techo_hastial": {"name": "Hastial", "icon": "arriba", "slot": "gable", "wood": 0.03, "pack": "taller", "boxes": [[Vector3(-.4, .35, 0), Vector3(1.0, .6, .1)]]},
	"escalera": {"name": "Escalera", "icon": "escalera", "slot": "stairs", "wood": 0.12, "pack": "taller", "boxes": [], "ramp": [Vector3(0, 1.31, 0), Vector3(1.7, .12, 4.9), -35.0], "size": [1, 2]},
	"valla": {"name": "Valla", "icon": "valla", "slot": "edge", "wood": 0.02, "pack": "decoracion", "boxes": [[Vector3(0, .5, 0), Vector3(2, 1.0, .1)]]},
	"farol": {"name": "Farol", "icon": "farol", "slot": "object", "wood": 0.02, "pack": "decoracion", "boxes": [[Vector3(0, 1.3, 0), Vector3(.2, 2.6, .2)]]},
	"banco": {"name": "Banco", "icon": "banco", "slot": "object", "wood": 0.03, "pack": "decoracion", "boxes": [[Vector3(0, .35, 0), Vector3(1.6, .7, .5)]]},
	"maceta": {"name": "Maceta", "icon": "maceta", "slot": "object", "wood": 0.02, "pack": "decoracion", "boxes": [[Vector3(0, .3, 0), Vector3(1.3, .6, .5)]]},
	"aparcamiento": {"name": "Aparcamiento", "icon": "aparcar", "slot": "pad", "price": 300, "pack": "aparcamiento", "size": [2, 5], "boxes": [[Vector3(0, .035, 0), Vector3(3.96, .07, 9.96)], [Vector3(-1.72, 1.45, 4.72), Vector3(.3, 2.9, .2)]]},
	"aparcamiento_grande": {"name": "Aparcamiento XL", "icon": "remolque", "slot": "pad", "price": 550, "pack": "aparcamiento", "size": [2, 11], "boxes": [[Vector3(0, .035, 0), Vector3(3.96, .07, 21.96)], [Vector3(-1.72, 1.45, 10.72), Vector3(.3, 2.9, .2)]]},
}

var packs := {
	"basico": {"name": "Planos básicos", "icon": "plano", "price": 0},
	"taller": {"name": "Planos de taller", "icon": "techo", "price": 600},
	"aparcamiento": {"name": "Planos de aparcamiento", "icon": "aparcar", "price": 500},
	"decoracion": {"name": "Planos de decoración", "icon": "maceta", "price": 400},
	"prefab": {"name": "Planos de naves", "icon": "casa", "price": 1800},
}

## Estructuras prediseñadas: tamaño en celdas; las piezas se generan en Prefabs.build()
var prefabs := {
	"cobertizo": {"name": "Cobertizo", "icon": "casa", "size": [2, 2], "pack": "prefab"},
	"nave": {"name": "Nave taller", "icon": "fabrica", "size": [3, 4], "pack": "prefab"},
}

## Requisitos: price en monedas · volume m³ vendidos en total · cap diámetro que debe cortar alguna herramienta propia
var zones := {
	"pinar": {"name": "Pinar de la Cabaña", "center": Vector2(0, 92), "mix": {"pino": 1.0}, "count": 78, "price": 0, "grass": ["7fb35a", "95c267"]},
	"abedular": {"name": "Abedular Dorado", "center": Vector2(-118, -5), "mix": {"abedul": 0.68, "arce": 0.32}, "count": 66, "price": 450, "volume": 2.0, "cap": 0.5, "grass": ["a3b551", "c0c566"]},
	"robledal": {"name": "Robledal Viejo", "center": Vector2(0, -100), "mix": {"roble": 0.76, "nogal": 0.24}, "count": 58, "price": 2500, "volume": 12.0, "cap": 0.8, "grass": ["84994a", "9fae5a"]},
	"secuoyas": {"name": "Valle de las Secuoyas", "center": Vector2(118, -5), "mix": {"secuoya": 0.86, "nogal": 0.14}, "count": 42, "price": 18000, "volume": 45.0, "cap": 1.0, "grass": ["5b8f5c", "7aa866"]},
}

## Puertas físicas entre zonas (posición y orientación en GeoMap.GATES)
var gates := {
	"g_abedular": {"zone": "abedular", "needs": ""},
	"g_robledal": {"zone": "robledal", "needs": "abedular"},
	"g_secuoyas": {"zone": "secuoyas", "needs": "robledal"},
	"g_secuoyas_sur": {"zone": "secuoyas", "needs": "robledal"},
	"g_puente": {"zone": "robledal", "needs": "robledal", "price": 4000, "name": "Puente del Lago", "icon": "puente"},
}

## size en celdas
var parcels := {
	"p_pinar": {"name": "Parcela del Pinar", "zone": "pinar", "center": Vector2(52, 108), "size": Vector2i(12, 10), "price": 500},
	"p_abedular": {"name": "Parcela del Abedular", "zone": "abedular", "center": Vector2(-136, 24), "size": Vector2i(12, 12), "price": 2000},
	"p_robledal": {"name": "Parcela del Robledal", "zone": "robledal", "center": Vector2(34, -122), "size": Vector2i(16, 14), "price": 9000},
	"p_secuoyas": {"name": "Parcela de las Secuoyas", "zone": "secuoyas", "center": Vector2(138, -40), "size": Vector2i(16, 16), "price": 60000},
}


func item(id: String) -> Dictionary:
	for t in [tools, vehicles, trailers, machines, pieces, packs, prefabs]:
		if t.has(id):
			return t[id]
	return {}


## Trabajo necesario para cortar una sección de diámetro d.
func cut_work(species_id: String, d: float) -> float:
	return maxf(1.0, species[species_id]["hard"] * pow(d / 0.3, 1.6) * 8.0)
