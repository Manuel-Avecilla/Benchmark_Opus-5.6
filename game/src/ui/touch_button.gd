class_name TouchButton
extends Control
## Botón circular multitáctil. Lo gestiona HUD (no usa el foco de ratón de Godot).

signal pressed
signal released

var icon := ""
var color := UI.DARK
var radius := 46.0
var text := ""                 ## etiqueta bajo el botón
var progress := 0.0
var enabled := true
var badge := ""
var down := false
var finger := -1
var tint := Color.WHITE


static func make(ic: String, r: float, c: Color, offset: Vector2) -> TouchButton:
	var b := TouchButton.new()
	b.icon = ic
	b.radius = r
	b.color = c
	b.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	b.offset_left = offset.x - r
	b.offset_right = offset.x + r
	b.offset_top = offset.y - r
	b.offset_bottom = offset.y + r
	b.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return b


func hit(p: Vector2) -> bool:
	return is_visible_in_tree() and p.distance_to(get_global_rect().get_center()) < radius * 1.18


func press(i: int) -> void:
	finger = i
	down = true
	queue_redraw()
	pressed.emit()


func release() -> void:
	finger = -1
	down = false
	queue_redraw()
	released.emit()


func update(props: Dictionary) -> void:
	var ch := false
	for k: String in props:
		if get(k) != props[k]:
			set(k, props[k])
			ch = true
	if ch:
		queue_redraw()


func _draw() -> void:
	var c := Vector2(radius, radius)
	var r := radius * (0.93 if down else 1.0)
	var col: Color = color if enabled else UI.GREY.lerp(Color(0.3, 0.3, 0.3, 0.7), 0.4)
	draw_circle(c + Vector2(0, 2 if down else 6), r, Color(col.darkened(0.3), 0.9 if col.a > 0.9 else 0.4), true, -1, true)
	draw_circle(c, r, col, true, -1, true)
	if down:
		draw_arc(c, r - 2.0, 0, TAU, 48, Color(1, 1, 1, 0.8), 3.0, true)
	if progress > 0.0:
		draw_arc(c, r + 5.0, -PI * 0.5, -PI * 0.5 + TAU * progress, 48, Color("ffd24a"), 7.0, true)
	var s := r * 1.12
	draw_texture_rect(Props.icon(icon), Rect2(c - Vector2(s, s) * 0.5, Vector2(s, s)), false, tint)
	var f: Font = load("res://assets/fonts/fredoka-700.woff2")
	if text != "":
		var w := f.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, 20).x
		var o := Vector2(c.x - w * 0.5, radius * 2.0 + 20.0)
		draw_style_box(UI.box(UI.DARK, 10, 0), Rect2(o - Vector2(9, 18), Vector2(w + 18, 25)))
		draw_string(f, o, text, HORIZONTAL_ALIGNMENT_LEFT, -1, 20, Color.WHITE)
	if badge != "":
		draw_circle(Vector2(radius * 1.72, radius * 0.3), 13, UI.RED, true, -1, true)
		draw_string(f, Vector2(radius * 1.72 - 5, radius * 0.3 + 6), badge, HORIZONTAL_ALIGNMENT_LEFT, -1, 17, Color.WHITE)
