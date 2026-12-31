extends Node
## Hornea el mundo a res://assets/world/world.res
## Uso: godot --headless --path game res://src/world/bake.tscn

const CHUNK := 48  ## celdas por bloque
const SKIRT := 0.7  ## faldón que tapa la junta entre bloques con distinto detalle


func _ready() -> void:
	var t0 := Time.get_ticks_msec()
	var bake := WorldBake.new()
	var n := GeoMap.N
	var info := []
	bake.heights.resize(n * n)
	info.resize(n * n)
	for id in DB.parcels:
		GeoMap.pad_height(DB.parcels[id]["center"])
	GeoMap.ridges()
	GeoMap.pad_height(GeoMap.PADS[0][0])
	for j in n:
		for i in n:
			var s := GeoMap.sample(i * GeoMap.STEP - GeoMap.HALF, j * GeoMap.STEP - GeoMap.HALF)
			bake.heights[j * n + i] = s[0]
			info[j * n + i] = s
	GeoMap.heights = bake.heights
	for cj in (n - 1) / CHUNK:
		for ci in (n - 1) / CHUNK:
			bake.chunks.append(_chunk(ci, cj, info, 1))
			bake.chunks_far.append(_chunk(ci, cj, info, 3))
	_fences(bake)
	_trees(bake, info)
	_decor(bake)
	DirAccess.make_dir_recursive_absolute("res://assets/world")
	var err := ResourceSaver.save(bake, "res://assets/world/world.res", ResourceSaver.FLAG_COMPRESS)
	print("mundo horneado: %d bloques, %d árboles, %d rocas, err=%d, %d ms" % [bake.chunks.size(), bake.trees.size(), bake.rocks.size(), err, Time.get_ticks_msec() - t0])
	get_tree().quit(0 if err == OK else 1)


func _color(x: float, z: float, s: Array, nrm: Vector3) -> Color:
	var p := Vector2(x, z)
	var h: float = s[0]
	var zn := GeoMap.zone_at(p)
	# mezcla suave de colores de hierba entre zonas
	var acc := Color(0, 0, 0)
	var wt := 0.0
	var v: float = 0.5 + 0.5 * GeoMap._n2.get_noise_2d(x * 1.7 + 90.0, z * 1.7)
	for id in DB.zones:
		var g: Array = DB.zones[id]["grass"]
		var w := pow(1.0 / maxf(8.0, p.distance_to(DB.zones[id]["center"])), 5.0)
		var c := Color(g[0]).lerp(Color(g[1]), v)
		acc += Color(c.r * w, c.g * w, c.b * w)
		wt += w
	var col := Color(acc.r / wt, acc.g / wt, acc.b / wt)
	if zn == "secuoyas":
		col = col.lerp(Color("a8764f"), smoothstep(0.62, 0.95, v) * 0.45)
	var road: float = smoothstep(3.6, 2.2, s[2] + (v - 0.5) * 1.4)
	col = col.lerp(Color("c9a26b").lerp(Color("b98f5a"), v), road * 0.92)
	for pad in GeoMap.PADS:
		col = col.lerp(Color("cdb07c"), smoothstep(1.5, -1.5, GeoMap.pad_dist(p, pad) + (v - 0.5) * 2.0) * 0.75)
	col = col.lerp(Color("e6d6a2"), smoothstep(1.25, 0.55, h))
	col = col.lerp(Color("5f8f8f"), smoothstep(-0.3, -3.0, h))
	var rock := smoothstep(0.84, 0.70, nrm.y)
	col = col.lerp(Color("8f8f92").lerp(Color("a5a29b"), v), rock)
	col = col.lerp(Color("eef3f5"), smoothstep(25.0, 31.0, h + v * 4.0))
	# las hondonadas quedan algo más oscuras y las lomas más secas
	var bump := h - (GeoMap.height(x - 5, z) + GeoMap.height(x + 5, z) + GeoMap.height(x, z - 5) + GeoMap.height(x, z + 5)) * 0.25
	col = col.lerp(Color("c3bd74"), clampf(bump * 0.55, 0.0, 0.28) * (1.0 - road) * (1.0 - rock))
	var ao := 0.88 + 0.12 * v + clampf(bump * 0.28, -0.15, 0.05)
	return Color(col.r * ao, col.g * ao, col.b * ao)


