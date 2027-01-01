class_name Conveyor
extends Buildable
## Cinta guiada: las piezas viajan sin física (cinemáticas) y recuperan la simulación al salir (§20.4).

const SPEED := 1.35
var items: Array = []        ## {p: WoodPiece, s: 0..2, lat: desplazamiento lateral} ordenados de delante a atrás
var _area: Area3D
var _scan := 0.0
var _blocked := 0.0


func _ready() -> void:
	super()
	add_to_group("conveyor")
	var belt: MeshInstance3D = model.find_child("belt", true, false)
	belt.material_override = belt_material()
	_area = Area3D.new()
	_area.collision_layer = 0
	_area.collision_mask = WoodPiece.L_WOOD
	_area.monitorable = false
	_area.add_child(Props.box_shape(Vector3(0, 1.0, 0), Vector3(1.5, 0.5, 1.9)))
	add_child(_area)
	_scan = randf() * 0.3


static var _bm: ShaderMaterial
static func belt_material() -> ShaderMaterial:
	if _bm == null:
		_bm = ShaderMaterial.new()
		_bm.shader = load("res://src/factory/belt.gdshader")
		_bm.set_shader_parameter("speed", SPEED)
	return _bm


static func gap(a: WoodPiece, b: WoodPiece) -> float:
	return clampf((a.data.length + b.data.length) * 0.46, 0.5, 2.0)


func _tail() -> Dictionary:
	return items[-1] if not items.is_empty() else {}


func try_receive(p: WoodPiece, from: Vector2i) -> bool:
	if from == cell + fwd():
		return false
	var back := from == cell - fwd()
	var s0 := 0.0 if back else 0.75
	for it: Dictionary in items:
		if absf(it["s"] - s0) < gap(it["p"], p):
			return false
	var lat := 0.0
	if not back:
		lat = 1.0 if from - cell == forward_of(rot + 1) else -1.0
	_insert(p, s0, lat)
	return true


func _insert(p: WoodPiece, s: float, lat: float) -> void:
	p.attach_to(self)
	var it := {"p": p, "s": s, "lat": lat}
	var i := 0
	while i < items.size() and items[i]["s"] > s:
		i += 1
	items.insert(i, it)


func carry(by: Transform3D) -> void:
	for it: Dictionary in items:
		if is_instance_valid(it["p"]):
			it["p"].global_transform = by * it["p"].global_transform


func release_piece(p: WoodPiece) -> void:
	for i in items.size():
		if items[i]["p"] == p:
			items.remove_at(i)
			break
	p.detach()


func _physics_process(dt: float) -> void:
	_scan -= dt
	if _scan <= 0.0:
		_scan = 0.25
		if parcel.is_live():
			_capture()
	if items.is_empty() or not parcel.is_live():
		return
	var next := parcel.receiver_at(cell + fwd(), level)
	for i in items.size():
		var it: Dictionary = items[i]
		var p: WoodPiece = it["p"]
		if not is_instance_valid(p) or p.is_queued_for_deletion():
			items.remove_at(i)
			return
		var lim := 2.0
		if i > 0:
			lim = minf(lim, items[i - 1]["s"] - gap(items[i - 1]["p"], p))
		elif next is Conveyor and next.cell + next.fwd() != cell and not next.items.is_empty():
			var t: Dictionary = next._tail()
			if next.fwd() == fwd():
				lim = minf(lim, 2.0 + t["s"] - gap(t["p"], p))
		it["s"] = maxf(it["s"], minf(it["s"] + SPEED * dt, lim))
		it["lat"] = move_toward(it["lat"], 0.0, SPEED * dt)
		if it["s"] >= 1.999 and i == 0 and _hand_over(p, next, dt):
			items.remove_at(0)
			return
		_place(it, dt)


func _hand_over(p: WoodPiece, next: Buildable, dt: float) -> bool:
	if next:
		return next.try_receive(p, cell)
	_blocked -= dt
	if _blocked > 0.0:
		return false
	_blocked = 0.4
	if parcel.crowded(to_global(Vector3(0, 0.6, -2.0))):
		return false
	p.detach(dir3() * SPEED + Vector3(0, 0.1, 0))
	return true


func _place(it: Dictionary, dt: float) -> void:
	var p: WoodPiece = it["p"]
	var hh := p.data.max_diameter() * 0.5 if p.data.is_round() else p.data.h * 0.5
	var pos := to_global(Vector3(it["lat"], DB.BELT_Y + hh + 0.01, 1.0 - it["s"]))
	# tumbada a lo largo de la marcha: +Y local = avance, +Z local = arriba
	var f := dir3()
	var b := Basis(f.cross(Vector3.UP), f, Vector3.UP)
	if p.data.kind == "chips":
		b = Basis.IDENTITY
	var cur := p.global_transform
	var k := 1.0 - exp(-dt * 9.0)
	p.global_transform = Transform3D(Basis(cur.basis.get_rotation_quaternion().slerp(b.get_rotation_quaternion(), k)), cur.origin.lerp(pos, 1.0 - exp(-dt * 14.0)))


func _capture() -> void:
	for b in _area.get_overlapping_bodies():
		var p := b as WoodPiece
		if p == null or p.held or p.carrier or p.is_queued_for_deletion() or p.linear_velocity.length() > 4.0:
			continue
		if p.data.length > 6.5 or not p.data.branches.is_empty():
			continue
		var s := clampf(1.0 - to_local(p.global_position).z, 0.05, 1.9)
		var ok := true
		for it: Dictionary in items:
			if absf(it["s"] - s) < gap(it["p"], p) * 0.8:
				ok = false
		if ok:
			_insert(p, s, clampf(to_local(p.global_position).x, -1, 1))
