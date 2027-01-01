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
var _model: Node3D
var _k := 0.0
var _c := 0.0
var _parked := 0.0
var _engine: AudioStreamPlayer3D
var _grounded := 0
var _flip := 0.0
var _load: Array[WoodPiece] = []
var _stuck := 0.0                 ## s acelerando sin moverse con alguna rueda en el aire
var braking := false              ## el remolque frena con su vehículo
var trailer: Trailer = null


static func create(vid: String) -> Vehicle:
	var v: Vehicle = Trailer.new() if DB.trailers.has(vid) else Vehicle.new()
	v.id = vid
	v.def = DB.item(vid)
	return v


func _ready() -> void:
	add_to_group("vehicle")
	add_to_group("interact")
	collision_layer = WoodPiece.L_VEHICLE
	collision_mask = WoodPiece.L_WORLD | WoodPiece.L_WOOD | WoodPiece.L_VEHICLE | WoodPiece.L_TOOL | WoodPiece.L_LIMIT
	mass = def["mass"]
	center_of_mass_mode = RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM
	center_of_mass = def.get("com", Vector3(0, 0.45, 0))
	angular_damp = 1.2
	var pm := PhysicsMaterial.new()
	pm.friction = 0.9
	physics_material_override = pm
	var model := Props.make(id)
	_model = model
	add_child(model)
	for b: Array in def["boxes"]:
		add_child(Props.box_shape(b[0], b[1]))
	var n := 0
	for a in def["axles"].size():
		for s in 2:
			var w: Node3D = model.get_node(def["names"][a][s])
			_wheels.append({"node": w, "pos": Vector3((-1 if s == 0 else 1) * def["track"], 0, def["axles"][a]), "front": a == 0 and not self is Trailer, "spin": 0.0, "y": def["wheel_r"]})
			n += 1
	_crane = model.get_node_or_null("crane")
	_k = mass * 9.8 / n / (def["travel"] * 0.42)
	_c = 2.0 * sqrt(_k * mass / n) * 0.55
	if not self is Trailer:
		_engine = Sfx.loop("motor", self, -10.0, false)
	freeze_mode = RigidBody3D.FREEZE_MODE_STATIC


func set_highlight(m: Material) -> void:
	for x in Props.meshes(_model):
		x.material_overlay = m


func interact_info() -> Dictionary:
	return {"icon": "volante", "text": def["name"]} if driver == null else {}


## Bola de enganche, en coordenadas globales.
func hitch_point() -> Vector3:
	return global_transform * (def["hitch"] as Vector3)


## Remolque que se puede enganchar desde aquí. Con `any`, también los que no son compatibles.
func trailer_near(any := false) -> Trailer:
	for v: Vehicle in get_tree().get_nodes_in_group("vehicle"):
		if v is Trailer and v.tug == null and (any or v.id in def["tows"]) and v.coupler().distance_to(hitch_point()) < Trailer.HITCH_DIST:
			return v
	return null


func toggle_hitch() -> void:
	if trailer:
		trailer.unhitch()
	else:
		var t := trailer_near()
		if t:
			t.hitch(self)


func fit_camera() -> void:
	if driver:
		Game.camera.distance = def["cam"] + (trailer.def["len"] * 0.55 if trailer else 0.0)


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
	fit_camera()
	Sfx.at("arranque", global_position, -6.0)
	_engine.play()
	Game.wood.wake_near(global_position, float(def["len"]) * 0.6)
	if trailer:
		Game.wood.wake_near(trailer.global_position, float(trailer.def["len"]) * 0.6)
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
	q.collision_mask = 1 | WoodPiece.L_VEHICLE | WoodPiece.L_WOOD | WoodPiece.L_LIMIT
	var cab: float = -float(def["len"]) * 0.16
	for o: Vector3 in [Vector3(-1.9, 0, cab), Vector3(1.9, 0, cab), Vector3(-1.9, 0, 1.5), Vector3(1.9, 0, 1.5), Vector3(0, 0, -float(def["len"]) * 0.5 - 1.2), Vector3(0, 0, float(def["len"]) * 0.5 + 1.4)]:
		var p := global_transform * o
		p = GeoMap.ground(p) + Vector3(0, 0.1, 0)
		q.transform.origin = p + Vector3(0, 0.95, 0)
		if space.intersect_shape(q, 1).is_empty():
			return p
	return global_position + Vector3(0, 3, 0)


