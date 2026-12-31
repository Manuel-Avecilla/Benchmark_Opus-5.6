class_name WoodData
extends RefCounted
## Descripción pura (sin física) de una pieza de madera. Es lo que se guarda en
## almacenes, máquinas y partidas; WoodPiece es su representación en el mundo.
##
## Marco local: el eje de la pieza es +Y y el origen está en el centro de su longitud.
## La base (radio r0) está en -length/2 y la punta (radio r1) en +length/2.

var kind := "log"
var species := "pino"
var length := 1.0
var r0 := 0.1          ## radio en la base (troncos y ramas)
var r1 := 0.1          ## radio en la punta
var w := 0.0           ## sección de tablones y vigas
var h := 0.0
var vol := 0.0         ## volumen de astillas y briquetas
var quality := 1.0
## Ramas aún unidas: {t: m desde la base, yaw, pitch, len, r0, r1}
var branches: Array = []


static func make_log(sp: String, len_: float, a: float, b: float, q := 1.0, k := "log") -> WoodData:
	var d := WoodData.new()
	d.kind = k
	d.species = sp
	d.length = len_
	d.r0 = a
	d.r1 = b
	d.quality = q
	return d


static func make_board(k: String, sp: String, len_: float, w_: float, h_: float, q := 1.0) -> WoodData:
	var d := WoodData.new()
	d.kind = k
	d.species = sp
	d.length = len_
	d.w = w_
	d.h = h_
	d.quality = q
	return d


static func make_bulk(k: String, sp: String, v: float, q := 1.0) -> WoodData:
	var d := WoodData.new()
	d.kind = k
	d.species = sp
	d.vol = v
	d.quality = q
	if k == "chips":
		var s := pow(v, 1.0 / 3.0)
		d.w = clampf(s * 1.35, 0.3, 1.1)
		d.length = d.w
		d.h = clampf(s * 0.75, 0.16, 0.7)
	else:
		var s := pow(v / 1.6, 1.0 / 3.0)
		d.w = s
		d.h = s
		d.length = s * 1.6
	return d


func is_round() -> bool:
	return kind == "log" or kind == "branch"


func radius_at(t: float) -> float:
	return lerpf(r0, r1, clampf(t / length, 0.0, 1.0))


func max_diameter() -> float:
	return 2.0 * maxf(r0, r1) if is_round() else maxf(w, h)


## Volumen del cuerpo principal, sin ramas unidas.
func own_volume() -> float:
	if is_round():
		return PI * length * (r0 * r0 + r0 * r1 + r1 * r1) / 3.0
	return vol if vol > 0.0 else w * h * length


func volume() -> float:
	var v := own_volume()
	for b in branches:
		v += PI * b["len"] * (b["r0"] * b["r0"] + b["r0"] * b["r1"] + b["r1"] * b["r1"]) / 3.0
	return v


func mass() -> float:
	return maxf(2.0, volume() * float(DB.species[species]["density"]))


## Los trozos muy cortos pierden valor: evita que trocear en rodajas sea gratis.
func length_factor() -> float:
	return clampf(remap(length, 0.35, 1.2, 0.55, 1.0), 0.55, 1.0) if is_round() else 1.0


func value() -> int:
	var p: float = DB.species[species]["price"]
	var v := own_volume() * p * float(DB.kinds[kind]["mult"]) * quality * length_factor()
	for b in branches:
		v += branch_data(b).value()
	return maxi(1, roundi(v))


func branch_data(b: Dictionary) -> WoodData:
	return make_log(species, b["len"], b["r0"], b["r1"], quality, "branch")


## Transformación local (respecto al centro de la pieza) de una rama unida.
func branch_transform(b: Dictionary) -> Transform3D:
	var dir := branch_dir(b)
	var start := Vector3(0, b["t"] - length * 0.5, 0)
	var x := dir.cross(Vector3.UP).normalized()
	var basis := Basis(x, dir, x.cross(dir))
	return Transform3D(basis, start + dir * (b["len"] * 0.5))


static func branch_dir(b: Dictionary) -> Vector3:
	var s := sin(b["pitch"])
	return Vector3(cos(b["yaw"]) * s, cos(b["pitch"]), sin(b["yaw"]) * s)


## Unión de rama cercana al punto t (o -1). En ella el corte separa la rama entera.
func joint_near(t: float) -> int:
	var best := -1
	var bd := INF
	for i in branches.size():
		var d := absf(branches[i]["t"] - t)
		if d < maxf(0.16, branches[i]["r0"] * 1.6) and d < bd:
			bd = d
			best = i
	return best


## Divide en t (metros desde la base). Conserva volumen, especie y calidad.
func split(t: float) -> Array[WoodData]:
	var rm := radius_at(t)
	var a := make_log(species, t, r0, rm, quality, kind)
	var b := make_log(species, length - t, rm, r1, quality, kind)
	for br in branches:
		if br["t"] < t:
			a.branches.append(br.duplicate())
		else:
			var c: Dictionary = br.duplicate()
			c["t"] = br["t"] - t
			b.branches.append(c)
	return [a, b]


func scaled(s: float) -> WoodData:
	var d := make_log(species, length * s, r0 * s, r1 * s, quality, kind)
	for b in branches:
		d.branches.append({"t": b["t"] * s, "yaw": b["yaw"], "pitch": b["pitch"], "len": b["len"] * s, "r0": b["r0"] * s, "r1": b["r1"] * s})
	return d


## Clave de agrupación en el almacén.
func group_key() -> String:
	return kind + ":" + species


func to_dict() -> Dictionary:
	var d := {"k": kind, "s": species, "l": length, "q": quality}
	if is_round():
		d["a"] = r0
		d["b"] = r1
		if not branches.is_empty():
			d["br"] = branches
	else:
		d["w"] = w
		d["h"] = h
		if vol > 0.0:
			d["v"] = vol
	return d


static func from_dict(d: Dictionary) -> WoodData:
	var o := WoodData.new()
	o.kind = d["k"]
	o.species = d["s"]
	o.length = d["l"]
	o.quality = d["q"]
	o.r0 = d.get("a", 0.1)
	o.r1 = d.get("b", 0.1)
	o.w = d.get("w", 0.0)
	o.h = d.get("h", 0.0)
	o.vol = d.get("v", 0.0)
	o.branches = d.get("br", []).duplicate(true)
	return o
