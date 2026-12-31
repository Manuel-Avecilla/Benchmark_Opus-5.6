class_name Hands
extends Node3D
## Selección de objetivos, corte (hacha y motosierra) y manipulación de objetos.
##
## Hay dos formas de mover algo. Con el dedo encima, la pieza va adonde se señala (suelo, caja,
## pila o aire) y se suelta al levantarlo. Con el botón de coger se lleva en brazos: conserva la
## posición relativa al jugador y se puede recolocar arrastrándola o tocando dónde dejarla.

signal target_changed

const REACH := 2.7
const HIT := 0.55                 ## fracción del ciclo del hacha en la que impacta
const GRAB_REACH := 3.6           ## hasta dónde se alcanza un objeto tocándolo
const ARM := 4.6                  ## hasta dónde se puede llevar con el dedo
const ARM_CRANE := 10.0
const LIFT_FORCE := 1050.0        ## N que puede ejercer el jugador
const HOLD_DIST := 1.2
const SELECT_DIST := 60.0
const PICK := WoodPiece.L_WOOD | WoodPiece.L_WORLD | WoodPiece.L_BELT | WoodPiece.L_TOOL | WoodPiece.L_VEHICLE

var player: Player
var target: Object = null          ## WoodPiece, ToolItem o ForestTree al alcance
var selected: Object = null        ## lo último que se tocó, esté cerca o lejos
var cut_pos := 0.0                 ## m desde la base (pieza) o altura (árbol)
var working := false
var trimming: WoodPiece = null     ## tronco al que se le están quitando todas las ramas
var held: RigidBody3D = null       ## WoodPiece o ToolItem
var dragging := false              ## el dedo está guiando la pieza
var crane: Vehicle = null
var _grab_t := 0.0                 ## punto agarrado, en m desde la base
var _finger := Vector2.ZERO
var _by_finger := false            ## se cogió arrastrando: al levantar el dedo se suelta
var _off := Vector3.ZERO           ## del punto señalado al punto agarrado
var _yaw := 0.0                    ## rumbo del eje de la pieza
var _pitch := 0.0                  ## 0 tumbada · PI/2 de pie
var _own_yaw := false              ## el jugador ha elegido el giro: no se realinea sola
var _r := HOLD_DIST                ## posición en brazos: distancia y ángulo respecto a la marcha
var _ang := 0.0
var _air := 0.0                    ## altura extra elegida con el dedo
var _facing := 0.0
var _place := Vector3.INF          ## destino fijado tocando el suelo mientras se lleva algo
var _place_t := 0.0
var _goal := Vector3.ZERO
var _fit_axis := Vector3.FORWARD
var _far_t := 0.0
var _snag := 0.0                   ## m extra de altura para librar un obstáculo
var _foot: MeshInstance3D
var _foot_mat: ShaderMaterial
var _hl_sel: StandardMaterial3D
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
var _trim_t := 0.0


func _ready() -> void:
	top_level = true
	_hl = StandardMaterial3D.new()
	_hl.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_hl.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_hl.albedo_color = Color(1, 0.95, 0.7, 0.16)
	_hl_sel = _hl.duplicate()
	_hl_sel.albedo_color = Color(1, 0.78, 0.25, 0.34)
	_foot = MeshInstance3D.new()
	_foot.mesh = PlaneMesh.new()
	(_foot.mesh as PlaneMesh).size = Vector2.ONE
	_foot_mat = ShaderMaterial.new()
	_foot_mat.shader = load("res://src/player/footprint.gdshader")
	_foot.material_override = _foot_mat
	_foot.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_foot.visible = false
	add_child(_foot)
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
	return target.global_position + (Vector3(0, cut_pos, 0) if target is ForestTree else Vector3.ZERO)


func speed_factor() -> float:
	if held:
		if crane:
			return 0.8
		return clampf(1.12 - held.mass / 260.0, 0.28, 1.0)
	return 0.25 if working else 1.0


## Momento del ciclo del hacha (0..1); el golpe cae en HIT.
func swing_phase() -> float:
	return _swing


## Lo que está de pie se tala con un tajo lateral; lo tumbado, de arriba abajo.
func side_cut() -> bool:
	return target is ForestTree or (target is WoodPiece and absf(target.grab_axis().y) > 0.7)


## ------------------------------------------------------------------ selección

func _physics_process(dt: float) -> void:
	_warn = maxf(0.0, _warn - dt)
	if selected != null and not _alive(selected):
		selected = null
	if player.vehicle:
		trimming = null
		_set_target(null)
		select(null)
		_marker.visible = false
		_foot.visible = false
		return
	if held:
		_hold(dt)
		_set_target(null)
	else:
		if trimming:
			_trim(dt)
		_scan -= dt
		if trimming == null and (_scan <= 0.0 or not has_target()):
			_scan = 0.08
			_find_target()
		if has_target():
			_aim()
		if working:
			_work(dt)
			_approach()
		elif trimming == null:
			player.auto_to = Vector3.INF
	_update_marker()
	_update_foot()


