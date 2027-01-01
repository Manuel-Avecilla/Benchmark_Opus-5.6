class_name Buildable
extends StaticBody3D
## Cualquier cosa colocada en la cuadrícula de una parcela.

const DIRS: Array[Vector2i] = [Vector2i(0, -1), Vector2i(1, 0), Vector2i(0, 1), Vector2i(-1, 0)]

var id := ""
var def: Dictionary
var parcel: Parcel
var cell := Vector2i.ZERO      ## celda de anclaje (lado de entrada en las máquinas)
var level := 0
var rot := 0                   ## 0:-Z 1:+X 2:+Z 3:-X
var model: Node3D


static func size_of(bid: String) -> Vector2i:
	var a: Array = DB.item(bid).get("size", [1, 1])
	return Vector2i(a[0], a[1])


static func forward_of(r: int) -> Vector2i:
	return DIRS[posmod(r, 4)]


## Celdas ocupadas por una huella ancho×largo desde la celda de anclaje hacia delante.
static func cells_of(bid: String, c: Vector2i, r: int) -> Array[Vector2i]:
	var out := body_of(bid, c, r)
	out.append_array(bay_of(bid, c, r))
	return out


## Celdas reservadas delante para un vehículo: ocupan sitio, pero no son parte de la máquina.
static func bay_of(bid: String, c: Vector2i, r: int) -> Array[Vector2i]:
	var out: Array[Vector2i] = []
	var bay: Array = DB.item(bid).get("bay", [0, 0])
	for l: int in bay[1]:
		for w in range(-(bay[0] / 2), bay[0] - bay[0] / 2):
			out.append(c + forward_of(r) * (size_of(bid).y + l) + forward_of(r + 1) * w)
	return out


## Firme de esa zona, en coordenadas del objeto.
static func bay_box(bid: String) -> Array:
	var bay: Array = DB.item(bid)["bay"]
	return [Vector3(0, .03, -(size_of(bid).y + bay[1]) * DB.CELL * 0.5), Vector3(bay[0] * DB.CELL - 0.1, .06, bay[1] * DB.CELL - 0.1)]


## Celdas que llena el objeto en sí.
static func body_of(bid: String, c: Vector2i, r: int) -> Array[Vector2i]:
	var s := size_of(bid)
	var f := forward_of(r)
	var side := forward_of(r + 1)
	var out: Array[Vector2i] = []
	for l in s.y:
		for w in range(-(s.x / 2), s.x - s.x / 2):
			out.append(c + f * l + side * w)
	return out


static func local_xf(bid: String, c: Vector2i, lv: int, r: int) -> Transform3D:
	var s := size_of(bid)
	var f := forward_of(r)
	var p := (Vector2(c) + Vector2(0.5, 0.5) + Vector2(f) * (s.y - 1) * 0.5) * DB.CELL
	if s.x % 2 == 0:
		p -= Vector2(forward_of(r + 1)) * DB.CELL * 0.5      # con ancho par, el anclaje es la columna derecha
	var slot: String = DB.pieces[bid]["slot"] if DB.pieces.has(bid) else "machine"
	match slot:
		"edge", "gable":
			p += Vector2(f) * DB.CELL * 0.5
		"corner":
			p += (Vector2(f) - Vector2(forward_of(r + 1))) * DB.CELL * 0.5
	return Transform3D(Basis(Vector3.UP, -r * PI * 0.5), Vector3(p.x, lv * DB.LEVEL_H, p.y))


## Claves de ocupación: dos objetos no pueden compartir clave.
static func keys_of(bid: String, c: Vector2i, lv: int, r: int) -> Array[String]:
	var out: Array[String] = []
	var slot: String = DB.pieces[bid]["slot"] if DB.pieces.has(bid) else "machine"
	match slot:
		"floor":
			out.append("F%d,%d,%d" % [c.x, c.y, lv])
		"roof":
			out.append("F%d,%d,%d" % [c.x, c.y, lv + 1])
		"edge", "gable":
			var f := forward_of(r)
			var o := "h" if f.x == 0 else "v"
			var k := c if f.x + f.y < 0 else c + f
			out.append("%s%s%d,%d,%d" % ["E" if slot == "edge" else "G", o, k.x, k.y, lv])
		"corner":
			var q := c + Vector2i(1 if r == 1 or r == 2 else 0, 1 if r == 2 or r == 3 else 0)
			out.append("C%d,%d,%d" % [q.x, q.y, lv])
		_:
			for q in cells_of(bid, c, r):
				out.append("O%d,%d,%d" % [q.x, q.y, lv])
			if slot == "stairs":
				for q in cells_of(bid, c, r):
					out.append("F%d,%d,%d" % [q.x, q.y, lv + 1])
			elif slot == "pad":
				for q in cells_of(bid, c, r):
					out.append("F%d,%d,%d" % [q.x, q.y, lv])
			for l: int in DB.item(bid).get("open", []):
				var q := c + forward_of(r) * l
				out.append("F%d,%d,%d" % [q.x, q.y, lv + 1])
	return out


