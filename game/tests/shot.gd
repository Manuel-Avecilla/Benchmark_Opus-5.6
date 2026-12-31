extends Node
## Captura escenas del juego: godot --path game res://tests/shot.tscn -- guion=ruta.gd salida=dir
## El guion es un script con `func run(t)`; `t.shot(nombre)`, `t.wait(s)`, `t.player`…

var main: Main
var out := "/tmp"


func _ready() -> void:
	var args := {}
	for a in OS.get_cmdline_user_args():
		var kv := a.split("=")
		if kv.size() == 2:
			args[kv[0]] = kv[1]
	out = args.get("salida", "/tmp")
	Save.path = "user://captura.json"
	Save.erase()
	Main.skip_title = args.get("titulo", "0") != "1"
	Main.new_game = true
	main = load("res://src/main.tscn").instantiate()
	add_child(main)
	while Game.hud == null or main._loading:
		await get_tree().process_frame
	await wait(1.0)
	var s: Object = load(args["guion"]).new()
	await s.run(self)
	get_tree().quit()


## Sin GPU lo caro es dibujar: mientras se espera no se dibuja (requiere
## --fixed-fps). El juego usa CPUParticles3D, así que no afecta a los efectos.
func wait(s: float) -> void:
	RenderingServer.render_loop_enabled = false
	get_viewport().disable_3d = true        # con Vulkan se sigue dibujando pese a lo anterior
	for i in ceili(s * 60.0):
		await get_tree().physics_frame
	get_viewport().disable_3d = false
	RenderingServer.render_loop_enabled = true


func shot(n: String) -> void:
	for i in 3:
		await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png("%s/%s.png" % [out, n])
	print("captura ", n, " fps=", Engine.get_frames_per_second())


## Coloca al jugador y la cámara.
func go(x: float, z: float, yaw := 0.0, pitch := 0.5, dist := 9.0) -> void:
	Game.player.global_position = GeoMap.ground(Vector3(x, 0, z)) + Vector3(0, 0.3, 0)
	look(yaw, pitch, dist)
	await wait(0.6)


func look(yaw: float, pitch := 0.5, dist := 9.0) -> void:
	Game.camera.yaw = yaw
	Game.camera.pitch = pitch
	Game.camera.distance = dist
