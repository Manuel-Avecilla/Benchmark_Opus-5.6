class_name GeoMap
extends RefCounted
## Forma analítica del mundo: relieve, caminos, explanadas, agua y pasos entre zonas.
## Se hornea con bake.gd; en partida solo se consulta la rejilla de alturas.

const HALF := 192.0
const STEP := 1.0
const N := 385
const WATER_Y := 0.0
const LAKE := Vector2(0, -2)
const LAKE_R := 26.5
const BRIDGE_Y := 1.5

## Límites del mundo: rectos y alineados. El relieve se adapta a ellos, no al revés.
const LIMIT := 161.0          ## caras oeste (-x), este (+x) y norte (-z)
const SEA_Z := 150.0          ## cara sur, en la orilla del mar
const WALL := 12.0            ## grosor de los muros exteriores
const WALL_TOP := 80.0        ## altura: nada pasa por encima
const RIDGE_W := 7.5          ## semiancho de las crestas entre zonas
const PASS_W := 4.9           ## semiancho del paso en cada puerta
const LAKE_SIDES := 48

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
	[Vector2(-24, 121), Vector2(5, 7), 9.0],      # cabaña
	[Vector2(-17, 98), Vector2(7, 7), 9.0],       # tienda
	[Vector2(17, 112), Vector2(9, 9), 9.0],       # punto de venta
	[Vector2(-4, 118), Vector2(8, 5), 9.0],       # aparcamiento
	[Vector2(-4, 132), Vector2(9, 6.5), 7.0],     # remolques
]
const VILLAGE := Vector2(-2, 108)                  # todas comparten la cota de la aldea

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
static var _n3: FastNoiseLite
static var _n4: FastNoiseLite
static var _pad_h := {}
static var _ridges: Array = []
static var _lake: PackedVector2Array
static var heights := PackedFloat32Array()


static func _noise(sd: int, f: float, oct: int) -> FastNoiseLite:
	var n := FastNoiseLite.new()
	n.seed = sd
	n.frequency = f
	n.fractal_octaves = oct
	return n


static func init_noise() -> void:
	if _n4:
		return
	_n1 = _noise(11, 0.011, 2)       # colinas amplias
	_n2 = _noise(5, 0.05, 5)
	_n3 = _noise(23, 0.034, 2)       # lomas y hondonadas
	_n4 = _noise(41, 0.115, 2)       # baches y montículos


static func _base(p: Vector2) -> float:
	return 4.0 + 2.7 * _n1.get_noise_2dv(p)


## Relieve menudo: lomas, montículos sueltos y baches (m).
static func _detail(p: Vector2) -> float:
	var knoll := maxf(0.0, _n3.get_noise_2d(p.x * 0.7 - 400.0, p.y * 0.7 + 130.0) - 0.16)
	return 1.35 * _n3.get_noise_2dv(p) + 3.4 * knoll + 0.42 * _n4.get_noise_2dv(p) + 0.09 * _n2.get_noise_2d(p.x * 5.0, p.y * 5.0)


## ------------------------------------------------------------------ límites

## Crestas entre zonas: rectas sobre la mediatriz de los centros. {gate, mid, n (normal), t (a lo largo, hacia fuera)}
static func ridges() -> Array:
	if _ridges.is_empty():
		for q: Array in [["g_abedular", "pinar", "abedular"], ["g_robledal", "robledal", "abedular"], ["g_secuoyas", "robledal", "secuoyas"], ["g_secuoyas_sur", "pinar", "secuoyas"]]:
			var a: Vector2 = DB.zones[q[1]]["center"]
			var b: Vector2 = DB.zones[q[2]]["center"]
			var n := (b - a).normalized()
			var t := n.orthogonal()
			var mid := (a + b) * 0.5
			if t.dot(mid - LAKE) < 0.0:
				t = -t
			_ridges.append({"gate": q[0], "mid": mid, "n": n, "t": t})
	return _ridges


## Barreras rectangulares: [centro, semitamaño (a lo largo, a lo ancho), dirección a lo largo]
static func barriers() -> Array:
	var out := []
	var w := WALL * 0.5
	var midz := (SEA_Z - LIMIT) * 0.5
	var hz := (SEA_Z + LIMIT) * 0.5 + WALL
	out.append([Vector2(-LIMIT - w, midz), Vector2(hz, w), Vector2(0, 1)])
	out.append([Vector2(LIMIT + w, midz), Vector2(hz, w), Vector2(0, 1)])
	out.append([Vector2(0, -LIMIT - w), Vector2(LIMIT + WALL, w), Vector2(1, 0)])
	out.append([Vector2(0, SEA_Z + w), Vector2(LIMIT + WALL, w), Vector2(1, 0)])
	for r: Dictionary in ridges():
		for q: Array in [[PASS_W, 150.0], [-58.0, -PASS_W]]:       # tramo exterior y tramo hasta el lago
			out.append([r["mid"] + r["t"] * (q[0] + q[1]) * 0.5, Vector2((q[1] - q[0]) * 0.5, RIDGE_W), r["t"]])
	for sx: float in [-1.0, 1.0]:                                  # barandillas del puente
		out.append([Vector2(sx * 3.35, LAKE.y), Vector2(36.0, 0.3), Vector2(0, 1)])
	return out


