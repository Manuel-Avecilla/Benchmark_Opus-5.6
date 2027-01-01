---
name: contenido
description: "Añade contenido al juego: especies, herramientas, vehículos, máquinas, piezas de construcción, zonas o parcelas. Úsala cuando se pida ampliar o equilibrar el juego."
---

Todo se declara en `game/src/core/db.gd`; copia la entrada más parecida.

- **Especie:** añádela a `species` y a la mezcla `mix` de una zona. `shape` elige la silueta en `tree_factory.gd`. Rehornea el mundo.
- **Herramienta:** `cap` es el diámetro máximo y `power` el trabajo por golpe o por segundo. Necesita modelo.
- **Vehículo:** `bed` es la zona de carga, `inner` el interior exacto de la caja (cerrada por los cuatro lados), `axles` y `names` sitúan las ruedas del modelo y `boxes` son las colisiones. Pruébalo con `tools/pruebas.sh conducir rutas cajas`.
- **Remolque:** va en `trailers`; `coupler` debe quedar a la altura de `hitch` del vehículo, y su id en `tows` de los vehículos que pueden con él. Pruébalo con `tools/pruebas.sh remolque`.
- **Máquina:** `accept`, `rate`, `yield` y `size` en celdas. La transformación se escribe en `Machine._finish()`. Si no procesa como las demás, crea una clase que herede de `Machine` y regístrala en `Parcel.instance()`. Con `belt` es una cinta y su recorrido va en `Conveyor._setup_path()`. Si entra o sale por otro lado, decláralo en `Buildable.ports()`.
- **Pieza de construcción:** `slot` decide cómo encaja y `pack` qué plano la desbloquea.
- **Zona o parcela:** coordenadas en `db.gd`, caminos y puertas en `geo_map.gd`. Rehornea y ejecuta `tools/pruebas.sh rutas barreras contenido`.

Después: simula la economía, actualiza la tabla de `docs/BALANCE.md` y sigue la skill `validar`. Las partidas guardadas usan los identificadores: no renombres los existentes.
