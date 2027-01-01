extends Node
## Batería de pruebas del juego real, sin ventana.
## Uso: godot --headless --path game --fixed-fps 60 res://tests/run_tests.tscn -- [filtro]

var main: Main
var ok := 0
var bad := 0
var _cur := ""


func _ready() -> void:
	var filter := Array(OS.get_cmdline_user_args())
	Save.path = "user://pruebas_%d.json" % OS.get_process_id()
	for m in get_method_list():
		var n: String = m["name"]
		if not n.begins_with("test_") or (not filter.is_empty() and not filter.any(func(f: String) -> bool: return f in n)):
			continue
		_cur = n.trim_prefix("test_")
		var t0 := Time.get_ticks_msec()
		var b0 := bad
		await fresh()
		await call(n)
		print("%s %-26s %d ms" % ["ok  " if bad == b0 else "MAL ", _cur, Time.get_ticks_msec() - t0])
	Save.erase()
	print("RESULTADO: %d comprobaciones correctas, %d fallidas" % [ok, bad])
	get_tree().quit(1 if bad else 0)


func check(c: bool, msg: String) -> void:
	if c:
		ok += 1
	else:
		bad += 1
		print("     ✗ %s: %s" % [_cur, msg])


func near(a: float, b: float, tol: float, msg: String) -> void:
	check(absf(a - b) <= tol, "%s (%.4f ≠ %.4f)" % [msg, a, b])


func secs(s: float) -> void:
	for i in ceili(s * 60.0):
		await get_tree().physics_frame


func fresh(keep_save := false) -> void:
	if main:
		main.queue_free()
		await get_tree().process_frame
		await get_tree().process_frame
	Main.skip_title = true
	Main.new_game = not keep_save
	main = load("res://src/main.tscn").instantiate()
	add_child(main)
	await secs(0.4)


func put(x: float, z: float, look := Vector3.INF) -> void:
	var p: Player = Game.player
	p.global_position = GeoMap.ground(Vector3(x, 0, z)) + Vector3(0, 0.15, 0)
	p.velocity = Vector3.ZERO
	if look.is_finite():
		p.face(look)


func log_at(pos: Vector3, len_ := 2.0, r := 0.12, sp := "pino", kind := "log") -> WoodPiece:
	return Game.wood.spawn(WoodData.make_log(sp, len_, r, r * 0.9, 1.0, kind), Transform3D(Basis(Vector3.RIGHT, PI * 0.5), pos))


func board_at(pos: Vector3, kind := "plank", len_ := 2.0, sp := "pino") -> WoodPiece:
	return Game.wood.spawn(WoodData.make_board(kind, sp, len_, 0.24, 0.07), Transform3D(Basis(Vector3.RIGHT, PI * 0.5), pos))


## Cuánto se meten dos troncos uno dentro del otro.
func overlap(a: WoodPiece, b: WoodPiece) -> float:
	var q := Geometry3D.get_closest_points_between_segments(a.axis_point(0.1), a.axis_point(a.data.length - 0.1), b.axis_point(0.1), b.axis_point(b.data.length - 0.1))
	return a.data.radius_at(a.axis_t(q[0])) + b.data.radius_at(b.axis_t(q[1])) - q[0].distance_to(q[1])


func give_parcel(id := "p_pinar") -> Parcel:
	Game.money = maxi(Game.money, 100000)
	for p: Parcel in Game.world.parcels:
		if p.id == id:
			p.buy()
			return p
	return null


func cell_pos(p: Parcel, x: int, y: int, h := 0.0) -> Vector3:
	return p.to_global(Vector3((x + 0.5) * 2.0, h, (y + 0.5) * 2.0))


## ------------------------------------------------------------- madera

func test_volumen_al_cortar() -> void:
	seed(7)
	for i in 300:
		var d := WoodData.make_log("roble", randf_range(0.6, 20), randf_range(0.1, 0.9), 0.1, 1.1)
		for k in randi() % 5:
			d.branches.append({"t": randf_range(0.2, d.length), "yaw": randf() * TAU, "pitch": 1.0, "len": 1.5, "r0": 0.06, "r1": 0.03})
		var s := d.split(randf_range(0.2, d.length - 0.2))
		if absf(s[0].volume() + s[1].volume() - d.volume()) > 1e-6 or s[0].branches.size() + s[1].branches.size() != d.branches.size():
			check(false, "no conserva volumen/ramas en el caso %d" % i)
			return
	check(true, "")
	var a := WoodData.make_log("nogal", 3.0, 0.3, 0.2, 1.07)
	a.branches.append({"t": 1.0, "yaw": 1.0, "pitch": 0.9, "len": 1.2, "r0": 0.05, "r1": 0.03})
	var b := WoodData.from_dict(JSON.parse_string(JSON.stringify(a.to_dict())))
	near(a.volume(), b.volume(), 1e-6, "el JSON conserva el volumen")
	check(a.value() == b.value() and b.branches.size() == 1, "el JSON conserva valor y ramas")


func test_troceado_no_regala() -> void:
	# trocear en rodajas nunca puede aumentar el valor total de forma apreciable
	var d := WoodData.make_log("pino", 6.0, 0.16, 0.10)
	var v := 0
	var rest := d
	for i in 12:
		var s := rest.split(0.48)
		v += s[0].value()
		rest = s[1]
	check(v + rest.value() <= d.value() + 6, "rodajas %d > tronco %d" % [v + rest.value(), d.value()])


func test_ciclo_talar_vender() -> void:
	var p: Player = Game.player
	check(p.tool_id() == "", "se empieza sin herramienta en la mano")
	var axe: ToolItem = get_tree().get_first_node_in_group("tool_item")
	check(axe != null, "hay un hacha en la cabaña")
	put(axe.global_position.x + 0.8, axe.global_position.z)
	await secs(0.3)
	axe.interact()
	await secs(0.3)
	check(p.tool_id() == "hacha_vieja", "recoge el hacha")
	var tree: ForestTree = null
	for t: ForestTree in Game.world.trees:
		if t.species == "pino" and t.data.r0 < 0.17:
			tree = t
			break
	var vol := tree.data.volume()
	put(tree.global_position.x + 1.1, tree.global_position.z, tree.global_position)
	await secs(0.5)
	check(p.hands.target == tree, "enfoca el árbol de delante")
	var t := 0.0
	while tree.state == ForestTree.State.STANDING and t < 30.0:
		p.hands.set_working(true)
		await secs(0.1)
		t += 0.1
	check(tree.state == ForestTree.State.STUMP, "el árbol cae")
	check(t > 1.5 and t < 15.0, "talar un pino tarda %.1f s" % t)
	p.hands.set_working(false)
	var trunk: WoodPiece = null
	for w in Game.wood.pieces:
		trunk = w
	check(trunk != null, "aparece el tronco físico")
	if trunk == null:
		return
	near(trunk.data.volume() + PI * tree.stump_h * pow(tree.data.radius_at(tree.stump_h * 0.5), 2), vol, vol * 0.03, "tronco + tocón = árbol")
	await secs(4.0)
	check(trunk.linear_velocity.length() < 0.6, "el tronco se asienta (v=%.2f)" % trunk.linear_velocity.length())
	check(trunk.global_position.y > GeoMap.height(trunk.global_position.x, trunk.global_position.z) - 0.1, "no se hunde en el terreno")
	# trocear por donde está el jugador
	var n0: int = Game.wood.pieces.size()
	var at := trunk.axis_point(2.0)
	put(at.x + 0.9, at.z + 0.2, at)
	await secs(0.4)
	t = 0.0
	while Game.wood.pieces.size() == n0 and t < 20.0:
		p.hands.set_working(true)
		await secs(0.1)
		t += 0.1
	check(Game.wood.pieces.size() == n0 + 1, "un corte crea una pieza más (%.1f s)" % t)
	p.hands.set_working(false)
	# coger y llevar a la báscula
	await secs(0.5)
	check(p.hands.can_grab(), "hay algo que coger")
	p.hands.grab()
	check(p.hands.is_holding(), "coge la pieza")
	await secs(0.8)
	var sp: Vector3 = Game.world.sale.global_position
	var held: WoodPiece = p.hands.held
	if held:
		check(p.global_position.distance_to(held.global_position) < 5.0, "la pieza acompaña")
		p.hands.release()
		held.global_position = sp + Vector3(0, 1, 0)
	await secs(1.5)
	var m := Game.money
	var expect := held.data.value()
	Game.world.sale.sell()
	check(Game.money == m + expect, "cobra exactamente el valor mostrado")
	await secs(1.0)
	check(Game.tutorial >= 5, "el tutorial avanza (paso %d)" % Game.tutorial)


func test_corte_en_union() -> void:
	var g := GeoMap.ground(Vector3(0, 0, 60))
	var d := WoodData.make_log("roble", 4.0, 0.2, 0.15)
	d.branches.append({"t": 2.0, "yaw": 0.5, "pitch": 1.0, "len": 1.6, "r0": 0.07, "r1": 0.04})
	var v := d.volume()
	var p: WoodPiece = Game.wood.spawn(d, Transform3D(Basis(Vector3.RIGHT, PI * 0.5), g + Vector3(0, 1, 0)))
	var out := p.cut_at(2.05)
	check(out.size() == 2 and out[0].data.length == 4.0 and out[0].data.branches.is_empty(), "cortar en la unión separa la rama y deja entero el tronco")
	check(out[1].data.kind == "branch", "la rama es una rama")
	near(out[0].data.volume() + out[1].data.volume(), v, 1e-6, "volumen")
	await secs(1.0)


func test_herramienta_insuficiente() -> void:
	Game.player.take_tool("hacha_vieja")
	var tree: ForestTree = null
	for t: ForestTree in Game.world.trees:
		if t.species == "secuoya":
			tree = t
			break
	put(tree.global_position.x + tree.data.r0 + 1.0, tree.global_position.z, tree.global_position)
	await secs(0.5)
	Game.player.hands.set_working(true)
	await secs(2.0)
	check(tree.state == ForestTree.State.STANDING and tree.cut_done == 0.0, "el hacha vieja no corta una secuoya")


func test_motosierra() -> void:
	Game.player.take_tool("motosierra_pro")
	var tree: ForestTree = null
	for t: ForestTree in Game.world.trees:
		if t.species == "secuoya":
			tree = t
			break
	put(tree.global_position.x + tree.data.r0 + 0.9, tree.global_position.z, tree.global_position)
	await secs(0.5)
	Game.player.hands.set_working(true)
	var t := 0.0
	while tree.state == ForestTree.State.STANDING and t < 40:
		await secs(0.2)
		t += 0.2
	check(tree.state == ForestTree.State.STUMP, "la motosierra pro tala una secuoya")
	check(t > 1.0 and t < 14.0, "tarda %.1f s" % t)
	Game.player.hands.set_working(false)
	await secs(3.0)
	Game.player.hands.grab()
	check(not Game.player.hands.is_holding(), "un tronco gigante no se coge a mano")


func test_agarre_y_peso() -> void:
	var g := GeoMap.ground(Vector3(0, 0, 60))
	put(0, 62, g)
	Game.camera.yaw = 0.0
	var a := log_at(g + Vector3(0, 0.3, 0.4), 1.8, 0.10)
	await secs(0.6)
	Game.player.hands.grab()
	await secs(1.0)
	check(a.held, "coge un tronco pequeño")
	check(a.global_position.y - GeoMap.height(a.global_position.x, a.global_position.z) > 0.25, "queda suspendido")
	var z0 := Game.player.global_position.z
	for i in 180:
		Game.player.move_input = Vector2(0, -1)
		Input.action_press("arriba")
		await get_tree().physics_frame
	Input.action_release("arriba")
	check(z0 - Game.player.global_position.z > 6.0, "camina con él %.1f m en 3 s" % (z0 - Game.player.global_position.z))
	check(a.held and a.global_position.distance_to(Game.player.global_position) < 4.0, "el tronco le sigue")
	Game.player.hands.release()
	await secs(1.5)
	check(a.linear_velocity.length() < 0.4 and a.global_position.y < g.y + 3.0, "al soltarlo cae y se para")
	# pesado: se arrastra
	put(20, 62, Vector3(20, 0, 60))
	var b := log_at(GeoMap.ground(Vector3(20, 0, 60)) + Vector3(0, 0.5, 0), 4.0, 0.33, "roble")
	await secs(0.6)
	Game.player.hands.grab()
	await secs(0.5)
	check(b.held, "un tronco de %d kg se puede agarrar" % b.mass)
	check(b.global_position.y - GeoMap.height(b.global_position.x, b.global_position.z) < 1.1, "pero no se levanta entero")
	Game.player.hands.release()


func test_contenido_del_mundo() -> void:
	var n := {}
	for t: ForestTree in Game.world.trees:
		var z: String = GeoMap.zone_at(Vector2(t.position.x, t.position.z))
		if not n.has(z):
			n[z] = {}
		n[z][t.species] = n[z].get(t.species, 0) + 1
	for z: String in DB.zones:
		var total := 0
		for s: String in n[z]:
			total += n[z][s]
		check(total >= DB.zones[z]["count"] * 0.95, "%s: %d árboles" % [z, total])
		for s: String in DB.zones[z]["mix"]:
			var share := float(n[z].get(s, 0)) / total
			check(absf(share - DB.zones[z]["mix"][s]) < 0.15, "%s: %d %% de %s" % [z, roundi(share * 100), s])
	# cada zona tiene madera que la herramienta exigida para entrar puede cortar
	for z: String in DB.zones:
		var cap: float = DB.zones[z].get("cap", DB.tools["hacha_vieja"]["cap"])
		var can := 0
		for t: ForestTree in Game.world.trees:
			if GeoMap.zone_at(Vector2(t.position.x, t.position.z)) == z and t.data.radius_at(1.5) * 2.0 <= cap:
				can += 1
		check(can >= 12, "%s: %d árboles al alcance de la herramienta exigida" % [z, can])


## ------------------------------------------------------------- economía

func test_tienda() -> void:
	Game.money = 100
	check(not Game.world.shop.buy_tool("hacha_acero"), "sin dinero no se compra")
	Game.money = 50000
	check(Game.world.shop.buy_tool("hacha_acero"), "compra herramienta")
	check(Game.money == 50000 - DB.tools["hacha_acero"]["price"], "cobra el precio")
	check(Game.world.shop.buy_vehicle("camioneta"), "compra vehículo")
	await secs(2.0)
	var v: Vehicle = get_tree().get_first_node_in_group("vehicle")
	check(v != null and v.global_basis.y.y > 0.95, "el vehículo aparece derecho")
	check(Game.player.tool_id() == "hacha_acero", "la herramienta comprada queda equipada")
	check(Game.world.shop.buy_tool("hacha_forestal") and Game.player.tool_id() == "hacha_forestal", "la segunda ocupa el otro hueco")
	check(Game.player.tools.has("hacha_acero"), "sin perder la primera")
	check(Game.world.shop.buy_tool("motosierra"), "con las manos llenas también se puede comprar")
	await secs(1.0)
	var shop: Shop = Game.world.shop
	var saw: ToolItem = null
	for t: ToolItem in get_tree().get_nodes_in_group("tool_item"):
		if t.id == "motosierra":
			saw = t
	check(saw != null and not Game.player.tools.has("motosierra"), "y queda como objeto en el mundo")
	var l := shop.to_local(saw.global_position)
	check(l.z < -4.0 and l.z > -7.0 and absf(saw.global_position.y - GeoMap.height(saw.global_position.x, saw.global_position.z)) < 0.5, "en el suelo, separada del mostrador (%.1v)" % l)
	check(shop.interact_pos().distance_to(saw.global_position) > 2.5 and Game.player.hands.selected == saw, "y ya seleccionada")
	check(Game.world.shop.buy_pack("taller") and Game.packs.has("taller"), "compra planos")
	check(not Game.world.shop.buy_pack("taller"), "no se compran dos veces")


func test_accesos() -> void:
	var g: ZoneGate = null
	for q: ZoneGate in get_tree().get_nodes_in_group("gate"):
		if q.id == "g_abedular":
			g = q
	Game.money = 100000
	check(not g.unlock(), "exige volumen y herramienta además de dinero")
	Game.add_stat("sold_volume", 5.0)
	Game.player.take_tool("hacha_acero")
	await secs(0.2)
	check(g.unlock(), "se abre al cumplir los requisitos")
	check(Game.zones.has("abedular") and g.opened, "zona abierta")


