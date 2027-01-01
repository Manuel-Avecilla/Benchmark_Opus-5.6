class_name HUD
extends CanvasLayer
## Interfaz de juego: joystick, cámara táctil, botones contextuales y paneles.

var root: Control
var mode := "walk"             ## walk | drive | build
var modal: Control = null
var b := {}                    ## botones táctiles por nombre
var goals: Goals
var _joy_finger := -1
var _joy_origin := Vector2.ZERO
var _joy_vec := Vector2.ZERO
var _joy: Control
var _cam_finger := -1
var _cam_moved := 0.0
var _cam_time := 0.0
var _cam_kind := 0             ## qué hay bajo el dedo de la cámara (ver Hands.drag_kind)
var _joy_moved := 0.0
var _joy_time := 0.0
var _joy_kind := 0
var _drag_finger := -1         ## dedo que arrastra un objeto
var _pinch := -1               ## segundo dedo del pellizco, al construir
var _cam_origin := Vector2.ZERO
var _drag_pos := Vector2.ZERO
var _rot_t := -1.0
var _load_t := -1.0            ## s con el botón de cargar pulsado
var _unload_t := -1.0
var _belt_mark: Sprite3D       ## señala la cinta en la que se descargaría
var _touch_pos := {}
var _clock := 0.0
var _bad_trailer: Trailer = null    ## último remolque incompatible del que ya se avisó
var _money: Label
var _money_shown := 0.0
var _tag: PanelContainer
var _tag_icon: TextureRect
var _tag_text: Label
var _tag_sub: Label
var _toasts: VBoxContainer
var _banner: Label
var _top: Control
var _palette: BuildPalette
var _hint: PanelContainer      ## qué se puede hacer ahora en construcción
var _hint_icon: TextureRect
var _hint_text: Label
var _ctx: Node = null
var _debug: Label
var _title: Control
var _ctl := {"gas": false, "brake": false}


func _ready() -> void:
	layer = 5
	process_mode = Node.PROCESS_MODE_ALWAYS
	root = Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.theme = UI.theme()
	add_child(root)
	_joy = JoyView.new()
	_joy.hud = self
	_joy.set_anchors_preset(Control.PRESET_FULL_RECT)
	_joy.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(_joy)
	_build_top()
	_build_buttons()
	_palette = BuildPalette.new()
	_palette.hud = self
	root.add_child(_palette)
	_palette.visible = false
	Game.money_changed.connect(_on_money)
	Game.toast.connect(_on_toast)
	_money_shown = Game.money
	set_mode("walk")
	root.visible = true


func begin() -> void:
	_money_shown = Game.money
	set_mode(mode)
	zone_banner(DB.zones["pinar"]["name"])


func _build_top() -> void:
	_top = Control.new()
	_top.set_anchors_preset(Control.PRESET_FULL_RECT)
	_top.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(_top)
	_money = UI.label("0", 32, Color.WHITE, true)
	var mc := UI.card(UI.DARK, 26, 0)
	mc.add_theme_stylebox_override("panel", _pad(UI.DARK, 26, 18, 6))
	mc.add_child(UI.hbox(10, [UI.icon("monedas", 38, UI.GOLD), _money]))
	mc.position = Vector2(28, 22)
	mc.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_top.add_child(mc)
	goals = Goals.new()
	goals.position = Vector2(28, 84)
	_top.add_child(goals)
	var pb := UI.button("pausa", "", UI.DARK, open_pause, 34)
	pb.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	pb.offset_left = -92
	pb.offset_right = -28
	pb.offset_top = 22
	pb.offset_bottom = 80
	pb.add_to_group("gui_block")
	_top.add_child(pb)
	_toasts = UI.vbox(8)
	_toasts.set_anchors_preset(Control.PRESET_CENTER_TOP)
	_toasts.offset_left = -300
	_toasts.offset_right = 300
	_toasts.offset_top = 96
	_top.add_child(_toasts)
	_banner = UI.label("", 44, Color.WHITE, true)
	_banner.set_anchors_preset(Control.PRESET_CENTER_TOP)
	_banner.offset_left = -400
	_banner.offset_right = 400
	_banner.offset_top = 26
	_banner.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_banner.add_theme_color_override("font_outline_color", Color(0.15, 0.12, 0.1, 0.8))
	_banner.add_theme_constant_override("outline_size", 12)
	_banner.modulate.a = 0.0
	_top.add_child(_banner)
	_tag_icon = UI.icon("tronco", 34, UI.GOLD)
	_tag_text = UI.label("", 21, Color.WHITE, true)
	_tag_sub = UI.label("", 18, Color("ffe2a8"))
	_tag = UI.card(UI.DARK, 20, 0)
	_tag.add_theme_stylebox_override("panel", _pad(UI.DARK, 20, 16, 7))
	_tag.add_child(UI.hbox(10, [_tag_icon, UI.vbox(-4, [_tag_text, _tag_sub])]))
	_tag.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	_tag.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	_tag.offset_right = -520
	_tag.offset_left = -520
	_tag.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_tag.offset_bottom = -22
	_tag.offset_top = -22
	_tag.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_top.add_child(_tag)
	_hint_icon = UI.icon("mano", 30, UI.GOLD)
	_hint_text = UI.label("", 22, Color.WHITE, true)
	_hint = UI.card(UI.DARK, 22, 0)
	_hint.add_theme_stylebox_override("panel", _pad(UI.DARK, 22, 20, 9))
	_hint.add_child(UI.hbox(12, [_hint_icon, _hint_text]))
	_hint.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	_hint.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var hb := UI.vbox(0, [_hint])
	hb.set_anchors_preset(Control.PRESET_TOP_WIDE)
	hb.offset_top = 22
	hb.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_top.add_child(hb)
	_debug = UI.label("", 16, Color.WHITE)
	_debug.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	_debug.offset_top = -112
	_debug.offset_left = 20
	_top.add_child(_debug)


