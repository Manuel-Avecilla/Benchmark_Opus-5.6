class_name Loading
extends CanvasLayer
## Pantalla de carga. Usa la misma imagen que el arranque del motor, así que no se nota el cambio.

const TIPS := ["Cuanta más madera vendas de una vez, mayor es el extra.", "Con «Ramas» limpias un tronco entero de un toque.", "Mantén «Cargar» para subir toda la madera de alrededor.",
	"Un tronco recto y limpio vale más que uno con ramas.", "Los tablones valen más que los troncos: monta tu serrería.", "Si un tronco pesa demasiado, córtalo en dos.", "Los troncos largos se arrastran mejor por un extremo."]

var progress := 0.0
var _bar: Panel
var _root: Control
var _shown := 0.0


func _ready() -> void:
	layer = 50
	process_mode = Node.PROCESS_MODE_ALWAYS
	_root = Control.new()
	_root.theme = UI.theme()
	_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(_root)
	var bg := TextureRect.new()
	bg.texture = load("res://assets/ui/portada.png")
	bg.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	bg.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	_root.add_child(bg)
	var logo := Panels.logo(1.15)
	logo.position = Vector2(70, 40)
	_root.add_child(logo)
	var back := Panel.new()
	back.add_theme_stylebox_override("panel", UI.box(Color("5b3a24"), 18, 0))
	back.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	back.offset_left = 80
	back.offset_right = -80
	back.offset_top = -72
	back.offset_bottom = -36
	_root.add_child(back)
	_bar = Panel.new()
	var s := UI.box(Color("ffd45c"), 13, 0)
	s.border_width_bottom = 6
	s.border_color = Color("e89f35")
	_bar.add_theme_stylebox_override("panel", s)
	_bar.position = Vector2(5, 5)
	back.add_child(_bar)
	var tip := UI.label(TIPS.pick_random(), 25, Color("fff6e6"), true)
	tip.add_theme_color_override("font_outline_color", Color("5b3a24"))
	tip.add_theme_constant_override("outline_size", 12)
	tip.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	tip.offset_top = -122
	tip.offset_bottom = -84
	tip.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_root.add_child(tip)
	_process(0.0)


func _process(_dt: float) -> void:
	_shown = lerpf(_shown, progress, 0.5)
	_bar.size = Vector2(maxf(26.0, (_bar.get_parent() as Control).size.x * _shown - 10.0), 26)


func finish() -> void:
	progress = 1.0
	_shown = 1.0
	var tw := create_tween()
	tw.tween_interval(0.12)
	tw.tween_property(_root, "modulate:a", 0.0, 0.35)
	tw.tween_callback(queue_free)
