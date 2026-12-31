extends Node
## Prueba de estrés: cuánto cuesta la física con N troncos sueltos junto al jugador.
## Uso: godot --headless --path game --fixed-fps 60 res://tests/stress.tscn

func _ready() -> void:
	Save.path = "user://estres.json"
	Main.skip_title = true
	Main.new_game = true
	add_child(load("res://src/main.tscn").instantiate())
	await _secs(0.5)
	Game.player.global_position = GeoMap.ground(Vector3(0, 0, 70)) + Vector3(0, 0.2, 0)
	print("| Troncos | Cayendo (ms/tic) | Reposo (ms/tic) | Activos en reposo |\n|---|---|---|---|")
	for n: int in [0, 50, 100, 200, 400]:
		Game.wood.clear()
		await _secs(0.2)
		seed(5)
		for i in n:
			var a := randf() * TAU
			var g := GeoMap.ground(Vector3(cos(a), 0, sin(a)) * randf_range(3, 16) + Vector3(0, 0, 70))
			Game.wood.spawn(WoodData.make_log("pino", randf_range(1.2, 4.0), randf_range(0.08, 0.2), 0.08), Transform3D(Basis.from_euler(Vector3(PI * 0.5, randf() * TAU, 0)), g + Vector3(0, 0.6 + (i % 20) * 0.35, 0)))
		var fall := await _cost(120)
		await _secs(10.0)
		var rest := await _cost(120)
		print("| %d | %.2f | %.2f | %d |" % [n, fall, rest, Game.wood.active])
	Save.erase()
	get_tree().quit()


func _secs(s: float) -> void:
	for i in ceili(s * 60):
		await get_tree().physics_frame


func _cost(n: int) -> float:
	var t := Time.get_ticks_usec()
	for i in n:
		await get_tree().physics_frame
	return (Time.get_ticks_usec() - t) / 1000.0 / n
