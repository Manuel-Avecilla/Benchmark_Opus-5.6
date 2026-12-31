extends RefCounted
## Portada e icono, hechos con el propio juego (tools/arte/arte.sh). Se dibujan al doble y se reducen.


func run(t: Node) -> void:
	Game.hud.visible = false
	RenderingServer.viewport_set_msaa_3d(t.get_viewport().get_viewport_rid(), RenderingServer.VIEWPORT_MSAA_4X)
	await _cover(t)
	await _icon(t)


func _doll(t: Node, c: Color, hat: String, p: Vector3, yaw: float, tool := "") -> Character:
	var d := Character.create(c, hat)
	t.add_child(d)
	d.global_position = p
	d.rotation.y = yaw
	if tool != "":
		d.tool_kind = "axe"
		d.tool_slot.add_child(Props.make(tool))
	return d


func _free_camera() -> Camera3D:
	Game.camera.set_process(false)
	return Game.camera.cam


func _cover(t: Node) -> void:
	var o := Vector3(11, 0, 58)
	var g := func(x: float, z: float) -> Vector3: return GeoMap.ground(o + Vector3(x, 0, z))
	Game.player.global_position = g.call(0, 30)
	var truck := Vehicle.create("camioneta")
	Game.world.add_child(truck)
	truck.global_transform = Transform3D(Basis(Vector3.UP, 1.05), g.call(-2.6, -5.2) + Vector3(0, 0.4, 0))
	# sin árboles entre la cámara y la escena
	for tr: ForestTree in Game.world.trees:
		var d := tr.global_position - o
		if d.z > -9.0 and d.z < 12.0 and absf(d.x) < 11.0:
			tr.visible = false
	for n: Node in Game.world.find_children("*", "", true, false):
		if n is Label3D or n is Sprite3D:
			n.visible = false
	await t.wait(1.2)
	truck.freeze = true
	for i in 7:
		var x := (i % 4 - 1.5) * 0.36 + (0.18 if i > 3 else 0.0)
		var w: WoodPiece = Game.wood.spawn(WoodData.make_log(["pino", "abedul", "pino"][i % 3], 1.9, 0.165, 0.155, 1.0, "log"),
			truck.global_transform * Transform3D(Basis(Vector3.RIGHT, PI * 0.5), Vector3(x, 1.0 + (0.31 if i > 3 else 0.0), 0.3)))
		w.freeze = true
	var a := _doll(t, Color("f2a33c"), "gorro", g.call(1.9, 0.4), PI - 0.30, "hacha_acero")
	var b := _doll(t, Color("4f93dd"), "gorra", g.call(-0.5, -1.6), PI + 0.10)
	var c := _doll(t, Color("a56bd6"), "casco", g.call(4.3, -2.2), PI - 0.55)
	await t.wait(1.0)
	a.gesture("wave_l")
	b.gesture("cheer")
	await t.wait(0.45)
	b.on_floor = false
	c.gesture("wave")
	var cam := _free_camera()
	cam.h_offset = 0.0
	cam.fov = 42
	cam.global_position = g.call(0.6, 7.2) + Vector3(0, 1.7, 0)
	cam.look_at(g.call(0.2, -1.0) + Vector3(0, 1.95, 0))
	await t.wait(0.3)
	await t.shot("portada")
	for d: Node in [a, b, c, truck]:
		d.queue_free()


## Muñeco de medio cuerpo con el hacha al hombro, sobre fondo transparente.
func _icon(t: Node) -> void:
	var vp := SubViewport.new()
	vp.size = Vector2i(1296, 1296)
	vp.own_world_3d = true
	vp.transparent_bg = true
	vp.msaa_3d = Viewport.MSAA_4X
	vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	t.add_child(vp)
	var we := WorldEnvironment.new()
	we.environment = Environment.new()
	we.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	we.environment.ambient_light_color = Color("dfe8f4")
	we.environment.ambient_light_energy = 0.55
	we.environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	we.environment.tonemap_white = 1.6
	vp.add_child(we)
	var sun := DirectionalLight3D.new()
	sun.rotation = Vector3(deg_to_rad(-40), deg_to_rad(38), 0)
	sun.light_color = Color("fff0d6")
	sun.light_energy = 1.0
	sun.shadow_enabled = true
	vp.add_child(sun)
	var cam := Camera3D.new()
	cam.fov = 24
	vp.add_child(cam)
	Game.camera.cam.global_position = Vector3(0, 2, 5)       # el muñeco solo se mueve cerca de la cámara
	var d := _doll(vp, Color("f2a33c"), "gorro", Vector3.ZERO, PI + 0.22)
	var axe := Props.make("hacha_acero")
	d.add_child(axe)
	axe.transform = Transform3D(Basis(Vector3.BACK, 0.5) * Basis(Vector3.UP, PI * 0.5), Vector3(-0.16, 0.80, -0.46))
	d.hold = [d.to_global(Vector3(-0.30, 1.05, -0.46)), d.to_global(Vector3(-0.16, 0.80, -0.46))]
	cam.global_position = Vector3(0, 1.45, 4.4)
	cam.look_at(Vector3(0.0, 1.26, 0))
	await t.wait(1.0)
	for i in 4:
		await RenderingServer.frame_post_draw
	vp.get_texture().get_image().save_png("%s/icono.png" % t.out)
