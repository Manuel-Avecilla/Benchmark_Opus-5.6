# Diseño del mundo

Aprobado en el bloque 1 (decisiones D-005 a D-012).

## Extensión
- **Dentro:** Montequinto, Condequinto, Olivar de Quintos, Residencial Sevilla-Golf, Real Club de Golf de Sevilla y polígono Fuentequintillo, con el solar del Hielotrón (D-164).
- **Fuera:** Universidad Pablo de Olavide y Entrenúcleos.
- **Borde:** barrera invisible con paisaje visible detrás. Al norte sigue la orilla sur del canal del Bajo Guadalquivir. El resto va por campo, separado de las calles, y sin esquinas. Donde una calle sale del mapa hay una valla de corte (D-166).
- **Trazado:** `PLAYABLE` en `tools/config.py`, 8,0 km² (antes 6,0), dibujado sobre la ortofoto.
- **Hielotrón:** dentro, pero solo queda la solera: OSM lo da por ruina y la ortofoto lo muestra derribado (D-167).

## Niveles de fidelidad
| Nivel | Se aplica a | Tratamiento |
|---|---|---|
| A | Edificio España, C.C. Cinequinto, Mercado de Abastos | Modelo específico, sujeto a encontrar referencias |
| B | Centro de Montequinto (Avenida de Europa, Avenida Montequinto y entorno; límite por trazar) | Volumen real; fachada, color y bajos revisados donde haya imagen abierta |
| C | Resto | Volumen real y fachada procedural según tipología |

La posición y la planta son reales en los tres. Lo aproximado se marca como tal en los datos.

## Otras reglas
- Época actual.
- Relieve real a partir de datos de elevación.
- Metro: exterior de las estaciones en su sitio, sin acceso.
- Nombres reales; comercios con rótulo propio y sin logotipos.

## Autocaravanas

Seis, inventadas, en suelo que los datos dan como descampado: junto a Avenida Madre Paula Montalt, Calle Fernando de Magallanes, Calle Albatros, la SE-9019, Calle Azafrán y una vía de servicio al suroeste. Se eligieron por estar cerca del límite del mapa, ser llanas (menos de 0,4 m de desnivel), sin árboles a menos de 6 m ni muros a menos de 8 y con una calle a la vista a menos de 70 m. No representan nada que exista allí.
