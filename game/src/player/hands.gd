class_name Hands
extends Node3D
## Selección de objetivos, corte (hacha y motosierra) y agarre suspendido.

signal target_changed

const REACH := 2.7
const LIFT_FORCE := 1050.0        ## N que puede ejercer el jugador
const HOLD_DIST := 1.75

var player: Player
var target: Object = null          ## WoodPiece o ForestTree enfocado
var cut_pos := 0.0                 ## m desde la base (pieza) o altura (árbol)
var working := false
var held: WoodPiece = null
var hold_side := false             ## pieza cruzada (true) o alineada con la marcha
var crane: Vehicle = null
var _grab_t := 0.0
var _manual: Object = null         ## objetivo fijado con el dedo
var _manual_t := -1.0
var _manual_from := Vector3.ZERO
var _swing := 0.0
var _hit_done := false
var _scan := 0.0
var _marker: MeshInstance3D
var _marker_mat: ShaderMaterial
var _hl: StandardMaterial3D
var _cable: MeshInstance3D
var _warn := 0.0


func _ready() -> void:
	top_level = true
	_hl = StandardMaterial3D.new()
	_hl.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_hl.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_hl.albedo_color = Color(1, 0.95, 0.7, 0.16)
	_marker = MeshInstance3D.new()
	var cy := CylinderMesh.new()
	cy.cap_top = false
	cy.cap_bottom = false
	cy.top_radius = 1.0
	cy.bottom_radius = 1.0
	cy.height = 1.0
	cy.radial_segments = 28
	cy.rings = 0
	_marker.mesh = cy
	_marker_mat = ShaderMaterial.new()
	_marker_mat.shader = load("res://src/player/cut_marker.gdshader")
	_marker.material_override = _marker_mat
	_marker.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_marker.visible = false
	add_child(_marker)
	_cable = MeshInstance3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = 0.035
	cm.bottom_radius = 0.035
	cm.height = 1.0
	cm.radial_segments = 6
	_cable.mesh = cm
	var mm := StandardMaterial3D.new()
	mm.albedo_color = Color("343b46")
	_cable.material_override = mm
	_cable.visible = false
	add_child(_cable)


func is_holding() -> bool:
	return held != null


func has_target() -> bool:
	return target != null and is_instance_valid(target)


func target_point() -> Vector3:
	if target is WoodPiece:
		return target.axis_point(cut_pos)
	return target.global_position + Vector3(0, cut_pos, 0)


func speed_factor() -> float:
	if held:
		if crane:
			return 0.8
		return clampf(1.12 - held.mass / 260.0, 0.28, 1.0)
	return 0.25 if working else 1.0


func anim_speed() -> float:
	return 0.8 / float(player.tool_def().get("rate", 0.8)) * 1.25


## ------------------------------------------------------------------ selección

func _physics_process(dt: float) -> void:
	_warn = maxf(0.0, _warn - dt)
	if player.vehicle:
		_set_target(null)
		_marker.visible = false
		return
	if held:
		_hold(dt)
		_set_target(null)
	else:
		_scan -= dt
		if _scan <= 0.0 or not has_target():
			_scan = 0.08
			_find_target()
		if has_target():
			_aim()
		if working:
			_work(dt)
	_update_marker()


func _find_target() -> void:
	var pp := player.global_position + Vector3(0, 0.7, 0)
	if _manual != null:
		if is_instance_valid(_manual) and not _manual.is_queued_for_deletion() and _dist_to(_manual, pp) < REACH + 0.9 and _selectable(_manual):
			_set_target(_manual)
			return
		_manual = null
	if working and has_target() and _dist_to(target, pp) < REACH + 0.4 and _selectable(target):
		return
	var q := PhysicsShapeQueryParameters3D.new()
	var s := SphereShape3D.new()
	s.radius = REACH
	q.shape = s
	q.transform.origin = pp + player.forward() * 0.6
	q.collision_mask = WoodPiece.L_WOOD | WoodPiece.L_WORLD | WoodPiece.L_BELT
	var best: Object = null
	var bs := INF
	for h in get_world_3d().direct_space_state.intersect_shape(q, 48):
		var o: Object = h["collider"]
		if o is StaticBody3D:
			if not o.has_meta("tree"):
				continue
			o = o.get_meta("tree")
		if not (o is WoodPiece or o is ForestTree) or not _selectable(o):
			continue
		var c := _closest(o, pp + player.forward() * 0.5)
		var d := c - pp
		var flat := Vector3(d.x, 0, d.z)
		var score := flat.length() + absf(d.y) * 0.35 - 1.1 * player.forward().dot(flat.normalized())
		if o is ForestTree:
			score += 0.25
		if o == target:
			score -= 0.3
		if flat.length() < REACH and score < bs:
			bs = score
			best = o
	_set_target(best)


