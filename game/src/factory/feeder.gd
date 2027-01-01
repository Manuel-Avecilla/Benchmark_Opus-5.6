class_name Feeder
extends Conveyor
## Cargador: una rampa que levanta la madera y la echa en la caja del vehículo que tenga delante, igual que
## el botón «Cargar». Si no hay vehículo, o está lleno, la pieza espera arriba.

const REACH := 2.6             ## del final de la rampa al borde de la caja
var _label: Label3D


func _ready() -> void:
	super()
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
