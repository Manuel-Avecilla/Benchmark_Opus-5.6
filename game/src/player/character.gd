class_name Character
extends Node3D
## Muñeco blando y sin cara. No usa clips: cada postura se calcula aquí a partir de lo que hace.
##
## Las piernas dan pasos según la velocidad; tronco y cabeza siguen al cuerpo con muelles, y los
## brazos son péndulos simulados en el mundo: cuelgan, se balancean al andar y salen despedidos al
## girar o caer. Cuando una mano tiene algo que hacer se le da un destino y el resto del brazo cede.
## Todos los huesos de muneco.glb son raíces: su postura se da en coordenadas del cuerpo.

signal stepped                      ## un pie acaba de tocar el suelo

const L_UP := 0.28                  ## hombro-codo
const L_LOW := 0.33                 ## codo-puño
const STRETCH := 1.55               ## cuánto se puede estirar un brazo para alcanzar algo
const THIGH := 0.23
const SHIN := 0.17
const GRAV := 15.0
const REST := {                     ## dirección de cada hueso en reposo (ver muneco.py)
	"arm": Vector3(0.642, -0.767, 0.0), "hand": Vector3(0.63, -0.777, 0.0), "leg": Vector3(0.043, -0.999, 0.0), "foot": Vector3(0.03, -0.999, 0.0),
}

## Lo que escribe el dueño en cada tic
var vel := Vector3.ZERO
var on_floor := true
var work := ""                      ## "" · side (tajo lateral) · chop (de arriba abajo) · saw
var work_phase := 0.0               ## 0..1 dentro del ciclo del golpe
var work_hit := 0.55
var work_at := Vector3.ZERO         ## punto de corte, en el mundo
var work_r := 0.1                   ## radio de la madera en ese punto
var standing := false               ## la madera está de pie
var tool_kind := ""                 ## "" · axe · saw
var tool_len := 0.83                ## de la empuñadura a la cabeza del hacha
var hold: Array = []                ## puntos del mundo donde se apoyan las manos (izquierda, derecha)

var skeleton: Skeleton3D
var tool_slot: Node3D               ## ejes de la herramienta: +Y mango, -Z filo o espada
var back_slot: Node3D
var _vis: Node3D
var _hat: Node3D
var _bones := {}
var _phase := 0.0
var _gait := 0.0                    ## 0 quieto · 1 andando
var _air := 0.0
var _lean := Vector2.ZERO           ## x: hacia delante · y: hacia la derecha
var _lean_v := Vector2.ZERO
var _twist := 0.0                   ## retraso del tronco respecto a las caderas
var _twist_v := 0.0
var _nod := 0.0                     ## retraso extra de la cabeza
var _nod_v := 0.0
var _squash := 0.0
var _squash_v := 0.0
var _yaw := 0.0
var _last_vel := Vector3.ZERO
var _was_floor := true
var _fall := 0.0
var _arm := []                      ## por brazo: {e, w, ev, wv, k}
var _tool_xf := Transform3D(Basis.IDENTITY, Vector3(0.4, 0.6, -0.1))
var _act := ""
var _act_t := 0.0
var _gest := ""
var _gest_t := 0.0
var _t := randf() * 10.0


static func create(color: Color, hat := "") -> Character:
	var c := Character.new()
	c._vis = Node3D.new()
	c.add_child(c._vis)
	var m: Node3D = load("res://assets/models/propios/muneco.glb").instantiate()
	c._vis.add_child(m)
	c.skeleton = m.find_children("*", "Skeleton3D", true, false)[0]
	for i in c.skeleton.get_bone_count():
		c._bones[c.skeleton.get_bone_name(i)] = i
	var mat: StandardMaterial3D = Props.material().duplicate()
	mat.albedo_color = color
	Props.paint(m, mat)
	c._hat = Node3D.new()
	c._vis.add_child(c._hat)
	if hat != "":
		c._hat.add_child(Props.make(hat))
	c.tool_slot = Node3D.new()
	c.add_child(c.tool_slot)
	c.back_slot = Node3D.new()
	c._vis.add_child(c.back_slot)
	for i in 2:
		c._arm.append({"e": Vector3.INF, "w": Vector3.ZERO, "ev": Vector3.ZERO, "wv": Vector3.ZERO, "k": 0.0})
	return c


## Saludo ("wave", o "wave_l" con la izquierda) o salto de alegría ("cheer").
func gesture(g: String) -> void:
	_gest = g
	_gest_t = 0.0


## Impulso de estirarse (positivo) o aplastarse (negativo).
func bounce(v: float) -> void:
	_squash_v += v


