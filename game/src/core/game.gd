extends Node
## Estado global de la partida: dinero, desbloqueos, estadísticas y ajustes.

signal money_changed(value: int, delta: int)
signal toast(text: String, icon: String, color: Color)
signal progress_changed
signal stat_changed(stat: String)

const VERSION := "0.10.1"

var money := 0
var playtime := 0.0
var zones := {"pinar": true}
var gates := {}
var parcels := {}
var packs := {"basico": true}
var stats := {}
var settings := {"quality": 1, "sensitivity": 1.0, "volume": 0.8, "ambient": 1.0, "vibration": true, "debug": false}
var tutorial := 0
var seen := {}

## Referencias de la escena en curso
var world: Node3D
var player: CharacterBody3D
var camera: Node3D
var wood: Node3D
var hud: CanvasLayer
var running := false


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	load_settings()


func _process(delta: float) -> void:
	if running and not get_tree().paused:
		playtime += delta


func reset() -> void:
	money = 0
	playtime = 0.0
	zones = {"pinar": true}
	gates = {}
	parcels = {}
	packs = {"basico": true}
	stats = {}
	tutorial = 0
	seen = {}


func add_money(v: int) -> void:
	money += v
	if v > 0:
		add_stat("earned", v)
	money_changed.emit(money, v)


func spend(v: int) -> bool:
	if money < v:
		notify("Te faltan %s" % fmt(v - money), "monedas", Color("ff8a70"))
		Sfx.ui("error")
		return false
	money -= v
	money_changed.emit(money, -v)
	return true


func notify(text: String, icon := "info", color := Color.WHITE) -> void:
	toast.emit(text, icon, color)


func buzz(ms: int) -> void:
	if settings["vibration"]:
		Input.vibrate_handheld(ms)


func add_stat(key: String, v: float) -> void:
	stats[key] = stats.get(key, 0.0) + v
	stat_changed.emit(key)


func stat(key: String) -> float:
	return stats.get(key, 0.0)


func fmt(v: int) -> String:
	var s := str(absi(v))
	var out := ""
	while s.length() > 3:
		out = "." + s.right(3) + out
		s = s.left(-3)
	return ("-" if v < 0 else "") + s + out


func best_cap() -> float:
	var c := 0.0
	for id in owned_tools():
		c = maxf(c, DB.tools[id]["cap"])
	return c


func owned_tools() -> Array:
	var out := []
	for n in get_tree().get_nodes_in_group("tool_item"):
		out.append(n.id)
	if player:
		for t in player.tools:
			if t != "":
				out.append(t)
	return out


func load_settings() -> void:
	var f := FileAccess.open("user://ajustes.json", FileAccess.READ)
	if f:
		var d: Variant = JSON.parse_string(f.get_as_text())
		if d is Dictionary:
			settings.merge(d, true)
	settings["quality"] = int(settings["quality"])
	apply_settings.call_deferred()


func save_settings() -> void:
	var f := FileAccess.open("user://ajustes.json", FileAccess.WRITE)
	if f:
		f.store_string(JSON.stringify(settings))


func apply_settings() -> void:
	AudioServer.set_bus_volume_db(0, linear_to_db(maxf(0.0001, settings["volume"])))
	var q: int = settings["quality"]
	var vp := get_viewport()
	vp.scaling_3d_scale = [0.65, 0.85, 1.0][q]
	vp.msaa_3d = [Viewport.MSAA_DISABLED, Viewport.MSAA_2X, Viewport.MSAA_4X][q]
	if world and world.has_method("apply_quality"):
		world.apply_quality(q)
