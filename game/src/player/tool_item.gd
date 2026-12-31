class_name ToolItem
extends RigidBody3D
## Herramienta como objeto físico del mundo (§6.1).

var id := "hacha_vieja"
var held := false
var carrier: Object = null         ## las herramientas no viajan por cintas; iguala la interfaz con WoodPiece
var _model: Node3D


static func create(tool_id: String) -> ToolItem:
	var t := ToolItem.new()
	t.id = tool_id
	return t


func _ready() -> void:
	add_to_group("tool_item")
	add_to_group("interact")
	collision_layer = WoodPiece.L_TOOL
	collision_mask = WoodPiece.L_WORLD | WoodPiece.L_WOOD | WoodPiece.L_VEHICLE | WoodPiece.L_TOOL | WoodPiece.L_LIMIT | WoodPiece.L_STONE
	mass = 4.0
	angular_damp = 2.0
	_model = Props.make(id)
	add_child(_model)
	if DB.tools[id]["type"] == "axe":
		add_child(Props.box_shape(Vector3(0, 0.3, 0), Vector3(0.1, 1.0, 0.1)))
		add_child(Props.box_shape(Vector3(0, 0.66, -0.06), Vector3(0.1, 0.22, 0.42)))
	else:
		add_child(Props.box_shape(Vector3(0, 0.04, -0.1), Vector3(0.24, 0.3, 1.0)))


## Misma interfaz de agarre que WoodPiece. El eje es el mango del hacha o la espada de la sierra.
func grab_axis() -> Vector3:
	return global_basis.y if DB.tools[id]["type"] == "axe" else -global_basis.z


func grab_length() -> float:
	return 1.0


func grab_radius() -> float:
	return 0.12


func axis_t(p: Vector3) -> float:
	return clampf((p - global_position).dot(grab_axis()) + 0.5, 0.0, 1.0)


func axis_point(t: float) -> Vector3:
	return global_position + grab_axis() * (t - 0.5)


func set_highlight(m: Material) -> void:
	for x in Props.meshes(_model):
		x.material_overlay = m


func touch() -> void:
	pass


func interact_info() -> Dictionary:
	return {"icon": DB.tools[id]["icon"], "text": DB.tools[id]["name"], "tint": Color(DB.tools[id]["color"])}


func interact_range() -> float:
	return 2.3


func interact() -> void:
	if held:
		Game.player.hands.release()
	if Game.player.take_tool(id):
		queue_free()


func _physics_process(_dt: float) -> void:
	if global_position.y < -4.0:
		global_position = GeoMap.ground(global_position) + Vector3.UP
