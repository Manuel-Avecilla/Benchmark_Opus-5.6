# Arquitectura

## Vista general

`main.gd` monta la escena por código: mundo, madera, cámara, jugador e interfaz. Lo hace por pasos para que `Loading` pueda dibujar la barra; en modo *headless* no espera y el mundo está listo al añadir la escena, que es lo que necesitan las pruebas. Después abre el menú sobre el mundo en marcha, con un muñeco posando (`CameraRig.stage`). Cuatro *autoloads* guardan lo global:

| Autoload | Papel |
|---|---|
| `DB` | Datos estáticos: especies, herramientas, vehículos, máquinas, piezas, zonas y precios |
| `Game` | Estado de la partida, señales, estadísticas y ajustes |
| `Sfx` | Sonidos posicionales, de interfaz y bucles. El ambiente va en un bus propio que baja 8 dB al trabajar o conducir |
| `Save` | Guardado en JSON |

## Madera (§4, §5, §20.1)

- `WoodData` describe una pieza: tipo, especie, longitud, radios, calidad y ramas unidas. No tiene física; es lo que se guarda en almacenes, máquinas y partidas.
- `WoodPiece` es el `RigidBody3D` con malla generada (`WoodMesh`) y colisión de cascos convexos facetados: con `CylinderShape3D`, Jolt dejaba los troncos apilados incrustados unos en otros.
- Cortar es dividir los datos en un punto del eje y crear dos piezas. No hay operaciones booleanas sobre mallas: es barato, estable y conserva el volumen exacto. Cerca de una rama, el corte la separa entera por su unión.
- `WoodManager` aplica niveles de simulación por distancia: completa hasta 38 m, simplificada hasta 75 m y suspendida más allá. También retira la madera abandonada (25 min de juego, solo fuera de la base, las parcelas y los vehículos). El jugador lo ve en Ayuda y recibe un aviso previo.

## Árboles y mundo (§3)

- `TreeFactory` genera variantes por especie; cada árbol combina variante, escala y giro. El tronco en pie y el talado salen de los mismos datos.
- `GeoMap` define el terreno por fórmulas (zonas, crestas, caminos, lago). `bake.gd` lo convierte en `world.res`, que el juego carga directamente.
- El terreno tiene un punto por metro. La malla se divide en bloques con versión lejana (un punto cada 3 m) y faldones que tapan las uniones.
- **Rocas y arbustos** (`Nature`): volúmenes blandos hechos por código. `bake.gd` los reparte dejando paso a un camión; el juego los funde en una malla por celda de 32 m, con otra más sencilla para lejos. Las piedras bajas van en su propia capa (`L_STONE`), que los vehículos ignoran.
- **Límites:** `GeoMap.barriers()` y `lake_halves()` los describen una sola vez; de ahí salen las colisiones (`world.gd`), las vallas y `clamp_inside()`. Son cajas verticales de 80 m en su propia capa (`L_LIMIT`): chocan con todos los cuerpos, pero los rayos del dedo y de la cámara las ignoran.
- **Cielo:** una cúpula con `sky.gdshader` (dos capas de nubes iluminadas desde el sol). `ground.gdshader` dibuja sus sombras sobre el terreno con la misma textura.

## Jugador

`Player` mueve, salta e intercambia herramientas; `Hands` selecciona, corta y manipula.

- **Muñeco** (`Character`): sin clips de animación. El dueño escribe qué hace (`vel`, `work`, `hold`…) y cada tic se calcula la postura: pasos según la velocidad, tronco y cabeza con muelles, y brazos como péndulos simulados en el mundo. Si una mano tiene destino (herramienta, pieza, saludo) tira de ella y el resto del brazo cede o se estira. Los huesos de `muneco.glb` no tienen padre: su postura se da en coordenadas del cuerpo.
- La herramienta se coloca respecto a la madera, no respecto a la mano: así el filo llega al corte justo en `Hands.HIT`. Mientras se trabaja, `auto_to` da los pasos que falten.
- **Desramar** (`Hands.toggle_trim`): recorre las uniones del tronco de la más cercana a la más lejana y da un golpe en cada una con el mismo `cut_at` de siempre. Mover el joystick lo cancela.

- `selected` es lo último que se tocó, a cualquier distancia; `target` es lo que se puede usar ya. Lo seleccionado manda si está al alcance.
- `pick()` lanza un rayo y, si falla, dos anillos alrededor: un dedo no es un puntero.
- Se agarra de dos formas. **Arrastrando**, la pieza va al punto señalado y se suelta al levantar el dedo. **En brazos** (botón), conserva su posición respecto al jugador; tocar un sitio la deja allí.
- Mover es aplicar una fuerza con límite (1050 N a mano, 14 000 N con grúa): si no alcanza, la pieza se arrastra. La altura se calcula sobre lo que hay debajo y en el camino, así que pasa por encima de un costado o una pila.
- `WoodPiece` y `ToolItem` comparten la interfaz de agarre (`grab_axis`, `grab_length`, `axis_point`…).

## Vehículos (§7)

