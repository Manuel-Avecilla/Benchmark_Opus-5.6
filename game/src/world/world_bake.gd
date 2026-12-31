class_name WorldBake
extends Resource
## Resultado del horneado del mundo (ver bake.gd).

@export var heights: PackedFloat32Array
@export var chunks: Array[ArrayMesh]       ## detalle completo (1 m)
@export var chunks_far: Array[ArrayMesh]   ## lejos (3 m)
@export var fence: Array[Transform3D]      ## tramos de valla sobre los límites
@export var trees: Array          ## [especie, variante, escala, x, z, giro]
@export var grass: Dictionary     ## Vector2i de bloque -> {malla: PackedFloat32Array de transforms}
@export var rocks: Array          ## [forma de Nature, Transform3D, radio ocupado o 0 si no choca]
