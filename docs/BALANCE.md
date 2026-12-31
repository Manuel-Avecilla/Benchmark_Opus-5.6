# Equilibrio económico

Todos los valores están en `game/src/core/db.gd`. Esta tabla la genera la simulación `res://tests/balance.tscn` a partir de esos precios y de los árboles reales del mapa. Supone un jugador tranquilo: 7 s entre árboles, 7 s por pieza cargada, 42 % de la caja aprovechado y 15 % de imprevistos. **No está contrastada con jugadores reales.**

| Etapa | Monedas/min | Objetivo | Coste | Minutos | Acumulado |
|---|---|---|---|---|---|
| A pie, hacha vieja | 17 | Hacha de acero | 120 | 7 | 0 h 07 |
| A pie, hacha de acero | 18 | Camioneta | 380 | 21 | 0 h 28 |
| Camioneta en el pinar | 32 | Abedular, Parcela del Pinar | 950 | 30 | 0 h 58 |
| Camioneta en el abedular | 67 | Hacha forestal, Cortadora y 4 cintas | 1860 | 28 | 1 h 26 |
| Abedular con cortadora | 91 | Motosierra, Robledal, Refinadora, Almacén | 7800 | 86 | 2 h 52 |
| Robledal, motosierra y refinado | 328 | Camión, Segunda línea, Planos | 13720 | 42 | 3 h 34 |
| Robledal con camión | 388 | Motosierra pro, Cortadora XL, Secuoyas | 44000 | 113 | 5 h 27 |
| Secuoyas con camión | 1826 | Camión grúa, Parcela de las Secuoyas | 105000 | 57 | 6 h 25 |

## Reglas

- **Valor** = volumen × precio de la especie × multiplicador del producto × calidad.
- Los trozos de menos de 1,2 m pierden hasta un 45 %: cortar en rodajas no compensa.
- Cadena completa: cortar (rinde 0,80) y refinar (0,90) multiplica por 3 el valor del tronco.
- Las ramas valen el 60 % por m³ y, hechas briquetas, casi 2 veces el precio base.
- Demoler una máquina devuelve su precio íntegro; una pieza de construcción, la mitad de la madera. Así reorganizar la fábrica no castiga.
- Cada zona exige volumen vendido, una herramienta suficiente y dinero, para que el acceso llegue cuando se puede aprovechar.

## Al cambiar precios

1. Edita `db.gd`.
2. `godot --headless --path game res://tests/balance.tscn`
3. Referencia: la primera herramienta antes de 10 min y la camioneta antes de 30. Ninguna etapa debería pasar de 2 h.
