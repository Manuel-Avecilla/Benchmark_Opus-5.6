class_name Loader
extends Node
## Carga automática: levanta una pieza, la lleva sobre la caja del vehículo y la deja caer.
## Mientras vuela la guía este nodo, igual que una cinta: no choca, no se vende y no se pierde.
## Empieza por el centro y, cuando está ocupado, usa el hueco más bajo y más cercano a él.

const BOX_DIST := 8.0          ## del jugador al borde de la caja
const WOOD_DIST := 6.0         ## del jugador a la madera suelta
const HEAP := 0.25             ## cuánto puede asomar el eje de una pieza sobre el borde
const DROP := 0.22             ## caída libre final
const CRANE_MAX := 1400.0      ## kg con un camión grúa cerca

var player: Player
var why := ""                  ## por qué no se puede cargar, para explicarlo al pulsar
var _flights: Array[Dictionary] = []


## Cajas al alcance, de la más cercana a la más lejana.
func boxes() -> Array[Vehicle]:
	var out: Array[Vehicle] = []
	for v: Vehicle in get_tree().get_nodes_in_group("vehicle"):
		if v.driver == null and v.global_basis.y.y > 0.8 and _box_dist(v) < BOX_DIST:
			out.append(v)
	out.sort_custom(func(a: Vehicle, b: Vehicle) -> bool: return _box_dist(a) < _box_dist(b))
	return out


func _box_dist(v: Vehicle) -> float:
	var b: Array = v.def["inner"]
	var l := v.to_local(player.global_position)
	return Vector2(maxf(0.0, absf(l.x) - b[0]), maxf(0.0, absf(l.z - (b[1] + b[2]) * 0.5) - (b[2] - b[1]) * 0.5)).length()


## Pieza que se cargaría ahora: la que se lleva, la señalada o la suelta más cercana que quepa.
func candidate(bs: Array[Vehicle]) -> WoodPiece:
	why = ""
	if bs.is_empty():
		return null
	var h := player.hands
	if h.held:
		return h.held as WoodPiece
	for o: Variant in [h.selected if is_instance_valid(h.selected) else null, h.target if is_instance_valid(h.target) else null]:
		if o is WoodPiece and h.in_reach(o) and _loose(o):
			return o
	var best: WoodPiece = null
	var bd := WOOD_DIST
	var first_why := ""
	for p in Game.wood.pieces:
		if p.global_position.distance_to(player.global_position) > WOOD_DIST + p.data.length or not _loose(p):
			continue
		var d: float = p.axis_point(p.axis_t(player.global_position)).distance_to(player.global_position)
		if d >= bd:
			continue
		var no := refusal(p, bs)
		if no != "":
			first_why = no
			continue
		bd = d
		best = p
	if best == null:
		why = first_why
	return best


func _loose(p: WoodPiece) -> bool:
	if p.carrier != null or p.is_queued_for_deletion():
		return false
	for v: Vehicle in get_tree().get_nodes_in_group("vehicle"):
		if v.carries(p.global_position):
			return false
	return true


## Motivo por el que una pieza no puede cargarse sola en ninguna de las cajas ("" si puede).
func refusal(p: WoodPiece, bs: Array[Vehicle]) -> String:
	if p.mass > (CRANE_MAX if player.hands._crane_near() else DB.load_max):
		return "Pesa %d kg: trocéalo o acerca una grúa" % roundi(p.mass)
	for b in p.data.branches:
		if float(b["len"]) * sin(float(b["pitch"])) > 0.5:
			return "Córtale antes las ramas"
	var room := 0.0
	for v in bs:
		room = maxf(room, _length(v))
	if _extent(p).z * 2.0 > room:
		return "Mide %.1f m y en la caja caben %.1f m: trocéalo" % [p.data.length, floorf(room * 10.0) / 10.0]
	return ""


func _length(v: Vehicle) -> float:
	return float(v.def["inner"][2]) - float(v.def["inner"][1]) - 0.04


## Semimedidas de la pieza ya colocada en la caja: ancho, alto y largo.
func _extent(p: WoodPiece) -> Vector3:
	var d := p.data
	if d.kind == "chips":
		return Vector3(d.w * 0.4, d.h * 0.45, d.w * 0.4)
	if not d.is_round():
		return Vector3(d.w * 0.5, d.h * 0.5, d.length * 0.5)
	var r := d.max_diameter() * 0.5
	return Vector3(r, r, d.length * 0.5)


## Carga la siguiente pieza. Devuelve false, y avisa del motivo, si no hay nada que cargar.
func load_next() -> bool:
	var bs := boxes()
	var p := candidate(bs)
	if p != null:
		why = refusal(p, bs)
	if p == null or why != "":
		_refuse(why if why != "" else "No hay madera cerca para cargar")
		return false
	var e := _extent(p)
	for v in bs:
		if e.z * 2.0 > _length(v):
			continue
		var spot := _spot(v, e)
		if spot.is_finite():
			_launch(p, v, spot, e)
			return true
	_refuse("La caja está llena")
	return false


func _refuse(text: String) -> void:
	Game.notify(text, "camion", Color("ffd27a"))
	Sfx.ui("error", -6.0)


## Hueco donde caería: x y z en coordenadas del vehículo, y la altura de lo que hay debajo.
func _spot(v: Vehicle, e: Vector3) -> Vector3:
	var b: Array = v.def["inner"]
	var mid: float = (b[1] + b[2]) * 0.5
	var best := Vector3.INF
	var bs := INF
	for x: float in _slots(b[0] - e.x - 0.02, e.x * 2.0 + 0.03):
		for z: float in _rows(_length(v), e.z * 2.0 + 0.04):
			var top := _top(v, x, mid + z, e)
			# una pieza que ya va hacia ese hueco también ocupa sitio
			for f in _flights:
				if f["v"] == v and absf(f["spot"].x - x) < f["e"].x + e.x and absf(f["spot"].z - mid - z) < f["e"].z + e.z:
					top = maxf(top, f["spot"].y + f["e"].y * 2.0)
			var score := top + absf(x) * 0.04 + absf(z) * 0.02
			if top + e.y < b[3] + HEAP and score < bs:
				bs = score
				best = Vector3(x, top, mid + z)
	return best


