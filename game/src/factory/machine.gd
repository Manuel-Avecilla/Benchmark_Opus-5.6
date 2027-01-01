class_name Machine
extends Buildable
## Máquina con entrada y salida físicas. Procesa sola lo que se le introduce, a ritmo fijo (m³/s),
## y solo mientras el jugador está en la zona (no hay producción fuera de pantalla).
## Lo que no sabe trabajar la atraviesa sin cambios: una pieza suelta no para la línea.

const MAX_PLANKS := 10
const PASS_TIME := 0.5              ## s que tarda en cruzar lo que no se trabaja
var queue: Array[WoodData] = []
var current: WoodData = null
var progress := 0.0                 ## m³ procesados de la pieza actual
var pending: Array[WoodData] = []
var bulk := {}                      ## prensa: especie -> [volumen, volumen·calidad]
var _in: Area3D
var _spin: Node3D
var _piston: Node3D
var _sound: AudioStreamPlayer3D
var _info: Label3D
var _scan := 0.0
var _wait := 0.0
var _t := 0.0


func _ready() -> void:
	super()
	add_to_group("machine")
	_spin = model.find_child("spin", true, false)
	_piston = model.find_child("piston", true, false)
	var half := size_of(id).y * DB.CELL * 0.5
	_in = Area3D.new()
	_in.collision_layer = 0
	_in.collision_mask = WoodPiece.L_WOOD
	_in.monitorable = false
	_in.add_child(Props.box_shape(Vector3(0, 1.25, half - 0.15), Vector3(1.75, 1.7, 1.3)))
	if id == "trituradora":
		_in.add_child(Props.box_shape(Vector3(0, 2.7, 0.1), Vector3(1.7, 1.1, 1.6)))
	add_child(_in)
	_info = Props.label("", 56)
	_info.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	_info.visibility_range_end = 26.0
	_info.position = Vector3(0, 3.4 if id != "almacen" else 4.9, 0)
	add_child(_info)
	_scan = randf() * 0.3


## Por qué sale tal como entró ("" si la trabaja).
func passes(d: WoodData) -> String:
	if not (d.kind in def["accept"]):
		return "%s no trabaja %s: sale tal cual" % [def["name"], {"log": "troncos", "branch": "ramas", "plank": "tablones", "refined": "madera refinada", "chips": "astillas", "briquette": "briquetas"}[d.kind]]
	if d.max_diameter() > float(def["max_d"]):
		return "Demasiado grueso para %s (máx. %d cm): sale tal cual" % [def["name"], roundi(def["max_d"] * 100)]
	if not d.branches.is_empty() and id != "trituradora":
		return "Con ramas sale tal cual: córtalas antes"
	return ""


## Introduce una pieza: desaparece por la boca y pasa a la cola como datos.
func feed(p: WoodPiece) -> bool:
	queue.append(p.data)
	var g := MeshInstance3D.new()
	g.mesh = p._mesh.mesh
	parcel.add_child(g)
	g.global_transform = p.global_transform
	var mid := to_global(Vector3(0, 1.1, 0))
	var tw := g.create_tween()
	tw.tween_property(g, "global_position", mid + (g.global_position - mid).limit_length(0.2), 0.5).set_ease(Tween.EASE_IN)
	tw.parallel().tween_property(g, "scale", Vector3(0.6, 0.15, 0.6), 0.5).set_ease(Tween.EASE_IN)
	tw.tween_callback(g.queue_free)
	Game.wood.remove(p)
	return true


func try_receive(p: WoodPiece, from: Vector2i, _lv: int) -> bool:
	if from != cell - fwd():
		return false
	return feed(p)


func _physics_process(dt: float) -> void:
	if not parcel.is_live():
		if _sound:
			_sound.stop()
		return
	_scan -= dt
	if _scan <= 0.0:
		_scan = 0.3
		_scan_input()
		_refresh_info()
	_run(dt)
	if not pending.is_empty():
		_wait -= dt
		if _wait <= 0.0:
			_wait = 0.35
			if _emit(pending[0], fwd()):
				pending.pop_front()


func _scan_input() -> void:
	for b in _in.get_overlapping_bodies():
		var p := b as WoodPiece
		if p == null or p.carrier or p.is_queued_for_deletion() or p.linear_velocity.length() > 5.0:
			continue
		if p.held:
			Game.player.hands.release()
			var no := passes(p.data)
			if no != "":
				Game.notify(no, DB.kinds[p.data.kind]["icon"], Color("ffd27a"))
		feed(p)
		Sfx.at("golpe", global_position)


