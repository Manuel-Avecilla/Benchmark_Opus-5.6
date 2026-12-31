class_name SalePoint
extends Node3D
## Punto de venta: compra toda la madera depositada en la báscula, también la que va en un vehículo.

const PAD := Vector3(11, 5, 9)
var _label: Label3D
var _icon: Sprite3D
var _clerk: Character
var _t := 0.0
var _count := 0
var _total := 0


func _ready() -> void:
	add_to_group("interact")
	add_to_group("sale_point")
	var booth := Props.static_prop("puesto_venta", [[Vector3(0, .08, 0), Vector3(3.6, .16, 3.2)], [Vector3(0, .75, -1.2), Vector3(3, 1.4, .7)], [Vector3(0, 1.5, 1.3), Vector3(3.2, 3, .2)],
		[Vector3(-1.55, 1.5, .4), Vector3(.2, 3, 1.8)], [Vector3(1.55, 1.5, .4), Vector3(.2, 3, 1.8)]])
	booth.position = Vector3(0, 0, 6.6)
	add_child(booth)
	_clerk = Character.create("rogue")
	_clerk.position = Vector3(0, 0.16, 6.4)
	add_child(_clerk)
	_clerk.play("idle_b")
	var sign_i := Props.sprite("vender", Color("5a3d28"), 0.75)
	sign_i.billboard = BaseMaterial3D.BILLBOARD_DISABLED
	sign_i.position = Vector3(0, 3.62, 4.84)
	sign_i.rotation.y = PI
	add_child(sign_i)
	# losa de la báscula
	var slab := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = Vector3(PAD.x, 0.10, PAD.z)
	slab.mesh = bm
	var sm := ShaderMaterial.new()
	sm.shader = load("res://src/economy/pad.gdshader")
	slab.material_override = sm
	slab.position.y = 0.03
	add_child(slab)
	var sb := StaticBody3D.new()
	sb.add_child(Props.box_shape(Vector3(0, 0.03, 0), bm.size))
	add_child(sb)
	_label = Props.label("", 72, Color("ffe08a"))
	_label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	_label.position = Vector3(0, 3.4, 0)
	add_child(_label)
	_icon = Props.sprite("monedas", Color("ffd24a"), 0.8)
	_icon.position = Vector3(0, 4.1, 0)
	add_child(_icon)


func pieces_on_pad() -> Array[WoodPiece]:
	var out: Array[WoodPiece] = []
	for p in Game.wood.pieces:
		if p.held or p.carrier:
			continue
		var l := to_local(p.global_position)
		if absf(l.x) < PAD.x * 0.5 + 0.3 and absf(l.z) < PAD.z * 0.5 + 0.3 and l.y < PAD.y and l.y > -1.0:
			out.append(p)
	# un convoy cuenta entero aunque solo quepa una parte en la báscula
	for v: Vehicle in get_tree().get_nodes_in_group("vehicle"):
		var pair: Vehicle = v.trailer if not v is Trailer else (v as Trailer).tug
		if pair == null or not (_on_pad(v) or _on_pad(pair)):
			continue
		for p in v.cargo():
			if not p.held and not p in out:
				out.append(p)
	return out


func _on_pad(v: Vehicle) -> bool:
	var l := to_local(v.global_position)
	return absf(l.x) < PAD.x * 0.5 + 0.5 and absf(l.z) < PAD.z * 0.5 + 0.5


func _process(dt: float) -> void:
	_t -= dt
	if _t > 0.0:
		return
	_t = 0.4
	var ps := pieces_on_pad()
	_count = ps.size()
	_total = 0
	for p in ps:
		_total += p.data.value()
	_label.text = Game.fmt(_total) if _count > 0 else ""
	_icon.visible = _count > 0


func interact_info() -> Dictionary:
	return {"icon": "vender", "text": "Vender", "price": _total, "gain": true, "enabled": _count > 0} if _count > 0 else {}


func interact_range() -> float:
	return 8.0


func interact_pos() -> Vector3:
	return global_position


func interact() -> void:
	sell()


func sell() -> int:
	var ps := pieces_on_pad()
	if ps.is_empty():
		return 0
	var total := 0
	for p in ps:
		total += p.data.value()
		Game.add_stat("sold_volume", p.data.volume())
		Game.add_stat("sold_" + p.data.kind, 1)
		Game.add_stat("vol_" + p.data.species, p.data.volume())
		var g := MeshInstance3D.new()
		g.mesh = p._mesh.mesh
		get_parent().add_child(g)
		g.global_transform = p.global_transform
		var tw := g.create_tween().set_parallel()
		tw.tween_property(g, "global_position", global_position + Vector3(0, 2.6, 5.0), 0.45).set_delay(randf() * 0.25).set_ease(Tween.EASE_IN).set_trans(Tween.TRANS_QUAD)
		tw.tween_property(g, "scale", Vector3.ONE * 0.02, 0.45).set_delay(randf() * 0.25)
		tw.chain().tween_callback(g.queue_free)
		Game.wood.remove(p)
	Game.add_stat("sales", 1)
	Game.stats["best_sale"] = maxf(Game.stat("best_sale"), total)
	Game.add_money(total)
	Sfx.at("caja", global_position, 0.0)
	Sfx.at("monedas", global_position, -2.0)
	Sfx.at("murmullo", global_position + Vector3(0, 1.5, 6), 2.0)
	FX.spawn(get_parent(), FX.coins(clampi(6 + total / 25, 8, 40)), global_position + Vector3(0, 1.4, 4.6))
	_clerk.anim.play("cheer")
	_clerk.anim.queue("idle_b")
	_count = 0
	_t = 0.0
	Save.request()
	return total