func test_barreras_cierran() -> void:
	# caminar contra cada acceso cerrado no permite pasar
	for g: ZoneGate in get_tree().get_nodes_in_group("gate"):
		var f := -g.global_basis.z
		for side: float in [1.0, -1.0]:
			var p: Vector3 = g.global_position + f * side * 4.0
			put(p.x, p.z)
			await secs(0.2)
			var d := -f * side
			Game.camera.yaw = atan2(-d.x, -d.z)
			Input.action_press("arriba")
			await secs(2.5)
			Input.action_release("arriba")
			var rel: float = (Game.player.global_position - g.global_position).dot(f) * side
			check(rel > -0.6, "%s se cruza cerrado (lado %d, %.1f)" % [g.id, side, rel])


## ------------------------------------------------------------- vehículos

func test_conducir_y_carga() -> void:
	var g := GeoMap.ground(Vector3(0, 0, 100))
	for vid: String in DB.vehicles:
		var v := Vehicle.create(vid)
		Game.world.add_child(v)
		v.global_transform = Transform3D(Basis(Vector3.UP, PI * 0.5), GeoMap.ground(Vector3(20, 0, 82)) + Vector3(0, 1.0, 0))
		await secs(2.0)
		check(v.global_basis.y.y > 0.97, "%s: estable parado" % vid)
		var bed: Vector3 = v.def["bed"][0]
		var logs: Array[WoodPiece] = []
		var ll: float = v.def["bed"][1].z * 0.72
		for i in 6:
			var w: WoodPiece = Game.wood.spawn(WoodData.make_log("pino", ll, 0.14, 0.13), v.global_transform * Transform3D(Basis(Vector3.RIGHT, PI * 0.5), bed + Vector3(-0.45 + 0.45 * (i % 3), 0.1 + 0.34 * (i / 3), 0)))
			logs.append(w)
			await secs(0.2)
		await secs(1.5)
		check(v.cargo().size() == 6, "%s: lleva %d/6 troncos" % [vid, v.cargo().size()])
		put(v.global_position.x, v.global_position.z + 4)
		v.enter(Game.player)
		var p0 := v.global_position
		var top := 0.0
		for i in 300:
			Input.action_press("arriba")
			await get_tree().physics_frame
			top = maxf(top, v.speed_forward())
		Input.action_release("arriba")
		check(top > 5.0 and top < 17.0, "%s: alcanza %.1f m/s" % [vid, top])
		check(p0.distance_to(v.global_position) > 14.0, "%s: recorre %.1f m" % [vid, p0.distance_to(v.global_position)])
		Input.action_press("abajo")
		var tb := 0.0
		while v.speed_forward() > 0.5 and tb < 6.0:
			await secs(0.1)
			tb += 0.1
		Input.action_release("abajo")
		check(tb < 4.0, "%s: frena en %.1f s" % [vid, tb])
		await secs(1.0)
		check(v.global_basis.y.y > 0.9, "%s: no vuelca" % vid)
		check(v.cargo().size() >= 5, "%s: conserva la carga (%d/6)" % [vid, v.cargo().size()])
		v.exit()
		await secs(0.3)
		check(Game.player.vehicle == null and Game.player.global_position.distance_to(v.global_position) < 8.0, "%s: sale al lado" % vid)
		for w in logs:
			Game.wood.remove(w)
		v.queue_free()
		await secs(0.1)


## Un camión cargado recorre cada camino con piloto automático: valida pendientes, puertas y puente.
func test_rutas_en_camion() -> void:
	await _routes("camion")


func _routes(vid: String, tid := "") -> void:
	for z: String in DB.zones:
		Game.zones[z] = true
	for g: ZoneGate in get_tree().get_nodes_in_group("gate"):
		Game.gates[g.id] = true
		g.refresh(false)
	for road: Array in GeoMap.ROADS:
		var pts: Array = road.slice(2) if road.size() > 10 else road
		var v := Vehicle.create(vid)
		Game.world.add_child(v)
		var d: Vector2 = (pts[1] - pts[0]).normalized()
		var s: Vector2 = pts[0] + d * 2.0
		put(s.x + 4.0, s.y)
		await secs(0.1)
		v.global_transform = Transform3D(Basis(Vector3.UP, atan2(-d.x, -d.y)), GeoMap.ground(Vector3(s.x, 0, s.y)) + Vector3(0, 0.6, 0))
		for i in 6:
			Game.wood.spawn(WoodData.make_log("roble", 4.4, 0.18, 0.16), v.global_transform * Transform3D(Basis(Vector3.RIGHT, PI * 0.5), v.def["bed"][0] + Vector3(-0.5 + 0.5 * (i % 3), 0.1 + 0.42 * (i / 3), 0)))
		var tr: Trailer = null
		if tid != "":
			tr = Vehicle.create(tid)
			Game.world.add_child(tr)
			tr.global_transform = v.global_transform
			tr.global_position += v.hitch_point() - tr.coupler()
			tr.hitch(v, true)
			await secs(0.3)
			for i in 6:
				Game.wood.spawn(WoodData.make_log("roble", 4.4, 0.18, 0.16), tr.global_transform * Transform3D(Basis(Vector3.RIGHT, PI * 0.5), tr.def["bed"][0] + Vector3(-0.5 + 0.5 * (i % 3), 0.0 + 0.42 * (i / 3), 0)))
		await secs(1.5)
		v.enter(Game.player)
		var k := 1
		var t := 0.0
		while k < pts.size() and t < 90.0:
			var p := Vector2(v.global_position.x, v.global_position.z)
			if p.distance_to(pts[k]) < 6.0:
				k += 1
				continue
			var l := v.to_local(Vector3(pts[k].x, v.global_position.y, pts[k].y))
			var a := atan2(l.x, -l.z)
			var want := 5.0 if absf(a) > 0.5 else 9.0
			Game.hud._joy_vec = Vector2(clampf(a * 1.8, -1, 1), 0)
			Game.hud._ctl = {"gas": v.speed_forward() < want, "brake": v.speed_forward() > want + 2.5}
			await get_tree().physics_frame
			t += 1.0 / 60.0
		check(k == pts.size(), "ruta %s → %s: llega al punto %d de %d (en %.0v)" % [pts[0], pts[-1], k, pts.size(), v.global_position])
		check(v.cargo().size() >= 5, "ruta %s → %s: conserva %d/6 troncos" % [pts[0], pts[-1], v.cargo().size()])
		if tr:
			check(tr.tug == v and tr.cargo().size() >= 5, "ruta %s → %s: el remolque conserva %d/6 troncos" % [pts[0], pts[-1], tr.cargo().size()])
			tr.queue_free()
		v.exit()
		Game.wood.clear()
		v.queue_free()
		await secs(0.1)


func test_agua() -> void:
	# ni a pie ni en vehículo se puede quedar atrapado en el lago o el mar
	for q: Array in [[Vector2(20, 30), Vector2(20, -5)], [Vector2(0, 125), Vector2(0, 175)]]:
		var a := GeoMap.ground(Vector3(q[0].x, 0, q[0].y))
		var d: Vector2 = (q[1] - q[0]).normalized()
		put(a.x, a.z)
		Game.camera.yaw = atan2(-d.x, -d.y)
		Input.action_press("arriba")
		await secs(8.0)
		Input.action_release("arriba")
		check(Game.player.global_position.y > GeoMap.WATER_Y - 1.0, "a pie hacia %s no se hunde (y=%.2f)" % [q[1], Game.player.global_position.y])
		var v := Vehicle.create("camioneta")
		Game.world.add_child(v)
		v.global_transform = Transform3D(Basis(Vector3.UP, atan2(-d.x, -d.y)), a + Vector3(0, 0.6, 0))
		await secs(1.0)
		v.enter(Game.player)
		Input.action_press("arriba")
		await secs(8.0)
		Input.action_release("arriba")
		check(v.global_position.y > GeoMap.WATER_Y - 1.0, "la camioneta hacia %s no se hunde (y=%.2f)" % [q[1], v.global_position.y])
		Input.action_press("abajo")
		var p0 := v.global_position
		await secs(4.0)
		Input.action_release("abajo")
		check(p0.distance_to(v.global_position) > 3.0, "y puede volver marcha atrás (%.1f m)" % p0.distance_to(v.global_position))
		v.exit()
		v.queue_free()
		await secs(0.1)


func walls() -> StaticBody3D:
	return Game.world.get_node("Limites")


## Empuja contra cada límite, a pie y en vehículo, en muchos puntos y en diagonal: ni se cruza ni se sube.
func test_limites_a_pie() -> void:
	var p: Player = Game.player
	seed(3)
	var spots := limit_spots(26)
	for q: Array in spots:
		put(q[0].x, q[0].y)
		var d: Vector2 = -(q[1] as Vector2)
		d = d.rotated(randf_range(-0.7, 0.7))
		Game.camera.yaw = atan2(-d.x, -d.y)
		await secs(0.1)
		Input.action_press("arriba")
		var up := 0.0
		for i in 150:
			await get_tree().physics_frame
			up = maxf(up, p.global_position.y - GeoMap.height(p.global_position.x, p.global_position.z))
		Input.action_release("arriba")
		var l: float = GeoMap.limit_dist(Vector2(p.global_position.x, p.global_position.z))[0]
		check(l > 0.2, "límite junto a %.0v: queda a %.2f m" % [q[0], l])
		check(up < 0.75, "límite junto a %.0v: se eleva %.2f m" % [q[0], up])


## [punto a 2,5 m del límite, dirección de salida]
func limit_spots(n: int) -> Array:
	var out := []
	var bs := GeoMap.barriers()
	while out.size() < n:
		var p: Vector2
		var k := out.size() % (bs.size() + 1)
		if k == bs.size():
			p = GeoMap.LAKE + Vector2.from_angle(randf() * TAU) * (GeoMap.LAKE_R + 1.0)
		else:
			var b: Array = bs[k]
			var v: Vector2 = (b[2] as Vector2).orthogonal() * (1.0 if randf() < 0.5 else -1.0)
			p = b[0] + b[2] * b[1].x * randf_range(-0.95, 0.95) + v * (b[1].y + 1.0)
		var l := GeoMap.limit_dist(p)
		if absf(p.x) > GeoMap.LIMIT or p.y < -GeoMap.LIMIT or p.y > GeoMap.SEA_Z or l[0] < 0.8 or absf(p.x) < 4.0:
			if k < bs.size() and bs[k][1].y < 1.0:
				bs.remove_at(k)           # las barandillas del puente tienen su propia prueba
			continue
		out.append([p + l[1] * 1.5, l[1]])
	return out


func test_limites_en_vehiculo() -> void:
	seed(9)
	for q: Array in limit_spots(9):
		var ids := ["camioneta", "camion"]
		var v := Vehicle.create(ids[randi() % 2])
		Game.world.add_child(v)
		var c: Vector2 = q[0] + q[1] * 9.0
		var d: Vector2 = -(q[1] as Vector2)
		put(c.x + 3.0, c.y)
		await secs(0.05)
		v.global_transform = Transform3D(Basis(Vector3.UP, atan2(-d.x, -d.y)), GeoMap.ground(Vector3(c.x, 0, c.y)) + Vector3(0, 0.7, 0))
		await secs(0.6)
		v.enter(Game.player)
		Input.action_press("arriba")
		await secs(3.5)
		Input.action_release("arriba")
		var l: float = GeoMap.limit_dist(Vector2(v.global_position.x, v.global_position.z))[0]
		check(l > 0.3 and v.global_basis.y.y > 0.7, "%s contra el límite en %.0v: a %.1f m, vertical %.2f" % [v.id, q[0], l, v.global_basis.y.y])
		v.exit()
		check(GeoMap.is_inside(Game.player.global_position), "y al bajar se queda dentro")
		v.queue_free()
		await secs(0.05)


## Ni trepando por una pila de troncos pegada al muro se pasa al otro lado.
func test_limites_rectos_y_altos() -> void:
	for cs: CollisionShape3D in walls().get_children():
		var up := cs.global_basis.y
		check(up.is_equal_approx(Vector3.UP), "los muros son verticales")
		if cs.shape is BoxShape3D:
			check(cs.global_position.y + cs.shape.size.y * 0.5 > 60.0, "y mucho más altos que cualquier pila")
	var x := GeoMap.LIMIT - 1.2
	put(x - 6.0, 0)
	for i in 6:
		var w := log_at(GeoMap.ground(Vector3(x, 0, -2.0)) + Vector3(-1.4 + 0.5 * i, 0.05 + 0.32 * i, 0), 4.0, 0.25)
		w.freeze = true
	await secs(0.3)
	put(x - 3.5, -2)
	Game.camera.yaw = -PI * 0.5
	Input.action_press("arriba")
	for i in 18:
		await secs(0.17)
	Input.action_release("arriba")
	var p: Vector3 = Game.player.global_position
	check(p.y > GeoMap.height(p.x, p.z) + 1.0, "sube por la pila (%.1f m)" % (p.y - GeoMap.height(p.x, p.z)))
	check(p.x < GeoMap.LIMIT, "pero no pasa por encima del muro (x=%.2f)" % p.x)
	# un tronco lanzado contra el muro tampoco sale
	var w := log_at(Vector3(x - 1.0, p.y + 6.0, 6.0), 1.5, 0.1)
	w.linear_velocity = Vector3(25, 3, 0)
	await secs(2.0)
	check(w.global_position.x < GeoMap.LIMIT + 0.3, "la madera tampoco sale (x=%.2f)" % w.global_position.x)


func test_relieve() -> void:
	var sl := []
	var road := []
	for z in range(-158, 148, 2):
		for x in range(-158, 159, 2):
			var p := Vector2(x, z)
			if GeoMap.limit_dist(p)[0] < 1.0:
				continue
			var a := rad_to_deg(GeoMap.normal(x, z).angle_to(Vector3.UP))
			sl.append(a)
			if GeoMap.road_dist(p) < 2.0:
				road.append(a)
	sl.sort()
	road.sort()
	check(sl[sl.size() / 2] > 5.0, "hay relieve: pendiente mediana %.1f°" % sl[sl.size() / 2])
	check(sl[int(sl.size() * 0.995)] < 38.0, "todo se puede andar: 99,5 %% por debajo de %.1f°" % sl[int(sl.size() * 0.995)])
	check(road[int(road.size() * 0.98)] < 13.0, "caminos suaves: 98 %% por debajo de %.1f°" % road[int(road.size() * 0.98)])


## ------------------------------------------------------------- manipular con el dedo

func at_screen(p: Vector3) -> Vector2:
	return Game.camera.cam.unproject_position(p)


func drag(i: int, pos: Vector2) -> void:
	var e := InputEventScreenDrag.new()
	e.index = i
	e.position = pos
	e.relative = pos - Game.hud._touch_pos.get(i, pos)
	Game.hud._input(e)


func view(yaw := 0.0, pitch := 0.75, dist := 8.0) -> void:
	Game.camera.yaw = yaw
	Game.camera.pitch = pitch
	Game.camera.distance = dist
	Game.camera._dist = dist
	Game.camera.snap()
	await secs(0.4)


func test_tocar_y_arrastrar() -> void:
	var h: Hands = Game.player.hands
	put(6, 62)
	await view()
	var a := log_at(GeoMap.ground(Vector3(7.6, 0, 60.4)) + Vector3(0, 0.3, 0), 1.8, 0.1)
	await secs(1.0)
	# tocar selecciona
	touch(3, at_screen(a.global_position), true)
	await secs(0.05)
	touch(3, at_screen(a.global_position), false)
	await secs(0.2)
	check(h.selected == a and not h.is_holding(), "un toque lo selecciona sin cogerlo")
	# arrastrar lo mueve adonde va el dedo y lo suelta allí
	for goal: Vector3 in [Vector3(3.6, 0, 60.0), Vector3(8.6, 0, 63.4), Vector3(5.0, 0, 58.6)]:
		var from := at_screen(a.global_position)
		touch(3, from, true)
		var to := at_screen(GeoMap.ground(goal))
		for k in 20:
			drag(3, from.lerp(to, (k + 1) / 20.0))
			await secs(0.03)
		check(h.is_holding() and h.dragging, "al arrastrar lo coge")
		await secs(0.7)
		var y := a.global_position.y - GeoMap.height(a.global_position.x, a.global_position.z)
		check(y > 0.1 and y < 1.2, "queda sobre el suelo, no flotando delante (%.2f m)" % y)
		touch(3, to, false)
		check(not h.is_holding(), "al levantar el dedo lo suelta")
		await secs(1.0)
		var e := Vector2(a.global_position.x - goal.x, a.global_position.z - goal.z).length()
		check(e < 0.9, "queda donde se señaló (error %.2f m)" % e)
		check(h.selected == a, "y sigue seleccionado")
	# en zona vacía el mismo gesto mueve la cámara
	var yaw := Game.camera.yaw as float
	touch(3, Vector2(1000, 200), true)
	for k in 10:
		drag(3, Vector2(1000 + 8 * k, 200))
	touch(3, Vector2(1080, 200), false)
	check(absf(Game.camera.yaw - yaw) > 0.2 and not h.is_holding(), "fuera de los objetos se gira la cámara")


