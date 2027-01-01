class_name ForestTree
extends Node3D
## Árbol en pie, tocón o brote. El tronco talado pasa a ser un WoodPiece.

enum State { STANDING, STUMP, GROWING }
const STUMP_TIME := 1800.0    ## 30 min de juego como tocón
const GROW_TIME := 1800.0     ## y otros 30 min hasta volver a ser talable

var index := 0
var species := "pino"
var variant := 0
var size := 0.5
var state := State.STANDING
var state_time := 0.0          ## instante de juego en que empezó el estado actual
var stump_h := 0.0
var cut_y := -1.0
var cut_done := 0.0
var data: WoodData             ## tronco completo a escala real
var _wood: MeshInstance3D
var _leaf: MeshInstance3D
var _leaf_far: MeshInstance3D
var _body: StaticBody3D
var _shape: CollisionShape3D


func setup(i: int, d: Array) -> void:
	index = i
	species = d[0]
	variant = d[1]
	size = d[2]
	position = Vector3(d[3], GeoMap.height(d[3], d[4]) - 0.05, d[4])
	rotation.y = d[5]


func _ready() -> void:
	add_to_group("tree")
	_wood = MeshInstance3D.new()
	_leaf = MeshInstance3D.new()
	_leaf_far = MeshInstance3D.new()
	_leaf.visibility_range_end = 42.0
	_leaf_far.visibility_range_begin = 42.0
	_wood.visibility_range_end = 130.0
	for m in [_wood, _leaf, _leaf_far]:
		add_child(m)
	_body = StaticBody3D.new()
	_body.collision_layer = WoodPiece.L_WORLD | WoodPiece.L_TREE
	_body.set_meta("tree", self)
	_shape = CollisionShape3D.new()
	_shape.shape = CylinderShape3D.new()
	_body.add_child(_shape)
	add_child(_body)
	refresh()


func world_scale() -> float:
	return TreeFactory.scale_for(species, variant, size)


func refresh() -> void:
	var v := TreeFactory.get_variant(species, variant)
	var s := world_scale()
	data = (v["trunk"] as WoodData).scaled(s)
	var g := 1.0
	match state:
		State.STUMP:
			_show_stump()
			return
		State.GROWING:
			g = lerpf(0.18, 0.92, clampf((Game.playtime - state_time) / GROW_TIME, 0.0, 1.0))
	_wood.scale = Vector3.ONE * s * g
	_leaf.scale = _wood.scale
	_leaf_far.scale = _wood.scale
	_wood.mesh = v["wood"]
	_leaf.mesh = v["leaf"]
	_leaf_far.mesh = v["leaf_far"]
	_leaf.visible = true
	_leaf_far.visible = true
	var c: CylinderShape3D = _shape.shape
	c.height = data.length * g
	c.radius = maxf(0.08, data.r0 * g)
	_shape.position.y = c.height * 0.5


func _show_stump() -> void:
	var sp: Dictionary = DB.species[species]
	var m := WoodMesh.new()
	var rt := data.radius_at(stump_h)
	m.cone(Transform3D(Basis.IDENTITY, Vector3(0, stump_h * 0.5, 0)), stump_h, data.r0 * 1.35, rt, WoodMesh.sides_for(data.r0), Color(sp["bark"]), Color(sp["wood"]), sp["pattern"], false, true)
	_wood.mesh = m.commit()
	_wood.scale = Vector3.ONE
	_leaf.visible = false
	_leaf_far.visible = false
	var c: CylinderShape3D = _shape.shape
	c.height = stump_h
	c.radius = data.r0 * 1.1
	_shape.position.y = stump_h * 0.5


func set_highlight(m: Material) -> void:
	_wood.material_overlay = m


func can_cut() -> bool:
	return state == State.STANDING


