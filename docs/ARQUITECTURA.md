# Arquitectura

## Vista general

`main.gd` monta la escena por código: mundo, madera, cámara, jugador e interfaz. Cuatro *autoloads* guardan lo global:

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
- **Límites:** `GeoMap.barriers()` y `lake_halves()` los describen una sola vez; de ahí salen las colisiones (`world.gd`), las vallas y `clamp_inside()`. Son cajas verticales de 80 m en su propia capa (`L_LIMIT`): chocan con todos los cuerpos, pero los rayos del dedo y de la cámara las ignoran.
- **Cielo:** una cúpula con `sky.gdshader` (dos capas de nubes iluminadas desde el sol). `ground.gdshader` dibuja sus sombras sobre el terreno con la misma textura.

## Jugador

`Player` mueve e intercambia herramientas; `Hands` selecciona, corta y manipula.

- `selected` es lo último que se tocó, a cualquier distancia; `target` es lo que se puede usar ya. Lo seleccionado manda si está al alcance.
- `pick()` lanza un rayo y, si falla, dos anillos alrededor: un dedo no es un puntero.
- Se agarra de dos formas. **Arrastrando**, la pieza va al punto señalado y se suelta al levantar el dedo. **En brazos** (botón), conserva su posición respecto al jugador; tocar un sitio la deja allí.
- Mover es aplicar una fuerza con límite (1050 N a mano, 14 000 N con grúa): si no alcanza, la pieza se arrastra. La altura se calcula sobre lo que hay debajo y en el camino, así que pasa por encima de un costado o una pila.
- `WoodPiece` y `ToolItem` comparten la interfaz de agarre (`grab_axis`, `grab_length`, `axis_point`…).

## Vehículos (§7)

Suspensión por rayos con muelles progresivos. La carga son cuerpos reales sobre la caja: su peso comprime la suspensión y alarga la frenada sin fórmulas añadidas. Mientras se conduce, un rozamiento extra con su reacción (`_strap`) hace de cinchas. Un vehículo aparcado pasa a cuerpo estático.

Las cajas están cerradas por los cuatro lados. `inner` en `db.gd` describe su interior: `Hands._fit_bed()` lo usa para pasar la pieza por encima del borde, alinearla y encajarla, y señalar el costado de una caja equivale a señalar dentro.

`Loader` (hijo del jugador) es el botón «Cargar». Elige la pieza que se lleva, la señalada o la suelta más cercana; busca con rayos el hueco más bajo empezando por el centro, la guía por el aire como haría una cinta (`attach_to`) y la suelta a 22 cm. En cajas largas reparte por filas. El peso máximo sin grúa es `DB.load_max`.

`Trailer` hereda de `Vehicle` sin motor ni dirección. Enganchado cuelga de una rótula (`PinJoint3D`), frena con su vehículo y resiste a hacer la tijera; suelto se apoya en su pata. `hitch`, `coupler` y `tows` en `db.gd` deciden qué remolque admite cada vehículo. La báscula vende el convoy entero.

## Fábrica (§9, §10, §11)

- `Parcel` lleva la cuadrícula, la ocupación por claves y el mapa de flujo entre máquinas.
- `Conveyor` guía las piezas sin física mientras están en la cinta y se la devuelve al salir (§20.4).
- `Machine` recibe piezas físicas, las procesa a ritmo fijo y saca piezas físicas. `Sorter` y `Storage` heredan de ella.
- Las máquinas solo trabajan con el jugador a menos de 62 m: no hay producción fuera de pantalla.
- `Builder` gestiona el modo construcción.

## Interfaz (§14)

`HUD` reparte cada dedo por su cuenta (joystick, cámara, botones). Todo lo que se puede usar pertenece al grupo `interact` e implementa `interact_info()`, `interact_range()` e `interact()`; el botón contextual muestra el más cercano.

## Guardado (§15)

JSON con escritura atómica y copia `.bak`. Se guarda cada 30 s, tras cada compra o venta y al salir o minimizar. `FORMAT` 2 guarda alturas del terreno de la 0.6; `Save.migrate()` adapta las partidas anteriores con `alturas_v1.res`. Incluye piezas sueltas, contenido de máquinas y almacenes, vehículos, árboles y construcciones.

## Decisiones

| Decisión | Motivo |
|---|---|
| Godot 4.7.2 y no 4.8 | 4.8 tenía tres semanas; la rama 4.7 ya acumulaba dos versiones de mantenimiento |
| Jolt Physics | Pilas más estables que con el motor físico anterior |
| Cintas cinemáticas | La física en cintas largas causa atascos y es cara |
| Modelos propios por código | Coherencia de estilo, medidas exactas de colisión y peso mínimo |
| Datos en `db.gd` y no en recursos sueltos | Un único sitio para equilibrar el juego |
