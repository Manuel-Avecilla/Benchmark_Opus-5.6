class_name WoodMesh
extends RefCounted
## Construye por código las mallas de madera. Cada pieza es un tronco de cono con
## tapas propias: cortar nunca produce huecos ni normales inválidas.

var v := PackedVector3Array()
var n := PackedVector3Array()
var c := PackedColorArray()
var uv := PackedVector2Array()
var uv2 := PackedVector2Array()
var idx := PackedInt32Array()

static var _mat: ShaderMaterial


static func material() -> ShaderMaterial:
	if _mat == null:
		_mat = ShaderMaterial.new()
		_mat.shader = load("res://src/wood/wood.gdshader")
	return _mat


func cone(xf: Transform3D, len_: float, a: float, b: float, sides: int, bark: Color, wood: Color, pattern: float, cap0 := true, cap1 := true, flare := 0.0) -> void:
	var rings := 2 if len_ < 1.2 else (3 if len_ < 4.0 else 5)
	var base := v.size()
	var ys := []
	var rs := []
	if flare > 0.0:  # ensanche de la base del árbol en pie
		ys = [0.0, len_ * 0.02, len_ * 0.06]
		rs = [a * (1.0 + flare), a * (1.0 + flare * 0.35), a * 1.02]
		for i in range(1, rings):
			ys.append(lerpf(len_ * 0.06, len_, float(i) / (rings - 1)))
			rs.append(lerpf(a, b, ys[-1] / len_))
	else:
		for i in rings:
			ys.append(len_ * i / (rings - 1))
			rs.append(lerpf(a, b, float(i) / (rings - 1)))
		# cantos romos en los extremos con tapa
		if cap0 and len_ > a:
			ys.insert(1, a * 0.16)
			rs.insert(1, a)
			rs[0] = a * 0.84
		if cap1 and len_ > b:
			ys.insert(ys.size() - 1, len_ - b * 0.16)
			rs.insert(rs.size() - 1, b)
			rs[-1] = b * 0.84
	var slope := (a - b) / maxf(len_, 0.01)
	for i in ys.size():
		for s in sides + 1:
			var ang := TAU * s / sides
			var d := Vector3(cos(ang), 0, sin(ang))
			v.append(xf * (d * rs[i] + Vector3(0, ys[i] - len_ * 0.5, 0)))
			n.append((xf.basis * (d + Vector3(0, slope, 0))).normalized())
			c.append(Color(bark.r, bark.g, bark.b, 1.0))
			uv.append(Vector2(float(s) / sides, ys[i] + xf.origin.y))
			uv2.append(Vector2(pattern, 0))
	for i in ys.size() - 1:
		for s in sides:
			var p := base + i * (sides + 1) + s
			idx.append_array([p, p + 1, p + sides + 1, p + 1, p + sides + 2, p + sides + 1])
	if cap0:
		_cap(xf, -len_ * 0.5, rs[0], sides, wood, -1.0)
	if cap1:
		_cap(xf, len_ * 0.5, rs[-1], sides, wood, 1.0)


func _cap(xf: Transform3D, y: float, r: float, sides: int, wood: Color, s: float) -> void:
	var base := v.size()
	var nn := (xf.basis * Vector3(0, s, 0)).normalized()
	var col := Color(wood.r, wood.g, wood.b, 0.0)
	v.append(xf * Vector3(0, y, 0))
	uv.append(Vector2.ZERO)
	for i in sides:
		var ang := TAU * i / sides
		v.append(xf * Vector3(cos(ang) * r, y, sin(ang) * r))
		uv.append(Vector2(cos(ang), sin(ang)))
	for i in sides + 1:
		n.append(nn)
		c.append(col)
		uv2.append(Vector2(r * 26.0, 0))
	for i in sides:
		var j := (i + 1) % sides
		if s > 0:
			idx.append_array([base, base + 1 + i, base + 1 + j])
		else:
			idx.append_array([base, base + 1 + j, base + 1 + i])


