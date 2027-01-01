class_name Parking
extends Buildable
## Plaza de aparcamiento: desde ella se ven todos los vehículos y se traen los que van vacíos.

const FREE_DIST := 14.0        ## a menos de esto de la plaza, el vehículo ya está en casa


func _ready() -> void:
	super()
	add_to_group("parking")
	add_to_group("interact")


func interact_info() -> Dictionary:
	return {"icon": "aparcar", "text": "Aparcamiento"}


func interact_range() -> float:
	return 4.5


func interact() -> void:
	Game.hud.open_parking(self)


## Dónde queda un vehículo: centrado y mirando hacia la salida de la plaza.
func spot(v: Vehicle) -> Transform3D:
	var box := v.extent()
	return global_transform * Transform3D(Basis.IDENTITY, Vector3(0, 0.3, -box.get_center().z))


## Nada que estorbe a ese vehículo: otro coche, madera, una pared o una máquina.
func is_free(v: Vehicle) -> bool:
	var box := v.extent()
	var q := PhysicsShapeQueryParameters3D.new()
	var s := BoxShape3D.new()
	s.size = Vector3(box.size.x, box.end.y - 0.3, box.size.z)
	q.shape = s
	q.transform = global_transform * Transform3D(Basis.IDENTITY, Vector3(0, 0.35 + s.size.y * 0.5, 0))
	q.collision_mask = WoodPiece.L_WORLD | WoodPiece.L_VEHICLE | WoodPiece.L_WOOD | WoodPiece.L_TOOL
	q.exclude = [get_rid(), v.get_rid()]
	return get_world_3d().direct_space_state.intersect_shape(q, 1).is_empty()


## Plaza libre más cercana a un punto, sin contar las de `skip`.
static func free_for(v: Vehicle, near: Vector3, skip: Array[Parking] = []) -> Parking:
	var best: Parking = null
	for p: Parking in v.get_tree().get_nodes_in_group("parking"):
		if p in skip or p.is_queued_for_deletion() or not p.is_free(v):
			continue
		if best == null or p.global_position.distance_to(near) < best.global_position.distance_to(near):
			best = p
	return best


## El vehículo ya ocupa alguna plaza.
static func is_home(v: Vehicle) -> bool:
	return v.get_tree().get_nodes_in_group("parking").any(func(p: Parking) -> bool: return p.parcel.contains(v.global_position) and v.global_position.distance_to(p.global_position) < 3.0)


## Por qué no se puede traer ("" si se puede). Solo viajan vacíos: llevar la madera es el juego.
static func refusal(v: Vehicle, near: Vector3) -> String:
	if not v.is_empty():
		return "Va cargado"
	if v is Trailer and v.tug:
		return "Enganchado a %s" % v.tug.def["name"]
	if v.trailer and not v.trailer.is_empty():
		return "Su remolque va cargado"
	if free_for(v, near) == null:
		return "No hay plaza libre"
	return ""


## Trae un vehículo vacío a la plaza libre más cercana a `near`. Si llevaba remolque, se suelta y ocupa otra.
static func bring(v: Vehicle, near: Vector3) -> String:
	var no := refusal(v, near)
	if no != "":
		return no
	var t := v.trailer
	var p := free_for(v, near)
	if t:
		var second := free_for(t, near, [p])
		if second == null:
			return "Con remolque hacen falta dos plazas libres"
		t.unhitch()
		t.relocate(second.spot(t))
	v.relocate(p.spot(v))
	FX.spawn(p.parcel, FX.dust(Color("e2cfa6"), 14), p.global_position + Vector3(0, 0.4, 0))
	Sfx.at("claxon", p.global_position, -4.0)
	Game.add_stat("parked", 1)
	Save.request()
	return ""