func _physics_process(dt: float) -> void:
	if not is_visible_in_tree() or Game.camera == null or (Game.camera.cam.global_position.distance_squared_to(global_position) > 28.0 * 28.0):
		return
	_t += dt
	_act_t += dt
	_gest_t += dt
	var act := work if work != "" else ("hold" if not hold.is_empty() else tool_kind)
	if act != _act:
		_act = act
		_act_t = 0.0
	_springs(dt)
	_pose(dt)


## Muelle amortiguado; devuelve [posición, velocidad].
static func _spring(x: Variant, v: Variant, goal: Variant, w: float, z: float, dt: float) -> Array:
	v += ((goal - x) * w * w - v * 2.0 * z * w) * dt
	return [x + v * dt, v]


func _springs(dt: float) -> void:
	var inv := global_basis.orthonormalized().inverse()
	var lv := inv * vel
	var acc := inv * ((vel - _last_vel) / dt).limit_length(45.0)
	_last_vel = vel
	var sp := Vector2(lv.x, lv.z).length()
	_gait = move_toward(_gait, 1.0 if sp > 0.25 and on_floor else 0.0, dt * 7.0)
	_air = move_toward(_air, 0.0 if on_floor else 1.0, dt * (9.0 if on_floor else 7.0))
	# el giro del cuerpo deja atrás al tronco y a la cabeza
	var yaw := global_rotation.y
	var turn := clampf(wrapf(yaw - _yaw, -PI, PI), -0.6, 0.6)
	_yaw = yaw
	_twist = clampf(_twist - turn * 0.85, -1.1, 1.1)
	_nod = clampf(_nod - turn * 0.5, -0.9, 0.9)
	var goal := Vector2(-lv.z * 0.036 - acc.z * 0.009, lv.x * 0.03 + acc.x * 0.006 + turn / dt * sp * 0.006)
	var r := _spring(_lean, _lean_v, goal.limit_length(0.5), 11.0, 0.42, dt)
	_lean = r[0]
	_lean_v = r[1]
	r = _spring(_twist, _twist_v, 0.0, 13.0, 0.38, dt)
	_twist = r[0]
	_twist_v = r[1]
	r = _spring(_nod, _nod_v, 0.0, 10.0, 0.30, dt)
	_nod = r[0]
	_nod_v = r[1]
	if on_floor and not _was_floor:
		_squash_v -= clampf(-_fall * 0.42, 0.6, 4.2)
	_was_floor = on_floor
	_fall = vel.y
	r = _spring(_squash, _squash_v, clampf(absf(vel.y) * 0.014, 0.0, 0.12) if not on_floor else 0.0, 19.0, 0.34, dt)
	_squash = clampf(r[0], -0.32, 0.28)
	_squash_v = r[1]
	# zancada: más larga y más rápida cuanto más se corre
	var stride := lerpf(0.95, 1.75, clampf(sp / 5.6, 0.0, 1.0))
	var before := _phase
	_phase = fposmod(_phase + sp / stride * dt * clampf(_gait + 0.3, 0.0, 1.0), 1.0)
	if _gait > 0.5 and (floorf(before * 2.0 + 0.5) != floorf(_phase * 2.0 + 0.5)):
		stepped.emit()


func _pose(dt: float) -> void:
	var inv := global_basis.orthonormalized().inverse()
	var lv := inv * vel
	var sp := Vector2(lv.x, lv.z).length()
	var run := clampf(sp / 5.6, 0.0, 1.0)
	var dir := Vector3(lv.x, 0, lv.z).normalized() if sp > 0.1 else Vector3.FORWARD
	var w := TAU * _phase
	var breath := sin(_t * 2.1)
	var hop := 0.0
	if _gest == "cheer" and _gest_t < 1.5:
		hop = absf(sin(_gest_t * TAU)) * 0.26
	# golpe: 1 = hacha cargada atrás, 0 = clavada en la madera
	var load_ := _windup()
	var lean := _lean.x
	var twist := _twist
	var crouch := 0.0
	match work:
		"side":
			twist += load_ * 0.75 - 0.12
			lean += 0.10 * (1.0 - load_)
			crouch = 0.05
		"chop":
			lean += lerpf(0.52, -0.22, load_)
			crouch = lerpf(0.10, 0.0, load_)
		"saw":
			lean += 0.24
			crouch = 0.07
	if not hold.is_empty():
		lean -= 0.10
	# --- caderas, tronco y cabeza
	var bob := absf(cos(w)) * lerpf(0.03, 0.075, run) * _gait
	var sway := sin(w) * _gait
	var hips := Transform3D(Basis.from_euler(Vector3(-lean * 0.35, sin(w) * 0.16 * _gait, -_lean.y * 0.4 + sway * 0.075)),
		Vector3(sway * 0.035, 0.52 - crouch - 0.025 * _gait + bob + hop + breath * 0.004, -lean * 0.03))
	var chest := hips * Transform3D(Basis.from_euler(Vector3(-lean * 0.65, twist - sin(w) * 0.30 * _gait, -_lean.y * 0.6 - sway * 0.13 + sin(_t * 0.9) * 0.012)), Vector3(0, 0.22, 0))
	var head := chest * Transform3D(Basis.from_euler(Vector3(lean * 0.7 + breath * 0.012 + _lean_v.x * 0.02, _nod - twist * 0.35, sway * 0.09 + _lean.y * 0.5 + sin(_t * 0.7) * 0.03)), Vector3(0, 0.46, 0))
	_bone("hips", hips)
	_bone("chest", chest)
	_bone("head", head)
	_hat.transform = head
	back_slot.transform = chest
	# --- piernas
	for i in 2:
		_leg(i, hips, dir, run, hop)
	# --- herramienta y brazos
	_tool(dt, chest, load_)
	for i in 2:
		_arm_step(i, dt, chest, run)
	_vis.scale = Vector3(1.0 - _squash * 0.5, 1.0 + _squash, 1.0 - _squash * 0.5)


