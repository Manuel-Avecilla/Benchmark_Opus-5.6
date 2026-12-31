# Equilibrio económico

Todos los valores están en `game/src/core/db.gd`. Esta tabla la genera la simulación `res://tests/balance.tscn` a partir de esos precios y de los árboles reales del mapa. Supone un jugador tranquilo: 7 s entre árboles, 7 s por pieza cargada, 42 % de la caja aprovechado y 15 % de imprevistos. **No está contrastada con jugadores reales.**

| Etapa | Monedas/min | Objetivo | Coste | Minutos | Acumulado |
|---|---|---|---|---|---|
| A pie, hacha vieja | 15 | Hacha de acero | 120 | 8 | 0 h 07 |
| A pie, hacha de acero | 17 | Camioneta | 360 | 22 | 0 h 29 |
| Camioneta en el pinar | 29 | Abedular, Parcela del Pinar | 950 | 33 | 1 h 02 |
| Camioneta en el abedular | 72 | Hacha forestal, Cortadora y 4 cintas | 1860 | 26 | 1 h 27 |
| Abedular con cortadora | 98 | Motosierra, Robledal, Refinadora, Almacén | 7800 | 80 | 2 h 47 |
| Robledal, motosierra y refinado | 330 | Camión, Segunda línea, Planos | 13720 | 42 | 3 h 29 |
| Robledal con camión | 396 | Motosierra pro, Cortadora XL, Secuoyas | 44000 | 111 | 5 h 20 |
| Secuoyas con camión | 1722 | Camión grúa, Parcela de las Secuoyas | 105000 | 61 | 6 h 21 |

## Remolques

| Convoy | Zona | Monedas/min sin remolque | Con remolque | Precio | Se amortiza en |
|---|---|---|---|---|---|
| Camioneta + Remolque ligero | Abedular Dorado | 72 | 76 | 160 | 42 min |
| Camión maderero + Remolque maderero | Robledal Viejo | 396 | 408 | 1200 | 96 min |
| Camión grúa + Góndola forestal | Valle de las Secuoyas | 1818 | 1936 | 9000 | 77 min |

Ahorran viajes, no carga: por eso el aumento es moderado y su precio también.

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