func test_llevar_y_colocar() -> void:
	var h: Hands = Game.player.hands
	var v := Vehicle.create("camioneta")
	Game.world.add_child(v)
	v.global_transform = Transform3D(Basis(Vector3.UP, 0.0), GeoMap.ground(Vector3(20, 0, 82)) + Vector3(0, 0.6, 0))
	put(23.2, 84.0)
	await secs(1.5)
	await view(PI * 0.35, 0.8, 8.0)
	var a := log_at(GeoMap.ground(Vector3(24.0, 0, 85.5)) + Vector3(0, 0.3, 0), 1.7, 0.1)
	await secs(1.0)
	h.select(a)
	check(h.grab(a), "lo coge en brazos")
	await secs(0.8)
	h.rotate_held()
	var ax0 := a.global_basis.y
	await secs(0.8)
	check(ax0.angle_to(a.global_basis.y) > 0.4, "gira al pulsar")
	h.tilt_held()
	h.tilt_held()
	await secs(1.0)
	check(absf(a.global_basis.y.y) > 0.85, "se puede poner de pie (%.2f)" % absf(a.global_basis.y.y))
	h.tilt_held()
	h._yaw = 0.0
	await secs(0.8)
	# tocar la caja del vehículo lo deja dentro
	h.tap(at_screen(v.global_transform * Vector3(0.1, 0.82, 1.2)))
	await secs(2.5)
	check(not h.is_holding() and v.carries(a.global_position), "tocar la caja lo coloca dentro (%.1v)" % v.to_local(a.global_position))
	# y se puede volver a sacar arrastrándolo
	touch(4, at_screen(a.global_position), true)
	await secs(0.4)
	check(h.is_holding(), "mantener pulsado lo coge de la caja")
	var to := at_screen(GeoMap.ground(Vector3(24.2, 0, 82.0)))
	for k in 20:
		drag(4, at_screen(a.global_position).lerp(to, (k + 1) / 20.0))
		await secs(0.05)
	await secs(0.8)
	touch(4, to, false)
	await secs(1.0)
	check(not v.carries(a.global_position), "y vuelve al suelo (%.1v)" % v.to_local(a.global_position))


func test_herramientas_tactil() -> void:
	var h: Hands = Game.player.hands
	put(6, 62)
	await view()
	Game.player.take_tool("hacha_acero")
	Game.player.drop_tool()
	await secs(1.2)
	var t: ToolItem = null
	for x: ToolItem in get_tree().get_nodes_in_group("tool_item"):
		if x.id == "hacha_acero":
			t = x
	check(t != null and Game.player.tool_id() == "", "soltar deja la herramienta en el suelo")
	var s := at_screen(t.global_position + t.grab_axis() * 0.3)
	touch(3, s, true)
	await secs(0.05)
	touch(3, s, false)
	await secs(0.2)
	check(h.selected == t, "se selecciona tocándola")
	var to := at_screen(GeoMap.ground(Vector3(8.0, 0, 60.5)))
	touch(3, s, true)
	for k in 15:
		drag(3, s.lerp(to, (k + 1) / 15.0))
		await secs(0.04)
	await secs(0.6)
	touch(3, to, false)
	await secs(0.8)
	check(Vector2(t.global_position.x - 8.0, t.global_position.z - 60.5).length() < 1.2, "se mueve como cualquier objeto (%.1v)" % t.global_position)
	h.tap(at_screen(t.global_position))
	await secs(0.2)
	if Game.player.tool_id() == "":
		h.tap(at_screen(t.global_position))
	await secs(0.2)
	check(Game.player.tool_id() == "hacha_acero", "otro toque la equipa")


func test_seleccion_a_distancia() -> void:
	var h: Hands = Game.player.hands
	put(0, 70)
	await view(0.0, 0.5, 9.0)
	var a := log_at(GeoMap.ground(Vector3(2, 0, 58)) + Vector3(0, 0.3, 0), 2.0, 0.15)
	await secs(0.8)
	h.tap(at_screen(a.global_position))
	check(h.selected == a and not h.in_reach(a), "se puede seleccionar algo lejano")
	touch(3, at_screen(a.global_position), true)
	await secs(0.4)
	touch(3, at_screen(a.global_position), false)
	check(not h.is_holding(), "pero no cogerlo desde lejos")
	await walk_to(a.global_position, 1.3, 8.0)
	await secs(0.3)
	check(h.target == a and h.can_grab(), "al llegar junto a él ya se puede coger")
	# un dedo impreciso (a 20 px) también acierta
	h.select(null)
	await secs(0.2)
	h.tap(at_screen(a.global_position) + Vector2(0, 26))
	check(h.selected == a, "tolera un toque impreciso")
	# la copa de un árbol lo selecciona
	var tree: ForestTree = null
	for t: ForestTree in Game.world.trees:
		if t.global_position.distance_to(Game.player.global_position) < 22.0 and Game.camera.cam.is_position_in_frustum(t.global_position + Vector3(0, t.data.length * 0.6, 0)):
			tree = t
	if tree:
		h.tap(at_screen(tree.global_position + Vector3(0, tree.data.length * 0.6, 0)))
		check(h.selected is ForestTree, "tocar la copa selecciona el árbol")


## ------------------------------------------------------------- remolques

func rig(vid: String, tid: String, pos: Vector2, yaw := 0.0) -> Array:
	var v := Vehicle.create(vid)
	var t: Trailer = Vehicle.create(tid)
	Game.world.add_child(v)
	Game.world.add_child(t)
	var b := Basis(Vector3.UP, yaw)
	v.global_transform = Transform3D(b, GeoMap.ground(Vector3(pos.x, 0, pos.y)) + Vector3(0, 0.5, 0))
	var back := b * Vector3(0, 0, v.def["hitch"].z - t.def["coupler"].z + 0.7)
	var g := GeoMap.ground(v.global_position + back)
	t.global_transform = Transform3D(b, g + Vector3(0, 0.4, 0))
	await secs(2.0)
	return [v, t]


func test_remolque_enganchar() -> void:
	var rx := 10.0                          # carril sin árboles
	Game.money = 100000
	var shop: Shop = Game.world.shop
	check(shop.buy_vehicle("remolque_ligero") and shop.buy_vehicle("camioneta"), "se compran en la tienda")
	await secs(1.5)
	var t: Trailer = null
	for v: Vehicle in get_tree().get_nodes_in_group("vehicle"):
		if v is Trailer:
			t = v
	check(t != null and t.global_basis.y.y > 0.98 and t.freeze, "suelto se sostiene en su pata (%.3f)" % t.global_basis.y.y)
	t.queue_free()
	await secs(0.1)
	for q: Array in [["camioneta", "remolque_ligero"], ["camion", "remolque_maderero"], ["camion_grua", "remolque_gondola"]]:
		put(rx + 7, 78)
		var r := await rig(q[0], q[1], Vector2(rx, 76))
		var v: Vehicle = r[0]
		t = r[1]
		check(v.trailer_near() == t, "%s detecta %s (a %.2f m)" % [q[0], q[1], v.hitch_point().distance_to(t.coupler())])
		v.enter(Game.player)
		await secs(0.2)
		check(Game.hud.b["hitch"].visible, "aparece el botón de enganchar")
		await button("hitch")
		await secs(1.0)
		check(v.trailer == t and t.tug == v, "queda enganchado")
		var worst := 0.0
		var p0 := v.global_position
		for i in 300:
			Input.action_press("arriba")
			Game.hud._joy_vec = Vector2(0.5 * sin(i * 0.03), 0)
			await get_tree().physics_frame
			worst = maxf(worst, v.hitch_point().distance_to(t.coupler()))
		Input.action_release("arriba")
		Game.hud._joy_vec = Vector2.ZERO
		check(worst < 0.12, "%s: la rótula no se separa (%.3f m)" % [q[1], worst])
		check(v.global_position.distance_to(p0) > 12.0, "%s: avanza %.0f m con el remolque" % [q[0], v.global_position.distance_to(p0)])
		check(t.global_basis.y.y > 0.9 and v.global_basis.y.y > 0.9, "sin volcar")
		Input.action_press("abajo")
		await secs(4.0)
		Input.action_release("abajo")
		await secs(3.0)
		var ang := v.global_basis.z.angle_to(t.global_basis.z)
		check(ang < 1.45, "%s: marcha atrás sin doblarse sobre sí mismo (%.2f rad)" % [q[1], ang])
		await button("hitch")
		check(v.trailer == null and t.tug == null, "se desengancha")
		var tp := t.global_position
		Input.action_press("arriba")
		await secs(2.0)
		Input.action_release("arriba")
		check(t.global_position.distance_to(tp) < 0.6 and v.hitch_point().distance_to(t.coupler()) > 2.0, "el remolque se queda y el vehículo se va")
		v.exit()
		v.queue_free()
		t.queue_free()
		await secs(0.1)
	# incompatibles
	var r := await rig("camioneta", "remolque_gondola", Vector2(20, 76))
	check((r[0] as Vehicle).trailer_near() == null and (r[1] as Trailer).interact_info().is_empty(), "la camioneta no puede con la góndola")


func test_remolque_guardado_y_venta() -> void:
	var r := await rig("camion", "remolque_maderero", Vector2(17, 107), PI * 0.5)
	var v: Vehicle = r[0]
	var t: Trailer = r[1]
	put(22, 101)
	t.interact()
	await secs(1.0)
	check(t.tug == v, "se engancha también a pie")
	for i in 3:
		for x: Vehicle in [v, t]:
			Game.wood.spawn(WoodData.make_log("roble", 4.0, 0.16, 0.15), x.global_transform * Transform3D(Basis(Vector3.RIGHT, PI * 0.5), x.def["bed"][0] + Vector3(-0.5 + 0.5 * i, -0.3, 0)))
	await secs(2.0)
	check(t.cargo().size() == 3 and v.cargo().size() == 3, "ambos llevan carga (%d + %d)" % [v.cargo().size(), t.cargo().size()])
	check(Save.save_game(), "guarda")
	await fresh(true)
	await secs(1.0)
	v = null
	for x: Vehicle in get_tree().get_nodes_in_group("vehicle"):
		if x is Trailer:
			t = x
		else:
			v = x
	check(v != null and t.tug == v and v.trailer == t, "al cargar sigue enganchado")
	check(t.cargo().size() == 3 and v.cargo().size() == 3, "y con su carga (%d + %d)" % [v.cargo().size(), t.cargo().size()])
	check(Game.world.sale.pieces_on_pad().size() == 6, "la báscula cuenta el convoy entero (%d)" % Game.world.sale.pieces_on_pad().size())
	Game.world.sale.sell()
	check(Game.wood.pieces.is_empty(), "y lo vende todo")


func test_rutas_con_remolque() -> void:
	await _routes("camion", "remolque_maderero")


## Una partida de la versión 0.5 se adapta al terreno nuevo sin enterrar ni perder nada.
func test_migracion() -> void:
	var old: Image = load("res://assets/world/alturas_v1.res")
	var h := func(x: float, z: float) -> float: return old.get_pixel(roundi((x + 192.0) / 2.0), roundi((z + 192.0) / 2.0)).r
	log_at(GeoMap.ground(Vector3(0, 0, 60)) + Vector3(0, 0.4, 0))
	var v := Vehicle.create("camioneta")
	Game.world.add_child(v)
	v.global_position = GeoMap.ground(Vector3(-100, 0, -10)) + Vector3(0, 0.4, 0)
	await secs(1.0)
	var d: Dictionary = JSON.parse_string(JSON.stringify(Save.snapshot()))
	d["format"] = 1.0
	for q: Array in [[d["player"]["p"], 0.0], [d["vehicles"][0]["p"], 0.05], [d["pieces"][0]["p"], 0.2]]:
		q[0][1] = h.call(q[0][0], q[0][2]) + q[1]
	d["pieces"].append(d["pieces"][0].duplicate(true))
	d["pieces"][1]["p"][0] = -59.0 - 0.635 * 40.0      # dentro de lo que ahora es una cresta
	d["pieces"][1]["p"][2] = 43.5 + 0.773 * 40.0
	Save.migrate(d)
	for q: Array in [d["player"]["p"], d["vehicles"][0]["p"], d["pieces"][0]["p"], d["pieces"][1]["p"]]:
		var g := GeoMap.height(q[0], q[2])
		check(q[1] >= g + 0.05 and q[1] < g + 1.5, "queda sobre el suelo nuevo (%.2f m)" % (q[1] - g))
		check(GeoMap.is_inside(Vector3(q[0], 0, q[2])), "y dentro de los límites")
	check(int(d["format"]) == Save.FORMAT, "formato actualizado")


## Las rocas grandes de la 0.8 no atrapan lo que ya había en una partida, y la carga sigue en su caja.
func test_migracion_rocas() -> void:
	var rock: Array = []
	for r: Array in Game.world.bake.rocks:
		if r[2] > 2.0 and absf(r[1].origin.x) < 120.0:
			rock = r
	var o: Vector3 = rock[1].origin
	var d := {"format": 2.0, "player": {"p": [o.x + 0.2, o.y + 0.5, o.z]}, "tools": [["hacha_acero", o.x, o.y, o.z, 0, 0, 0, 1]],
		"vehicles": [{"id": "camioneta", "p": [o.x + 1.0, o.y + 0.6, o.z, 0, 0, 0, 1]}],
		"pieces": [{"p": [o.x + 1.0, o.y + 1.7, o.z + 1.2]}, {"p": [o.x - 6.0, o.y + 0.3, o.z - 1.0]}]}
	Save.migrate(d)
	var c := Vector2(o.x, o.z)
	for q: Array in [[d["player"]["p"], 0, 0.3], [d["tools"][0], 1, 0.2], [d["vehicles"][0]["p"], 0, 2.5]]:
		check(Vector2(q[0][q[1]], q[0][q[1] + 2]).distance_to(c) > rock[2] + q[2], "sale de la roca (%.1f m)" % Vector2(q[0][q[1]], q[0][q[1] + 2]).distance_to(c))
	var v: Array = d["vehicles"][0]["p"]
	var w: Array = d["pieces"][0]["p"]
	check(absf(w[0] - v[0]) < 0.01 and absf(w[1] - v[1] - 1.1) < 0.01 and absf(w[2] - v[2] - 1.2) < 0.01, "la carga viaja con su vehículo")
	check(int(d["format"]) == Save.FORMAT, "formato actualizado")


func test_rocas_y_arbustos() -> void:
	var big := 0
	for r: Array in Game.world.bake.rocks:
		var o: Vector3 = r[1].origin
		var c := Vector2(o.x, o.z)
		if r[2] <= 0.0:
			continue
		big += int(r[2] > 1.2)
		if GeoMap.road_dist(c) < r[2] * 0.8:
			check(false, "roca sobre un camino en %.0v" % c)
		for t: ForestTree in Game.world.trees:
			if r[2] > 0.7 and Vector2(t.global_position.x, t.global_position.z).distance_to(c) < r[2] + 1.0:
				check(false, "roca pegada a un árbol en %.0v" % c)
	check(big > 60, "%d peñascos repartidos por el mapa" % big)
	var bushes := 0
	for k: Vector2i in Game.world.bake.grass:
		for id: String in Game.world.bake.grass[k]:
			if id.begins_with("arbusto"):
				bushes += Game.world.bake.grass[k][id].size() / 5
	check(bushes > 300, "%d arbustos" % bushes)


