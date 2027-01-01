class_name Panels
extends RefCounted
## Paneles modales: tienda, accesos, parcelas, almacén, clasificadora, pausa y título.


static func _frame(title: String, icon: String, hud: HUD, body: Control, w := 0.0) -> PanelContainer:
	var p := UI.card(UI.PANEL, 28, 22)
	if w > 0:
		p.custom_minimum_size.x = w
	var x := UI.button("cancelar", "", UI.RED, hud.close_modal, 26)
	var t := UI.label(title, 32, UI.INK, true)
	t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	p.add_child(UI.vbox(16, [UI.hbox(12, [UI.icon(icon, 42, UI.ORANGE), t, x]), body]))
	return p


static func _price_button(price: int, cb: Callable, owned := false) -> Button:
	if owned:
		var o := UI.button("ok", "", UI.GREEN, func() -> void: pass, 28)
		o.disabled = true
		return o
	return UI.button("monedas", Game.fmt(price), UI.GREEN if Game.money >= price else UI.GREY, cb, 28)


static func shop(s: Shop, hud: HUD, tab := 0) -> Control:
	var tabs := UI.hbox(10)
	var names := [["hacha", "Herramientas"], ["camion", "Vehículos"], ["remolque", "Remolques"], ["plano", "Planos"]]
	for i in names.size():
		tabs.add_child(UI.button(names[i][0], names[i][1], UI.ORANGE if i == tab else UI.GREY, func() -> void: hud._open(shop(s, hud, i)), 28))
	var row := UI.hbox(14)
	match tab:
		0:
			for id: String in DB.tools:
				if DB.tools[id]["price"] > 0:
					row.add_child(_tool_card(id, s, hud))
		1:
			for id: String in DB.vehicles:
				row.add_child(_vehicle_card(id, s, hud))
		2:
			for id: String in DB.trailers:
				row.add_child(_trailer_card(id, s, hud))
		3:
			for id: String in DB.packs:
				if DB.packs[id]["price"] > 0:
					row.add_child(_pack_card(id, s, hud))
	return _frame("Tienda", "tienda", hud, UI.vbox(16, [tabs, row]))


static func _item_card(name: String, top: Control, stats: Array, btn: Button, w := 215) -> Control:
	var n := UI.label(name, 21, UI.INK, true)
	n.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	var v := UI.vbox(9, [top, n])
	for q: Control in stats:
		q.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		v.add_child(q)
	btn.size_flags_vertical = Control.SIZE_EXPAND | Control.SIZE_SHRINK_END
	btn.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	v.add_child(btn)
	var c := UI.card(UI.CREAM, 20, 14)
	c.custom_minimum_size = Vector2(w, 0)
	c.add_child(v)
	return c


static func _tool_card(id: String, s: Shop, hud: HUD) -> Control:
	var d: Dictionary = DB.tools[id]
	var dps: float = d["power"] / (d["rate"] if d["type"] == "axe" else 1.0)
	return _item_card(d["name"], UI.preview(id, Vector2(180, 130)), [
		UI.stat_bar("sierra", sqrt(dps / 26.0), UI.ORANGE), UI.hbox(8, [UI.icon("tronco", 22), UI.label("Ø %d cm" % roundi(d["cap"] * 100), 18)])],
		_price_button(d["price"], func() -> void:
			if s.buy_tool(id):
				hud.close_modal()))


static func _vehicle_card(id: String, s: Shop, hud: HUD) -> Control:
	var d: Dictionary = DB.vehicles[id]
	var bed: Vector3 = d["bed"][1]
	return _item_card(d["name"], UI.preview(id, Vector2(240, 150)), [
		UI.stat_bar("caja", bed.x * bed.y * bed.z / 46.0, UI.BLUE), UI.stat_bar("engranaje", d["engine"] / 42000.0, UI.ORANGE)] +
		([UI.hbox(8, [UI.icon("grua", 24, UI.GREEN), UI.label("Grúa", 18)])] if d.has("crane") else []),
		_price_button(d["price"], func() -> void:
			if s.buy_vehicle(id):
				hud.close_modal()
				Game.notify("Te espera en el aparcamiento", "camion")), 268)


