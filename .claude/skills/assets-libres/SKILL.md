---
name: assets-libres
description: "Incorpora modelos, sonidos, iconos o fuentes gratuitos de terceros. Úsala antes de descargar cualquier recurso externo."
---

1. Licencias válidas: CC0, MIT, OFL, CC BY (con atribución). Descarta NC, ND, SA y cualquier recurso sin licencia clara.
2. Añade la descarga a `tools/importar_assets.py` con la **versión fijada**; nada se copia a mano. Extrae solo ficheros de datos, sin ejecutar código del paquete.
3. Los GLB con `KHR_mesh_quantization` fallan en Godot: el script ya los convierte.
4. Audio en ogg mono; iconos SVG en blanco para teñirlos desde el código.
5. Reimporta con `timeout 60 godot --headless --path game --import` y revisa que no haya errores.
6. Regístralo en `docs/ASSETS.md`. Si es CC BY, también en `Panels.credits()`.
