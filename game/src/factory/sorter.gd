class_name Sorter
extends Machine
## Clasificadora: recibe por detrás y reparte por frente, izquierda y derecha según filtros.

const OPTIONS := ["any", "log", "branch", "plank", "refined", "chips", "briquette", "hq", "none"]
var filters := ["any", "refined", "briquette"]   ## frente, izquierda, derecha
var _out: Array = []                            ## [WoodData, dirección]


func _ready() -> void:
	super()
	add_to_group("interact")


func accepts(d: WoodData) -> String:
	return "Pieza demasiado grande" if d.max_diameter() > 1.2 or not d.branches.is_empty() else ""


func matches(d: WoodData, f: String) -> bool:
	return f == "any" or f == d.kind or (f == "hq" and d.quality >= 1.05)


## 0 frente · 1 izquierda · 2 derecha · -1 sin salida. Los filtros concretos mandan sobre "cualquiera".
func route(d: WoodData) -> int:
	for i in 3:
		if filters[i] != "any" and matches(d, filters[i]):
			return i
	return filters.find("any")


func dir_of(i: int) -> Vector2i:
	return [fwd(), forward_of(rot - 1), forward_of(rot + 1)][i]


func _run(dt: float) -> void:
	if not queue.is_empty():
		_wait -= dt
		if _wait <= 0.0:
			_wait = 0.3
			var r := route(queue[0])
			if r >= 0:
				_spin.rotation.y = [0.0, PI * 0.5, -PI * 0.5][r]
				if _emit(queue[0], dir_of(r)):
					queue.pop_front()


func try_receive(p: WoodPiece, from: Vector2i, lv: int) -> bool:
	return queue.size() < 2 and super(p, from, lv)


func interact_info() -> Dictionary:
	return {"icon": "filtro", "text": "Filtros"}


func interact() -> void:
	Game.hud.open_sorter(self)


func save_state() -> Dictionary:
	var d := super()
	d["f"] = filters
	return d


func load_state(d: Dictionary) -> void:
	super(d)
	filters = d.get("f", filters)
