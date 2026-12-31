class_name GameWorld
extends Node3D
## Monta el mundo horneado: terreno, agua, vegetación, edificios, puertas y parcelas.

var bake: WorldBake
var trees: Array[ForestTree] = []
var parcels: Array[Parcel] = []
var sale: SalePoint
var shop: Shop
var builder: Builder
var sun: DirectionalLight3D
var _grass: Array[MultiMeshInstance3D] = []
var _nature := []                    ## [malla de celda, si es la de lejos]
var _chunks: Array = []        ## [malla de terreno, es la versión lejana]
var _tick := 0
var _bird := 6.0
var _zone := ""


## Monta el mundo por pasos. `step(avance)` se llama entre uno y otro para que la pantalla de
## carga pueda dibujarse; en las pruebas no espera a nada.
func build(step: Callable) -> void:
	Game.world = self
	set_process(false)
	bake = load("res://assets/world/world.res")
	GeoMap.heights = bake.heights
	await step.call(0.25)
	_sky()
	_terrain()
	_limits()
	_water()
	await step.call(0.4)
	_vegetation()
	await step.call(0.65)
	_buildings()
	await step.call(0.75)
	for id: String in DB.parcels:
		var p := Parcel.new()
		p.id = id
		add_child(p)
		parcels.append(p)
	for id: String in DB.gates:
		var g := ZoneGate.new()
		g.id = id
		var q: Array = GeoMap.GATES[id]
		g.position = Vector3(q[0].x, GeoMap.height(q[0].x, q[0].y), q[0].y)
		g.rotation.y = atan2(-q[1].x, -q[1].y)
		add_child(g)
	builder = Builder.new()
	add_child(builder)
	apply_quality(Game.settings["quality"])
	set_process(true)


func _sky() -> void:
	var env := Environment.new()
	# el cielo visible es una malla (sky.gdshader); de fondo basta un color liso
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color("d9ecec")
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("c4d4ea")
	env.ambient_light_energy = 0.66
	env.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_white = 1.6
	if RenderingServer.get_current_rendering_method() == "gl_compatibility":
		env.tonemap_exposure = 0.66     # móviles sin Vulkan: este renderizador sale más claro
	env.fog_enabled = true
	env.fog_mode = Environment.FOG_MODE_DEPTH
	env.fog_light_color = Color("cfe6ea")
	env.fog_depth_begin = 60.0
	env.fog_depth_end = 330.0
	env.fog_density = 0.55
	env.fog_sky_affect = 0.0
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)
	sun = DirectionalLight3D.new()
	sun.rotation = Vector3(deg_to_rad(-48), deg_to_rad(38), 0)
	sun.light_color = Color("ffeccb")
	sun.light_energy = 1.25
	sun.shadow_enabled = true
	sun.shadow_opacity = 0.82
	sun.shadow_blur = 1.4
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	sun.directional_shadow_split_1 = 0.28
	sun.directional_shadow_blend_splits = false
	add_child(sun)
	var dome := MeshInstance3D.new()
	var sph := SphereMesh.new()
	sph.radial_segments = 32
	sph.rings = 16
	dome.mesh = sph
	var sm := ShaderMaterial.new()
	sm.shader = load("res://src/world/sky.gdshader")
	sm.render_priority = 100        # tras el resto de opacos: solo pinta el cielo que se ve
	sm.set_shader_parameter("clouds", load("res://assets/world/nubes.png"))
	sm.set_shader_parameter("sun_dir", sun.basis.z)
	dome.material_override = sm
	dome.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	dome.custom_aabb = AABB(Vector3.ONE * -500, Vector3.ONE * 1000)
	add_child(dome)


func _terrain() -> void:
	var m := ShaderMaterial.new()
	m.shader = load("res://src/world/ground.gdshader")
	m.set_shader_parameter("clouds", load("res://assets/world/nubes.png"))
	for far: bool in [false, true]:
		for c: ArrayMesh in (bake.chunks_far if far else bake.chunks):
			var mi := MeshInstance3D.new()
			mi.mesh = c
			mi.material_override = m
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			add_child(mi)
			_chunks.append([mi, far])
	var b := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	var hs := HeightMapShape3D.new()
	hs.map_width = GeoMap.N
	hs.map_depth = GeoMap.N
	hs.map_data = bake.heights
	cs.shape = hs
	b.add_child(cs)
	var pm := PhysicsMaterial.new()
	pm.friction = 0.9
	b.physics_material_override = pm
	add_child(b)


