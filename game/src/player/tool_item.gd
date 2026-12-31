class_name ToolItem
extends RigidBody3D
## Herramienta como objeto físico del mundo (§6.1).

var id := "hacha_vieja"
var held := false


static func create(tool_id: String) -> ToolItem:
	var t := ToolItem.new()
	t.id = tool_id
	return t


func _ready() -> void:
	add_to_group("tool_item")
	add_to_group("interact")
	collision_layer = WoodPiece.L_TOOL
	collision_mask = WoodPiece.L_WORLD | WoodPiece.L_WOOD | WoodPiece.L_VEHICLE | WoodPiece.L_TOOL
	mass = 4.0
	angular_damp = 2.0
	add_child(Props.make(id))
	if DB.tools[id]["type"] == "axe":
		add_child(Props.box_shape(Vector3(0, 0.3, 0), Vector3(0.1, 1.0, 0.1)))
		add_child(Props.box_shape(Vector3(0, 0.66, -0.06), Vector3(0.1, 0.22, 0.42)))
	else:
		add_child(Props.box_shape(Vector3(0, 0.04, -0.1), Vector3(0.24, 0.3, 1.0)))


func interact_info() -> Dictionary:
	return {"icon": DB.tools[id]["icon"], "text": DB.tools[id]["name"], "tint": Color(DB.tools[id]["color"])}


func interact_range() -> float:
	return 2.3


func interact() -> void:
	if Game.player.take_tool(id):
		queue_free()


func _physics_process(_dt: float) -> void:
	if global_position.y < -4.0:
		global_position = GeoMap.ground(global_position) + Vector3.UP
