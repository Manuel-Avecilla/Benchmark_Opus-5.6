class_name Builder
extends Node3D
## Modo construcción: cursor sobre la cuadrícula, fantasma, colocación, giro y demolición.

signal changed

var parcel: Parcel
var item := "cinta"
var deleting := false
var cell := Vector2i.ZERO
var level := 0
var rot := 0
var focus := Vector3.ZERO
var _ghost: Node3D
var _ok_mat: StandardMaterial3D
var _bad_mat: StandardMaterial3D
var _why := ""


func _ready() -> void:
	_ok_mat = _mat(Color(0.45, 1.0, 0.55, 0.55))
	_bad_mat = _mat(Color(1.0, 0.35, 0.3, 0.55))
	set_process(false)


func _mat(c: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.emission_enabled = true
	m.emission = Color(c.r, c.g, c.b) * 0.35
	return m


func is_active() -> bool:
	return parcel != null


func start(p: Parcel) -> void:
	parcel = p
	level = 0
	parcel.set_grid(1)
	focus = Game.player.global_position + Game.player.forward() * 3.0
	_move(Vector2.ZERO, 0.0)
	select(item)
	set_process(true)


func stop() -> void:
	if parcel:
		parcel.set_grid(0)
	parcel = null
	Game.camera.free_focus = Vector3.INF
	_clear()
	set_process(false)
	Save.request()


func select(id: String) -> void:
	item = id
	deleting = false
	_rebuild()


func set_deleting(v: bool) -> void:
	deleting = v
	_rebuild()


func rotate_item() -> void:
	rot = posmod(rot + 1, 4)
	_refresh()


func set_level(l: int) -> void:
	level = clampi(l, 0, 3)
	_refresh()


func _process(dt: float) -> void:
	_move(Game.player.move_input, dt)


func _move(inp: Vector2, dt: float) -> void:
	if inp == Vector2.ZERO:
		inp = Input.get_vector("izquierda", "derecha", "arriba", "abajo")
	focus += Game.camera.flat_basis() * Vector3(inp.x, 0, inp.y) * dt * 11.0
	var l := parcel.to_local(focus)
	l.x = clampf(l.x, 0.1, parcel.size.x * DB.CELL - 0.1)
	l.z = clampf(l.z, 0.1, parcel.size.y * DB.CELL - 0.1)
	l.y = level * DB.LEVEL_H
	focus = parcel.to_global(l)
	Game.camera.free_focus = focus
	var c := parcel.cell_at(focus)
	if c != cell or dt == 0.0:
		cell = c
		_refresh()


func tap(screen: Vector2) -> void:
	var cam: Camera3D = Game.camera.cam
	var pl := Plane(Vector3.UP, parcel.global_position.y + level * DB.LEVEL_H)
	var h: Variant = pl.intersects_ray(cam.project_ray_origin(screen), cam.project_ray_normal(screen))
	if h != null and parcel.contains(h):
		focus = h
		_move(Vector2.ZERO, 0.0)


func _clear() -> void:
	if _ghost:
		_ghost.queue_free()
		_ghost = null


## Piezas que se colocarían ahora: [[id, celda, nivel, rot], ...]
func plan() -> Array:
	if DB.prefabs.has(item):
		return Prefabs.build(item).map(func(p: Array) -> Array: return Prefabs.place([p[0], p[1], p[2] + level, p[3]], cell, rot))
	return [[item, cell, level, rot]]


func _rebuild() -> void:
	_clear()
	_ghost = Node3D.new()
	parcel.add_child(_ghost)
	if not deleting:
		for p: Array in plan():
			var m := Props.make(p[0], _ok_mat)
			if p[0] == "techo_inclinado" or p[0] == "techo_plano":
				for ch in m.get_children():
					ch.position.y += DB.LEVEL_H
			_ghost.add_child(m)
			if DB.machines.has(p[0]):
				var a := Props.sprite("flecha", Color("ffd24a"), 1.1)
				a.billboard = BaseMaterial3D.BILLBOARD_DISABLED
				a.rotation = Vector3(-PI * 0.5, PI, 0)
				a.position = Vector3(0, 0.15, -Buildable.size_of(p[0]).y * DB.CELL * 0.5 - 0.7)
				m.add_child(a)
	_refresh()


func _refresh() -> void:
	if parcel == null or _ghost == null:
		return
	if deleting:
		for c in _ghost.get_children():
			c.queue_free()
		var b := parcel.pick(cell, level, rot)
		if b:
			var m := Props.make(b.id, _bad_mat)
			_ghost.add_child(m)
			m.transform = b.transform
			m.position += b.model.position + Vector3(0, 0.01, 0)
			m.scale = Vector3.ONE * 1.02
		changed.emit()
		return
	_why = why_not()
	var ps := plan()
	for i in ps.size():
		var n: Node3D = _ghost.get_child(i)
		n.transform = Buildable.local_xf(ps[i][0], ps[i][1], ps[i][2], ps[i][3])
		n.position.y += 0.02
		Props.paint(n, _ok_mat if _why == "" else _bad_mat)
	changed.emit()


func cost_money() -> int:
	return DB.machines[item]["price"] if DB.machines.has(item) else 0


func cost_wood() -> float:
	if DB.prefabs.has(item):
		return Prefabs.wood_cost(item)
	return DB.pieces[item]["wood"] if DB.pieces.has(item) else 0.0


func why_not() -> String:
	for p: Array in plan():
		var w := parcel.check(p[0], p[1], p[2], p[3])
		if w != "":
			return w
	if DB.machines.has(item) and _player_inside():
		return "Hay algo en medio"
	if Game.money < cost_money():
		return "Falta dinero"
	if cost_wood() > 0.0 and parcel.refined_available() + 1e-6 < cost_wood():
		return "Falta madera refinada en la parcela"
	return ""


func _player_inside() -> bool:
	var pc := parcel.cell_at(Game.player.global_position)
	return pc in Buildable.cells_of(item, cell, rot)


func confirm() -> bool:
	if deleting:
		var b := parcel.pick(cell, level, rot)
		if b == null:
			return false
		# demoler devuelve el dinero de las máquinas y la mitad de la madera
		if DB.machines.has(b.id):
			Game.money += DB.machines[b.id]["price"]
			Game.money_changed.emit(Game.money, DB.machines[b.id]["price"])
		else:
			var v: float = DB.pieces[b.id]["wood"] * 0.5
			var d := WoodData.make_board("refined", "pino", 1.0, sqrt(v * 1.6), sqrt(v / 1.6))
			Game.wood.spawn(d, Transform3D(Basis(Vector3.RIGHT, PI * 0.5), b.global_position + Vector3(0, 1.2, 0)))
		FX.spawn(parcel, FX.dust(), b.global_position + Vector3(0, 0.6, 0))
		parcel.remove(b)
		Sfx.ui("golpe", -4.0)
		_refresh()
		return true
	_why = why_not()
	if _why != "":
		Game.notify(_why, "info", Color("ff8a70"))
		Sfx.ui("error")
		return false
	if cost_money() > 0 and not Game.spend(cost_money()):
		return false
	if cost_wood() > 0.0 and not parcel.consume_refined(cost_wood()):
		return false
	for p: Array in plan():
		var b := parcel.place(p[0], p[1], p[2], p[3])
		FX.spawn(parcel, FX.dust(Color("e2cfa6"), 8), b.global_position + Vector3(0, 0.3, 0))
	Game.add_stat("built", 1)
	Game.add_stat("built_" + item, 1)
	Sfx.ui("martillo", -3.0)
	# encadena cintas: avanza el cursor en la dirección de marcha
	if item == "cinta":
		var nx := cell + Buildable.forward_of(rot)
		if parcel.check("cinta", nx, level, rot) == "":
			focus += Vector3(nx.x - cell.x, 0, nx.y - cell.y) * DB.CELL
			_move(Vector2.ZERO, 0.0)
	_refresh()
	return true
