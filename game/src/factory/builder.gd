class_name Builder
extends Node3D
## Modo construcción. Tres estados: elegir algo ya colocado, colocar una pieza nueva y mover lo elegido.
## Se toca lo que se ve (un rayo desde la cámara), no una celda.

signal changed

enum Mode { SELECT, PLACE, MOVE }

const UNDO_MAX := 20
const RAISE := 0.14                     ## lo elegido queda algo levantado: así se ve su contorno entre vecinas
const GOOD := Color(0.42, 1.0, 0.5)
const BAD := Color(1.0, 0.32, 0.26)
const PICKED := Color(1.0, 0.8, 0.2)

var mode := Mode.SELECT
var parcel: Parcel
var item := ""                          ## pieza nueva que se está colocando
var selection: Array[Buildable] = []
var multi := false                      ## cada toque añade o quita de la selección
var stacked := 0                        ## cuántas cosas había bajo el último toque
var dragging := false
var cell := Vector2i.ZERO
var level := 0
var rot := 0
var focus := Vector3.ZERO               ## lo que mira la cámara
var why := ""                           ## por qué no se puede dejar aquí ("" si se puede)
var _at := Vector3.ZERO                 ## punto de la pieza bajo el dedo, en coordenadas de la parcela
var _parts: Array = []                  ## [id, celda relativa, nivel relativo, rot]
var _from: Array = []                   ## sitio original de lo que se mueve
var _drop := false                      ## al levantar el dedo se queda puesto
var _grab := Vector3.ZERO
var _grab_h := 0.0
var _finger := Vector2.ZERO
var _tap_at := Vector2.INF
var _floor := 0                         ## planta elegida a mano, para la siguiente pieza nueva
var _undo: Array[Dictionary] = []
var _ghost: Node3D
var _marks: Node3D
var _marked: Array = []                 ## estructuras resaltadas
var _pin: Sprite3D
var _t := 0.0
var _scan := 0.0
var _looks := {}                        ## color -> [velo con contorno, baldosa]


func _ready() -> void:
	set_process(false)


## Velo de color más contorno grueso. Una malla invertida y engordada da el contorno sin posprocesado.
func _look(c: Color) -> Array:
	if not _looks.has(c):
		var hull := StandardMaterial3D.new()
		hull.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		hull.cull_mode = BaseMaterial3D.CULL_FRONT
		hull.grow = true
		hull.grow_amount = 0.07
		hull.albedo_color = c
		var veil := StandardMaterial3D.new()
		veil.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		veil.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		veil.albedo_color = Color(c, 0.3)
		veil.next_pass = hull
		var tile := StandardMaterial3D.new()
		tile.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		tile.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		tile.albedo_color = Color(c, 0.5)
		if c != PICKED:
			# lo que se coloca se ve también a través de lo que lo tapa
			veil.no_depth_test = true
			tile.no_depth_test = true
		_looks[c] = [veil, tile]
	return _looks[c]


func is_active() -> bool:
	return parcel != null


func start(p: Parcel) -> void:
	parcel = p
	level = 0
	_floor = 0
	multi = false
	selection = []
	_undo.clear()
	parcel.set_grid(1)
	focus = Game.player.global_position + Game.player.forward() * 3.0
	_to_select()
	_pan(Vector3.ZERO)
	set_process(true)


func stop() -> void:
	if parcel:
		_to_select()
		deselect()
		parcel.set_grid(0)
	parcel = null
	Game.camera.free_focus = Vector3.INF
	set_process(false)
	Save.request()


## ------------------------------------------------------------- elegir

func select(objs: Array[Buildable]) -> void:
	selection = objs
	_mark()
	changed.emit()


func deselect() -> void:
	multi = false
	select([])


func set_multi(v: bool) -> void:
	multi = v
	changed.emit()


func select_linked() -> void:
	if not selection.is_empty():
		select(parcel.linked(selection[0]))


