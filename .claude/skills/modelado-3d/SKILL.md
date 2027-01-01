---
name: modelado-3d
description: "Crea o modifica modelos 3D propios del juego (herramientas, vehículos, máquinas, edificios) con Blender por código. Úsala cuando falte un modelo o haya que cambiar su forma, color o piezas móviles."
---

Los modelos son funciones de Python en `tools/modelado/modelos.py` que usan `kit.py`.

1. Añade una función con el nombre del modelo y regístrala como las demás. Una pieza es un `Part('body')` con `box`, `cyl`, `ball` o `prism`; el color va por vértice y la oclusión se calcula sola.
2. Lo que se mueve es otra `Part` con su pivote. Nombres que el juego busca: `wheel_fl/fr/ml/mr/rl/rr`, `crane`, `spin`, `piston`, `belt`, `door`, `arm`.
3. Entradas y salidas de máquinas siempre con `_port()` (verde y en embudo, roja). Estilo de juguete blando: pocas piezas gordas, cantos muy redondos (`bevel` ≥ 0,08 en lo grande) y color liso. Si un detalle no se ve a cinco metros en un móvil, sobra.
4. Medidas en metros, Y arriba, adelante -Z, origen en el suelo. Máquinas: entrada +Z, salida -Z, cinta a 0,75 m, celda de 2 m.
5. `python3 tools/modelado/modelos.py <nombre>` y `timeout 60 godot --headless --path game --import`.
6. Las colisiones no salen del modelo: están en `boxes` dentro de `db.gd`. Ajústalas a la forma nueva.
7. Captura el resultado con la skill `validar`.

Colores saturados que distingan cada máquina desde lejos. Hasta unos 7500 triángulos los vehículos y 5000 las máquinas; el resto, bastante menos.
