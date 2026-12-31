# Arquitectura

## Vista general

`main.gd` monta la escena por código: mundo, madera, cámara, jugador e interfaz. Cuatro *autoloads* guardan lo global:

| Autoload | Papel |
|---|---|
| `DB` | Datos estáticos: especies, herramientas, vehículos, máquinas, piezas, zonas y precios |
| `Game` | Estado de la partida, señales, estadísticas y ajustes |
| `Sfx` | Sonidos posicionales, de interfaz y bucles |
| `Save` | Guardado en JSON |

## Madera (§4, §5, §20.1)

- `WoodData` describe una pieza: tipo, especie, longitud, radios, calidad y ramas unidas. No tiene física; es lo que se guarda en almacenes, máquinas y partidas.
- `WoodPiece` es el `RigidBody3D` con malla generada (`WoodMesh`) y colisión de cilindros.
- Cortar es dividir los datos en un punto del eje y crear dos piezas. No hay operaciones booleanas sobre mallas: es barato, estable y conserva el volumen exacto. Cerca de una rama, el corte la separa entera por su unión.
- `WoodManager` aplica niveles de simulación por distancia: completa hasta 38 m, simplificada hasta 75 m y suspendida más allá. También retira la madera abandonada (25 min de juego, solo fuera de la base, las parcelas y los vehículos). El jugador lo ve en Ayuda y recibe un aviso previo.

## Árboles y mundo (§3)

- `TreeFactory` genera variantes por especie; cada árbol combina variante, escala y giro. El tronco en pie y el talado salen de los mismos datos.
- `GeoMap` define el terreno por fórmulas (zonas, crestas, caminos, lago). `bake.gd` lo convierte en `world.res`, que el juego carga directamente.
- El agua tiene una barrera de colisión en la orilla, así que nada se queda atrapado.

## Jugador

`Player` mueve e intercambia herramientas; `Hands` elige objetivo, corta y agarra. El agarre es una fuerza con límite (1050 N a mano, 14 000 N con grúa): si no alcanza, la pieza se arrastra. Al acercarla a una caja o una pila se eleva sola.

## Vehículos (§7)

Suspensión por rayos con muelles progresivos. La carga son cuerpos reales sobre la caja: su peso comprime la suspensión y alarga la frenada sin fórmulas añadidas. Un vehículo aparcado pasa a cuerpo estático.

## Fábrica (§9, §10, §11)

- `Parcel` lleva la cuadrícula, la ocupación por claves y el mapa de flujo entre máquinas.
- `Conveyor` guía las piezas sin física mientras están en la cinta y se la devuelve al salir (§20.4).
- `Machine` recibe piezas físicas, las procesa a ritmo fijo y saca piezas físicas. `Sorter` y `Storage` heredan de ella.
- Las máquinas solo trabajan con el jugador a menos de 62 m: no hay producción fuera de pantalla.
- `Builder` gestiona el modo construcción.

## Interfaz (§14)

`HUD` reparte cada dedo por su cuenta (joystick, cámara, botones). Todo lo que se puede usar pertenece al grupo `interact` e implementa `interact_info()`, `interact_range()` e `interact()`; el botón contextual muestra el más cercano.

## Guardado (§15)

JSON con escritura atómica y copia `.bak`. Se guarda cada 30 s, tras cada compra o venta y al salir o minimizar. Incluye piezas sueltas, contenido de máquinas y almacenes, vehículos, árboles y construcciones.

## Decisiones

| Decisión | Motivo |
|---|---|
| Godot 4.7.2 y no 4.8 | 4.8 tenía tres semanas; la rama 4.7 ya acumulaba dos versiones de mantenimiento |
| Jolt Physics | Pilas más estables que con el motor físico anterior |
| Cintas cinemáticas | La física en cintas largas causa atascos y es cara |
| Modelos propios por código | Coherencia de estilo, medidas exactas de colisión y peso mínimo |
| Datos en `db.gd` y no en recursos sueltos | Un único sitio para equilibrar el juego |