## Filas a lo largo de la caja, empezando por las centrales: si caben dos piezas seguidas, amontonarlas
## en medio desperdiciaría los extremos.
func _rows(room: float, len_: float) -> Array[float]:
	var n := maxi(1, floori(room / len_))
	var out: Array[float] = []
	for i in n:
		out.append((i - (n - 1) * 0.5) * room / n)
	out.sort_custom(func(a: float, b: float) -> bool: return absf(a) < absf(b))
	return out


## Posiciones desde el centro hacia los lados, sin pasar de `limit`.
func _slots(limit: float, step: float) -> Array[float]:
	var out: Array[float] = [0.0]
	var k := step
	while k < limit:
		out.append_array([k, -k])
		k += step
	if limit > 0.08:
		out.append_array([limit, -limit])
	return out


## Altura, en coordenadas del vehículo, de lo más alto bajo la huella de la pieza.
func _top(v: Vehicle, x: float, z: float, e: Vector3) -> float:
	var b: Array = v.def["inner"]
	var space := v.get_world_3d().direct_space_state
	var top: float = b[4]
	for i: float in [-0.95, -0.5, 0.0, 0.5, 0.95]:
		for j: float in [-0.8, 0.0, 0.8]:
			var at := Vector3(x + e.x * j, b[3] + 1.6, z + e.z * i)
			var q := PhysicsRayQueryParameters3D.create(v.global_transform * at, v.global_transform * Vector3(at.x, b[4] - 0.2, at.z), WoodPiece.L_VEHICLE | WoodPiece.L_WOOD)
			var h := space.intersect_ray(q)
			if h:
				top = maxf(top, v.to_local(h["position"]).y)
	return top


func _launch(p: WoodPiece, v: Vehicle, spot: Vector3, e: Vector3) -> void:
	var h := player.hands
	h.set_working(false)
	if h.held == p:
		h.release()
	h.select(null)
	h.forget(p)
	Game.wood.wake_near(p.global_position, p.data.length * 0.5 + 0.8)
	p.attach_to(self)
	p.touch()
	var dist := p.global_position.distance_to(v.global_transform * spot)
	_flights.append({"p": p, "v": v, "spot": spot, "e": e, "from": p.global_transform, "t": 0.0, "dur": clampf(0.42 + dist * 0.045, 0.5, 0.95)})
	Game.add_stat("autoloads", 1)
	Sfx.at("coger", p.global_position, -4.0)
	Game.buzz(12)


func _physics_process(dt: float) -> void:
	for i in range(_flights.size() - 1, -1, -1):
		var f := _flights[i]
		if not is_instance_valid(f["p"]) or f["p"].is_queued_for_deletion():
			_flights.remove_at(i)
			continue
		if not is_instance_valid(f["v"]):
			release_piece(f["p"])
			continue
		f["t"] += dt / f["dur"]
		_fly(f)


func _fly(f: Dictionary) -> void:
	var p: WoodPiece = f["p"]
	var v: Vehicle = f["v"]
	var e: Vector3 = f["e"]
	var spot: Vector3 = f["spot"]
	var from: Transform3D = f["from"]
	var t: float = minf(f["t"], 1.0)
	if t >= 0.8:
		# lo que haya caído entretanto cambia la altura del hueco
		spot.y = maxf(spot.y, _top(v, spot.x, spot.z, e))
	var goal := v.global_transform * (spot + Vector3(0, e.y + DROP, 0))
	var rim := (v.global_transform * Vector3(0, v.def["inner"][3], 0)).y + e.y + 0.2
	var peak := maxf(maxf(from.origin.y + 0.3, rim), goal.y)
	var go := smoothstep(0.22, 0.82, t)
	var y := lerpf(from.origin.y, peak, smoothstep(0.0, 0.42, t))
	y = lerpf(y, goal.y, smoothstep(0.74, 1.0, t))
	var o := from.origin.lerp(goal, go)
	p.global_transform = Transform3D(Basis(from.basis.get_rotation_quaternion().slerp(_rest(p, v, from).get_rotation_quaternion(), smoothstep(0.1, 0.75, t))), Vector3(o.x, y, o.z))
	if t >= 1.0:
		_flights.erase(f)
		p.detach(v.linear_velocity + Vector3(0, -0.8, 0))


## Postura final: a lo largo de la caja, por el lado que menos obligue a girar; las tablas, de plano.
func _rest(p: WoodPiece, v: Vehicle, from: Transform3D) -> Basis:
	var b := v.global_basis.orthonormalized()
	if p.data.kind == "chips":
		return b
	var y := b.z if from.basis.y.dot(b.z) >= 0.0 else -b.z
	return Basis(y.cross(b.y), y, b.y)


## La reclama otro (las manos, por ejemplo): vuelve a la física donde esté.
func release_piece(p: WoodPiece) -> void:
	for i in _flights.size():
		if _flights[i]["p"] == p:
			_flights.remove_at(i)
			break
	p.detach()


## Una partida guardada en pleno vuelo recupera la pieza en el suelo, no en el aire.
func saved_transform(p: WoodPiece) -> Transform3D:
	for f in _flights:
		if f["p"] == p:
			return f["from"]
	return p.global_transform
