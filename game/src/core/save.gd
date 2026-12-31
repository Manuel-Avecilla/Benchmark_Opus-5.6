extends Node
## Guardado automático en JSON, con escritura atómica y copia de seguridad.

const PATH := "user://partida.json"
const FORMAT := 3           ## 2: terreno con relieve y límites rectos (0.6) · 3: rocas grandes (0.8)
var path := PATH               ## las pruebas usan otra ruta
var enabled := true
var _timer := 0.0
var _req := -1.0


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS


func _process(dt: float) -> void:
	if not Game.running:
		return
	_timer += dt
	if _req > 0.0:
		_req -= dt
		if _req <= 0.0:
			save_game()
	if _timer > 30.0:
		save_game()


## Pide un guardado próximo (agrupa varias peticiones seguidas).
func request() -> void:
	_req = 1.0


func _notification(what: int) -> void:
	if what in [NOTIFICATION_APPLICATION_PAUSED, NOTIFICATION_APPLICATION_FOCUS_OUT, NOTIFICATION_WM_CLOSE_REQUEST, NOTIFICATION_WM_GO_BACK_REQUEST]:
		if Game.running and enabled:
			save_game()


func exists() -> bool:
	return FileAccess.file_exists(path) or FileAccess.file_exists(path + ".bak")


func snapshot() -> Dictionary:
	var vs := []
	for v: Vehicle in get_tree().get_nodes_in_group("vehicle"):
		vs.append(v.save_data())
	var ts := []
	for t: ToolItem in get_tree().get_nodes_in_group("tool_item"):
		if not t.is_queued_for_deletion():
			var q := t.global_basis.get_rotation_quaternion()
			var o := t.global_position
			ts.append([t.id, o.x, o.y, o.z, q.x, q.y, q.z, q.w])
	var ps := {}
	for p: Parcel in Game.world.parcels:
		if p.owned:
			ps[p.id] = p.save_data()
	return {"format": FORMAT, "money": Game.money, "playtime": Game.playtime, "zones": Game.zones, "gates": Game.gates, "parcels": Game.parcels, "packs": Game.packs, "stats": Game.stats,
		"tutorial": Game.tutorial, "seen": Game.seen, "player": Game.player.save_data(), "vehicles": vs, "tools": ts, "pieces": Game.wood.save_data(), "trees": Game.world.save_trees(), "builds": ps}


func save_game() -> bool:
	_timer = 0.0
	_req = -1.0
	if not enabled or Game.player == null:
		return false
	var txt := JSON.stringify(snapshot())
	var f := FileAccess.open(path + ".tmp", FileAccess.WRITE)
	if f == null:
		return false
	f.store_string(txt)
	f.close()
	if FileAccess.file_exists(path):
		DirAccess.rename_absolute(path, path + ".bak")
	return DirAccess.rename_absolute(path + ".tmp", path) == OK


func _read(p: String) -> Dictionary:
	if not FileAccess.file_exists(p):
		return {}
	var j := JSON.new()
	if j.parse(FileAccess.get_file_as_string(p)) != OK or not (j.data is Dictionary) or not j.data.has("player"):
		return {}
	return j.data


## Lee la partida; si el fichero está dañado recurre a la copia.
func load_file() -> Dictionary:
	var d := _read(path)
	return d if not d.is_empty() else _read(path + ".bak")


func apply_globals(d: Dictionary) -> void:
	Game.money = int(d["money"])
	Game.playtime = d["playtime"]
	Game.zones = d["zones"]
	Game.gates = d["gates"]
	Game.parcels = d["parcels"]
	Game.packs = d["packs"]
	Game.stats = d["stats"]
	Game.tutorial = int(d["tutorial"])
	Game.seen = d.get("seen", {})


func apply_world(d: Dictionary) -> void:
	migrate(d)
	Game.world.load_trees(d["trees"])
	for p: Parcel in Game.world.parcels:
		p.set_owned(Game.parcels.has(p.id))
		if d["builds"].has(p.id):
			p.load_data(d["builds"][p.id])
	for g: ZoneGate in get_tree().get_nodes_in_group("gate"):
		g.refresh(false)
	var list: Array[Vehicle] = []
	for v: Dictionary in d["vehicles"]:
		var n := Vehicle.create(v["id"])
		Game.world.add_child(n)
		n.load_data(v)
		list.append(n)
	for i in list.size():
		var k := int(d["vehicles"][i].get("tug", -1))
		if list[i] is Trailer and k >= 0 and k < list.size():
			(list[i] as Trailer).hitch.call_deferred(list[k], true)
	for t: Array in d["tools"]:
		var n := ToolItem.create(t[0])
		Game.world.add_child(n)
		n.global_transform = Transform3D(Basis(Quaternion(t[4], t[5], t[6], t[7]).normalized()), Vector3(t[1], t[2] + 0.05, t[3]))
	Game.wood.load_data(d["pieces"])
	Game.player.load_data(d["player"])