## Giro de las ruedas delanteras: menos cuanto más deprisa.
func _wheel_angle(v: float) -> float:
	return 0.0 if not def.has("steer") else -_steer * def["steer"] * lerpf(1.0, 0.38, clampf(absf(v) / def["max_speed"], 0, 1))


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


## Caja que envuelve sus colisiones, en coordenadas propias.
func extent() -> AABB:
	var out := AABB()
	for b: Array in def["boxes"]:
		var a := AABB(b[0] - b[1] * 0.5, b[1])
		out = a if out.size == Vector3.ZERO else out.merge(a)
	return out


## Sin madera en la caja ni de camino a ella; con remolque, tampoco en la suya.
func is_empty() -> bool:
	return cargo().is_empty() and not Game.player.loader.heading_to(self) and (trailer == null or trailer.is_empty())


## Dónde quedaría el remolque, recto detrás, con el vehículo en `xf`.
func trailer_at(xf: Transform3D) -> Transform3D:
	return xf * Transform3D(Basis.IDENTITY, def["hitch"] - trailer.def["coupler"])


## Lo que ocupa a lo largo, con su remolque: [z delantera, z trasera] en coordenadas propias.
func span() -> Vector2:
	var b := extent()
	var out := Vector2(b.position.z, b.end.z)
	if trailer:
		out.y = trailer_at(Transform3D()).origin.z + trailer.extent().end.z
	return out


## Lo que estorbaría si se pusiera en `xf`: otro coche, madera, una pared o una máquina. Nulo si cabe.
func obstacle_at(xf: Transform3D, skip: Array[RID] = []) -> Object:
	var out: Array[RID] = [get_rid()]
	out.append_array(skip)
	for p in cargo():
		out.append(p.get_rid())
	if trailer:
		out.append(trailer.get_rid())
		for p in trailer.cargo():
			out.append(p.get_rid())
	var hit := _box_hit(xf, out)
	return trailer._box_hit(trailer_at(xf), out) if hit == null and trailer else hit


func _box_hit(xf: Transform3D, skip: Array[RID]) -> Object:
	var box := extent()
	var q := PhysicsShapeQueryParameters3D.new()
	var s := BoxShape3D.new()
	s.size = Vector3(box.size.x, box.end.y - 0.35, box.size.z)
	q.shape = s
	q.transform = xf * Transform3D(Basis.IDENTITY, Vector3(0, 0.35 + s.size.y * 0.5, box.get_center().z))
	q.collision_mask = WoodPiece.L_WORLD | WoodPiece.L_VEHICLE | WoodPiece.L_WOOD | WoodPiece.L_TOOL
	q.exclude = skip
	var r := get_world_3d().direct_space_state.intersect_shape(q, 1)
	return null if r.is_empty() else r[0]["collider"]


## Si quien juega está de pie donde va a aparecer el vehículo, se aparta al costado libre más cercano.
func _shoo(xf: Transform3D) -> void:
	var pl: Player = Game.player
	if pl.vehicle:
		return
	var box := extent().grow(0.55)
	var l := xf.affine_inverse() * pl.global_position
	if absf(l.x) > box.end.x or l.z < box.position.z or l.z > box.end.z or l.y > box.end.y or l.y < -1.5:
		return
	var spots: Array[Vector3] = []
	for sx: float in [1.0, -1.0]:
		for z: float in [l.z, box.get_center().z, box.position.z, box.end.z]:
			spots.append(xf * Vector3(sx * (box.end.x + 0.3), 0.2, z))
	spots.append(xf * Vector3(0, 0.2, box.position.z - 0.3))
	spots.append(xf * Vector3(0, 0.2, box.end.z + 0.3))
	spots.sort_custom(func(a: Vector3, b: Vector3) -> bool: return a.distance_to(pl.global_position) < b.distance_to(pl.global_position))
	var q := PhysicsShapeQueryParameters3D.new()
	var s := CapsuleShape3D.new()
	s.radius = 0.35
	s.height = 1.5
	q.shape = s
	q.collision_mask = WoodPiece.L_WORLD | WoodPiece.L_VEHICLE | WoodPiece.L_WOOD
	q.exclude = [get_rid()]
	for p in spots:
		q.transform = Transform3D(Basis.IDENTITY, p + Vector3(0, 0.85, 0))
		if get_world_3d().direct_space_state.intersect_shape(q, 1).is_empty():
			pl.teleport(p)
			return
	pl.teleport(xf * Vector3(0, box.end.y + 0.3, box.get_center().z))      # todo ocupado: encima