## Estructuras bajo un punto de la pantalla, de la más cercana a la más lejana.
func under(screen: Vector2) -> Array[Buildable]:
	var out := _ray(screen)
	# los objetos finos (faroles, pilares) se aciertan aunque el dedo caiga un poco al lado
	if out.is_empty() or DB.pieces.get(out[0].id, {}).get("slot", "") == "floor":
		for i in 8:
			for b in _ray(screen + Vector2.from_angle(i * TAU / 8.0) * 20.0):
				if not b in out and (out.is_empty() or DB.pieces.get(b.id, {}).get("slot", "") in ["object", "corner"]):
					out.push_front(b)
					return out
	return out


func _ray(screen: Vector2) -> Array[Buildable]:
	var cam: Camera3D = Game.camera.cam
	var o := cam.project_ray_origin(screen)
	var q := PhysicsRayQueryParameters3D.create(o, o + cam.project_ray_normal(screen) * 120.0, WoodPiece.L_WORLD)
	var out: Array[Buildable] = []
	var skip: Array[RID] = []
	for i in 12:
		q.exclude = skip
		var h := get_world_3d().direct_space_state.intersect_ray(q)
		if h.is_empty():
			break
		var b := h["collider"] as Buildable
		if b and b.parcel == parcel:
			out.append(b)
		elif h["collider"] is StaticBody3D and not h["collider"].has_meta("tree") and h["position"].y < parcel.global_position.y + 0.1:
			break             # el suelo
		skip.append(h["rid"])
	return out


func tap(screen: Vector2) -> void:
	if mode != Mode.SELECT:
		var h: Variant = _on_plane(screen, level * DB.LEVEL_H)
		if h != null and parcel.contains(h):
			_at = parcel.to_local(h)
			_settle()
			Sfx.ui("clic", -14.0)
		return
	var hits := under(screen)
	if multi:
		if not hits.is_empty():
			var s := selection.duplicate()
			if hits[0] in s:
				s.erase(hits[0])
			else:
				s.append(hits[0])
			Sfx.ui("clic", -8.0)
			select(s)
		return
	if hits.is_empty():
		if not selection.is_empty():
			Sfx.ui("cerrar", -14.0)
		_tap_at = Vector2.INF
		deselect()
		return
	# tocar otra vez en el mismo sitio pasa a lo que hay detrás
	var i := 0
	if selection.size() == 1 and screen.distance_to(_tap_at) < 40.0:
		i = (hits.find(selection[0]) + 1) % hits.size()
	_tap_at = screen
	stacked = hits.size()
	select([hits[i]])
	_hop(hits[i])
	Sfx.ui("coger", -6.0)
	Game.buzz(12)


## Saltito de la estructura al elegirla o soltarla.
func _hop(b: Buildable) -> void:
	var y := Buildable.lift_of(b.id) + (RAISE if b in selection and mode == Mode.SELECT else 0.0)
	b.model.position.y = y
	var tw := b.create_tween()
	tw.tween_property(b.model, "position:y", y + 0.22, 0.09).set_ease(Tween.EASE_OUT)
	tw.tween_property(b.model, "position:y", y, 0.22).set_trans(Tween.TRANS_BOUNCE).set_ease(Tween.EASE_OUT)


## ------------------------------------------------------------- colocar y mover

## Empieza a colocar una pieza nueva (o un prefabricado).
func take(id: String) -> void:
	_cancel_move()
	deselect()
	item = id
	mode = Mode.PLACE
	level = _floor
	_parts = Prefabs.build(id) if DB.prefabs.has(id) else [[id, Vector2i.ZERO, 0, 0]]
	_at = parcel.to_local(focus)
	_build_ghost()
	_settle()


## Otra igual al lado de la elegida.
func duplicate_selected() -> void:
	if selection.size() != 1:
		return
	var b := selection[0]
	take(b.id)
	cell = b.cell
	level = b.level
	rot = b.rot
	_reanchor()
	_advance()
	_refresh()