func _pad(c: Color, r: int, h: int, v: int) -> StyleBoxFlat:
	var s := UI.box(c, r, 0)
	s.content_margin_left = h
	s.content_margin_right = h
	s.content_margin_top = v
	s.content_margin_bottom = v
	return s


func _btn(id: String, ic: String, r: float, c: Color, off: Vector2, cb: Callable) -> TouchButton:
	var t := TouchButton.make(ic, r, c, off)
	root.add_child(t)
	b[id] = t
	if cb.is_valid():
		t.pressed.connect(cb)
	return t


func _build_buttons() -> void:
	var h := func() -> Hands: return Game.player.hands
	# a pie
	_btn("use", "hacha", 66, UI.ORANGE, Vector2(-112, -120), func() -> void: h.call().set_working(true)).released.connect(func() -> void: h.call().set_working(false))
	_btn("grab", "agarrar", 52, UI.GREEN, Vector2(-262, -92), toggle_grab)
	_btn("ctx", "mano", 50, UI.BLUE, Vector2(-250, -232), context_action)
	_btn("load", "camion", 46, UI.GOLD.darkened(0.12), Vector2(-384, -334), func() -> void: _load_t = 0.0 if Game.player.loader.load_next() else -1.0).released.connect(func() -> void: _load_t = -1.0)
	_btn("unload", "descargar", 46, UI.BLUE, Vector2(-264, -380), func() -> void: _unload_t = 0.0 if Game.player.loader.unload_next() >= 0 else -1.0).released.connect(func() -> void: _unload_t = -1.0)
	_btn("jump", "salto", 48, UI.BLUE, Vector2(-100, -272), func() -> void: Game.player.jump())
	_btn("trim", "rama", 46, UI.ORANGE, Vector2(-376, -200), func() -> void: h.call().toggle_trim())
	_btn("rot", "girar", 38, UI.DARK, Vector2(-150, -84), func() -> void: _rot_t = 0.0).released.connect(func() -> void:
		if _rot_t >= 0.0 and _rot_t < 0.25 and h.call().is_holding():
			h.call().rotate_held()
			Sfx.ui("clic", -10.0)
		_rot_t = -1.0)
	_btn("tilt", "inclinar", 38, UI.DARK, Vector2(-66, -160), func() -> void: h.call().tilt_held())
	_btn("slot0", "hacha", 34, UI.DARK, Vector2(-470, -56), func() -> void: _slot(0))
	_btn("slot1", "hacha", 34, UI.DARK, Vector2(-384, -56), func() -> void: _slot(1))
	_btn("drop", "soltar", 24, UI.DARK, Vector2(-470, -120), func() -> void: Game.player.drop_tool())
	_btn("build", "martillo", 42, UI.GOLD, Vector2(-70, -400), start_build)
	# conducción
	_btn("gas", "gas", 66, UI.GREEN, Vector2(-112, -130), func() -> void: _ctl["gas"] = true).released.connect(func() -> void: _ctl["gas"] = false)
	_btn("brake", "freno", 54, UI.RED, Vector2(-262, -92), func() -> void: _ctl["brake"] = true).released.connect(func() -> void: _ctl["brake"] = false)
	_btn("exit", "salir", 42, UI.DARK, Vector2(-104, -285), func() -> void:
		if Game.player.vehicle:
			Game.player.vehicle.exit())
	_btn("horn", "claxon", 34, UI.DARK, Vector2(-384, -60), func() -> void: Sfx.at("claxon", Game.player.global_position, 0.0, 1.0 if Game.player.vehicle.id == "camioneta" else 0.72))
	_btn("unstick", "enderezar", 40, UI.ORANGE, Vector2(-216, -356), func() -> void: Game.player.vehicle.unstick())
	_btn("hitch", "enganchar", 40, UI.BLUE, Vector2(-216, -356), func() -> void: Game.player.vehicle.toggle_hitch())
	_btn("park", "aparcar", 40, UI.BLUE, Vector2(-330, -356), park_here)
	_btn("dock", "camion", 40, UI.GOLD.darkened(0.12), Vector2(-444, -356), dock_here)
	# construcción
	var bd := func() -> Builder: return Game.world.builder
	_btn("ok", "ok", 60, UI.GREEN, Vector2(-92, -250), func() -> void: bd.call().confirm())
	_btn("turn", "girar", 44, UI.BLUE, Vector2(-222, -234), func() -> void:
		bd.call().rotate_item()
		Sfx.ui("clic", -10.0))
	_btn("cancel", "cancelar", 38, UI.RED, Vector2(-330, -228), func() -> void:
		bd.call().cancel()
		Sfx.ui("cerrar", -10.0))
	_btn("lvl", "capas", 38, UI.DARK, Vector2(-92, -394), func() -> void:
		bd.call().set_level((bd.call().level + 1) % 4)
		Sfx.ui("clic", -10.0))
	_btn("undo", "atras", 40, UI.DARK, Vector2(-180, -228), func() -> void: bd.call().undo())
	_btn("done", "salir", 42, UI.GREEN, Vector2(-76, -230), stop_build)


