class_name Main
extends Node3D
## Arranque: monta mundo, jugador e interfaz y carga la partida si existe.

static var skip_title := false
static var new_game := false


var _loading: Loading
var _stage: Character


func _ready() -> void:
	get_tree().paused = false
	Game.running = false
	Game.player = null
	Game.hud = null
	Game.reset()
	# las pruebas necesitan el mundo entero en cuanto se añade la escena: sin pantalla no se espera
	if DisplayServer.get_name() != "headless":
		_loading = Loading.new()
		add_child(_loading)
	await _step(0.05)
	var data := {} if new_game else Save.load_file()
	if new_game:
		Save.erase()
	new_game = false
	if not data.is_empty():
		Save.apply_globals(data)
	var wood := WoodManager.new()
	wood.name = "Madera"
	Game.wood = wood
	var world := GameWorld.new()
	world.name = "Mundo"
	add_child(world)
	await world.build(_step)
	add_child(wood)
	var cam := CameraRig.new()
	add_child(cam)
	var player := Player.new()
	player.name = "Jugador"
	player.position = Vector3(-24, GeoMap.height(-24, 116) + 0.3, 115.5)
	add_child(player)
	cam.target = player
	cam.yaw = PI * 0.78
	cam.snap()
	var hud := HUD.new()
	Game.hud = hud
	add_child(hud)
	if data.is_empty():
		_start_kit()
	else:
		Save.apply_world(data)
		cam.snap()
	Sfx.ambient("bosque", self, -28.0)      # casi todo es canto de pájaros: muy de fondo
	Sfx.ambient("viento", self, -33.0)
	Game.apply_settings()
	if skip_title or _loading == null:
		start()
	else:
		_open_menu(not data.is_empty())
	skip_title = false
	if _loading:
		# unos fotogramas con el mundo detrás: los sombreadores se compilan antes de enseñarlo
		for i in 8:
			await _step(0.85 + i * 0.02)
		_loading.finish()
		_loading = null


func _step(f: float) -> void:
	if _loading:
		_loading.progress = f
		await get_tree().process_frame
		await get_tree().process_frame


## Menú sobre el mundo en marcha, con un muñeco posando junto al lago.
func _open_menu(has_save: bool) -> void:
	_stage = Character.create(Color("f2a33c"), "gorro")
	add_child(_stage)
	_stage.global_position = GeoMap.ground(Vector3(11, 0, 58))
	_stage.rotation.y = 2.75
	_stage.tool_kind = "axe"
	_stage.tool_slot.add_child(Props.make("hacha_acero"))
	Game.camera.yaw = 0.25
	Game.camera.stage = _stage
	_clear_stage(true)
	Game.hud.open_title(has_save)
	var tw := _stage.create_tween().set_loops()
	tw.tween_interval(1.4)
	tw.tween_callback(func() -> void: _stage.gesture("wave_l"))
	tw.tween_interval(6.0)
	tw.tween_callback(func() -> void: _stage.bounce(-3.0))
	tw.tween_interval(3.0)


## Quita de en medio los árboles que taparían el menú y los devuelve al empezar.
func _clear_stage(on: bool) -> void:
	for t: ForestTree in Game.world.trees:
		if t.global_position.distance_to(_stage.global_position) < 9.0:
			t.visible = not on


func start() -> void:
	if _stage:
		_clear_stage(false)
		_stage.queue_free()
		_stage = null
		Game.camera.stage = null
		Game.camera.yaw = PI * 0.78 if Game.playtime < 1.0 else Game.player.facing
		Game.camera.snap()
	Game.running = true
	Game.hud.begin()


## Hacha vieja clavada junto a la cabaña.
func _start_kit() -> void:
	var t := ToolItem.create("hacha_vieja")
	Game.world.add_child(t)
	var p := GeoMap.ground(Vector3(-27.6, 0, 113.6))
	t.global_transform = Transform3D(Basis(Vector3.RIGHT, 1.3), p + Vector3(0, 0.4, 0))
