class_name UI
extends RefCounted
## Estilos y constructores comunes de la interfaz.

const INK := Color("3b2f2a")
const CREAM := Color("fff6e6")
const PANEL := Color("f6e9d2")
const GREEN := Color("55ad5e")
const ORANGE := Color("f28a3c")
const RED := Color("e85d4a")
const BLUE := Color("4a8bd6")
const GOLD := Color("f7bd3e")
const DARK := Color(0.16, 0.13, 0.12, 0.72)
const GREY := Color("a59a8c")


static func box(c: Color, r := 18, pad := 14, border := 0, bc := Color.WHITE) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = c
	s.set_corner_radius_all(r)
	s.set_content_margin_all(pad)
	s.anti_aliasing = true
	if border:
		s.set_border_width_all(border)
		s.border_color = bc
	return s


static func theme() -> Theme:
	var t := Theme.new()
	t.default_font = load("res://assets/fonts/fredoka-500.woff2")
	t.default_font_size = 22
	t.set_color("font_color", "Label", INK)
	t.set_color("font_color", "Button", CREAM)
	for st in ["font_hover_color", "font_pressed_color", "font_focus_color", "font_hover_pressed_color"]:
		t.set_color(st, "Button", CREAM)
	t.set_color("font_disabled_color", "Button", Color(1, 1, 1, 0.65))
	t.set_stylebox("focus", "Button", StyleBoxEmpty.new())
	t.set_stylebox("panel", "PanelContainer", box(PANEL, 26, 20))
	t.set_stylebox("slider", "HSlider", box(Color("d8c6a6"), 8, 6))
	t.set_stylebox("grabber_area", "HSlider", box(GREEN, 8, 6))
	t.set_stylebox("grabber_area_highlight", "HSlider", box(GREEN, 8, 6))
	return t


## Botón gordo de juguete: canto oscuro por debajo que se hunde al pulsar.
static func style_button(b: Button, c: Color, r := 22, pad := 12) -> void:
	for q: Array in [["normal", c, 6], ["hover", c.lightened(0.06), 6], ["pressed", c.darkened(0.08), 2], ["disabled", GREY, 6]]:
		var s := box(q[1], r, pad)
		s.border_width_bottom = q[2]
		s.border_color = Color(q[1].darkened(0.24), q[1].a)
		s.border_blend = false
		s.expand_margin_top = q[2] - 6
		s.content_margin_top = pad + (6 - q[2]) * 0.5
		s.content_margin_bottom = pad + q[2] * 0.5
		b.add_theme_stylebox_override(q[0], s)


static func button(icon: String, text: String, c: Color, cb: Callable, isz := 34) -> Button:
	var b := Button.new()
	b.text = text
	if icon != "":
		b.icon = Props.icon(icon)
		b.add_theme_constant_override("icon_max_width", isz)
	b.add_theme_constant_override("h_separation", 10)
	b.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER if text == "" else HORIZONTAL_ALIGNMENT_LEFT
	style_button(b, c)
	b.focus_mode = Control.FOCUS_NONE
	b.pressed.connect(func() -> void:
		Sfx.ui("clic", -10.0)
		cb.call())
	return b


static func label(text: String, size := 22, c := INK, bold := false) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", c)
	if bold:
		l.add_theme_font_override("font", load("res://assets/fonts/fredoka-700.woff2"))
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


static func icon(id: String, size := 32, c := INK) -> TextureRect:
	var t := TextureRect.new()
	t.texture = Props.icon(id)
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	t.custom_minimum_size = Vector2(size, size)
	t.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	t.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	t.modulate = c
	t.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return t


static func hbox(sep := 10, kids: Array = []) -> HBoxContainer:
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", sep)
	h.mouse_filter = Control.MOUSE_FILTER_IGNORE
	for k: Node in kids:
		h.add_child(k)
	return h


static func vbox(sep := 10, kids: Array = []) -> VBoxContainer:
	var h := VBoxContainer.new()
	h.add_theme_constant_override("separation", sep)
	h.mouse_filter = Control.MOUSE_FILTER_IGNORE
	for k: Node in kids:
		h.add_child(k)
	return h


