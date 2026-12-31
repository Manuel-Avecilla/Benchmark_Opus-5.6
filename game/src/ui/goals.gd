class_name Goals
extends PanelContainer
## Tutorial y objetivos: un único paso visible, con icono, progreso y flecha en el mundo.

var steps: Array = []
var _icon: TextureRect
var _text: Label
var _bar: ProgressBar
var _dir: TextureRect
var _dist: Label
var _arrow: Node3D
var _t := 0.0


## [icono, texto, progreso() -> 0..1, objetivo() -> Node3D/Vector3/null]
func _ready() -> void:
	steps = [
		["hacha", "Recoge el hacha", func() -> float: return 1.0 if Game.stat("tools_taken") > 0 or Game.player.tool_id() != "" else 0.0, func() -> Variant: return _first("tool_item")],
		["pino", "Tala un pino", func() -> float: return Game.stat("trees"), func() -> Variant: return _tree()],
		["regla", "Trocea el tronco", func() -> float: return Game.stat("cuts"), func() -> Variant: return _log()],
		["agarrar", "Lleva madera a la báscula", func() -> float: return 1.0 if Game.stat("sales") > 0 or not Game.world.sale.pieces_on_pad().is_empty() else 0.0, func() -> Variant: return Game.world.sale],
		["vender", "Vende la madera", func() -> float: return Game.stat("sales"), func() -> Variant: return Game.world.sale],
		["tienda", "Compra un hacha mejor", func() -> float: return 1.0 if Game.stat("purchases") > 0 else minf(0.99, float(Game.money) / DB.tools["hacha_acero"]["price"]), func() -> Variant: return Game.world.shop if Game.money >= DB.tools["hacha_acero"]["price"] else null],
		["camion", "Compra una camioneta", func() -> float: return 1.0 if Game.stat("vehicles") > 0 else minf(0.99, Game.money / float(DB.vehicles["camioneta"]["price"])), func() -> Variant: return Game.world.shop if Game.money >= DB.vehicles["camioneta"]["price"] else null],
		["bosque", "Abre el Abedular Dorado", func() -> float: return 1.0 if Game.zones.has("abedular") else minf(0.99, Game.money / float(DB.zones["abedular"]["price"])), func() -> Variant: return _gate("g_abedular")],
		["parcela", "Compra una parcela", func() -> float: return 1.0 if not Game.parcels.is_empty() else minf(0.99, Game.money / float(DB.parcels["p_pinar"]["price"])), func() -> Variant: return Game.world.parcels[0].interact_pos()],
		["sierra", "Construye una cortadora", func() -> float: return 1.0 if Game.stat("built_cortadora") > 0 else minf(0.99, Game.money / float(DB.machines["cortadora"]["price"])), func() -> Variant: return null],
		["tablon", "Procesa 2 m³ de madera", func() -> float: return Game.stat("processed") / 2.0, func() -> Variant: return null],
		["bosque", "Abre el Robledal Viejo", func() -> float: return 1.0 if Game.zones.has("robledal") else minf(0.99, Game.stat("sold_volume") / DB.zones["robledal"]["volume"]), func() -> Variant: return _gate("g_robledal")],
		["viga", "Vende 10 piezas de madera refinada", func() -> float: return Game.stat("sold_refined") / 10.0, func() -> Variant: return null],
		["casa", "Coloca 15 piezas de construcción", func() -> float: return Game.stat("built") / 15.0, func() -> Variant: return null],
		["pino", "Llega a las Secuoyas", func() -> float: return 1.0 if Game.zones.has("secuoyas") else minf(0.99, Game.stat("sold_volume") / DB.zones["secuoyas"]["volume"]), func() -> Variant: return _gate("g_secuoyas")],
		["dinero", "Gana 100.000 monedas", func() -> float: return Game.stat("earned") / 100000.0, func() -> Variant: return null],
	]
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_theme_stylebox_override("panel", UI.box(UI.DARK, 20, 10))
	_icon = UI.icon("hacha", 34, UI.GOLD)
	_text = UI.label("", 19, Color.WHITE)
	_bar = ProgressBar.new()
	_bar.custom_minimum_size = Vector2(170, 9)
	_bar.show_percentage = false
	_bar.max_value = 1.0
	_bar.add_theme_stylebox_override("background", UI.box(Color(1, 1, 1, 0.18), 5, 0))
	_bar.add_theme_stylebox_override("fill", UI.box(UI.GOLD, 5, 0))
	_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_dir = UI.icon("rumbo", 28, Color.WHITE)
	_dir.pivot_offset = Vector2(14, 14)
	_dist = UI.label("", 15, Color("ffe2a8"))
	add_child(UI.hbox(10, [_icon, UI.vbox(3, [_text, _bar]), UI.vbox(-4, [_dir, _dist])]))
	_arrow = Node3D.new()
	var s := Props.sprite("flecha", Color("ffd24a"), 1.0)
	s.no_depth_test = true
	s.render_priority = 5
	_arrow.add_child(s)
	Game.world.add_child(_arrow)


func _first(g: String) -> Variant:
	return get_tree().get_first_node_in_group(g)


func _gate(id: String) -> Variant:
	for g: ZoneGate in get_tree().get_nodes_in_group("gate"):
		if g.id == id:
			return g
	return null


func _tree() -> Variant:
	var best: ForestTree = null
	var bd := INF
	for t: ForestTree in Game.world.trees:
		var d := t.global_position.distance_to(Game.player.global_position)
		if t.species == "pino" and t.can_cut() and d < bd and t.data.r0 * 2.0 <= Game.best_cap():
			bd = d
			best = t
	return best


func _log() -> Variant:
	for p: WoodPiece in Game.wood.pieces:
		if p.data.kind == "log" and p.data.length > 2.5:
			return p
	return null


func _process(dt: float) -> void:
	if not Game.running or Game.player == null or get_tree().paused:
		return
	visible = Game.tutorial < steps.size()
	_arrow.visible = false
	if not visible:
		return
	var s: Array = steps[Game.tutorial]
	_t -= dt
	if _t <= 0.0:
		_t = 0.25
		var f: float = s[2].call()
		_icon.texture = Props.icon(s[0])
		_text.text = s[1]
		_bar.value = clampf(f, 0, 1)
		if f >= 1.0:
			Game.tutorial += 1
			Sfx.ui("logro", -8.0)
			pivot_offset = size * 0.5
			var tw := create_tween()
			tw.tween_property(self, "scale", Vector2.ONE * 1.1, 0.12)
			tw.tween_property(self, "scale", Vector2.ONE, 0.2)
			Save.request()
			return
	var g: Variant = s[3].call()
	_dir.visible = g != null
	_dist.visible = g != null
	if g == null:
		return
	var p: Vector3 = g if g is Vector3 else g.global_position
	var h := 2.4
	if g is Shop or g is SalePoint:
		h = 5.4
	elif g is ZoneGate:
		h = 5.0
	elif g is ToolItem or g is WoodPiece:
		h = 1.5
	_arrow.visible = true
	_arrow.global_position = p + Vector3(0, h + 0.25 * sin(Game.playtime * 4.0), 0)
	var d := p - Game.player.global_position
	_dist.text = "%d m" % roundi(Vector2(d.x, d.z).length())
	var l: Vector3 = Game.camera.flat_basis().inverse() * d
	_dir.rotation = atan2(l.x, -l.z)