func _alive(o: Variant) -> bool:
	return o != null and is_instance_valid(o) and not o.is_queued_for_deletion()


func _find_target() -> void:
	var pp := player.global_position + Vector3(0, 0.7, 0)
	if selected != null:
		if _node_dist(selected) > SELECT_DIST + 10.0:
			select(null)
		elif _handy(selected) and _selectable(selected) and in_reach(selected):
			_set_target(selected)
			return
	if working and has_target() and _dist_to(target, pp) < REACH + 0.4 and _selectable(target):
		return
	var q := PhysicsShapeQueryParameters3D.new()
	var s := SphereShape3D.new()
	s.radius = REACH
	q.shape = s
	q.transform.origin = pp + player.forward() * 0.6
	q.collision_mask = WoodPiece.L_WOOD | WoodPiece.L_TREE | WoodPiece.L_BELT | WoodPiece.L_TOOL
	var best: Object = null
	var bs := INF
	for h in get_world_3d().direct_space_state.intersect_shape(q, 48):
		var o: Object = h["collider"]
		if o is StaticBody3D:
			if not o.has_meta("tree"):
				continue
			o = o.get_meta("tree")
		if not _handy(o) or not _selectable(o):
			continue
		var c := _closest(o, pp + player.forward() * 0.5)
		var d := c - pp
		var flat := Vector3(d.x, 0, d.z)
		var score := flat.length() + absf(d.y) * 0.35 - 1.1 * player.forward().dot(flat.normalized())
		if o is ForestTree:
			score += 0.25
		elif o is ToolItem:
			score += 0.5
		if o == target:
			score -= 0.3
		if flat.length() < REACH and score < bs:
			bs = score
			best = o
	_set_target(best)


## Cosas que se manejan con las manos (el resto se usa con el botón de acción).
func _handy(o: Object) -> bool:
	return o is WoodPiece or o is ForestTree or o is ToolItem


func _selectable(o: Object) -> bool:
	if o is ForestTree:
		return o.can_cut()
	return true


func _closest(o: Object, p: Vector3) -> Vector3:
	if o is WoodPiece or o is ToolItem:
		return o.axis_point(o.axis_t(p))
	return o.global_position + Vector3(0, 0.7, 0)


func _dist_to(o: Object, p: Vector3) -> float:
	var d := _closest(o, p) - p
	var r: float = o.data.r0 if o is ForestTree else o.grab_radius()
	return maxf(0.0, Vector2(d.x, d.z).length() - r)


func _node_dist(o: Object) -> float:
	var n: Node3D = o
	var p: Vector3 = n.interact_pos() if n.has_method("interact_pos") else n.global_position
	return Vector2(p.x - player.global_position.x, p.z - player.global_position.z).length()


## ¿Se puede actuar ya sobre este objeto, o hay que acercarse?
func in_reach(o: Object) -> bool:
	if not _alive(o):
		return false
	if _handy(o):
		var far := GRAB_REACH
		if o is WoodPiece and _crane_near():
			far = ARM_CRANE - 1.0
		return _dist_to(o, player.global_position + Vector3(0, 0.7, 0)) < far
	return _node_dist(o) < (float(o.interact_range()) if o.has_method("interact_range") else 3.0) + 0.4


func can_hold(o: Object) -> bool:
	return o is WoodPiece or o is ToolItem


func _set_target(o: Object) -> void:
	if o == target and (o == null or is_instance_valid(target)):
		return
	var old: Object = target if target != null and is_instance_valid(target) else null
	target = o
	_paint(old)
	_paint(o)
	target_changed.emit()


func select(o: Object) -> void:
	if o == selected:
		return
	var old: Object = selected if selected != null and is_instance_valid(selected) else null
	selected = o
	_manual_t = -1.0
	_paint(old)
	_paint(o)


## Deja de apuntar a un objeto que pasa a manejar otro.
func forget(o: Object) -> void:
	if target == o:
		_set_target(null)
	_scan = 0.0


func _paint(o: Object) -> void:
	if o != null and is_instance_valid(o) and o.has_method("set_highlight"):
		o.set_highlight(_hl_sel if o == selected else (_hl if o == target else null))


## ------------------------------------------------------------------ dedo

func _ray(screen: Vector2, mask: int, exclude: Array[RID] = []) -> Dictionary:
	var cam: Camera3D = Game.camera.cam
	var from := cam.project_ray_origin(screen)
	var q := PhysicsRayQueryParameters3D.create(from, from + cam.project_ray_normal(screen) * SELECT_DIST * 1.3, mask)
	q.exclude = exclude
	return get_world_3d().direct_space_state.intersect_ray(q)