## Límites del mundo: volúmenes macizos de caras rectas y verticales en su propia capa.
## Al no estar en la capa del terreno, la cámara, las ruedas y el dedo los ignoran.
func _limits() -> void:
	var b := StaticBody3D.new()
	b.name = "Limites"
	b.collision_layer = WoodPiece.L_LIMIT
	b.collision_mask = 0
	var pm := PhysicsMaterial.new()
	pm.friction = 0.0
	b.physics_material_override = pm
	var hy := (GeoMap.WALL_TOP + 20.0) * 0.5
	for q: Array in GeoMap.barriers():
		var cs := Props.box_shape(Vector3(q[0].x, GeoMap.WALL_TOP - hy, q[0].y), Vector3(q[1].x, hy, q[1].y) * 2.0)
		cs.rotation.y = -(q[2] as Vector2).angle()
		b.add_child(cs)
	for half in GeoMap.lake_halves():
		var pts := PackedVector3Array()
		for v in half:
			pts.append(Vector3(v.x, -20.0, v.y))
			pts.append(Vector3(v.x, GeoMap.WALL_TOP, v.y))
		var cs := CollisionShape3D.new()
		var s := ConvexPolygonShape3D.new()
		s.points = pts
		cs.shape = s
		b.add_child(cs)
	add_child(b)
	# valla visible, en grupos de unos 40 m para que se descarte por distancia
	var groups := {}
	for x in bake.fence:
		var k := Vector2i((Vector2(x.origin.x, x.origin.z) / 40.0).floor())
		if not groups.has(k):
			groups[k] = []
		groups[k].append(x)
	var n := Props.make("valla")
	var mesh: Mesh = Props.meshes(n)[0].mesh
	n.free()
	for k: Vector2i in groups:
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = mesh
		mm.instance_count = groups[k].size()
		for i in mm.instance_count:
			mm.set_instance_transform(i, groups[k][i])
		var mi := MultiMeshInstance3D.new()
		mi.multimesh = mm
		mi.material_override = Props.material()
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.visibility_range_end = 95.0
		add_child(mi)


func _water() -> void:
	var mi := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(900, 900)
	mi.mesh = pm
	var sm := ShaderMaterial.new()
	sm.shader = load("res://src/world/water.gdshader")
	mi.material_override = sm
	mi.position.y = GeoMap.WATER_Y
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)


func _vegetation() -> void:
	for i in bake.trees.size():
		var t := ForestTree.new()
		t.setup(i, bake.trees[i])
		add_child(t)
		trees.append(t)
	var mat := Props.material()
	var gmat: StandardMaterial3D = mat.duplicate()
	gmat.cull_mode = BaseMaterial3D.CULL_DISABLED
	gmat.rim_enabled = false
	# rocas y arbustos se funden en una malla por celda de 32 m, con otra más sencilla para lejos:
	# una sola llamada de dibujo por celda en vez de una por forma
	var near := {}
	var far := {}
	var put := func(cells: Dictionary, key: Vector2i, m: ArrayMesh, xf: Transform3D) -> void:
		if not cells.has(key):
			cells[key] = SurfaceTool.new()
		(cells[key] as SurfaceTool).append_from(m, 0, xf)
	for key: Vector2i in bake.grass:
		for id: String in bake.grass[key]:
			var a: PackedFloat32Array = bake.grass[key][id]
			var xs: Array[Transform3D] = []
			for i in a.size() / 5:
				xs.append(Transform3D(Basis(Vector3.UP, a[i * 5 + 3]).scaled(Vector3.ONE * a[i * 5 + 4]), Vector3(a[i * 5], a[i * 5 + 1], a[i * 5 + 2])))
			if id.begins_with("mata"):
				_grass.append(_scatter(Nature.mesh(id), xs, gmat))
				continue
			for xf in xs:
				put.call(near, key, Nature.mesh(id), xf)
				put.call(far, key, Nature.mesh(id, true), xf)
	var body := StaticBody3D.new()
	body.name = "Rocas"
	add_child(body)
	var low := StaticBody3D.new()
	low.name = "Piedras"
	low.collision_layer = WoodPiece.L_STONE
	low.collision_mask = 0
	add_child(low)
	for r: Array in bake.rocks:
		var o: Vector3 = r[1].origin
		var big: bool = r[1].basis.get_scale().x > Nature.LOW
		var key := Vector2i(floori(o.x / 32.0), floori(o.z / 32.0))
		put.call(near, key, Nature.mesh("roca%d" % r[0], not big), r[1])
		if big:
			put.call(far, key, Nature.mesh("roca%d" % r[0], true), r[1])
		if r[2] > 0.0:
			for h in Nature.rock_hulls(r[0], r[1].basis.get_scale().x):
				var cs := CollisionShape3D.new()
				var s := ConvexPolygonShape3D.new()
				s.points = h
				cs.shape = s
				cs.transform = Transform3D(r[1].basis.orthonormalized(), o)
				(body if big else low).add_child(cs)
	for cells: Dictionary in [near, far]:
		for key: Vector2i in cells:
			var mi := MeshInstance3D.new()
			mi.mesh = (cells[key] as SurfaceTool).commit()
			mi.material_override = mat
			if cells == far:
				mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			add_child(mi)
			_nature.append([mi, cells == far])


func _scatter(mesh: Mesh, xs: Array[Transform3D], mat: Material) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = mesh
	mm.instance_count = xs.size()
	for i in xs.size():
		mm.set_instance_transform(i, xs[i])
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.material_override = mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	return mi


