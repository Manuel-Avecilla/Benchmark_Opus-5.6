class_name TreeFactory
extends RefCounted
## Genera variantes de cada especie: datos del tronco (con ramas) y mallas del árbol en pie.
## Un árbol concreto = variante × escala, así cientos de árboles comparten pocas mallas.

const VARIANTS := 5
static var _cache := {}
static var _leaf_mat: ShaderMaterial


static func leaf_material() -> ShaderMaterial:
	if _leaf_mat == null:
		_leaf_mat = ShaderMaterial.new()
		_leaf_mat.shader = load("res://src/world/leaf.gdshader")
	return _leaf_mat


## {trunk: WoodData, height, wood: ArrayMesh, leaf: ArrayMesh, leaf_far: ArrayMesh}
static func get_variant(sp: String, i: int) -> Dictionary:
	var key := "%s%d" % [sp, i]
	if not _cache.has(key):
		_cache[key] = _make(sp, i)
	return _cache[key]


## Escala final: size 0..1 recorre el rango de tamaños de la especie.
static func scale_for(sp: String, i: int, size: float) -> float:
	var s: Dictionary = DB.species[sp]
	return lerpf(s["h"][0], s["h"][1], size) / get_variant(sp, i)["height"]


static func _make(sp: String, i: int) -> Dictionary:
	var s: Dictionary = DB.species[sp]
	var rng := RandomNumberGenerator.new()
	rng.seed = hash(sp) + i * 101
	var h_mid: float = (s["h"][0] + s["h"][1]) * 0.5
	# de delgado (0) a grueso (VARIANTS-1), compensado para que la escala no desborde el rango
	var r: float = lerpf(s["r"][0], s["r"][1], (i + 0.5) / VARIANTS)
	var shape: String = s["shape"]
	var conif := shape == "conifer" or shape == "giant"
	var tl: float = h_mid * {"conifer": 0.84, "giant": 0.86, "slim": 0.72, "round": 0.56, "wide": 0.52}[shape]
	var trunk := WoodData.make_log(sp, tl, r, r * (0.42 if conif else 0.62))
	var nb: int = {"conifer": 4, "giant": 5, "slim": 3, "round": 4, "wide": 5}[shape]
	var yaw := rng.randf() * TAU
	for k in nb:
		var f := (k + rng.randf_range(0.2, 0.8)) / nb
		var t: float
		var blen: float
		var br: float
		var pitch: float
		if conif:
			t = tl * lerpf(0.34, 0.80, f)
			var rt := trunk.radius_at(t)
			blen = h_mid * (0.13 if shape == "conifer" else 0.10) * lerpf(1.15, 0.7, f)
			br = maxf(0.035, rt * 0.34)
			pitch = deg_to_rad(rng.randf_range(68, 82))
		else:
			t = tl * lerpf(0.55, 0.92, f)
			blen = h_mid * {"slim": 0.17, "round": 0.24, "wide": 0.29}[shape] * rng.randf_range(0.85, 1.15)
			br = maxf(0.045, trunk.radius_at(t) * (0.52 if shape == "wide" else 0.44))
			pitch = deg_to_rad(rng.randf_range(40, 58))
		yaw += TAU * 0.382 + rng.randf_range(-0.3, 0.3)
		trunk.branches.append({"t": t, "yaw": wrapf(yaw, 0, TAU), "pitch": pitch, "len": blen, "r0": br, "r1": br * 0.6})
	var wm := WoodMesh.new()
	var bark := Color(s["bark"])
	var wood := Color(s["wood"])
	var up := Vector3(0, tl * 0.5, 0)
	wm.cone(Transform3D(Basis.IDENTITY, up), tl, trunk.r0, trunk.r1, WoodMesh.sides_for(r), bark, wood, s["pattern"], false, true, 0.45 if conif else 0.6)
	for b in trunk.branches:
		var x := trunk.branch_transform(b)
		x.origin += up
		wm.cone(x, b["len"], b["r0"], b["r1"], 6, bark, wood, s["pattern"], false, false)
	var out := {"trunk": trunk, "height": h_mid, "wood": wm.commit()}
	for lod in 2:
		out["leaf" if lod == 0 else "leaf_far"] = _canopy(shape, h_mid, trunk, s, rng.seed, 2 - lod)
	return out


