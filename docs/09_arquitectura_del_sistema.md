# Arquitectura del sistema

**Propuesta, pendiente de aprobación.**

## Tecnologías
| Pieza | Elección | Motivo | Alternativas descartadas |
|---|---|---|---|
| Motor | Three.js con WebGL 2 | Control directo de geometría generada, ligero, MIT | Babylon.js y PlayCanvas: más completos, pero aportan editor y sistemas que no usaríamos |
| WebGPU | No por ahora | Hay informes de 2026 de peor rendimiento con muchos objetos y WebGL 2 cubre los navegadores objetivo | Se puede revisar más adelante |
| Lenguaje y build | TypeScript y Vite | Tipado y salida estática | — |
| React Three Fiber | No | Añade una capa a un bucle de juego que no la necesita | — |
| Interfaz | HTML y CSS sobre el lienzo | Textos nítidos y sencillos | — |
| Física | Propia: colisión en planta contra huellas, altura desde el terreno, conducción arcade | Edificios verticales y estáticos; tacto GTA III ajustable | Rapier (Apache-2.0): plan B si las motos o los puentes lo exigen |
| Tubería de datos | Python (pyproj, shapely, pyarrow, numpy; LiDAR si se dispone) | Herramientas GIS maduras | — |

## Dos mitades
```
datos/ (descargas, no se versionan) → tools/ (Python) → public/world/ (sectores) → src/ (juego)
```
La única conexión es el formato de `public/world/`: el juego no conoce las fuentes.

**Tubería:** descargar → unificar y deduplicar huellas → asignar altura con procedencia → dividir hileras → calles, aceras y rotondas → relieve → fachada por tipo → sectores e índice. Cada edificio guarda la fuente de su altura y si es medida o estimada.

**Correcciones manuales:** en ficheros aparte por identificador de edificio, para que regenerar no las borre.

**Módulos del juego:** `core` (bucle, entrada), `world` (sectores, terreno, consultas de calle), `physics`, `player`, `vehicles`, `traffic`, `pedestrians`, `camera`, `ui`, `audio`.

## Coordenadas
ETRS89 / UTM 30N (EPSG:25830) con origen local en el centro, 1 unidad = 1 m, sin escalado.
