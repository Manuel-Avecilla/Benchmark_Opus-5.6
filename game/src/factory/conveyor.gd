class_name Conveyor
extends Buildable
## Cinta guiada: las piezas viajan sin física (cinemáticas) y recuperan la simulación al salir (§20.4).
## Recta, en curva o inclinada: solo cambia el recorrido, que va de s = 0 (entrada) a s = length.

const SPEED := 1.35
const ARC := 3.0             ## radio de la curva de 2×2 celdas
var length := 2.0
var items: Array = []        ## {p: WoodPiece, s: 0..length, lat: desplazamiento lateral} ordenados de delante a atrás
var _pts: Array[Vector2] = []  ## recorrido inclinado, [z, altura]
var _turn := 0.0             ## -1 izquierda · 1 derecha · 0 no gira
var _straight := true
# se calculan al colocarla: se consultan en cada tic
var _in_cell := Vector2i.ZERO
var _last_cell := Vector2i.ZERO
var _out_dir := Vector2i.ZERO
var _out_cell := Vector2i.ZERO
var _in_level := 0
var _out_level := 0
var _base := Transform3D()   ## transformación global, para no pedirla por cada pieza
var _area: Area3D
var _scan := 0.0
var _blocked := 0.0


func setup(p: Parcel, bid: String, c: Vector2i, lv: int, r: int) -> void:
	super(p, bid, c, lv, r)
	var side := forward_of(rot + 1)
	_in_cell = cell - side if id == "curva_der" else cell
	_last_cell = cell + fwd() * (size_of(id).y - 1) - (side if id == "curva_izq" else Vector2i.ZERO)
	_out_dir = forward_of(rot + {"curva_izq": -1, "curva_der": 1}.get(id, 0))
	_out_cell = _last_cell + _out_dir
	_in_level = level + 1 if id == "cinta_baja" else level
	_out_level = level + 1 if id == "cinta_sube" else level
	_base = p.global_transform * transform


func _ready() -> void:
	super()
	add_to_group("conveyor")
	var belt: MeshInstance3D = model.find_child("belt", true, false)
	_setup_path()
	belt.material_override = belt_material(_turn)
	_area = Area3D.new()
	_area.collision_layer = 0
	_area.collision_mask = WoodPiece.L_WOOD
	_area.monitorable = false
	var n := ceili(length / 2.0)
	for i in n:
		# en curvas y rampas, varias cajas que siguen el recorrido
		var s := (i + 0.5) * length / n
		var cs := Props.box_shape(Vector3.ZERO, Vector3(1.5, 0.5, minf(1.9, length / n)))
		cs.basis = Basis.looking_at(tangent(s))
		cs.position = point(s) + cs.basis.y * 0.25
		_area.add_child(cs)
	add_child(_area)
	_scan = randf() * 0.3


static var _bm := {}
static func belt_material(turn := 0.0) -> ShaderMaterial:
	if not _bm.has(turn):
		var m := ShaderMaterial.new()
		m.shader = load("res://src/factory/belt.gdshader")
		m.set_shader_parameter("speed", SPEED)
		m.set_shader_parameter("turn", turn)
		_bm[turn] = m
	return _bm[turn]


func _setup_path() -> void:
	var y := DB.BELT_Y
	match id:
		"curva_izq", "curva_der":
			_turn = -1.0 if id == "curva_izq" else 1.0
			length = ARC * PI * 0.5
			_straight = false
			return
		"cinta_sube":
			_pts = [Vector2(3, y), Vector2(2.5, y), Vector2(-2.5, y + DB.LEVEL_H), Vector2(-3, y + DB.LEVEL_H)]
		"cinta_baja":
			_pts = [Vector2(3, y + DB.LEVEL_H), Vector2(2.5, y + DB.LEVEL_H), Vector2(-2.5, y), Vector2(-3, y)]
		"cargador":
			_pts = [Vector2(2, y), Vector2(1.6, y), Vector2(-1.9, 2.5)]
		_:
			_pts = [Vector2(1, y), Vector2(-1, y)]
	_straight = _pts.size() == 2
	length = 0.0
	for i in _pts.size() - 1:
		length += _pts[i].distance_to(_pts[i + 1])


