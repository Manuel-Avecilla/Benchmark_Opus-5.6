# Plan de desarrollo

**Estado: aprobado por el usuario. En desarrollo.**

## Estrategia
Todo el mapa en básico y luego detalle (D-021). La incertidumbre está en los datos, no en el juego, así que los datos van primero. Cada fase termina en algo que se puede abrir en el navegador.

| Fase | Resultado | Depende de | Complejidad | Se da por hecha cuando |
|---|---|---|---|---|
| 1. Datos | Mapa unificado con relieve, calles y edificios con altura y procedencia | Descarga manual o alturas estimadas | Alta | Informe: ninguna huella perdida; desviación medida; porcentaje de alturas medidas y estimadas |
| 2. Mapa básico | Todo Montequinto en volúmenes, con calles y cuestas, en vuelo libre | 1 | Alta | Recorrido completo sin huecos ni calles bajo tierra |
| 3. Jugar | A pie y en coche, cámara, colisiones, radar, calle y zona, menú y pausa | 2 | Media | Se cruza el mapa de Condequinto a Olivar conduciendo |
| 4. Aspecto | Hecha: cerramientos, tejados, aceras, estilos de fachada, especies de árbol, mobiliario y ciclo de día y noche | Validar los parques vallados (`tools/parks.json`) y ajustes tras la revisión del usuario |
| 5. Centro y emblemáticos | Zona prioritaria revisada y cuatro edificios propios | 4 e imágenes | Alta | Cada edificio con su referencia citada o marcado como aproximado |
| 6. Vida | Tráfico, motos, sonido; después peatones y daño | 3 | Media | Presupuestos respetados |
| 7. Cierre | **Sin empezar** | FPS en equipo real, sonido y Firefox |

Las fases 3 y 4 son independientes entre sí. Recortables, en orden: bicicleta, peatones, daño visual.

## Etapas previas
| Etapa | Estado |
|---|---|
| Documentación y visión | Hecho |
| Entrevista | Hecho |
| Investigación | Hecho, salvo lo indicado en el documento 12 |
| Aprobación | Hecho |

## Estado de las fases
| Fase | Estado | Qué falta |
|---|---|---|
| 1. Datos | Hecha con alturas estimadas en parte | Sustituir 293 alturas estimadas (21,0 % de la superficie) |
| 2. Mapa básico | Hecha, con puente y paso inferior de la A-376 | — |
| 3. Jugar | Hecha | Ajustar el tacto con pruebas del usuario |
| 4. Aspecto | Hecha: cerramientos, tejados, aceras, estilos de fachada, especies de árbol, mobiliario y ciclo de día y noche | Validar los parques vallados (`tools/parks.json`) y ajustes tras la revisión del usuario |
| 5. Centro y emblemáticos | En curso | Hechos los emblemáticos, las promociones y 45 edificios singulares; quedan los chalés sueltos y Residencial Sevilla-Golf |
| 6. Vida | Hecha: tráfico, peatones, motos, bicicleta, abolladuras, humo, sonido, pájaros, policía y salud | Ajustes tras la prueba del usuario |
| 7. Cierre | **Sin empezar** | FPS en equipo real, sonido y Firefox |

Comprobado con `tools/verify.py` y `npm test` (138 comprobaciones).