## De un cuerpo físico al objeto de juego al que pertenece.
func _owner_of(c: Object) -> Object:
	if c is WoodPiece or c is ToolItem or c is Vehicle:
		return c
	if c is StaticBody3D and c.has_meta("tree"):
		return c.get_meta("tree") if _selectable(c.get_meta("tree")) else null
	var n: Node = c
	while n != null and n != Game.world:
		if n.is_in_group("interact"):
			return n if not n.interact_info().is_empty() else null
		n = n.get_parent()
	return null


## Objeto bajo el dedo. Un dedo tapa bastante pantalla: si el centro no acierta se prueba
## alrededor, y los árboles también responden al tocar la copa.
func pick(screen: Vector2) -> Dictionary:
	var k: float = Game.hud.root.size.y / 720.0
	for ring: Array in [[0.0, 1], [16.0, 6], [34.0, 10]]:
		var best := {}
		var bd := INF
		for i: int in ring[1]:
			var s: Vector2 = screen + Vector2.from_angle(TAU * i / ring[1] + 0.3) * ring[0] * k
			var h := _ray(s, PICK, [player.get_rid()])
			if h.is_empty():
				continue
			var o := _owner_of(h["collider"])
			if o is Vehicle:
				# la carga asoma tras el costado de la caja: si el dedo cae sobre ella, es lo que se quiere
				var w := _ray(s, WoodPiece.L_WOOD)
				if w and w["position"].distance_to(h["position"]) < 1.6 and o.carries(w["position"]):
					h = w
					o = w["collider"]
			if o == null:
				continue
			# en los anillos gana lo que se maneja con las manos frente al mobiliario
			var d: float = h["position"].distance_to(player.global_position) + (0.0 if _handy(o) else 6.0)
			if d < bd:
				bd = d
				best = {"o": o, "p": h["position"]}
		if not best.is_empty():
			return best
	return _pick_crown(screen)


func _pick_crown(screen: Vector2) -> Dictionary:
	var cam: Camera3D = Game.camera.cam
	var a := cam.project_ray_origin(screen)
	var b := a + cam.project_ray_normal(screen) * SELECT_DIST
	var wall := _ray(screen, WoodPiece.L_WORLD | WoodPiece.L_VEHICLE)
	var limit: float = a.distance_to(wall["position"]) if wall else INF
	var best := {}
	for t: ForestTree in Game.world.trees:
		if not t.can_cut() or t.global_position.distance_squared_to(player.global_position) > SELECT_DIST * SELECT_DIST:
			continue
		var foot := t.global_position
		var c := Geometry3D.get_closest_points_between_segments(a, b, foot + Vector3(0, t.data.length * 0.3, 0), foot + Vector3(0, t.data.length, 0))
		var d := a.distance_to(c[0])
		if c[0].distance_to(c[1]) < t.data.length * 0.15 and d < limit:
			limit = d
			best = {"o": t, "p": foot + Vector3(0, 0.55, 0)}
	return best


## Toque corto. Devuelve true si ha servido para algo.
func tap(screen: Vector2) -> bool:
	if held:
		return _place_at(screen)
	var h := pick(screen)
	if h.is_empty():
		select(null)
		return false
	var o: Object = h["o"]
	var again := o == selected
	select(o)
	if o is WoodPiece or o is ForestTree:
		_manual_t = o.axis_t(h["p"]) if o is WoodPiece else h["p"].y - o.global_position.y
		_manual_from = player.global_position
		_scan = 0.0
	elif again:
		# segundo toque: usar (equipar, subir, abrir la tienda…)
		if in_reach(o):
			o.interact()
			return true
		Game.notify("Acércate más", "mano", Color("ffd27a"))
	Sfx.ui("clic", -14.0)
	return true


## 2: arrastrar ya mueve el objeto · 1: hace falta mantener pulsado · 0: no hay nada que coger
func drag_kind(screen: Vector2) -> int:
	if held:
		var h := _ray(screen, PICK, [player.get_rid()])
		if h and h["collider"] == held:
			return 2
		var cam: Camera3D = Game.camera.cam
		return 2 if cam.unproject_position(held.global_position).distance_to(screen) < 90.0 * Game.hud.root.size.y / 720.0 else 0
	var q := pick(screen)
	if q.is_empty() or not can_hold(q["o"]) or not in_reach(q["o"]):
		return 0
	return 2 if q["o"] == selected else 1