func set_mode(m: String) -> void:
	mode = m
	var groups := {"walk": ["use", "grab", "ctx", "load", "unload", "jump", "trim", "rot", "tilt", "slot0", "slot1", "drop", "build"], "drive": ["gas", "brake", "exit", "horn", "hitch", "unstick", "park", "dock", "ctx"], "build": ["done"]}
	for k: String in b:
		b[k].visible = Game.running and k in groups[m]
	_top.visible = Game.running
	_palette.visible = m == "build"
	_hint.visible = m == "build"
	_pinch = -1
	_ctl = {"gas": false, "brake": false}
	_joy_finger = -1
	_joy_vec = Vector2.ZERO
	_stop_drag()
	_load_t = -1.0
	_unload_t = -1.0
	if _belt_mark:
		_belt_mark.visible = false
	if Game.player:
		Game.player.move_input = Vector2.ZERO
		refresh_tools()


## Con un panel abierto o en construcción el personaje no se mueve.
func blocks_player() -> bool:
	return modal != null or mode == "build" or not Game.running


func _slot(i: int) -> void:
	if Game.player.active != i:
		Game.player.switch_tool(i)


func toggle_grab() -> void:
	var h := Game.player.hands as Hands
	if h.is_holding():
		h.release()
	else:
		h.grab()


func refresh_tools() -> void:
	if not b.has("slot0") or Game.player == null:
		return
	for i in 2:
		var id: String = Game.player.tools[i]
		var t: TouchButton = b["slot%d" % i]
		t.update({"icon": DB.tools[id]["icon"] if id != "" else "mano", "tint": Color(DB.tools[id]["color"]).lightened(0.25) if id != "" else Color(1, 1, 1, 0.15),
			"color": Color(0.35, 0.28, 0.22, 0.9) if Game.player.active == i else UI.DARK, "progress": 1.0 if Game.player.active == i and id != "" else 0.0})


## ------------------------------------------------------------------ entrada

func _input(e: InputEvent) -> void:
	if e is InputEventKey and e.pressed and not e.echo:
		_key(e.keycode)
	elif e is InputEventKey and not e.pressed and e.keycode == KEY_SPACE and mode == "walk":
		Game.player.hands.set_working(false)
	if modal or not Game.running:
		return
	if e is InputEventMouseButton and e.pressed and mode == "build":
		if e.button_index in [MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_DOWN] and not _palette.get_global_rect().has_point(e.position):
			_zoom_build(0.92 if e.button_index == MOUSE_BUTTON_WHEEL_UP else 1.09)
	elif e is InputEventMouseButton and e.pressed:
		if e.button_index == MOUSE_BUTTON_WHEEL_UP:
			Game.camera.distance = maxf(4.5, Game.camera.distance - 0.7)
		elif e.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			Game.camera.distance = minf(16.0, Game.camera.distance + 0.7)
	if e is InputEventScreenDrag and _pinch >= 0 and e.index in [_pinch, _cam_finger]:
		var other: Vector2 = _touch_pos[_cam_finger if e.index == _pinch else _pinch]
		_zoom_build(other.distance_to(_touch_pos[e.index]) / maxf(20.0, other.distance_to(e.position)))
		_touch_pos[e.index] = e.position
		return
	if e is InputEventScreenTouch or e is InputEventScreenDrag:
		_touch_pos[e.index] = e.position
	if e is InputEventScreenTouch:
		if e.pressed:
			_touch_down(e.index, e.position)
		else:
			_touch_up(e.index, e.position)
	elif e is InputEventScreenDrag:
		if e.index == _drag_finger:
			_drag_pos = e.position
			if mode == "build":
				Game.world.builder.drag_to(e.position)
			else:
				Game.player.hands.drag_to(e.position)
		elif e.index == _joy_finger:
			_joy_moved += e.relative.length()
			if _joy_kind == 2 and _joy_moved > 10.0 and _start_drag(e.index, e.position):
				return
			_joy_vec = ((e.position - _joy_origin) / 88.0).limit_length(1.0)
			if (e.position - _joy_origin).length() > 118.0:
				_joy_origin = _joy_origin.lerp(e.position, 0.12)
		elif e.index == _cam_finger:
			_cam_moved += e.relative.length()
			if _cam_moved > 10.0:
				if _cam_kind == 2 and _start_drag(e.index, e.position):
					return
				_cam_kind = 0
				Game.camera.rotate_by(e.relative)


func _touch_down(i: int, p: Vector2) -> void:
	for k: String in b:
		if b[k].hit(p):
			if b[k].enabled or k == "ok":
				b[k].press(i)
			return
	for c: Control in get_tree().get_nodes_in_group("gui_block"):
		if c.is_visible_in_tree() and c.get_global_rect().has_point(p):
			return
	if mode == "build":
		# el joystick solo ocupa su dibujo: en el resto de la pantalla se tocan y arrastran estructuras
		if _joy_finger < 0 and p.distance_to(_joy_home()) < 112.0:
			_joy_finger = i
			_joy_origin = _joy_home()
			_joy_vec = ((p - _joy_origin) / 88.0).limit_length(1.0)
			_joy_kind = 0
		elif _cam_finger < 0 and _drag_finger < 0:
			_cam_finger = i
			_cam_origin = p
			_cam_kind = Game.world.builder.drag_kind(p)
			_cam_moved = 0.0
			_cam_time = _clock
		elif _pinch < 0 and _cam_finger >= 0:
			_pinch = i
			_cam_kind = 0
			_cam_moved = 100.0
		return
	if p.x < root.size.x * 0.42 and p.y > root.size.y * 0.25 and _joy_finger < 0:
		_joy_finger = i
		_joy_origin = p
		_joy_vec = Vector2.ZERO
		_joy_moved = 0.0
		_joy_time = _clock
		# sobre el dibujo del joystick siempre se camina; en el resto de la zona también se pueden tocar objetos
		_joy_kind = Game.player.hands.drag_kind(p) if mode == "walk" and p.distance_to(_joy_home()) > 130.0 else 0
	elif _cam_finger < 0:
		_cam_finger = i
		_cam_kind = Game.player.hands.drag_kind(p) if mode == "walk" and _drag_finger < 0 else 0
		_cam_moved = 0.0
		_cam_time = _clock


