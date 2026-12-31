class_name Vehicle
extends RigidBody3D
## Vehículo con suspensión por rayos. La carga son cuerpos físicos reales apoyados en la caja:
## su peso comprime la suspensión y empeora aceleración y frenada sin fórmulas especiales.

var id := "camioneta"
var def: Dictionary
var driver: Player = null
var throttle := 0.0               ## -1 atrás .. 1 adelante (interfaz, teclado o pruebas)
var steer := 0.0                  ## -1 izquierda .. 1 derecha
var _steer := 0.0
var _wheels: Array = []           ## {node, pos, front, spin, y}
var _crane: Node3D
var _k := 0.0
var _c := 0.0
var _parked := 0.0
var _engine: AudioStreamPlayer3D
var _grounded := 0
var _flip := 0.0


static func create(vid: String) -> Vehicle:
	var v := Vehicle.new()
	v.id = vid
	v.def = DB.vehicles[vid]
	return v


func _ready() -> void:
	add_to_group("vehicle")
	add_to_group("interact")
	collision_layer = WoodPiece.L_VEHICLE
	collision_mask = WoodPiece.L_WORLD | WoodPiece.L_WOOD | WoodPiece.L_VEHICLE | WoodPiece.L_TOOL
	mass = def["mass"]
	center_of_mass_mode = RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM
	center_of_mass = Vector3(0, 0.45, 0)
	angular_damp = 1.2
	var pm := PhysicsMaterial.new()
	pm.friction = 0.9
	physics_material_override = pm
	var model := Props.make(id)
	add_child(model)
	for b: Array in def["boxes"]:
		add_child(Props.box_shape(b[0], b[1]))
	var n := 0
	for a in def["axles"].size():
		for s in 2:
			var w: Node3D = model.get_node(def["names"][a][s])
			_wheels.append({"node": w, "pos": Vector3((-1 if s == 0 else 1) * def["track"], 0, def["axles"][a]), "front": a == 0, "spin": 0.0, "y": def["wheel_r"]})
			n += 1
	_crane = model.get_node_or_null("crane")
	_k = mass * 9.8 / n / (def["travel"] * 0.42)
	_c = 2.0 * sqrt(_k * mass / n) * 0.55
	_engine = Sfx.loop("motor", self, -10.0, false)
	freeze_mode = RigidBody3D.FREEZE_MODE_STATIC


func interact_info() -> Dictionary:
	return {"icon": "volante", "text": def["name"]} if driver == null else {}


func interact_range() -> float:
	return float(def["len"]) * 0.5 + 1.3


func interact() -> void:
	enter(Game.player)


func enter(p: Player) -> void:
	driver = p
	freeze = false
	sleeping = false
	can_sleep = false
	p.enter_vehicle(self)
	Game.camera.target = self
	Game.camera.distance = def["cam"]
	Sfx.at("arranque", global_position, -6.0)
	_engine.play()
	Game.wood.wake_near(global_position, float(def["len"]) * 0.6)
	Game.add_stat("drives", 1)
	Game.hud.set_mode("drive")


func exit() -> void:
	if driver == null:
		return
	var p := driver
	driver = null
	throttle = 0.0
	can_sleep = true
	_engine.stop()
	var pos := _exit_spot()
	p.exit_vehicle(pos)
	Game.camera.target = p
	Game.camera.distance = 7.5
	Game.hud.set_mode("walk")


func _exit_spot() -> Vector3:
	var space := get_world_3d().direct_space_state
	var q := PhysicsShapeQueryParameters3D.new()
	var s := CapsuleShape3D.new()
	s.radius = 0.4
	s.height = 1.7
	q.shape = s
	q.collision_mask = 1 | WoodPiece.L_VEHICLE | WoodPiece.L_WOOD
	var cab: float = -float(def["len"]) * 0.16
	for o: Vector3 in [Vector3(-1.9, 0, cab), Vector3(1.9, 0, cab), Vector3(-1.9, 0, 1.5), Vector3(1.9, 0, 1.5), Vector3(0, 0, -float(def["len"]) * 0.5 - 1.2), Vector3(0, 0, float(def["len"]) * 0.5 + 1.4)]:
		var p := global_transform * o
		p = GeoMap.ground(p) + Vector3(0, 0.1, 0)
		q.transform.origin = p + Vector3(0, 0.95, 0)
		if space.intersect_shape(q, 1).is_empty():
			return p
	return global_position + Vector3(0, 3, 0)


func speed_forward() -> float:
	return -global_basis.z.dot(linear_velocity)


func carries(p: Vector3) -> bool:
	var l: Vector3 = (to_local(p) - def["bed"][0]).abs()
	var h: Vector3 = def["bed"][1] * 0.5
	return l.x < h.x + 0.3 and l.y < h.y + 0.5 and l.z < h.z + 0.6


func cargo() -> Array[WoodPiece]:
	var out: Array[WoodPiece] = []
	for p in Game.wood.pieces:
		if p.carrier == null and carries(p.global_position):
			out.append(p)
	return out