func test_saltar() -> void:
	var p: Player = Game.player
	put(6, 62)
	await secs(0.5)
	var y0 := p.global_position.y
	check(Game.hud.b["jump"].visible, "el botón de saltar está a la vista")
	await button("jump")
	var top := 0.0
	for i in 60:
		await get_tree().physics_frame
		top = maxf(top, p.global_position.y - y0)
	check(top > 1.0 and top < 1.6, "sube %.2f m" % top)
	check(p.is_on_floor() and absf(p.global_position.y - y0) < 0.05, "y vuelve al suelo")
	p.jump()
	await secs(0.3)
	p.jump()                                 # en pleno vuelo no hay segundo salto
	var vy := p.velocity.y
	await secs(0.05)
	check(p.velocity.y < vy, "no se salta en el aire")
	await secs(1.0)
	# saltar no sirve para colarse por una entrada cerrada
	var g: ZoneGate = null
	for q: ZoneGate in get_tree().get_nodes_in_group("gate"):
		if not Game.gates.has(q.id) and g == null:
			g = q
	var out := -g.global_basis.z
	put(g.global_position.x - out.x * 4.0, g.global_position.z - out.z * 4.0, g.global_position)
	await secs(0.3)
	for i in 180:
		if i % 40 == 0:
			p.jump()
		p.velocity = Vector3(out.x * 5.6, p.velocity.y, out.z * 5.6)
		p.auto_to = g.global_position + out * 8.0
		await get_tree().physics_frame
	p.auto_to = Vector3.INF
	check((p.global_position - g.global_position).dot(out) < 1.5, "ni saltando se pasa una barrera cerrada")


func test_boton_ramas() -> void:
	var p: Player = Game.player
	p.take_tool("hacha_acero")
	put(6, 62)
	await secs(0.3)
	check(not Game.hud.b["trim"].visible, "sin ramas cerca no hay botón")
	var d := WoodData.make_log("pino", 7.0, 0.16, 0.10, 1.0, "log")
	for i in 5:
		d.branches.append({"t": 1.5 + i * 1.2, "yaw": i * 1.3, "pitch": 1.0, "len": 1.2, "r0": 0.05, "r1": 0.03})
	var w: WoodPiece = Game.wood.spawn(d, Transform3D(Basis(Vector3.BACK, PI * 0.5), GeoMap.ground(Vector3(9.5, 0, 60.3)) + Vector3(0, 0.7, 0)))
	await secs(1.5)
	var vol := total_volume()
	check(Game.hud.b["trim"].visible, "aparece junto a un tronco con ramas")
	await button("trim")
	var t := 0.0
	while p.hands.trimming and t < 20.0:
		await secs(0.1)
		t += 0.1
	var trunk: WoodPiece = null
	for q: WoodPiece in Game.wood.pieces:
		if q.data.length > 6.0:
			trunk = q
	check(trunk != null and trunk.data.branches.is_empty(), "un toque quita las 5 ramas en %.1f s" % t)
	check(trunk != null and is_equal_approx(trunk.data.length, 7.0), "y deja el tronco entero")
	check(Game.wood.pieces.size() == 6 and absf(total_volume() - vol) < 1e-4, "cada rama cae suelta y no se pierde madera (%d piezas)" % Game.wood.pieces.size())
	check(not p.hands.working and p.auto_to == Vector3.INF, "al acabar se queda quieto")
	w = null
	# moverse lo cancela
	d = WoodData.make_log("pino", 5.0, 0.16, 0.10, 1.0, "log")
	for i in 3:
		d.branches.append({"t": 1.0 + i * 1.2, "yaw": i * 1.3, "pitch": 1.0, "len": 1.2, "r0": 0.05, "r1": 0.03})
	Game.wood.spawn(d, Transform3D(Basis(Vector3.BACK, PI * 0.5), p.global_position + p.forward() * 1.5 + Vector3(2.5, 0.9, 0)))
	await secs(1.2)
	p.hands.toggle_trim()
	check(p.hands.trimming != null, "se puede repetir")
	Input.action_press("abajo")
	await secs(0.3)
	Input.action_release("abajo")
	check(p.hands.trimming == null, "y moverse lo detiene (%.2f)" % p.steering)


## El muñeco no se descompone: manos cerca de los hombros y brazos sueltos que cuelgan.
func test_muneco() -> void:
	var p: Player = Game.player
	put(6, 62)
	await secs(1.0)
	for i in 2:
		check(p.body.hand_pos(i).y < p.global_position.y + 0.85, "en reposo los brazos cuelgan (%.2f m)" % (p.body.hand_pos(i).y - p.global_position.y))
	var spread := 0.0
	var far := 0.0
	for i in 90:
		p.facing += 0.22
		await get_tree().physics_frame
		for k in 2:
			var o := p.body.hand_pos(k) - p.global_position
			spread = maxf(spread, Vector2(o.x, o.z).length())
			far = maxf(far, o.length())
	check(spread > 0.55, "al girar los brazos se abren (%.2f m)" % spread)
	check(far < 1.7, "sin salir despedidos del cuerpo (%.2f m)" % far)


func test_menu() -> void:
	var hud: HUD = Game.hud
	Game.running = false
	hud.open_title(true)
	await secs(0.1)
	check(hud._title != null and not hud.b["use"].visible, "el menú oculta los controles")
	for c: Control in [Panels.settings(hud), Panels.help(hud), Panels.credits(hud), Panels.confirm_new(hud)]:
		hud._open(c)
		await secs(0.05)
		hud.close_modal()
		check(hud._title != null, "cerrar un panel vuelve al menú")
	hud.leave_title()
	for i in 60:
		await get_tree().process_frame
	check(Game.running and hud._title == null, "Continuar entra en la partida")


func test_cielo_y_sonido() -> void:
	var bus := AudioServer.get_bus_index("Ambiente")
	check(bus > 0, "el ambiente tiene su propio bus")
	await secs(1.0)
	var quiet := AudioServer.get_bus_volume_db(bus)
	Game.player.take_tool("motosierra")
	await secs(1.0)
	check(AudioServer.get_bus_volume_db(bus) < quiet - 5.0, "y se atenúa al trabajar (%.0f → %.0f dB)" % [quiet, AudioServer.get_bus_volume_db(bus)])


## Vender de golpe paga más que vender lo mismo por partes, y nunca hay un escalón que perjudique.
func test_prima_por_volumen() -> void:
	var last := -1.0
	for s: Array in DB.bulk:
		check(s[1] > last, "la prima crece con el volumen (%.1f m³ → %d %%)" % [s[0], roundi(s[1] * 100)])
		last = s[1]
	near(DB.bulk_bonus(0.1), 0.0, 1e-6, "una pieza suelta no tiene prima")
	check(DB.bulk_next(1e6).is_empty() and DB.bulk_bonus(1e6) == last, "la máxima no se pasa de largo")
	var sale: SalePoint = Game.world.sale
	var o := sale.global_position
	put(o.x, o.z - 7.0)
	for lot: int in [1, 12]:
		for i in lot:
			log_at(o + Vector3(-3.0 + 0.55 * i, 0.5, 0), 2.5, 0.16, "roble")
		await secs(1.5)
		var ps := sale.pieces_on_pad()
		var base := 0
		var vol := 0.0
		for p in ps:
			base += p.data.value()
			vol += p.data.volume()
		var m := Game.money
		var shown: int = sale.interact_info()["price"]
		var got := sale.sell()
		check(ps.size() == lot and got == base + roundi(base * DB.bulk_bonus(vol)), "%d troncos (%.1f m³): %d + %d" % [lot, vol, base, got - base])
		check(Game.money == m + got and shown == got, "cobra lo que anuncia el botón")
		if lot > 1:
			check(got > base * 1.1, "y compensa claramente juntar la carga")
		await secs(0.6)


## Un toque carga una pieza en el centro; mantener el botón sigue con las de alrededor.
func test_boton_cargar() -> void:
	var p: Player = Game.player
	var l: Loader = p.loader
	var v := Vehicle.create("camioneta")
	Game.world.add_child(v)
	v.global_transform = Transform3D(Basis(Vector3.UP, 0.4), GeoMap.ground(Vector3(20, 0, 82)) + Vector3(0, 0.6, 0))
	put(23.5, 86.0)
	await secs(2.0)
	check(not Game.hud.b["load"].visible, "sin madera cerca no estorba")
	# en brazos: al centro de la caja
	var a := log_at(GeoMap.ground(Vector3(24.6, 0, 86.4)) + Vector3(0, 0.3, 0), 1.8, 0.1)
	await secs(1.0)
	p.hands.grab(a)
	await secs(0.6)
	check(await button("load"), "aparece al llevar madera junto a un vehículo")
	check(not p.hands.is_holding() and a.carrier == l, "la suelta de los brazos y se la lleva")
	var peak := 0.0
	for i in 40:
		await get_tree().physics_frame
		peak = maxf(peak, v.to_local(a.global_position).y)
	check(peak > v.def["inner"][3], "pasa por encima del borde (%.2f m)" % peak)
	await secs(1.5)
	var c := v.to_local(a.global_position)
	check(v.carries(a.global_position) and absf(c.x) < 0.35 and absf(c.z - 1.27) < 0.3, "y cae en el centro de la caja (%.2v)" % c)
	# manteniendo pulsado carga lo de alrededor
	var vol := a.data.volume()
	for i in 9:
		var w := log_at(GeoMap.ground(Vector3(24.0 + 0.45 * (i % 5), 0, 85.0 + 2.2 * (i / 5))) + Vector3(0, 0.4, 0), 1.9, 0.11)
		vol += w.data.volume()
	await secs(1.2)
	check(await button("load", 6.0), "sigue visible")
	await secs(2.0)
	var got := 0.0
	for w in v.cargo():
		got += w.data.volume()
	check(v.cargo().size() == 10, "mantener pulsado carga todas (%d/10)" % v.cargo().size())
	near(got, vol, 1e-6, "sin crear ni perder madera")
	for w in Game.wood.pieces:
		check(w.carrier == null and not w.freeze and w.collision_layer == WoodPiece.L_WOOD, "vuelven a la física")
	# lo que no puede ir lo explica
	var long_ := log_at(GeoMap.ground(Vector3(24.5, 0, 86.0)) + Vector3(0, 0.3, 0), 3.5, 0.1)
	await secs(0.8)
	check(not l.load_next() and l.why.contains("Mide"), "demasiado larga: «%s»" % l.why)
	Game.wood.remove(long_)
	log_at(GeoMap.ground(Vector3(24.5, 0, 86.0)) + Vector3(0, 0.6, 0), 2.0, 0.5, "roble")
	await secs(0.8)
	check(not l.load_next() and l.why.contains("Pesa"), "demasiado pesada: «%s»" % l.why)


## Llena del todo un convoy: reparte por la caja, sigue en el remolque y para cuando no cabe más.
func test_boton_cargar_hasta_llenar() -> void:
	var r := await rig("camioneta", "remolque_ligero", Vector2(20, 76))
	var v: Vehicle = r[0]
	var t: Trailer = r[1]
	t.interact()
	await secs(1.2)
	put(23.0, 79.5)
	await secs(0.3)
	var l: Loader = Game.player.loader
	var n := 0
	var refused := false
	for i in 90:
		var w := log_at(Game.player.global_position + Vector3(1.6, 0.6, 0), 1.9, 0.13)
		await secs(0.12)
		if not l.load_next():
			refused = true
			Game.wood.remove(w)
			break
		n += 1
		await secs(0.25)
	await secs(3.0)
	var a := v.cargo().size()
	var b := t.cargo().size()
	check(refused and n > 25, "se para al llenarse (%d piezas)" % n)
	check(a > 10 and b > 8, "llena los dos (%d + %d)" % [a, b])
	check(a + b >= n - 1, "casi nada se cae (%d de %d dentro)" % [a + b, n])
	var worst := 0.0
	for c: Vehicle in [v, t]:
		var ps := c.cargo()
		var vol := 0.0
		for i in ps.size():
			vol += ps[i].data.volume()
			for j in i:
				worst = maxf(worst, overlap(ps[i], ps[j]))
		print("     %s: %.2f m³ con la caja llena" % [c.id, vol])
	check(worst < 0.05, "los troncos se apilan sin incrustarse (%.3f m)" % worst)


func test_guardar_en_pleno_vuelo() -> void:
	var v := Vehicle.create("camioneta")
	Game.world.add_child(v)
	v.global_transform = Transform3D(Basis(), GeoMap.ground(Vector3(20, 0, 82)) + Vector3(0, 0.6, 0))
	put(23.0, 84.0)
	var a := log_at(GeoMap.ground(Vector3(24.0, 0, 84.0)) + Vector3(0, 0.3, 0), 1.8, 0.1)
	await secs(1.5)
	check(Game.player.loader.load_next(), "despega")
	await secs(0.3)
	var q: Array = Game.wood.save_data()[0]["p"]
	check(a.global_position.y - GeoMap.height(24, 84) > 0.8, "está en el aire")
	check(q[1] - GeoMap.height(q[0], q[2]) < 0.4, "y se guarda en el suelo")


## Bajarse, parado o en marcha, no toca la carga: el jugador sale sin barrerla con su cuerpo.
func test_bajar_con_la_caja_llena() -> void:
	for q: Array in [["camioneta", 0.0], ["camion", 0.0], ["camion_grua", 0.0], ["camion", 6.0]]:
		await fresh()
		var v := Vehicle.create(q[0])
		Game.world.add_child(v)
		v.global_transform = Transform3D(Basis(Vector3.UP, 0.25), GeoMap.ground(Vector3(4, 0, 74)) + Vector3(0, 0.8, 0))
		await secs(1.2)
		var b: Array = v.def["inner"]
		var len_ := minf(5.0, b[2] - b[1] - 0.1)
		for j in 2:
			for i in floori((b[0] * 2.0 - 0.04) / 0.36):
				var at := Vector3(-b[0] + 0.2 + i * 0.36, b[4] + 0.2 + j * 0.36, (b[1] + b[2]) * 0.5)
				Game.wood.spawn(WoodData.make_log("roble", len_, 0.17, 0.155, 1.0, "log"), v.global_transform * Transform3D(Basis(Vector3.RIGHT, PI * 0.5), at))
		await secs(2.0)
		v.enter(Game.player)
		await secs(0.5)
		Game.hud._ctl["gas"] = q[1] > 0.0
		for i in 400:
			if v.speed_forward() >= q[1]:
				break
			await get_tree().physics_frame
		Game.hud._ctl["gas"] = false
		check(v.speed_forward() > q[1] - 0.5, "%s: llega a %.0f m/s" % q)
		var load_ := v.cargo()
		v.exit()
		var worst := 0.0
		for i in 90:
			await get_tree().physics_frame
			for p in load_:
				worst = maxf(worst, (p.linear_velocity - v.linear_velocity).length())
		check(load_.size() >= 8 and v.cargo().size() == load_.size(), "%s a %.0f m/s: no pierde carga (%d de %d)" % [q[0], q[1], v.cargo().size(), load_.size()])
		check(worst < 3.0, "%s a %.0f m/s: la madera no salta (%.1f m/s)" % [q[0], q[1], worst])
		check(Game.player.collision_layer == WoodPiece.L_PLAYER and Game.player.is_on_floor(), "%s: el jugador recupera su colisión" % q[0])


## Las cajas están cerradas por los cuatro lados: frenar y acelerar a tope no tira la carga.
func test_cajas_cerradas() -> void:
	for vid: String in DB.vehicles.keys() + DB.trailers.keys():
		var d: Dictionary = DB.item(vid)
		var v := Vehicle.create(vid)
		Game.world.add_child(v)
		v.global_transform = Transform3D(Basis(), GeoMap.ground(Vector3(20, 0, 82)) + Vector3(0, 0.9, 0))
		put(27, 82)
		await secs(2.0)
		var b: Array = d["inner"]
		var space := v.get_world_3d().direct_space_state
		var c := v.global_transform * Vector3(0, b[3] - 0.12, (b[1] + b[2]) * 0.5)
		for dir: Vector3 in [Vector3.LEFT, Vector3.RIGHT, Vector3.FORWARD, Vector3.BACK]:
			var q := PhysicsRayQueryParameters3D.create(c, c + v.global_basis * dir * 8.0, WoodPiece.L_VEHICLE)
			var h := space.intersect_ray(q)
			check(not h.is_empty() and h["collider"] == v, "%s: cerrada hacia %s" % [vid, dir])
		# sin las cinchas del conductor: solo la caja retiene la madera
		v.freeze = true
		var ps: Array[WoodPiece] = []
		for i in 3:
			ps.append(Game.wood.spawn(WoodData.make_log("pino", minf(1.9, b[2] - b[1] - 0.2), 0.1, 0.1), v.global_transform * Transform3D(Basis(Vector3.RIGHT, PI * 0.5), Vector3(-0.45 + 0.45 * i, b[3] + 0.1, (b[1] + b[2]) * 0.5))))
		await secs(1.2)
		for push: Vector3 in [Vector3(0, 0, 4.5), Vector3(0, 0, -4.5), Vector3(2.5, 0, 0), Vector3(-2.5, 0, 0)]:
			for p in ps:
				p.sleeping = false
				p.linear_velocity = v.global_basis * push
			await secs(0.8)
		check(v.cargo().size() == 3, "%s: retiene la carga suelta (%d/3)" % [vid, v.cargo().size()])
		Game.wood.clear()
		v.free()