## Lo cambia de sitio de golpe con todo lo suyo: remolque, conductor, carga y herramientas de la caja.
func relocate(to: Transform3D) -> void:
	var moved := []
	for v: Vehicle in ([self, trailer] if trailer else [self]):
		Game.wood.wake_near(v.global_position, float(v.def["len"]) * 0.6)
		var things: Array = v.cargo()
		for t: ToolItem in get_tree().get_nodes_in_group("tool_item"):
			if v.carries(t.global_position):
				things.append(t)
		moved.append([v, v.global_transform.affine_inverse(), things])
	_shoo(to)
	if trailer:
		trailer._shoo(trailer_at(to))
	freeze = false
	_parked = 0.0
	_stuck = 0.0
	_flip = 0.0
	global_transform = to
	# si la orden llega de la pantalla, el siguiente paso de física lo devolvería a su sitio
	force_update_transform()
	linear_velocity = Vector3.ZERO
	angular_velocity = Vector3.ZERO
	sleeping = false
	if trailer:
		trailer.freeze = false
		trailer.align()
	for m: Array in moved:
		for t: RigidBody3D in m[2]:
			t.global_transform = m[0].global_transform * m[1] * t.global_transform
			t.force_update_transform()
			t.linear_velocity = Vector3.ZERO
			t.angular_velocity = Vector3.ZERO
			t.sleeping = false
	if driver:
		driver.global_position = to.origin
		Game.camera.yaw = to.basis.get_euler().y
		Game.camera.snap()


func _physics_process(dt: float) -> void:
	if driver:
		driver.global_position = global_position
		if Game.hud:
			Game.hud.feed_vehicle(self)
	elif not freeze:
		throttle = 0.0
		_park(dt)
	if freeze:
		return
	_steer = move_toward(_steer, steer, dt * 3.2)
	var v := speed_forward()
	var ang := _wheel_angle(v)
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
	var towed := self is Trailer
	if not towed:
		braking = (throttle < 0.0 and v > 0.8) or (throttle > 0.0 and v < -0.8)
	var rolling: bool = driver != null or (towed and self.tug != null)
	# sin acelerar y casi parado, sujeta el vehículo: el terreno tiene cuestas por todas partes
	var gas: float = self.tug.throttle if towed and self.tug else throttle
	var hold := not rolling or (absf(gas) < 0.02 and absf(v) < 1.0)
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
		if braking:
			fl = -signf(vf) * minf(absf(vf) * load_m / dt * 0.2, load_m * 8.5)
		elif absf(throttle) > 0.02:
			var lim: float = def["max_speed"] * (1.0 if throttle > 0 else (0.42 if trailer == null else 0.22))
			fl = throttle * float(def["engine"]) / n * clampf((lim - absf(v)) / (lim * 0.25), 0.0, 1.0)
		elif hold:
			fl = -vf * load_m / dt * 0.25
		else:
			fl = -vf * load_m * (0.12 if towed else lerpf(2.2, 0.55, clampf(absf(v) / 5.0, 0.0, 1.0)))
		var tot := Vector2(flat, fl).limit_length(fs * 1.15)
		apply_force(side * tot.x + fwd * tot.y, rel + up * 0.12)
	_strap(dt)          # también sin conductor, mientras se detiene
	# par antivuelco suave
	if _grounded > 0:
		apply_torque(up.cross(Vector3.UP) * mass * 6.0)
	_stuck = _stuck + dt if driver and absf(throttle) > 0.4 and linear_velocity.length() < 0.35 and _grounded < n else maxf(0.0, _stuck - dt * 0.25)
	if rolling:
		_flip = _flip + dt if up.y < 0.35 else 0.0
		if _flip > 2.5:
			upright()
	if global_position.y < -6.0 or (Engine.get_physics_frames() % 30 == 0 and not GeoMap.is_inside(global_position, -1.5)):
		global_position = GeoMap.clamp_inside(global_position, 2.0)
		upright()


