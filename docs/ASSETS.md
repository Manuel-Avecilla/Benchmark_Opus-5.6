# Assets y licencias

Todo el contenido de terceros es gratuito y permite uso comercial. `tools/importar_assets.py` lo descarga de npm con versiones fijadas y lo convierte; repetirlo da los mismos ficheros.

| Recurso | Uso en el juego | Origen | Licencia |
|---|---|---|---|
| Efectos de sonido (Kenney, OpenGameArt, Freesound) | Golpes, hacha, interfaz, ambiente | `game-sound-effects@0.2.6` | CC0 |
| game-icons.net, de Lorc, Delapouite y colaboradores | Iconos de objetos | `@iconify-json/game-icons@1.2.4` · [game-icons.net](https://game-icons.net) | **CC BY 3.0** |
| Tabler Icons | Iconos de interfaz | `@tabler/icons@3.65.0` · [tabler.io/icons](https://tabler.io/icons) | MIT |
| Fredoka | Tipografía | `@fontsource/fredoka@6.0.1` | SIL OFL 1.1 |
| Godot Engine y Jolt Physics | Motor | [godotengine.org](https://godotengine.org) | MIT |

**Atribución obligatoria:** game-icons.net exige citar a los autores. Ya aparece en *Menú de inicio → Créditos*; no la quites. Los iconos se han recoloreado a blanco.

La licencia de los packs se tomó de los metadatos de cada paquete npm. Antes de publicar en una tienda conviene contrastarla en la web de cada autor.

## Hecho para este juego

- 44 modelos (gorros, herramientas, vehículos, máquinas, edificios) generados con Blender por código: `tools/modelado/modelos.py`.
- El muñeco de los personajes, con su esqueleto: `tools/modelado/muneco.py`. Se anima por código, sin clips.
- Portada, pantalla de arranque e iconos: fotografiados dentro del propio juego con `tools/arte/arte.sh`.
- Árboles, troncos, rocas, arbustos, hierba, terreno y agua: generados por el propio juego.
- Textura de nubes: ruido generado en `tools/texturas.py`.
- Motores, sierras, cintas y murmullos de los dependientes: sintetizados en `tools/importar_assets.py`.

## Otras fuentes gratuitas útiles

[Kenney](https://kenney.nl/assets/nature-kit), [Quaternius](https://quaternius.itch.io/150-lowpoly-nature-models), [Poly Pizza](https://poly.pizza), [ambientCG](https://ambientcg.com) y [Poly Haven](https://polyhaven.com). El entorno de trabajo usado no permitía acceder a ellas.
