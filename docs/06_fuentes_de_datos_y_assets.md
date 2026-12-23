# Fuentes de datos y assets

Primer sondeo. La investigación completa se hará tras la entrevista. «Accesible» se refiere al entorno de desarrollo; en ejecución el juego no consultará nada.

| Fuente | Aporta | Licencia | Accesible |
|---|---|---|---|
| Overture Maps | Huellas, viario, usos del suelo, lugares | Por registro: ODbL en lo derivado de OSM; otros temas, permisivas | **Sí, probado** |
| OpenStreetMap | Viario, huellas, mobiliario, etiquetas completas | ODbL: atribución y compartir igual la base de datos | **Sí, probado** (API de openstreetmap.org); Overpass corta la conexión; Geofabrik permitido, sin probar |
| Catastro (INSPIRE) | Parcelas, edificios, plantas | Por comprobar | Host permitido, pero responde «superado el límite de peticiones por hora» (IP compartida); datos sin verificar |
| IGN/CNIG (PNOA, LiDAR, MDT) | Ortofoto, relieve, alturas | Por comprobar (se espera CC BY 4.0) | Bloqueado por la red |
| Terrain Tiles (AWS) | Relieve global | Por comprobar | Responde |
| Google 3D Tiles / Earth | Malla 3D fotográfica | Restrictiva | Solo con clave de API |

## Google Earth
Según el resumen de búsqueda de las [políticas de Map Tiles API](https://developers.google.com/maps/documentation/tile/policies) (falta leer el texto íntegro):
- Existe una vía oficial, Photorealistic 3D Tiles, con clave y atribución.
- No se permite extraer geometría, usarla sin conexión ni crear objetos calcados o derivados de ella.

**Conclusión provisional:** no puede ser fuente de los modelos. Cargarla en directo tampoco encaja: exige un servicio externo y no es low poly. Tampoco debe calcarse a mano. Como referencia para modelar se usarán imágenes con licencia abierta y ortofoto oficial.

## Por investigar
Imágenes a pie de calle con licencia abierta, datos municipales, bibliotecas de assets CC0 (vehículos, personajes, mobiliario).