func begin_drag(screen: Vector2) -> bool:
	_finger = screen
	_place = Vector3.INF
	if held:
		_off = Vector3.ZERO
		_by_finger = false
	else:
		var q := pick(screen)
		if q.is_empty() or not can_hold(q["o"]) or not in_reach(q["o"]) or player.vehicle:
			return false
		select(q["o"])
		if not grab(q["o"]):
			return false
		_grab_t = held.axis_t(q["p"])
		_by_finger = true
		_own_yaw = true
	dragging = true
	# lo que se toca queda bajo el dedo, sin saltos al empezar
	var a: Vector3 = held.axis_point(_grab_t)
	var g: Vector3 = _pointed()["p"]
	_off = Vector3(a.x - g.x, 0, a.z - g.z).limit_length(1.4)
	return true


func drag_to(screen: Vector2) -> void:
	_finger = screen


func end_drag() -> void:
	if not dragging:
		return
	dragging = false
	if held == null:
		return
	if _by_finger:
		release()
	else:
		_keep_here()


## Pasa la posición actual a coordenadas relativas al jugador.
func _keep_here() -> void:
	var d := _goal - player.global_position
	_r = clampf(Vector2(d.x, d.z).length(), 0.6, arm() + held.grab_length() * 0.5)
	_ang = wrapf(atan2(-d.x, -d.z) - player.facing, -PI, PI)
	_facing = player.facing
	_own_yaw = true


## Llevando algo en brazos, tocar un sitio lo deja allí.
func _place_at(screen: Vector2) -> bool:
	_finger = screen
	_off = Vector3.ZERO
	var g := _pointed()
	if not g["near"]:
		Game.notify("Acércate más para dejarlo ahí", "mano", Color("ffd27a"))
		return false
	_place = g["p"]
	_place_t = 0.0
	_grab_t = held.grab_length() * 0.5
	Sfx.ui("clic", -14.0)
	return true


func arm() -> float:
	return ARM_CRANE if crane else ARM


## Punto del mundo señalado por el dedo, limitado a lo que alcanzan los brazos. Más allá del
## alcance la pieza se eleva siguiendo el dedo: así se elige también la altura.
func _pointed() -> Dictionary:
	var cam: Camera3D = Game.camera.cam
	var from := cam.project_ray_origin(_finger)
	var dir := cam.project_ray_normal(_finger)
	var ex: Array[RID] = [player.get_rid(), held.get_rid()]
	var h := _ray(_finger, PICK, ex)
	var pp := player.global_position
	var far := arm()
	var pt: Vector3 = h["position"] if h else from + dir * SELECT_DIST
	if h:
		var into := _bed_under(h)
		if into.is_finite():
			pt = into
			h["normal"] = Vector3.UP
	var flat := Vector2(pt.x - pp.x, pt.z - pp.z)
	if h and flat.length() <= far + 0.8 and absf(pt.y - pp.y) < 4.5:
		var air := 0.0
		if h["normal"].y < 0.4:                       # un lateral: junto a él y a la altura del dedo
			pt += h["normal"] * (held.grab_radius() + 0.05)
			air = maxf(0.0, pt.y - pp.y)
		if flat.length() > far:
			pt = Vector3(pp.x, pt.y, pp.z) + Vector3(flat.x, 0, flat.y).normalized() * far
		return {"p": pt, "near": true, "air": air, "top": pt.y}
	# el rayo sale del cilindro de alcance: se toma el punto de salida
	var o2 := Vector2(from.x - pp.x, from.z - pp.z)
	var d2 := Vector2(dir.x, dir.z)
	var a := d2.length_squared()
	var t := 0.0
	if a > 1e-5:
		var b := o2.dot(d2)
		var disc := b * b - a * (o2.length_squared() - far * far)
		t = (-b + sqrt(disc)) / a if disc > 0.0 else -b / a
	var e := from + dir * maxf(t, 0.0)
	var ef := Vector2(e.x - pp.x, e.z - pp.z).limit_length(far)
	return {"p": Vector3(pp.x + ef.x, pp.y, pp.z + ef.y), "near": false, "air": clampf(e.y - pp.y, 0.0, 3.0), "top": e.y}


func _aim() -> void:
	if trimming:
		return
	var manual := selected == target and _manual_t >= 0.0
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
	if not target is WoodPiece or not target.data.is_round():
		return
	var p: WoodPiece = target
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
		_apply(float(td["power"]) * dt if trimming == null else INF if _swing > 0.08 else 0.0)
		_swing += dt
		if _swing > 0.09 and has_target():
			_swing = 0.0
			_chips(3)
			Game.camera.shake(0.08)
	else:
		_swing += dt / float(td["rate"]) * (1.0 if trimming == null else 1.6)
		if _swing > HIT and not _hit_done:
			_hit_done = true
			_chips(9)
			Sfx.at("hacha", target_point(), 0.0, 1.05)
			Game.camera.shake(0.22)
			Game.buzz(18)
			_apply(float(td["power"]) if trimming == null else INF)
		if _swing >= 1.0:
			_swing = 0.0
			_hit_done = false