func _bone(bone: String, xf: Transform3D) -> void:
	skeleton.set_bone_pose(_bones[bone], xf)


## Orienta un hueso desde `a` hacia `b`, estirándolo si no llega.
func _set_limb(bone: String, kind: String, s: float, base: Basis, a: Vector3, b: Vector3, rest_len: float) -> void:
	var r: Vector3 = REST[kind]
	r.x *= s
	var d := b - a
	var l := d.length()
	d = d / l if l > 0.001 else Vector3.DOWN
	var q := Basis(Quaternion((base * r).normalized(), d)) * base
	var k := l / rest_len - 1.0
	if absf(k) > 0.01:
		q = Basis(Vector3(1 + k * d.x * d.x, k * d.x * d.y, k * d.x * d.z), Vector3(k * d.x * d.y, 1 + k * d.y * d.y, k * d.y * d.z), Vector3(k * d.x * d.z, k * d.y * d.z, 1 + k * d.z * d.z)) * q
	_bone(bone, Transform3D(q, a))


func _leg(i: int, hips: Transform3D, dir: Vector3, run: float, hop: float) -> void:
	var s := -1.0 if i == 0 else 1.0
	var p := fposmod(_phase + (0.0 if i == 0 else 0.5), 1.0)
	var reach := lerpf(0.15, 0.33, run)
	var foot := Vector3(s * 0.15, 0.10 + hop, 0.0)
	# apoyo (0..0,5): el pie va hacia atrás con el suelo; vuelo (0,5..1): se levanta y adelanta
	var x: float
	var y := 0.0
	if p < 0.5:
		x = lerpf(1.0, -1.0, p * 2.0)
	else:
		var q := (p - 0.5) * 2.0
		x = lerpf(-1.0, 1.0, q * q * (3.0 - 2.0 * q))
		y = sin(q * PI) * lerpf(0.10, 0.24, run)
	foot += (dir * x * reach + Vector3(0, y, 0)) * _gait
	if _air > 0.0:
		# en el aire: se encogen al subir y se abren buscando el suelo al bajar
		var up := clampf(vel.y * 0.16, -1.0, 1.0)
		var tuck := Vector3(s * 0.17, 0.20 + 0.07 * up + (0.07 if i == 0 else 0.0) * up, (-0.16 if i == 0 else 0.13) * (0.55 + 0.45 * up))
		foot = foot.lerp(tuck, _air)
	var a := hips * Vector3(s * 0.135, -0.02, 0)
	var d := foot - a
	var l := clampf(d.length(), 0.12, (THIGH + SHIN) * 1.12)
	d = d.normalized()
	# rodilla hacia delante
	var ca := clampf((THIGH * THIGH + l * l - SHIN * SHIN) / (2.0 * THIGH * l), -1.0, 1.0)
	var fwd := (Vector3.FORWARD - d * d.dot(Vector3.FORWARD)).normalized()
	var knee := a + d * THIGH * ca + fwd * THIGH * sqrt(1.0 - ca * ca)
	_set_limb("leg_l" if i == 0 else "leg_r", "leg", s, hips.basis, a, knee, THIGH)
	_set_limb("foot_l" if i == 0 else "foot_r", "foot", s, hips.basis, knee, a + d * l, SHIN)


## ------------------------------------------------------------------ herramienta

