# Lumber Simulator

Juego 3D para Android en Godot 4.7.2 / GDScript. El diseño manda: `docs/DISENO.md`. Arquitectura: `docs/ARQUITECTURA.md`.

## Órdenes

- `tools/setup_env.sh` prepara el entorno (Godot, plantillas, firma, Blender).
- `tools/pruebas.sh [filtro]` compila y prueba todo (~15 s). Ejecútalo antes de cada commit.
- `tools/captura.sh guion.gd carpeta` captura el juego sin GPU.
- `tools/exportar_apk.sh` genera el APK.
- `godot --headless --path game res://src/world/bake.tscn` rehornea el mundo; hazlo si tocas `geo_map.gd`, zonas, especies o el reparto de rocas y arbustos.
- `tools/arte/arte.sh` rehace portada e iconos con los modelos actuales.
- `python3 tools/texturas.py` regenera la textura de nubes.
- `python3 tools/modelado/modelos.py [filtro]` regenera modelos y `muneco.py` el muñeco; después `godot --headless --path game --import`.

Las mismas operaciones están en el servidor MCP `lumber`. Lanza siempre Godot con `timeout`: si un script falla al arrancar, no se cierra solo.

## Convenciones

- Código en inglés; comentarios, interfaz y documentos en español. Comentarios solo cuando explican un porqué.
- Adelante es -Z. Las máquinas reciben por +Z y sacan por -Z. La altura de las cintas es 0,75 m; la celda, 2 m; la planta, 2,8 m.
- Capas físicas: 1 mundo, 2 madera, 3 jugador, 4 vehículo, 5 herramienta, 6 en cinta, 7 límites del mundo, 8 árboles, 9 piedras bajas (los vehículos les pasan por encima).
- `WoodData` es la madera como dato y `WoodPiece` su cuerpo físico. Toda madera nueva se crea con `Game.wood.spawn()` y se quita con `Game.wood.remove()`, que despierta a las piezas vecinas.
- Al jugador se le cambia de sitio con `Player.teleport()`, nunca con `global_position`: con la colisión puesta, Jolt barre el camino y lanza lo que encuentre.
- Precios, tamaños y contenido viven solo en `game/src/core/db.gd`. Tras cambiarlos, ejecuta `res://tests/balance.tscn` y actualiza `docs/BALANCE.md`.
- Ninguna operación puede crear ni perder volumen de madera fuera del rendimiento declarado de una máquina.
- Tipa las variables cuando el valor venga de `Game.*`: esas referencias son genéricas y `:=` no infiere el tipo.
- Estilo «muñeco blando»: pocas piezas gordas, cantos redondos, color liso por vértice y sin texturas. Los personajes no tienen cara. Todo objeto usa `Props.material()`.
- En los sombreadores propios, convierte el color a lineal solo si `!OUTPUT_IS_SRGB`: el renderizador de compatibilidad ilumina en sRGB.
- Sin GPUParticles ni sombreadores con variables por instancia: fallan en móviles sin Vulkan.
- Assets: solo licencias libres, registradas en `docs/ASSETS.md`.