## Caja achaflanada con el eje largo en Y.
func board(size: Vector3, col: Color, pattern := 3.0, ch := 0.012, origin := Vector3.ZERO) -> void:
	var e := size * 0.5
	ch = minf(ch, minf(e.x, e.z) * 0.5)
	for ax in 3:
		for s: float in [-1.0, 1.0]:
			var u := (ax + 1) % 3
			var w_ := (ax + 2) % 3
			var base := v.size()
			var nn := Vector3.ZERO
			nn[ax] = s
			for q: Vector2 in [Vector2(-1, -1), Vector2(1, -1), Vector2(1, 1), Vector2(-1, 1)]:
				var p := Vector3.ZERO
				p[ax] = s * e[ax]
				p[u] = q.x * (e[u] - ch)
				p[w_] = q.y * (e[w_] - ch)
				v.append(p + origin)
				n.append(nn)
				var k := 0.86 if ax == 1 else 1.0
				c.append(Color(col.r * k, col.g * k, col.b * k, 1))
				uv.append(Vector2(p[w_] if ax == 0 else p.x, p.y))
				uv2.append(Vector2(pattern, 0))
			if s > 0:
				idx.append_array([base, base + 2, base + 1, base, base + 3, base + 2])
			else:
				idx.append_array([base, base + 1, base + 2, base, base + 2, base + 3])
	# chaflanes de las 4 aristas largas
	for sx: float in [-1.0, 1.0]:
		for sz: float in [-1.0, 1.0]:
			var base := v.size()
			var nn := Vector3(sx, 0, sz).normalized()
			for y: float in [-e.y + ch, e.y - ch]:
				v.append(Vector3(sx * e.x, y, sz * (e.z - ch)) + origin)
				v.append(Vector3(sx * (e.x - ch), y, sz * e.z) + origin)
				for i in 2:
					n.append(nn)
					c.append(Color(col.r * 1.08, col.g * 1.08, col.b * 1.08, 1))
					uv.append(Vector2(0, y))
					uv2.append(Vector2(pattern, 0))
			if sx * sz > 0:
				idx.append_array([base, base + 1, base + 2, base + 1, base + 3, base + 2])
			else:
				idx.append_array([base, base + 2, base + 1, base + 1, base + 2, base + 3])


func pile(w: float, h: float, col: Color, rng_seed: int) -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = rng_seed
	var rings := 4
	var sides := 12
	var base := v.size()
	for i in rings + 1:
		var f := float(i) / rings
		var r := w * 0.5 * (1.0 - pow(f, 1.7))
		for s in sides:
			var ang := TAU * s / sides + f
			var j := rng.randf_range(0.9, 1.06) if i > 0 else 1.0
			var p := Vector3(cos(ang) * r * j, f * h - h * 0.5, sin(ang) * r * j)
			v.append(p)
			n.append(Vector3(cos(ang) * 0.6, 0.8, sin(ang) * 0.6).normalized())
			var k := rng.randf_range(0.8, 1.12) * (0.8 + 0.25 * f)
			c.append(Color(col.r * k, col.g * k, col.b * k, 1))
			uv.append(Vector2(p.x * 3.0, p.z * 3.0))
			uv2.append(Vector2(4, 0))
	for i in rings:
		for s in sides:
			var a := base + i * sides + s
			var b := base + i * sides + (s + 1) % sides
			idx.append_array([a, b, a + sides, b, b + sides, a + sides])


func commit(mesh: ArrayMesh = null, mat: Material = null) -> ArrayMesh:
	if mesh == null:
		mesh = ArrayMesh.new()
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_NORMAL] = n
	arr[Mesh.ARRAY_COLOR] = c
	arr[Mesh.ARRAY_TEX_UV] = uv
	arr[Mesh.ARRAY_TEX_UV2] = uv2
	arr[Mesh.ARRAY_INDEX] = idx
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	mesh.surface_set_material(mesh.get_surface_count() - 1, mat if mat else material())
	return mesh


static func sides_for(r: float) -> int:
	return clampi(int(8 + r * 16.0), 8, 20)


static func build(d: WoodData) -> ArrayMesh:
	var m := WoodMesh.new()
	var sp: Dictionary = DB.species[d.species]
	var bark := Color(sp["bark"])
	var wood := Color(sp["wood"])
	match d.kind:
		"log", "branch":
			m.cone(Transform3D.IDENTITY, d.length, d.r0, d.r1, sides_for(d.r0), bark, wood, sp["pattern"])
			for b in d.branches:
				m.cone(d.branch_transform(b), b["len"], b["r0"], b["r1"], 7, bark, wood, sp["pattern"], false, true)
		"plank":
			m.board(Vector3(d.w, d.length, d.h), wood)
		"refined":
			m.board(Vector3(d.w, d.length, d.h), wood.lerp(Color("ffcf87"), 0.35).lightened(0.06), 0.0, 0.025)
		"chips":
			m.pile(d.w, d.h, wood, int(d.vol * 1e5))
		"briquette":
			m.board(Vector3(d.w, d.length, d.h), wood.darkened(0.38), 4.0, 0.05)
	return m.commit()