## Mientras se corta, el muñeco da los pasos que falten para que la herramienta llegue de verdad.
func _approach() -> void:
	if not working or not has_target():
		return
	var c := target_point()
	var d := (player.global_position - c) * Vector3(1, 0, 1)
	var want := cut_radius() + (1.02 if player.tool_def()["type"] == "saw" else 0.42 + float(player.tool_def().get("len", 0.8)))
	player.auto_to = c + d.normalized() * want if d.length() > want + 0.12 else Vector3.INF


func cut_radius() -> float:
	return float(_section()["d"]) * 0.5


## ------------------------------------------------------------------ desramado

## Tronco con ramas más a mano: el elegido o, si no, el más cercano.
func trim_candidate() -> WoodPiece:
	if held or player.tool_id() == "" or player.vehicle:
		return null
	for o: Variant in [selected if _alive(selected) else null, target if _alive(target) else null]:
		if o is WoodPiece and _has_branches(o) and in_reach(o):
			return o
	var best: WoodPiece = null
	var bd := 3.2
	for p: WoodPiece in Game.wood.pieces:
		if _has_branches(p):
			var d := _dist_to(p, player.global_position + Vector3(0, 0.7, 0))
			if d < bd:
				bd = d
				best = p
	return best


func _has_branches(p: WoodPiece) -> bool:
	return not p.data.branches.is_empty() and p.carrier == null


## Quita todas las ramas de un tronco, una por golpe, sin tener que apuntar. Otra pulsación lo detiene.
func toggle_trim() -> void:
	if trimming:
		stop_trim()
		return
	var p := trim_candidate()
	if p == null:
		return
	set_working(false)
	select(null)
	trimming = p
	_trim_t = 0.0


func stop_trim() -> void:
	trimming = null
	player.auto_to = Vector3.INF
	set_working(false)


func _trim(dt: float) -> void:
	if not _alive(trimming) or not _has_branches(trimming) or player.tool_id() == "" or player.steering > 0.35:
		stop_trim()
		return
	if working:
		return
	var pp := player.global_position
	var best := -1
	var bd := INF
	for i in trimming.data.branches.size():
		var d: float = trimming.axis_point(trimming.data.branches[i]["t"]).distance_to(pp)
		if d < bd:
			bd = d
			best = i
	_set_target(trimming)
	cut_pos = trimming.data.branches[best]["t"]
	_trim_t += dt
	var at := target_point()
	var ax := trimming.grab_axis()
	var out := Vector3(-ax.z, 0, ax.x).normalized()
	if out.dot(pp - at) < 0.0:
		out = -out
	player.auto_to = at + out * 1.25
	# se coloca junto a la rama; si algo le cierra el paso, corta desde donde esté
	if Vector2(at.x - pp.x, at.z - pp.z).length() < 1.55 or _trim_t > 1.6:
		player.auto_to = Vector3.INF
		_trim_t = 0.0
		set_working(true)
		if not working:
			stop_trim()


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
			select(null)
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
			select(null)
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
	return held == null and has_target() and can_hold(target) and not player.vehicle


func grab(o: Object = null) -> bool:
	if o == null:
		if not can_grab():
			return false
		o = target
	var p: RigidBody3D = o
	crane = _crane_near() if p is WoodPiece else null
	if p.mass > (100000.0 if crane else 650.0):
		crane = null
		Game.notify("Demasiado pesado: trocéalo o usa una grúa", "peso", Color("ff8a70"))
		Sfx.ui("error")
		return false
	if p.carrier:
		p.carrier.release_piece(p)
	set_working(false)
	_set_target(null)
	_grab_t = p.axis_t(player.global_position + player.forward())
	held = p
	p.held = true
	p.freeze = false
	p.sleeping = false
	p.can_sleep = false
	p.continuous_cd = true          # a mano se mueve rápido: que no atraviese nada
	p.touch()
	p.add_collision_exception_with(player)
	if p is WoodPiece:
		p.lod = 0
		Game.wood.wake_near(p.global_position, p.grab_length() * 0.5 + 0.8)
	dragging = false
	_by_finger = false
	_place = Vector3.INF
	_air = 0.0
	_ang = 0.0
	_far_t = 0.0
	_snag = 0.0
	_facing = player.facing
	# conserva la postura que tenía; en brazos, lo largo se alinea con la marcha
	var ax: Vector3 = p.grab_axis()
	_pitch = PI * 0.5 if absf(ax.y) > 0.8 and p is WoodPiece and p.data.kind != "chips" else 0.0
	_yaw = atan2(-ax.x, -ax.z) if Vector2(ax.x, ax.z).length() > 0.2 else player.facing
	_own_yaw = false
	var side: bool = p.grab_length() < 1.3
	if side:
		_yaw = player.facing + PI * 0.5
	_r = HOLD_DIST + (p.grab_radius() + 0.35 if side else minf(p.grab_length() * 0.5, 2.4 if not crane else 4.0) + 0.2)
	Game.add_stat("grabs", 1)
	Sfx.at("coger", p.global_position, -4.0)
	player.refresh_tools()
	return true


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
	dragging = false
	_place = Vector3.INF
	_cable.visible = false
	if is_instance_valid(p):
		p.held = false
		p.can_sleep = true
		p.touch()
		p.linear_velocity = p.linear_velocity.limit_length(2.5)
		p.angular_velocity *= 0.3
		select(p)                   # sigue a mano para volver a moverla
		# devuelve la colisión con el jugador cuando ya no se tocan
		var t := get_tree().create_timer(0.6)
		t.timeout.connect(func() -> void:
			if is_instance_valid(p) and p != held:
				p.continuous_cd = false
				p.remove_collision_exception_with(player))
		Sfx.at("soltar", p.global_position, -4.0)
	player.refresh_tools()