static func card(c: Color, r := 20, pad := 14) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", box(c, r, pad))
	return p


## Barra de estadística con icono (potencia, velocidad, capacidad...).
static func stat_bar(ic: String, f: float, c: Color, w := 120) -> HBoxContainer:
	var bg := Panel.new()
	bg.custom_minimum_size = Vector2(w, 12)
	bg.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	bg.add_theme_stylebox_override("panel", box(Color("d8c6a6"), 6, 0))
	bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var fg := Panel.new()
	fg.size = Vector2(maxf(12, w * clampf(f, 0, 1)), 12)
	fg.add_theme_stylebox_override("panel", box(c, 6, 0))
	fg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bg.add_child(fg)
	return hbox(8, [icon(ic, 22), bg])


## Miniatura 3D giratoria de un modelo propio.
## Modelo listo para miniatura: centrado en el origen y con su radio.
static func _subject(id: String) -> Array:
	var m := Node3D.new()
	if DB.prefabs.has(id):
		for p: Array in Prefabs.build(id):
			var part := Props.make(p[0])
			m.add_child(part)
			part.transform = Buildable.local_xf(p[0], p[1], p[2], p[3])
			if DB.pieces[p[0]]["slot"] == "roof":
				part.position.y += DB.LEVEL_H
	else:
		m.add_child(Props.make(id))
	var bb := AABB()
	var first := true
	for mi in Props.meshes(m):
		var xf := Transform3D.IDENTITY
		var n: Node = mi
		while n != m:
			xf = (n as Node3D).transform * xf
			n = n.get_parent()
		var a := xf * mi.get_aabb()
		bb = a if first else bb.merge(a)
		first = false
	m.position = -bb.get_center()
	return [m, bb.size.length() * 0.5]


static func _studio(id: String) -> SubViewport:
	var vp := SubViewport.new()
	vp.own_world_3d = true
	vp.transparent_bg = true
	vp.msaa_3d = Viewport.MSAA_4X
	var piv := Node3D.new()
	piv.name = "Pivote"
	piv.rotation.y = 0.7
	vp.add_child(piv)
	var s := _subject(id)
	piv.add_child(s[0])
	var r: float = s[1]
	var cam := Camera3D.new()
	cam.fov = 30
	cam.position = Vector3(0, r * 1.4, r * 3.5)
	cam.rotation.x = -atan2(1.4, 3.5)
	vp.add_child(cam)
	var l := DirectionalLight3D.new()
	l.rotation = Vector3(-0.9, 0.6, 0)
	l.light_energy = 1.3
	vp.add_child(l)
	var env := WorldEnvironment.new()
	env.environment = Environment.new()
	env.environment.background_mode = Environment.BG_CLEAR_COLOR
	env.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.environment.ambient_light_color = Color("dfe8f0")
	env.environment.ambient_light_energy = 0.7
	vp.add_child(env)
	return vp


## Miniatura fija: se dibuja una sola vez y se reutiliza.
static func thumb(id: String, holder: Node) -> TextureRect:
	var vp: SubViewport = holder.get_node_or_null(NodePath("mini_" + id))
	if vp == null:
		vp = _studio(id)
		vp.name = "mini_" + id
		vp.size = Vector2i(168, 108)
		vp.render_target_update_mode = SubViewport.UPDATE_ONCE
		holder.add_child(vp)
	var t := TextureRect.new()
	t.texture = vp.get_texture()
	t.custom_minimum_size = Vector2(84, 54)
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	t.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return t


## Modelo girando, para las fichas de la tienda.
static func preview(id: String, size: Vector2) -> SubViewportContainer:
	var c := SubViewportContainer.new()
	c.stretch = true
	c.custom_minimum_size = size
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var vp := _studio(id)
	c.add_child(vp)
	var piv := vp.get_node("Pivote")
	piv.create_tween().set_loops().tween_property(piv, "rotation:y", TAU, 9.0).as_relative()
	return c