func _chunk(ci: int, cj: int, info: Array, k: int) -> ArrayMesh:
	var n := GeoMap.N
	var v := PackedVector3Array()
	var nn := PackedVector3Array()
	var c := PackedColorArray()
	var idx := PackedInt32Array()
	var m := CHUNK / k
	var w := m + 1
	for j in w:
		for i in w:
			var gi := ci * CHUNK + i * k
			var gj := cj * CHUNK + j * k
			var x := gi * GeoMap.STEP - GeoMap.HALF
			var z := gj * GeoMap.STEP - GeoMap.HALF
			var s: Array = info[gj * n + gi]
			var nrm := GeoMap.normal(x, z)
			v.append(Vector3(x, s[0], z))
			nn.append(nrm)
			c.append(_color(x, z, s, nrm))
	for j in m:
		for i in m:
			var a := j * w + i
			idx.append_array([a, a + 1, a + w, a + 1, a + w + 1, a + w])
	# faldón por los cuatro lados
	for side in 4:
		for i in m:
			var q: Array = [[i, i + 1], [m * w + i + 1, m * w + i], [(i + 1) * w, i * w], [i * w + m, (i + 1) * w + m]][side]
			var b := v.size()
			for e in 2:
				v.append(v[q[e]] - Vector3(0, SKIRT, 0))
				nn.append(nn[q[e]])
				c.append(c[q[e]])
			idx.append_array([q[0], b, q[1], q[1], b, b + 1])
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_NORMAL] = nn
	arr[Mesh.ARRAY_COLOR] = c
	arr[Mesh.ARRAY_INDEX] = idx
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return mesh


## Valla de madera justo en el límite: el muro invisible siempre coincide con algo visible.
## Se omite donde ya manda el agua.
func _fences(bake: WorldBake) -> void:
	for b: Array in GeoMap.barriers():
		var hs: Vector2 = b[1]
		if hs.y < 1.0:
			continue
		var u: Vector2 = b[2]
		var v := u.orthogonal()
		var runs := []
		for sg: float in [-1.0, 1.0]:                      # caras largas
			runs.append([b[0] + v * sg * (hs.y - 0.12) - u * hs.x, u, hs.x * 2.0])
		if hs.y == GeoMap.RIDGE_W:                          # y testeros junto a las puertas
			for sg: float in [-1.0, 1.0]:
				runs.append([b[0] + u * sg * (hs.x - 0.12) - v * (hs.y - 0.12), v, hs.y * 2.0 - 0.24])
		for r: Array in runs:
			var cnt := roundi(r[2] / 2.0)
			var l: float = r[2] / cnt
			for i in cnt:
				var p0: Vector2 = r[0] + r[1] * l * i
				var p1: Vector2 = p0 + r[1] * l
				var mid := (p0 + p1) * 0.5
				var out := false
				for e: Vector2 in [p0.lerp(p1, 0.1), mid, p0.lerp(p1, 0.9)]:
					var d: float = GeoMap.limit_dist(e)[0]
					out = out or d < -0.3 or GeoMap.sample(e.x, e.y)[0] < 0.5
				if out or absf(mid.x) > GeoMap.LIMIT + 0.5 or mid.y < -GeoMap.LIMIT - 0.5 or mid.y > GeoMap.SEA_Z - 1.0:
					continue
				var h0 := GeoMap.height(p0.x, p0.y)
				var h1 := GeoMap.height(p1.x, p1.y)
				var x := Vector3(p1.x - p0.x, h1 - h0, p1.y - p0.y) / 2.0
				var zz := Vector3(-r[1].y, 0, r[1].x)
				bake.fence.append(Transform3D(Basis(x, Vector3.UP, zz), Vector3(mid.x, (h0 + h1) * 0.5 - 0.04, mid.y)))


func _free_spot(p: Vector2, margin: float) -> bool:
	if absf(p.x) > 159.0 or p.y < -159.0 or p.y > 146.0:
		return false
	var s := GeoMap.sample(p.x, p.y)
	if s[0] < 1.0 or s[1] > 0.02 or s[2] < 3.4 + margin or GeoMap.limit_dist(p)[0] < 0.8 + maxf(margin, 0.0):
		return false
	for pad in GeoMap.all_pads():
		if GeoMap.pad_dist(p, pad) < 1.5 + margin:
			return false
	return p.distance_to(Vector2(0, 33)) > 9.0 and p.distance_to(Vector2(0, -37)) > 9.0


