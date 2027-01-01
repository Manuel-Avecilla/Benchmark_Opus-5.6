class_name Feeder
extends Conveyor
## Cargador: una rampa que levanta la madera y la echa en la caja del vehículo que tenga delante, igual que
## el botón «Cargar». Si no hay vehículo, o está lleno, la pieza espera arriba. Delante tiene una zona marcada
## en la que se coloca el vehículo, con un botón, justo donde alcanza.

const REACH := 2.6             ## del final de la rampa al borde de la caja
const BAY_Z := -4.0            ## centro de la zona del vehículo (`Buildable.bay_box`)
const NEAR := 6.0              ## fuera de la parcela, hasta dónde se consideran vehículos
var _label: Label3D


func _ready() -> void:
	super()
	add_to_group("feeder")
	add_to_group("interact")
	_label = Props.label("", 44)
	_label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	_label.visibility_range_end = 30.0
	_label.position = Vector3(0, 3.9, -1.7)
	add_child(_label)


## Cajas a las que llega, la más cercana primero. Vale con el conductor dentro mientras esté parado.
func boxes() -> Array[Vehicle]:
	var tip := to_global(Vector3(0, 0, -2.6))
	var out: Array[Vehicle] = []
	for v: Vehicle in get_tree().get_nodes_in_group("vehicle"):
		if v.global_basis.y.y > 0.8 and v.linear_velocity.length() < 0.4 and Loader.box_dist(v, tip) < REACH:
			out.append(v)
	out.sort_custom(func(a: Vehicle, b: Vehicle) -> bool: return Loader.box_dist(a, tip) < Loader.box_dist(b, tip))
	return out


func interact_info() -> Dictionary:
	return {"icon": "camion", "text": "Poner vehículo"} if not waiting().is_empty() else {}


func interact_range() -> float:
	return 5.0


func interact_pos() -> Vector3:
	return to_global(Vector3(0, 0, -2.4))


func interact() -> void:
	var vs := waiting()
	if vs.size() == 1:
		var no := dock(vs[0])
		if no != "":
			Game.notify(no, "camion", Color("ffd27a"))
			Sfx.ui("error", -6.0)
	elif vs.size() > 1:
		Game.hud.open_dock(self)


## Vehículos de la parcela que se pueden colocar aquí, el más cercano primero. Los de fuera se traen conduciendo
## o desde el aparcamiento.
func waiting() -> Array[Vehicle]:
	var out: Array[Vehicle] = []
	for v: Vehicle in get_tree().get_nodes_in_group("vehicle"):
		if parcel.contains(v.global_position, NEAR) and not (v is Trailer and v.tug) and _target(v) != null:
			out.append(v)
	var at := to_global(Vector3(0, 0, BAY_Z))
	out.sort_custom(func(a: Vehicle, b: Vehicle) -> bool: return a.global_position.distance_to(at) < b.global_position.distance_to(at))
	return out


func _in_place(v: Vehicle) -> bool:
	return absf(to_local(v.global_position).z - BAY_Z) < 0.5 and absf(v.global_basis.z.dot(global_basis.z)) < 0.1 and absf(_shift(v) - _along(v)) < 0.5


## Caja que toca poner delante: la del vehículo y, si ya está, la de su remolque. Nada si no hay más.
func _target(v: Vehicle) -> Vehicle:
	if v.trailer and _in_place(v):
		return v.trailer
	return null if v.trailer == null and _in_place(v) else v


## Dónde está un vehículo a lo largo de la zona, y dónde debería: con la caja ante la rampa pero sin salirse.
func _along(v: Vehicle) -> float:
	return to_local(v.global_position).x * signf((global_basis.inverse() * v.global_basis.z).x)


func _shift(v: Vehicle) -> float:
	var b: Array = v.def["inner"]
	var box := v.extent()
	var room := maxf(0.0, float(DB.machines[id]["bay"][0]) * DB.CELL * 0.5 - box.size.z * 0.5)
	return clampf(-(b[1] + b[2]) * 0.5, -box.get_center().z - room, -box.get_center().z + room)


## Coloca el vehículo de costado ante la rampa, mirando hacia donde ya miraba. Devuelve el motivo si no puede.
func dock(v: Vehicle) -> String:
	var t := _target(v)
	if t == null:
		return "Ya está en su sitio"
	var s := 1.0 if (global_basis.inverse() * v.global_basis.z).x >= 0.0 else -1.0     # hacia dónde cae la trasera
	var x := _shift(t)
	if t != v:
		x -= v.trailer_at(Transform3D()).origin.z
	var xf := global_transform * Transform3D(Basis(Vector3.UP, s * PI * 0.5), Vector3(s * x, 0.12, BAY_Z))
	if Game.player.loader.heading_to(v) or (v.trailer and Game.player.loader.heading_to(v.trailer)):
		return "Espera: aún le está entrando madera"
	var hit := v.obstacle_at(xf, [get_rid()])
	if hit is WoodPiece:
		return "Hay madera suelta en la zona de carga"
	if hit:
		return "La zona de carga está ocupada" if v.trailer == null else "Con remolque hace falta sitio libre a los lados"
	v.relocate(xf)
	FX.spawn(parcel, FX.dust(Color("e2cfa6"), 14), to_global(Vector3(0, 0.3, BAY_Z)))
	Sfx.at("claxon", v.global_position, -6.0)
	Save.request()
	return ""


func _hand_over(p: WoodPiece, _next: Buildable, dt: float) -> bool:
	_blocked -= dt
	if _blocked > 0.0:
		return false
	_blocked = 0.35
	var bs := boxes()
	var no: String = "Acerca un vehículo" if bs.is_empty() else Game.player.loader.stow(p, bs)
	_label.text = no
	return no == ""


func _physics_process(dt: float) -> void:
	super(dt)
	if items.is_empty() and _label.text != "":
		_label.text = ""