## Levanta lo elegido. Con `drop`, se queda puesto al levantar el dedo.
func begin_move(drop := false) -> void:
	if selection.is_empty() or mode == Mode.MOVE:
		return
	_drop = drop
	mode = Mode.MOVE
	item = ""
	var a := selection[0]
	cell = a.cell
	level = a.level
	rot = 0
	_parts = []
	_from = []
	for b in selection:
		_parts.append([b.id, b.cell - a.cell, b.level - a.level, b.rot])
		_from.append([b.id, b.cell, b.level, b.rot])
		_show(b, false)
	_unmark()
	_build_ghost()
	_reanchor()
	_refresh()
	Sfx.ui("coger", -4.0)
	Game.buzz(14)


func _show(b: Buildable, v: bool) -> void:
	b.visible = v
	if b is Conveyor:
		for it: Dictionary in b.items:
			if is_instance_valid(it["p"]):
				it["p"].visible = v


func _cancel_move() -> void:
	if mode == Mode.MOVE:
		for b in selection:
			_show(b, true)


func _to_select() -> void:
	_cancel_move()
	mode = Mode.SELECT
	item = ""
	dragging = false
	_clear()
	_unhide()
	select(selection if parcel else ([] as Array[Buildable]))


## Deja la pieza nueva, o devuelve a su sitio lo que se estaba moviendo.
func cancel() -> void:
	if mode == Mode.SELECT:
		deselect()
	else:
		_to_select()


func rotate_item() -> void:
	if mode == Mode.SELECT:
		_rotate_selected()
		return
	rot = posmod(rot + 1, 4)
	_reanchor()
	_refresh()


## Gira en el sitio; si no cabe de ninguna forma, lo levanta ya girado para buscarle hueco.
func _rotate_selected() -> void:
	if selection.is_empty():
		return
	var ps := []
	if selection.size() == 1:
		var b := selection[0]
		for k in [1, 2, 3]:
			var r := posmod(b.rot + k, 4)
			for s in Buildable.size_of(b.id).y:
				ps.append([[b.id, b.cell - Buildable.forward_of(r) * s, b.level, r]])
	else:
		ps.append(_turned(selection))
	for p: Array in ps:
		if parcel.check_all(p, selection) == "":
			_commit_move(p)
			return
	begin_move()
	rotate_item()


## El grupo girado un cuarto de vuelta alrededor de su centro.
func _turned(objs: Array[Buildable]) -> Array:
	var lo := objs[0].cell
	var hi := lo
	for b in objs:
		for c in Buildable.cells_of(b.id, b.cell, b.rot):
			lo = lo.min(c)
			hi = hi.max(c)
	var mid := (lo + hi) / 2
	return objs.map(func(b: Buildable) -> Array: return Prefabs.place([b.id, b.cell - mid, b.level, b.rot], mid, 1))


func set_level(l: int) -> void:
	level = clampi(l, 0, Parcel.TOP_LEVEL)
	if mode == Mode.PLACE:
		_floor = level
	_refresh()


## Lo que se colocaría ahora: [[id, celda, nivel, rot], ...]
func plan() -> Array:
	return _parts.map(func(p: Array) -> Array: return Prefabs.place([p[0], p[1], p[2] + level, p[3]], cell, rot))


func cost_money() -> int:
	return DB.item(item).get("price", 0)


func cost_wood() -> float:
	if DB.prefabs.has(item):
		return Prefabs.wood_cost(item)
	return DB.item(item).get("wood", 0.0)


func why_not() -> String:
	if mode == Mode.SELECT:
		return ""
	for p: Array in plan():
		if p[2] < 0:
			return "No cabe en esta planta"
	var w := parcel.check_all(plan(), selection if mode == Mode.MOVE else ([] as Array[Buildable]))
	if w != "" or mode == Mode.MOVE:
		return w
	if Game.money < cost_money():
		return "Te faltan %s monedas" % Game.fmt(cost_money() - Game.money)
	if cost_wood() > 0.0 and parcel.refined_available() + 1e-6 < cost_wood():
		return "Falta madera refinada en la parcela"
	return ""