## Las partidas anteriores a 0.6 guardan alturas del terreno antiguo: se sube o baja cada cosa lo
## que haya cambiado el suelo bajo ella y se saca de los nuevos límites lo que quede dentro.
func migrate(d: Dictionary) -> void:
	var from := int(d.get("format", 1))
	if from < 2:
		_to_terrain(d)
	if from < 3:
		_out_of_rocks(d)
	d["format"] = FORMAT


## 0.8 pone rocas donde antes no había nada: lo guardado ahí se aparta y la carga va con su vehículo.
func _out_of_rocks(d: Dictionary) -> void:
	var push := func(a: Array, i: int, margin: float) -> Vector3:
		var p := Vector3(a[i], a[i + 1], a[i + 2])
		var q := p
		for n in 6:
			for r: Array in Game.world.bake.rocks:
				var o: Vector3 = r[1].origin
				var v := Vector2(q.x - o.x, q.z - o.z)
				if r[2] > 0.0 and v.length() < r[2] + margin:
					v = (v.normalized() if v.length() > 0.01 else Vector2.RIGHT) * (r[2] + margin + 0.05)
					q.x = o.x + v.x
					q.z = o.z + v.y
		if q != p:
			q.y = maxf(p.y, GeoMap.height(q.x, q.z) + 0.4)
			a[i] = q.x
			a[i + 1] = q.y
			a[i + 2] = q.z
		return q - p
	push.call(d["player"]["p"], 0, 0.5)
	for t: Array in d["tools"]:
		push.call(t, 1, 0.3)
	var aboard := {}
	for v: Dictionary in d["vehicles"]:
		var a: Array = v["p"]
		var xf := Transform3D(Basis(Quaternion(a[3], a[4], a[5], a[6]).normalized()), Vector3(a[0], a[1], a[2]))
		var inn: Array = DB.vehicles.get(v["id"], DB.trailers.get(v["id"]))["inner"]
		var mine := []
		for i: int in d["pieces"].size():
			var b: Array = d["pieces"][i]["p"]
			var l := xf.affine_inverse() * Vector3(b[0], b[1], b[2])
			if absf(l.x) < inn[0] + 0.4 and l.z > inn[1] - 0.6 and l.z < inn[2] + 1.5 and l.y > inn[4] - 0.3 and l.y < 5.0:
				mine.append(b)
				aboard[i] = true
		var by: Vector3 = push.call(a, 0, 2.6)
		for b: Array in mine:
			for k in 3:
				b[k] += by[k]
	for i: int in d["pieces"].size():
		if not aboard.has(i):
			push.call(d["pieces"][i]["p"], 0, 0.6)


func _to_terrain(d: Dictionary) -> void:
	var old: Image = load("res://assets/world/alturas_v1.res")
	var fix := func(a: Array, i: int, margin := 1.5) -> void:
		var x: float = a[i]
		var z: float = a[i + 2]
		var g := Vector2((x + 192.0) * 0.5, (z + 192.0) * 0.5).clamp(Vector2.ZERO, Vector2(191.99, 191.99))
		var c := Vector2i(g)
		var f := g - Vector2(c)
		var h0 := lerpf(lerpf(old.get_pixel(c.x, c.y).r, old.get_pixel(c.x + 1, c.y).r, f.x), lerpf(old.get_pixel(c.x, c.y + 1).r, old.get_pixel(c.x + 1, c.y + 1).r, f.x), f.y)
		var q := GeoMap.clamp_inside(Vector3(x, 0, z), margin)
		a[i] = q.x
		a[i + 2] = q.z
		# nunca por debajo del suelo nuevo: el relieve cambia también entre los extremos de una pieza
		a[i + 1] = GeoMap.height(q.x, q.z) + maxf(0.12, float(a[i + 1]) - h0)
	fix.call(d["player"]["p"], 0)
	for v: Dictionary in d["vehicles"]:
		fix.call(v["p"], 0, 3.0)
		v["p"][1] += 0.25
	for t: Array in d["tools"]:
		fix.call(t, 1)
	for p: Dictionary in d["pieces"]:
		fix.call(p["p"], 0)


func erase() -> void:
	for p in [path, path + ".bak", path + ".tmp"]:
		if FileAccess.file_exists(p):
			DirAccess.remove_absolute(p)