func _park(dt: float) -> void:
	var tipped := global_basis.y.y < 0.6
	var still := linear_velocity.length() < 0.12 and angular_velocity.length() < 0.1 and (_grounded > 1 or tipped)
	if trailer:
		still = still and trailer.linear_velocity.length() < 0.12 and trailer._pull <= 0.0
	_parked = _parked + dt if still else 0.0
	if _parked > 0.8 and tipped:
		_parked = 0.0
		global_position = GeoMap.clamp_inside(global_position, 3.0)
		upright()               # volcado y sin nadie dentro: se endereza solo
	elif _parked > 0.8:
		freeze = true       # aparcado: cuerpo estático, no gasta simulación
		_parked = 0.0


## Sujeción de la carga: rozamiento extra contra la caja mientras se conduce, con su reacción
## sobre el vehículo. Aguanta baches y cuestas; un vuelco o un choque fuerte la sigue tirando.
func _strap(dt: float) -> void:
	if Engine.get_physics_frames() % 12 == 0:
		_load = cargo()
	if global_basis.y.y < 0.75:
		return
	var up := global_basis.y
	for p in _load:
		if not is_instance_valid(p) or p.held or p.freeze or not carries(p.global_position):
			continue
		var at := p.global_position - global_position
		var rel := p.linear_velocity - linear_velocity - angular_velocity.cross(at - global_basis * center_of_mass)
		rel -= up * rel.dot(up)
		if rel.length() > 2.5:
			continue
		var j := (-rel * p.mass * 0.35).limit_length(p.mass * 7.0 * dt)
		p.apply_central_impulse(j)
		apply_impulse(-j, at)


func is_stuck() -> bool:
	return _stuck > 1.5


## Encallado en una roca o un tocón: lo devuelve unos metros por donde vino.
func unstick() -> void:
	_stuck = 0.0
	var load_ := cargo()
	var from := global_transform
	global_position = GeoMap.clamp_inside(global_position + global_basis.z * Vector3(1, 0, 1) * (2.6 if throttle >= 0.0 else -2.6), 2.5)
	upright()
	for p in load_:
		p.global_transform = global_transform * from.affine_inverse() * p.global_transform
		p.force_update_transform()
		p.sleeping = false


func upright() -> void:
	_flip = 0.0
	var f := -global_basis.z
	global_transform = Transform3D(Basis(Vector3.UP, atan2(-f.x, -f.z)), GeoMap.ground(global_position) + Vector3(0, 0.8, 0))
	force_update_transform()
	linear_velocity = Vector3.ZERO
	angular_velocity = Vector3.ZERO
	if trailer:
		trailer.align()


func _process(dt: float) -> void:
	if freeze:
		return
	var v := speed_forward()
	var ang := _wheel_angle(v)
	for w: Dictionary in _wheels:
		w["spin"] = fmod(w["spin"] - v / def["wheel_r"] * dt, TAU)
		var nd: Node3D = w["node"]
		nd.position.y = w["y"]
		nd.basis = Basis(Vector3.UP, ang if w["front"] else 0.0) * Basis(Vector3.RIGHT, w["spin"])
	if _engine and _engine.playing:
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
	var tipped := global_basis.y.y < 0.6
	if tipped:
		upright()
	freeze = not tipped