## Ni siquiera la grúa ni los brazos ignoran el peso: la fuerza está limitada y
## los troncos pesados se arrastran por un extremo en lugar de levantarse.
func _hold(dt: float) -> void:
	if not _alive(held):
		held = null
		dragging = false
		player.refresh_tools()
		return
	var p := held
	var half: float = p.grab_length() * 0.5
	var rad: float = p.grab_radius()
	var fmax: float = crane.def["crane"] if crane else LIFT_FORCE
	var weight := p.mass * 9.8
	var liftable: bool = weight < fmax * 0.72 and (half < 2.8 or crane != null)
	var pp := player.global_position
	# en brazos la pieza gira con el jugador; con el dedo, el giro es del mundo
	var turn := wrapf(player.facing - _facing, -PI, PI)
	_facing = player.facing
	if not dragging and not _place.is_finite():
		_yaw += turn
		if not _own_yaw and half >= 0.65:
			var fw := player.facing if absf(wrapf(_yaw - player.facing, -PI, PI)) < PI * 0.5 else player.facing + PI
			_yaw = lerp_angle(_yaw, fw, 1.0 - exp(-dt * 6.0))
	var want := Vector3(-sin(_yaw), 0, -cos(_yaw)) * cos(_pitch) + Vector3.UP * sin(_pitch)
	if p is WoodPiece and p.data.kind == "chips":
		want = Vector3.UP
	var gap := 0.14
	var top := INF                 # altura señalada: evita apoyarse en lo que hay por encima
	var grab_goal: Vector3
	if dragging:
		var g := _pointed()
		grab_goal = g["p"] + _off
		_air = g["air"]
		top = g["top"]
		_goal = grab_goal - want * Vector3(1, 0, 1) * (_grab_t - half)
	elif _place.is_finite():
		grab_goal = _place
		_goal = _place
		_air = 0.0
		top = _place.y
		gap = 0.05
	else:
		_goal = pp + Vector3(-sin(player.facing + _ang), 0, -cos(player.facing + _ang)) * _r
		grab_goal = pp + player.forward() * 1.25
		gap = lerpf(0.75, 0.25, clampf(inverse_lerp(0.3, 1.1, Game.camera.pitch), 0.0, 1.0)) if _air <= 0.0 else 0.2
	var rim := _fit_bed(p, want)
	want = _fit_axis
	var ground := maxf(_support_y(_goal, want, p, top), rim)
	var lift_h := rad * cos(_pitch) + half * sin(_pitch)
	# el camino hasta allí también cuenta: pasa por encima de un costado en vez de chocar con él
	var way := _goal - p.global_position
	way.y = 0.0
	if way.length() > 0.45:
		for k: float in [0.0, 0.5]:
			ground = maxf(ground, _support_y(p.global_position + way * k, p.grab_axis(), p, INF))
	# si se engancha con algo, sube para librarlo
	_snag = clampf(_snag + (dt * 2.0 if liftable and way.length() > 1.0 and p.linear_velocity.length() < 0.6 else -dt), 0.0, 1.4)
	_goal.y = maxf(ground + lift_h + gap, pp.y + _air) + _snag
	if liftable:
		var err := _goal - p.global_position
		# lo ligero responde al momento y lo pesado con más inercia
		var agile := clampf(1.15 - p.mass / 160.0, 0.55, 1.0) if not crane else 0.7
		var vt := (err * 9.0 * agile).limit_length(8.0 * agile)
		# primero sube y luego avanza
		var rise := clampf(1.25 - err.y / 0.45, 0.12, 1.0)
		vt = Vector3(vt.x * rise, vt.y, vt.z * rise)
		vt += player.velocity * Vector3(1, 0, 1) * (0.5 if err.length() < 1.5 else 0.0)
		var f := (vt - p.linear_velocity) * p.mass / dt * 0.30 + Vector3(0, weight, 0)
		p.apply_central_force(f.limit_length(fmax * 1.6))
		var axis: Vector3 = p.grab_axis()
		var rot := axis.cross(want)
		var ang := axis.angle_to(want)
		var wv := rot.normalized() * minf(ang * 8.0, 6.0 * agile) if rot.length() > 0.001 else (p.global_basis.x * 2.0 if ang > 1.0 else Vector3.ZERO)
		p.angular_velocity = p.angular_velocity.lerp(wv, 0.35 * agile)
		_far_t = _far_t + dt if err.length() > 3.2 else 0.0
	else:
		# arrastre por el punto agarrado
		var gp: Vector3 = p.axis_point(_grab_t)
		var d := grab_goal - pp
		d = Vector3(d.x, 0, d.z).limit_length(3.2)
		var err := pp + d + Vector3(0, 0.85, 0) - gp
		var vt := (err * 6.0).limit_length(5.0)
		var pv := p.linear_velocity + p.angular_velocity.cross(gp - p.global_position)
		var f := (vt - pv) * p.mass * 9.0 + Vector3(0, weight * 0.55, 0)
		p.apply_force(f.limit_length(fmax * 1.5), gp - p.global_position)
		_far_t = _far_t + dt if err.length() > 2.6 and not dragging else 0.0
	if _far_t > 2.0 or _dist_to(p, pp + Vector3(0, 0.7, 0)) > arm() + 1.6:
		Game.notify("Se te ha escapado", "mano", Color("ffd27a"))
		release()
		return
	if _place.is_finite():
		_place_t += dt
		var e := _goal - p.global_position
		if (e.length() < 0.10 and p.linear_velocity.length() < 0.5) or _place_t > (1.6 if liftable else 2.5):
			release()
			return
	if crane:
		var a: Vector3 = crane.crane_tip(p.global_position)
		var b := p.global_position + Vector3(0, rad, 0)
		_cable.visible = true
		var y := (a - b).normalized()
		var x := y.cross(Vector3.RIGHT if absf(y.x) < 0.9 else Vector3.FORWARD).normalized()
		_cable.global_transform = Transform3D(Basis(x, y * a.distance_to(b), x.cross(y)), (a + b) * 0.5)
		if crane.global_position.distance_to(player.global_position) > 16.0:
			Game.notify("Fuera del alcance de la grúa", "grua", Color("ffd27a"))
			release()