## El filo mira al suelo al andar y va por delante en el golpe: a la derecha en pie, hacia abajo en el suelo.
func test_hacha_en_la_mano() -> void:
	var p: Player = Game.player
	p.take_tool("hacha_acero")
	put(6, 62)
	await secs(0.5)
	var edge := func() -> Vector3: return p.body.global_basis.inverse() * -(p._hand.get_child(p._hand.get_child_count() - 1) as Node3D).global_basis.z.normalized()
	check(edge.call().y < -0.85, "parado, el filo mira al suelo (%.2v)" % edge.call())
	Input.action_press("arriba")
	await secs(0.8)
	check(edge.call().y < -0.6, "corriendo también (%.2v)" % edge.call())
	Input.action_release("arriba")
	for standing: bool in [true, false]:
		if standing:
			var tree: ForestTree = null
			for t: ForestTree in Game.world.trees:
				if t.species == "pino" and t.can_cut() and t.data.r0 > 0.15 and t.data.r0 < 0.2:
					tree = t
			put(tree.global_position.x + 1.1, tree.global_position.z, tree.global_position)
		else:
			put(6, 62)
			log_at(GeoMap.ground(Vector3(6, 0, 60.9)) + Vector3(0, 0.3, 0), 3.0, 0.16)
			p.face(Vector3(6, 0, 60.9))
		await secs(0.6)
		p.hands.set_working(true)
		var worst := 1.0
		var hits := 0
		var prev := 0.0
		for i in 130:
			var st: float = p.hands._swing
			if prev < Hands.HIT - 0.02 and st >= Hands.HIT - 0.02 and i > 60:
				var e: Vector3 = edge.call()
				worst = minf(worst, e.x if standing else -e.y)
				hits += 1
			prev = st
			await get_tree().physics_frame
			if not p.hands.working:
				break
		p.hands.set_working(false)
		check(hits > 0 and worst > 0.6, "%s: en el impacto el filo va %s (%.2f)" % ["árbol" if standing else "tronco", "a la derecha" if standing else "hacia abajo", worst])
		await secs(0.4)


func test_grua() -> void:
	var v := Vehicle.create("camion_grua")
	Game.world.add_child(v)
	v.global_transform = Transform3D(Basis.IDENTITY, GeoMap.ground(Vector3(20, 0, 82)) + Vector3(0, 1.0, 0))
	await secs(1.5)
	var pos := GeoMap.ground(Vector3(25, 0, 82))
	var w := log_at(pos + Vector3(0, 0.8, 0), 4.5, 0.5, "secuoya")
	put(26.6, 82, pos)
	await secs(0.8)
	Game.player.hands.grab()
	check(w.held and Game.player.hands.crane == v, "la grúa coge un tronco de %d kg" % w.mass)
	await secs(1.5)
	check(w.global_position.y > pos.y + 0.75, "y lo levanta (%.2f m)" % (w.global_position.y - pos.y))
	Game.player.hands.release()


## ------------------------------------------------------------- fábrica

func test_cadena_de_produccion() -> void:
	var p := give_parcel()
	# cinta → cortadora → cinta → refinadora → cinta → almacén, en línea hacia -Z
	var y := 9
	p.place("cinta", Vector2i(3, y), 0, 0)
	p.place("cortadora", Vector2i(3, y - 1), 0, 0)
	p.place("cinta", Vector2i(3, y - 3), 0, 0)
	p.place("refinadora", Vector2i(3, y - 4), 0, 0)
	p.place("cinta", Vector2i(3, y - 6), 0, 0)
	var st: Storage = p.place("almacen", Vector2i(3, y - 7), 0, 0)
	var c := cell_pos(p, 3, y)
	put(c.x + 4, c.z)
	await secs(0.6)
	var v := 0.0
	for i in 2:
		var w := log_at(c + Vector3(0, 1.3, 0), 1.9, 0.12)
		v += w.data.volume()
		await secs(3.0)
	var t := 0.0
	while t < 60.0:
		await secs(1.0)
		t += 1.0
		if not st.items.is_empty() and Game.wood.pieces.is_empty() and p.objects.all(func(b: Buildable) -> bool: return b is Storage or b.contents().is_empty()):
			break
	var out := 0.0
	for d in st.items:
		out += d.volume()
		if d.kind != "refined":
			check(false, "llega %s al almacén" % d.kind)
	near(out, v * 0.80 * 0.90, v * 0.01, "rendimiento 0,80 × 0,90 sin pérdidas (%.0f s)" % t)
	check(t < 45.0, "la cadena termina en %.0f s" % t)
	# sacar del almacén
	var n := st.items.size()
	check(st.withdraw("refined:pino", 1) == 1, "retira una pieza")
	await secs(2.0)
	check(st.items.size() == n - 1 and Game.wood.pieces.size() == 1, "vuelve a ser un objeto físico")


func test_briquetas() -> void:
	var p := give_parcel()
	p.place("trituradora", Vector2i(5, 8), 0, 0)
	p.place("cinta", Vector2i(5, 7), 0, 0)
	p.place("prensa", Vector2i(5, 6), 0, 0)
	var c := cell_pos(p, 5, 8)
	put(c.x + 3, c.z)
	await secs(0.5)
	var v := 0.0
	for i in 5:
		var w := log_at(c + Vector3(0, 2.4, 0.2), 1.4, 0.07, "roble", "branch")
		v += w.data.volume()
		await secs(1.5)
	await secs(25.0)
	var out := 0.0
	for w in Game.wood.pieces:
		if w.data.kind == "briquette":
			out += w.data.volume()
	var rest := 0.0
	for b in p.objects:
		for d in b.contents():
			rest += d.volume()
	near(out + rest, v * 0.92, v * 0.02, "ramas → astillas → briquetas conserva el volumen útil")
	check(out > 0.0, "salen briquetas")


func test_clasificadora() -> void:
	var p := give_parcel()
	p.place("cinta", Vector2i(5, 6), 0, 0)
	var s: Sorter = p.place("clasificadora", Vector2i(5, 5), 0, 0)
	s.filters = ["any", "plank", "log"]
	p.place("cinta", Vector2i(5, 4), 0, 0)
	p.place("cinta", Vector2i(4, 5), 0, 3)
	p.place("cinta", Vector2i(6, 5), 0, 1)
	var c := cell_pos(p, 5, 6)
	put(c.x, c.z + 4)
	await secs(0.5)
	var a := board_at(c + Vector3(0, 1.0, 0))
	var ad := a.data
	await secs(2.5)
	var b := log_at(c + Vector3(0, 1.1, 0), 1.6)
	var bd := b.data
	await secs(2.5)
	var d := board_at(c + Vector3(0, 1.0, 0), "refined")
	var dd := d.data
	await secs(5.0)
	var pos := {}
	for w in Game.wood.pieces:
		pos[w.data] = p.to_local(w.global_position) / 2.0
	check(pos.has(ad) and Buildable.forward_of(3).x * (pos[ad].x - 5.5) > 0.9, "tablón por la izquierda %s" % str(pos.get(ad)))
	check(pos.has(bd) and Buildable.forward_of(1).x * (pos[bd].x - 5.5) > 0.9, "tronco por la derecha %s" % str(pos.get(bd)))
	check(pos.has(dd) and pos[dd].z < 4.9, "refinada de frente %s" % str(pos.get(dd)))


func test_cintas_en_curva() -> void:
	var p := give_parcel()
	# circuito cerrado 3×3: nada se cae ni se pierde
	var path := [[2, 2, 1], [3, 2, 1], [4, 2, 2], [4, 3, 2], [4, 4, 3], [3, 4, 3], [2, 4, 0], [2, 3, 0]]
	for q: Array in path:
		var r: int = q[2]
		var want: Vector2i = [Vector2i(0, -1), Vector2i(1, 0), Vector2i(0, 1), Vector2i(-1, 0)][r]
		for k in 4:
			if Buildable.forward_of(k) == want:
				r = k
		p.place("cinta", Vector2i(q[0], q[1]), 0, r)
	put(cell_pos(p, 6, 3).x, cell_pos(p, 6, 3).z)
	await secs(0.5)
	for i in 4:
		log_at(cell_pos(p, path[i * 2][0], path[i * 2][1], 1.1), 1.2, 0.1)
	await secs(20.0)
	var on := 0
	for w in Game.wood.pieces:
		if w.carrier:
			on += 1
	check(on == 4, "siguen %d/4 troncos en el circuito" % on)


## Deja un tronco en la primera cinta y espera a que salga del recorrido. Devuelve por dónde ha pasado más alto y más bajo.
func ride(first: Conveyor, w: WoodPiece, limit := 20.0) -> Array:
	var hi := -INF
	var jump := 0.0
	var seen := 0
	var was := w.global_position
	for i in roundi(limit * 60.0):
		await get_tree().physics_frame
		if seen > 30:             # al posarse sobre la primera cinta sí se acomoda deprisa
			jump = maxf(jump, w.global_position.distance_to(was))
			hi = maxf(hi, w.global_position.y)
		was = w.global_position
		if w.carrier:
			seen += 1
		elif seen > 0:
			break
	check(seen > 0 and first != null, "la cinta lo recoge")
	return [hi, jump]


func test_curva() -> void:
	var p := give_parcel()
	for k: Array in [["curva_izq", -1], ["curva_der", 1]]:
		for r in 4:
			for o in p.objects.duplicate():
				p.remove(o)
			for w in Game.wood.pieces.duplicate():
				Game.wood.remove(w)
			await secs(0.1)
			var c := Vector2i(5, 5)
			var b: Conveyor = p.place(k[0], c, 0, r)
			var first: Conveyor = p.place("cinta", b.in_cell() - b.fwd(), 0, r)
			var end := b.last_cell() + b.out_dir()
			p.place("cinta", end, 0, r + k[1])
			check(Buildable.cells_of(k[0], c, r).has(b.in_cell()) and Buildable.cells_of(k[0], c, r).has(b.last_cell()) and not Buildable.cells_of(k[0], c, r).has(end), "entra y sale por su huella")
			# las bocas que se dibujan son las que funcionan
			var q := Buildable.ports(k[0])
			check(p.cell_at(b.to_global(q[0][0] - q[0][1] * 0.5)) == b.in_cell() - b.fwd() and p.cell_at(b.to_global(q[1][0] + q[1][1] * 0.5)) == end, "flechas en su sitio")
			put(cell_pos(p, 10, 8).x, cell_pos(p, 10, 8).z)
			await secs(0.5)
			var w := log_at(first.to_global(Vector3(0, 1.0, 0)), 3.0, 0.14)
			w.global_basis = Basis(Vector3.UP, -r * PI * 0.5) * Basis(Vector3.RIGHT, PI * 0.5)
			var z: Array = await ride(first, w)
			check(z[1] < 0.12, "%s %d: sin tirones (%.2f)" % [k[0], r, z[1]])
			var out := Vector3(b.out_dir().x, 0, b.out_dir().y)
			check((w.global_position - b.global_position).dot(out) > 3.5, "%s %d: sale por el otro lado" % [k[0], r])
			check(absf(w.grab_axis().dot(out)) > 0.95, "%s %d: el tronco ha girado 90°" % [k[0], r])


func test_cintas_entre_plantas() -> void:
	var p := give_parcel()
	# sube a un primer piso, lo cruza y vuelve a bajar hasta un almacén
	for x in range(3, 6):
		p.place("pared", Vector2i(x, 2), 0, 0)
		p.place("suelo", Vector2i(x, 2), 1, 0)
	var first: Conveyor = p.place("cinta", Vector2i(3, 6), 0, 0)
	check(p.check("cinta_sube", Vector2i(3, 5), 1, 0) == "Necesita suelo debajo", "arriba pide suelo")
	var up: Conveyor = p.place("cinta_sube", Vector2i(3, 5), 0, 0)
	check(p.check("suelo", Vector2i(3, 3), 1, 0) != "" and p.check("suelo", Vector2i(3, 5), 1, 0, false) == "", "deja hueco en la planta de arriba solo donde hace falta")
	check(up.last_cell() + up.out_dir() == Vector2i(3, 2) and up.out_level() == 1, "sale en la planta 1")
	p.place("cinta", Vector2i(3, 2), 1, 1)
	p.place("cinta", Vector2i(4, 2), 1, 1)
	p.place("cinta", Vector2i(5, 2), 1, 1)
	var c := cell_pos(p, 6, 8)
	put(c.x, c.z)
	await secs(0.5)
	var w := log_at(first.to_global(Vector3(0, 1.0, 0)), 2.0, 0.13)
	var v := w.data.volume()
	for i in 16 * 60:
		await get_tree().physics_frame
	# sin nada a continuación no lo tira al vacío
	check(w.carrier != null and p.cell_at(w.global_position) == Vector2i(5, 2) and p.to_local(w.global_position).y > 3.4, "espera arriba si no hay dónde salir %s" % p.to_local(w.global_position))
	var down: Conveyor = p.place("cinta_baja", Vector2i(6, 2), 0, 1)
	check(p.receiver_at(Vector2i(6, 2), 1) == down, "la que baja recibe arriba")
	var st: Storage = p.place("almacen", Vector2i(9, 2), 0, 1)
	for i in 15 * 60:
		await get_tree().physics_frame
		if not st.items.is_empty():
			break
	check(st.items.size() == 1, "baja hasta el almacén")
	near(st.items[0].volume() if st.items.size() else 0.0, v, 1e-6, "la misma madera")
	# una cinta de la planta baja que mira a la rampa por debajo no se le cuela
	check(down.entry(Vector2i(5, 2), 0) < 0.0 and up.entry(Vector2i(3, 2), 1) < 0.0, "solo se entra por su boca")
	# máquinas en el primer piso
	check(p.check("trituradora", Vector2i(4, 2), 1, 0) == "Espacio ocupado" and p.check("trituradora", Vector2i(4, 1), 1, 0) == "Necesita suelo debajo", "máquinas arriba solo sobre suelo")


func test_cargador() -> void:
	var p := give_parcel()
	var first: Conveyor = p.place("cinta", Vector2i(3, 7), 0, 0)
	var fd: Feeder = p.place("cargador", Vector2i(3, 6), 0, 0)
	var c := cell_pos(p, 7, 7)
	put(c.x, c.z)
	await secs(0.5)
	var vol := 0.0
	var a := log_at(first.to_global(Vector3(0, 1.0, 0)), 2.0, 0.12)
	vol += a.data.volume()
	await secs(6.0)
	check(a.carrier == fd and fd._label.text == "Acerca un vehículo", "sin vehículo espera en lo alto (%s)" % fd._label.text)
	var v := Vehicle.create("camioneta")
	Game.world.add_child(v)
	v.global_transform = Transform3D(Basis(Vector3.UP, PI * 0.5), cell_pos(p, 3, 4, 0.4) + Vector3(-1.2, 0, 0.2))
	Game.player.hands.select(v)
	await secs(3.0)
	check(v.carries(a.global_position) and a.carrier == null, "lo echa en la caja")
	check(Game.player.hands.selected == v, "sin interrumpir lo que hace el jugador")
	for i in 5:
		vol += log_at(first.to_global(Vector3(0, 1.1, 0)), 2.0, 0.12).data.volume()
		await secs(2.0)
	await secs(5.0)
	check(v.cargo().size() == 6, "carga una línea entera (%d/6)" % v.cargo().size())
	near(total_volume(), vol, 0.0001, "sin perder madera")
	check(Game.wood.pieces.all(func(w: WoodPiece) -> bool: return w.linear_velocity.length() < 1.0), "nada sale disparado")
	# un tronco más largo que la caja no se intenta
	var long := log_at(first.to_global(Vector3(0, 1.1, 0)), 4.5, 0.12)
	await secs(6.0)
	check(long.carrier == fd and fd._label.text == "No cabe en la caja", "el que no cabe espera (%s)" % fd._label.text)


