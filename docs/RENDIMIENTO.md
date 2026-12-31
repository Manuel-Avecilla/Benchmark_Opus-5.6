# Rendimiento

> Medido en un contenedor Linux de 4 núcleos y sin GPU. **No hay medidas en un teléfono**; son la fase 6. Los recuentos de dibujo y memoria sí son trasladables; los milisegundos, no.

## Física (`res://tests/stress.tscn`)

Troncos repartidos en un radio de 16 m alrededor del jugador. Presupuesto a 60 FPS: 16,7 ms por tic para todo.

| Troncos | Cayendo (ms/tic) | En reposo (ms/tic) | Activos en reposo |
|---|---|---|---|
| 0 | 0.43 | 0.38 | 0 |
| 50 | 0.80 | 0.58 | 5 |
| 100 | 1.01 | 0.64 | 4 |
| 200 | 1.53 | 0.65 | 5 |
| 400 | 3.11 | 0.64 | 2 |

Medido en la 0.8.0: el muñeco animado por código no se nota, y con 400 troncos ya no queda una parte despierta.

La 0.7.0, con los mismos troncos de casco convexo: 0,40 / 0,87 / 1,14 / 1,67 / 3,24 cayendo y 0,40 / 0,57 / 0,74 / 0,69 / 2,68 en reposo. Con cilindros (0.6.1), en la misma máquina: 0,44 / 1,03 / 1,40 / 1,96 / 3,73 cayendo y 0,39 / 0,67 / 0,75 / 1,00 / 3,41 en reposo.

La 0.5.0, medida en la misma máquina: 0,40 / 0,80 / 1,20 / 1,79 / 4,75 cayendo y 0,42 / 0,65 / 0,57 / 0,69 / 2,63 en reposo.

Los troncos se duermen al asentarse. El límite de piezas sueltas es 420: por encima se retiran primero las más antiguas y lejanas.

## Dibujo (renderizador móvil, vista en tercera persona)

| Calidad | Llamadas de dibujo | Triángulos |
|---|---|---|
| Baja | 105-317 | 85-174 mil |
| Media | 122-361 | 95-209 mil |
| Alta | 160-477 | 160-297 mil |

Medido en la 0.8.0 desde seis puntos del mapa. La 0.7.0, desde los mismos puntos: 129-341, 150-377 y 193-460 llamadas; 90-207, 106-223 y 138-264 mil triángulos. En Baja y Media se dibuja algo menos que antes pese a las rocas y los arbustos; en Alta, algo más.

Referencias anteriores, con otros puntos y también con memoria. 0.6.0: 156-317, 181-359 y 221-399 llamadas; 98-174, 113-201 y 135-241 mil triángulos; 105, 112 y 139 MB. 0.5.0: 164-297, 193-332 y 240-372 llamadas; 89-165, 101-193 y 120-226 mil triángulos; 98, 106 y 132 MB.

Memoria del juego: unos 122 MB (113 en la 0.5.0). APK: 35 MB.

## Qué se hace para que vaya fluido

- Física por distancia: completa hasta 38 m, simplificada hasta 75 m, suspendida después.
- Cintas, máquinas y almacenes manejan datos, no cuerpos físicos.
- Vehículos aparcados como cuerpos estáticos.
- Rocas y arbustos fundidos en una malla por celda de 32 m, con versión sencilla para lejos. Hierba agrupada en MultiMesh y copas con versión lejana.
- Una sola luz con sombras y una sola textura pequeña (nubes): color por vértice con oclusión precalculada.
- Los muñecos solo se animan a menos de 28 m de la cámara.
- Escala de resolución 65 %, 85 % o 100 % según la calidad.
- Sin Vulkan el juego usa el renderizador de compatibilidad. Comprobado en Linux.

En el juego: *Pausa → Datos de rendimiento*.
