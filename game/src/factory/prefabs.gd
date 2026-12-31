class_name Prefabs
extends RefCounted
## Estructuras prediseñadas: listas de piezas [id, celda relativa, nivel, rotación].


static func build(id: String) -> Array:
	match id:
		"cobertizo":
			return _shed(2, 2, false)
		"nave":
			return _shed(3, 4, true)
	return []


## Frente abierto hacia -Z; tejado a dos aguas con cumbrera en X.
static func _shed(w: int, l: int, walls: bool) -> Array:
	var out := []
	for x in w:
		for z in l:
			out.append(["suelo", Vector2i(x, z), 0, 0])
	for z in l:
		if walls:
			out.append(["pared_ventana" if z % 2 else "pared", Vector2i(0, z), 0, 3])
			out.append(["pared_ventana" if z % 2 else "pared", Vector2i(w - 1, z), 0, 1])
		for x in w:
			out.append(["techo_inclinado", Vector2i(x, z), 0, 0 if z >= l / 2 else 2] if z == l / 2 or z == l / 2 - 1 else ["techo_plano", Vector2i(x, z), 0, 0])
	if walls:
		for x in w:
			out.append(["pared_porton" if x == w / 2 else "pared", Vector2i(x, 0), 0, 0])
			out.append(["pared_porton" if x == w / 2 else "pared", Vector2i(x, l - 1), 0, 2])
	else:
		for q: Array in [[Vector2i(0, 0), 0], [Vector2i(w - 1, 0), 1], [Vector2i(w - 1, l - 1), 2], [Vector2i(0, l - 1), 3]]:
			out.append(["pilar", q[0], 0, q[1]])
	return out


static func wood_cost(id: String) -> float:
	var v := 0.0
	for p: Array in build(id):
		v += DB.pieces[p[0]]["wood"]
	return v


## Gira una pieza del prefabricado r cuartos de vuelta alrededor de su celda de anclaje.
static func place(p: Array, origin: Vector2i, r: int) -> Array:
	var c: Vector2i = p[1]
	for i in posmod(r, 4):
		c = Vector2i(-c.y, c.x)
	return [p[0], origin + c, p[2], posmod(p[3] + r, 4)]