func confirm() -> bool:
	if mode == Mode.SELECT:
		return false
	why = why_not()
	if why != "":
		Game.notify(why, "info", Color("ff8a70"))
		Sfx.ui("error")
		return false
	if mode == Mode.MOVE:
		_commit_move(plan())
		return true
	if cost_money() > 0 and not Game.spend(cost_money()):
		return false
	if cost_wood() > 0.0 and not parcel.consume_refined(cost_wood()):
		return false
	var made: Array[Buildable] = []
	for p: Array in plan():
		var b := parcel.place(p[0], p[1], p[2], p[3])
		made.append(b)
		_hop(b)
		FX.spawn(parcel, FX.dust(Color("e2cfa6"), 8), b.global_position + Vector3(0, 0.3, 0))
	_make_room(made)
	Game.add_stat("built", 1)
	Game.add_stat("built_" + item, 1)
	Sfx.ui("martillo", -3.0)
	if DB.prefabs.has(item) or (item != "cinta" and DB.item(item).has("price")):
		# de estas se pone una: queda elegida por si hay que retocarla
		selection = made
		_to_select()
	else:
		_advance()
		_refresh()
	return true


func _commit_move(ps: Array) -> void:
	var was := selection.map(func(b: Buildable) -> Array: return [b.id, b.cell, b.level, b.rot])
	if was != ps:
		_undo.append({"objs": selection.duplicate(), "ps": was})
		if _undo.size() > UNDO_MAX:
			_undo.pop_front()
		parcel.move_all(selection, ps)
		_make_room(selection)
		for b in selection:
			FX.spawn(parcel, FX.dust(Color("e2cfa6"), 6), b.global_position + Vector3(0, 0.2, 0))
		Save.request()
	_to_select()
	for b in selection:
		_hop(b)
	Sfx.ui("martillo", -6.0)
	Game.buzz(12)


func can_undo() -> bool:
	return mode == Mode.SELECT and not _undo.is_empty()


## Deshace el último traslado o giro.
func undo() -> void:
	while can_undo():
		var u: Dictionary = _undo.pop_back()
		var objs: Array[Buildable] = []
		var ps := []
		for i in u["objs"].size():
			if is_instance_valid(u["objs"][i]) and u["objs"][i] in parcel.objects:
				objs.append(u["objs"][i])
				ps.append(u["ps"][i])
		if objs.is_empty() or parcel.check_all(ps, objs) != "":
			continue
		parcel.move_all(objs, ps)
		_make_room(objs)
		multi = false
		select(objs)
		for b in objs:
			_hop(b)
		Sfx.ui("martillo", -6.0)
		Save.request()
		break
	changed.emit()


## Lo que se recupera al quitar lo elegido: [monedas, m³ de madera refinada].
func refund() -> Array:
	var m := 0
	var w := 0.0
	for b in selection:
		m += int(b.def.get("price", 0))
		w += float(b.def.get("wood", 0.0)) * 0.5
	return [m, w]


## Devuelve el dinero de las máquinas y la mitad de la madera.
func remove_selected() -> void:
	if selection.is_empty() or mode != Mode.SELECT:
		return
	var back := refund()
	if back[0] > 0:
		Game.money += back[0]
		Game.money_changed.emit(Game.money, back[0])
	var mid := Vector3.ZERO
	for b in selection:
		mid += b.global_position / selection.size()
		FX.spawn(parcel, FX.dust(), b.global_position + Vector3(0, 0.6, 0))
		parcel.remove(b)
	# en vigas de tamaño manejable, no en una por pieza
	var n := ceili(back[1] / 0.12)
	for i in n:
		var v: float = back[1] / n
		var d := WoodData.make_board("refined", "pino", 1.0 + minf(1.0, v * 10.0), 0.0, 0.0)
		d.w = sqrt(v / d.length * 1.6)
		d.h = d.w / 1.6
		Game.wood.spawn(d, Transform3D(Basis(Vector3.RIGHT, PI * 0.5), mid + Vector3(0, 1.2 + i * (d.h + 0.05), 0)))
	deselect()
	Sfx.ui("golpe", -4.0)
	Save.request()