static func _canopy(shape: String, h: float, trunk: WoodData, s: Dictionary, rseed: int, sub: int) -> ArrayMesh:
	var rng := RandomNumberGenerator.new()
	rng.seed = rseed + 7
	var st := {"v": PackedVector3Array(), "n": PackedVector3Array(), "i": PackedInt32Array()}
	match shape:
		"conifer":
			var n := 4
			for k in n:
				var f := float(k) / (n - 1)
				_skirt(st, Vector3(rng.randf_range(-.05, .05), h * lerpf(0.30, 0.74, f), rng.randf_range(-.05, .05)), h * lerpf(0.205, 0.095, f), h * lerpf(0.31, 0.27, f), 14 if sub == 2 else 8, rng)
		"giant":
			for k in 6:
				var f := k / 5.0
				_skirt(st, Vector3(rng.randf_range(-.3, .3), h * lerpf(0.42, 0.84, f), rng.randf_range(-.3, .3)), h * lerpf(0.115, 0.055, f), h * lerpf(0.17, 0.16, f), 14 if sub == 2 else 8, rng)
			for b in trunk.branches:
				if b["t"] < h * 0.5:
					var x := trunk.branch_transform(b)
					_blob(st, x * Vector3(0, b["len"] * 0.45, 0) + Vector3(0, trunk.length * 0.5, 0), Vector3(1.5, .8, 1.5) * h * 0.028, sub, rng)
		"slim":
			_blob(st, Vector3(0, h * 0.76, 0), Vector3(0.135, 0.235, 0.135) * h, sub, rng)
			for b in trunk.branches:
				var x := trunk.branch_transform(b)
				_blob(st, x * Vector3(0, b["len"] * 0.45, 0) + Vector3(0, trunk.length * 0.5, 0), Vector3(0.10, 0.12, 0.10) * h * rng.randf_range(0.9, 1.15), sub, rng)
		_:
			var k := 0.20 if shape == "round" else 0.215
			_blob(st, Vector3(0, h * 0.78, 0), Vector3(k * 1.12, k, k * 1.12) * h, sub, rng)
			for b in trunk.branches:
				var x := trunk.branch_transform(b)
				_blob(st, x * Vector3(0, b["len"] * 0.5, 0) + Vector3(0, trunk.length * 0.5 + h * 0.04, 0), Vector3(0.155, 0.125, 0.155) * h * rng.randf_range(0.9, 1.2), sub, rng)
	var lo := INF
	var hi := -INF
	for p in st.v:
		lo = minf(lo, p.y)
		hi = maxf(hi, p.y)
	var c := PackedColorArray()
	var dark := Color(s["leaf"][0])
	var light := Color(s["leaf"][1])
	for q in st.v.size():
		var f: float = clampf(0.62 * (st.v[q].y - lo) / (hi - lo) + 0.38 * (st.n[q].y * 0.5 + 0.5), 0.0, 1.0)
		var col := dark.lerp(light, smoothstep(0.1, 0.95, f))
		c.append(Color(col.r, col.g, col.b, clampf((st.v[q].y - lo) / (hi - lo), 0, 1)))
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = st.v
	arr[Mesh.ARRAY_NORMAL] = st.n
	arr[Mesh.ARRAY_COLOR] = c
	arr[Mesh.ARRAY_INDEX] = st.i
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	m.surface_set_material(0, leaf_material())
	return m


