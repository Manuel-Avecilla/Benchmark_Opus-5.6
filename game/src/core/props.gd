class_name Props
extends RefCounted
## Carga de modelos propios (GLB con color por vértice) con un único material compartido.

static var _mat: StandardMaterial3D
static var _icons := {}


static func material() -> StandardMaterial3D:
	if _mat == null:
		_mat = StandardMaterial3D.new()
		_mat.vertex_color_use_as_albedo = true
		_mat.vertex_color_is_srgb = true
		# luz envolvente y un borde claro: volumen de muñeco blando sin ninguna textura
		_mat.diffuse_mode = BaseMaterial3D.DIFFUSE_LAMBERT_WRAP
		_mat.roughness = 0.62
		_mat.metallic_specular = 0.28
		_mat.rim_enabled = true
		_mat.rim = 0.32
		_mat.rim_tint = 0.75
	return _mat


static func make(id: String, mat: Material = null) -> Node3D:
	var n: Node3D = load("res://assets/models/propios/%s.glb" % id).instantiate()
	paint(n, mat if mat else material())
	return n


static func paint(n: Node, mat: Material) -> void:
	if n is MeshInstance3D:
		n.material_override = mat
	for c in n.get_children():
		paint(c, mat)


static func meshes(n: Node) -> Array[MeshInstance3D]:
	var out: Array[MeshInstance3D] = []
	if n is MeshInstance3D:
		out.append(n)
	for c in n.get_children():
		out.append_array(meshes(c))
	return out


static func box_shape(center: Vector3, size: Vector3) -> CollisionShape3D:
	var s := BoxShape3D.new()
	s.size = size
	var c := CollisionShape3D.new()
	c.shape = s
	c.position = center
	return c


## Modelo + StaticBody con cajas [[centro, tamaño], ...]
static func static_prop(id: String, boxes: Array) -> StaticBody3D:
	var b := StaticBody3D.new()
	b.collision_layer = 1
	b.add_child(make(id))
	for q: Array in boxes:
		b.add_child(box_shape(q[0], q[1]))
	return b


static func icon(id: String) -> Texture2D:
	if not _icons.has(id):
		var p := "res://assets/icons/%s.svg" % id
		_icons[id] = load(p) if ResourceLoader.exists(p) else load("res://assets/icons/info.svg")
	return _icons[id]


## Icono flotante en el mundo que mira a cámara.
static func sprite(id: String, color := Color.WHITE, size := 0.6) -> Sprite3D:
	var s := Sprite3D.new()
	s.texture = icon(id)
	s.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	s.pixel_size = size / 128.0
	s.modulate = color
	s.shaded = false
	return s


static func label(text: String, size := 48, color := Color.WHITE) -> Label3D:
	var l := Label3D.new()
	l.text = text
	l.font = load("res://assets/fonts/fredoka-700.woff2")
	l.font_size = size
	l.pixel_size = 0.005
	l.modulate = color
	l.outline_size = 14
	l.outline_modulate = Color(0.15, 0.12, 0.1, 0.85)
	return l
