---
name: validar
description: "Comprueba que un cambio del juego funciona: compila, ejecuta las pruebas y captura pantallas sin GPU. Úsala después de tocar código, modelos, precios o mapa, y antes de cada commit."
---

1. `tools/pruebas.sh`. Con un filtro va más rápido mientras iteras: `tools/pruebas.sh vehiculo carga`.
2. Si el cambio se ve, captúralo y **mira la imagen**. Guion mínimo:

   ```gdscript
   extends RefCounted
   func run(t):
   	await t.go(-10, 62, 0.0, 0.45, 8)   # x, z, giro, inclinación, distancia
   	Game.player.take_tool("motosierra")
   	await t.wait(0.5)
   	await t.shot("nombre")
   ```

   `tools/captura.sh guion.gd capturas`. Lugares útiles: cabaña (-24, 115), tienda (-10, 98), báscula (17, 104), parcela del Pinar (52, 120), abedular (-112, 6), robledal (-6, -92), secuoyas (112, 4).
3. Si tocaste precios o especies: `godot --headless --path game res://tests/balance.tscn`.
4. Si tocaste física o el número de objetos: `godot --headless --path game --fixed-fps 60 res://tests/stress.tscn`.

Los errores de script no detienen el juego: `pruebas.sh` los cuenta como fallo; no los ignores.

Para una mecánica nueva añade `test_<nombre>` en `game/tests/run_tests.gd`. Usa `check`, `near`, `secs`, `put`, `log_at`, `give_parcel`, y `walk_to`/`button` para simular toques reales. Prueba el comportamiento que nota el jugador.
