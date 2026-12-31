class_name Shop
extends Node3D
## Tienda física: herramientas, vehículos y planos. Lo comprado aparece en el mundo.

var _clerk: Character
var _drop_x := 0.6                 ## alterna a los lados para no apilar las compras
var spawn_pads: Array[Transform3D] = []
var trailer_pads: Array[Transform3D] = []


func _ready() -> void:
	add_to_group("interact")
	add_to_group("shop")
	var b := Props.static_prop("tienda", [[Vector3(0, .08, 0), Vector3(8.6, .16, 5.6)], [Vector3(0, 1.7, 2.5), Vector3(8, 3.4, .3)], [Vector3(-4, 1.7, .6), Vector3(.3, 3.4, 3.8)],
		[Vector3(4, 1.7, .6), Vector3(.3, 3.4, 3.8)], [Vector3(0, .62, -.55), Vector3(6.4, 1.08, .95)], [Vector3(0, 3.45, 0), Vector3(8.7, .4, 5.9)]])
	add_child(b)
	_clerk = Character.create("ranger")
	_clerk.position = Vector3(0, 0.16, 0.8)
	add_child(_clerk)
	_clerk.play("idle")
	var s := Props.sprite("tienda", Color("5a3d28"), 0.8)
	s.billboard = BaseMaterial3D.BILLBOARD_DISABLED
	s.position = Vector3(0, 4.05, -2.88)
	s.rotation.y = PI
	add_child(s)


func interact_info() -> Dictionary:
	return {"icon": "tienda", "text": "Tienda"}


func interact_range() -> float:
	return 3.2


func interact_pos() -> Vector3:
	return to_global(Vector3(0, 0, -2.2))


func interact() -> void:
	Sfx.at("murmullo", _clerk.global_position + Vector3(0, 1.5, 0), 2.0)
	_clerk.anim.play("wave")
	_clerk.anim.queue("idle")
	Game.hud.open_shop(self)


func buy_tool(id: String) -> bool:
	if not Game.spend(DB.tools[id]["price"]):
		return false
	var p: Player = Game.player
	var tool_name: String = DB.tools[id]["name"]
	if "" in p.tools:
		p.take_tool(id)
		Game.notify("%s: lista en tu mano" % tool_name, DB.tools[id]["icon"])
	else:
		# sin hueco: en el suelo, bien separada del mostrador y ya seleccionada
		var t := ToolItem.create(id)
		Game.world.add_child(t)
		var at := GeoMap.ground(to_global(Vector3(_drop_x, 0, -5.2)))
		_drop_x = -_drop_x if _drop_x > 0.0 else -_drop_x + 0.9 if _drop_x > -2.5 else 0.6
		t.global_transform = Transform3D(global_basis * Basis(Vector3.UP, PI * 0.5) * Basis(Vector3.RIGHT, PI * 0.5), at + Vector3(0, 0.35, 0))
		p.hands.select(t)
		Game.notify("%s: no te cabe, la tienes en el suelo frente a la tienda" % tool_name, DB.tools[id]["icon"], Color("ffd27a"))
	_bought()
	return true


func buy_vehicle(id: String) -> bool:
	var tr := DB.trailers.has(id)
	var pads := trailer_pads if tr else spawn_pads
	var spot := _free_pad(pads)
	if spot < 0:
		Game.notify("No queda sitio: retira algún remolque" if tr else "El aparcamiento está lleno: retira algún vehículo", "camion", Color("ffd27a"))
		Sfx.ui("error")
		return false
	if not Game.spend(DB.item(id)["price"]):
		return false
	var v := Vehicle.create(id)
	Game.world.add_child(v)
	v.global_transform = pads[spot].translated(Vector3(0, 0.35, 0))
	Game.add_stat("trailers" if tr else "vehicles", 1)
	_bought()
	return true


func buy_pack(id: String) -> bool:
	if Game.packs.has(id) or not Game.spend(DB.packs[id]["price"]):
		return false
	Game.packs[id] = true
	Game.progress_changed.emit()
	_bought()
	return true


func _free_pad(pads: Array[Transform3D]) -> int:
	for i in pads.size():
		var ok := true
		for v: Node3D in get_tree().get_nodes_in_group("vehicle"):
			if v.global_position.distance_to(pads[i].origin) < 4.5:
				ok = false
		if ok:
			return i
	return -1


func _bought() -> void:
	Game.add_stat("purchases", 1)
	Sfx.ui("monedas", 0.0)
	Sfx.ui("ok", -6.0)
	Save.request()