static func _trailer_card(id: String, s: Shop, hud: HUD) -> Control:
	var d: Dictionary = DB.trailers[id]
	var bed: Vector3 = d["bed"][1]
	var fits := UI.vbox(0)
	for v: String in DB.vehicles:
		var yes: bool = id in DB.vehicles[v]["tows"]
		fits.add_child(UI.hbox(6, [UI.icon("ok" if yes else "cancelar", 20, UI.GREEN if yes else UI.RED), UI.label(DB.vehicles[v]["name"], 17, UI.INK if yes else UI.GREY)]))
	return _item_card(d["name"], UI.preview(id, Vector2(240, 150)), [UI.stat_bar("caja", bed.x * bed.y * bed.z / 53.0, UI.BLUE), fits],
		_price_button(d["price"], func() -> void:
			if s.buy_vehicle(id):
				hud.close_modal()
				Game.notify("Te espera detrás del aparcamiento: acerca marcha atrás y engancha", "remolque")), 268)


static func _pack_card(id: String, s: Shop, hud: HUD) -> Control:
	var d: Dictionary = DB.packs[id]
	var g := GridContainer.new()
	g.columns = 3
	g.add_theme_constant_override("h_separation", 12)
	g.add_theme_constant_override("v_separation", 8)
	for src: Dictionary in [DB.pieces, DB.prefabs]:
		for k: String in src:
			if src[k]["pack"] == id:
				g.add_child(UI.icon(src[k]["icon"], 40, UI.INK))
	return _item_card(d["name"], UI.icon(d["icon"], 92, UI.BLUE), [g], _price_button(d["price"], func() -> void:
		if s.buy_pack(id):
			hud._open(shop(s, hud, 3)), Game.packs.has(id)), 268)


static func _req_row(r: Array) -> Control:
	var l := UI.label(r[1], 24, UI.INK)
	l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return UI.hbox(14, [UI.icon(r[0], 34, UI.INK), l, UI.icon("ok" if r[2] else "cancelar", 34, UI.GREEN if r[2] else UI.RED)])


static func gate(g: ZoneGate, hud: HUD) -> Control:
	var v := UI.vbox(12)
	var all := true
	for r: Array in g.requirements():
		v.add_child(_req_row(r))
		all = all and r[2]
	if not g.is_bridge():
		var row := UI.hbox(18)
		for sp: String in DB.zones[g.def["zone"]]["mix"]:
			row.add_child(UI.hbox(6, [UI.icon(DB.species[sp]["icon"], 40, Color(DB.species[sp]["leaf"][0])), UI.label(DB.species[sp]["name"], 20)]))
		v.add_child(row)
	var go := UI.button("abierto", "Abrir", UI.GREEN if all else UI.GREY, func() -> void:
		if g.unlock():
			hud.close_modal())
	go.disabled = not all
	v.add_child(go)
	return _frame(g.title(), g.def.get("icon", "bosque"), hud, v, 480)


static func parcel(p: Parcel, hud: HUD) -> Control:
	var v := UI.vbox(14, [
		UI.hbox(14, [UI.icon("regla", 34), UI.label("%d × %d m" % [p.size.x * 2, p.size.y * 2], 24)]),
		UI.hbox(14, [UI.icon("fabrica", 34), UI.label("Construye aquí tu fábrica", 22)]),
		_price_button(p.def["price"], func() -> void:
			if p.buy():
				hud.close_modal())])
	return _frame(p.def["name"], "parcela", hud, v, 460)


