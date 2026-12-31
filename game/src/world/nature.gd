class_name Nature
extends RefCounted
## Rocas, arbustos y matas del mundo: volúmenes blandos de color liso hechos por código.

const ROCKS := 5
const BUSHES := 4
const TUFTS := 3
const LOW := 0.55              ## escala máxima de una piedra baja (unos 60 cm de alto)
## Bultos de cada roca: [centro, semiejes]. Miden en torno a 1 m de radio con escala 1.
const ROCK_SHAPES := [
	[[Vector3(0, 0.42, 0), Vector3(1.0, 0.78, 0.86)]],
	[[Vector3(0, 0.62, 0), Vector3(0.80, 1.12, 0.74)]],
	[[Vector3(-0.28, 0.40, 0), Vector3(0.84, 0.86, 0.80)], [Vector3(0.66, 0.20, 0.18), Vector3(0.54, 0.50, 0.56)]],
	[[Vector3(0, 0.24, 0), Vector3(1.12, 0.52, 0.86)], [Vector3(0.12, 0.72, -0.06), Vector3(0.72, 0.44, 0.62)]],
	[[Vector3(-0.10, 0.70, 0), Vector3(0.62, 1.20, 0.62)], [Vector3(0.60, 0.40, 0.10), Vector3(0.50, 0.78, 0.52)], [Vector3(-0.50, 0.22, 0.50), Vector3(0.50, 0.46, 0.48)]],
]
static var _cache := {}


## `far`: versión con la cuarta parte de triángulos para verla de lejos.
static func mesh(id: String, far := false) -> ArrayMesh:
	var key := id + ("_f" if far else "")
	if not _cache.has(key):
		var k := int(id.right(1))
		match id.left(-1):
			"roca": _cache[key] = _rock(k, 1 if far else 2)
			"arbusto": _cache[key] = _bush(k, 0 if far else 1)
			_: _cache[key] = _tuft(k)
	return _cache[key]


static func _rng(k: int) -> RandomNumberGenerator:
	var r := RandomNumberGenerator.new()
	r.seed = 500 + k * 77
	return r


## Puntos de un bulto de roca: una esfera con abolladuras suaves y la base aplanada.
static func _lump(q: Array, sub: int, rng: RandomNumberGenerator) -> Array:
	var ico: Array = TreeFactory.icosphere(sub)
	var cuts := []
	for i in 6:                    # caras desgastadas
		var n := Vector3(rng.randf_range(-1, 1), rng.randf_range(-0.3, 1), rng.randf_range(-1, 1)).normalized()
		cuts.append([n, rng.randf_range(0.80, 0.94)])
	var v := PackedVector3Array()
	for d: Vector3 in ico[0]:
		var p := d
		for c: Array in cuts:
			var over: float = p.dot(c[0]) - c[1]
			if over > 0.0:
				p -= c[0] * over * 0.8
		var w: Vector3 = q[0] + p * q[1]
		w.y = maxf(w.y, -0.25)
		v.append(w)
	return [v, ico[1]]


static func _rock(k: int, sub: int) -> ArrayMesh:
	var rng := _rng(k)
	var st := {"v": PackedVector3Array(), "i": PackedInt32Array()}
	for q: Array in ROCK_SHAPES[k]:
		_add(st, _lump(q, sub if q == ROCK_SHAPES[k][0] else 1, rng))
	var base := Color("8f959e").lerp(Color("a39a8e"), 0.25 * k)
	return _commit(st, func(p: Vector3, n: Vector3) -> Color:
		return base.darkened(0.16 * (1.0 - smoothstep(-0.2, 0.7, p.y))).lerp(base.lightened(0.16), smoothstep(0.45, 0.95, n.y)))