func _selectable(o: Object) -> bool:
	if o is ForestTree:
		return o.can_cut()
	return true


func _closest(o: Object, p: Vector3) -> Vector3:
	if o is WoodPiece:
		return o.axis_point(o.axis_t(p)) if o.data.is_round() else o.global_position
	return o.global_position + Vector3(0, 0.7, 0)


func _dist_to(o: Object, p: Vector3) -> float:
	var d := _closest(o, p) - p
	var r: float = o.data.r0 if o is ForestTree or o.data.is_round() else 0.0
	return maxf(0.0, Vector2(d.x, d.z).length() - r)


func _set_target(o: Object) -> void:
	if o == target and (o == null or is_instance_valid(target)):
		return
	if target != null and is_instance_valid(target) and target is WoodPiece:
		target.set_highlight(null)
	target = o
	if o is WoodPiece:
		o.set_highlight(_hl)
	target_changed.emit()


## El jugador toca un punto de la pantalla: fija objetivo y punto de corte.
func tap(screen: Vector2) -> bool:
	var cam: Camera3D = Game.camera.cam
	var from := cam.project_ray_origin(screen)
	var q := PhysicsRayQueryParameters3D.create(from, from + cam.project_ray_normal(screen) * 60.0, WoodPiece.L_WOOD | WoodPiece.L_WORLD | WoodPiece.L_BELT)
	var h := get_world_3d().direct_space_state.intersect_ray(q)
	if h.is_empty():
		return false
	var o: Object = h["collider"]
	if o is StaticBody3D and o.has_meta("tree"):
		o = o.get_meta("tree")
	if not (o is WoodPiece or o is ForestTree) or not _selectable(o):
		_manual = null
		return false
	if _dist_to(o, player.global_position + Vector3(0, 0.7, 0)) > REACH + 0.9:
		return false
	_manual = o
	_manual_t = o.axis_t(h["position"]) if o is WoodPiece else h["position"].y - o.global_position.y
	_manual_from = player.global_position
	_set_target(o)
	Sfx.ui("clic", -14.0)
	return true


func _aim() -> void:
	var manual := _manual == target and _manual_t >= 0.0
	if manual and player.global_position.distance_to(_manual_from) > 0.9:
		_manual_t = -1.0
		manual = false
	if target is ForestTree:
		var t: ForestTree = target
		if t.cut_done > 0.0:
			cut_pos = t.cut_y
		else:
			cut_pos = clampf(_manual_t if manual else 0.55, 0.25, 1.5)
		return
	var p: WoodPiece = target
	if not p.data.is_round():
		return
	var pp := player.global_position + player.forward() * 0.8
	var t := _manual_t if manual else p.axis_t(pp)
	if p.cut_done > 0.0 and absf(p.cut_t - t) < 0.35:
		cut_pos = p.cut_t
		return
	var j := p.data.joint_near(t)
	if j >= 0:
		cut_pos = p.data.branches[j]["t"]
	else:
		var m := minf(0.3, p.data.length * 0.5)
		cut_pos = clampf(t, m, p.data.length - m)


## ------------------------------------------------------------------ corte

func can_cut() -> bool:
	if not has_target() or player.tool_id() == "" or held:
		return false
	if target is WoodPiece:
		return target.data.is_round() and target.data.length >= 0.6 and target.carrier == null
	return target is ForestTree


func _section() -> Dictionary:
	if target is ForestTree:
		return {"d": target.data.radius_at(cut_pos) * 2.0, "joint": false}
	var d: WoodData = target.data
	var j := d.joint_near(cut_pos)
	return {"d": (d.branches[j]["r0"] if j >= 0 else d.radius_at(cut_pos)) * 2.0, "joint": j >= 0}


func tool_fits() -> bool:
	return _section()["d"] <= float(player.tool_def().get("cap", 0.0))


func set_working(v: bool) -> void:
	if v == working:
		return
	if v and not can_cut():
		return
	if v and not tool_fits():
		if _warn <= 0.0:
			_warn = 1.2
			Sfx.ui("error")
			Game.notify("Tronco demasiado grueso para esta herramienta (%d cm)" % roundi(_section()["d"] * 100), "hacha", Color("ff8a70"))
		return
	working = v
	_swing = 0.0
	_hit_done = false


func _work(dt: float) -> void:
	if not can_cut() or not tool_fits():
		working = false
		return
	var td := player.tool_def()
	if td["type"] == "saw":
		_apply(float(td["power"]) * dt)
		_swing += dt
		if _swing > 0.09 and has_target():
			_swing = 0.0
			_chips(3)
			Game.camera.shake(0.08)
	else:
		_swing += dt / float(td["rate"])
		if _swing > 0.55 and not _hit_done:
			_hit_done = true
			_chips(9)
			Sfx.at("hacha", target_point(), 0.0, 1.05)
			Game.camera.shake(0.22)
			Game.buzz(18)
			_apply(float(td["power"]))
		if _swing >= 1.0:
			_swing = 0.0
			_hit_done = false