## Falda cónica redondeada (un piso de conífera) con borde ondulado.
static func _skirt(st: Dictionary, base: Vector3, r: float, h: float, sides: int, rng: RandomNumberGenerator) -> void:
	var prof := [Vector2(0.0, 0.10), Vector2(0.72, 0.02), Vector2(1.0, 0.03), Vector2(0.96, 0.12), Vector2(0.62, 0.42), Vector2(0.30, 0.76), Vector2(0.10, 0.96), Vector2(0.0, 1.0)]
	var o: int = st.v.size()
	var ph := rng.randf() * TAU
	for k in prof.size():
		var q: Vector2 = prof[k]
		var a: Vector2 = prof[maxi(k - 1, 0)]
		var b: Vector2 = prof[mini(k + 1, prof.size() - 1)]
		var tan2 := Vector2((b.x - a.x) * r, (b.y - a.y) * h).normalized()
		for i in sides:
			var ang := TAU * i / sides
			var wav := 1.0 + 0.07 * sin(ang * 5.0 + ph) * q.x
			var dy := -0.05 * h * (0.5 + 0.5 * sin(ang * 5.0 + ph)) * smoothstep(0.5, 1.0, q.x)
			st.v.append(base + Vector3(cos(ang) * q.x * r * wav, q.y * h + dy, sin(ang) * q.x * r * wav))
			st.n.append(Vector3(cos(ang) * tan2.y, -tan2.x, sin(ang) * tan2.y).normalized() if k > 0 and k < prof.size() - 1 else Vector3(0, -1 if k == 0 else 1, 0))
	for k in prof.size() - 1:
		for i in sides:
			var a := o + k * sides + i
			var b := o + k * sides + (i + 1) % sides
			st.i.append_array([a, b, a + sides, b, b + sides, a + sides])


static var _ico := {}

static func _blob(st: Dictionary, c: Vector3, r: Vector3, sub: int, rng: RandomNumberGenerator) -> void:
	if not _ico.has(sub):
		_ico[sub] = _icosphere(sub)
	var ico: Array = _ico[sub]
	var o: int = st.v.size()
	var p1 := rng.randf() * TAU
	var p2 := rng.randf() * TAU
	for d: Vector3 in ico[0]:
		var k := 1.0 + 0.06 * sin(d.x * 4.0 + p1) + 0.06 * sin(d.z * 4.5 + d.y * 2.0 + p2)
		st.v.append(c + d * r * k)
		st.n.append((d / r).normalized())
	for q in ico[1]:
		st.i.append(o + q)


static func _icosphere(sub: int) -> Array:
	var t := (1.0 + sqrt(5.0)) / 2.0
	var v: Array[Vector3] = [Vector3(-1, t, 0), Vector3(1, t, 0), Vector3(-1, -t, 0), Vector3(1, -t, 0), Vector3(0, -1, t), Vector3(0, 1, t), Vector3(0, -1, -t), Vector3(0, 1, -t), Vector3(t, 0, -1), Vector3(t, 0, 1), Vector3(-t, 0, -1), Vector3(-t, 0, 1)]
	for i in v.size():
		v[i] = v[i].normalized()
	# orden de caras horario visto desde fuera (convención de Godot)
	var f := [0, 5, 11, 0, 1, 5, 0, 7, 1, 0, 10, 7, 0, 11, 10, 1, 9, 5, 5, 4, 11, 11, 2, 10, 10, 6, 7, 7, 8, 1, 3, 4, 9, 3, 2, 4, 3, 6, 2, 3, 8, 6, 3, 9, 8, 4, 5, 9, 2, 11, 4, 6, 10, 2, 8, 7, 6, 9, 1, 8]
	for s in sub:
		var nf := []
		var mid := {}
		for q in range(0, f.size(), 3):
			var m := []
			for e in 3:
				var a: int = f[q + e]
				var b: int = f[q + (e + 1) % 3]
				var key := Vector2i(mini(a, b), maxi(a, b))
				if not mid.has(key):
					v.append(((v[a] + v[b]) * 0.5).normalized())
					mid[key] = v.size() - 1
				m.append(mid[key])
			nf.append_array([f[q], m[0], m[2], f[q + 1], m[1], m[0], f[q + 2], m[2], m[1], m[0], m[1], m[2]])
		f = nf
	return [v, f]