## Cascos convexos de colisión, en las mismas coordenadas que la malla.
static func rock_hulls(k: int, s: float) -> Array[PackedVector3Array]:
	var rng := _rng(k)
	var out: Array[PackedVector3Array] = []
	for q: Array in ROCK_SHAPES[k]:
		var pts: PackedVector3Array = _lump(q, 1, rng)[0]
		for i in pts.size():
			pts[i] *= s
		out.append(pts)
	return out


static func _bush(k: int, sub: int) -> ArrayMesh:
	var rng := _rng(40 + k)
	var st := {"v": PackedVector3Array(), "i": PackedInt32Array()}
	var n := 3 + k % 3
	for i in n:
		var a := TAU * i / n + rng.randf_range(-0.3, 0.3)
		var r := 0.0 if i == 0 else rng.randf_range(0.40, 0.58)
		var s := rng.randf_range(0.52, 0.62) if i == 0 else rng.randf_range(0.34, 0.46)
		var ico: Array = TreeFactory.icosphere(sub + 1 if i == 0 else sub)
		var v := PackedVector3Array()
		for d: Vector3 in ico[0]:
			v.append(Vector3(cos(a) * r, s * 0.72, sin(a) * r) + d * Vector3(s, s * 0.92, s))
		_add(st, [v, ico[1]])
	var low := Color("3c8f45").lerp(Color("5a9a38"), k / 3.0)
	var high := Color("79c257").lerp(Color("a3cf55"), k / 3.0)
	return _commit(st, func(p: Vector3, nn: Vector3) -> Color: return low.lerp(high, smoothstep(0.0, 1.0, p.y * 0.7 + nn.y * 0.3)))


## Mata de hojas gruesas y romas.
static func _tuft(k: int) -> ArrayMesh:
	var rng := _rng(80 + k)
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var c := PackedColorArray()
	var idx := PackedInt32Array()
	for i in 4 + k:
		var a := TAU * i / (4 + k) + rng.randf_range(-0.4, 0.4)
		var h := rng.randf_range(0.26, 0.46)
		var out := Vector3(cos(a), 0, sin(a))
		var side := Vector3(-out.z, 0, out.x) * 0.055
		var o := v.size()
		for q: Array in [[0.0, 0.8], [0.55, 1.0], [0.9, 0.62]]:
			var y: float = q[0]
			var p := out * (0.05 + 0.20 * y * y) + Vector3(0, h * y, 0)
			v.append(p - side * q[1])
			v.append(p + side * q[1])
			for e in 2:
				n.append((Vector3.UP + out * 0.35).normalized())
				c.append(Color("4f9a3c").lerp(Color("9ccf55"), y))
		v.append(out * 0.27 + Vector3(0, h, 0))
		n.append(Vector3.UP)
		c.append(Color("a9d65c"))
		idx.append_array([o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4, o + 3, o + 5, o + 4, o + 4, o + 5, o + 6])
	return _mesh(v, n, c, idx)


static func _add(st: Dictionary, part: Array) -> void:
	var o: int = st["v"].size()
	st["v"].append_array(part[0])
	for i: int in part[1]:
		st["i"].append(o + i)


static func _commit(st: Dictionary, paint: Callable) -> ArrayMesh:
	var v: PackedVector3Array = st["v"]
	var idx: PackedInt32Array = st["i"]
	var n := PackedVector3Array()
	n.resize(v.size())
	for i in range(0, idx.size(), 3):
		var f := (v[idx[i + 2]] - v[idx[i]]).cross(v[idx[i + 1]] - v[idx[i]])
		for e in 3:
			n[idx[i + e]] += f
	var c := PackedColorArray()
	for i in v.size():
		n[i] = n[i].normalized()
		c.append(paint.call(v[i], n[i]))
	return _mesh(v, n, c, idx)


static func _mesh(v: PackedVector3Array, n: PackedVector3Array, c: PackedColorArray, idx: PackedInt32Array) -> ArrayMesh:
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_NORMAL] = n
	arr[Mesh.ARRAY_COLOR] = c
	arr[Mesh.ARRAY_INDEX] = idx
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m
