class_name WorldBake
extends Resource
## Resultado del horneado del mundo (ver bake.gd).

@export var heights: PackedFloat32Array
@export var collision: PackedFloat32Array
@export var chunks: Array[ArrayMesh]
@export var trees: Array          ## [especie, variante, escala, x, z, giro]
@export var grass: Dictionary     ## Vector2i de bloque -> {malla: PackedFloat32Array de transforms}
@export var rocks: Array          ## [malla, Transform3D, radio de colisión o 0]