## Aparta la madera suelta y al personaje de donde acaba de caer una máquina: dentro de ella, la física
## los expulsaría a través del suelo.
func _make_room(objs: Array[Buildable]) -> void:
	for b in objs:
		if not DB.machines.has(b.id):
			continue
		var box := Buildable.bounds(b.id)
		for w: WoodPiece in Game.wood.pieces:
			if w.carrier != null or w.held or w.global_position.distance_to(b.global_position) > 6.0 + w.data.length:
				continue
			var r := w.data.max_diameter() * 0.5
			var inside := false
			for i in 7:
				inside = inside or box.grow(r).has_point(b.to_local(w.axis_point(w.data.length * i / 6.0)))
			if inside:
				_push_out(b, w, box, r)
	_step_aside()


func _push_out(b: Buildable, w: WoodPiece, box: AABB, r: float) -> void:
	var l := b.to_local(w.global_position)
	var ax := (b.global_basis.inverse() * w.grab_axis()) * w.data.length * 0.5
	var best := Vector3(l.x, box.end.y + absf(ax.y) + r + 0.05, l.z)      # encima, si alrededor no hay hueco
	var bd := INF
	if not b.def.has("belt"):
		for d: Vector3 in [Vector3.RIGHT, Vector3.LEFT, Vector3.BACK, Vector3.FORWARD]:
			var reach := absf(box.get_center().dot(d) + box.size.dot(d.abs()) * 0.5) + absf(ax.dot(d)) + r + 0.1
			var p := l * (Vector3.ONE - d.abs()) + d * reach
			p.y = absf(ax.y) + r + 0.15
			if p.distance_to(l) < bd and not parcel.solid_at(parcel.cell_at(b.to_global(p)), b.level) and parcel.has_ground(parcel.cell_at(b.to_global(p)), b.level):
				bd = p.distance_to(l)
				best = p
	w.global_position = b.to_global(best)
	w.force_update_transform()
	w.linear_velocity = Vector3.ZERO
	w.angular_velocity = Vector3.ZERO
	w.sleeping = false


## Si algo macizo cae donde está el personaje, este se aparta a la celda libre más cercana.
func _step_aside() -> void:
	var pc := parcel.cell_at(Game.player.global_position)
	var lv := maxi(0, roundi((Game.player.global_position.y - parcel.global_position.y - 0.4) / DB.LEVEL_H))
	if not parcel.solid_at(pc, lv):
		return
	for r in range(1, 14):
		var best := Vector3.INF
		for x in range(-r, r + 1):
			for z in range(-r, r + 1):
				var c := pc + Vector2i(x, z)
				if maxi(absi(x), absi(z)) != r or parcel.solid_at(c, lv) or not parcel.has_ground(c, lv):
					continue
				var w := parcel.to_global(Vector3(c.x + 0.5, 0, c.y + 0.5) * DB.CELL)
				if w.distance_to(Game.player.global_position) < best.distance_to(Game.player.global_position):
					best = w
		if best.is_finite():
			Game.player.teleport((GeoMap.ground(best) if lv == 0 else best + Vector3(0, lv * DB.LEVEL_H + 0.1, 0)) + Vector3(0, 0.15, 0))
			return


## ------------------------------------------------------------- posición

func _slot() -> String:
	return DB.pieces.get(_parts[0][0], {}).get("slot", "") if _parts.size() == 1 else ""


## Lleva la pieza a un punto del mundo, como si se tocara ahí.
func aim(p: Vector3) -> void:
	focus = p
	_at = parcel.to_local(p)
	if mode != Mode.SELECT:
		_settle()