func _physics_process(dt: float) -> void:
	if driver:
		driver.global_position = global_position
		if Game.hud:
			Game.hud.feed_vehicle(self)
	elif not freeze:
		throttle = 0.0
		if linear_velocity.length() < 0.12 and angular_velocity.length() < 0.1 and _grounded > 1:
			_parked += dt
			if _parked > 0.8:
				freeze = true       # aparcado: cuerpo estático, no gasta simulación
				_parked = 0.0
		else:
			_parked = 0.0
	if freeze:
		return
	_steer = move_toward(_steer, steer, dt * 3.2)
	var v := speed_forward()
	var ang: float = -_steer * def["steer"] * lerpf(1.0, 0.38, clampf(absf(v) / def["max_speed"], 0, 1))
	var space := get_world_3d().direct_space_state
	var up := global_basis.y
	var r: float = def["wheel_r"]
	var tr: float = def["travel"]
	var n := _wheels.size()
	_grounded = 0
	var hits := []
	for w: Dictionary in _wheels:
		var top: Vector3 = global_transform * (w["pos"] + Vector3(0, r + tr, 0))
		var q := PhysicsRayQueryParameters3D.create(top, top - up * (tr + r + tr * 0.6), WoodPiece.L_WORLD)
		q.exclude = [get_rid()]
		var h := space.intersect_ray(q)
		hits.append(h)
		var goal := r - tr * 0.6
		if h:
			_grounded += 1
			var d := top.distance_to(h["position"])
			goal = r + tr - d + r
		w["y"] = lerpf(w["y"], clampf(goal, r - tr * 0.6, r + tr * 0.8), 0.5)
	var brake := (throttle < 0.0 and v > 0.8) or (throttle > 0.0 and v < -0.8)
	for i in n:
		var w: Dictionary = _wheels[i]
		var h: Dictionary = hits[i]
		if h.is_empty():
			continue
		var cp: Vector3 = h["position"]
		var rel := cp - global_position
		var com := global_basis * center_of_mass
		var pv := linear_velocity + angular_velocity.cross(rel - com)
		var top: Vector3 = global_transform * (w["pos"] + Vector3(0, r + tr, 0))
		var comp := clampf((tr + r + tr * 0.42 - top.distance_to(cp)) / tr, 0.0, 1.6)   # 0 extendida
		# muelle progresivo: aguanta sobrecarga sin tocar fondo
		var fs := _k * tr * comp * (1.0 + comp * comp * 0.9) - _c * pv.dot(up)
		fs = clampf(fs, 0.0, _k * tr * 9.0)
		var nn: Vector3 = h["normal"]
		apply_force(up * fs, rel)
		var fwd := -global_basis.z
		if w["front"]:
			fwd = fwd.rotated(up, ang)
		fwd = (fwd - nn * fwd.dot(nn)).normalized()
		var side := fwd.cross(nn).normalized()
		var load_m := fs / 9.8
		var flat := -pv.dot(side) * load_m / dt * 0.22
		var fl := 0.0
		var vf := pv.dot(fwd)
		if brake:
			fl = -signf(vf) * minf(absf(vf) * load_m / dt * 0.2, load_m * 8.5)
		elif absf(throttle) > 0.02:
			var lim: float = def["max_speed"] * (1.0 if throttle > 0 else 0.42)
			fl = throttle * float(def["engine"]) / n * clampf((lim - absf(v)) / (lim * 0.25), 0.0, 1.0)
		else:
			fl = -vf * load_m * (0.55 if driver else 6.0)
		var tot := Vector2(flat, fl).limit_length(fs * 1.15)
		apply_force(side * tot.x + fwd * tot.y, rel + up * 0.12)
	# par antivuelco suave
	if _grounded > 0:
		apply_torque(up.cross(Vector3.UP) * mass * 6.0)
	if driver:
		_flip = _flip + dt if up.y < 0.35 else 0.0
		if _flip > 2.5:
			upright()
	if global_position.y < -6.0:
		upright()


func upright() -> void:
	_flip = 0.0
	var f := -global_basis.z
	global_transform = Transform3D(Basis(Vector3.UP, atan2(-f.x, -f.z)), GeoMap.ground(global_position) + Vector3(0, 0.8, 0))
	linear_velocity = Vector3.ZERO
	angular_velocity = Vector3.ZERO


func _process(dt: float) -> void:
	if freeze and driver == null:
		return
	var v := speed_forward()
	var ang: float = -_steer * def["steer"] * lerpf(1.0, 0.38, clampf(absf(v) / def["max_speed"], 0, 1))
	for w: Dictionary in _wheels:
		w["spin"] = fmod(w["spin"] - v / def["wheel_r"] * dt, TAU)
		var nd: Node3D = w["node"]
		nd.position.y = w["y"]
		nd.basis = Basis(Vector3.UP, ang if w["front"] else 0.0) * Basis(Vector3.RIGHT, w["spin"])
	if _engine.playing:
		_engine.pitch_scale = lerpf(_engine.pitch_scale, 0.8 + absf(v) / def["max_speed"] * 0.9 + absf(throttle) * 0.25, 0.15)


## Orienta la pluma hacia p y devuelve la posición global de su punta.
func crane_tip(p: Vector3) -> Vector3:
	var l := to_local(p) - _crane.position
	_crane.rotation.y = lerp_angle(_crane.rotation.y, atan2(l.x, l.z), 0.12)
	return _crane.global_transform * Vector3(0, 2.25, 3.3)


func save_data() -> Dictionary:
	var q := global_basis.get_rotation_quaternion()
	return {"id": id, "p": [global_position.x, global_position.y, global_position.z, q.x, q.y, q.z, q.w]}


func load_data(d: Dictionary) -> void:
	var a: Array = d["p"]
	global_transform = Transform3D(Basis(Quaternion(a[3], a[4], a[5], a[6]).normalized()), Vector3(a[0], a[1], a[2]))
	freeze = true
