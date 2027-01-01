class_name Storage
extends Machine
## Almacén: los recursos dejan de ser cuerpos físicos y se guardan como datos íntegros (§11).

var items: Array[WoodData] = []
var auto_out := false


func _ready() -> void:
	super()
	add_to_group("storage")
	add_to_group("interact")


func passes(_d: WoodData) -> String:
	return ""


func feed(p: WoodPiece) -> bool:
	var ok := super(p)
	if ok:
		items.append(queue.pop_back())
	return ok


func _run(dt: float) -> void:
	if auto_out and pending.is_empty() and not items.is_empty():
		_wait -= dt
		if _wait <= 0.0:
			pending.append(items.pop_front())


func _refresh_info() -> void:
	_info.text = "%d" % items.size() if not items.is_empty() else ""


## grupo -> {count, volume, value, kind, species}
func summary() -> Dictionary:
	var out := {}
	for d in items:
		var k := d.group_key()
		if not out.has(k):
			out[k] = {"count": 0, "volume": 0.0, "value": 0, "kind": d.kind, "species": d.species}
		out[k]["count"] += 1
		out[k]["volume"] += d.volume()
		out[k]["value"] += d.value()
	return out


func withdraw(group: String, n: int) -> int:
	var c := 0
	var i := 0
	while i < items.size() and c < n:
		if items[i].group_key() == group:
			pending.append(items[i])
			items.remove_at(i)
			c += 1
		else:
			i += 1
	return c


func interact_info() -> Dictionary:
	return {"icon": "almacen", "text": "Almacén"}


func interact_range() -> float:
	return 4.6


func interact() -> void:
	Game.hud.open_storage(self)


func contents() -> Array[WoodData]:
	var out := super()
	out.append_array(items)
	return out


func save_state() -> Dictionary:
	var d := super()
	d["i"] = items.map(func(x: WoodData) -> Dictionary: return x.to_dict())
	d["a"] = auto_out
	return d


func load_state(d: Dictionary) -> void:
	super(d)
	for q in d.get("i", []):
		items.append(WoodData.from_dict(q))
	auto_out = d.get("a", false)