## Carga del golpe: sube despacio, baja acelerando y se queda clavada un momento.
func _windup() -> float:
	if work != "side" and work != "chop":
		return 0.0
	var top := work_hit * 0.66
	if work_phase < top:
		return ease(work_phase / top, 0.45)
	var end := work_hit - 0.05          # el filo ya está en la madera cuando se cuenta el golpe
	if work_phase < end:
		var q := (work_phase - top) / (end - top)
		return 1.0 - q * q * q
	return 0.0


static func _axes(y: Vector3, edge: Vector3) -> Basis:
	var yy := y.normalized()
	var z := -(edge - yy * edge.dot(yy)).normalized()
	return Basis(yy.cross(z), yy, z)


func _tool(dt: float, chest: Transform3D, load_: float) -> void:
	if tool_kind == "":
		return
	var goal: Transform3D
	var rate := 60.0
	var at := to_local(work_at)
	match work:
		"side":
			# en el golpe la cabeza toca el costado izquierdo del tronco, con el filo hacia la derecha
			var c := at + Vector3(-work_r * 0.8, 0, 0)
			var from := Vector3(0.10, 0.80, -0.16)
			var d := (c - from).normalized()
			var g := _reachable(c - d * tool_len)
			var turn := Basis(Vector3.UP, load_ * 1.95)
			var y := turn * (g.direction_to(c)) + Vector3(0, load_ * 0.42, 0)
			goal = Transform3D(_axes(y, turn * Vector3.RIGHT), g.lerp(Vector3(-0.30, 0.98, -0.26), load_))
		"chop":
			var c := at + Vector3(0, work_r * 0.8, 0)
			var d := (c - Vector3(0, 0.85, -0.16)).normalized()
			var g := _reachable(c - d * tool_len)
			var turn := Basis(Vector3.RIGHT, load_ * 2.3)
			var fwd := g.direction_to(c)
			goal = Transform3D(_axes(turn * fwd, turn * Vector3(0, fwd.z, -fwd.y)), g.lerp(Vector3(0.05, 1.28, -0.30), load_))
		"saw":
			var g := Vector3(0.06, clampf(at.y + 0.12, 0.42, 1.05), -0.46)
			var d := g.direction_to(at)
			g += Vector3(randf_range(-1, 1), randf_range(-1, 1), randf_range(-1, 1)) * 0.012
			# para lo que está de pie, la espada va tumbada
			var up := Vector3(0.95, 0.3, 0) if standing else Vector3.UP
			goal = Transform3D(_saw_axes(d, up), g)
		_:
			rate = 16.0
			if tool_kind == "saw":
				goal = Transform3D(_saw_axes(chest.basis * Vector3(-0.12, -0.10, -1), Vector3.UP), chest * Vector3(0.14, 0.02, -0.42))
			else:
				# colgando de la mano derecha: mango adelante y filo hacia el suelo
				var h: Vector3 = to_local(_arm[1]["w"]) if _arm[1]["e"].is_finite() else Vector3(0.45, 0.6, -0.1)
				var sw := clampf(_lean_v.x * 0.10, -0.4, 0.4)
				goal = Transform3D(_axes(Vector3(-0.10, 0.10 + sw, -1), Vector3(0.05, -1, -0.1)), h)
	rate *= clampf(_act_t / 0.22, 0.22, 1.0)
	var k := 1.0 - exp(-dt * rate)
	_tool_xf = Transform3D(Basis(_tool_xf.basis.get_rotation_quaternion().slerp(goal.basis.get_rotation_quaternion(), k)), _tool_xf.origin.lerp(goal.origin, k if work != "" or tool_kind == "saw" else 1.0))
	tool_slot.transform = _tool_xf


static func _saw_axes(dir: Vector3, up: Vector3) -> Basis:
	var z := -dir.normalized()
	var x := up.cross(z).normalized()
	return Basis(x, z.cross(x), z)


## Lugar de la empuñadura: delante del cuerpo y al alcance de los brazos.
func _reachable(g: Vector3) -> Vector3:
	return Vector3(clampf(g.x, -0.35, 0.35), clampf(g.y, 0.42, 1.15), clampf(g.z, -0.72, -0.34))


