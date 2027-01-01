class_name CameraRig
extends Node3D
## Cámara en tercera persona elevada e inclinada (§13.4). En construcción pasa a vista libre.

var yaw := 0.6
var pitch := 0.62
var distance := 7.5
var target: Node3D
var free_focus := Vector3.INF     ## si es finito, la cámara mira aquí (modo construcción)
var free_dist := 15.0              ## distancia en ese modo (pellizco o rueda)
var cam: Camera3D
var _dist := 7.5
var _focus := Vector3.ZERO
var _shake := 0.0
var stage: Node3D              ## menú de inicio: encuadra esto y se mece despacio
var _stage_t := 0.0
var _manual := 0.0             ## s que faltan para volver a seguir al vehículo


func _ready() -> void:
	cam = Camera3D.new()
	cam.fov = 55
	cam.near = 0.15
	cam.far = 420.0
	add_child(cam)
	cam.make_current()
	Game.camera = self


func rotate_by(d: Vector2) -> void:
	var k: float = 0.0052 * Game.settings["sensitivity"]
	yaw = wrapf(yaw - d.x * k, -PI, PI)
	pitch = clampf(pitch + d.y * k, 0.12, 1.25)
	_manual = 2.5


func shake(v: float) -> void:
	_shake = maxf(_shake, v)


func snap() -> void:
	_focus = target.global_position if target else Vector3.ZERO


## Dirección "adelante" en el plano según la cámara.
func flat_basis() -> Basis:
	return Basis(Vector3.UP, yaw)


func _process(dt: float) -> void:
	if stage:
		_stage_t += dt
		var f := stage.global_position + Vector3(0, 1.05, 0)
		var dir := Vector3(0, 0.16, 1).normalized().rotated(Vector3.UP, yaw + sin(_stage_t * 0.22) * 0.20)
		cam.h_offset = -1.05
		cam.global_position = f + dir * 4.6
		cam.look_at(f)
		return
	cam.h_offset = 0.0
	if target == null:
		return
	var free := free_focus.is_finite()
	_manual = maxf(0.0, _manual - dt)
	if target is Vehicle and _manual <= 0.0:
		# al conducir la cámara se coloca sola detrás (delante si se va marcha atrás un rato)
		var v: float = target.speed_forward()
		if absf(v) > 1.5:
			var back: float = target.global_rotation.y + (0.0 if v > 0.0 else PI)
			yaw = lerp_angle(yaw, back, 1.0 - exp(-dt * clampf(absf(v) * 0.22, 0.3, 1.8)))
	var want := free_focus if free else target.global_position + Vector3(0, 1.35, 0)
	_focus = _focus.lerp(want, 1.0 - exp(-dt * (9.0 if free else 14.0)))
	var p := maxf(pitch, 0.75) if free else pitch
	var goal := free_dist if free else distance
	var dir := Vector3(0, sin(p), cos(p)).rotated(Vector3.UP, yaw)
	# evita atravesar terreno y edificios
	var q := PhysicsRayQueryParameters3D.create(_focus, _focus + dir * (goal + 0.4), 1)
	q.exclude = _tree_rids()
	var hit := get_world_3d().direct_space_state.intersect_ray(q) if not free else {}
	var d := goal
	if hit and not hit.collider.has_meta("tree"):
		d = maxf(1.6, _focus.distance_to(hit.position) - 0.35)
	_dist = lerpf(_dist, d, 1.0 - exp(-dt * (18.0 if d < _dist else 4.0)))
	var pos := _focus + dir * _dist
	pos.y = maxf(pos.y, GeoMap.height(pos.x, pos.z) + 0.4)
	_shake = move_toward(_shake, 0.0, dt * 0.6)
	cam.global_position = pos + Vector3(randf_range(-1, 1), randf_range(-1, 1), randf_range(-1, 1)) * _shake * 0.12
	cam.look_at(_focus)
	RenderingServer.global_shader_parameter_set("player_pos", target.global_position + Vector3(0, 1.0, 0))


func _tree_rids() -> Array[RID]:
	return []