func test_cargador_con_conductor() -> void:
	var p := give_parcel()
	var first: Conveyor = p.place("cinta", Vector2i(5, 7), 0, 0)
	p.place("cargador", Vector2i(5, 6), 0, 0)
	var v := Vehicle.create("camion")
	Game.world.add_child(v)
	v.global_transform = Transform3D(Basis(Vector3.UP, -PI * 0.5), cell_pos(p, 4, 3, 0.5) + Vector3(0, 0, 0.6))
	await secs(1.0)
	v.enter(Game.player)
	await secs(0.5)
	var vol := 0.0
	for i in 8:
		vol += log_at(first.to_global(Vector3(0, 1.1, 0)), 2.4, 0.15).data.volume()
		await secs(2.2)
	await secs(5.0)
	check(v.cargo().size() == 8, "carga con el conductor dentro (%d/8)" % v.cargo().size())
	# arranca con piezas a medio camino: ninguna se pierde ni sale volando
	for i in 3:
		vol += log_at(first.to_global(Vector3(0, 1.1, 0)), 2.4, 0.15).data.volume()
		await secs(1.9)
	Game.hud._ctl["gas"] = true
	var top := 0.0
	for i in 90:
		await get_tree().physics_frame
		for w in Game.wood.pieces:
			if w.carrier == null:
				top = maxf(top, minf(w.linear_velocity.length(), (w.linear_velocity - v.linear_velocity).length()))
	Game.hud._ctl["gas"] = false
	await secs(2.0)
	check(top < 5.0, "nada sale disparado al arrancar (%.1f m/s)" % top)
	near(total_volume(), vol, 0.0001, "ni se pierde madera")
	check(Game.wood.pieces.all(func(w: WoodPiece) -> bool: return w.global_position.y > GeoMap.height(w.global_position.x, w.global_position.z) - 0.1), "ni acaba bajo tierra")


func test_fabrica_en_planta_alta() -> void:
	var p := give_parcel()
	for z in range(2, 6):
		p.place("pared", Vector2i(3, z), 0, 1)
		p.place("suelo", Vector2i(3, z), 1, 0)
	var up: Conveyor = p.place("cinta_sube", Vector2i(3, 8), 0, 0)
	var m: Machine = p.place("cortadora", Vector2i(3, 5), 1, 0)
	p.place("cinta", Vector2i(3, 3), 1, 0)
	check(p.check("almacen", Vector2i(3, 2), 1, 0) != "", "un almacén no cabe en un pasillo")
	var tr: Machine = p.place("trituradora", Vector2i(3, 2), 1, 0)
	put(cell_pos(p, 6, 8).x, cell_pos(p, 6, 8).z)
	await secs(0.5)
	var w := log_at(up.to_global(up.point(0.5)) + Vector3(0, 0.3, 0), 2.0, 0.12)
	var v := w.data.volume() * 0.8
	for i in 40 * 60:
		await get_tree().physics_frame
		if m.contents().is_empty() and tr.queue.is_empty() and tr.current == null and not tr.pending.is_empty() and Game.wood.pieces.is_empty():
			break
	# la trituradora da al vacío: guarda las astillas en vez de tirarlas
	var held := 0.0
	for d in tr.contents():
		held += d.volume()
	near(held, v, v * 0.01, "sube, corta y tritura arriba sin pérdidas")
	# mover la rampa con madera encima la lleva consigo
	var w2 := log_at(up.to_global(up.point(0.5)) + Vector3(0, 0.3, 0), 2.0, 0.12)
	await secs(1.5)
	check(w2.carrier == up, "va por la rampa")
	Game.hud.start_build()
	var bd: Builder = Game.world.builder
	bd.select([up])
	bd.begin_move()
	bd.aim(cell_pos(p, 8, 7))
	check(bd.confirm(), "se mueve la rampa: %s" % bd.why)
	await secs(0.3)
	check(w2.carrier == up and up.to_local(w2.global_position).abs().x < 0.3, "con su tronco")
	bd.stop()
	Game.hud.set_mode("walk")


func test_guardar_cintas_nuevas() -> void:
	var p := give_parcel()
	p.place("cinta_sube", Vector2i(3, 7), 0, 0)
	p.place("curva_izq", Vector2i(7, 7), 0, 0)
	p.place("cargador", Vector2i(9, 7), 0, 0)
	p.place("aparcamiento", Vector2i(1, 9), 0, 0)
	put(cell_pos(p, 6, 9).x, cell_pos(p, 6, 9).z)
	await secs(0.5)
	for i in 3:
		var b: Conveyor = p.objects[i]
		log_at(b.to_global(b.point(0.4)) + Vector3(0, 0.3, 0), 2.0, 0.12)
	await secs(2.0)
	check(Game.wood.pieces.all(func(w: WoodPiece) -> bool: return w.carrier != null), "van en marcha")
	var at: Array = Game.wood.pieces.map(func(w: WoodPiece) -> Vector3: return w.global_position)
	check(Save.save_game(), "guarda")
	await fresh(true)
	await secs(0.8)
	check(Game.world.parcels[0].objects.size() == 4 and Game.wood.pieces.size() == 3, "vuelven las estructuras y la madera")
	for i in 3:
		var w: WoodPiece = Game.wood.pieces[i]
		check(w.carrier != null and w.global_position.distance_to(at[i]) < 2.5, "%s: sigue en su cinta" % Game.world.parcels[0].objects[i].id)


func test_boton_descargar() -> void:
	var p := give_parcel()
	p.place("cinta", Vector2i(3, 8), 0, 0)
	p.place("cinta", Vector2i(3, 7), 0, 0)
	p.place("cortadora", Vector2i(3, 6), 0, 0)
	var out: Conveyor = p.place("cinta", Vector2i(3, 4), 0, 0)
	var v := Vehicle.create("camioneta")
	Game.world.add_child(v)
	v.global_transform = Transform3D(Basis(), cell_pos(p, 6, 6, 0.4))
	var c := cell_pos(p, 4, 5)
	put(c.x, c.z)
	await secs(1.0)
	var ld: Loader = Game.player.loader
	check(not Game.hud.b["unload"].visible, "con la caja vacía no hay botón")
	var vol := 0.0
	for i in 5:
		var w := log_at(v.global_transform * Vector3(-0.5 + 0.25 * i, 1.3, 1.25), 2.0, 0.1)
		vol += w.data.volume()
	await secs(1.5)
	check(v.cargo().size() == 5, "caja con troncos")
	check(ld.belts()[0] != out and not out in ld.belts(), "prefiere el principio de la línea, no lo que sale de la máquina")
	check(Game.hud.b["unload"].visible and Game.hud._belt_mark.visible, "aparece el botón y señala la cinta")
	await button("unload")
	await secs(1.2)
	check(v.cargo().size() == 4, "un toque descarga una pieza")
	await button("unload", 9.0)
	for i in 60 * 60:
		await get_tree().physics_frame
		if Game.wood.pieces.all(func(w: WoodPiece) -> bool: return w.data.kind == "plank") and p.objects.all(func(b: Buildable) -> bool: return b.contents().is_empty()):
			break
	check(v.cargo().is_empty(), "mantenerlo vacía la caja (quedan %d)" % v.cargo().size())
	near(total_volume(), vol * 0.8, vol * 0.01, "todo pasa por la cortadora")
	# sin cintas cerca no hay botón
	log_at(v.global_transform * Vector3(0, 1.3, 1.25), 2.0, 0.1)
	for o in p.objects.duplicate():
		p.remove(o)
	await secs(0.6)
	check(not Game.hud.b["unload"].visible, "sin cintas no hay botón")


func test_aparcamiento() -> void:
	var p := give_parcel()
	Game.money = 5000
	var bd: Builder = Game.world.builder
	put(cell_pos(p, 9, 8).x, cell_pos(p, 9, 8).z)
	await secs(0.3)
	check(Game.world.shop.buy_pack("aparcamiento") and Game.packs.has("aparcamiento"), "el plano se compra en la tienda")
	Game.hud.start_build()
	var cash: int = Game.money
	bd.take("aparcamiento")
	bd.cell = Vector2i(3, 6)
	bd._refresh()
	check(bd.confirm(), "se coloca: %s" % bd.why)
	check(cash - Game.money == DB.pieces["aparcamiento"]["price"], "cuesta monedas, no madera")
	check(bd.refund()[0] == DB.pieces["aparcamiento"]["price"], "y las devuelve")
	bd.stop()
	Game.hud.set_mode("walk")
	var pk: Parking = p.objects[-1]
	var far := Vector3(-24, 0, 60)
	var v := Vehicle.create("camioneta")
	Game.world.add_child(v)
	v.global_transform = Transform3D(Basis(), GeoMap.ground(far) + Vector3(0, 0.5, 0))
	await secs(1.5)
	# cargado no viaja
	var w := log_at(v.global_transform * Vector3(0, 1.4, 1.25), 2.0, 0.12)
	await secs(1.0)
	check(Parking.bring(v, p) == "Va cargado" and v.global_position.distance_to(pk.global_position) > 20.0, "con carga no se trae")
	Game.hud.open_parking(pk)
	await secs(0.2)
	check(Game.hud.modal != null, "abre el panel")
	Game.hud.close_modal()
	Game.wood.remove(w)
	await secs(0.2)
	check(Parking.bring(v, p) == "", "vacío sí")
	await secs(2.5)
	check(Parking.is_home(v) and v.global_basis.y.y > 0.99, "queda en la plaza %s" % pk.to_local(v.global_position))
	check((-v.global_basis.z).dot(-pk.global_basis.z) > 0.99 and v.linear_velocity.length() < 0.2, "recto y quieto")
	# una plaza, un vehículo
	var big := Vehicle.create("camion_grua")
	Game.world.add_child(big)
	big.global_transform = Transform3D(Basis(), GeoMap.ground(far) + Vector3(0, 0.6, 0))
	await secs(1.0)
	check(Parking.bring(big, p) == "No hay plaza libre", "ocupada")
	var second: Parking = p.place("aparcamiento", Vector2i(7, 7), 0, 0)
	await secs(0.1)
	# lejos de la base no hay atajo: el botón solo sale dentro de la parcela
	big.enter(Game.player)
	await secs(0.8)
	check(not Game.hud.b["park"].visible and not Game.hud.b["dock"].visible, "fuera de la parcela no sale el botón")
	Game.hud.park_here()
	check(big.global_position.distance_to(pk.global_position) > 20.0, "ni funciona")
	big.relocate(Transform3D(Basis(Vector3.UP, PI * 0.5), cell_pos(p, 6, 8, 0.3)))
	await secs(1.0)
	check(Game.hud.b["park"].visible, "dentro, de vacío, sí")
	await button("park")
	await secs(2.0)
	check(second.holds(big) and Game.player.global_position.distance_to(second.global_position) < 3.0, "el camión más largo, en la otra plaza con su conductor")
	check(not Game.hud.b["park"].visible, "aparcado ya no sale")
	big.exit()


func test_aparcar_con_remolque() -> void:
	var p := give_parcel("p_robledal")
	var small: Parking = p.place("aparcamiento", Vector2i(2, 12), 0, 0)
	var xl: Parking = p.place("aparcamiento_grande", Vector2i(6, 12), 0, 0)
	put(cell_pos(p, 9, 8).x, cell_pos(p, 9, 8).z)
	for k: Array in [["camioneta", "remolque_ligero", small], ["camion", "remolque_maderero", xl], ["camion_grua", "remolque_gondola", xl]]:
		var r: Array = await rig(k[0], k[1], Vector2(-24, 60))
		r[1].hitch(r[0], true)
		await secs(0.5)
		check(Parking.refusal(r[1], p).begins_with("Enganchado"), "un remolque enganchado no va solo")
		var w := log_at(r[1].to_global(Vector3(0, 1.6, 0.3)), 1.6, 0.12)
		await secs(0.8)
		check(Parking.bring(r[0], p) == "Va cargado", "%s: con carga en el remolque no viaja" % k[0])
		Game.wood.remove(w)
		await secs(0.1)
		check(Parking.bring(r[0], p) == "", "%s: viaja con su remolque" % k[0])
		await secs(2.5)
		check(r[0].trailer == r[1] and k[2].holds(r[0]) and k[2].holds(r[1]), "%s: los dos en la misma plaza, enganchados %s %s" % [k[0], k[2].to_local(r[0].global_position), k[2].to_local(r[1].global_position)])
		check(r[1].global_basis.y.y > 0.99 and r[1].linear_velocity.length() < 0.2 and r[1].coupler().distance_to(r[0].hitch_point()) < 0.1, "%s: recto y bien unido" % k[0])
		r[1].queue_free()
		r[0].trailer = null
		r[0].queue_free()
		await secs(0.1)
	p.remove(xl)
	var q: Array = await rig("camion", "remolque_maderero", Vector2(-24, 60))
	q[1].hitch(q[0], true)
	await secs(0.5)
	check("XL" in Parking.bring(q[0], p), "sin plaza grande lo explica")


func test_zona_del_cargador() -> void:
	var p := give_parcel()
	var first: Conveyor = p.place("cinta", Vector2i(5, 8), 0, 0)
	var fd: Feeder = p.place("cargador", Vector2i(5, 7), 0, 0)
	check(p.check("valla", Vector2i(5, 5), 0, 0) == "" and p.check("farol", Vector2i(3, 5), 0, 0) == "Espacio ocupado" and p.check("farol", Vector2i(3, 7), 0, 0) == "", "reserva el sitio del vehículo y nada más")
	put(cell_pos(p, 4, 7).x, cell_pos(p, 4, 7).z)
	await secs(0.3)
	check(fd.interact_info().is_empty(), "sin vehículos no hay botón")
	var v := Vehicle.create("camioneta")
	Game.world.add_child(v)
	v.global_transform = Transform3D(Basis(Vector3.UP, 2.0), cell_pos(p, 9, 2, 0.4))
	await secs(1.0)
	var on := []
	for i in 3:
		on.append(log_at(v.global_transform * Vector3(-0.4 + 0.4 * i, 1.2, 1.25), 1.8, 0.11))
		on[i].global_basis = v.global_basis * Basis(Vector3.RIGHT, PI * 0.5)
	await secs(1.0)
	check(v.cargo().size() == 3, "lleva algo")
	check(Game.hud._ctx == fd, "a pie, el botón sale junto al cargador")
	await button("ctx")
	var top := 0.0
	for i in 90:
		await get_tree().physics_frame
		for w: WoodPiece in on:
			top = maxf(top, w.linear_velocity.length())
	check(v.cargo().size() == 3 and top < 3.0, "se coloca sin perder la carga (%.1f m/s)" % top)
	check(absf(fd.to_local(v.global_position).z - Feeder.BAY_Z) < 0.4 and not fd.boxes().is_empty(), "ante la rampa %s" % fd.to_local(v.global_position))
	check(fd.waiting().is_empty(), "y ya no lo pide")
	log_at(first.to_global(Vector3(0, 1.1, 0)), 1.8, 0.11)
	await secs(8.0)
	check(v.cargo().size() == 4, "y carga (%d)" % v.cargo().size())
	# ocupada
	var big := Vehicle.create("camion_grua")
	Game.world.add_child(big)
	big.global_transform = Transform3D(Basis(Vector3.UP, PI * 0.5), cell_pos(p, 5, 1, 0.5))
	await secs(1.0)
	check(fd.dock(big) == "La zona de carga está ocupada", "de uno en uno")
	v.queue_free()
	await secs(1.0)
	check("madera" in fd.dock(big), "avisa si lo que estorba es madera")
	for w in Game.wood.pieces.duplicate():
		Game.wood.remove(w)
	await secs(0.1)
	# de pie en medio de la zona: se aparta sin salir despedido
	put(fd.to_global(Vector3(0.5, 0, -4)).x, fd.to_global(Vector3(0.5, 0, -4)).z)
	await secs(0.3)
	check(fd.dock(big) == "", "con alguien en medio")
	var pos: Vector3 = Game.player.global_position
	await secs(1.0)
	check(Game.player.global_position.distance_to(pos) < 1.0 and Game.player.global_position.distance_to(fd.to_global(Vector3(0.5, 0, -4))) < 4.0, "se aparta a un lado %s" % fd.to_local(Game.player.global_position))
	big.relocate(Transform3D(Basis(Vector3.UP, PI * 0.5), cell_pos(p, 5, 1, 0.5)))
	await secs(1.0)
	# conduciendo, los tres tamaños quedan con la caja a tiro y en los dos sentidos
	big.enter(Game.player)
	await secs(0.8)
	check(Game.hud.b["dock"].visible, "conduciendo también hay botón")
	await button("dock")
	await secs(1.0)
	check(big in fd.boxes() and Loader.box_dist(big, fd.to_global(Vector3(0, 0, -2.6))) < 1.2, "el camión grúa, a tiro")
	check(not Game.hud.b["dock"].visible, "colocado, desaparece")
	big.exit()
	await secs(0.2)
	big.queue_free()
	await secs(0.1)
	for w in Game.wood.pieces.duplicate():
		Game.wood.remove(w)