## Dónde quiere estar cada mano (en el mundo), o INF si cuelga.
func _hand_goal(i: int, chest: Transform3D) -> Vector3:
	var s := -1.0 if i == 0 else 1.0
	if not hold.is_empty():
		return hold[i]
	if tool_kind == "saw":
		return tool_slot.global_transform * (Vector3(0, 0.24, -0.12) if i == 0 else Vector3(0, 0.12, 0.34))
	if work != "":
		return tool_slot.global_transform * Vector3(0, 0.26 if i == 0 else 0.0, 0)
	if _gest == ("wave" if i == 1 else "wave_l") and _gest_t < 2.2:
		return to_global(chest * Vector3(s * 0.42 + sin(_gest_t * 11.0) * 0.16, 0.86, -0.12))
	if _gest == "cheer" and _gest_t < 1.5:
		return to_global(chest * Vector3(s * 0.38, 0.92, -0.05))
	if tool_kind == "axe" and i == 1:
		return to_global(chest * Vector3(0.45, -0.10, -0.16))
	return Vector3.INF


func _arm_step(i: int, dt: float, chest: Transform3D, run: float) -> void:
	var a: Dictionary = _arm[i]
	var s := -1.0 if i == 0 else 1.0
	var sh := to_global(chest * Vector3(s * 0.25, 0.36, 0))
	if not a["e"].is_finite() or a["e"].distance_squared_to(sh) > 1.5:
		a["e"] = sh + global_basis * Vector3(s * 0.08, -L_UP, 0)
		a["w"] = a["e"] + global_basis * Vector3(s * 0.05, -L_LOW, 0)
		a["ev"] = vel
		a["wv"] = vel
	var goal := _hand_goal(i, chest)
	var on := goal.is_finite()
	a["k"] = move_toward(a["k"], 1.0 if on else 0.0, dt * 7.0)
	# el aire frena los brazos: van a remolque al correr y se levantan al caer
	var drag := -Vector3(vel.x * 1.5, vel.y * 2.9 if vel.y < 0.0 else vel.y * 1.2, vel.z * 1.5)
	# braceo suave, contrario a la pierna de su lado
	var pump := global_basis.z * sin(TAU * _phase) * -s * lerpf(5.0, 15.0, run) * _gait
	for q: String in ["e", "w"]:
		var v: Vector3 = a[q + "v"]
		v += (Vector3(0, -GRAV, 0) + drag + pump * (1.0 if q == "w" else 0.4)) * dt
		v = vel + (v - vel) * exp(-dt * 2.6)
		a[q + "v"] = v
	var e: Vector3 = a["e"] + a["ev"] * dt
	var w: Vector3 = a["w"] + a["wv"] * dt
	var up := L_UP
	var low := L_LOW
	if on:
		# si no llega, el brazo se estira como goma
		var far := clampf(sh.distance_to(goal) / (L_UP + L_LOW) + 0.02, 1.0, STRETCH)
		up *= far
		low *= far
		goal = sh + (goal - sh).limit_length(up + low)
		w = w.lerp(goal, a["k"] * (1.0 - exp(-dt * (70.0 if work != "" else 24.0))))
	var inv := global_transform.affine_inverse()
	for n in 3:
		# codo a su distancia del hombro y puño a la suya del codo
		e = sh + (e - sh).normalized() * up
		var d := w - e
		var l := d.length()
		if l > 0.0001:
			var c := d / l * (l - low)
			if on:
				e += c * 0.85
				w -= c * 0.15
			else:
				e += c * 0.35
				w -= c * 0.65
		e = _outside(e, inv, 0.335, s)
		w = _outside(w, inv, 0.37, s)
	e = sh + (e - sh).normalized() * clampf(e.distance_to(sh), up * 0.8, up * 1.15)
	w = e + (w - e).normalized() * clampf(w.distance_to(e), low * 0.8, low * 1.15)
	a["ev"] = ((e - a["e"]) / dt).limit_length(30.0)
	a["wv"] = ((w - a["w"]) / dt).limit_length(30.0)
	a["e"] = e
	a["w"] = w
	var ls := inv * sh
	var le := inv * e
	var lw := inv * w
	_set_limb("arm_l" if i == 0 else "arm_r", "arm", s, chest.basis, ls, le, L_UP)
	_set_limb("hand_l" if i == 0 else "hand_r", "hand", s, chest.basis, le, lw, L_LOW)


## Saca un punto del tronco (cápsula vertical) para que los brazos no lo atraviesen.
func _outside(p: Vector3, inv: Transform3D, r: float, s: float) -> Vector3:
	var l := inv * p
	if l.y > 1.12 or l.y < 0.2:
		return p
	var f := Vector2(l.x - s * 0.03, l.z)
	var d := f.length()
	if d >= r:
		return p
	f = f / d * r if d > 0.01 else Vector2(s * r, 0)
	return global_transform * Vector3(f.x + s * 0.03, l.y, f.y)


## Punta de la mano en el mundo, para las pruebas y los efectos.
func hand_pos(i: int) -> Vector3:
	return _arm[i]["w"]
