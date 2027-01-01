# Fases del proyecto

Sigue el orden de prioridades del §19 del diseño. Cada fase se cierra cuando pasan sus pruebas automáticas (`tools/pruebas.sh`).

| Fase | Contenido | Estado |
|---|---|---|
| 0. Preparación | Motor, investigación, assets libres, herramientas, MCP y skills | Hecha |
| 1. Ciclo principal (§19.1) | Pino, hacha, tala, troceado, agarre, venta, primera compra | Hecha |
| 2. Transporte (§19.2) | Motosierras, 6 especies, camioneta, camión y grúa con carga física | Hecha |
| 3. Fábrica (§19.3) | Parcela, cuadrícula, máquinas, cintas, clasificadora, almacén, construcción | Hecha |
| 4. Contenido (§19.4) | 4 zonas, accesos, puente, 4 parcelas, planos, tutorial y objetivos, guardado | Hecha |
| 5. Pulido y Android | Calidad gráfica en 3 niveles, equilibrio, estrés, APK firmado | Hecha en laboratorio |
| 5b. Versión 0.6 | Manipulación táctil, relieve, límites rectos, remolques, nubes, ambiente | Hecha |
| 5c. Versión 0.7 | Botón de cargar en vehículos | Hecha |
| 5d. Versión 0.8 | Estilo de muñeco blando, salto, desramado directo, rocas y arbustos, menú y pantalla de carga | Hecha |
| 6. Validación en móvil | Ver lista de abajo | **En curso**: la 0.5.0 funciona con fluidez en el teléfono del usuario; falta repetirlo con la 0.8 |
| 7. Publicación | Clave definitiva, AAB, ficha de Google Play | Pendiente |

## Prototipos técnicos obligatorios (§17.3)

| # | Prototipo | Prueba automática |
|---|---|---|
| 1 | Agarre suspendido | `agarre_y_peso`, `grua` |
| 2 | Apilar y transportar en camioneta | `cargar_camioneta_a_mano`, `conducir_y_carga`, `rutas_en_camion` |
| 3 | Muchos cuerpos físicos | `tests/stress.tscn` (ver RENDIMIENTO.md) |
| 4 | Cortar en un punto elegido | `volumen_al_cortar`, `ciclo_talar_vender` |
| 5 | Separar una rama por su unión | `corte_en_union` |
| 6 | Tronco a máquina y tablones | `cadena_de_produccion` |
| 7 | Tablones por cinta | `cintas_en_curva`, `clasificadora` |
| 8 | Guardar y recuperar del almacén | `cadena_de_produccion`, `guardar_y_cargar` |

El diseño pide comprobarlos en un Android de gama media. Aquí se han validado en Linux; esa comprobación es la fase 6.

## Criterios de éxito (§22)

Los puntos 1 a 9 están cubiertos por pruebas automáticas. El 10 (fluidez en gama media) solo puede confirmarse en un teléfono.

## Fase 6: qué comprobar en el teléfono

Activa *Pausa → Datos de rendimiento* y anota los FPS:

1. Paseo por el pinar en calidad Media. Objetivo: 45 FPS o más.
2. Unos 60 troncos sueltos en la báscula.
3. Camión cargado de la zona de secuoyas al punto de venta.
4. Parcela con dos líneas de producción en marcha.
5. 20 minutos seguidos: temperatura y batería.
6. Tamaño y posición de los botones; tacto del joystick y de la cámara.
7. Cerrar la aplicación a mitad de partida y comprobar que se conserva.
8. Seleccionar y arrastrar troncos con el dedo: precisión, y que no se confunda con girar la cámara.
9. Marcha atrás con remolque y enganche en una cuesta.
10. Saltar mientras se corre con la otra mano en la cámara: que el botón no se pulse sin querer.
11. Construcción: elegir una pared entre otras, arrastrar una máquina y pellizcar para acercar, con el pulgar y sin fallos.
12. Botones «Cargar» y «A la cinta» juntos: que no se pulse uno por otro.
13. Tiempo desde que se toca el icono hasta el menú.

Si va justo: calidad Baja, y después reducir `NEAR` en `wood_manager.gd` y la distancia de sombras en `world.gd`.

## Ideas para después

Más especies y zonas, pintura para los vehículos, muebles como producto final, contratos de pedido, música y opción para zurdos.
