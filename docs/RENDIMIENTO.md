# Rendimiento

> Medido en un contenedor Linux de 4 núcleos y sin GPU. **No hay medidas en un teléfono**; son la fase 6. Los recuentos de dibujo y memoria sí son trasladables; los milisegundos, no.

## Física (`res://tests/stress.tscn`)

Troncos repartidos en un radio de 16 m alrededor del jugador. Presupuesto a 60 FPS: 16,7 ms por tic para todo.

| Troncos | Cayendo (ms/tic) | En reposo (ms/tic) | Activos en reposo |
|---|---|---|---|
| 0 | 0.40 | 0.40 | 0 |
| 50 | 0.87 | 0.57 | 4 |
| 100 | 1.14 | 0.74 | 5 |
| 200 | 1.67 | 0.69 | 4 |
| 400 | 3.24 | 2.68 | 252 |

Medido en la 0.7.0, con troncos de casco convexo. Con cilindros (0.6.1), en la misma máquina: 0,44 / 1,03 / 1,40 / 1,96 / 3,73 cayendo y 0,39 / 0,67 / 0,75 / 1,00 / 3,41 en reposo.

La 0.5.0, medida en la misma máquina: 0,40 / 0,80 / 1,20 / 1,79 / 4,75 cayendo y 0,42 / 0,65 / 0,57 / 0,69 / 2,63 en reposo.

Los troncos se duermen al asentarse. Con 400 amontonados una parte sigue activa, y por eso el límite de piezas sueltas es 420: por encima se retiran primero las más antiguas y lejanas.

## Dibujo (renderizador móvil, vista en tercera persona)

| Calidad | Llamadas de dibujo | Triángulos | Memoria de vídeo |
|---|---|---|---|
| Baja | 156-317 | 98-174 mil | 105 MB |
| Media | 181-359 | 113-201 mil | 112 MB |
| Alta | 221-399 | 135-241 mil | 139 MB |

La 0.5.0 medida igual: 164-297, 193-332 y 240-372 llamadas; 89-165, 101-193 y 120-226 mil triángulos; 98, 106 y 132 MB.

Memoria del juego: unos 122 MB (113 en la 0.5.0). APK: 35 MB.

## Qué se hace para que vaya fluido

- Física por distancia: completa hasta 38 m, simplificada hasta 75 m, suspendida después.
- Cintas, máquinas y almacenes manejan datos, no cuerpos físicos.
- Vehículos aparcados como cuerpos estáticos.
- Vegetación agrupada en MultiMesh y copas con versión lejana.
- Una sola luz con sombras y con dos texturas pequeñas (suelo y nubes): color por vértice con oclusión precalculada.
- Escala de resolución 65 %, 85 % o 100 % según la calidad.
- Sin Vulkan el juego usa el renderizador de compatibilidad. Comprobado en Linux.

En el juego: *Pausa → Datos de rendimiento*.
