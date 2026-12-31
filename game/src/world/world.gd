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
var _tick := 0
var _bird := 6.0
var _zone := ""


func _ready() -> void:
	Game.world = self
	bake = load("res://assets/world/world.res")
	GeoMap.heights = bake.heights
	_sky()
	_terrain()
	_water()
	_vegetation()
	_buildings()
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


func _sky() -> void:
	var env := Environment.new()
	var sky := Sky.new()
	var sm := ProceduralSkyMaterial.new()
	sm.sky_top_color = Color("5fa8d8")
	sm.sky_horizon_color = Color("d9ecec")
	sm.ground_horizon_color = Color("d9ecec")
	sm.ground_bottom_color = Color("9fb99a")
	sm.sky_curve = 0.12
	sm.sun_angle_max = 0.0
	sky.sky_material = sm
	sky.radiance_size = Sky.RADIANCE_SIZE_64
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("bcd2e6")
	env.ambient_light_energy = 0.62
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


func _terrain() -> void:
	var m := StandardMaterial3D.new()
	m.vertex_color_use_as_albedo = true
	m.vertex_color_is_srgb = true
	m.roughness = 1.0
	m.specular_mode = BaseMaterial3D.SPECULAR_DISABLED
	for c in bake.chunks:
		var mi := MeshInstance3D.new()
		mi.mesh = c
		mi.material_override = m
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(mi)
	var b := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	var hs := HeightMapShape3D.new()
	hs.map_width = GeoMap.N
	hs.map_depth = GeoMap.N
	# escala uniforme = STEP: las alturas se guardan divididas
	var h := bake.collision.duplicate()
	for i in h.size():
		h[i] /= GeoMap.STEP
	hs.map_data = h
	cs.shape = hs
	cs.scale = Vector3.ONE * GeoMap.STEP
	b.add_child(cs)
	var pm := PhysicsMaterial.new()
	pm.friction = 0.9
	b.physics_material_override = pm
	add_child(b)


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


static func nature_material() -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_texture = load("res://assets/models/kaykit/forest_texture.png")
	m.roughness = 1.0
	m.specular_mode = BaseMaterial3D.SPECULAR_DISABLED
	return m


static func first_mesh(id: String) -> Array:
	var n: Node3D = load("res://assets/models/kaykit/%s.glb" % id).instantiate()
	var mi := Props.meshes(n)[0]
	var xf := Transform3D.IDENTITY
	var p: Node = mi
	while p is Node3D:
		xf = (p as Node3D).transform * xf
		p = p.get_parent()
	var out := [mi.mesh, xf]
	n.free()
	return out


func _vegetation() -> void:
	for i in bake.trees.size():
		var t := ForestTree.new()
		t.setup(i, bake.trees[i])
		add_child(t)
		trees.append(t)
	var mat := nature_material()
	var gmat: StandardMaterial3D = mat.duplicate()
	gmat.cull_mode = BaseMaterial3D.CULL_DISABLED
	gmat.albedo_color = Color(1.08, 1.05, 0.85)
	var cache := {}
	for key: Vector2i in bake.grass:
		for id: String in bake.grass[key]:
			if not cache.has(id):
				cache[id] = first_mesh(id)
			var a: PackedFloat32Array = bake.grass[key][id]
			var mm := MultiMesh.new()
			mm.transform_format = MultiMesh.TRANSFORM_3D
			mm.mesh = cache[id][0]
			mm.instance_count = a.size() / 5
			for i in mm.instance_count:
				var b := Basis(Vector3.UP, a[i * 5 + 3]).scaled(Vector3.ONE * a[i * 5 + 4])
				mm.set_instance_transform(i, Transform3D(b, Vector3(a[i * 5], a[i * 5 + 1], a[i * 5 + 2])) * cache[id][1])
			var mi := MultiMeshInstance3D.new()
			mi.multimesh = mm
			mi.material_override = gmat if id.begins_with("grass") else mat
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF if id.begins_with("grass") else GeometryInstance3D.SHADOW_CASTING_SETTING_ON
			mi.set_meta("grass", id.begins_with("grass"))
			add_child(mi)
			_grass.append(mi)
	# rocas agrupadas por malla; las sueltas llevan colisión
	var groups := {}
	var body := StaticBody3D.new()
	add_child(body)
	for r: Array in bake.rocks:
		if not groups.has(r[0]):
			groups[r[0]] = []
		groups[r[0]].append(r[1])
		if r[2] > 0.0:
			var cs := CollisionShape3D.new()
			var s := SphereShape3D.new()
			s.radius = r[2]
			cs.shape = s
			cs.position = r[1].origin + Vector3(0, r[2] * 0.35, 0)
			body.add_child(cs)
	for id: String in groups:
		var fm := first_mesh(id)
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = fm[0]
		mm.instance_count = groups[id].size()
		for i in mm.instance_count:
			mm.set_instance_transform(i, groups[id][i] * fm[1])
		var mi := MultiMeshInstance3D.new()
		mi.multimesh = mm
		mi.material_override = mat
		add_child(mi)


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
		g.visibility_range_end = [38.0, 58.0, 85.0][q] if g.get_meta("grass") else 120.0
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
		_bird = randf_range(5.0, 14.0)
		Sfx.at("pajaro", Game.player.global_position + Vector3(randf_range(-14, 14), 7, randf_range(-14, 14)), -10.0)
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