## Las dos mitades del lago (a cada lado del puente), como polígonos convexos.
static func lake_halves() -> Array[PackedVector2Array]:
	var out: Array[PackedVector2Array] = []
	for sx: float in [-1.0, 1.0]:
		var pts := PackedVector2Array()
		var half := Vector2(3.1, 0)
		half.y = sqrt(LAKE_R * LAKE_R - half.x * half.x)
		pts.append(LAKE + Vector2(sx * half.x, half.y))
		for i in LAKE_SIDES + 1:
			var a := TAU * i / LAKE_SIDES
			var q := Vector2(sin(a), cos(a)) * LAKE_R
			if q.x * sx > half.x + 0.3 and i < LAKE_SIDES:
				pts.append(LAKE + q)
		pts.append(LAKE + Vector2(sx * half.x, -half.y))
		out.append(pts)
	return out


## Distancia con signo a la barrera más próxima (negativa dentro) y dirección de salida.
static func limit_dist(p: Vector2) -> Array:
	var best := INF
	var dir := Vector2.ZERO
	for b: Array in barriers():
		var u: Vector2 = b[2]
		var v := u.orthogonal()
		var d: Vector2 = p - b[0]
		var l := Vector2(d.dot(u), d.dot(v))
		var q: Vector2 = l.abs() - b[1]
		var dist := Vector2(maxf(q.x, 0), maxf(q.y, 0)).length() + minf(maxf(q.x, q.y), 0.0)
		if dist < best:
			best = dist
			dir = v * signf(l.y) if q.y > q.x else u * signf(l.x)
	var l := p - LAKE
	if absf(p.x) > 3.1 and l.length() - LAKE_R < best:
		best = l.length() - LAKE_R
		dir = l.normalized()
	return [best, dir]


static func is_inside(p: Vector3, margin := 0.0) -> bool:
	return limit_dist(Vector2(p.x, p.z))[0] > margin


## Lleva un punto a la zona permitida más cercana, con `margin` metros de holgura.
static func clamp_inside(p: Vector3, margin := 0.5) -> Vector3:
	var q := Vector2(p.x, p.z)
	for i in 6:
		var l := limit_dist(q)
		if l[0] >= margin - 0.01:
			break
		q += l[1] * (margin - l[0])
	return Vector3(q.x, p.y, q.y)


## ------------------------------------------------------------------ relieve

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


## Orilla: baja suave hasta el límite y se hunde al otro lado. d = m tierra adentro.
static func _shore(d: float) -> float:
	return 0.45 + d * 0.14 if d > 0.0 else maxf(-3.8, 0.45 + d * 0.5)


## Devuelve [altura, factor de cresta, distancia al camino]
static func sample(x: float, z: float) -> Array:
	init_noise()
	var p := Vector2(x, z)
	var rd := road_dist(p)
	# caminos: siguen las colinas amplias, casi sin baches
	var y := _base(p) + _detail(p) * lerpf(0.16, 1.0, smoothstep(2.6, 11.0, rd))
	# explanadas
	for pad in all_pads():
		var pd := pad_dist(p, pad)
		if pd < pad[2]:
			y = lerpf(pad_height(pad[0]), y, smoothstep(0.0, pad[2], pd))
	# crestas: rectas, con el pie en la barrera y abiertas en las puertas
	var ridge := 0.0
	for r: Dictionary in ridges():
		var d: Vector2 = p - r["mid"]
		var along := d.dot(r["t"])
		if along > -58.0:
			ridge = maxf(ridge, smoothstep(RIDGE_W + 0.4, 2.5, absf(d.dot(r["n"]))) * smoothstep(PASS_W - 0.4, PASS_W + 3.8, absf(along)))
	# montañas en tres lados, mar al sur y lago en el centro
	var edge := smoothstep(LIMIT - 1.0, LIMIT + 25.0, maxf(absf(x), -z))
	var ds := SEA_Z - z
	var dl := p.distance_to(LAKE) - LAKE_R
	var dw := minf(ds, dl)
	var rock := ridge * smoothstep(-7.0, 0.0, dw)
	y = lerpf(minf(y, _shore(dw) + 40.0 * smoothstep(3.0, 14.0, dw)), _shore(dw), smoothstep(13.0, 2.0, dw))
	y += rock * (11.0 + 5.0 * _n1.get_noise_2d(x * 2.5, z * 2.5) + 1.6 * _n4.get_noise_2dv(p))
	y += edge * (34.0 + 9.0 * _n2.get_noise_2d(x * 0.8, z * 0.8) + 3.0 * _n4.get_noise_2dv(p))
	# cabeceras del puente
	for bz: float in [33.0, -37.0]:
		var bd := pad_dist(p, [Vector2(0, bz), Vector2(3.6, 3.0)])
		if bd < 11.0:
			y = lerpf(BRIDGE_Y - 0.04, y, smoothstep(0.0, 11.0, bd))
	return [y, maxf(rock, edge), rd]


static func pad_height(center: Vector2) -> float:
	init_noise()
	if not _pad_h.has(center):
		var c := center
		for q: Array in PADS:
			if q[0] == center:
				c = VILLAGE
		_pad_h[center] = snappedf(_base(c), 0.1)
	return _pad_h[center]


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
	return absf(p.x + 2.0) < 34.0 and absf(p.z - 113.0) < 27.0