## Señalar una caja de carga, aunque sea su costado, significa «ahí dentro». INF si no es una caja.
func _bed_under(h: Dictionary) -> Vector3:
	for v: Vehicle in get_tree().get_nodes_in_group("vehicle"):
		if h["collider"] != v and not (h["collider"] is WoodPiece and v.carries(h["position"])):
			continue
		var b: Array = v.def["inner"]
		var l := v.to_local(h["position"])
		if l.z > b[1] - 0.05 and l.z < b[2] + 0.35 and l.y > 0.5:
			return v.global_transform * Vector3(clampf(l.x, -b[0] + 0.1, b[0] - 0.1), maxf(l.y, b[3] - 0.2), clampf(l.z, b[1] + 0.1, b[2] - 0.1))
	return Vector3.INF


## Ayuda a encajar en la caja de un vehículo: alinea la pieza con ella y la separa de las paredes.
## Deja el eje en _fit_axis y devuelve la altura del borde si aún hay que pasarlo por encima.
func _fit_bed(p: RigidBody3D, want: Vector3) -> float:
	_fit_axis = want
	var rim := -INF
	var half: float = p.grab_length() * 0.5
	for v: Vehicle in get_tree().get_nodes_in_group("vehicle"):
		var b: Array = v.def["inner"]
		if v.global_position.distance_to(_goal) > float(v.def["len"]) + 2.0:
			continue
		var g := v.to_local(Vector3(_goal.x, v.global_position.y, _goal.z))
		var c := v.to_local(p.global_position)
		var goes_in: bool = absf(g.x) < b[0] + 0.12 and g.z > b[1] - 0.12 and g.z < b[2] + 0.12
		var is_in: bool = absf(c.x) < b[0] + 0.3 and c.z > b[1] - 0.3 and c.z < b[2] + 0.3 and c.y > 0.4
		if goes_in and absf(want.y) < 0.3:
			var l := v.global_basis.inverse() * want
			var rad: float = p.grab_radius() + 0.03
			var across: bool = absf(l.x) > absf(l.z) and half < b[0]
			if across or half * 2.0 < b[2] - b[1]:
				_fit_axis = v.global_basis * (Vector3(signf(l.x), 0, 0) if across else Vector3(0, 0, -1.0 if l.z < 0.0 else 1.0))
				var hx: float = maxf(0.0, b[0] - (half if across else rad))
				var hz: float = maxf(0.0, (b[2] - b[1]) * 0.5 - (rad if across else half) - 0.02)
				var mid: float = (b[1] + b[2]) * 0.5
				var to := v.global_transform * Vector3(clampf(g.x, -hx, hx), g.y, clampf(g.z, mid - hz, mid + hz))
				_goal.x = to.x
				_goal.z = to.z
		var way := Vector2(_goal.x - p.global_position.x, _goal.z - p.global_position.z).length()
		if (goes_in and way > 0.25) or (is_in and not goes_in):
			rim = maxf(rim, (v.global_transform * Vector3(0, b[3], 0)).y)
	return rim


