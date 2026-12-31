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
	print("mundo horneado: %d bloques, %d árboles, %d rocas (%d con colisión), err=%d, %d ms" % [bake.chunks.size(), bake.trees.size(), bake.rocks.size(), bake.rocks.filter(func(r: Array) -> bool: return r[2] > 0.0).size(), err, Time.get_ticks_msec() - t0])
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
	var ao := 0.94 + 0.06 * v + clampf(bump * 0.28, -0.15, 0.05)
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
			var y: float = s[0]
			if k > 1:
				# de lejos, la más baja de alrededor: si no, el terreno simplificado se traga las vallas
				for dj in range(maxi(gj - 1, 0), mini(gj + 2, n)):
					for di in range(maxi(gi - 1, 0), mini(gi + 2, n)):
						y = minf(y, info[dj * n + di][0])
			v.append(Vector3(x, y, z))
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


func _put(bake: WorldBake, id: String, p: Vector2, sink: float, yaw: float, s: float) -> void:
	var key := Vector2i((p / 32.0).floor())
	if not bake.grass.has(key):
		bake.grass[key] = {}
	if not bake.grass[key].has(id):
		bake.grass[key][id] = PackedFloat32Array()
	bake.grass[key][id].append_array([p.x, GeoMap.height(p.x, p.y) - sink, p.y, yaw, s])


## Hueco libre de radio r: deja pasar un camión entre rocas, árboles y caminos.
func _rock_spot(bake: WorldBake, p: Vector2, r: float, gap: float) -> bool:
	if not _free_spot(p, r + 0.6):
		return false
	for t in bake.trees:
		if Vector2(t[3], t[4]).distance_to(p) < r + gap * 0.7:
			return false
	for q: Array in bake.rocks:
		if q[2] > 0.0 and Vector2(q[1].origin.x, q[1].origin.z).distance_to(p) < r + q[2] + gap:
			return false
	return true


func _rock(bake: WorldBake, rng: RandomNumberGenerator, p: Vector2, s: float, solid := true) -> void:
	# se asienta en el punto más bajo de su huella para que no quede en el aire en las laderas
	var y := GeoMap.height(p.x, p.y)
	for i in 6:
		var e := p + Vector2.from_angle(TAU * i / 6.0) * s * 0.75
		y = minf(y, GeoMap.height(e.x, e.y))
	var b := Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3.ONE * s)
	# las piedras bajas usan formas achatadas: un vehículo les pasa por encima sin rozar la carga
	var shape: int = rng.randi() % Nature.ROCKS if s > Nature.LOW else [0, 2, 3][rng.randi() % 3]
	bake.rocks.append([shape, Transform3D(b, Vector3(p.x, y - 0.04 * s, p.y)), 1.15 * s if solid else 0.0])


func _decor(bake: WorldBake) -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 99
	# peñascos: dan altura al paisaje y obligan a rodearlos
	for q: Array in [[-47, 127, 2.2], [-50, 108, 1.7], [42, 128, 2.5], [47, 116, 1.6], [33, 82, 1.7], [-33, 82, 1.6], [28, 136, 1.4]]:
		if _rock_spot(bake, Vector2(q[0], q[1]), q[2] * 1.15, 2.0):
			_rock(bake, rng, Vector2(q[0], q[1]), q[2])
	var big := bake.rocks.size()
	for i in 6000:
		if bake.rocks.size() - big > 120:
			break
		var p := Vector2(rng.randf_range(-158, 158), rng.randf_range(-158, 146))
		var s := lerpf(1.1, 2.9, pow(rng.randf(), 1.6))
		if (absf(p.x) < 44.0 and p.y > 68.0) or not _rock_spot(bake, p, s * 1.15, 3.6):
			continue
		_rock(bake, rng, p, s)
	# piedras menores arrimadas a los peñascos y sueltas por el campo
	for q: Array in bake.rocks.duplicate():
		for k in rng.randi_range(1, 3):
			var s := rng.randf_range(0.30, Nature.LOW)
			var c: Vector2 = Vector2(q[1].origin.x, q[1].origin.z) + Vector2.from_angle(rng.randf() * TAU) * (q[2] + s * 0.55)
			if _free_spot(c, s + 0.4):
				_rock(bake, rng, c, s)
	for i in 1500:
		var p := Vector2(rng.randf_range(-158, 158), rng.randf_range(-158, 146))
		if rng.randf() < 0.13 and not (absf(p.x) < 42.0 and p.y > 70.0) and _rock_spot(bake, p, 0.8, 3.0):
			_rock(bake, rng, p, rng.randf_range(0.35, Nature.LOW))
	# rocas de las crestas, fuera de los límites
	for i in 7000:
		var p := Vector2(rng.randf_range(-172, 172), rng.randf_range(-172, 146))
		var h := GeoMap.sample(p.x, p.y)
		if h[1] > 0.02 and h[1] < 0.35 and h[0] > 0.6 and absf(GeoMap.limit_dist(p)[0] + 2.6) < 1.0 and rng.randf() < 0.5:
			_rock(bake, rng, p, rng.randf_range(1.0, 2.4), false)
	# arbustos: en corros, junto a árboles y rocas
	var cnt := 0
	for i in 5000:
		if cnt > 520:
			break
		var p := Vector2(rng.randf_range(-158, 158), rng.randf_range(-158, 148))
		if GeoMap._n2.get_noise_2d(p.x * 0.5 - 200.0, p.y * 0.5 + 70.0) < 0.05:
			continue
		for k in rng.randi_range(1, 4):
			var c: Vector2 = p + Vector2.from_angle(rng.randf() * TAU) * rng.randf_range(0.0, 2.6)
			var s := lerpf(0.7, 1.75, pow(rng.randf(), 1.5))
			if _free_spot(c, s * 0.5):
				_put(bake, "arbusto%d" % (rng.randi() % Nature.BUSHES), c, 0.10 * s, rng.randf() * TAU, s)
				cnt += 1
	cnt = 0
	for i in 26000:
		if cnt > 4200:
			break
		var p := Vector2(rng.randf_range(-158, 158), rng.randf_range(-158, 150))
		if GeoMap._n2.get_noise_2d(p.x * 0.6 + 300.0, p.y * 0.6) < 0.02 or not _free_spot(p, -0.4):
			continue
		_put(bake, "mata%d" % (rng.randi() % Nature.TUFTS), p, 0.02, rng.randf() * TAU, rng.randf_range(0.8, 1.5))
		cnt += 1