func _trees(bake: WorldBake, _info: Array) -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 2024
	var cl := FastNoiseLite.new()
	cl.seed = 77
	cl.frequency = 0.028
	var pts: Array[Vector2] = []
	for id in DB.zones:
		var z: Dictionary = DB.zones[id]
		var placed := 0
		var tries := 0
		var gap := 9.0 if id == "secuoyas" else 6.0
		while placed < z["count"] and tries < 9000:
			tries += 1
			var p: Vector2 = z["center"] + Vector2(rng.randf_range(-105, 105), rng.randf_range(-80, 80))
			if GeoMap.zone_at(p) != id or not _free_spot(p, 1.6):
				continue
			# agrupados en bosquetes con claros entre medias
			if cl.get_noise_2dv(p) < -0.02 and tries < 6000 and rng.randf() > 0.06:
				continue
			var ok := true
			for q in pts:
				if q.distance_squared_to(p) < gap * gap:
					ok = false
					break
			if not ok:
				continue
			var r := rng.randf()
			var sp := ""
			for k in z["mix"]:
				sp = k
				r -= z["mix"][k]
				if r <= 0.0:
					break
			pts.append(p)
			# una de cada cuatro secuoyas es joven: así siempre hay faena con la herramienta de entrada
			var size := rng.randf_range(0.0, 1.0) * (0.1 if sp == "secuoya" and placed % 4 == 0 else 1.0)
			bake.trees.append([sp, rng.randi() % TreeFactory.VARIANTS, snappedf(size, 0.01), snappedf(p.x, 0.01), snappedf(p.y, 0.01), snappedf(rng.randf() * TAU, 0.01)])
			placed += 1
	# siempre hay árboles fáciles junto a la cabaña
	for q: Array in [[-36, 112, 0.1], [-33, 104, 0.35], [-40, 119, 0.2], [-34, 129, 0.5]]:
		var p := Vector2(q[0], q[1])
		var clear := true
		for t in bake.trees:
			if Vector2(t[3], t[4]).distance_to(p) < 5.0:
				clear = false
		if clear:
			bake.trees.append(["pino", 0, q[2], p.x, p.y, 1.0])


func _decor(bake: WorldBake) -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 99
	var tufts := ["grass-1-c-singlesided", "grass-1-d-singlesided", "grass-2-c-singlesided", "grass-2-d-singlesided"]
	var bushes := ["bush-1-b", "bush-1-e", "bush-1-f", "bush-1-g", "bush-2-d", "bush-2-f"]
	var cnt := 0
	for i in 26000:
		if cnt > 5200:
			break
		var p := Vector2(rng.randf_range(-158, 158), rng.randf_range(-158, 150))
		var dens := GeoMap._n2.get_noise_2d(p.x * 0.6 + 300.0, p.y * 0.6)
		if dens < 0.02 or not _free_spot(p, -0.4):
			continue
		var is_bush := rng.randf() < 0.035
		var m: String = bushes[rng.randi() % bushes.size()] if is_bush else tufts[rng.randi() % tufts.size()]
		var s := rng.randf_range(0.5, 0.95) if is_bush else rng.randf_range(0.55, 1.0)
		var key := Vector2i((p / 32.0).floor())
		if not bake.grass.has(key):
			bake.grass[key] = {}
		if not bake.grass[key].has(m):
			bake.grass[key][m] = PackedFloat32Array()
		bake.grass[key][m].append_array([p.x, GeoMap.height(p.x, p.y) - 0.02, p.y, rng.randf() * TAU, s])
		cnt += 1
	# rocas: grandes en crestas (decorativas) y sueltas en las zonas (obstáculos)
	var big := ["rock-1-j", "rock-1-k", "rock-1-m", "rock-1-n", "rock-1-p"]
	var small := ["rock-2-a", "rock-2-d", "rock-2-g", "rock-3-a", "rock-3-g", "rock-3-k", "rock-3-r"]
	for i in 7000:
		var p := Vector2(rng.randf_range(-172, 172), rng.randf_range(-172, 146))
		var s := GeoMap.sample(p.x, p.y)
		var y: float = s[0]
		if s[1] > 0.02 and s[1] < 0.35 and y > 0.6 and absf(GeoMap.limit_dist(p)[0] + 2.6) < 1.0 and rng.randf() < 0.55:
			var b := Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3.ONE * rng.randf_range(0.55, 1.15))
			bake.rocks.append([big[rng.randi() % big.size()], Transform3D(b, Vector3(p.x, y - 0.5, p.y)), 0.0])
		elif s[1] < 0.02 and rng.randf() < 0.035 and _free_spot(p, 1.5):
			var ok := not (absf(p.x) < 42.0 and p.y > 70.0)      # el pueblo y sus alrededores, despejados
			for t in bake.trees:
				if Vector2(t[3], t[4]).distance_to(p) < 3.5:
					ok = false
					break
			if ok:
				var k := rng.randf_range(0.7, 1.5)
				bake.rocks.append([small[rng.randi() % small.size()], Transform3D(Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3.ONE * k), Vector3(p.x, y - 0.1, p.y)), 0.8 * k])