func _touch_up(i: int, p: Vector2) -> void:
	for k: String in b:
		if b[k].finger == i:
			b[k].release()
	if i == _pinch or (_pinch >= 0 and i == _cam_finger):
		# al levantar uno, el otro sigue girando la vista sin dar un salto ni contar como toque
		_cam_finger = _pinch if i == _cam_finger else _cam_finger
		_pinch = -1
		return
	if i == _drag_finger:
		_drag_finger = -1
		if mode == "build":
			Game.world.builder.end_drag()
			return
		Game.player.hands.end_drag()
		return
	if i == _joy_finger:
		_joy_finger = -1
		_joy_vec = Vector2.ZERO
		if mode == "walk" and _joy_moved < 10.0 and _clock - _joy_time < 0.3 and p.distance_to(_joy_home()) > 130.0:
			Game.player.hands.tap(p)
	if i == _cam_finger:
		_cam_finger = -1
		if _cam_moved < 10.0 and _clock - _cam_time < 0.35:
			if mode == "build":
				Game.world.builder.tap(p)
			elif mode == "walk":
				Game.player.hands.tap(p)


func _joy_home() -> Vector2:
	return Vector2(170, root.size.y - (270 if mode == "build" else 165))


func _zoom_build(k: float) -> void:
	Game.camera.free_dist = clampf(Game.camera.free_dist * k, 7.0, 30.0)


func _start_drag(i: int, p: Vector2) -> bool:
	if mode == "build":
		if not Game.world.builder.begin_drag(_cam_origin):
			return false
		Game.world.builder.drag_to(p)
		_drag_finger = i
		_cam_finger = -1
		return true
	if not Game.player.hands.begin_drag(p):
		return false
	_drag_finger = i
	_drag_pos = p
	if i == _cam_finger:
		_cam_finger = -1
	if i == _joy_finger:
		_joy_finger = -1
		_joy_vec = Vector2.ZERO
	Game.buzz(14)
	return true


func _stop_drag() -> void:
	if _drag_finger >= 0:
		_drag_finger = -1
		if Game.world and Game.world.builder:
			Game.world.builder.end_drag()
		if Game.player:
			Game.player.hands.end_drag()


## Mantener el dedo quieto sobre un objeto lo coge; y llevarlo al borde de la pantalla gira la vista.
func _tick_touch(dt: float) -> void:
	_clock += dt
	var now := _clock
	if _cam_finger >= 0 and _cam_kind > 0 and _cam_moved < 10.0 and now - _cam_time > 0.24:
		if not _start_drag(_cam_finger, _touch_pos.get(_cam_finger, Vector2.ZERO)):
			_cam_kind = 0
	if _joy_finger >= 0 and _joy_kind > 0 and _joy_moved < 10.0 and now - _joy_time > 0.24:
		if not _start_drag(_joy_finger, _touch_pos.get(_joy_finger, Vector2.ZERO)):
			_joy_kind = 0
	if _drag_finger >= 0 and mode != "build":
		if not Game.player.hands.dragging:
			_drag_finger = -1
			return
		var w := root.size.x
		var m := w * 0.09
		var k := clampf((_drag_pos.x - (w - m)) / m, 0.0, 1.0) - clampf((m - _drag_pos.x) / m, 0.0, 1.0)
		if k != 0.0:
			Game.camera.yaw = wrapf(Game.camera.yaw - k * dt * 1.5, -PI, PI)
	if _rot_t >= 0.0:
		_rot_t += dt
		if _rot_t > 0.25 and Game.player.hands.is_holding():
			Game.player.hands.rotate_held(dt * 2.2)


func _key(k: int) -> void:
	if k == KEY_ESCAPE or k == KEY_BACK:
		go_back()
	if modal or not Game.running:
		return
	match [mode, k]:
		["walk", KEY_SPACE]: Game.player.hands.set_working(true)
		["walk", KEY_F]: toggle_grab()
		["walk", KEY_R]: Game.player.hands.rotate_held()
		["walk", KEY_SHIFT]: Game.player.jump()
		["walk", KEY_X]: Game.player.hands.toggle_trim()
		["walk", KEY_C]: Game.player.loader.load_next()
		["walk", KEY_V]: Game.player.loader.unload_next()
		["drive", KEY_H]: park_here()
		["drive", KEY_C]: dock_here()
		["walk", KEY_T]: Game.player.hands.tilt_held()
		["walk", KEY_Q]: Game.player.switch_tool()
		["walk", KEY_G]: Game.player.drop_tool()
		["walk", KEY_B]:
			if Game.world.parcel_at(Game.player.global_position):
				start_build()
		["walk", KEY_E]: context_action()
		["drive", KEY_E]: Game.player.vehicle.exit()
		["drive", KEY_F]: context_action()
		["drive", KEY_R]: Game.player.vehicle.toggle_hitch()
		["build", KEY_SPACE]: Game.world.builder.confirm()
		["build", KEY_R]: Game.world.builder.rotate_item()
		["build", KEY_X]: Game.world.builder.remove_selected()
		["build", KEY_F]: Game.world.builder.begin_move()
		["build", KEY_C]: Game.world.builder.duplicate_selected()
		["build", KEY_Z]: Game.world.builder.undo()
		["build", KEY_B]: stop_build()