func setup(p: Parcel, bid: String, c: Vector2i, lv: int, r: int) -> void:
	parcel = p
	id = bid
	def = DB.item(bid)
	cell = c
	level = lv
	rot = posmod(r, 4)
	transform = local_xf(bid, c, lv, rot)


func _ready() -> void:
	collision_layer = WoodPiece.L_WORLD
	collision_mask = 0
	model = Props.make(id)
	model.position.y = lift_of(id)
	add_child(model)
	for b: Array in def.get("boxes", []):
		var cs := Props.box_shape(b[0] + Vector3(0, model.position.y, 0), b[1])
		add_child(cs)
	if def.has("bay"):
		add_child(Props.box_shape.callv(bay_box(id)))
	if def.has("ramp"):
		var q: Array = def["ramp"]
		var cs := Props.box_shape(q[0] + Vector3(0, model.position.y, 0), q[1])
		cs.rotation.x = -deg_to_rad(q[2])
		add_child(cs)
	if id == "pared_puerta":
		add_to_group("interact")


## Volumen visible en coordenadas propias, para tocarlo con el dedo y rodearlo al elegirlo.
static func bounds(bid: String) -> AABB:
	var d := DB.item(bid)
	var out := AABB()
	for b: Array in d.get("boxes", []):
		var a := AABB(b[0] - b[1] * 0.5, b[1])
		out = a if out.size == Vector3.ZERO else out.merge(a)
	if d.has("ramp"):
		var s := size_of(bid)
		var h: float = d.get("height", DB.LEVEL_H)
		out = AABB(Vector3(-s.x, 0, -s.y) * DB.CELL * 0.5, Vector3(s.x * DB.CELL, h, s.y * DB.CELL))
	out.position.y += lift_of(bid)
	return out


## Los tejados se anclan a su planta, pero se dibujan encima.
static func lift_of(bid: String) -> float:
	return DB.LEVEL_H if DB.pieces.has(bid) and DB.pieces[bid]["slot"] == "roof" else 0.0


func fwd() -> Vector2i:
	return forward_of(rot)


## Bocas por las que entra y sale madera: [punto, sentido de la marcha, ¿entrada?] en coordenadas propias.
static func ports(bid: String) -> Array:
	if not DB.machines.has(bid):
		return []
	var s := Vector2(size_of(bid)) * DB.CELL * 0.5
	match bid:
		"curva_izq", "curva_der":
			var k := -1.0 if bid == "curva_izq" else 1.0
			return [[Vector3(-k, 0, s.y), Vector3.FORWARD, true], [Vector3(k * s.x, 0, -1), Vector3(k, 0, 0), false]]
		"clasificadora":
			return [[Vector3(0, 0, s.y), Vector3.FORWARD, true], [Vector3(0, 0, -s.y), Vector3.FORWARD, false], [Vector3(-s.x, 0, 0), Vector3.LEFT, false], [Vector3(s.x, 0, 0), Vector3.RIGHT, false]]
	var up := Vector3(0, DB.LEVEL_H, 0)
	return [[Vector3(0, 0, s.y) + (up if bid == "cinta_baja" else Vector3.ZERO), Vector3.FORWARD, true], [Vector3(0, 0, -s.y) + (up if bid == "cinta_sube" else Vector3.ZERO), Vector3.FORWARD, false]]


func dir3() -> Vector3:
	return -global_basis.z


## Al cambiar de sitio, lo que lleva encima va con ella.
func carry(_by: Transform3D) -> void:
	pass


## ------- interfaz de flujo (la implementan cintas y máquinas). `from`: celda y planta de donde viene la pieza.
func try_receive(_p: WoodPiece, _from: Vector2i, _lv: int) -> bool:
	return false


## ------- puertas
func interact_info() -> Dictionary:
	return {"icon": "puerta", "text": "Puerta"} if id == "pared_puerta" else {}


func interact_range() -> float:
	return 2.0


func interact() -> void:
	var d: Node3D = model.find_child("door", true, false)
	var open := absf(d.rotation.y) > 0.5
	create_tween().tween_property(d, "rotation:y", 0.0 if open else -1.75, 0.35).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	Sfx.at("puerta", global_position)


func save_state() -> Dictionary:
	return {}


func load_state(_d: Dictionary) -> void:
	pass


## Materiales que contiene (se devuelven al demoler).
func contents() -> Array[WoodData]:
	return []
