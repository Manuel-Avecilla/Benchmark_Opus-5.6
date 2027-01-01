# Lumber Simulator

Simulador forestal incremental en 3D para Android: tala, trocea, carga, transporta, vende y construye tu propia fábrica. Un jugador, sin conexión, sin anuncios ni compras.

![Tala en el robledal](docs/img/tala.jpg)
![Camión grúa con góndola, cargados de secuoyas](docs/img/transporte.jpg)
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

**Teclado (escritorio):** WASD mover · ratón cámara · Espacio talar · F coger/soltar · R girar · E interactuar · Q cambiar herramienta · G soltar herramienta · T inclinar · Mayús saltar · X cortar ramas · C cargar en el vehículo · V descargar a la cinta · H aparcar y C ir al cargador (conduciendo dentro de la parcela) · R enganchar (conduciendo) · B construir (F mover, R girar, C otra igual, X quitar, Z deshacer) · Esc pausa.

## Qué incluye

- Madera procedural: cada árbol es distinto y se corta por el punto que elijas, conservando el volumen; las ramas se separan por su unión.
- Muñecos blandos y sin cara animados por código: los brazos cuelgan, se balancean al andar y salen despedidos al girar o saltar.
- Botón «Ramas»: limpia de un toque el tronco más cercano.
- Manipulación táctil directa: toca cualquier objeto para elegirlo, arrástralo adonde quieras, gíralo, inclínalo o cárgalo en brazos. La fuerza es limitada: lo pesado se arrastra o necesita la grúa.
- 5 herramientas, 3 vehículos y 3 remolques enganchables con suspensión y carga física real, 6 especies y 4 zonas.
- Cortadoras, refinadora, trituradora, prensa y clasificadora con filtros, unidas por cintas que mueven piezas físicas, y un almacén que las guarda sin perder datos. La entrada es verde y la salida, roja.
- Cintas rectas, en curva y entre plantas, un cargador que llena la caja de los vehículos y plazas de aparcamiento, también para remolque, a las que traer los que están vacíos. Lo que una máquina no trabaja la cruza sin parar la línea.
- 4 parcelas con cuadrícula, 14 piezas modulares y 2 naves prediseñadas pagadas con madera refinada.
- Botón «Cargar»: echa a la caja del vehículo la madera cercana; mantenido, carga toda la de alrededor.
- Prima por volumen: cuanta más madera se vende de una vez, más se cobra (hasta un 60 % extra).
- Terreno con relieve, peñascos y arbustos, cielo con nubes que dan sombra y límites del mundo vallados.
- Menú de inicio sobre el propio mundo y pantalla de carga con consejos.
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