func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_GO_BACK_REQUEST:
		go_back()


func go_back() -> void:
	if modal:
		close_modal()
	elif _title:
		get_tree().quit()
	elif mode == "build":
		var bd: Builder = Game.world.builder
		if bd.mode != Builder.Mode.SELECT or not bd.selection.is_empty():
			bd.cancel()
		else:
			stop_build()
	elif Game.running:
		open_pause()


## El vehículo consulta aquí el volante y los pedales en cada tic.
func feed_vehicle(v: Vehicle) -> void:
	var kb := Input.get_vector("izquierda", "derecha", "abajo", "arriba")
	v.steer = clampf(_joy_vec.x + kb.x, -1, 1)
	v.throttle = clampf((1.0 if _ctl["gas"] else 0.0) - (1.0 if _ctl["brake"] else 0.0) + kb.y, -1, 1)


## ------------------------------------------------------------------ contexto

func _nearest_context() -> Node:
	var pp := Game.player.global_position
	var best: Node = null
	var bd := INF
	# lo que se ha tocado manda sobre lo más cercano
	var sel: Object = Game.player.hands.selected
	if mode == "walk" and sel is Node and is_instance_valid(sel) and sel.is_in_group("interact") and Game.player.hands.in_reach(sel) and not sel.interact_info().is_empty():
		return sel
	for n in get_tree().get_nodes_in_group("interact"):
		var p: Vector3 = n.interact_pos() if n.has_method("interact_pos") else n.global_position
		var d := Vector2(p.x - pp.x, p.z - pp.z).length()
		var r: float = n.interact_range() if n.has_method("interact_range") else 3.0
		if d > r or absf(p.y - pp.y) > 4.5:
			continue
		if n is WoodPiece or n.is_queued_for_deletion() or (mode == "drive" and not n is SalePoint):
			continue
		if n is SalePoint:
			d += 3.0       # si hay algo más concreto al lado, tiene prioridad
		elif n is Vehicle:
			d = maxf(0.0, d - n.def["len"] * 0.4) + 0.4
		if d < bd and not n.interact_info().is_empty():
			bd = d
			best = n
	return best


func context_action() -> void:
	if _ctx and is_instance_valid(_ctx):
		_ctx.interact()


func start_build() -> void:
	var p: Parcel = Game.world.parcel_at(Game.player.global_position)
	if p:
		Game.player.hands.release()
		Game.world.builder.start(p)
		set_mode("build")
		_palette.refresh()


func stop_build() -> void:
	Game.world.builder.stop()
	set_mode("walk")


func _process(dt: float) -> void:
	if not Game.running or Game.player == null:
		return
	if absf(_money_shown - Game.money) > 0.5:
		_money_shown = lerpf(_money_shown, Game.money, 1.0 - exp(-dt * 9.0))
		_money.text = Game.fmt(roundi(_money_shown))
	else:
		_money.text = Game.fmt(Game.money)
	_tick_touch(dt)
	Game.player.move_input = _joy_vec if mode != "drive" and modal == null else Vector2.ZERO
	_joy.queue_redraw()
	var h: Hands = Game.player.hands
	if mode != "build":
		_ctx = _nearest_context()
		var info: Dictionary = _ctx.interact_info() if _ctx else {}
		b["ctx"].visible = not info.is_empty()
		if not info.is_empty():
			var t: String = info["text"]
			if info.has("price"):
				t = ("+" if info.get("gain", false) else "") + Game.fmt(info["price"])
			b["ctx"].update({"icon": info["icon"], "text": t, "tint": info.get("tint", Color.WHITE).lightened(0.2), "color": UI.GOLD.darkened(0.12) if info.get("gain", false) else UI.BLUE})
	if mode == "walk":
		_update_loader(dt)
		_update_unloader(dt)
		var td: Dictionary = Game.player.tool_def()
		b["use"].visible = h.can_cut()
		if h.can_cut():
			b["use"].update({"icon": td["icon"], "progress": h.progress(), "color": UI.ORANGE if h.tool_fits() else UI.GREY})
		b["grab"].visible = h.can_grab() or h.is_holding()
		b["grab"].update({"icon": "soltar" if h.is_holding() else "agarrar", "color": UI.RED if h.is_holding() else UI.GREEN})
		b["rot"].visible = h.is_holding()
		b["tilt"].visible = h.is_holding()
		if Engine.get_process_frames() % 6 == 0:
			b["trim"].visible = h.trimming != null or h.trim_candidate() != null
			b["trim"].update({"text": "Parar" if h.trimming else "Ramas", "progress": 1.0 if h.trimming else 0.0})
		b["drop"].visible = Game.player.tool_id() != "" and not h.is_holding()
		b["build"].visible = Game.world.parcel_at(Game.player.global_position) != null
	elif mode == "drive":
		_update_hitch(Game.player.vehicle)
	elif mode == "build":
		_update_build(Game.world.builder)
	_update_tag(h)
	_debug.visible = Game.settings["debug"]
	if _debug.visible and Engine.get_process_frames() % 15 == 0:
		_debug.text = "%d FPS · %.1f ms física · %d cuerpos activos / %d piezas\n%d dibujos · %d k triángulos" % [Engine.get_frames_per_second(), Performance.get_monitor(Performance.TIME_PHYSICS_PROCESS) * 1000.0,
			Game.wood.active, Game.wood.pieces.size(), Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME), Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME) / 1000]


