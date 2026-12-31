class_name ZoneGate
extends Node3D
## Barrera de paso. Pagar el acceso abre todas las puertas de la zona; el puente se paga aparte.

var id := ""
var def: Dictionary
var opened := false
var _arm: Node3D
var _block: StaticBody3D
var _info: Node3D


func _ready() -> void:
	add_to_group("interact")
	add_to_group("gate")
	def = DB.gates[id]
	var b := Props.static_prop("barrera", [[Vector3(-3.6, .9, 0), Vector3(.6, 1.8, .6)], [Vector3(3.6, .9, 0), Vector3(.6, 1.8, .6)]])
	add_child(b)
	_arm = b.find_child("arm", true, false)
	_block = StaticBody3D.new()
	_block.collision_layer = WoodPiece.L_LIMIT
	_block.add_child(Props.box_shape(Vector3(0, 30, 0), Vector3(14, 80, 1.0)))      # tan alta como los demás límites
	add_child(_block)
	_info = Node3D.new()
	_info.position = Vector3(0, 3.1, 0)
	add_child(_info)
	var ic := Props.sprite("candado", Color("ffd27a"), 0.9)
	_info.add_child(ic)
	var l := Props.label("%s\n%s" % [title(), Game.fmt(price())], 60)
	l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	l.position.y = -0.95
	_info.add_child(l)
	refresh(false)


func title() -> String:
	return def.get("name", DB.zones[def["zone"]]["name"])


func price() -> int:
	return def.get("price", DB.zones[def["zone"]]["price"])


func is_bridge() -> bool:
	return def.has("price")


func refresh(animate := true) -> void:
	var open: bool = Game.gates.has(id) if is_bridge() else Game.zones.has(def["zone"])
	if open == opened:
		return
	opened = open
	_info.visible = not open
	_block.process_mode = Node.PROCESS_MODE_DISABLED if open else Node.PROCESS_MODE_INHERIT
	for c: CollisionShape3D in _block.get_children():
		c.set_deferred("disabled", open)
	if animate:
		create_tween().tween_property(_arm, "rotation:z", 1.35 if open else 0.0, 1.2).set_trans(Tween.TRANS_BOUNCE).set_ease(Tween.EASE_OUT)
	else:
		_arm.rotation.z = 1.35 if open else 0.0


## [[icono, texto, cumplido], ...]
func requirements() -> Array:
	var out := []
	if def["needs"] != "":
		out.append(["bosque", DB.zones[def["needs"]]["name"], Game.zones.has(def["needs"])])
	if not is_bridge():
		var z: Dictionary = DB.zones[def["zone"]]
		out.append(["tronco", "%.0f / %.0f m³" % [minf(Game.stat("sold_volume"), z["volume"]), z["volume"]], Game.stat("sold_volume") >= z["volume"]])
		out.append(["hacha", "Ø %d cm" % roundi(z["cap"] * 100), Game.best_cap() >= z["cap"]])
	out.append(["monedas", Game.fmt(price()), Game.money >= price()])
	return out


func interact_info() -> Dictionary:
	return {} if opened else {"icon": "candado", "text": title(), "price": price()}


func interact_range() -> float:
	return 5.0


func interact() -> void:
	Game.hud.open_gate(self)


func unlock() -> bool:
	for r: Array in requirements():
		if not r[2]:
			Sfx.ui("error")
			return false
	if not Game.spend(price()):
		return false
	if is_bridge():
		Game.gates[id] = true
	else:
		Game.zones[def["zone"]] = true
	for g: ZoneGate in get_tree().get_nodes_in_group("gate"):
		g.refresh()
	Game.progress_changed.emit()
	Sfx.ui("desbloqueo", 0.0)
	Game.notify("¡Acceso abierto: %s!" % title(), "abierto", Color("a8f0a0"))
	Save.request()
	return true