func test_cargador_con_remolque() -> void:
	var p := give_parcel("p_robledal")
	var fd: Feeder = p.place("cargador", Vector2i(8, 8), 0, 0)
	put(cell_pos(p, 8, 10).x, cell_pos(p, 8, 10).z)
	var c := cell_pos(p, 9, 3)
	var r: Array = await rig("camion", "remolque_maderero", Vector2(c.x - 6, c.z), PI * 0.5)
	r[1].hitch(r[0], true)
	await secs(1.0)
	var tip := fd.to_global(Vector3(0, 0, -2.6))
	check(fd.dock(r[0]) == "", "primero el camión")
	await secs(1.5)
	check(r[0].trailer == r[1] and Loader.box_dist(r[0], tip) < 0.6, "su caja delante")
	check(fd.dock(r[0]) == "", "al repetir, el remolque")
	await secs(1.5)
	check(r[0].trailer == r[1] and Loader.box_dist(r[1], tip) < 0.6 and r[1].global_basis.y.y > 0.99, "la del remolque delante (%.1f)" % Loader.box_dist(r[1], tip))


func test_ramas_atraviesan() -> void:
	var p := give_parcel()
	var first: Conveyor = p.place("cinta", Vector2i(3, 9), 0, 0)
	p.place("cortadora", Vector2i(3, 8), 0, 0)
	p.place("cinta", Vector2i(3, 6), 0, 0)
	p.place("refinadora", Vector2i(3, 5), 0, 0)
	p.place("cinta", Vector2i(3, 3), 0, 0)
	var st: Storage = p.place("almacen", Vector2i(3, 2), 0, 0)
	put(cell_pos(p, 6, 8).x, cell_pos(p, 6, 8).z)
	await secs(0.5)
	var at := first.to_global(Vector3(0, 1.1, 0))
	var b := log_at(at, 1.5, 0.05, "pino", "branch")
	var bd := b.data
	var vol := bd.volume()
	await secs(3.0)
	var l := log_at(at, 2.0, 0.12)
	var lv := l.data.volume()
	await secs(3.0)
	var thick := log_at(at + Vector3(0, 0.3, 0), 1.0, 0.4)
	var td := thick.data
	var t := 0
	while t < 70 and (not td in st.items or not Game.wood.pieces.is_empty() or p.objects.any(func(o: Buildable) -> bool: return not o is Storage and not o.contents().is_empty())):
		await secs(1.0)
		t += 1
	check(bd in st.items and is_equal_approx(bd.volume(), vol) and bd.kind == "branch", "la rama llega tal cual")
	check(td in st.items, "el tronco demasiado grueso también pasa")
	var out := 0.0
	for d in st.items:
		if d.kind == "refined":
			out += d.volume()
	near(out, lv * 0.72, lv * 0.01, "y el tronco de detrás sí se trabaja")
	# con las ramas sin cortar también cruza, sin perder nada
	var tree := WoodData.make_log("pino", 2.0, 0.12, 0.1)
	tree.branches.append({"t": 1.0, "yaw": 0.0, "pitch": 1.0, "len": 1.0, "r0": 0.04, "r1": 0.02})
	var tv := tree.volume()
	Game.wood.spawn(tree, Transform3D(Basis(Vector3.RIGHT, PI * 0.5), at + Vector3(0, 0.3, 0)))
	t = 0
	while t < 40 and not tree in st.items:
		await secs(1.0)
		t += 1
	check(tree in st.items and is_equal_approx(tree.volume(), tv) and tree.branches.size() == 1, "un tronco sin desramar cruza entero")


class Tap extends Node:
	var act: Callable
	var done := false
	var result: Variant

	func _input(e: InputEvent) -> void:
		if e is InputEventKey and not done:
			result = act.call()
			done = true


## Hace algo justo cuando llega un evento de entrada, como al tocar un botón en el teléfono.
func tapped(act: Callable) -> Variant:
	var t := Tap.new()
	t.act = act
	add_child(t)
	var e := InputEventKey.new()
	e.keycode = KEY_F24
	e.pressed = true
	Input.parse_input_event(e)
	for i in 30:
		if not t.done:
			await get_tree().process_frame
	check(t.done, "llega el toque")
	t.queue_free()
	return t.result


func test_traslado_desde_la_pantalla() -> void:
	# un toque llega entre dibujar y el siguiente paso de física, que no debe devolver nada a donde estaba
	var p := give_parcel("p_robledal")
	var xl: Parking = p.place("aparcamiento_grande", Vector2i(6, 12), 0, 0)
	var c := cell_pos(p, 12, 4)
	var r: Array = await rig("camion", "remolque_maderero", Vector2(c.x, c.z))
	r[1].hitch(r[0], true)
	r[0].enter(Game.player)
	await secs(1.0)
	for i in 3:
		var from: Transform3D = r[0].global_transform
		check(await tapped(func() -> String: return Parking.bring(r[0], p)) == "", "se pide")
		await secs(0.5)
		check(xl.holds(r[0]) and xl.holds(r[1]), "aparca, con remolque %s" % xl.to_local(r[0].global_position))
		await tapped(func() -> void: r[0].relocate(from))
		await secs(1.0 + 0.1 * i)
		check(r[0].global_position.distance_to(from.origin) < 0.6 and r[1].global_position.distance_to(from.origin) < 9.0, "y vuelve (%.1f)" % r[0].global_position.distance_to(from.origin))
	var was: Vector3 = r[0].global_position
	await tapped(r[0].unstick)
	await secs(0.5)
	check(r[0].global_position.distance_to(was) > 1.5, "Desatascar también aparta el vehículo")


func test_cargador_de_partida_antigua() -> void:
	# en la 0.10.0 se podía poner algo justo delante, o el cargador en el borde
	var p := give_parcel()
	p.load_data([["cinta", 5, 6, 0, 1, {}], ["cargador", 5, 9, 0, 0, {}], ["farol", 3, 7, 0, 0, {}], ["cargador", 1, 2, 0, 0, {}]])
	check(p.objects.size() == 4, "se carga todo")
	check(p.receiver_at(Vector2i(5, 6), 0) == p.objects[0], "la cinta de delante sigue recibiendo")
	check(p.receiver_at(Vector2i(4, 7), 0) == null and not p.solid_at(Vector2i(4, 7), 0), "la zona del vehículo no es una máquina")
	p.remove(p.objects[1])
	await secs(0.1)
	check(p.check("cinta", Vector2i(5, 6), 0, 0) == "Espacio ocupado" and p.check("cinta", Vector2i(5, 9), 0, 0) == "", "al quitarlo, lo demás conserva su sitio")


func test_sin_produccion_lejos() -> void:
	var p := give_parcel()
	var m: Machine = p.place("cortadora", Vector2i(3, 5), 0, 0)
	m.queue.append(WoodData.make_log("pino", 2.0, 0.15, 0.14))
	put(-100, 0)
	await secs(8.0)
	check(m.pending.is_empty() and Game.wood.pieces.is_empty(), "lejos de la parcela las máquinas se paran")


func test_construccion() -> void:
	var p := give_parcel()
	for k in DB.packs:
		Game.packs[k] = true
	var c := cell_pos(p, 5, 5)
	put(c.x, c.z)
	await secs(0.4)
	for i in 14:
		board_at(cell_pos(p, 1, 1, 0.5 + 0.1 * i), "refined", 3.0)
	await secs(1.5)
	var bd: Builder = Game.world.builder
	bd.start(p)
	var r0 := p.refined_available()
	bd.take("suelo")
	bd.aim(cell_pos(p, 6, 6))
	check(bd.confirm(), "coloca un suelo: %s" % bd.why_not())
	near(r0 - p.refined_available(), DB.pieces["suelo"]["wood"], 0.0045, "gasta la madera justa")
	check(bd.cell != Vector2i(6, 6) and bd.why == "", "pasa sola al hueco siguiente")
	bd.aim(cell_pos(p, 6, 6))
	check(not bd.confirm(), "no se solapa")
	bd.take("pared")
	bd.aim(cell_pos(p, 6, 6))
	check(bd.confirm(), "pared: %s" % bd.why_not())
	bd.take("suelo")
	bd.set_level(1)
	bd.aim(cell_pos(p, 6, 6))
	check(bd.confirm(), "suelo en la planta 1: %s" % bd.why_not())
	bd.aim(cell_pos(p, 10, 2))
	check(not bd.confirm(), "no flota sin apoyo")
	bd.set_level(0)
	for id: String in DB.prefabs:
		bd.take(id)
		bd.aim(cell_pos(p, 3 if id == "cobertizo" else 8, 6 if id == "cobertizo" else 5))
		var n := p.objects.size()
		if p.refined_available() < Prefabs.wood_cost(id):
			for i in 30:
				p.objects[0].set_meta("x", 1)
				var w := board_at(cell_pos(p, 0, 9, 0.4 + 0.1 * i), "refined", 3.0)
				w.freeze = true
		var why := bd.why_not()
		check(bd.confirm(), "%s: %s" % [id, why])
		check(p.objects.size() > n + 8, "%s crea sus piezas" % id)
	# demoler
	bd.take("cinta")
	bd.aim(cell_pos(p, 1, 8))
	var m := Game.money
	check(bd.confirm(), "cinta: %s" % bd.why)
	check(Game.money < m, "la cinta se paga")
	bd.cancel()
	bd.select([p.receiver_at(Vector2i(1, 8), 0)])
	bd.remove_selected()
	check(p.receiver_at(Vector2i(1, 8), 0) == null and bd.selection.is_empty(), "demuele")
	check(Game.money == m, "devuelve el dinero de la máquina")
	bd.stop()


## Entra en construcción con la vista desde el sur y devuelve dónde se ve un punto de la parcela.
func build_view(p: Parcel, x: float, z: float) -> void:
	Game.camera.yaw = 0.0
	Game.camera.pitch = 0.95
	Game.camera.free_dist = 17.0
	var c := cell_pos(p, x, z)
	put(cell_pos(p, 10, 8).x, cell_pos(p, 10, 8).z)
	await secs(0.3)
	Game.hud.start_build()
	Game.world.builder.aim(c)
	Game.world.builder._pan(Vector3.ZERO)
	await secs(1.0)


func on_screen(b: Buildable) -> Vector2:
	return Game.camera.cam.unproject_position(b.to_global(Buildable.bounds(b.id).get_center()))


func finger(from: Vector2, to := Vector2.INF, hold := 0.0) -> void:
	var e := InputEventScreenTouch.new()
	e.position = from
	e.pressed = true
	Game.hud._input(e)
	await secs(maxf(0.05, hold))
	if to.is_finite():
		for i in 12:
			var d := InputEventScreenDrag.new()
			d.position = from.lerp(to, (i + 1) / 12.0)
			d.relative = (to - from) / 12.0
			Game.hud._input(d)
			await secs(0.02)
	var u := InputEventScreenTouch.new()
	u.position = to if to.is_finite() else from
	Game.hud._input(u)
	await secs(0.1)


## Todo con el dedo: elegir, arrastrar, lo que no cabe, deshacer, girar y cerrar.
func test_construir_elegir_y_mover() -> void:
	var p := give_parcel()
	var st: Storage = p.place("almacen", Vector2i(3, 5), 0, 0)
	st.items.append(WoodData.make_log("pino", 2.0, 0.15, 0.14))
	var ct := p.place("cinta", Vector2i(6, 5), 0, 0)
	await build_view(p, 5, 6)
	var bd: Builder = Game.world.builder
	check(bd.mode == Builder.Mode.SELECT and bd.selection.is_empty(), "se entra sin nada en la mano")
	await finger(on_screen(st))
	check(bd.selection == [st], "un toque elige lo que se ve")
	check(Props.meshes(st.model)[0].material_overlay != null and bd._marks != null, "y queda resaltado")
	check(Game.hud._palette._sel.visible and not Game.hud._palette._shop.visible, "salen sus acciones en lugar del catálogo")
	# arrastrar lo elegido
	var step: Vector2 = Game.camera.cam.unproject_position(cell_pos(p, 3, 8)) - Game.camera.cam.unproject_position(cell_pos(p, 3, 5))
	var money := Game.money
	await finger(on_screen(st), on_screen(st) + step)
	check(st.cell == Vector2i(3, 8), "arrastrado tres celdas: %s" % st.cell)
	check(bd.mode == Builder.Mode.SELECT and bd.selection == [st] and st.visible, "se queda puesto y elegido")
	check(st.items.size() == 1 and Game.money == money, "conserva su contenido y no cuesta nada")
	check(p.receiver_at(Vector2i(3, 8), 0) == st and p.receiver_at(Vector2i(3, 5), 0) == null, "la cuadrícula lo sabe")
	near(st.position.z, Buildable.local_xf("almacen", Vector2i(3, 8), 0, 0).origin.z, 0.001, "y está donde dice")
	# encima de otra cosa no se queda
	await finger(on_screen(ct), on_screen(st), 0.35)
	check(bd.selection == [ct] and bd.mode == Builder.Mode.MOVE and bd.why == "Espacio ocupado", "mantener pulsado levanta otra; ocupado avisa (%s)" % bd.why)
	bd.cancel()
	check(ct.cell == Vector2i(6, 5) and ct.visible and bd.mode == Builder.Mode.SELECT, "cancelar la devuelve")
	bd.undo()
	check(st.cell == Vector2i(3, 5), "deshacer")
	# lo que antes ignoraba el lado izquierdo de la pantalla
	var left: Vector2 = Game.camera.cam.unproject_position(cell_pos(p, 1, 8))
	check(left.x < Game.hud.root.size.x * 0.42 and left.distance_to(Game.hud._joy_home()) > 112.0, "punto en la zona del joystick, fuera de su dibujo %s" % left)
	bd.select([st])
	await finger(left)
	check(bd.selection.is_empty(), "tocar el suelo suelta la selección, también a la izquierda")
	# pellizco: acerca la vista y no elige nada
	var far := Game.camera.free_dist as float
	var c: Vector2 = Game.hud.root.size * Vector2(0.5, 0.35)
	touch(0, c, true)
	touch(1, c + Vector2(80, 0), true)
	for i in 8:
		var d := InputEventScreenDrag.new()
		d.index = 1
		d.position = c + Vector2(90 + i * 10, 0)
		Game.hud._input(d)
	touch(1, c + Vector2(160, 0), false)
	touch(0, c, false)
	near(Game.camera.free_dist, far * 0.5, 0.1, "pellizcar al doble acerca a la mitad")
	check(bd.selection.is_empty() and Game.hud._cam_finger == -1 and Game.hud._pinch == -1, "y no deja dedos colgados")
	Game.camera.free_dist = far
	await secs(1.0)
	# tocar otra vez el mismo punto elige lo de detrás
	p.place("suelo", Vector2i(8, 5), 0, 0)
	var wall := p.place("pared", Vector2i(8, 5), 0, 2)
	await secs(0.1)
	var at := on_screen(wall)
	await finger(at)
	check(bd.selection == [wall], "primero, lo de delante")
	await finger(at)
	check(bd.selection.size() == 1 and bd.selection[0] != wall, "después, lo de detrás")
	bd.select([ct])
	bd.rotate_item()
	check(ct.rot == 1 and ct.cell == Vector2i(6, 5), "gira en el sitio")
	bd.duplicate_selected()
	var n := p.objects.size()
	check(bd.confirm() and p.objects.size() == n + 1 and p.objects[-1].rot == 1, "otra igual")
	Game.hud.go_back()
	check(bd.mode == Builder.Mode.SELECT and Game.hud.mode == "build", "atrás cancela antes de salir")
	Game.hud.stop_build()
	check(Props.meshes(st.model)[0].material_overlay == null, "al salir no queda nada resaltado")


