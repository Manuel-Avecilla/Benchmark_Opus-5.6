class_name Parcel
extends Node3D
## Parcela comprable, nivelada y con cuadrícula. Su origen es la esquina (-X, -Z).

const LIVE_DIST := 62.0
const TOP_LEVEL := 3               ## última planta (0 es la baja)
var id := ""
var def: Dictionary
var size := Vector2i.ZERO
var owned := false
var objects: Array[Buildable] = []
var _occ := {}                 ## clave de ocupación -> Buildable
var _flow := {}                ## Vector3i(celda, nivel) -> Buildable receptor
var _grid: MeshInstance3D
var _sign: Node3D
var _live := false


func _ready() -> void:
	add_to_group("parcel")
	add_to_group("interact")
	def = DB.parcels[id]
	size = def["size"]
	var c: Vector2 = def["center"]
	position = Vector3(c.x, GeoMap.height(c.x, c.y), c.y) - Vector3(size.x, 0, size.y) * DB.CELL * 0.5
	for q: Vector2 in [Vector2(0, 0), Vector2(1, 0), Vector2(0, 1), Vector2(1, 1)]:
		var m := Props.make("esquina_parcela")
		m.position = Vector3(q.x * size.x, 0, q.y * size.y) * DB.CELL
		add_child(m)
	_grid = MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(size) * DB.CELL
	_grid.mesh = pm
	var sm := ShaderMaterial.new()
	sm.shader = load("res://src/factory/grid.gdshader")
	_grid.material_override = sm
	_grid.position = Vector3(size.x, 0.045, size.y) * Vector3(DB.CELL * 0.5, 1, DB.CELL * 0.5)
	_grid.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(_grid)
	_sign = Node3D.new()
	_sign.position = sign_local()
	var post := Props.make("cartel")
	_sign.add_child(post)
	var ic := Props.sprite("parcela", Color("ffd27a"), 0.9)
	ic.position.y = 3.2
	_sign.add_child(ic)
	var l := Props.label("%s\n%s" % [def["name"], Game.fmt(def["price"])], 56)
	l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	l.position.y = 2.45
	_sign.add_child(l)
	add_child(_sign)
	set_owned(Game.parcels.has(id))


func sign_local() -> Vector3:
	return Vector3(size.x * DB.CELL * 0.5, 0, -0.8)


func set_owned(v: bool) -> void:
	owned = v
	_sign.visible = not v
	set_grid(0)


## 0 normal · 1 construyendo
func set_grid(mode: int) -> void:
	_grid.visible = owned or mode > 0
	(_grid.material_override as ShaderMaterial).set_shader_parameter("strength", 0.85 if mode else 0.10)


func interact_info() -> Dictionary:
	return {} if owned else {"icon": "parcela", "text": def["name"], "price": def["price"]}


func interact_range() -> float:
	return 4.0


func interact_pos() -> Vector3:
	return to_global(sign_local())


func interact() -> void:
	Game.hud.open_parcel(self)


func buy() -> bool:
	if owned or not Game.spend(def["price"]):
		return false
	Game.parcels[id] = true
	set_owned(true)
	Sfx.ui("desbloqueo", 0.0)
	Game.notify("¡%s es tuya! Pulsa el martillo para construir" % def["name"], "parcela", Color("a8f0a0"))
	Game.progress_changed.emit()
	Save.request()
	return true


func contains(p: Vector3, margin := 0.0) -> bool:
	var l := to_local(p)
	return l.x > -margin and l.z > -margin and l.x < size.x * DB.CELL + margin and l.z < size.y * DB.CELL + margin and l.y > -3.0 and l.y < 16.0


func cell_at(p: Vector3) -> Vector2i:
	var l := to_local(p) / DB.CELL
	return Vector2i(floori(l.x), floori(l.z))


## Las máquinas solo trabajan si el jugador está cerca: nada se produce fuera de pantalla.
func is_live() -> bool:
	return _live


func _physics_process(_dt: float) -> void:
	if Engine.get_physics_frames() % 20 == 0 and Game.player:
		var c := to_global(Vector3(size.x, 0, size.y) * DB.CELL * 0.5)
		_live = owned and c.distance_to(Game.player.global_position) < LIVE_DIST


## ------------------------------------------------------------- colocación

func check(bid: String, c: Vector2i, lv: int, r: int, support := true) -> String:
	for q in Buildable.cells_of(bid, c, r):
		if q.x < 0 or q.y < 0 or q.x >= size.x or q.y >= size.y:
			return "Fuera de la parcela"
	if lv > 0 and (DB.item(bid).has("bay") or DB.item(bid).get("slot", "") == "pad"):
		return "Los vehículos no suben: va en la planta baja"
	if lv >= TOP_LEVEL and DB.item(bid).has("open"):
		return "No hay más plantas por encima"
	for k in Buildable.keys_of(bid, c, lv, r):
		if _occ.has(k):
			return "Espacio ocupado"
	if support and lv > 0 and not _supported(bid, c, lv, r):
		return _no_support(bid)
	return ""


