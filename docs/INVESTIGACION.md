# Investigación previa

Consultado en diciembre de 2026.

## Motor

- **Godot 4.7.2** (MIT, sin regalías). La 4.8 estable había salido tres semanas antes; se prefirió la rama con mantenimiento acumulado. [Versión 4.7.2](https://gamedev.net/news/5170-maintenance-release-godot-472/) · [Godot 4.8](https://www.linuxcompatible.org/story/godot-48-stable-release-putting-all-the-pieces-together-lands-december-10-2026/)
- **Jolt Physics** viene integrado. [Documentación](https://docs.godotengine.org/en/4.7/tutorials/physics/using_jolt_physics.html) · [Proyecto](https://github.com/godot-jolt/godot-jolt)
- Problemas habituales de física y cómo evitarlos: [guía oficial](https://docs.godotengine.org/en/4.7/tutorials/physics/troubleshooting_physics_issues.html). De ahí salen los márgenes de colisión, las formas simples y no escalar cuerpos.
- **Unity** se descartó: aquí no aporta nada imprescindible y su licencia tiene condiciones.

## Assets

*(Desde la 0.8 los personajes y la vegetación son propios; KayKit ya no se usa.)* Kenney, Quaternius y KayKit son las fuentes CC0 más coherentes para el estilo pedido. Se eligió KayKit para los personajes porque sus animaciones ya incluyen talar y trabajar con herramientas. No había vehículos, sierras ni máquinas madereras del mismo estilo, así que se modelaron por código. Ver [ASSETS.md](ASSETS.md).

## Asistencia con IA

- Existe un MCP genérico para Godot, [`@coding-solo/godot-mcp`](https://mcpservers.org/servers/Coding-Solo/godot-mcp) (MIT), que abre el editor y ejecuta proyectos.
- Se escribió uno propio (`tools/mcp/servidor.py`, sin dependencias) porque hacía falta probar, capturar sin GPU, simular la economía y exportar. Pueden convivir.