static func storage(s: Storage, hud: HUD) -> Control:
	var list := UI.vbox(8)
	var sum := s.summary()
	if sum.is_empty():
		var e := UI.label("Vacío: mete madera por la entrada", 22, UI.GREY)
		list.add_child(e)
	for k: String in sum:
		var q: Dictionary = sum[k]
		var t := UI.label("%s · %s" % [DB.kinds[q["kind"]]["name"], DB.species[q["species"]]["name"]], 21)
		t.custom_minimum_size.x = 300
		var c := UI.label("×%d" % q["count"], 24, UI.INK, true)
		c.custom_minimum_size.x = 74
		var m := UI.label("%.2f m³" % q["volume"], 19, UI.GREY)
		m.custom_minimum_size.x = 92
		var take := func(n: int) -> void:
			s.withdraw(k, n)
			hud._open(storage(s, hud))
		list.add_child(UI.hbox(12, [UI.icon(DB.kinds[q["kind"]]["icon"], 36, UI.ORANGE), t, c, m, UI.button("soltar", "1", UI.BLUE, take.bind(1), 24), UI.button("soltar", "10", UI.BLUE, take.bind(10), 24)]))
	var sc := ScrollContainer.new()
	sc.custom_minimum_size = Vector2(720, 330)
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	sc.add_child(list)
	var auto := UI.button("flecha", "Salida continua", UI.GREEN if s.auto_out else UI.GREY, func() -> void:
		s.auto_out = not s.auto_out
		hud._open(storage(s, hud)), 28)
	return _frame("Almacén", "almacen", hud, UI.vbox(14, [sc, auto]))


## Todos los vehículos, dónde están y cuáles se pueden traer a la plaza.
static func parking(p: Parking, hud: HUD) -> Control:
	var list := UI.vbox(8)
	var minis := Node.new()
	list.add_child(minis)
	var vs: Array = p.get_tree().get_nodes_in_group("vehicle")
	vs.sort_custom(func(a: Vehicle, b: Vehicle) -> bool: return a.global_position.distance_to(p.global_position) < b.global_position.distance_to(p.global_position))
	for v: Vehicle in vs:
		if v is Trailer and v.tug:
			continue                 # va en la fila de su vehículo
		var vol := 0.0
		for w in v.cargo() + (v.trailer.cargo() if v.trailer else ([] as Array[WoodPiece])):
			vol += w.data.volume()
		var home := Parking.is_home(v)
		var no := "" if home else Parking.refusal(v, p.parcel)
		var state := UI.label("Vacío" if v.is_empty() else "Lleva %.1f m³" % vol, 19, UI.GREEN.darkened(0.25) if v.is_empty() else UI.ORANGE.darkened(0.15), true)
		var place := UI.label("Aparcado aquí" if home else "%s · a %d m" % [where(v.global_position), roundi(v.global_position.distance_to(p.global_position))], 18, UI.GREY)
		var txt := UI.vbox(-2, [UI.label(v.def["name"] + (" + %s" % v.trailer.def["name"] if v.trailer else ""), 22, UI.INK, true), UI.hbox(14, [state, place])])
		txt.custom_minimum_size.x = 430
		txt.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var act: Control
		if home or no != "":
			act = UI.label("" if home else no, 18, UI.RED)
			(act as Label).horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
			(act as Label).autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			(act as Label).vertical_alignment = VERTICAL_ALIGNMENT_CENTER
			if home:
				act = UI.icon("ok", 36, UI.GREEN)
				act.size_flags_horizontal = Control.SIZE_SHRINK_END
		else:
			act = UI.button("base", "Traer", UI.BLUE, func() -> void:
				var why := Parking.bring(v, p.parcel)
				if why != "":
					Game.notify(why, "aparcar", Color("ffd27a"))
					Sfx.ui("error", -6.0)
				hud._open(parking(p, hud)), 28)
		act.custom_minimum_size.x = 190
		list.add_child(UI.hbox(14, [UI.thumb(v.id, minis), txt, act]))
	if vs.is_empty():
		list.add_child(UI.label("Aún no tienes vehículos: cómpralos en la tienda", 22, UI.GREY))
	var sc := ScrollContainer.new()
	sc.custom_minimum_size = Vector2(800, clampf(vs.size() * 64.0, 90.0, 390.0))
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	sc.add_child(list)
	return _frame("Aparcamiento", "aparcar", hud, UI.vbox(12, [sc, UI.label("Solo se pueden traer los que van vacíos. Con remolque, a la plaza XL.", 18, UI.GREY)]))


