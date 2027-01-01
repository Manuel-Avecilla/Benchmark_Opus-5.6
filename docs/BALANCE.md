# Equilibrio económico

Todos los valores están en `game/src/core/db.gd`. Esta tabla la genera la simulación `res://tests/balance.tscn` a partir de esos precios y de los árboles reales del mapa. Supone un jugador tranquilo: 7 s entre árboles, 7 s por pieza movida a mano y 3 s con el botón de cargar, 60 % de la caja aprovechado (con la carga asomando 30 cm) y 15 % de imprevistos. **No está contrastada con jugadores reales.**

| Etapa | Monedas/min | Objetivo | Coste | Minutos | Acumulado |
|---|---|---|---|---|---|
| A pie, hacha vieja | 15 | Hacha de acero | 120 | 8 | 0 h 07 |
| A pie, hacha de acero | 17 | Camioneta | 360 | 22 | 0 h 29 |
| Camioneta en el pinar | 51 | Abedular, Parcela del Pinar | 950 | 19 | 0 h 47 |
| Camioneta en el abedular | 105 | Hacha forestal, Cortadora y 4 cintas | 1860 | 18 | 1 h 05 |
| Abedular con cortadora | 133 | Motosierra, Robledal, Refinadora, Almacén | 7800 | 58 | 2 h 04 |
| Robledal, motosierra y refinado | 395 | Camión, Segunda línea, Planos | 13720 | 35 | 2 h 38 |
| Robledal con camión | 693 | Motosierra pro, Cortadora XL, Secuoyas | 44000 | 64 | 3 h 42 |
| Secuoyas con camión | 2773 | Camión grúa, Parcela de las Secuoyas | 105000 | 38 | 4 h 20 |

## Prima por volumen

Vender mucha madera de una vez paga un extra sobre el valor de las piezas. Los escalones están en `DB.bulk`: +5 % desde 0,4 m³, +10 % desde 0,8, +15 % desde 1,5, +22 % desde 3, +30 % desde 6, +40 % desde 10, +50 % desde 16 y +60 % desde 24. Cuenta toda la madera de la báscula, incluida la del convoy. Cada mejora de transporte alcanza un escalón mayor:

| Transporte | Carga típica (m³) | Prima |
|---|---|---|
| Camioneta | 2.2 | +15 % |
| Camioneta + Remolque ligero | 4.4 | +22 % |
| Camión maderero | 10.2 | +40 % |
| Camión maderero + Remolque maderero | 20.7 | +50 % |
| Camión grúa | 12.3 | +40 % |
| Camión grúa + Góndola forestal | 27.9 | +60 % |

## Remolques

| Convoy | Zona | Monedas/min sin remolque | Con remolque | Precio | Se amortiza en |
|---|---|---|---|---|---|
| Camioneta + Remolque ligero | Abedular Dorado | 105 | 126 | 160 | 8 min |
| Camión maderero + Remolque maderero | Robledal Viejo | 693 | 781 | 1200 | 14 min |
| Camión grúa + Góndola forestal | Valle de las Secuoyas | 2900 | 3710 | 9000 | 11 min |

## Reglas

- **Valor** = volumen × precio de la especie × multiplicador del producto × calidad, más la prima por volumen de la venta.
- Los trozos de menos de 1,2 m pierden hasta un 45 %: cortar en rodajas no compensa.
- Cadena completa: cortar (rinde 0,80) y refinar (0,90) multiplica por 3 el valor del tronco.
- Las ramas valen el 60 % por m³ y, hechas briquetas, casi 2 veces el precio base.
- Lo que da comodidad no se exige en ninguna etapa y por eso no entra en la simulación: curva 120, cinta entre plantas 180, cargador 350, planos de aparcamiento 500, cada plaza 300 y cada plaza XL 550.
- Un vehículo solo se trae al aparcamiento si va vacío: el viaje con carga sigue siendo el trabajo que se paga.
- Demoler una máquina devuelve su precio íntegro; una pieza de construcción, la mitad de la madera. Así reorganizar la fábrica no castiga.
- Cada zona exige volumen vendido, una herramienta suficiente y dinero, para que el acceso llegue cuando se puede aprovechar.

## Al cambiar precios

1. Edita `db.gd`.
2. `godot --headless --path game res://tests/balance.tscn`
3. Referencia: la primera herramienta antes de 10 min y la camioneta antes de 30. Ninguna etapa debería pasar de 2 h.
