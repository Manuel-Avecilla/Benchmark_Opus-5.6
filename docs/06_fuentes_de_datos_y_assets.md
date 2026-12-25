# Fuentes de datos y assets

«Automático» indica si puedo descargarla desde el entorno de desarrollo. En ejecución el juego no consulta nada externo.

| Fuente | Uso | Licencia | Automático |
|---|---|---|---|
| Overture Maps 2026-12-16.0 | Huellas (IGN y OSM), plantas, viario, usos del suelo | Por registro; ODbL en lo derivado de OSM | Sí |
| OpenStreetMap (API) | Mobiliario, pasos, carriles, nombres | ODbL | Sí |
| IGN, ortofoto PNOA (WMS) | Anchos, aceras, color de tejados, árboles, validación | CC BY 4.0 scne.es (leída en el servicio) | Sí |
| IGN, MDT 5 m (WCS) | Relieve | CC BY 4.0 scne.es (leída en el servicio) | Sí |
| IGN/CNIG, LiDAR 3.ª cobertura | Alturas, tejados y árboles; 5 puntos/m² o más, clasificado | Por leer | **No:** verificación contra bots; descarga manual |
| Catastro INSPIRE | Plantas por parte de edificio | Por leer | **No por ahora:** límite por hora en la IP compartida y corte de conexión en la descarga |
| Wikimedia Commons | Fotos de fachadas | Por foto | No por ahora: responde 429 |
| Mapillary | Imágenes a pie de calle | CC BY-SA según su ayuda | Requiere clave gratuita; cobertura desconocida |

## Descarga manual necesaria (R1)
Basta **una** de las dos; con ambas el resultado es mejor.
1. **Catastro:** fichero de edificios INSPIRE de Dos Hermanas (código 41038).
2. **LiDAR:** ficheros de 1 × 1 km del [Centro de Descargas del CNIG](https://centrodedescargas.cnig.es/CentroDescargas/lidar-tercera-cobertura) que cubren, en UTM 30N, E 239-242 km y N 4134-4138 km: hasta 12 ficheros. No está comprobado que esa zona ya esté publicada.

## Google Earth
Conclusión: **descartado como fuente de geometría.**
- Hay vía oficial (Photorealistic 3D Tiles) con clave y atribución.
- Según el resumen de búsqueda de sus [políticas](https://developers.google.com/maps/documentation/tile/policies), prohíbe extraer geometría, usarla sin conexión y crear objetos calcados. **No he podido leer el texto íntegro** (host bloqueado), pero el descarte no depende de ello: exige un servicio externo en ejecución y no encaja con el estilo.

Las capturas aportadas por el usuario se usaron como referencia visual (plantas, colores, tipos de fachada), sin calcar ni redistribuir. Ver documento 05.

## Assets candidatos
**Persecuciones (`public/music/`):** tema «Night Pursuit in Sevilla», aportado por el usuario (WAV de 60 s). `tools/loop.py` lo deja en un MP3 de 44 s (0,7 MB): suenan una vez los primeros 43 segundos y después se repite el tramo de 17,90 a 43,17 s, 14 compases justos a 133 pulsaciones por minuto.

**Pausa y mapa (`public/music/pausa.mp3`):** tema «Nocturnal Solitude», aportado por el usuario (WAV en bucle de 116 s). `tools/loop.py` lo pasa a MP3 (1,4 MB) y se repite entero. Se descarga la primera vez que se pausa.

**Intro (`public/intro/`):** música aportada por el usuario (MP3, 1,2 MB) y las diez láminas de `docs/galeria/` en WebP (1,1 MB), dibujadas a partir del propio juego. Las nueve láminas iniciales del usuario se retiraron a petición suya.

**Tipografías (`public/fonts/`):** Bowlby One y Barlow Condensed, SIL Open Font License 1.1, con su licencia al lado. Pricedown, la letra asociada a GTA, no es de licencia abierta y no se usa. **Iconos:** SVG propios. **Vehículos y personas:** modelos propios generados por código.

Descartados: Kenney Car Kit, PSX Style Cars (GGBotNet) y personajes de Quaternius figuran como CC0 en los resultados de búsqueda. Antes de incorporar cada uno se comprobará su licencia y formato y se anotará aquí. No he encontrado un pack único que cubra motos, coches y personajes con el mismo estilo.

## Atribución obligatoria en el juego
«© colaboradores de OpenStreetMap (ODbL)», «Overture Maps Foundation» y «PNOA/MDT, CC BY 4.0 scne.es», en los créditos del menú.