## Del punto a la celda. Paredes y pilares van solos al borde o la esquina más cercanos.
func _settle() -> void:
	_at.x = clampf(_at.x, 0.1, parcel.size.x * DB.CELL - 0.1)
	_at.z = clampf(_at.z, 0.1, parcel.size.y * DB.CELL - 0.1)
	var c := Vector2i(floori(_at.x / DB.CELL), floori(_at.z / DB.CELL))
	var off := Vector2(_at.x, _at.z) / DB.CELL - Vector2(c) - Vector2(0.5, 0.5)
	var r := rot
	match _slot():
		"edge", "gable":
			if off.length() > 0.12:
				r = ((1 if off.x > 0 else 3) if absf(off.x) > absf(off.y) else (2 if off.y > 0 else 0)) - int(_parts[0][3])
		"corner":
			r = ((1 if off.y < 0 else 2) if off.x > 0 else (0 if off.y < 0 else 3)) - int(_parts[0][3])
	r = posmod(r, 4)
	if c != cell or r != rot:
		cell = c
		rot = r
		if dragging:
			Sfx.ui("clic", -20.0)
	_refresh()


## Recoloca el punto de agarre según la celda y el giro actuales.
func _reanchor() -> void:
	var o := Vector2.ZERO
	var r := rot + int(_parts[0][3])
	match _slot():
		"edge", "gable":
			o = Vector2(Buildable.forward_of(r)) * 0.42
		"corner":
			o = (Vector2(Buildable.forward_of(r)) - Vector2(Buildable.forward_of(r + 1))) * 0.42
	_at = Vector3(cell.x + 0.5 + o.x, 0, cell.y + 0.5 + o.y) * DB.CELL


## Siguiente hueco para la misma pieza: las cintas siguen la marcha y las paredes y suelos, la hilera.
func _advance() -> void:
	var f := Buildable.forward_of(rot)
	var s := Buildable.forward_of(rot + 1)
	var size := Buildable.size_of(item)
	var dirs := [f * size.y, s * size.x, -s * size.x, -f * size.y] if item == "cinta" else [s * size.x, -s * size.x, f * size.y, -f * size.y]
	for d: Vector2i in dirs:
		if parcel.check(item, cell + d, level, rot) == "":
			cell += d
			_reanchor()
			_pan(Vector3(d.x, 0, d.y) * DB.CELL)
			return


func _pan(d: Vector3) -> void:
	var l := parcel.to_local(focus + d)
	l.x = clampf(l.x, 0.1, parcel.size.x * DB.CELL - 0.1)
	l.z = clampf(l.z, 0.1, parcel.size.y * DB.CELL - 0.1)
	l.y = level * DB.LEVEL_H
	focus = parcel.to_global(l)
	Game.camera.free_focus = focus


func _on_plane(screen: Vector2, h: float) -> Variant:
	var cam: Camera3D = Game.camera.cam
	return Plane(Vector3.UP, parcel.global_position.y + h).intersects_ray(cam.project_ray_origin(screen), cam.project_ray_normal(screen))


## ------------------------------------------------------------- arrastre

## Qué haría un dedo puesto aquí: 2 arrastra, 1 arrastra si se mantiene, 0 nada.
func drag_kind(screen: Vector2) -> int:
	if mode != Mode.SELECT:
		return 2 if _ghost_hit(screen) < INF else 0
	var hits := under(screen)
	if hits.is_empty():
		return 0
	return 2 if hits.any(func(b: Buildable) -> bool: return b in selection) else 1


## Altura a la que el rayo del dedo toca el fantasma (INF si no lo toca).
func _ghost_hit(screen: Vector2) -> float:
	var cam: Camera3D = Game.camera.cam
	for p: Array in plan():
		var xf := (parcel.global_transform * Buildable.local_xf(p[0], p[1], p[2], p[3])).affine_inverse()
		var h: Variant = Buildable.bounds(p[0]).grow(0.3).intersects_ray(xf * cam.project_ray_origin(screen), xf.basis * cam.project_ray_normal(screen))
		if h != null:
			return maxf(0.0, (h as Vector3).y + p[2] * DB.LEVEL_H)
	return INF