func _no_support(bid: String) -> String:
	return "Necesita suelo debajo" if DB.machines.has(bid) else "Necesita apoyo debajo"


## Un elemento elevado se apoya en un suelo/techo de su nivel o en paredes y pilares del nivel inferior.
## Máquinas y cintas piden suelo en toda su huella.
func _supported(bid: String, c: Vector2i, lv: int, r: int) -> bool:
	if DB.machines.has(bid):
		return Buildable.cells_of(bid, c, r).all(func(q: Vector2i) -> bool: return has_ground(q, lv))
	if bid == "suelo" or bid == "techo_plano" or bid == "techo_inclinado":
		return _has_structure(c, lv - 1) or _neighbor_floor(c, lv)
	for d: Vector2i in [Vector2i.ZERO, Vector2i(0, 1), Vector2i(0, -1), Vector2i(1, 0), Vector2i(-1, 0)]:
		if _occ.has("F%d,%d,%d" % [c.x + d.x, c.y + d.y, lv]):
			return true
	return _has_structure(c, lv - 1)


## Hay dónde pisar (o dejar caer algo) en esa celda y planta.
func has_ground(c: Vector2i, lv: int) -> bool:
	return lv <= 0 or _occ.has("F%d,%d,%d" % [c.x, c.y, lv])


## Máquina o cinta que llena esa celda, entre o no madera por ahí.
func solid_at(c: Vector2i, lv: int) -> bool:
	var b: Variant = _occ.get("O%d,%d,%d" % [c.x, c.y, lv])
	return b != null and DB.machines.has(b.id) and c in Buildable.body_of(b.id, b.cell, b.rot)


func _neighbor_floor(c: Vector2i, lv: int) -> bool:
	for d in Buildable.DIRS:
		if _occ.has("F%d,%d,%d" % [c.x + d.x, c.y + d.y, lv]):
			return true
	return false


func _has_structure(c: Vector2i, lv: int) -> bool:
	for r in 4:
		for k in Buildable.keys_of("pared", c, lv, r) + Buildable.keys_of("pilar", c, lv, r):
			if _occ.has(k):
				return true
	return false


static func instance(bid: String) -> Buildable:
	match bid:
		"cargador":
			return Feeder.new()
		"aparcamiento", "aparcamiento_grande":
			return Parking.new()
		"clasificadora":
			return Sorter.new()
		"almacen":
			return Storage.new()
	if DB.machines.get(bid, {}).has("belt"):
		return Conveyor.new()
	return Machine.new() if DB.machines.has(bid) else Buildable.new()


func place(bid: String, c: Vector2i, lv: int, r: int) -> Buildable:
	var b := instance(bid)
	b.setup(self, bid, c, lv, r)
	add_child(b)
	objects.append(b)
	for k in Buildable.keys_of(bid, c, lv, r):
		# en partidas de la 0.10.0 la zona de un cargador puede caer sobre algo ya puesto
		if not (b.def.has("bay") and _occ.has(k)):
			_occ[k] = b
	_join_flow(b)
	return b


## La cinta que baja recibe en la planta de arriba; lo demás, en la suya.
func _join_flow(b: Buildable) -> void:
	if DB.machines.has(b.id):
		for q in Buildable.body_of(b.id, b.cell, b.rot):
			_flow[Vector3i(q.x, q.y, b.level)] = b
		if b.id == "cinta_baja":
			_flow[Vector3i(b.cell.x, b.cell.y, b.level + 1)] = b


func remove(b: Buildable) -> void:
	for d in b.contents():
		Game.wood.spawn(d, Transform3D(Basis(Vector3.RIGHT, PI * 0.5), b.global_position + Vector3(randf_range(-.8, .8), 1.5 + randf(), randf_range(-.8, .8))))
	if b is Conveyor:
		for it: Dictionary in b.items.duplicate():
			b.release_piece(it["p"])
	_free_keys(b)
	for k in _flow.keys():
		if _flow[k] == b:
			_flow.erase(k)
	Game.wood.wake_near(b.global_position, 4.0)
	objects.erase(b)
	b.queue_free()