## Tala a la altura y. La copa se desvanece y el tronco aparece tumbado como objeto físico.
func fell(y: float, away_from: Vector3) -> WoodPiece:
	var parts := data.split(y)
	stump_h = y
	state = State.STUMP
	state_time = Game.playtime
	cut_y = -1.0
	cut_done = 0.0
	Game.add_stat("trees", 1)
	Sfx.at("hojas", global_position + Vector3(0, 4, 0), 2.0)
	Sfx.at("crujido", global_position, 0.0, 0.8)
	_burst()
	# la copa original se queda desvaneciéndose mientras el tocón ya está visible
	var ghost := Node3D.new()
	get_parent().add_child(ghost)
	ghost.global_transform = global_transform
	for src: MeshInstance3D in [_leaf, _wood]:
		var g := MeshInstance3D.new()
		g.mesh = src.mesh
		g.scale = src.scale
		ghost.add_child(g)
		if src == _leaf:
			var mat: ShaderMaterial = TreeFactory.leaf_material().duplicate()
			g.material_override = mat
			var tw := ghost.create_tween()
			tw.tween_method(func(f: float) -> void: mat.set_shader_parameter("fade", f), 0.0, 1.0, 0.7)
			tw.tween_callback(ghost.queue_free)
		else:
			var tw := ghost.create_tween()
			tw.tween_property(g, "scale", Vector3(0.0, src.scale.y, 0.0), 0.22).set_ease(Tween.EASE_IN)
	_show_stump()
	var trunk := parts[1]
	var p: WoodPiece = Game.wood.spawn(trunk, _find_spot(trunk, away_from))
	var mesh := p.get_node_or_null(^"MeshInstance3D")
	if mesh == null:
		mesh = p._mesh
	mesh.scale = Vector3(0.05, 0.9, 0.05)
	p.create_tween().tween_property(mesh, "scale", Vector3.ONE, 0.35).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	return p


## Busca una orientación horizontal libre de obstáculos junto al tocón.
func _find_spot(d: WoodData, away_from: Vector3) -> Transform3D:
	var space := get_world_3d().direct_space_state
	var q := PhysicsShapeQueryParameters3D.new()
	var c := CapsuleShape3D.new()
	c.radius = d.r0
	c.height = maxf(d.length, d.r0 * 2.0 + 0.1)
	q.shape = c
	q.collision_mask = WoodPiece.L_WORLD | WoodPiece.L_WOOD | WoodPiece.L_VEHICLE | WoodPiece.L_PLAYER | WoodPiece.L_LIMIT
	q.exclude = [_body.get_rid()]
	var out := global_position - away_from
	var base_yaw := atan2(out.x, out.z)
	# giro propio que deja menos ramas hacia el suelo
	var roll := 0.0
	var low := INF
	for k in 8:
		var a := TAU * k / 8.0
		var ext := 0.0
		for b in d.branches:
			var dir := WoodData.branch_dir(b).rotated(Vector3.UP, a)
			ext = maxf(ext, -dir.z * b["len"])
		if ext < low:
			low = ext
			roll = a
	var best := Transform3D.IDENTITY
	for k in 13:
		var yaw := base_yaw + (0.0 if k == 0 else (1 if k % 2 else -1) * ceilf(k / 2.0) * 0.5)
		var dir := Vector3(sin(yaw), 0, cos(yaw))
		var a := GeoMap.ground(global_position + dir * (data.r0 + 0.3))
		var b := GeoMap.ground(global_position + dir * (data.r0 + 0.3 + d.length))
		var axis := (b - a).normalized()
		var mid := (a + b) * 0.5
		# salva el punto más alto del terreno bajo el tronco
		var lift := 0.0
		for s in 5:
			var g := a.lerp(b, s / 4.0)
			lift = maxf(lift, GeoMap.height(g.x, g.z) - g.y)
		var side := axis.cross(Vector3.UP).normalized()
		var up := side.cross(axis)
		# +Y local = eje; el "abajo" del mundo cae en -Z local
		var basis := Basis(axis.cross(up).normalized(), axis, up) * Basis(Vector3.UP, roll)
		var xf := Transform3D(basis, mid + Vector3(0, d.r0 + minf(low, 1.6) + lift + 0.12, 0))
		if k == 0:
			best = xf
		q.transform = xf
		if space.intersect_shape(q, 1).is_empty():
			return xf
	best.origin.y += 1.0
	return best


func _burst() -> void:
	var leaf: Array = DB.species[species]["leaf"]
	var p := FX.leaves(Color(leaf[0]).lerp(Color(leaf[1]), 0.6), data.length * 0.22)
	get_parent().add_child(p)
	p.global_position = global_position + Vector3(0, data.length * 0.95, 0)


## Llamado de vez en cuando por el mundo: regeneración muy lenta.
func tick_growth() -> void:
	if state == State.STUMP and Game.playtime - state_time > STUMP_TIME:
		state = State.GROWING
		state_time = Game.playtime
		refresh()
	elif state == State.GROWING:
		if Game.playtime - state_time > GROW_TIME:
			state = State.STANDING
		refresh()


func save_data() -> Array:
	return [state, Game.playtime - state_time, stump_h]


func load_data(a: Array) -> void:
	state = int(a[0]) as State
	state_time = Game.playtime - float(a[1])
	stump_h = a[2]
	refresh()
