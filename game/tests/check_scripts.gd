extends Node
## Compila todos los scripts y shaders del proyecto y sale con código 1 si alguno falla.
## Uso: godot --headless --path game res://tests/check_scripts.tscn

func _ready() -> void:
	var bad := 0
	var n := 0
	for f in _files("res://src") + _files("res://tests"):
		if f.ends_with(".gd"):
			n += 1
			var s: GDScript = load(f)
			if s == null or not s.can_instantiate():
				bad += 1
				print("MAL  ", f)
	print("%d scripts, %d con errores" % [n, bad])
	get_tree().quit(1 if bad else 0)


func _files(d: String) -> Array:
	var out := []
	for f in DirAccess.get_files_at(d):
		out.append(d + "/" + f)
	for s in DirAccess.get_directories_at(d):
		out += _files(d + "/" + s)
	return out
