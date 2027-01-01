class_name Trailer
extends Vehicle
## Remolque: mismo chasis con suspensión que un vehículo, sin motor ni dirección.
## Enganchado cuelga de una rótula física; suelto se apoya en su pata y queda frenado.

const HITCH_DIST := 1.7          ## separación máxima entre bola y cabezal para enganchar
const FOLD := 1.1                ## ángulo (rad) a partir del cual resiste a hacer la tijera
const PULL := 0.35               ## s que tarda en acercarse el cabezal a la bola

var tug: Vehicle = null
var _joint: PinJoint3D
var _leg: Node3D
var _leg_shape: CollisionShape3D
var _pull := 0.0


func _ready() -> void:
	super()
	_leg = _model.get_node_or_null("leg")
	_leg_shape = Props.box_shape(def["leg"][0], def["leg"][1])
	add_child(_leg_shape)


func coupler() -> Vector3:
	return global_transform * (def["coupler"] as Vector3)


## Vehículo compatible con la bola lo bastante cerca del cabezal.
func tug_near() -> Vehicle:
	var best: Vehicle = null
	var bd := HITCH_DIST
	for v: Vehicle in get_tree().get_nodes_in_group("vehicle"):
		if v is Trailer or v.trailer != null or not id in v.def["tows"]:
			continue
		var d := v.hitch_point().distance_to(coupler())
		if d < bd:
			bd = d
			best = v
	return best


func interact_pos() -> Vector3:
	return coupler()


func interact_range() -> float:
	return 3.2


func interact_info() -> Dictionary:
	if tug:
		return {"icon": "desenganchar", "text": "Desenganchar"}
	if tug_near():
		return {"icon": "enganchar", "text": "Enganchar"}
	return {}


func interact() -> void:
	if tug:
		unhitch()
	else:
		var v := tug_near()
		if v:
			hitch(v)


func hitch(v: Vehicle, instant := false) -> void:
	tug = v
	v.trailer = self
	freeze = false
	v.freeze = false
	_pull = 0.0 if instant else PULL
	_leg_shape.set_deferred("disabled", true)
	if _leg:
		_leg.visible = false
	Game.wood.wake_near(global_position, float(def["len"]) * 0.6)
	add_collision_exception_with(v)
	if instant:
		_join()
	else:
		freeze = true
		Sfx.at("cadena", coupler(), 0.0)
		Game.add_stat("hitches", 1)
		v.fit_camera()


func _join() -> void:
	_shift(tug.hitch_point() - coupler())
	_joint = PinJoint3D.new()
	add_child(_joint)
	_joint.global_position = tug.hitch_point()
	_joint.node_a = _joint.get_path_to(tug)
	_joint.node_b = _joint.get_path_to(self)
	freeze = false
	sleeping = false


func unhitch() -> void:
	if tug == null:
		return
	if _joint:
		_joint.queue_free()
		_joint = null
	var v := tug
	tug = null
	v.trailer = null
	braking = false
	_pull = 0.0
	freeze = false
	_parked = 0.0
	_leg_shape.set_deferred("disabled", false)
	if _leg:
		_leg.visible = true
	# sus colisiones vuelven cuando el vehículo se ha apartado
	var t := get_tree().create_timer(1.5)
	t.timeout.connect(func() -> void:
		if is_instance_valid(v) and is_instance_valid(self) and tug != v:
			remove_collision_exception_with(v))
	Sfx.at("cadena", coupler(), -3.0, 0.85)
	v.fit_camera()


## Mueve el remolque con su carga encima.
func _shift(d: Vector3) -> void:
	var load_ := cargo()
	global_position += d
	for p in load_:
		p.global_position += d
		p.sleeping = false


func _physics_process(dt: float) -> void:
	if tug and not is_instance_valid(tug):
		tug = null
		_joint = null
	if tug and _pull > 0.0:
		var n := maxf(1.0, _pull / dt)
		_shift((tug.hitch_point() - coupler()) / n)
		_pull -= dt
		if _pull <= 0.0:
			_join()
		return
	if tug:
		braking = tug.braking
		if freeze != tug.freeze:
			freeze = tug.freeze
			sleeping = false
	super(dt)
	if tug and not freeze:
		_hold_fold()


## Si se pliega demasiado (tijera), un par elástico lo frena como haría el choque con la caja.
func _hold_fold() -> void:
	var a := -tug.global_basis.z
	var b := -global_basis.z
	var ang := Vector2(a.x, a.z).angle_to(Vector2(b.x, b.z))
	var over := absf(ang) - FOLD
	if over <= 0.0:
		return
	var rate := angular_velocity.y - tug.angular_velocity.y
	var m := minf(mass, tug.mass)
	# angle_to crece hacia +Z desde +X, sentido contrario al giro sobre +Y
	var tq := signf(ang) * over * m * 90.0 - rate * m * 6.0
	apply_torque(Vector3.UP * tq)
	tug.apply_torque(Vector3.UP * -tq)


func _park(dt: float) -> void:
	if tug == null:
		super(dt)


func upright() -> void:
	if tug:
		align()
	else:
		super()


## Recoloca el remolque recto detrás de su vehículo.
func align() -> void:
	if _joint:
		_joint.free()
		_joint = null
	_pull = 0.0
	global_transform = Transform3D(tug.global_basis, tug.global_position)
	global_position += tug.hitch_point() - coupler()
	force_update_transform()
	linear_velocity = Vector3.ZERO
	angular_velocity = Vector3.ZERO
	_flip = 0.0
	_join()


func save_data() -> Dictionary:
	var d := super()
	if tug:
		d["tug"] = get_tree().get_nodes_in_group("vehicle").find(tug)
	return d