func _update_build(bd: Builder) -> void:
	var idle := bd.mode == Builder.Mode.SELECT
	var moving := bd.mode == Builder.Mode.MOVE
	for k: String in ["ok", "turn", "cancel", "lvl"]:
		b[k].visible = not idle
	b["done"].visible = idle
	b["undo"].visible = bd.can_undo()
	b["done"].update({"text": "Salir"})
	b["undo"].update({"text": "Deshacer"})
	b["turn"].update({"text": "Girar"})
	b["cancel"].update({"text": "Cancelar"})
	b["lvl"].update({"text": "Planta baja" if bd.level == 0 else "Planta %d" % bd.level})
	b["ok"].update({"text": "Dejar aquí" if moving else "Colocar", "color": UI.GREEN if bd.why == "" else UI.GREY})
	if _palette.visible == moving:
		_palette.visible = not moving
		_palette._update()
	var ic := "mano"
	var t := "Toca una estructura para elegirla, o coge una pieza de abajo"
	var c := UI.GOLD
	if not idle and bd.why != "":
		ic = "info"
		t = bd.why
		c = Color("ff8a70")
	elif bd.dragging and moving:
		ic = "mover"
		t = "Suelta para dejarlo aquí" if bd._drop else "Arrástralo a su nuevo sitio"
		c = Color("a8f0a0")
	elif moving:
		ic = "mover"
		t = "Arrástralo o toca su nuevo sitio"
	elif not idle:
		ic = "mover"
		t = "Arrástralo o toca dónde va, y pulsa Colocar"
	elif bd.multi:
		ic = "varios"
		t = "Toca más estructuras para añadirlas o quitarlas"
	elif bd.selection.size() == 1 and bd.stacked > 1:
		t = "Arrástrala para moverla · tócala otra vez para elegir la de detrás"
	elif not bd.selection.is_empty():
		ic = "mover"
		t = "Arrástralo con el dedo para moverlo"
	if _hint_text.text != t:
		_hint_text.text = t
		_hint_icon.texture = Props.icon(ic)
		_hint_icon.modulate = c


## Botón de cargar: un toque carga una pieza; mantenerlo sigue con las que haya alrededor.
func _update_loader(dt: float) -> void:
	var l: Loader = Game.player.loader
	if _load_t >= 0.0:
		_load_t += dt
		if _load_t > 0.5:
			_load_t = 0.22 if l.candidate(l.boxes()) != null and l.load_next() else -1.0
	if Engine.get_process_frames() % 8 != 0:
		return
	var bs := l.boxes()
	var p := l.candidate(bs)
	var no := l.why if p == null else l.refusal(p, bs)
	b["load"].visible = p != null or no != "" or _load_t >= 0.0
	if not b["load"].visible:
		return
	var vol := 0.0
	for v in bs:
		for w in v.cargo():
			vol += w.data.volume()
	b["load"].update({"text": "Cargar" if vol <= 0.0 else "Cargar · %.1f m³" % vol, "color": UI.GREY if no != "" else UI.GOLD.darkened(0.12)})


## Botón de descargar: pasa la carga, pieza a pieza, a la cinta señalada con una flecha.
func _update_unloader(dt: float) -> void:
	var l: Loader = Game.player.loader
	if _unload_t >= 0.0:
		_unload_t += dt
		if _unload_t > 0.5:
			# con la cinta ocupada espera a que avance, sin soltar el botón
			_unload_t = 0.25 if l.unload_candidate() != null and l.unload_next() >= 0 else -1.0
	if Engine.get_process_frames() % 8 != 3:
		return
	var bs := l.belts()
	var p := l.unload_candidate() if not bs.is_empty() else null
	var no := l.why
	b["unload"].visible = not bs.is_empty() and (p != null or no != "")
	if _belt_mark == null:
		_belt_mark = Props.sprite("flecha", Color("2f9dff"), 1.5)
		_belt_mark.no_depth_test = true
		Game.world.add_child(_belt_mark)
	_belt_mark.visible = b["unload"].visible
	if _belt_mark.visible:
		b["unload"].update({"text": "A la cinta", "color": UI.BLUE if p else UI.GREY})
		_belt_mark.global_position = bs[0].to_global(bs[0].point(bs[0].length * 0.5)) + Vector3(0, 1.1 + 0.12 * sin(_clock * 5.0), 0)


## Conduciendo dentro de la parcela: a una plaza del aparcamiento (de vacío) o ante el cargador.
func park_here() -> void:
	var v: Vehicle = Game.player.vehicle
	var p: Parcel = Game.world.parcel_at(v.global_position) if v else null
	if p:
		_say_no(Parking.bring(v, p), "aparcar")


func dock_here() -> void:
	var v: Vehicle = Game.player.vehicle
	var f := _feeder_near(v) if v else null
	if f:
		_say_no(f.dock(v), "camion")


func _say_no(why: String, icon: String) -> void:
	if why != "":
		Game.notify(why, icon, Color("ffd27a"))
		Sfx.ui("error", -6.0)


