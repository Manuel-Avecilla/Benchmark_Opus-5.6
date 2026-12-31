class_name Character
extends Node3D
## Personaje KayKit con las animaciones de los distintos ficheros reunidas en un AnimationPlayer.

const CLIPS := {
	"idle": ["general", "Idle_A", true], "idle_b": ["general", "Idle_B", true], "walk": ["movement-basic", "Walking_A", true], "run": ["movement-basic", "Running_A", true],
	"chop": ["tools", "Chopping", true], "saw": ["tools", "Working_A", true], "swing": ["combat-melee", "Melee_2H_Attack_Slice", true], "hold": ["tools", "Holding_A", true],
	"pickup": ["general", "PickUp", false], "interact": ["general", "Interact", false], "sit": ["simulation", "Sit_Chair_Idle", true], "wave": ["simulation", "Waving", false], "cheer": ["simulation", "Cheering", false],
}
static var _lib: AnimationLibrary

var anim: AnimationPlayer
var skeleton: Skeleton3D
var _cur := ""


static func library() -> AnimationLibrary:
	if _lib:
		return _lib
	_lib = AnimationLibrary.new()
	var src := {}
	for k: String in CLIPS:
		var c: Array = CLIPS[k]
		if not src.has(c[0]):
			src[c[0]] = load("res://assets/models/kaykit/rig-medium-%s.glb" % c[0]).instantiate()
		var ap: AnimationPlayer = src[c[0]].find_children("*", "AnimationPlayer", true, false)[0]
		var a: Animation = ap.get_animation(c[1]).duplicate()
		a.loop_mode = Animation.LOOP_LINEAR if c[2] else Animation.LOOP_NONE
		for i in range(a.get_track_count() - 1, -1, -1):
			var bone := String(a.track_get_path(i)).get_slice(":", 0).get_file()
			if bone.ends_with("_l") or bone.ends_with("_r"):
				bone = bone.left(-2) + "." + bone.right(1)
			if a.track_get_type(i) == Animation.TYPE_SCALE_3D:
				a.remove_track(i)
			else:
				a.track_set_path(i, NodePath("Skeleton3D:" + bone))
		_lib.add_animation(k, a)
	for n: Node in src.values():
		n.free()
	return _lib


static func create(model: String, hide_parts: Array = []) -> Character:
	var c := Character.new()
	var m: Node3D = load("res://assets/models/kaykit/%s.glb" % model).instantiate()
	c.add_child(m)
	m.scale = Vector3.ONE * 1.12
	m.rotation.y = PI
	c.skeleton = m.find_children("*", "Skeleton3D", true, false)[0]
	for mi in Props.meshes(m):
		for h: String in hide_parts:
			if mi.name.contains(h):
				mi.visible = false
	c.anim = AnimationPlayer.new()
	c.skeleton.get_parent().add_child(c.anim)
	c.anim.add_animation_library("", library())
	return c


func play(k: String, speed := 1.0, blend := 0.18) -> void:
	if _cur != k:
		_cur = k
		anim.play(k, blend)
	anim.speed_scale = speed


## Reproduce un golpe en bucle ajustado a un reloj externo: `phase` 0..1 dentro del ciclo de `period` s.
func play_synced(k: String, phase: float, period: float) -> void:
	var l := anim.get_animation(k).length
	play(k, l / period, 0.1)
	var off := fposmod(phase * l - anim.current_animation_position + l * 0.5, l) - l * 0.5
	if absf(off) > l * 0.06:
		anim.seek(fposmod(phase, 1.0) * l)


func slot(bone: String) -> BoneAttachment3D:
	var b := BoneAttachment3D.new()
	b.bone_name = bone
	skeleton.add_child(b)
	return b