## Mover cintas cargadas, líneas y edificios enteros.
func test_construir_grupos() -> void:
	var p := give_parcel()
	var a: Conveyor = p.place("cinta", Vector2i(2, 6), 0, 0)
	var m := p.place("cortadora", Vector2i(2, 5), 0, 0)
	var last: Conveyor = p.place("cinta", Vector2i(2, 3), 0, 0)
	var far := p.place("cinta", Vector2i(9, 9), 0, 0)
	for x in [5, 6]:
		p.place("suelo", Vector2i(x, 4), 0, 0)
		p.place("pared", Vector2i(x, 4), 0, 0)
		p.place("suelo", Vector2i(x, 4), 1, 0)
	put(cell_pos(p, 2, 6).x + 3.0, cell_pos(p, 2, 6).z + 3.0)
	await secs(0.4)
	var w := log_at(cell_pos(p, 2, 3, 1.0), 1.2, 0.1)
	for i in 60:
		if last.items.size() > 0:
			break
		await get_tree().physics_frame
	check(last.items.size() == 1, "la cinta lleva madera")
	Game.hud.start_build()
	var bd: Builder = Game.world.builder
	bd.select([m])
	bd.select_linked()
	check(bd.selection.size() == 3 and not far in bd.selection, "«Todo junto» coge la línea (%d)" % bd.selection.size())
	bd.begin_move()
	bd.cell += Vector2i(0, 2)
	bd._reanchor()
	check(bd.confirm(), "se mueve la línea entera: %s" % bd.why)
	check(a.cell == Vector2i(2, 8) and m.cell == Vector2i(2, 7), "cada una en su sitio")
	check(w.carrier == last and p.cell_at(w.global_position) == last.cell and last.cell == Vector2i(2, 5), "la madera va con ella")
	bd.select([p.objects.filter(func(b: Buildable) -> bool: return b.id == "pared")[0]])
	bd.select_linked()
	check(bd.selection.size() == 6, "el edificio entero (%d)" % bd.selection.size())
	bd.rotate_item()
	check(bd.mode == Builder.Mode.SELECT, "gira entero: %s" % bd.why)
	var cells := {}
	for b in bd.selection:
		cells[b.cell] = true
	check(cells.size() == 2 and bd.selection.all(func(b: Buildable) -> bool: return b.id != "pared" or b.rot == 1), "las piezas siguen juntas")
	bd.begin_move()
	bd.cell = Vector2i(0, 0)
	bd.level = 1
	bd._refresh()
	check(bd.why != "", "no se queda en el aire: %s" % bd.why)
	bd.cancel()
	# la planta alta sola necesita apoyo
	bd.select([p.objects.filter(func(b: Buildable) -> bool: return b.level == 1)[0]])
	bd.begin_move()
	bd.aim(cell_pos(p, 10, 2))
	check(bd.why == "Necesita apoyo debajo", "suelo alto sin apoyo: %s" % bd.why)
	bd.cancel()
	# los troncos sueltos que pilla debajo una máquina salen a un lado, no bajo tierra
	var logs := []
	for i in 5:
		logs.append(log_at(cell_pos(p, 9, 6, 0.2) + Vector3(-0.8 + 0.4 * i, 0, 0), 2.0, 0.15))
	await secs(0.8)
	bd.take("trituradora")
	bd.aim(cell_pos(p, 9, 6))
	check(bd.confirm(), "máquina sobre troncos: %s" % bd.why)
	await secs(1.5)
	for l: WoodPiece in logs:
		check(is_instance_valid(l) and p.to_local(l.global_position).y > 0.05 and l.linear_velocity.length() < 1.0, "tronco a salvo")
	# el personaje se aparta si le ponen una máquina encima
	var pc := p.cell_at(Game.player.global_position)
	bd.take("prensa")
	bd.aim(Game.player.global_position)
	check(bd.confirm(), "coloca donde está el personaje: %s" % bd.why)
	await secs(0.3)
	check(p.receiver_at(p.cell_at(Game.player.global_position), 0) == null and pc != p.cell_at(Game.player.global_position), "y este se aparta")
	bd.stop()


## ------------------------------------------------------------- persistencia

func test_guardar_y_cargar() -> void:
	var p := give_parcel()
	Game.zones["abedular"] = true
	Game.add_stat("sold_volume", 3.25)
	Game.player.take_tool("hacha_acero")
	p.place("cinta", Vector2i(2, 5), 0, 0)
	var m: Machine = p.place("cortadora", Vector2i(3, 5), 0, 0)
	m.queue.append(WoodData.make_log("roble", 2.0, 0.15, 0.14))
	var st: Storage = p.place("almacen", Vector2i(8, 5), 0, 0)
	for i in 40:
		st.items.append(WoodData.make_board("refined", "nogal", 2.0 + i * 0.01, 0.2, 0.06, 1.05))
	var srt: Sorter = p.place("clasificadora", Vector2i(1, 1), 0, 2)
	srt.filters = ["none", "hq", "log"]
	var g := GeoMap.ground(Vector3(0, 0, 60))
	log_at(g + Vector3(0, 0.4, 0), 3.0, 0.2)
	Game.world.shop.buy_vehicle("camioneta")
	Game.world.trees[3].fell(0.5, Vector3.ZERO)
	await secs(3.0)
	var money := Game.money
	var np: int = Game.wood.pieces.size()
	var val := 0
	for w in Game.wood.pieces:
		val += w.data.value()
	var sv := 0.0
	for d in st.items:
		sv += d.volume()
	var pos: Vector3 = Game.player.global_position
	check(Save.save_game(), "guarda")
	await fresh(true)
	check(Game.money == money, "dinero")
	check(Game.zones.has("abedular") and Game.parcels.has("p_pinar"), "zonas y parcelas")
	near(Game.stat("sold_volume"), 3.25, 1e-4, "estadísticas")
	check("hacha_acero" in Game.player.tools, "herramientas")
	check(Game.wood.pieces.size() == np, "piezas %d = %d" % [Game.wood.pieces.size(), np])
	var val2 := 0
	for w in Game.wood.pieces:
		val2 += w.data.value()
	check(val == val2, "valor de las piezas")
	check(Game.world.trees[3].state == ForestTree.State.STUMP, "tocón")
	check(get_tree().get_nodes_in_group("vehicle").size() == 1, "vehículo")
	var st2: Storage = get_tree().get_first_node_in_group("storage")
	var sv2 := 0.0
	for d in st2.items:
		sv2 += d.volume()
	check(st2.items.size() == 40 and absf(sv - sv2) < 1e-4, "almacén íntegro")
	for b in Game.world.parcels[0].objects:
		if b is Sorter:
			check(b.filters == ["none", "hq", "log"], "filtros de la clasificadora")
	check(pos.distance_to(Game.player.global_position) < 1.0, "posición")
	# copia de seguridad
	Save.save_game()
	var f := FileAccess.open(Save.path, FileAccess.WRITE)
	f.store_string("{roto")
	f.close()
	check(not Save.load_file().is_empty(), "una partida corrupta recurre a la copia .bak")


func test_regeneracion_lenta() -> void:
	var t: ForestTree = Game.world.trees[0]
	t.fell(0.5, Vector3.ZERO)
	Game.playtime += ForestTree.STUMP_TIME * 0.9
	t.tick_growth()
	check(t.state == ForestTree.State.STUMP, "sigue siendo tocón")
	Game.playtime += ForestTree.STUMP_TIME * 0.2
	t.tick_growth()
	check(t.state == ForestTree.State.GROWING and not t.can_cut(), "brota")
	Game.playtime += ForestTree.GROW_TIME * 1.1
	t.tick_growth()
	check(t.state == ForestTree.State.STANDING, "vuelve a estar talable")


func test_abandono() -> void:
	var a := log_at(GeoMap.ground(Vector3(0, 0, -60)) + Vector3(0, 0.4, 0))
	var b := log_at(Game.world.sale.global_position + Vector3(0, 0.6, 0))
	put(-24, 115)
	await secs(1.0)
	Game.playtime += WoodManager.ABANDON_TIME + 60.0
	Game.wood._cleanup(Game.player.global_position)
	await secs(0.2)
	check(not is_instance_valid(a) or a.is_queued_for_deletion(), "la madera abandonada se retira")
	check(is_instance_valid(b), "la de la base se conserva")


## ------------------------------------------------------------- interfaz

func test_paneles() -> void:
	var h: HUD = Game.hud
	var p := give_parcel("p_abedular")
	var st: Storage = p.place("almacen", Vector2i(5, 5), 0, 0)
	st.items.append(WoodData.make_board("refined", "nogal", 2.0, 0.2, 0.06))
	var so: Sorter = p.place("clasificadora", Vector2i(1, 5), 0, 0)
	for cb: Callable in [h.open_shop.bind(Game.world.shop), h.open_gate.bind(get_tree().get_first_node_in_group("gate")), h.open_parcel.bind(Game.world.parcels[0]), h.open_storage.bind(st), h.open_sorter.bind(so), h.open_pause]:
		cb.call()
		await get_tree().process_frame
		check(h.modal != null and h.blocks_player(), "panel abierto")
		h.close_modal()
		await get_tree().process_frame
	check(not get_tree().paused, "al cerrar no queda en pausa")
	for i in 4:
		h._open(Panels.shop(Game.world.shop, h, i))
		await get_tree().process_frame
	h.close_modal()
	put(cell_pos(p, 3, 3).x, cell_pos(p, 3, 3).z)
	await secs(0.3)
	h.start_build()
	check(h.mode == "build", "modo construcción")
	for i in 3:
		h._palette.cat = i
		h._palette.refresh()
		await get_tree().process_frame
	h.stop_build()
	check(h.mode == "walk" and not h.blocks_player(), "vuelve a caminar")


func test_multitactil() -> void:
	var h: HUD = Game.hud
	put(0, 60)
	await secs(0.3)
	var send := func(i: int, pos: Vector2, down: bool) -> void:
		var e := InputEventScreenTouch.new()
		e.index = i
		e.position = pos
		e.pressed = down
		h._input(e)
	var drag := func(i: int, pos: Vector2, rel: Vector2) -> void:
		var e := InputEventScreenDrag.new()
		e.index = i
		e.position = pos
		e.relative = rel
		h._input(e)
	var z0 := Game.player.global_position
	var yaw := Game.camera.yaw as float
	send.call(0, Vector2(170, 550), true)
	drag.call(0, Vector2(170, 470), Vector2(0, -80))
	send.call(1, Vector2(800, 300), true)
	for i in 30:
		drag.call(1, Vector2(800 + i * 5, 300), Vector2(5, 0))
		await secs(0.05)
	check(Game.player.global_position.distance_to(z0) > 2.0, "joystick mueve al jugador")
	check(absf(Game.camera.yaw - yaw) > 0.3, "a la vez que otro dedo gira la cámara")
	send.call(0, Vector2(170, 470), false)
	send.call(1, Vector2(950, 300), false)
	await secs(1.0)
	var z1 := Game.player.global_position
	await secs(0.5)
	check(Game.player.global_position.distance_to(z1) < 0.1, "al soltar se para")


## ------------------------------------------------------------- jugador simulado (solo entrada táctil)

func touch(i: int, pos: Vector2, down: bool) -> void:
	var e := InputEventScreenTouch.new()
	e.index = i
	e.position = pos
	e.pressed = down
	Game.hud._input(e)


func total_volume() -> float:
	var v := 0.0
	for p: WoodPiece in Game.wood.pieces:
		v += p.data.volume()
	return v


func button(id: String, hold := 0.05) -> bool:
	var b: TouchButton = Game.hud.b[id]
	if not b.is_visible_in_tree():
		return false
	touch(5, b.get_global_rect().get_center(), true)
	await secs(hold)
	touch(5, Vector2(-50, -50), false)
	return true


## Camina hasta quedar a `d` metros usando el joystick virtual.
func walk_to(p: Vector3, d := 0.6, limit := 40.0) -> bool:
	var pl: Player = Game.player
	var t := 0.0
	var c := Vector2(170, Game.hud.root.size.y - 165)
	touch(0, c, true)
	var stuck := 0.0
	while t < limit:
		var v := p - pl.global_position
		v.y = 0
		if v.length() < d:
			break
		var l: Vector3 = Game.camera.flat_basis().inverse() * v.normalized()
		var j := Vector2(l.x, l.z)
		if stuck > 0.5:
			j = j.rotated(1.2)      # rodea obstáculos
		var e := InputEventScreenDrag.new()
		e.index = 0
		e.position = Game.hud._joy_origin + j * 88.0
		Game.hud._input(e)
		await secs(0.1)
		t += 0.1
		stuck = stuck + 0.1 if pl.velocity.length() < 0.5 else maxf(0.0, stuck - 0.05)
	touch(0, c, false)
	await secs(0.15)
	if t >= limit:
		print("     bloqueado en ", pl.global_position, " hacia ", p, " sujeta ", Game.player.hands.held)
	return t < limit


func test_tutorial_completo_tactil() -> void:
	var t0 := Game.playtime
	var axe: ToolItem = get_tree().get_first_node_in_group("tool_item")
	check(await walk_to(axe.global_position, 1.2), "llega al hacha")
	check(await button("ctx"), "botón de recoger visible")
	await secs(0.3)
	check(Game.player.tool_id() == "hacha_vieja", "tiene el hacha")
	var goals: Goals = Game.hud.goals
	var tree: ForestTree = goals._tree()
	check(await walk_to(tree.global_position, tree.data.r0 + 0.9), "llega al árbol")
	check(await button("use", 14.0), "botón de talar visible")
	check(tree.state == ForestTree.State.STUMP, "tala manteniendo pulsado")
	await secs(2.0)
	# trocea hasta que haya tres piezas
	for k in 6:
		if Game.wood.pieces.size() >= 3:
			break
		var big: WoodPiece = Game.wood.pieces[0]
		for w in Game.wood.pieces:
			if w.data.length > big.data.length:
				big = w
		var at := big.axis_point(minf(2.0, big.data.length * 0.5))
		await walk_to(at + big.global_basis.x.normalized() * Vector3(1, 0, 1) * 0.9, 0.35, 8.0)
		Game.player.face(at)
		await secs(0.4)
		await button("use", 6.0)
	check(Game.wood.pieces.size() >= 3, "trocea en %d piezas" % Game.wood.pieces.size())
	# lleva la pieza más ligera a la báscula y vende
	await button("grab")
	check(Game.player.hands.is_holding(), "coge una pieza (%.0f kg)" % (Game.player.hands.held.mass if Game.player.hands.held else 0.0))
	check(await walk_to(Game.world.sale.global_position, 1.5, 60.0), "camina hasta la báscula")
	check(Game.player.hands.is_holding(), "sin perderla por el camino")
	await button("grab")
	await secs(1.2)
	var m := Game.money
	await button("ctx")
	await secs(0.5)
	check(Game.money > m, "vende y cobra %d" % (Game.money - m))
	check(Game.tutorial >= 5, "completa los cinco pasos del tutorial (va por el %d)" % Game.tutorial)
	print("     primera venta en %.0f s de juego" % (Game.playtime - t0))


func test_cargar_camioneta_a_mano() -> void:
	var v := Vehicle.create("camioneta")
	Game.world.add_child(v)
	var c := GeoMap.ground(Vector3(20, 0, 80))
	v.global_transform = Transform3D(Basis(Vector3.UP, PI), c + Vector3(0, 0.6, 0))
	await secs(2.0)
	var loaded := 0
	for i in 5:
		var g := GeoMap.ground(Vector3(20 + (i - 2) * 0.9, 0, 72.5))
		log_at(g + Vector3(0, 0.3, 0), 2.0, 0.11)
		put(g.x, g.z + 1.0 - 2.4, g)
		await secs(0.5)
		await button("grab")
		if not Game.player.hands.is_holding():
			continue
		# por detrás de la caja (el morro mira a +Z)
		await walk_to(Vector3(20 + (i % 3 - 1) * 0.45, 0, 74.6), 0.4, 8.0)
		Game.player.face(v.global_position)
		await secs(1.2)
		await walk_to(Vector3(20 + (i % 3 - 1) * 0.45, 0, 75.7), 0.4, 4.0)
		await secs(0.8)
		await button("grab")
		await secs(1.0)
	loaded = v.cargo().size()
	check(loaded >= 4, "carga %d/5 troncos a mano" % loaded)
