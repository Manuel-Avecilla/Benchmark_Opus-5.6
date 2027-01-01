class_name BuildPalette
extends PanelContainer
## Barra inferior del modo construcción: el catálogo de piezas o, con algo elegido, lo que se puede hacer con ello.

const CATS := [["fabrica", "Fábrica"], ["casa", "Edificio"], ["plano", "Planos"]]
var hud: HUD
var cat := 0
var _shop: Control
var _sel: Control
var _row: HBoxContainer
var _cats: HBoxContainer
var _scroll: ScrollContainer
var _minis: Node
var _from := 0
var _stock: Label
var _cards := {}               ## id -> {btn, cost}
var _pic: Control
var _name: Label
var _sub: Label
var _acts := {}
var _shown := ""               ## lo que enseña ahora la ficha de la selección


func _ready() -> void:
	add_to_group("gui_block")
	set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	offset_left = 24
	offset_right = -24
	offset_top = -138
	offset_bottom = -14
	add_theme_stylebox_override("panel", UI.box(Color(0.16, 0.13, 0.12, 0.82), 22, 10))
	_minis = Node.new()
	add_child(_minis)
	_build_shop()
	_build_sel()
	Game.world.builder.changed.connect(_update)


func _build_shop() -> void:
	_cats = UI.hbox(6)
	for i in CATS.size():
		var t := _tile(CATS[i][0], CATS[i][1], func() -> void:
			cat = i
			_scroll.scroll_horizontal = 0
			refresh())
		t.custom_minimum_size = Vector2(78, 100)
		_cats.add_child(t)
	_scroll = ScrollContainer.new()
	_scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_SHOW_NEVER
	_row = UI.hbox(8)
	_scroll.add_child(_row)
	_stock = UI.label("", 20, Color("ffe2a8"), true)
	var st := UI.vbox(2, [UI.icon("viga", 36, UI.GOLD), _stock])
	st.alignment = BoxContainer.ALIGNMENT_CENTER
	st.custom_minimum_size.x = 92
	_stock.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_shop = UI.hbox(12, [_cats, _scroll, st])
	add_child(_shop)


func _build_sel() -> void:
	var bd: Builder = Game.world.builder
	_pic = CenterContainer.new()
	_pic.custom_minimum_size = Vector2(104, 100)
	_name = UI.label("", 25, Color.WHITE, true)
	_sub = UI.label("", 18, Color("ffe2a8"))
	for l: Label in [_name, _sub]:
		l.clip_text = true
		l.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	var txt := UI.vbox(0, [_name, _sub])
	txt.alignment = BoxContainer.ALIGNMENT_CENTER
	txt.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_sel = UI.hbox(8, [_pic, txt])
	for a: Array in [["move", "mover", "Mover", UI.ORANGE, func() -> void: bd.begin_move()],
			["turn", "girar", "Girar", UI.BLUE, func() -> void: bd.rotate_item()],
			["copy", "copiar", "Otra igual", UI.BLUE, func() -> void: bd.duplicate_selected()],
			["all", "conjunto", "Todo junto", Color(1, 1, 1, 0.16), func() -> void: bd.select_linked()],
			["multi", "varios", "Varios", Color(1, 1, 1, 0.16), func() -> void: bd.set_multi(not bd.multi)],
			["del", "borrar", "Quitar", UI.RED, func() -> void: bd.remove_selected()],
			["close", "cancelar", "Cerrar", Color(1, 1, 1, 0.16), func() -> void: bd.deselect()]]:
		var t := _tile(a[1], a[2], a[4])
		UI.style_button(t, a[3], 16, 4)
		t.custom_minimum_size = Vector2(134 if a[0] == "move" else 104, 100)
		_acts[a[0]] = t
		_sel.add_child(t)
	_sel.visible = false
	add_child(_sel)


## Botón cuadrado con el icono encima de su nombre.
func _tile(icon: String, text: String, cb: Callable) -> Button:
	var b := UI.button("", "", Color(1, 1, 1, 0.14), cb)
	var l := UI.label(text, 17, Color.WHITE, true)
	l.name = "Texto"
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	var v := UI.vbox(2, [UI.icon(icon, 42, Color.WHITE), l])
	v.name = "Caja"
	v.set_anchors_preset(Control.PRESET_FULL_RECT)
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(v)
	return b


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
	for i in CATS.size():
		UI.style_button(_cats.get_child(i), UI.GREEN if i == cat else Color(1, 1, 1, 0.14), 14, 4)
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
			var bd: Builder = Game.world.builder
			if bd.item == id:
				bd.cancel()
			else:
				bd.take(id)
			Sfx.ui("clic", -10.0))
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
		_cards[id] = {"btn": btn, "cost": cost}
	_update()


func _update() -> void:
	var bd: Builder = Game.world.builder
	if not visible or bd.parcel == null:
		return
	var chosen := bd.mode == Builder.Mode.SELECT and not bd.selection.is_empty()
	_sel.visible = chosen
	_shop.visible = not chosen
	if chosen:
		_update_sel(bd)
		return
	var wood := bd.parcel.refined_available()
	_stock.text = "%.2f m³" % wood
	for id: String in _cards:
		UI.style_button(_cards[id]["btn"], UI.ORANGE if id == bd.item else Color(1, 1, 1, 0.13), 14, 4)
		var can: bool = Game.money >= DB.machines[id]["price"] if DB.machines.has(id) else wood + 1e-6 >= (DB.pieces[id]["wood"] if DB.pieces.has(id) else Prefabs.wood_cost(id))
		_cards[id]["cost"].modulate = Color.WHITE if can else Color("ff9a86")


func _update_sel(bd: Builder) -> void:
	var n := bd.selection.size()
	var b := bd.selection[0]
	var back := bd.refund()
	var key := "%d %s %s %s" % [n, b.id, bd.multi, back]
	if key == _shown:
		return
	_shown = key
	for c in _pic.get_children():
		c.queue_free()
	var mini := UI.thumb(b.id, _minis)
	mini.custom_minimum_size = Vector2(104, 72)
	_pic.add_child(mini)
	_name.text = b.def["name"] if n == 1 else "%d estructuras" % n
	var gets := []
	if back[0] > 0:
		gets.append("%s monedas" % Game.fmt(back[0]))
	if back[1] > 0.0:
		gets.append("%.2f m³" % back[1])
	_sub.text = "Devuelve " + " y ".join(gets)
	_acts["copy"].visible = n == 1
	_acts["all"].visible = not bd.multi
	UI.style_button(_acts["multi"], UI.GREEN if bd.multi else Color(1, 1, 1, 0.16), 16, 4)