## Punto de la superficie a la distancia s de la entrada, en coordenadas propias. Fuera del recorrido sigue recto.
func point(s: float) -> Vector3:
	if _turn != 0.0:
		var a := clampf(s / ARC, 0.0, PI * 0.5)
		var over := s - a * ARC
		return Vector3(_turn * (2.0 - ARC * cos(a)), DB.BELT_Y, 2.0 - ARC * sin(a)) + Vector3(_turn * sin(a), 0, -cos(a)) * over
	var i := 0
	while i < _pts.size() - 2 and s > _pts[i].distance_to(_pts[i + 1]):
		s -= _pts[i].distance_to(_pts[i + 1])
		i += 1
	var q := _pts[i] + (_pts[i + 1] - _pts[i]).normalized() * s
	return Vector3(0, q.y, q.x)


func tangent(s: float, half := 0.05) -> Vector3:
	return (point(s + half) - point(s - half)).normalized()


## Distancia s del punto del recorrido más cercano a una posición global.
func nearest(pos: Vector3) -> float:
	var l := to_local(pos)
	if _straight:
		return clampf(1.0 - l.z, 0.05, 1.9)
	var best := 0.05
	var s := 0.05
	while s < length - 0.05:
		if point(s).distance_squared_to(l) < point(best).distance_squared_to(l):
			best = s
		s += 0.1
	return best


## Celda y planta por las que entra, y por las que sale.
func in_cell() -> Vector2i:
	return _in_cell


func in_level() -> int:
	return _in_level


func last_cell() -> Vector2i:
	return _last_cell


func out_dir() -> Vector2i:
	return _out_dir


func out_level() -> int:
	return _out_level


## Por dónde entraría algo que llega de la celda `from`: s inicial, o -1 si por ahí no se entra.
func entry(from: Vector2i, lv: int) -> float:
	if lv != _in_level or from == _out_cell:
		return -1.0
	if from == _in_cell - fwd():
		return 0.0
	return 0.75 if id == "cinta" else -1.0


func has_entry(from: Vector2i, lv: int) -> bool:
	var s0 := entry(from, lv)
	return s0 >= 0.0 and items.all(func(it: Dictionary) -> bool: return it["s"] >= s0 + 0.45 or it["s"] < s0 - 0.45)


func has_room(p: WoodPiece, s: float) -> bool:
	return items.all(func(it: Dictionary) -> bool: return absf(it["s"] - s) >= gap(it["p"], p))


## Por su forma y tamaño, puede ir en una cinta.
static func fits(p: WoodPiece) -> bool:
	return p.data.length <= 6.5 and p.data.branches.is_empty()


static func gap(a: WoodPiece, b: WoodPiece) -> float:
	return clampf((a.data.length + b.data.length) * 0.46, 0.5, 2.0)


func _tail() -> Dictionary:
	return items[-1] if not items.is_empty() else {}


func try_receive(p: WoodPiece, from: Vector2i, lv: int) -> bool:
	var s0 := entry(from, lv)
	if s0 < 0.0 or not has_room(p, s0):
		return false
	var lat := 0.0
	if s0 > 0.0:
		lat = 1.0 if from - cell == forward_of(rot + 1) else -1.0
	_insert(p, s0, lat)
	return true


func _insert(p: WoodPiece, s: float, lat := 0.0) -> void:
	p.attach_to(self)
	var it := {"p": p, "s": s, "lat": lat}
	var i := 0
	while i < items.size() and items[i]["s"] > s:
		i += 1
	items.insert(i, it)


## Recibe una pieza que le dejan encima.
func take_piece(p: WoodPiece, s: float) -> void:
	_insert(p, s)


func carry(by: Transform3D) -> void:
	for it: Dictionary in items:
		if is_instance_valid(it["p"]):
			it["p"].global_transform = by * it["p"].global_transform