func _chips(n: int) -> void:
	var sp: Dictionary = DB.species[target.species if target is ForestTree else target.data.species]
	var p := target_point()
	var d := (player.global_position + Vector3(0, 1.0, 0) - p).normalized()
	FX.spawn(get_parent().get_parent(), FX.chips(Color(sp["wood"]), d + Vector3.UP * 0.7, n), p + d * float(_section()["d"]) * 0.5)


func _apply(work: float) -> void:
	var sec := _section()
	var sp: String = target.species if target is ForestTree else target.data.species
	var need := DB.cut_work(sp, sec["d"])
	if target is ForestTree:
		var t: ForestTree = target
		t.cut_y = cut_pos
		t.cut_done += work
		if t.cut_done >= need:
			working = false
			_manual = null
			var p := t.fell(cut_pos, player.global_position)
			Game.camera.shake(0.7)
			Game.buzz(60)
			_set_target(p)
	else:
		var p: WoodPiece = target
		if absf(p.cut_t - cut_pos) > 0.01:
			p.cut_t = cut_pos
			p.cut_done = 0.0
		p.cut_done += work
		p.touch()
		if p.cut_done >= need:
			working = false
			_manual = null
			var at := target_point()
			_set_target(null)
			p.cut_at(cut_pos)
			Game.add_stat("cuts", 1)
			Sfx.at("crujido", at, 0.0, 1.1)
			FX.spawn(get_parent().get_parent(), FX.dust(Color("e2c28f"), 12), at)


func progress() -> float:
	if not has_target() or not can_cut():
		return 0.0
	var need := DB.cut_work(target.species if target is ForestTree else target.data.species, _section()["d"])
	var done: float = target.cut_done if target is ForestTree or absf(target.cut_t - cut_pos) < 0.01 else 0.0
	return clampf(done / need, 0.0, 1.0)


func _update_marker() -> void:
	if not can_cut():
		_marker.visible = false
		return
	_marker.visible = true
	var r: float
	var xf: Transform3D
	if target is ForestTree:
		r = target.data.radius_at(cut_pos)
		if cut_pos < target.data.length * 0.06:
			r *= 1.25
		xf = Transform3D(Basis.IDENTITY, target_point())
	else:
		var p: WoodPiece = target
		var j := p.data.joint_near(cut_pos)
		if j >= 0:
			var b: Dictionary = p.data.branches[j]
			r = b["r0"]
			xf = p.global_transform * p.data.branch_transform(b)
			xf.origin -= xf.basis.y * (b["len"] * 0.5 - p.data.radius_at(b["t"]) * 1.15 - 0.05)
		else:
			r = p.data.radius_at(cut_pos)
			xf = Transform3D(p.global_basis, target_point())
	_marker.global_transform = xf.scaled_local(Vector3(r * 1.05 + 0.012, 0.055 + r * 0.12, r * 1.05 + 0.012))
	_marker_mat.set_shader_parameter("progress", progress())
	_marker_mat.set_shader_parameter("ok", 1.0 if tool_fits() else 0.0)


## ------------------------------------------------------------------ agarre

func can_grab() -> bool:
	return held == null and has_target() and target is WoodPiece and not player.vehicle


func grab() -> void:
	if not can_grab():
		return
	var p: WoodPiece = target
	crane = _crane_near()
	var limit := 100000.0 if crane else 650.0
	if p.mass > limit:
		Game.notify("Demasiado pesado: trocéalo o usa una grúa", "peso", Color("ff8a70"))
		Sfx.ui("error")
		return
	if p.carrier:
		p.carrier.release_piece(p)
	_grab_t = p.axis_t(player.global_position + player.forward())
	held = p
	p.held = true
	p.freeze = false
	p.lod = 0
	p.sleeping = false
	p.can_sleep = false
	p.touch()
	p.add_collision_exception_with(player)
	working = false
	hold_side = p.data.length < 1.3
	Game.add_stat("grabs", 1)
	Sfx.at("coger", p.global_position, -4.0)
	player.refresh_tools()


func _crane_near() -> Vehicle:
	for v: Vehicle in get_tree().get_nodes_in_group("vehicle"):
		if v.def.has("crane") and v.global_position.distance_to(player.global_position) < 13.0:
			return v
	return null


