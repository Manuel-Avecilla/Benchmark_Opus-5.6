class_name Player
extends CharacterBody3D
## Leñador: movimiento, herramientas e interacción. El agarre y el corte viven en Hands.

const SPEED := 5.6
const GRAVITY := 22.0
const STEP := 0.52

var tools: Array[String] = ["", ""]
var active := 0
var vehicle: Vehicle = null
var hands: Hands
var loader: Loader
var body: Character
var move_input := Vector2.ZERO       ## lo escribe la interfaz (joystick) o el teclado
var facing := 0.0
var _hand: BoneAttachment3D
var _back: BoneAttachment3D
var _step := 0.0
var _saw_loop: AudioStreamPlayer3D
var _saw_cut: AudioStreamPlayer3D


func _ready() -> void:
	Game.player = self
	collision_layer = WoodPiece.L_PLAYER
	collision_mask = WoodPiece.L_WORLD | WoodPiece.L_WOOD | WoodPiece.L_VEHICLE | WoodPiece.L_LIMIT
	floor_max_angle = deg_to_rad(47)
	floor_snap_length = 0.45
	var c := CollisionShape3D.new()
	var s := CapsuleShape3D.new()
	s.radius = 0.36
	s.height = 1.7
	c.shape = s
	c.position.y = 0.85
	add_child(c)
	body = Character.create("engineer", ["Backpack"])
	add_child(body)
	_hand = body.slot("handslot.r")
	_back = body.slot("chest")
	hands = Hands.new()
	hands.player = self
	add_child(hands)
	loader = Loader.new()
	loader.player = self
	add_child(loader)
	_saw_loop = Sfx.loop("sierra_ralenti", self, -16.0, false)
	_saw_cut = Sfx.loop("sierra_corte", self, -6.0, false)
	refresh_tools()


func tool_id() -> String:
	return tools[active]


func tool_def() -> Dictionary:
	return DB.tools[tools[active]] if tools[active] != "" else {}


func take_tool(id: String) -> bool:
	var i := active if tools[active] == "" else (1 - active if tools[1 - active] == "" else -1)
	if i < 0:
		Game.notify("Solo puedes llevar dos herramientas", "hacha", Color("ffd27a"))
		Sfx.ui("error")
		return false
	tools[i] = id
	active = i
	refresh_tools()
	Sfx.at("coger", global_position)
	Game.add_stat("tools_taken", 1)
	return true


func drop_tool() -> void:
	if tools[active] == "":
		return
	var t := ToolItem.create(tools[active])
	tools[active] = ""
	get_parent().add_child(t)
	t.global_transform = Transform3D(Basis(Vector3.UP, facing) * Basis(Vector3.RIGHT, 1.2), global_position + forward() * 0.9 + Vector3(0, 1.0, 0))
	if tools[1 - active] != "":
		active = 1 - active
	refresh_tools()
	Sfx.at("soltar", global_position)


func switch_tool(i := -1) -> void:
	active = (1 - active) if i < 0 else i
	refresh_tools()
	Sfx.ui("clic")


func refresh_tools() -> void:
	for a in [_hand, _back]:
		for ch in a.get_children():
			ch.queue_free()
	if tools[active] != "" and not hands.is_holding():
		var m := Props.make(tools[active])
		_hand.add_child(m)
		m.scale = Vector3.ONE * 1.25
		if tool_def()["type"] == "saw":
			m.rotation = Vector3(0, PI, 0)
			m.position = Vector3(0, 0.0, 0.1)
		else:
			# +X de la mano es hacia abajo al andar y hacia donde avanza el golpe al cortar: ahí va el filo
			m.rotation = Vector3(0, -PI / 2, 0)
	var other := tools[1 - active] if not hands.is_holding() else tools[active]
	if other != "":
		var m := Props.make(other)
		_back.add_child(m)
		m.scale = Vector3.ONE * 1.15
		m.position = Vector3(0.12, 0.1, -0.46)
		m.rotation = Vector3(0, PI / 2, 2.6 if DB.tools[other]["type"] == "axe" else 0.4)
	if Game.hud:
		Game.hud.refresh_tools()


func forward() -> Vector3:
	return Vector3(-sin(facing), 0, -cos(facing))


func face(p: Vector3, dt := 1.0, rate := 12.0) -> void:
	var d := p - global_position
	if Vector2(d.x, d.z).length() > 0.05:
		facing = lerp_angle(facing, atan2(-d.x, -d.z), minf(1.0, dt * rate))


