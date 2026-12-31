class_name WoodPiece
extends RigidBody3D
## Cuerpo físico de una pieza de madera.

const L_WORLD := 1
const L_WOOD := 2
const L_PLAYER := 4
const L_VEHICLE := 8
const L_TOOL := 16
const L_BELT := 32
const L_LIMIT := 64                   ## límites del mundo: chocan los cuerpos, no los rayos
const L_TREE := 128                   ## árboles en pie (además de L_WORLD): permite buscarlos sin que
const L_STONE := 256         ## piedras bajas: frenan a pie, pero los vehículos pasan por encima
                                      ## la consulta se llene con los triángulos del terreno

enum Size { TINY, SMALL, MEDIUM, LARGE, GIANT }

var data: WoodData
var held := false
var carrier: Object = null            ## cinta o máquina que la guía (sin física)
var lod := 0                          ## 0 completa · 1 simplificada · 2 suspendida
var idle_since := 0.0                 ## tiempo de juego desde que nadie la usa
var cut_t := -1.0                     ## corte en curso: posición y trabajo acumulado
var cut_done := 0.0
var _mesh: MeshInstance3D
var _pm: PhysicsMaterial
static var _shared_pm: PhysicsMaterial


static func create(d: WoodData) -> WoodPiece:
	var p := WoodPiece.new()
	p.data = d
	return p


func _ready() -> void:
	add_to_group("wood")
	if _shared_pm == null:
		_shared_pm = PhysicsMaterial.new()
		_shared_pm.friction = 0.85
		_shared_pm.rough = true
		_shared_pm.bounce = 0.02
	physics_material_override = _shared_pm
	collision_layer = L_WOOD
	collision_mask = L_WORLD | L_WOOD | L_PLAYER | L_VEHICLE | L_TOOL | L_LIMIT | L_STONE
	continuous_cd = false
	max_contacts_reported = 1
	contact_monitor = true
	linear_damp = 0.08
	angular_damp = 0.9 if data.is_round() else 0.4
	_mesh = MeshInstance3D.new()
	_mesh.visibility_range_end = 95.0
	add_child(_mesh)
	rebuild()
	body_entered.connect(_on_hit)
	idle_since = Game.playtime


func rebuild() -> void:
	for ch in get_children():
		if ch is CollisionShape3D:
			ch.free()
	_mesh.mesh = WoodMesh.build(data)
	mass = data.mass()
	match data.kind:
		"log", "branch":
			_add_cone(Transform3D.IDENTITY, data.length, data.r0, data.r1)
			for b in data.branches:
				_add_cone(data.branch_transform(b), b["len"], b["r0"], b["r1"], true)
		_:
			var s := BoxShape3D.new()
			s.size = Vector3(data.w, data.length, data.h)
			if data.kind == "chips":
				s.size = Vector3(data.w * 0.8, data.h * 0.9, data.w * 0.8)
			_add_shape(s, Transform3D.IDENTITY)


## Tronco de cono facetado. Con CylinderShape3D Jolt deja los troncos apilados incrustados unos en
## otros (hasta 19 cm); con un casco convexo la pila se sostiene y ocupa lo que debe.
func _add_cone(xf: Transform3D, len_: float, a: float, b: float, thin := false) -> void:
	var n := 6 if thin else 12
	# el polígono sobresale un poco para que su grosor medio sea el del tronco
	var k := 2.0 / (1.0 + cos(PI / n))
	var pts := PackedVector3Array()
	for i in n:
		var d := Vector3(cos(i * TAU / n), 0, sin(i * TAU / n)) * k
		pts.append(d * maxf(0.03, a) + Vector3(0, -len_ * 0.5, 0))
		pts.append(d * maxf(0.03, b) + Vector3(0, len_ * 0.5, 0))
	var s := ConvexPolygonShape3D.new()
	s.points = pts
	_add_shape(s, xf)


func _add_shape(s: Shape3D, xf: Transform3D) -> void:
	s.margin = 0.02
	var cs := CollisionShape3D.new()
	cs.shape = s
	cs.transform = xf
	add_child(cs)


func size_class() -> Size:
	if mass < 14.0:
		return Size.TINY
	if mass < 75.0 and data.length < 5.5:
		return Size.SMALL
	if mass < 210.0:
		return Size.MEDIUM
	if mass < 650.0:
		return Size.LARGE
	return Size.GIANT


func grab_axis() -> Vector3:
	return global_basis.y


func grab_length() -> float:
	return data.length


## Semigrosor de la sección (en los tableros, su media altura al ir tumbados).
func grab_radius() -> float:
	return data.max_diameter() * 0.5


## Punto del eje más cercano a una posición global, en metros desde la base.
func axis_t(global_pos: Vector3) -> float:
	return clampf(to_local(global_pos).y + data.length * 0.5, 0.0, data.length)


func axis_point(t: float) -> Vector3:
	return to_global(Vector3(0, t - data.length * 0.5, 0))


func set_highlight(m: Material) -> void:
	_mesh.material_overlay = m


func touch() -> void:
	idle_since = Game.playtime


## Parte la pieza en t; en una unión separa la rama completa. Devuelve las piezas nuevas.
func cut_at(t: float) -> Array[WoodPiece]:
	var out: Array[WoodPiece] = []
	var j := data.joint_near(t)
	var xf := global_transform
	var lv := linear_velocity
	if j >= 0:
		var b: Dictionary = data.branches[j]
		var bx := xf * data.branch_transform(b)
		data.branches.remove_at(j)
		rebuild()
		bx.origin += bx.basis.y * (b["r0"] + 0.04)
		var np: WoodPiece = Game.wood.spawn(data.branch_data(b), bx)
		np.linear_velocity = lv + bx.basis.y * 0.5
		out = [self, np]
	else:
		var parts := data.split(t)
		var gap := 0.012
		for i in 2:
			var d := parts[i]
			var c := (d.length * 0.5 if i == 0 else t + d.length * 0.5) - data.length * 0.5
			var px := xf * Transform3D(Basis.IDENTITY, Vector3(0, c + (gap if i == 1 else -gap), 0))
			var np: WoodPiece = Game.wood.spawn(d, px)
			np.linear_velocity = lv + xf.basis.y * (0.25 if i == 1 else -0.25)
			out.append(np)
		Game.wood.remove(self)
	cut_t = -1.0
	cut_done = 0.0
	for p in out:
		p.sleeping = false
		p.touch()
	return out


## Pasa a estar guiada por una cinta o máquina (sin simulación física).
func attach_to(c: Object) -> void:
	carrier = c
	freeze_mode = RigidBody3D.FREEZE_MODE_KINEMATIC
	freeze = true
	collision_layer = L_BELT
	collision_mask = 0


func detach(vel := Vector3.ZERO) -> void:
	carrier = null
	freeze = false
	collision_layer = L_WOOD
	collision_mask = L_WORLD | L_WOOD | L_PLAYER | L_VEHICLE | L_TOOL | L_LIMIT | L_STONE
	lod = 0
	sleeping = false
	linear_velocity = vel
	angular_velocity = Vector3.ZERO
	touch()


func _on_hit(_b: Node) -> void:
	var s := linear_velocity.length()
	if s > 1.4 and lod == 0 and not held:
		var key := "golpe" if mass > 25.0 else "golpe_suave"
		Sfx.at(key, global_position, clampf(remap(s, 1.4, 7.0, -18.0, -2.0), -18.0, 0.0), clampf(remap(mass, 5.0, 400.0, 1.15, 0.6), 0.55, 1.2), 0.09)