## Qué vehículo de la parcela se pone ante el cargador.
static func dock(f: Feeder, hud: HUD) -> Control:
	var list := UI.vbox(10)
	var minis := Node.new()
	list.add_child(minis)
	for v in f.waiting().slice(0, 6):
		var vol := 0.0
		for w in v.cargo():
			vol += w.data.volume()
		var n := UI.label(v.def["name"] + (" + %s" % v.trailer.def["name"] if v.trailer else ""), 22, UI.INK, true)
		n.custom_minimum_size.x = 420
		list.add_child(UI.hbox(14, [UI.thumb(v.id, minis), UI.vbox(-2, [n, UI.label("Vacío" if vol == 0.0 else "Lleva %.1f m³" % vol, 19, UI.GREY)]),
			UI.button("camion", "Poner", UI.BLUE, func() -> void:
				hud.close_modal()
				hud._say_no(f.dock(v), "camion"), 28)]))
	return _frame("Cargador", "camion", hud, list)


## Nombre del sitio en el que está algo.
static func where(pos: Vector3) -> String:
	if GeoMap.in_base(pos):
		return "Junto a la tienda"
	var q: Parcel = Game.world.parcel_at(pos)
	return q.def["name"] if q else DB.zones[GeoMap.zone_at(Vector2(pos.x, pos.z))]["name"]


static func sorter(s: Sorter, hud: HUD) -> Control:
	var v := UI.vbox(12)
	var rows := [["arriba", UI.GOLD], ["izquierda", UI.BLUE], ["derecha", UI.GREEN]]
	for i in 3:
		var row := UI.hbox(8, [UI.icon(rows[i][0], 44, rows[i][1])])
		for o: String in Sorter.OPTIONS:
			var ic: String = {"any": "estrella", "hq": "grafico", "none": "cancelar"}.get(o, DB.kinds.get(o, {}).get("icon", "info"))
			row.add_child(UI.button(ic, "", UI.ORANGE if s.filters[i] == o else UI.GREY, func() -> void:
				s.filters[i] = o
				hud._open(sorter(s, hud)), 34))
		v.add_child(row)
	v.add_child(UI.hbox(8, [UI.icon("estrella", 24), UI.label("todo", 18), UI.icon("grafico", 24), UI.label("alta calidad", 18), UI.icon("cancelar", 24), UI.label("cerrado", 18)]))
	return _frame("Clasificadora", "filtro", hud, v)


static func _slider(ic: String, key: String, lo: float, hi: float) -> Control:
	var s := HSlider.new()
	s.min_value = lo
	s.max_value = hi
	s.step = 0.05
	s.value = Game.settings[key]
	s.custom_minimum_size = Vector2(280, 40)
	var g := GradientTexture2D.new()          # tirador grande, cómodo para el dedo
	g.width = 36
	g.height = 36
	g.fill = GradientTexture2D.FILL_RADIAL
	g.fill_from = Vector2(0.5, 0.5)
	g.fill_to = Vector2(1.0, 0.5)
	g.gradient = Gradient.new()
	g.gradient.offsets = [0.0, 0.88, 0.97]
	g.gradient.colors = [UI.ORANGE, UI.ORANGE, Color(UI.ORANGE, 0.0)]
	for k: String in ["grabber", "grabber_highlight"]:
		s.add_theme_icon_override(k, g)
	s.value_changed.connect(func(v: float) -> void:
		Game.settings[key] = v
		Game.apply_settings())
	return UI.hbox(14, [UI.icon(ic, 34), s])