func _physics_process(dt: float) -> void:
	if vehicle:
		return
	var inp := move_input
	if inp == Vector2.ZERO:
		inp = Input.get_vector("izquierda", "derecha", "arriba", "abajo")
	var dir: Vector3 = Game.camera.flat_basis() * Vector3(inp.x, 0, inp.y)
	var want: Vector3 = dir * SPEED * hands.speed_factor()
	if Game.hud and Game.hud.blocks_player():
		want = Vector3.ZERO
	var hv := Vector3(velocity.x, 0, velocity.z).move_toward(want, dt * 38.0)
	velocity = Vector3(hv.x, velocity.y - GRAVITY * dt if not is_on_floor() else -1.0, hv.z)
	if hv.length() > 0.4 and velocity.y <= 0.0:
		_step_over(hv.normalized())
	move_and_slide()
	_push_bodies()
	if global_position.y < -8.0 or not GeoMap.is_inside(global_position, -0.3):
		global_position = GeoMap.ground(GeoMap.clamp_inside(global_position, 0.6)) + Vector3(0, 0.3, 0)
		velocity = Vector3.ZERO
	var sp := hv.length()
	if hands.working and hands.has_target():
		face(hands.target_point(), dt)
	elif hands.dragging and hands.held:
		face(hands.held.global_position, dt, 6.0)
	elif sp > 0.3:
		facing = lerp_angle(facing, atan2(-hv.x, -hv.z), minf(1.0, dt * (7.0 if hands.is_holding() else 13.0)))
	body.rotation.y = facing
	body.position.y = lerpf(body.position.y, 0.0, 1.0 - exp(-dt * 14.0))
	_animate(sp, dt)


func _animate(sp: float, dt: float) -> void:
	if hands.working:
		if tool_def().get("type", "") == "saw":
			body.play("saw", 1.6, 0.12)
		else:
			# el hacha llega a la madera en el instante en que se aplica el corte
			var side := hands.side_cut()
			body.play_synced("swing" if side else "chop", hands.swing_phase() - Hands.HIT + (0.39 if side else 0.31), tool_def()["rate"])
	elif sp > 3.4:
		body.play("run", sp / 4.6)
	elif sp > 0.25:
		body.play("walk", clampf(sp / 2.0, 0.6, 1.8))
	else:
		body.play("hold" if hands.is_holding() else "idle")
	if sp > 0.5 and is_on_floor():
		_step += sp * dt
		if _step > 1.55:
			_step = 0.0
			Sfx.at("paso", global_position, -14.0)
	var saw: bool = tool_def().get("type", "") == "saw" and not hands.is_holding()
	if saw != _saw_loop.playing:
		_saw_loop.playing = saw
	var cutting := saw and hands.working
	if cutting != _saw_cut.playing:
		_saw_cut.playing = cutting


## Sube solo a obstáculos bajos (troncos tumbados, bordillos) para no quedar encerrado entre la madera.
func _step_over(dir: Vector3) -> void:
	var fwd := dir * 0.12
	if not test_move(global_transform, fwd):
		return
	var up := Vector3(0, STEP, 0)
	var high := global_transform.translated(up)
	if test_move(global_transform, up) or test_move(high, fwd):
		return
	var hit := KinematicCollision3D.new()
	var drop := up
	if test_move(high.translated(fwd), -up, hit):
		drop = -hit.get_travel()
		if hit.get_normal().y < cos(floor_max_angle):
			return        # es una ladera empinada, no un escalón: así no se trepa por las paredes
	var rise := STEP - drop.y
	if rise < 0.03:
		return
	global_position += fwd * 0.5 + Vector3(0, rise + 0.01, 0)
	body.position.y -= rise        # la malla sube con suavidad


## Empuja ligeramente los objetos al caminar contra ellos.
func _push_bodies() -> void:
	for i in get_slide_collision_count():
		var c := get_slide_collision(i)
		var b := c.get_collider() as RigidBody3D
		if b and b is WoodPiece and not b.held:
			b.apply_impulse(-c.get_normal() * Vector3(1, 0.2, 1) * minf(b.mass * 0.05, 3.0), c.get_position() - b.global_position)


func enter_vehicle(v: Vehicle) -> void:
	hands.release()
	hands.set_working(false)
	vehicle = v
	visible = false
	_saw_loop.stop()
	_saw_cut.stop()
	collision_layer = 0
	collision_mask = 0
	velocity = Vector3.ZERO


func exit_vehicle(pos: Vector3) -> void:
	vehicle = null
	visible = true
	collision_layer = WoodPiece.L_PLAYER
	collision_mask = WoodPiece.L_WORLD | WoodPiece.L_WOOD | WoodPiece.L_VEHICLE | WoodPiece.L_LIMIT
	global_position = pos


func save_data() -> Dictionary:
	return {"p": [global_position.x, global_position.y, global_position.z], "f": facing, "tools": tools, "active": active}


func load_data(d: Dictionary) -> void:
	global_position = Vector3(d["p"][0], d["p"][1] + 0.2, d["p"][2])
	facing = d["f"]
	tools.assign(d["tools"])
	active = int(d["active"])
	refresh_tools()