func _run(dt: float) -> void:
	if current == null and not queue.is_empty() and pending.size() < MAX_PLANKS + 2:
		current = queue.pop_front()
		progress = 0.0
	if current and passes(current) != "":
		progress += dt
		if progress >= PASS_TIME:
			pending.append(current)
			current = null
		return
	var on := current != null
	if on:
		_t += dt
		progress += float(def["rate"]) * dt
		if _spin:
			_spin.rotate_x(-dt * 14.0)
		if _piston:
			_piston.position.y = 1.95 - 0.42 * absf(sin(_t * 2.6))
		if progress >= maxf(current.volume(), float(def["rate"]) * 0.8):
			_finish(current)
			current = null
	if on and _sound == null:
		_sound = Sfx.loop("maquina", self, -9.0)
	elif _sound and _sound.playing != on:
		_sound.playing = on


func _finish(d: WoodData) -> void:
	var v := d.volume() * float(def["yield"])
	Game.add_stat("processed", d.volume())
	match id:
		"cortadora", "cortadora_xl":
			pending.append_array(planks_from(d, float(def["yield"])))
		"refinadora":
			var k := sqrt(float(def["yield"]))
			pending.append(WoodData.make_board("refined", d.species, d.length, d.w * k, d.h * k, d.quality))
		"trituradora":
			var n := maxi(1, ceili(v / 0.12))
			for i in n:
				pending.append(WoodData.make_bulk("chips", d.species, v / n, d.quality))
		"prensa":
			var b: Array = bulk.get(d.species, [0.0, 0.0])
			b[0] += v
			b[1] += v * d.quality
			while b[0] >= 0.03 - 1e-6:
				var q: float = b[1] / b[0]
				var take := minf(b[0], 0.06) if b[0] < 0.09 else 0.05
				pending.append(WoodData.make_bulk("briquette", d.species, take, q))
				b[0] -= take
				b[1] -= take * q
			bulk[d.species] = b


## Reparte el volumen aprovechable del tronco en tablones de su misma longitud.
static func planks_from(d: WoodData, yield_: float) -> Array[WoodData]:
	var v := d.own_volume() * yield_
	var n := clampi(roundi(v / (d.length * 0.016)), 1, MAX_PLANKS)
	var a := v / (n * d.length)
	var h := sqrt(a / 3.4)
	var out: Array[WoodData] = []
	for i in n:
		out.append(WoodData.make_board("plank", d.species, d.length, h * 3.4, h, d.quality))
	return out


## Saca una pieza por el lado `dir`: a la cinta contigua o al suelo como cuerpo físico.
func _emit(d: WoodData, dir: Vector2i) -> bool:
	var s := size_of(id)
	var c := cell + fwd() * s.y if dir == fwd() else cell + dir
	var next := parcel.receiver_at(c, level)
	var reach := s.y * DB.CELL * 0.5 if dir == fwd() else DB.CELL * 0.5
	var d3 := Vector3(dir.x, 0, dir.y)
	var hh := d.max_diameter() * 0.5 if d.is_round() else d.h * 0.5
	var out := global_position + d3 * reach + Vector3(0, DB.BELT_Y + hh + 0.06, 0)
	var b := Basis(d3.cross(Vector3.UP), d3, Vector3.UP) if d.kind != "chips" else Basis.IDENTITY
	if next:
		if next is Conveyor and not next.has_entry(c - dir, level):
			return false          # evita crear la pieza si la cinta no tiene sitio o mira a otro lado
		var p: WoodPiece = Game.wood.spawn(d, Transform3D(b, out - d3 * 0.3))
		if next.try_receive(p, c - dir, level):
			return true
		Game.wood.remove(p)
		return false
	if not parcel.has_ground(c, level) or parcel.crowded(out + d3 * (d.length * 0.5 + 0.3)):
		return false
	var p: WoodPiece = Game.wood.spawn(d, Transform3D(b, out + d3 * (minf(d.length * 0.5, 3.0) + 0.05)))
	p.linear_velocity = d3 * 1.2
	return true


func _refresh_info() -> void:
	var n := queue.size() + (1 if current else 0)
	_info.text = ("%d" % n) if n > 0 else ""


func contents() -> Array[WoodData]:
	var out: Array[WoodData] = queue.duplicate()
	if current:
		out.append(current)
	out.append_array(pending)
	for sp in bulk:
		if bulk[sp][0] > 0.001:
			out.append(WoodData.make_bulk("chips", sp, bulk[sp][0], bulk[sp][1] / bulk[sp][0]))
	return out


func save_state() -> Dictionary:
	return {"q": queue.map(func(d: WoodData) -> Dictionary: return d.to_dict()), "c": current.to_dict() if current else null, "t": progress,
		"o": pending.map(func(d: WoodData) -> Dictionary: return d.to_dict()), "b": bulk}


func load_state(d: Dictionary) -> void:
	for q in d.get("q", []):
		queue.append(WoodData.from_dict(q))
	for q in d.get("o", []):
		pending.append(WoodData.from_dict(q))
	if d.get("c") != null:
		current = WoodData.from_dict(d["c"])
	progress = d.get("t", 0.0)
	bulk = d.get("b", {})