static func _settings_box(hud: HUD, again: Callable) -> Control:
	var q := UI.hbox(8, [UI.icon("grafico", 34)])
	for i in 3:
		q.add_child(UI.button("", ["Baja", "Media", "Alta"][i], UI.ORANGE if Game.settings["quality"] == i else UI.GREY, func() -> void:
			Game.settings["quality"] = i
			Game.apply_settings()
			Game.save_settings()
			again.call()))
	return UI.vbox(16, [_slider("sonido", "volume", 0.0, 1.0), _slider("pajaro", "ambient", 0.0, 1.5), _slider("camara", "sensitivity", 0.3, 2.5), q,
		UI.button("mano", "Vibración", UI.GREEN if Game.settings["vibration"] else UI.GREY, func() -> void:
			Game.settings["vibration"] = not Game.settings["vibration"]
			Game.save_settings()
			Game.buzz(40)
			again.call(), 26),
		UI.button("info", "Datos de rendimiento", UI.GREEN if Game.settings["debug"] else UI.GREY, func() -> void:
			Game.settings["debug"] = not Game.settings["debug"]
			again.call(), 26)])


static func settings(hud: HUD) -> Control:
	return _frame("Ajustes", "ajustes", hud, _settings_box(hud, func() -> void: hud._open(settings(hud))))


static func pause(hud: HUD) -> Control:
	var left := _settings_box(hud, func() -> void: hud._open(pause(hud), true))
	var right := UI.vbox(12, [
		UI.button("continuar", "Continuar", UI.GREEN, hud.close_modal),
		UI.button("enderezar", "Volver a la cabaña", UI.BLUE, func() -> void:
			hud.close_modal()
			if Game.player.vehicle:
				Game.player.vehicle.exit()
			Game.player.hands.release()
			if hud.mode == "build":
				hud.stop_build()
			Game.player.teleport(GeoMap.ground(Vector3(-24, 0, 115)) + Vector3(0, 0.3, 0))),
		UI.button("info", "Ayuda", UI.BLUE, func() -> void: hud._open(help(hud), true)),
		UI.button("salir", "Menú de inicio", UI.ORANGE, func() -> void:
			Save.save_game()
			Game.running = false
			hud.get_tree().paused = false
			hud.get_tree().reload_current_scene())])
	return _frame("Pausa", "ajustes", hud, UI.hbox(40, [left, right]))


static func confirm_new(hud: HUD) -> Control:
	return _frame("¿Empezar de cero?", "reiniciar", hud, UI.vbox(16, [UI.label("Se borrará la partida guardada.", 22), UI.hbox(20, [
		UI.button("cancelar", "No", UI.GREY, hud.close_modal),
		UI.button("ok", "Sí, borrar", UI.RED, func() -> void:
			Main.new_game = true
			Main.skip_title = true
			Game.running = false
			hud.get_tree().paused = false
			hud.get_tree().reload_current_scene())])]))


static func help(hud: HUD) -> Control:
	var v := UI.vbox(10)
	for r: Array in [["hacha", "Mantén el botón naranja para talar o trocear. Toca el tronco para elegir el punto."],
			["mano", "Toca cualquier objeto para elegirlo. Arrástralo para moverlo y levanta el dedo para soltarlo."],
			["agarrar", "O cógelo en brazos con el botón verde y toca dónde quieres dejarlo."],
			["camion", "Junto a un vehículo, «Cargar» echa la madera a la caja y «A la cinta» la descarga. Mantenlos pulsados para seguir con toda."],
			["rama", "«Ramas» limpia el tronco más cercano de un toque; muévete para parar."],
			["salto", "Salta piedras y vallas con el botón azul."],
			["girar", "Gira e inclina lo que llevas. Lo muy pesado se arrastra por un extremo."],
			["remolque", "Da marcha atrás hasta el remolque y pulsa enganchar. Bájate para desengancharlo o hazlo parado."],
			["vender", "Aparca o deja la madera en la báscula. Cuanta más vendas de una vez, mayor es el extra: hasta un %d %%." % roundi(DB.bulk[-1][1] * 100)],
			["martillo", "En tu parcela, construye máquinas y conéctalas con cintas: la madera entra por el lado verde y sale por el rojo."],
			["mover", "Al construir, toca una estructura para elegirla y arrástrala para moverla. Pellizca para acercar la vista."],
			["almacen", "El almacén guarda la madera para siempre y aligera el juego."],
			["tronco", "La madera suelta lejos de tu base desaparece a los 25 minutos de juego."]]:
		v.add_child(UI.hbox(14, [UI.icon(r[0], 36, UI.ORANGE), UI.label(r[1], 20)]))
	return _frame("Ayuda", "info", hud, v)