Suspensión por rayos con muelles progresivos. La carga son cuerpos reales sobre la caja: su peso comprime la suspensión y alarga la frenada sin fórmulas añadidas. Mientras se conduce, un rozamiento extra con su reacción (`_strap`) hace de cinchas. Un vehículo aparcado pasa a cuerpo estático.

Las cajas están cerradas por los cuatro lados. `inner` en `db.gd` describe su interior: `Hands._fit_bed()` lo usa para pasar la pieza por encima del borde, alinearla y encajarla, y señalar el costado de una caja equivale a señalar dentro.

`Loader` (hijo del jugador) es el botón «Cargar». Elige la pieza que se lleva, la señalada o la suelta más cercana; busca con rayos el hueco más bajo empezando por el centro, la guía por el aire como haría una cinta (`attach_to`) y la suelta a 22 cm. En cajas largas reparte por filas. El peso máximo sin grúa es `DB.load_max`. Al revés, `unload_next()` pasa la pieza más alta de la caja a la mejor cinta cercana, con preferencia por el principio de una línea.

`Trailer` hereda de `Vehicle` sin motor ni dirección. Enganchado cuelga de una rótula (`PinJoint3D`), frena con su vehículo y resiste a hacer la tijera; suelto se apoya en su pata. `hitch`, `coupler` y `tows` en `db.gd` deciden qué remolque admite cada vehículo. La báscula vende el convoy entero.

## Fábrica (§9, §10, §11)

- `Parcel` lleva la cuadrícula, la ocupación por claves y el mapa de flujo entre máquinas.
- `Conveyor` guía las piezas sin física mientras están en la cinta y se la devuelve al salir (§20.4).
- El recorrido de una cinta es una función, `point(s)`: recta, arco de 3 m (`curva_izq`, `curva_der`) o rampa (`cinta_sube`, `cinta_baja`, `cargador`). Las celdas y plantas por las que entra y sale se calculan al colocarla.
- `Buildable.ports()` da las bocas de cada estructura y de ahí salen las flechas del modo construcción. En los modelos, `_port()` pinta la entrada verde y en embudo y la salida roja.
- `Feeder` (el cargador) hereda de `Conveyor` y entrega en la caja de un vehículo con `Loader.stow()`, lo mismo que usa el botón «Cargar». Su `bay` reserva celdas delante para el vehículo, que `dock()` coloca con la caja, o la de su remolque, ante la rampa.
- `Parking` lista los vehículos y trae los vacíos a la parcela, con su remolque si la plaza es larga. Con carga no viajan: transportarla es el juego. Desde el volante, los botones de aparcar y de ir al cargador solo salen dentro de la parcela.
- `Vehicle.relocate()` mueve vehículo, remolque, conductor, carga y herramientas. Mover un `RigidBody3D` desde un toque de pantalla exige `force_update_transform()`: si no, el siguiente paso de física lo devuelve a su sitio.
- Lo que una máquina no sabe trabajar (`Machine.passes()`) la cruza sin cambios, para no parar la línea.
- En plantas altas, máquinas y cintas piden suelo en toda su huella, y nada suelta madera donde no hay suelo.
- `Machine` recibe piezas físicas, las procesa a ritmo fijo y saca piezas físicas. `Sorter` y `Storage` heredan de ella.
- Las máquinas solo trabajan con el jugador a menos de 62 m: no hay producción fuera de pantalla.
- `Builder` gestiona el modo construcción con tres estados: `SELECT` (elegir con un rayo lo que se ve), `PLACE` (pieza nueva) y `MOVE` (trasladar lo elegido). Lo que se coloca o mueve es siempre un `plan()`, una lista `[id, celda, nivel, rot]`, tanto si es una pieza como un edificio.
- `Parcel.check_all()` valida un plan entero, con su apoyo hasta el suelo, y `Parcel.move_all()` traslada los objetos sin recrearlos, así que conservan su contenido. Quien lleve cosas encima las mueve en `Buildable.carry()`.

## Interfaz (§14)

`HUD` reparte cada dedo por su cuenta (joystick, cámara, botones). Todo lo que se puede usar pertenece al grupo `interact` e implementa `interact_info()`, `interact_range()` e `interact()`; el botón contextual muestra el más cercano.

## Guardado (§15)

JSON con escritura atómica y copia `.bak`. Se guarda cada 30 s, tras cada compra o venta y al salir o minimizar. `FORMAT` 2 guarda alturas del terreno de la 0.6 y `FORMAT` 3 cuenta con las rocas de la 0.8 (lo que quedaba donde ahora hay una se aparta, y la carga va con su vehículo); `Save.migrate()` adapta las partidas anteriores con `alturas_v1.res`. Incluye piezas sueltas, contenido de máquinas y almacenes, vehículos, árboles y construcciones.

## Decisiones

| Decisión | Motivo |
|---|---|
| Godot 4.7.2 y no 4.8 | 4.8 tenía tres semanas; la rama 4.7 ya acumulaba dos versiones de mantenimiento |
| Jolt Physics | Pilas más estables que con el motor físico anterior |
| Cintas cinemáticas | La física en cintas largas causa atascos y es cara |
| Modelos propios por código | Coherencia de estilo, medidas exactas de colisión y peso mínimo |
| Datos en `db.gd` y no en recursos sueltos | Un único sitio para equilibrar el juego |
