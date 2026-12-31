class_name BuildPalette
extends PanelContainer
## Barra inferior del modo construcción: categorías y piezas con su coste.

const CATS := [["cinta", "fabrica"], ["pared", "casa"], ["plano", "plano"]]
var hud: HUD
var cat := 0
var _row: HBoxContainer
var _cats: HBoxContainer
var _scroll: ScrollContainer
var _minis: Node
var _from := 0
var _stock: Label
var _cards := {}


func _ready() -> void:
	add_to_group("gui_block")
	set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	offset_left = 24
	offset_right = -24
	offset_top = -138
	offset_bottom = -14
	add_theme_stylebox_override("panel", UI.box(Color(0.16, 0.13, 0.12, 0.82), 22, 10))
	_cats = UI.hbox(6)
	for i in 3:
		var t := UI.button(["fabrica", "casa", "plano"][i], "", UI.BLUE, func() -> void:
			cat = i
			_scroll.scroll_horizontal = 0
			refresh(), 34)
		t.custom_minimum_size = Vector2(58, 100)
		_cats.add_child(t)
	_scroll = ScrollContainer.new()
	_scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_SHOW_NEVER
	_row = UI.hbox(8)
	_scroll.add_child(_row)
	_minis = Node.new()
	add_child(_minis)
	_stock = UI.label("", 20, Color("ffe2a8"), true)
	var st := UI.vbox(2, [UI.icon("viga", 36, UI.GOLD), _stock])
	st.alignment = BoxContainer.ALIGNMENT_CENTER
	st.custom_minimum_size.x = 92
	_stock.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	add_child(UI.hbox(12, [_cats, _scroll, st]))
	Game.world.builder.changed.connect(_update)


func items() -> Array:
	match cat:
		0:
			return DB.machines.keys()
		1:
			return DB.pieces.keys()
	return DB.prefabs.keys()


func refresh() -> void:
	for c in _row.get_children():
		c.queue_free()
	_cards.clear()
	for i in 3:
		UI.style_button(_cats.get_child(i), UI.GREEN if i == cat else Color(1, 1, 1, 0.14), 10, 4)
	for id: String in items():
		var d := DB.item(id)
		var locked: bool = d.has("pack") and not Game.packs.has(d["pack"])
		var btn := Button.new()
		btn.focus_mode = Control.FOCUS_NONE
		btn.custom_minimum_size = Vector2(112, 100)
		btn.mouse_filter = Control.MOUSE_FILTER_PASS     # deja arrastrar la barra con el dedo
		btn.button_down.connect(func() -> void: _from = _scroll.scroll_horizontal)
		btn.pressed.connect(func() -> void:
			if absi(_scroll.scroll_horizontal - _from) > 10:
				return
			if locked:
				Game.notify("Compra «%s» en la tienda" % DB.packs[d["pack"]]["name"], "candado", Color("ffd27a"))
				Sfx.ui("error")
				return
			Game.world.builder.select(id)
			Sfx.ui("clic", -10.0)
			_update())
		var cost: Control
		if locked:
			cost = UI.icon("candado", 20, Color("ffd27a"))
		elif DB.machines.has(id):
			cost = UI.hbox(4, [UI.icon("monedas", 18, UI.GOLD), UI.label(Game.fmt(d["price"]), 17, Color.WHITE)])
		else:
			var w: float = d["wood"] if d.has("wood") else Prefabs.wood_cost(id)
			cost = UI.hbox(4, [UI.icon("viga", 18, UI.GOLD), UI.label("%.2f" % w, 17, Color.WHITE)])
		cost.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		var nm := UI.label(d["name"], 15, Color.WHITE)
		nm.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		nm.clip_text = true
		var mini := UI.thumb(id, _minis)
		mini.modulate.a = 0.45 if locked else 1.0
		var v := UI.vbox(-2, [mini, nm, cost])
		v.set_anchors_preset(Control.PRESET_FULL_RECT)
		v.alignment = BoxContainer.ALIGNMENT_CENTER
		btn.add_child(v)
		_row.add_child(btn)
		_cards[id] = btn
	_update()


func _update() -> void:
	if not visible or Game.world.builder.parcel == null:
		return
	var bd: Builder = Game.world.builder
	for id: String in _cards:
		UI.style_button(_cards[id], UI.ORANGE if id == bd.item and not bd.deleting else Color(1, 1, 1, 0.13), 14, 4)
	_stock.text = "%.2f m³" % bd.parcel.refined_available()