## Altura de lo que hay debajo de la pieza a lo largo de su eje: así se eleva sola sobre la caja
## del camión o una pila. No cuenta lo que quede por encima del techo o del punto señalado.
func _support_y(goal: Vector3, axis: Vector3, p: RigidBody3D, pointed: float) -> float:
	var space := get_world_3d().direct_space_state
	var py := player.global_position.y
	var from := py + 4.2
	var ex: Array[RID] = [p.get_rid(), player.get_rid()]
	if is_finite(pointed) and pointed < from - 1.0:
		from = maxf(pointed + 0.9, py + 0.5)
	else:
		var up := PhysicsRayQueryParameters3D.create(player.global_position + Vector3(0, 1.2, 0), Vector3(player.global_position.x, from, player.global_position.z), WoodPiece.L_WORLD)
		var roof := space.intersect_ray(up)
		if roof:
			from = roof["position"].y - 0.1
	var top := GeoMap.height(goal.x, goal.z)
	var half: Vector3 = axis * Vector3(1, 0, 1) * minf(p.grab_length() * 0.5, 2.6)
	for k: float in [-0.92, -0.46, 0.0, 0.46, 0.92]:
		var c := goal + half * k
		var q := PhysicsRayQueryParameters3D.create(Vector3(c.x, from, c.z), Vector3(c.x, py - 3.0, c.z), PICK)
		q.exclude = ex
		var h := space.intersect_ray(q)
		if h:
			top = maxf(top, h["position"].y)
	return minf(top, py + 2.9)


## Un toque gira 45°; manteniendo pulsado gira de seguido (lo llama la interfaz).
func rotate_held(a := PI * 0.25) -> void:
	_yaw = wrapf(_yaw + a, -PI, PI)
	_own_yaw = true


## Tumbada ↔ inclinada ↔ de pie.
func tilt_held() -> void:
	_pitch = 0.0 if _pitch > 1.4 else _pitch + PI * 0.25
	_own_yaw = true
	Sfx.ui("clic", -10.0)


## Huella en el suelo: dónde caerá lo que se lleva, o qué edificio o vehículo está elegido.
func _update_foot() -> void:
	var xf := Transform3D.IDENTITY
	var hs := Vector2.ZERO
	var col := Color(1, 0.85, 0.4, 0.75)
	if held:
		var ax: Vector3 = held.grab_axis()
		var flat := Vector3(ax.x, 0, ax.z)
		var half: float = held.grab_length() * 0.5
		var rad: float = held.grab_radius()
		hs = Vector2(rad + 0.06, maxf(rad, half * flat.length()) + 0.06)
		var y := _support_y(held.global_position, ax, held, held.global_position.y)
		var fw := flat.normalized() if flat.length() > 0.1 else Vector3.FORWARD
		var n := GeoMap.normal(held.global_position.x, held.global_position.z) if y < GeoMap.height(held.global_position.x, held.global_position.z) + 0.1 else Vector3.UP
		var x := fw.cross(n).normalized()
		xf = Transform3D(Basis(x, n, x.cross(n)), Vector3(held.global_position.x, y + 0.05, held.global_position.z))
		if held.global_position.y - y > half + 1.2:
			col = Color(1, 0.5, 0.35, 0.75)
	elif _alive(selected) and not selected.has_method("set_highlight"):
		var n: Node3D = selected
		var p: Vector3 = n.interact_pos() if n.has_method("interact_pos") else n.global_position
		hs = Vector2(1.0, 1.0)
		xf.origin = GeoMap.ground(p) + Vector3(0, 0.12, 0)
	_foot.visible = hs != Vector2.ZERO
	if _foot.visible:
		_foot.global_transform = xf * Transform3D(Basis.from_scale(Vector3((hs.x + 0.15) * 2.0, 1, (hs.y + 0.15) * 2.0)), Vector3.ZERO)
		_foot_mat.set_shader_parameter("half_size", hs)
		_foot_mat.set_shader_parameter("color", col)