## Cargador más cercano en la misma parcela al que le falte este vehículo.
func _feeder_near(v: Vehicle) -> Feeder:
	var best: Feeder = null
	for f: Feeder in get_tree().get_nodes_in_group("feeder"):
		if v in f.waiting() and (best == null or f.global_position.distance_to(v.global_position) < best.global_position.distance_to(v.global_position)):
			best = f
	return best


func open_dock(f: Feeder) -> void:
	_open(Panels.dock(f, self))


func open_parking(p: Parking) -> void:
	_open(Panels.parking(p, self))


func _update_hitch(v: Vehicle) -> void:
	if v == null or Engine.get_process_frames() % 4 != 0:
		return
	b["unstick"].visible = v.is_stuck()
	if Engine.get_process_frames() % 20 == 0:
		var p: Parcel = Game.world.parcel_at(v.global_position) if absf(v.speed_forward()) < 1.6 else null
		b["park"].visible = p != null and v.is_empty() and not Parking.is_home(v) and not Parking.options(v, p).is_empty()
		b["park"].update({"text": "Aparcar"})
		b["dock"].visible = p != null and _feeder_near(v) != null
		b["dock"].update({"text": "Al cargador"})
	_update_load(v)
	var slow := absf(v.speed_forward()) < 1.6 and not v.is_stuck()
	var t := v.trailer_near() if slow and v.trailer == null else null
	b["hitch"].visible = slow and (v.trailer != null or t != null)
	b["hitch"].update({"icon": "desenganchar" if v.trailer else "enganchar", "text": "Soltar" if v.trailer else "Enganchar", "color": UI.DARK if v.trailer else UI.BLUE})
	if slow and v.trailer == null and t == null:
		var no := v.trailer_near(true)
		if no and no != _bad_trailer:
			Game.notify("%s: demasiado pesado para %s" % [no.def["name"], v.def["name"]], "remolque", Color("ff8a70"))
		_bad_trailer = no


## Al conducir, la etiqueta inferior dice cuánta madera se lleva y qué prima daría.
func _update_load(v: Vehicle) -> void:
	if Engine.get_process_frames() % 20 != 0:
		return
	var ps := v.cargo()
	if v.trailer:
		ps.append_array(v.trailer.cargo())
	var vol := 0.0
	for p in ps:
		vol += p.data.volume()
	_tag.visible = vol > 0.0
	if vol > 0.0:
		var bonus := DB.bulk_bonus(vol)
		var next := DB.bulk_next(vol)
		_tag_icon.texture = Props.icon("caja")
		_tag_text.text = "Carga %.1f m³" % vol + ("  ·  +%d %%" % roundi(bonus * 100) if bonus > 0.0 else "")
		_tag_sub.text = "prima máxima al vender" if next.is_empty() else "+%d %% al vender con %.1f m³" % [roundi(next[1] * 100), next[0]]


func _update_tag(h: Hands) -> void:
	var o: Object = h.held if h.is_holding() else (h.selected if h._alive(h.selected) else (h.target if h.has_target() else null))
	if mode == "drive":
		return                # la lleva _update_load
	_tag.visible = o != null and mode == "walk"
	if not _tag.visible or Engine.get_process_frames() % 6 != 0:
		return
	var far := "" if h.is_holding() or h.in_reach(o) else "a %d m" % ceili(h._node_dist(o))
	if not (o is WoodPiece or o is ForestTree):
		var info: Dictionary = o.interact_info()
		if o is Trailer and o.tug == null and info.is_empty():
			_tag_icon.texture = Props.icon("remolque")
			_tag_text.text = o.def["name"]
			_tag_sub.text = "acerca un vehículo marcha atrás"
			return
		_tag_icon.texture = Props.icon(info.get("icon", "info"))
		_tag_text.text = info.get("text", "")
		var hint := "tócalo otra vez para usarlo"
		if o is ToolItem:
			hint = "Ø %d cm  ·  tócala otra vez para equiparla" % roundi(DB.tools[o.id]["cap"] * 100) if not h.is_holding() else "Ø %d cm" % roundi(DB.tools[o.id]["cap"] * 100)
		_tag_sub.text = far if far != "" else hint
		if info.is_empty():
			h.select(null)
		return
	var tree := o is ForestTree
	var d: WoodData = o.data
	var sp: Dictionary = DB.species[d.species]
	_tag_icon.texture = Props.icon(sp["icon"] if tree else DB.kinds[d.kind]["icon"])
	_tag_text.text = sp["name"] if d.is_round() else "%s · %s" % [DB.kinds[d.kind]["name"], sp["name"]]
	var parts := []
	if d.is_round():
		parts.append("Ø %d cm" % roundi(d.max_diameter() * 100))
	if tree:
		parts.append("%.1f m" % d.length)
	elif h.can_cut() and h.target == o and not h.is_holding() and d.is_round():
		if d.joint_near(h.cut_pos) >= 0:
			parts.append("rama")
		else:
			parts.append("%.1f + %.1f m" % [h.cut_pos, d.length - h.cut_pos])
	elif d.is_round() or d.kind == "plank" or d.kind == "refined":
		parts.append("%.1f m" % d.length)
	if not tree:
		parts.append("%d kg" % roundi(d.mass()))
	parts.append("%s monedas" % Game.fmt(d.value()))
	if far != "":
		parts.append(far)
	_tag_sub.text = "  ·  ".join(parts)