func release_piece(p: WoodPiece) -> void:
	for i in items.size():
		if items[i]["p"] == p:
			items.remove_at(i)
			break
	p.detach()


func _physics_process(dt: float) -> void:
	_scan -= dt
	if _scan <= 0.0:
		_scan = 0.25
		if parcel.is_live():
			_capture()
	if items.is_empty() or not parcel.is_live():
		return
	var next := parcel.receiver_at(_out_cell, _out_level)
	for i in items.size():
		var it: Dictionary = items[i]
		var p: WoodPiece = it["p"]
		if not is_instance_valid(p) or p.is_queued_for_deletion():
			items.remove_at(i)
			return
		var lim := length
		if i > 0:
			lim = minf(lim, items[i - 1]["s"] - gap(items[i - 1]["p"], p))
		elif next is Conveyor and not next.items.is_empty() and next.entry(_last_cell, _out_level) == 0.0:
			var t: Dictionary = next._tail()
			lim = minf(lim, length + t["s"] - gap(t["p"], p))
		it["s"] = maxf(it["s"], minf(it["s"] + SPEED * dt, lim))
		it["lat"] = move_toward(it["lat"], 0.0, SPEED * dt)
		if it["s"] >= length - 0.001 and i == 0 and _hand_over(p, next, dt):
			items.remove_at(0)
			return
		_place(it, dt)


func _hand_over(p: WoodPiece, next: Buildable, dt: float) -> bool:
	if next:
		return next.try_receive(p, _last_cell, _out_level)
	_blocked -= dt
	if _blocked > 0.0:
		return false
	_blocked = 0.4
	var end := point(length)
	var d := Vector3(_out_dir.x, 0, _out_dir.y)
	# en alto y sin suelo delante, espera: tirar troncos desde un primer piso no es una salida
	if not parcel.has_ground(_out_cell, _out_level) or parcel.crowded(to_global(end + Vector3(0, -0.15, 0)) + d):
		return false
	p.detach(d * SPEED + Vector3(0, 0.1, 0))
	return true


## Dónde va una pieza: tumbada a lo largo de la marcha, con +Y local = avance y +Z local = arriba.
func pose(s: float, p: WoodPiece, lat := 0.0) -> Transform3D:
	var hh := p.data.max_diameter() * 0.5 if p.data.is_round() else p.data.h * 0.5
	if _straight:
		return Transform3D(Basis(_base.basis.x, -_base.basis.z, Vector3.UP), _base * Vector3(lat, DB.BELT_Y + hh + 0.01, 1.0 - s))
	var f := _base.basis * tangent(s, clampf(p.data.length * 0.5, 0.3, 1.0))
	var side := f.cross(Vector3.UP).normalized()
	var up := side.cross(f)
	return Transform3D(Basis(side, f, up), _base * point(s) + side * lat + up * (hh + 0.01))


func _place(it: Dictionary, dt: float) -> void:
	var p: WoodPiece = it["p"]
	var xf := pose(it["s"], p, it["lat"])
	var pos := xf.origin
	var b := xf.basis
	if p.data.kind == "chips":
		b = Basis.IDENTITY
	var cur := p.global_transform
	var k := 1.0 - exp(-dt * 9.0)
	p.global_transform = Transform3D(Basis(cur.basis.get_rotation_quaternion().slerp(b.get_rotation_quaternion(), k)), cur.origin.lerp(pos, 1.0 - exp(-dt * 14.0)))


func _capture() -> void:
	for b in _area.get_overlapping_bodies():
		var p := b as WoodPiece
		if p == null or p.held or p.carrier or p.is_queued_for_deletion() or p.linear_velocity.length() > 4.0:
			continue
		if not fits(p):
			continue
		var s := nearest(p.global_position)
		var ok := true
		for it: Dictionary in items:
			if absf(it["s"] - s) < gap(it["p"], p) * 0.8:
				ok = false
		if ok:
			_insert(p, s, clampf(to_local(p.global_position).x, -1, 1) if _straight else 0.0)
