class_name GeoMap
extends RefCounted
## Forma analítica del mundo: relieve, caminos, explanadas, agua y pasos entre zonas.
## Se hornea con bake.gd; en partida solo se consulta la rejilla de alturas.

const HALF := 192.0
const STEP := 2.0
const N := 193
const WATER_Y := 0.0
const LAKE := Vector2(0, -2)
const LAKE_R := 26.0
const BRIDGE_Y := 1.5

## Caminos: listas de puntos (x, z)
const ROADS := [
	[Vector2(-24, 112), Vector2(-12, 108), Vector2(0, 104), Vector2(-10, 86), Vector2(-38, 64), Vector2(-59, 43), Vector2(-84, 24), Vector2(-112, 4), Vector2(-108, -20),
		Vector2(-84, -38), Vector2(-59, -53), Vector2(-28, -78), Vector2(0, -96), Vector2(30, -86), Vector2(59, -53), Vector2(86, -36), Vector2(112, -14), Vector2(104, 12), Vector2(84, 26), Vector2(59, 43), Vector2(34, 74), Vector2(20, 92), Vector2(0, 104)],
	[Vector2(6, 100), Vector2(2, 72), Vector2(0, 34)],
	[Vector2(0, -36), Vector2(0, -66), Vector2(0, -96)],
	[Vector2(20, 92), Vector2(38, 104)],
	[Vector2(-112, 4), Vector2(-122, 18)],
	[Vector2(30, -86), Vector2(34, -106)],
	[Vector2(112, -14), Vector2(121, -36)],
]

## Explanadas: [centro, semitamaño, margen]
const PADS := [
	[Vector2(-24, 121), Vector2(5, 7), 6.0],      # cabaña
	[Vector2(-17, 98), Vector2(7, 7), 5.0],       # tienda
	[Vector2(17, 112), Vector2(9, 9), 5.0],       # punto de venta
	[Vector2(-4, 118), Vector2(8, 5), 5.0],       # aparcamiento
]

## id de puerta: [posición, dirección del camino]
const GATES := {
	"g_abedular": [Vector2(-59, 43), Vector2(-0.76, -0.65)],
	"g_robledal": [Vector2(-59, -53), Vector2(0.80, -0.60)],
	"g_secuoyas": [Vector2(59, -53), Vector2(0.76, 0.65)],
	"g_secuoyas_sur": [Vector2(59, 43), Vector2(-0.70, 0.71)],
	"g_puente": [Vector2(0, 32), Vector2(0, -1)],
}

static var _n1: FastNoiseLite
static var _n2: FastNoiseLite
static var _pad_h := {}
static var heights := PackedFloat32Array()


static func _init_noise() -> void:
	if _n1:
		return
	_n1 = FastNoiseLite.new()
	_n1.seed = 11
	_n1.frequency = 0.011
	_n1.fractal_octaves = 2
	_n2 = FastNoiseLite.new()
	_n2.seed = 5
	_n2.frequency = 0.05


static func _base(p: Vector2) -> float:
	return 2.6 + 1.5 * _n1.get_noise_2dv(p)


static func road_dist(p: Vector2) -> float:
	var d := INF
	for r: Array in ROADS:
		for i in r.size() - 1:
			d = minf(d, Geometry2D.get_closest_point_to_segment(p, r[i], r[i + 1]).distance_to(p))
	return d


static func all_pads() -> Array:
	var out := PADS.duplicate()
	for id in DB.parcels:
		var q: Dictionary = DB.parcels[id]
		out.append([q["center"], Vector2(q["size"]) * DB.CELL * 0.5 + Vector2(1, 1), 7.0])
	return out


static func pad_dist(p: Vector2, pad: Array) -> float:
	var q: Vector2 = (p - pad[0]).abs() - pad[1]
	return Vector2(maxf(q.x, 0), maxf(q.y, 0)).length() + minf(maxf(q.x, q.y), 0.0)