func release() -> void:
	if held == null:
		return
	var p := held
	held = null
	crane = null
	_cable.visible = false
	if is_instance_valid(p):
		p.held = false
		p.can_sleep = true
		p.touch()
		p.linear_velocity = p.linear_velocity.limit_length(3.0)
		p.angular_velocity *= 0.3
		# devuelve la colisión con el jugador cuando ya no se tocan
		var t := get_tree().create_timer(0.6)
		t.timeout.connect(func() -> void:
			if is_instance_valid(p) and p != held:
				p.remove_collision_exception_with(player))
		Sfx.at("soltar", p.global_position, -4.0)
	player.refresh_tools()


## Ni siquiera la grúa ni los brazos ignoran el peso: la fuerza está limitada y
## los troncos pesados se arrastran por un extremo en lugar de levantarse.
func _hold(dt: float) -> void:
	if not is_instance_valid(held) or held.is_queued_for_deletion():
		held = null
		player.refresh_tools()
		return
	var p := held
	var fmax: float = crane.def["crane"] if crane else LIFT_FORCE
	var weight := p.mass * 9.8
	var liftable := weight < fmax * 0.72 and (p.data.length < 5.6 or crane != null)
	var fwd := player.forward()
	var r := p.data.max_diameter() * 0.5
	var dist := HOLD_DIST + (r + 0.35 if hold_side else minf(p.data.length * 0.5, 2.4 if not crane else 4.0) + 0.2)
	var goal := player.global_position + fwd * dist
	var pitch: float = Game.camera.pitch
	goal.y = _support_y(goal, fwd, p) + r + lerpf(0.75, 0.25, clampf(inverse_lerp(0.3, 1.1, pitch), 0.0, 1.0))
	if liftable:
		var err := goal - p.global_position
		var vt := (err * 8.0).limit_length(7.5)
		var f := (vt - p.linear_velocity) * p.mass / dt * 0.30 + Vector3(0, weight, 0)
		p.apply_central_force(f.limit_length(fmax * 1.6))
		# orientación: eje de la pieza a lo largo de la marcha o cruzado
		var axis := p.global_basis.y
		var want := (fwd.rotated(Vector3.UP, PI * 0.5) if hold_side else fwd)
		if p.data.kind == "chips":
			want = Vector3.UP
		elif axis.dot(want) < 0.0:
			want = -want
		var rot := axis.cross(want)
		var ang := axis.angle_to(want)
		var wv := rot.normalized() * minf(ang * 7.0, 5.0) if rot.length() > 0.001 else Vector3.ZERO
		p.angular_velocity = p.angular_velocity.lerp(wv, 0.35)
	else:
		# arrastre por el punto agarrado
		var gp := p.axis_point(_grab_t)
		var err := player.global_position + fwd * 1.25 + Vector3(0, 0.85, 0) - gp
		var vt := (err * 6.0).limit_length(5.0)
		var pv := p.linear_velocity + p.angular_velocity.cross(gp - p.global_position)
		var f := (vt - pv) * p.mass * 9.0 + Vector3(0, weight * 0.55, 0)
		p.apply_force(f.limit_length(fmax * 1.5), gp - p.global_position)
		if err.length() > 2.6:
			release()
			return
	if p.global_position.distance_to(player.global_position) > 5.5 + p.data.length * 0.5:
		release()
		return
	if crane:
		var a: Vector3 = crane.crane_tip(p.global_position)
		var b := p.global_position + Vector3(0, r, 0)
		_cable.visible = true
		var y := (a - b).normalized()
		var x := y.cross(Vector3.RIGHT if absf(y.x) < 0.9 else Vector3.FORWARD).normalized()
		_cable.global_transform = Transform3D(Basis(x, y * a.distance_to(b), x.cross(y)), (a + b) * 0.5)
		if crane.global_position.distance_to(player.global_position) > 16.0:
			Game.notify("Fuera del alcance de la grúa", "grua", Color("ffd27a"))
			release()


## Altura de lo que hay debajo del objetivo: así la pieza se eleva sola sobre la caja del camión.
func _support_y(goal: Vector3, fwd: Vector3, p: WoodPiece) -> float:
	var space := get_world_3d().direct_space_state
	var top := GeoMap.height(goal.x, goal.z)
	var half := 0.0 if hold_side else minf(p.data.length * 0.5, 2.5)
	for k: float in [-0.85, 0.0, 0.85]:
		var c := goal + fwd * half * k
		var q := PhysicsRayQueryParameters3D.create(Vector3(c.x, player.global_position.y + 4.2, c.z), Vector3(c.x, player.global_position.y - 2.0, c.z),
			WoodPiece.L_WORLD | WoodPiece.L_VEHICLE | WoodPiece.L_WOOD)
		q.exclude = [p.get_rid(), player.get_rid()]
		var h := space.intersect_ray(q)
		if h:
			top = maxf(top, h["position"].y)
	return minf(top, player.global_position.y + 2.9)


func rotate_held() -> void:
	hold_side = not hold_side
	Sfx.ui("clic", -10.0)
