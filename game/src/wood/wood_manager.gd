class_name WoodManager
extends Node3D
## Alta y baja de piezas, niveles de simulación por distancia y limpieza de recursos abandonados.

const NEAR := 38.0            ## física completa
const FAR := 75.0             ## a partir de aquí se suspende
const ABANDON_TIME := 1500.0  ## s de juego antes de retirar piezas sueltas lejos de la base
const MAX_LOOSE := 420        ## límite práctico; se retiran antes las más antiguas y lejanas

var pieces: Array[WoodPiece] = []
var active := 0
var _cursor := 0
var _warned := false


func spawn(d: WoodData, xf: Transform3D) -> WoodPiece:
	var p := WoodPiece.create(d)
	add_child(p)
	p.global_transform = xf
	pieces.append(p)
	return p


func remove(p: WoodPiece) -> void:
	pieces.erase(p)
	wake_near(p.global_position, p.data.length * 0.5 + 0.8)
	p.held = false
	p.queue_free()


## Jolt no despierta a los cuerpos dormidos cuando desaparece o se mueve lo que tenían debajo.
func wake_near(pos: Vector3, radius: float) -> void:
	for p in pieces:
		if p.sleeping and not p.freeze and p.global_position.distance_to(pos) < radius + p.data.length * 0.5:
			p.sleeping = false


func clear() -> void:
	for p in pieces:
		p.queue_free()
	pieces.clear()


func _physics_process(_dt: float) -> void:
	if pieces.is_empty() or Game.player == null:
		return
	# reparte la revisión: como mucho 24 piezas por tic
	var n := mini(24, pieces.size())
	var pp := Game.player.global_position
	for i in n:
		_cursor = (_cursor + 1) % pieces.size()
		_update(pieces[_cursor], pp)
	if Engine.get_physics_frames() % 60 == 0:
		active = 0
		for p in pieces:
			if not p.freeze and not p.sleeping:
				active += 1
	if Engine.get_physics_frames() % 600 == 0:
		_cleanup(pp)


func _update(p: WoodPiece, pp: Vector3) -> void:
	if p.carrier != null or p.held:
		return
	var d := p.global_position.distance_to(pp)
	var want := 0 if d < NEAR else (1 if d < FAR else 2)
	if p.global_position.y < -6.0:  # red de seguridad: nunca se pierde una pieza bajo el terreno
		p.global_position = GeoMap.ground(GeoMap.clamp_inside(p.global_position, 1.0)) + Vector3(0, 1.5, 0)
		p.linear_velocity = Vector3.ZERO
	if want == p.lod:
		if want == 1 and p.linear_velocity.length_squared() < 0.04:
			p.sleeping = true
		return
	if want == 2 and p.linear_velocity.length_squared() > 0.25:
		return  # espera a que se pare antes de suspenderla
	p.lod = want
	p.contact_monitor = want == 0
	if want == 2:
		p.freeze_mode = RigidBody3D.FREEZE_MODE_STATIC
		p.freeze = true
	elif p.freeze:
		p.freeze = false
		p.sleeping = true


func is_protected(p: WoodPiece) -> bool:
	if p.held or p.carrier != null:
		return true
	if GeoMap.in_base(p.global_position) or (Game.world and Game.world.parcel_at(p.global_position) != null):
		return true
	for v in get_tree().get_nodes_in_group("vehicle"):
		if v.carries(p.global_position):
			return true
	return false


func _cleanup(pp: Vector3) -> void:
	var loose: Array[WoodPiece] = []
	for p in pieces:
		if is_protected(p) or p.global_position.distance_to(pp) < NEAR:
			p.touch()
		else:
			loose.append(p)
	loose.sort_custom(func(a: WoodPiece, b: WoodPiece) -> bool: return a.idle_since < b.idle_since)
	var excess := pieces.size() - MAX_LOOSE
	for p in loose:
		var age := Game.playtime - p.idle_since
		if age > ABANDON_TIME or excess > 0:
			remove(p)
			excess -= 1
		elif age > ABANDON_TIME * 0.7 and not _warned:
			_warned = true
			Game.notify("La madera abandonada lejos de tu base acaba desapareciendo", "tronco", Color("ffd27a"))


func save_data() -> Array:
	var out := []
	for p in pieces:
		if p.held or is_instance_valid(p):
			var xf: Transform3D = p.carrier.saved_transform(p) if p.carrier is Loader else p.global_transform
			var q := xf.basis.get_rotation_quaternion()
			var o := xf.origin
			out.append({"d": p.data.to_dict(), "p": [o.x, o.y, o.z, q.x, q.y, q.z, q.w], "i": Game.playtime - p.idle_since})
	return out


func load_data(arr: Array) -> void:
	for e in arr:
		var a: Array = e["p"]
		var p := spawn(WoodData.from_dict(e["d"]), Transform3D(Basis(Quaternion(a[3], a[4], a[5], a[6]).normalized()), Vector3(a[0], a[1], a[2])))
		p.idle_since = Game.playtime - float(e["i"])
		p.sleeping = true