static func credits(hud: HUD) -> Control:
	var t := "Sonidos: Kenney, OpenGameArt y Freesound (CC0)\nIconos: game-icons.net — Lorc, Delapouite y colaboradores (CC BY 3.0)\nIconos de interfaz: Tabler Icons (MIT)\nTipografía: Fredoka (SIL OFL 1.1)\nMotor: Godot Engine (MIT) con Jolt Physics (MIT)\nPersonajes, objetos y paisaje: hechos para este juego"
	return _frame("Créditos", "estrella", hud, UI.label(t, 20))


## Rótulo del juego en dos líneas; lo comparten la carga y el menú.
static func logo(size := 1.0) -> Control:
	var v := UI.vbox(int(-34 * size))
	for q: Array in [["LUMBER", 104, "ffd45c"], ["SIMULATOR", 62, "fff6e6"]]:
		var t := UI.label(q[0], int(q[1] * size), Color(q[2]), true)
		t.add_theme_color_override("font_outline_color", Color("5b3a24"))
		t.add_theme_constant_override("outline_size", int(30 * size))
		t.add_theme_color_override("font_shadow_color", Color("3f2716"))
		t.add_theme_constant_override("shadow_outline_size", int(30 * size))
		t.add_theme_constant_override("shadow_offset_x", 0)
		t.add_theme_constant_override("shadow_offset_y", int(8 * size))
		v.add_child(t)
	return v


static func title(hud: HUD, has_save: bool) -> Control:
	var c := Control.new()
	c.set_anchors_preset(Control.PRESET_FULL_RECT)
	var menu := UI.vbox(12)
	var add := func(icon: String, text: String, col: Color, cb: Callable, big := false) -> void:
		var x := UI.button(icon, text, col, cb, 44 if big else 32)
		x.add_theme_font_size_override("font_size", 34 if big else 25)
		x.add_theme_font_override("font", load("res://assets/fonts/fredoka-700.woff2"))
		x.custom_minimum_size = Vector2(350, 82 if big else 58)
		menu.add_child(x)
	add.call("continuar", "Continuar" if has_save else "Jugar", UI.GREEN, func() -> void: hud.leave_title(), true)
	if has_save:
		var mins := int(Game.playtime / 60.0)
		var info := UI.card(UI.DARK, 16, 6)
		info.add_child(UI.hbox(8, [UI.icon("monedas", 26, UI.GOLD), UI.label(Game.fmt(Game.money), 21, Color.WHITE, true), UI.label("   %d h %02d min" % [mins / 60, mins % 60], 19, Color.WHITE)]))
		info.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		menu.add_child(info)
		add.call("reiniciar", "Partida nueva", UI.ORANGE, func() -> void: hud._open(confirm_new(hud)))
	add.call("ajustes", "Ajustes", UI.BLUE, func() -> void: hud._open(settings(hud)))
	add.call("info", "Cómo jugar", UI.BLUE, func() -> void: hud._open(help(hud)))
	var row := UI.hbox(12)
	for q: Array in [["estrella", "Créditos", UI.BLUE, func() -> void: hud._open(credits(hud))], ["salir", "Salir", UI.RED, func() -> void: hud.get_tree().quit()]]:
		var x := UI.button(q[0], q[1], q[2], q[3], 26)
		x.custom_minimum_size = Vector2(169, 52)
		row.add_child(x)
	menu.add_child(row)
	var v := UI.vbox(18, [logo(), menu])
	v.set_anchors_preset(Control.PRESET_CENTER_LEFT)
	v.offset_left = 70
	v.grow_vertical = Control.GROW_DIRECTION_BOTH
	menu.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	c.add_child(v)
	var ver := UI.label("v" + Game.VERSION, 18, Color(1, 1, 1, 0.8))
	ver.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	ver.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	ver.grow_vertical = Control.GROW_DIRECTION_BEGIN
	ver.offset_right = -20
	ver.offset_bottom = -14
	c.add_child(ver)
	return c