func begin_drag(screen: Vector2) -> bool:
	if mode == Mode.SELECT:
		var hits := under(screen)
		if hits.is_empty():
			return false
		if not hits.any(func(b: Buildable) -> bool: return b in selection):
			stacked = 1
			var s: Array[Buildable] = []
			if multi:
				s.append_array(selection)
			s.append(hits[0])
			select(s)
		begin_move(true)
	_grab_h = _ghost_hit(screen)
	if _grab_h == INF:
		_grab_h = level * DB.LEVEL_H
	var h: Variant = _on_plane(screen, _grab_h)
	if h == null:
		_grab_h = level * DB.LEVEL_H
		h = _on_plane(screen, _grab_h)
	_grab = _at - parcel.to_local(h) if h != null else Vector3.ZERO
	_grab.y = 0.0
	_finger = screen
	dragging = true
	return true


func drag_to(screen: Vector2) -> void:
	_finger = screen
	var h: Variant = _on_plane(screen, _grab_h)
	if h != null:
		_at = parcel.to_local(h) + _grab
		_settle()


func end_drag() -> void:
	if not dragging:
		return
	dragging = false
	if mode != Mode.MOVE or not _drop:
		_refresh()
		return
	if why_not() == "":
		_commit_move(plan())
	else:
		# se queda levantado para poder seguir buscándole sitio
		Sfx.ui("error", -8.0)
		_refresh()


func _process(dt: float) -> void:
	var inp: Vector2 = Game.player.move_input
	if inp == Vector2.ZERO:
		inp = Input.get_vector("izquierda", "derecha", "arriba", "abajo")
	if dragging:
		# con el dedo en el borde, la vista avanza hacia ese lado
		var s := get_viewport().get_visible_rect().size
		var e := _finger / s
		inp = Vector2(clampf((e.x - 0.9) * 10.0, 0, 1) - clampf((0.1 - e.x) * 10.0, 0, 1), clampf((e.y - 0.86) * 8.0, 0, 1) - clampf((0.12 - e.y) * 8.0, 0, 1))
	if inp != Vector2.ZERO:
		var d: Vector3 = Game.camera.flat_basis() * Vector3(inp.x, 0, inp.y) * dt * 11.0
		_pan(d)
		if dragging:
			drag_to(_finger)
		elif mode != Mode.SELECT:
			_at += d
			_settle()
	_t += dt
	var wave := 0.5 + 0.5 * sin(_t * 5.0)
	for c: Color in _looks:
		_looks[c][0].albedo_color.a = lerpf(0.12, 0.36, wave) if c == PICKED else lerpf(0.28, 0.42, wave)
		_looks[c][0].next_pass.grow_amount = lerpf(0.06, 0.1, wave)
		_looks[c][1].albedo_color.a = lerpf(0.42, 0.62, wave)
	if _pin:
		_pin.position.y = _pin.get_meta("y") + 0.14 * wave
	if _ghost and mode == Mode.MOVE:
		_ghost.position.y = lerpf(_ghost.position.y, 0.35 if dragging else 0.15, 1.0 - exp(-dt * 14.0))
		_ghost.get_child(-1).position.y = -_ghost.position.y
	# el dinero y la madera cambian solos mientras se construye
	_scan -= dt
	if _scan < 0.0 and mode != Mode.SELECT:
		_scan = 0.4
		if why_not() != why:
			_refresh()


## ------------------------------------------------------------- dibujo

func _clear() -> void:
	if _ghost:
		_ghost.queue_free()
		_ghost = null


func _unmark() -> void:
	for b: Buildable in _marked:
		if is_instance_valid(b):
			b.model.position.y = Buildable.lift_of(b.id)
			for m in Props.meshes(b.model):
				m.material_overlay = null
	_marked = []
	if _marks:
		_marks.queue_free()
		_marks = null
	_pin = null


