# Arquitectura del sistema

**Aprobada (D-023 a D-025) e implementada.**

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

**Cambios hechos con el editor:** `public/edits.json` se aplica en el navegador sobre el mapa generado. `Composer` devuelve la lista de elementos resultante y las operaciones de suelo; `World.edit` rehace solo las zonas en las que algo es distinto. Las figuras propias se leen de `public/figuras.json` y de `edits.json`; `src/world/figures.ts` las convierte en mallas. Uso en [15_editor_del_mapa](15_editor_del_mapa.md).

**Módulos del juego (`src/`):**
| Carpeta | Contenido |
|---|---|
| `core/` | Entrada, matemáticas y sonido sintetizado |
| `world/` | Datos y terreno, suelo, edificios, texturas, colisiones, grafo de calles, mobiliario |
| `map/` | Cambios a mano: formato y validación (`edits.ts`), secciones de calle (`section.ts`), filas de aparcamiento (`bays.ts`), recorte del suelo (`repave.ts`) y mezcla con el mapa (`compose.ts`) |
| `editor/` | El editor, que solo se descarga al abrirlo: cámara, foto aérea, selección, historia, dibujo de líneas y paneles |
| `world/skins.ts` | Catálogo de texturas, cubiertas y fachadas que se pueden elegir para un edificio |
| `world/layer.ts` | Elementos repartidos por zonas que se rehacen por separado |
| `actors/` | Jugador, personas, vehículos y sus modelos, tráfico |
| `ui/` | Estilos, marcadores en pantalla (`hud.ts`), radar y mapa |
| `actors/specs.ts` | Ficha de cada vehículo y qué aparece en cada sitio |
| `actors/shape.ts`, `cars.ts`, `bikes.ts` | Modelos de vehículos generados por código, de cerca y de lejos |
| `actors/livery.ts` | Rotulación de los vehículos de policía, letra incluida |
| `actors/weapons.ts`, `combat.ts` | Ficha y modelo de cada arma; disparos, proyectiles, incendios y explosiones |
| `actors/effects.ts`, `smoke.ts` | Fuego, chispas, restos, marcas y humo |
| `actors/sight.ts` | Conos de visión de agentes y patrullas |
| `actors/police.ts` | Estrellas, refuerzos, rutas por las calles y persecución en coche |
| `actors/foes.ts` | Quien se enfrenta al jugador a pie: agentes y vecinos que se defienden |
| `actors/birds.ts` | Palomas y bandada |
| `core/engine.ts`, `audio.ts` | Voz de cada vehículo; resto de sonidos |
| `core/blend.ts` | Posiciones intermedias entre dos pasos de la física |
| `world/lettering.ts` | Carteles de entrada, letras sobre fachada y murales |
| `ui/wheel.ts` | Rueda de armas |
| `actors/locks.ts` | Cerraduras, puente, maleteros y alarmas |
| `actors/loot.ts` | Dinero: fajos, robo por la espalda y asalto a blindados |
| `actors/armoured.ts` | Modelo del furgón blindado, cerrado y reventado |
| `world/dealers.ts`, `ui/shop.ts` | Autocaravanas; tienda común a las armas y la comida |
| `world/venues.ts`, `world/interiors.ts`, `world/prints.ts` | Locales con interior: sitio y medidas, montaje de la sala, y suelos, carteles y logotipos dibujados en una textura |
| `world/damas.ts` | Sala, fachada y terraza de Damas Pizza |
| `world/mercao.ts`, `world/lili.ts`, `world/menos.ts`, `world/menos2.ts`, `world/menosKit.ts`, `world/market.ts` | Sala, fachada y carteles de cada supermercado; marca y muebles de los dos Menos (`menosKit`) y piezas comunes a todos (`market`) |
| `world/wing.ts` | Tramos de fachada en ángulo con la del local |
| `world/beibi.ts`, `world/lacaka.ts`, `world/bank.ts` | Sala, fachada y carteles de cada banco, y las piezas que comparten |
| `world/route.ts`, `ui/gps.ts` | Cálculo de rutas por el callejero; destino, avisos y trazo |
| `actors/meal.ts` | Comidas, sus efectos y el gesto de comer |
| `actors/heist.ts` | Atracos: encañonar, botín, alarma y tiempo de cierre de cada local |
| `actors/cashpoints.ts` | Cajeros automáticos: aguante, pantalla rota, dinero, alarma y arreglo |
| `actors/courier.ts` | Reparto: elección de clientes, uniforme, moto, entregas y paga |
| `actors/fleet.ts` | Dibujo de vehículos: detalle, cristales, lejanos y ruedas |
| `game.ts`, `main.ts` | Bucle, cámara y HUD; arranque y menús |
| `ui/lens.ts` | Efectos de cámara: temblor, viñetas y desenfoque de velocidad |
| `ui/intro.ts` | Pantalla de carga con láminas y música en bucle |

**Tubería (`tools/`):** `fetch.py` descarga, `build.py` genera, `verify.py` comprueba. Las correcciones manuales van en `overrides.json`, y lo anotado a partir de capturas, en `looks.json`, `sites.json` y `details.json` (este último lo aplica `details.py`: bordillos, marcas de color, pantallas, mobiliario y árboles concretos). `aerial.py` lee de la ortofoto piscinas y suelos de patios y parques, y `courts.py` dibuja y amuebla las pistas deportivas.

**Galería (`tools/galeria/`):** `capturar.mjs` abre el juego, posa cada escena de `escenas.ts` y guarda color y profundidad; `entintar.py` lo convierte en lámina (color plano en sepia y trazo de tinta sacado de la profundidad). Resultado en `docs/galeria/`; la intro usa una copia en WebP (`public/intro/1` a `10`).

La física avanza a pasos fijos de 1/60 s, independientes de los FPS; cada fotograma se dibuja entre los dos últimos, para que el movimiento sea continuo a cualquier frecuencia de pantalla. Todas las texturas y sonidos se generan por código.

## Coordenadas
ETRS89 / UTM 30N (EPSG:25830) con origen local en el centro, 1 unidad = 1 m, sin escalado.
