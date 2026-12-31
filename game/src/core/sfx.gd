extends Node
## Reproductor de sonidos con grupos de variaciones ("golpe" -> golpe_0..golpe_4).

var _streams := {}
var _pool3d: Array[AudioStreamPlayer3D] = []
var _pool2d: Array[AudioStreamPlayer] = []
var _last := {}


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	for f in ResourceLoader.list_directory("res://assets/audio"):
		var n := f.get_basename()
		var s: AudioStream = load("res://assets/audio/" + f)
		var tail := n.get_slice("_", n.get_slice_count("_") - 1)
		var key := n.trim_suffix("_" + tail) if tail.is_valid_int() else n
		if not _streams.has(key):
			_streams[key] = []
		_streams[key].append(s)
	for i in 14:
		var p := AudioStreamPlayer3D.new()
		p.unit_size = 7.0
		p.max_distance = 60.0
		add_child(p)
		_pool3d.append(p)
	for i in 5:
		var p := AudioStreamPlayer.new()
		add_child(p)
		_pool2d.append(p)


func stream(key: String) -> AudioStream:
	return _streams[key].pick_random() if _streams.has(key) else null


func at(key: String, pos: Vector3, db := 0.0, pitch := 1.0, min_gap := 0.05) -> void:
	var now := Time.get_ticks_msec() / 1000.0
	if now - _last.get(key, -9.0) < min_gap:
		return
	_last[key] = now
	for p in _pool3d:
		if not p.playing:
			p.stream = stream(key)
			p.global_position = pos
			p.volume_db = db
			p.pitch_scale = pitch * randf_range(0.93, 1.07)
			p.play()
			return


func ui(key: String, db := -4.0, pitch := 1.0) -> void:
	for p in _pool2d:
		if not p.playing:
			p.stream = stream(key)
			p.volume_db = db
			p.pitch_scale = pitch
			p.play()
			return


## Crea un bucle 3D (motores, máquinas) como hijo de `parent`.
func loop(key: String, parent: Node3D, db := -8.0, autoplay := true) -> AudioStreamPlayer3D:
	var p := AudioStreamPlayer3D.new()
	var s := stream(key)
	if s is AudioStreamWAV:
		s = s.duplicate()
		s.loop_mode = AudioStreamWAV.LOOP_FORWARD
		s.loop_end = int(s.get_length() * s.mix_rate)
	elif s is AudioStreamOggVorbis:
		s = s.duplicate()
		s.loop = true
	p.stream = s
	p.volume_db = db
	p.unit_size = 5.0
	p.max_distance = 45.0
	parent.add_child(p)
	if autoplay:
		p.play()
	return p