func _tiles(parent: Node3D, p: Array, mat: Material) -> void:
	var pm := PlaneMesh.new()
	pm.size = Vector2.ONE * (DB.CELL - 0.08)
	for c in Buildable.cells_of(p[0], p[1], p[3]):
		var m := MeshInstance3D.new()
		m.mesh = pm
		m.material_override = mat
		m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		m.position = Vector3((c.x + 0.5) * DB.CELL, p[2] * DB.LEVEL_H + Buildable.lift_of(p[0]) + 0.09, (c.y + 0.5) * DB.CELL)
		parent.add_child(m)


## Resalta lo elegido: contorno, baldosas bajo su huella y un icono de mover encima.
func _mark() -> void:
	_unmark()
	if parcel == null or selection.is_empty() or mode != Mode.SELECT:
		return
	_marks = Node3D.new()
	parcel.add_child(_marks)
	var look := _look(PICKED)
	var top := 0.0
	var mid := Vector3.ZERO
	_marked = selection.duplicate()
	for b in selection:
		b.model.position.y = Buildable.lift_of(b.id) + RAISE
		for m in Props.meshes(b.model):
			m.material_overlay = look[0]
		_tiles(_marks, [b.id, b.cell, b.level, b.rot], look[1])
		top = maxf(top, b.position.y + Buildable.bounds(b.id).end.y)
		mid += b.transform * Buildable.bounds(b.id).get_center() / selection.size()
	if selection.size() == 1:
		var n := Node3D.new()
		n.transform = selection[0].transform
		_marks.add_child(n)
		_arrows(n, selection[0].id)
	_pin = Props.sprite("mover", Color("5a3418"), 1.2)
	_pin.no_depth_test = true
	_pin.set_meta("y", top + 0.75)
	_pin.position = Vector3(mid.x, top + 0.75, mid.z)
	_marks.add_child(_pin)


func _build_ghost() -> void:
	_clear()
	_ghost = Node3D.new()
	parcel.add_child(_ghost)
	for p: Array in _parts:
		var m := Props.make(p[0])
		for ch in m.get_children():
			ch.position.y += Buildable.lift_of(p[0])
		_ghost.add_child(m)
		_arrows(m, p[0])
	_ghost.add_child(Node3D.new())


## Flechas en el suelo: verde por donde entra la madera, roja por donde sale.
func _arrows(parent: Node3D, id: String) -> void:
	for q: Array in Buildable.ports(id):
		var d: Vector3 = q[1]
		var a := Props.sprite("flecha", Color("3ddc6a") if q[2] else Color("ff5a3c"), 1.2)
		a.billboard = BaseMaterial3D.BILLBOARD_DISABLED
		a.no_depth_test = true
		a.rotation = Vector3(-PI * 0.5, atan2(d.x, d.z), 0)
		a.position = q[0] + d * (-0.7 if q[2] else 0.7) + Vector3(0, 0.15, 0)
		parent.add_child(a)


func _refresh() -> void:
	if parcel == null or _ghost == null or mode == Mode.SELECT:
		changed.emit()
		return
	why = why_not()
	var look := _look(GOOD if why == "" else BAD)
	var ps := plan()
	for i in ps.size():
		var n: Node3D = _ghost.get_child(i)
		n.transform = Buildable.local_xf(ps[i][0], ps[i][1], ps[i][2], ps[i][3])
		n.position.y += 0.02
		for m in Props.meshes(n):
			m.material_overlay = look[0]
	var tiles: Node3D = _ghost.get_child(ps.size())
	for c in tiles.get_children():
		c.free()
	for p: Array in ps:
		_tiles(tiles, p, look[1])
	_hide_above()
	changed.emit()


## Quita de en medio lo que taparía la planta en la que se trabaja.
func _hide_above() -> void:
	var roof := _parts.any(func(p: Array) -> bool: return Buildable.lift_of(p[0]) > 0.0)
	for b in parcel.objects:
		if not b in selection:
			_show(b, b.level + (1 if Buildable.lift_of(b.id) > 0.0 else 0) <= level + (1 if roof else 0))


func _unhide() -> void:
	if parcel:
		for b in parcel.objects:
			if not b.visible:
				_show(b, true)