func _place(n: Node3D, x: float, z: float, yaw := 0.0) -> Node3D:
	n.position = Vector3(x, GeoMap.height(x, z), z)
	n.rotation.y = yaw
	add_child(n)
	return n


func _buildings() -> void:
	_place(Props.static_prop("cabana", [[Vector3(0, .1, 0), Vector3(5.5, .22, 4.7)], [Vector3(0, 1.4, 2.1), Vector3(5.4, 2.8, .3)], [Vector3(-2.5, 1.4, 0), Vector3(.3, 2.8, 4.6)],
		[Vector3(2.5, 1.4, 0), Vector3(.3, 2.8, 4.6)], [Vector3(-1.72, 1.4, -2.1), Vector3(1.95, 2.8, .3)], [Vector3(1.72, 1.4, -2.1), Vector3(1.95, 2.8, .3)], [Vector3(0, .09, -3.05), Vector3(2.6, .14, 1.4)],
		[Vector3(-1.6, .45, 1.2), Vector3(1.3, .9, 1.9)]]), -24, 122, 0.0)
	shop = _place(Shop.new(), -17, 98, -PI * 0.5) as Shop
	for x in 3:
		var px := -9.0 + x * 5.6
		shop.spawn_pads.append(Transform3D(Basis(Vector3.UP, 0.0), Vector3(px, GeoMap.height(px, 118), 118)))
		shop.trailer_pads.append(Transform3D(Basis(), Vector3(px - 0.6, GeoMap.height(px, 132), 132)))
	sale = _place(SalePoint.new(), 17, 110) as SalePoint
	# puente
	for i in 18:
		var z := 32.0 - i * 4.0
		var b := Props.static_prop("puente", [[Vector3(0, -.2, 0), Vector3(6, .4, 4.02)], [Vector3(-2.95, .7, 0), Vector3(.2, 1.8, 4.02)], [Vector3(2.95, .7, 0), Vector3(.2, 1.8, 4.02)]])
		b.position = Vector3(0, GeoMap.BRIDGE_Y, z)
		add_child(b)
	for q: Array in [["farol", -20.5, 117.5, 0.0], ["farol", -11.5, 92.5, 0.0], ["farol", 10.5, 104.5, 0.0], ["banco", -28.5, 117.6, 0.3], ["maceta", -26.6, 118.3, 0.0]]:
		_place(Props.static_prop(q[0], DB.pieces[q[0]]["boxes"]), q[1], q[2], q[3])


func apply_quality(q: int) -> void:
	sun.directional_shadow_max_distance = [26.0, 42.0, 70.0][q]
	sun.shadow_enabled = true
	for g in _grass:
		g.visibility_range_end = [38.0, 58.0, 85.0][q]
	for c: Array in _nature:
		var d: float = [34.0, 42.0, 60.0][q]
		if c[1]:
			c[0].visibility_range_begin = d
			c[0].visibility_range_end = [150.0, 200.0, 0.0][q]
		else:
			c[0].visibility_range_end = d
	var near: float = [56.0, 66.0, 90.0][q]      # al centro del bloque: el detalle cubre siempre 25 m o más
	for c: Array in _chunks:
		if c[1]:
			c[0].visibility_range_begin = near
		else:
			c[0].visibility_range_end = near
	for t in trees:
		var r: float = [26.0, 40.0, 60.0][q]
		t._leaf.visibility_range_end = r
		t._leaf_far.visibility_range_begin = r


func parcel_at(p: Vector3) -> Parcel:
	for q in parcels:
		if q.owned and q.contains(p, 1.0):
			return q
	return null


func _process(dt: float) -> void:
	# regeneración escalonada
	_tick = (_tick + 1) % trees.size()
	if trees[_tick].state != ForestTree.State.STANDING:
		trees[_tick].tick_growth()
	if Game.player == null:
		return
	_bird -= dt
	if _bird < 0.0:
		_bird = randf_range(9.0, 22.0)
		var dir := Vector2.from_angle(randf() * TAU) * randf_range(14.0, 26.0)
		Sfx.at("pajaro", Game.player.global_position + Vector3(dir.x, 8, dir.y), -14.0, 1.0, 0.05, Sfx.AMBIENT)
	var pp := Game.player.global_position
	var z := GeoMap.zone_at(Vector2(pp.x, pp.z))
	if z != _zone and Game.zones.has(z) and pp.distance_to(Vector3(DB.zones[z]["center"].x, pp.y, DB.zones[z]["center"].y)) < 72.0:
		_zone = z
		if Game.running and Game.hud:
			Game.hud.zone_banner(DB.zones[z]["name"])


func save_trees() -> Dictionary:
	var out := {}
	for t in trees:
		if t.state != ForestTree.State.STANDING:
			out[str(t.index)] = t.save_data()
	return out


func load_trees(d: Dictionary) -> void:
	for k: String in d:
		if int(k) < trees.size():
			trees[int(k)].load_data(d[k])
