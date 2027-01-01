class_name Parking
extends Buildable
## Plaza de aparcamiento: desde ella se ven todos los vehículos y se traen los que van vacíos. En la grande
## caben con el remolque puesto.

const MARGIN := 0.8            ## cuánto puede sobresalir un vehículo de su plaza


func _ready() -> void:
	super()
	add_to_group("parking")
	add_to_group("interact")


func interact_info() -> Dictionary:
	return {"icon": "aparcar", "text": "Aparcamiento"}


func interact_range() -> float:
	return length() * 0.5


func interact() -> void:
	Game.hud.open_parking(self)


func length() -> float:
	return size_of(id).y * DB.CELL


## Dónde queda un vehículo: centrado, con su remolque, y mirando hacia la salida de la plaza.
func spot(v: Vehicle) -> Transform3D:
	var s := v.span()
	return global_transform * Transform3D(Basis.IDENTITY, Vector3(0, 0.25, -(s.x + s.y) * 0.5))


func fits(v: Vehicle) -> bool:
	var s := v.span()
	return s.y - s.x < length() + MARGIN


func is_free(v: Vehicle) -> bool:
	return v.obstacle_at(spot(v), [get_rid()]) == null


func holds(v: Vehicle) -> bool:
	var l := to_local(v.global_position)
	return absf(l.x) < 1.6 and absf(l.z) < length() * 0.5 and absf(l.y) < 2.5


## Plazas de la parcela en las que cabe, la más corta primero: la grande se guarda para quien la necesita.
static func options(v: Vehicle, in_parcel: Parcel) -> Array[Parking]:
	var out: Array[Parking] = []
	for p: Parking in v.get_tree().get_nodes_in_group("parking"):
		if p.parcel == in_parcel and not p.is_queued_for_deletion() and p.fits(v):
			out.append(p)
	out.sort_custom(func(a: Parking, b: Parking) -> bool:
		return a.length() < b.length() if a.length() != b.length() else a.global_position.distance_to(v.global_position) < b.global_position.distance_to(v.global_position))
	return out


static func is_home(v: Vehicle) -> bool:
	return v.get_tree().get_nodes_in_group("parking").any(func(p: Parking) -> bool: return p.holds(v))


static func _free(v: Vehicle, in_parcel: Parcel) -> Parking:
	for p in options(v, in_parcel):
		if p.is_free(v):
			return p
	return null


## Por qué no se puede traer ("" si se puede). Solo viajan vacíos: llevar la madera es el juego.
static func refusal(v: Vehicle, in_parcel: Parcel) -> String:
	if not v.is_empty():
		return "Va cargado"
	if v is Trailer and v.tug:
		return "Enganchado a %s" % v.tug.def["name"]
	if options(v, in_parcel).is_empty():
		return "Con remolque necesita una plaza XL" if v.trailer else "No cabe en la plaza"
	if _free(v, in_parcel) == null:
		return "No hay plaza libre"
	return ""


## Trae un vehículo vacío, con su remolque, a una plaza libre de la parcela.
static func bring(v: Vehicle, in_parcel: Parcel) -> String:
	var no := refusal(v, in_parcel)
	if no != "":
		return no
	var p := _free(v, in_parcel)
	v.relocate(p.spot(v))
	p.welcome(v)
	return ""


func welcome(v: Vehicle) -> void:
	FX.spawn(parcel, FX.dust(Color("e2cfa6"), 14), v.global_position + Vector3(0, 0.3, 0))
	Sfx.at("claxon", v.global_position, -4.0)
	Game.add_stat("parked", 1)
	Save.request()