## Comprueba un conjunto de piezas a la vez, [[id, celda, nivel, rot], ...], como si `ignore` no estuviera.
## Las piezas del conjunto también se apoyan entre sí.
func check_all(ps: Array, ignore: Array[Buildable] = []) -> String:
	var saved := _occ.duplicate()
	for b in ignore:
		_free_keys(b)
	var why := ""
	for p: Array in ps:
		why = check(p[0], p[1], p[2], p[3], false)
		if why != "":
			break
	if why == "":
		# de abajo arriba: cada pieza se apoya en lo ya sostenido, no unas en otras en el aire
		var left := ps.duplicate()
		var n := -1
		while left.size() != n:
			n = left.size()
			for i in range(n - 1, -1, -1):
				var p: Array = left[i]
				if p[2] == 0 or _supported(p[0], p[1], p[2], p[3]):
					for k in Buildable.keys_of(p[0], p[1], p[2], p[3]):
						_occ[k] = null
					left.remove_at(i)
		if n > 0:
			why = _no_support(left[0][0])
	_occ = saved
	return why


func _free_keys(b: Buildable) -> void:
	for k in Buildable.keys_of(b.id, b.cell, b.level, b.rot):
		if _occ.get(k) == b:
			_occ.erase(k)


## Cambia de sitio objetos ya colocados sin tocar su contenido. `ps` va en el mismo orden que `objs`.
func move_all(objs: Array[Buildable], ps: Array) -> void:
	for b in objs:
		_free_keys(b)
		for k in _flow.keys():
			if _flow[k] == b:
				_flow.erase(k)
	for i in objs.size():
		var b := objs[i]
		var p: Array = ps[i]
		Game.wood.wake_near(b.global_position, 4.0)
		var from := b.global_transform
		b.setup(self, b.id, p[1], p[2], p[3])
		b.carry(b.global_transform * from.affine_inverse())
		for k in Buildable.keys_of(b.id, b.cell, b.level, b.rot):
			_occ[k] = b
		_join_flow(b)


## Todo lo que forma una misma pieza con `b`: la línea de máquinas y cintas que se tocan, o el edificio.
func linked(b: Buildable) -> Array[Buildable]:
	var kind := DB.machines.has(b.id)
	var by_cell := {}
	for o in objects:
		if DB.machines.has(o.id) == kind:
			for c in Buildable.body_of(o.id, o.cell, o.rot):
				if not by_cell.has(c):
					by_cell[c] = []
				by_cell[c].append(o)
	var out: Array[Buildable] = [b]
	var i := 0
	while i < out.size():
		for c in Buildable.body_of(out[i].id, out[i].cell, out[i].rot):
			for d: Vector2i in [Vector2i.ZERO] + Buildable.DIRS:
				for o: Buildable in by_cell.get(c + d, []):
					if not o in out:
						out.append(o)
		i += 1
	return out


## Objeto que recibiría una pieza que entra en la celda c.
func receiver_at(c: Vector2i, lv: int) -> Buildable:
	return _flow.get(Vector3i(c.x, c.y, lv))


func crowded(p: Vector3) -> bool:
	var n := 0
	for w in Game.wood.pieces:
		if w.carrier == null and w.global_position.distance_squared_to(p) < 6.0:
			n += 1
	return n > 14


## ------------------------------------------------------------- materiales

func refined_available() -> float:
	var v := 0.0
	for p in Game.wood.pieces:
		if p.data.kind == "refined" and not p.held and contains(p.global_position, 2.0):
			v += p.data.volume()
	for o in objects:
		if o is Storage:
			for d in o.items:
				if d.kind == "refined":
					v += d.volume()
	return v


## Consume madera refinada de la parcela (primero suelta, luego almacenada). El sobrante de la última viga se conserva.
func consume_refined(v: float) -> bool:
	if refined_available() + 1e-6 < v:
		return false
	for p in Game.wood.pieces.duplicate():
		if v <= 1e-6:
			return true
		if p.data.kind == "refined" and not p.held and contains(p.global_position, 2.0):
			var pv: float = p.data.volume()
			if pv > v + 0.004:
				p.data.length *= 1.0 - v / pv
				p.rebuild()
				p.sleeping = false
				return true
			v -= pv
			if p.carrier:
				p.carrier.release_piece(p)
			Game.wood.remove(p)
	for o in objects:
		if o is Storage:
			var i := 0
			while i < o.items.size() and v > 1e-6:
				var d: WoodData = o.items[i]
				if d.kind != "refined":
					i += 1
					continue
				var dv := d.volume()
				if dv > v + 0.004:
					d.length *= 1.0 - v / dv
					return true
				v -= dv
				o.items.remove_at(i)
	return true


func save_data() -> Array:
	return objects.map(func(b: Buildable) -> Array: return [b.id, b.cell.x, b.cell.y, b.level, b.rot, b.save_state()])


func load_data(arr: Array) -> void:
	for a: Array in arr:
		var b := place(a[0], Vector2i(int(a[1]), int(a[2])), int(a[3]), int(a[4]))
		b.load_state(a[5])
