# Lumber Simulator

Simulador forestal incremental en 3D para Android: tala, trocea, carga, transporta, vende y construye tu propia fábrica. Un jugador, sin conexión, sin anuncios ni compras.

![Tala en el robledal](docs/img/tala.jpg)
![Camión grúa cargado de secuoyas](docs/img/transporte.jpg)
![Fábrica con cintas y máquinas](docs/img/fabrica.jpg)

Hecho con **Godot 4.7.2** (GDScript, Jolt Physics, renderizador móvil). El diseño original está en [`docs/DISENO.md`](docs/DISENO.md).

## Probarlo

```bash
tools/setup_env.sh
```

```bash
tools/exportar_apk.sh
```

El APK queda en `build/lumber-simulator.apk` (Android 7+, arm64). También se puede abrir `game/project.godot` con el editor de Godot y pulsar F5.

**Teclado (escritorio):** WASD mover · ratón cámara · Espacio talar · F coger/soltar · R girar · E interactuar · Q cambiar herramienta · G soltar herramienta · B construir · Esc pausa.

## Qué incluye

- Madera procedural: cada árbol es distinto y se corta por el punto que elijas, conservando el volumen; las ramas se separan por su unión.
- Agarre suspendido con fuerza limitada: lo pesado se arrastra o necesita la grúa.
- 5 herramientas, 3 vehículos con suspensión y carga física real, 6 especies y 4 zonas.
- Cortadoras, refinadora, trituradora, prensa y clasificadora con filtros, unidas por cintas que mueven piezas físicas, y un almacén que las guarda sin perder datos.
- 4 parcelas con cuadrícula, 14 piezas modulares y 2 naves prediseñadas pagadas con madera refinada.
- Interfaz táctil multidedo, tutorial de 5 pasos y objetivos a largo plazo, autoguardado con copia de seguridad.

## Carpetas

| Carpeta | Contenido |
|---|---|
| `game/` | Proyecto de Godot (`src/` código, `assets/` recursos, `tests/` pruebas) |
| `docs/` | Diseño, fases, arquitectura, equilibrio, rendimiento, licencias e investigación |
| `tools/` | Entorno, pruebas, capturas, exportación, modelado e importación de assets |
| `tools/mcp/` | Servidor MCP del proyecto |
| `.claude/skills/` | Procedimientos de trabajo para el asistente |

Estado y próximos pasos: [`docs/FASES.md`](docs/FASES.md). Licencias de terceros: [`docs/ASSETS.md`](docs/ASSETS.md).