## ------------------------------------------------------------------ avisos

func _on_money(_v: int, delta: int) -> void:
	if delta == 0 or not Game.running:
		return
	var l := UI.label(("+" if delta > 0 else "−") + Game.fmt(absi(delta)), 30, Color("b8f0a0") if delta > 0 else Color("ffb09c"), true)
	l.add_theme_color_override("font_outline_color", Color(0.15, 0.12, 0.1, 0.8))
	l.add_theme_constant_override("outline_size", 9)
	l.position = Vector2(220, 28)
	_top.add_child(l)
	var tw := l.create_tween().set_parallel()
	tw.tween_property(l, "position:y", 2.0, 1.4)
	tw.tween_property(l, "modulate:a", 0.0, 0.6).set_delay(0.8)
	tw.chain().tween_callback(l.queue_free)


func _on_toast(text: String, icon: String, color: Color) -> void:
	if not Game.running:
		return
	for c in _toasts.get_children():
		if c.get_meta("t", "") == text and not c.is_queued_for_deletion():
			return
	if _toasts.get_child_count() > 2:
		_toasts.get_child(0).queue_free()
	var p := UI.card(UI.DARK, 20, 0)
	p.add_theme_stylebox_override("panel", _pad(Color(0.16, 0.13, 0.12, 0.88), 20, 18, 8))
	p.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	p.add_child(UI.hbox(10, [UI.icon(icon, 28, color), UI.label(text, 21, Color.WHITE)]))
	p.set_meta("t", text)
	_toasts.add_child(p)
	p.modulate.a = 0.0
	var tw := p.create_tween()
	tw.tween_property(p, "modulate:a", 1.0, 0.15)
	tw.tween_interval(2.6)
	tw.tween_property(p, "modulate:a", 0.0, 0.4)
	tw.tween_callback(p.queue_free)


func zone_banner(t: String) -> void:
	_banner.text = t
	var tw := _banner.create_tween()
	tw.tween_property(_banner, "modulate:a", 1.0, 0.5)
	tw.tween_interval(1.8)
	tw.tween_property(_banner, "modulate:a", 0.0, 0.8)


## ------------------------------------------------------------------ paneles

func _open(content: Control, pause := false) -> void:
	close_modal()
	Game.player.hands.set_working(false)
	Game.player.move_input = Vector2.ZERO
	for k: String in b:
		if b[k].down:
			b[k].release()
	_joy_finger = -1
	_joy_vec = Vector2.ZERO
	_cam_finger = -1
	_stop_drag()
	_rot_t = -1.0
	var bg := ColorRect.new()
	bg.color = Color(0.1, 0.08, 0.07, 0.55)
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	bg.gui_input.connect(func(e: InputEvent) -> void:
		if e is InputEventMouseButton and e.pressed and modal == bg:
			close_modal())
	var c := CenterContainer.new()
	c.set_anchors_preset(Control.PRESET_FULL_RECT)
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bg.add_child(c)
	c.add_child(content)
	root.add_child(bg)
	modal = bg
	content.pivot_offset = content.size * 0.5
	content.modulate.a = 0.0
	content.create_tween().tween_property(content, "modulate:a", 1.0, 0.14)
	Sfx.ui("abrir", -10.0)
	if pause:
		get_tree().paused = true


func close_modal() -> void:
	if modal:
		modal.queue_free()
		modal = null
		Sfx.ui("cerrar", -10.0)
		Game.save_settings()
	get_tree().paused = false


func open_shop(s: Shop) -> void:
	_open(Panels.shop(s, self))


func open_gate(g: ZoneGate) -> void:
	_open(Panels.gate(g, self))


func open_parcel(p: Parcel) -> void:
	_open(Panels.parcel(p, self))


func open_storage(s: Storage) -> void:
	_open(Panels.storage(s, self))


func open_sorter(s: Sorter) -> void:
	_open(Panels.sorter(s, self))


func open_pause() -> void:
	_open(Panels.pause(self), true)


func open_title(has_save: bool) -> void:
	_title = Panels.title(self, has_save)
	root.add_child(_title)
	_top.visible = false
	for k: String in b:
		b[k].visible = false


## Del menú al juego con un fundido que tapa el salto de cámara.
func leave_title() -> void:
	if _title == null or _title.get_meta("leaving", false):
		return
	_title.set_meta("leaving", true)
	var f := ColorRect.new()
	f.color = Color("fff3d6")
	f.modulate.a = 0.0
	f.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.add_child(f)
	var tw := f.create_tween()
	tw.tween_property(f, "modulate:a", 1.0, 0.25)
	tw.tween_callback(func() -> void:
		_title.queue_free()
		_title = null
		get_parent().start())
	tw.tween_interval(0.1)
	tw.tween_property(f, "modulate:a", 0.0, 0.4)
	tw.tween_callback(f.queue_free)


class JoyView extends Control:
	var hud: HUD
	func _draw() -> void:
		if not Game.running or hud.modal:
			return
		var on := hud._joy_finger >= 0
		var o: Vector2 = hud._joy_origin if on else hud._joy_home()
		draw_circle(o, 92, Color(0.1, 0.08, 0.07, 0.30 if on else 0.18), true, -1, true)
		draw_arc(o, 92, 0, TAU, 56, Color(1, 1, 1, 0.45 if on else 0.28), 3.0, true)
		draw_circle(o + hud._joy_vec * 62.0, 40, Color(1, 1, 1, 0.75 if on else 0.42), true, -1, true)