static func zone_at(p: Vector2) -> String:
	var best := ""
	var bd := INF
	for id in DB.zones:
		var d: float = p.distance_to(DB.zones[id]["center"])
		if d < bd:
			bd = d
			best = id
	return best


## Devuelve [altura visual, altura de colisión, factor de cresta, distancia al camino]
static func sample(x: float, z: float) -> Array:
	_init_noise()
	var p := Vector2(x, z)
	var wob := _n2.get_noise_2dv(p)
	var h := _base(p) + 0.35 * wob
	var rd := road_dist(p)
	# frontera entre las dos zonas más próximas
	var d1 := INF
	var d2 := INF
	for id in DB.zones:
		var d: float = p.distance_to(DB.zones[id]["center"])
		if d < d1:
			d2 = d1
			d1 = d
		elif d < d2:
			d2 = d
	var ridge := smoothstep(10.5, 3.0, (d2 - d1) * 0.5 + wob * 1.2) * (1.0 - smoothstep(8.5, 4.6, rd))
	# montañas exteriores (norte, este y oeste) y océano al sur
	var e := maxf(absf(x), -z) + wob * 5.0
	var edge := smoothstep(160.0, 186.0, e)
	var land := h + ridge * (11.0 + 5.0 * _n1.get_noise_2d(x * 2.5, z * 2.5)) + edge * (34.0 + 12.0 * wob)
	var ld := p.distance_to(LAKE) + wob * 3.0
	var lake := smoothstep(LAKE_R + 6.0, LAKE_R - 5.0, ld)
	var sea := smoothstep(152.0, 168.0, z + wob * 5.0)
	# explanadas
	for pad in all_pads():
		var pd := pad_dist(p, pad)
		if pd < pad[2]:
			if not _pad_h.has(pad[0]):
				_pad_h[pad[0]] = snappedf(_base(pad[0]), 0.1)
			land = lerpf(_pad_h[pad[0]], land, smoothstep(0.0, pad[2], pd))
	# cabeceras del puente
	for bz: float in [33.0, -37.0]:
		var bd := pad_dist(p, [Vector2(0, bz), Vector2(3.6, 3.0)])
		if bd < 7.0:
			land = lerpf(BRIDGE_Y, land, smoothstep(0.0, 7.0, bd))
			lake *= smoothstep(-0.5, 3.0, bd)
	var y := lerpf(lerpf(land, -3.6, lake), -5.0, sea)
	# colisión: el agua y las crestas se convierten en barreras infranqueables
	var col := y + ridge * 14.0 + edge * 20.0
	if y < WATER_Y - 0.25 and not (absf(x) < 4.2 and absf(z - LAKE.y) < 40.0):
		col = 9.0
	return [y, col, maxf(ridge, edge), rd]


static func _idx(x: float, z: float) -> Vector2:
	return Vector2(clampf((x + HALF) / STEP, 0, N - 1.001), clampf((z + HALF) / STEP, 0, N - 1.001))


## Altura del terreno por interpolación de la rejilla horneada.
static func height(x: float, z: float) -> float:
	if heights.is_empty():
		return sample(x, z)[0]
	var g := _idx(x, z)
	var i := int(g.x)
	var j := int(g.y)
	var f := g - Vector2(i, j)
	var a := heights[j * N + i]
	var b := heights[j * N + i + 1]
	var c := heights[(j + 1) * N + i]
	var d := heights[(j + 1) * N + i + 1]
	return lerpf(lerpf(a, b, f.x), lerpf(c, d, f.x), f.y)


static func ground(p: Vector3) -> Vector3:
	return Vector3(p.x, height(p.x, p.z), p.z)


static func normal(x: float, z: float) -> Vector3:
	return Vector3(height(x - 1, z) - height(x + 1, z), 2.0, height(x, z - 1) - height(x, z + 1)).normalized()


## Zona de base inicial (cabaña, tienda y punto de venta): lo que se deja aquí no caduca.
static func in_base(p: Vector3) -> bool:
	return absf(p.x + 2.0) < 34.0 and absf(p.z - 108.0) < 22.0
