class_name Main
extends Node3D
## Arranque: monta mundo, jugador e interfaz y carga la partida si existe.

static var skip_title := false
static var new_game := false
var _amb: AudioStreamPlayer


func _ready() -> void:
	get_tree().paused = false
	Game.running = false
	Game.player = null
	Game.hud = null
	Game.reset()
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
	_amb = AudioStreamPlayer.new()
	var s: AudioStreamOggVorbis = Sfx.stream("bosque").duplicate()
	s.loop = true
	_amb.stream = s
	_amb.volume_db = -22.0
	add_child(_amb)
	_amb.play()
	Game.apply_settings()
	if skip_title or DisplayServer.get_name() == "headless":
		start()
	else:
		hud.open_title(not data.is_empty())


func start() -> void:
	Game.running = true
	Game.hud.begin()


## Hacha vieja clavada junto a la cabaña.
func _start_kit() -> void:
	var t := ToolItem.create("hacha_vieja")
	Game.world.add_child(t)
	var p := GeoMap.ground(Vector3(-27.6, 0, 113.6))
	t.global_transform = Transform3D(Basis(Vector3.RIGHT, 1.3), p + Vector3(0, 0.4, 0))
