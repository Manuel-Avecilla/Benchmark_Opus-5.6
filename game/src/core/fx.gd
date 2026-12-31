class_name FX
extends RefCounted
## Partículas ligeras (CPUParticles3D: van igual en todos los renderizadores).


static func _base(color: Color, amount: int, life: float) -> CPUParticles3D:
	var p := CPUParticles3D.new()
	p.one_shot = true
	p.explosiveness = 0.92
	p.amount = amount
	p.lifetime = life
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_PER_VERTEX
	m.vertex_color_use_as_albedo = true
	m.vertex_color_is_srgb = true
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	p.material_override = m
	p.color = color
	p.scale_amount_curve = Curve.new()
	p.scale_amount_curve.add_point(Vector2(0, 1))
	p.scale_amount_curve.add_point(Vector2(0.7, 0.9))
	p.scale_amount_curve.add_point(Vector2(1, 0))
	p.finished.connect(p.queue_free)
	p.emitting = true
	return p


static func leaves(color: Color, radius: float) -> CPUParticles3D:
	var p := _base(color, 46, 2.2)
	var q := QuadMesh.new()
	q.size = Vector2(0.26, 0.16)
	p.mesh = q
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	p.emission_sphere_radius = maxf(0.8, radius)
	p.gravity = Vector3(0.4, -2.6, 0)
	p.initial_velocity_min = 0.4
	p.initial_velocity_max = 2.2
	p.spread = 180.0
	p.angular_velocity_min = -260.0
	p.angular_velocity_max = 260.0
	p.angle_max = 360.0
	p.scale_amount_min = 0.7
	p.scale_amount_max = 1.5
	return p


static func chips(color: Color, dir: Vector3, amount := 10) -> CPUParticles3D:
	var p := _base(color, amount, 0.6)
	var b := BoxMesh.new()
	b.size = Vector3(0.07, 0.025, 0.05)
	p.mesh = b
	p.direction = dir
	p.spread = 42.0
	p.initial_velocity_min = 1.8
	p.initial_velocity_max = 4.2
	p.angle_max = 360.0
	p.gravity = Vector3(0, -9.8, 0)
	p.scale_amount_min = 0.6
	p.scale_amount_max = 1.5
	return p


static func dust(color := Color("d8c39a"), amount := 14, size := 1.0) -> CPUParticles3D:
	var p := _base(color, amount, 0.8)
	var s := SphereMesh.new()
	s.radius = 0.12 * size
	s.height = 0.24 * size
	s.radial_segments = 8
	s.rings = 4
	p.mesh = s
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	p.emission_sphere_radius = 0.4 * size
	p.direction = Vector3.UP
	p.spread = 75.0
	p.gravity = Vector3(0, 0.4, 0)
	p.initial_velocity_min = 0.5
	p.initial_velocity_max = 1.6
	p.damping_min = 1.0
	p.damping_max = 2.0
	return p


static func coins(amount := 16) -> CPUParticles3D:
	var p := _base(Color("ffcf3f"), amount, 1.0)
	var c := CylinderMesh.new()
	c.top_radius = 0.12
	c.bottom_radius = 0.12
	c.height = 0.035
	c.radial_segments = 10
	c.rings = 1
	p.mesh = c
	p.direction = Vector3.UP
	p.spread = 35.0
	p.initial_velocity_min = 3.0
	p.initial_velocity_max = 6.0
	p.gravity = Vector3(0, -9.8, 0)
	p.angle_max = 360.0
	return p


static func spawn(parent: Node, fx: Node3D, pos: Vector3) -> void:
	parent.add_child(fx)
	fx.global_position = pos
