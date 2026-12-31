# Rendimiento

> Medido en un contenedor Linux de 4 núcleos y sin GPU. **No hay medidas en un teléfono**; son la fase 6. Los recuentos de dibujo y memoria sí son trasladables; los milisegundos, no.

## Física (`res://tests/stress.tscn`)

Troncos repartidos en un radio de 16 m alrededor del jugador. Presupuesto a 60 FPS: 16,7 ms por tic para todo.

| Troncos | Cayendo (ms/tic) | En reposo (ms/tic) | Activos en reposo |
|---|---|---|---|
| 0 | 0.31 | 0.37 | 0 |
| 50 | 0.89 | 0.51 | 7 |
| 100 | 1.16 | 0.71 | 9 |
| 200 | 1.68 | 0.82 | 26 |
| 400 | 3.37 | 2.79 | 249 |

Los troncos se duermen al asentarse. Con 400 amontonados una parte sigue activa, y por eso el límite de piezas sueltas es 420: por encima se retiran primero las más antiguas y lejanas.

## Dibujo (renderizador móvil, vista en tercera persona)

| Calidad | Llamadas de dibujo | Triángulos | Memoria de vídeo |
|---|---|---|---|
| Baja | 164-297 | 86-155 mil | 91 MB |
| Media | 193-332 | 92-182 mil | 92 MB |
| Alta | 240-372 | 111-213 mil | 99 MB |

Memoria del juego: unos 113 MB. APK: 31 MB.

## Qué se hace para que vaya fluido

- Física por distancia: completa hasta 38 m, simplificada hasta 75 m, suspendida después.
- Cintas, máquinas y almacenes manejan datos, no cuerpos físicos.
- Vehículos aparcados como cuerpos estáticos.
- Vegetación agrupada en MultiMesh y copas con versión lejana.
- Una sola luz con sombras y sin texturas grandes: color por vértice con oclusión precalculada.
- Escala de resolución 65 %, 85 % o 100 % según la calidad.
- Sin Vulkan el juego usa el renderizador de compatibilidad. Comprobado en Linux.

En el juego: *Pausa → Datos de rendimiento*.
