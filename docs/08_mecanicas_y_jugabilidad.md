# Mecánicas y jugabilidad

Aprobado en el bloque 2 (D-013) y priorizado en el bloque 6 (D-019).

- **Bucle de juego:** explorar a pie o en vehículo. Sin misiones, actividades ni progreso.
- **A pie:** caminar, correr, saltar. Colisión con el entorno. Sin salud ni muerte.
- **Vehículos:** diecisiete, todos conducibles: utilitario, berlina, familiar, todocamino, deportivo, descapotable, clásico, taxi, furgoneta, camioneta, camión, autobús, ciclomotor, escúter, moto, bicicleta y patinete eléctrico. Cada uno tiene su aceleración, velocidad, agarre, giro y peso (`src/actors/specs.ts`). Nombres y modelos inventados.
- **Reparto:** autobuses y camiones circulan por calles anchas y no aparcan en el barrio; bicicletas y patinetes esperan en la acera.
- **Robo:** se puede tomar cualquier vehículo conducible, aparcado o en circulación.
- **Daños:** abolladuras y humo en coches, sin explosiones.
- **Tráfico y peatones:** pocos, creados y retirados alrededor del jugador. Los peatones se apartan o caen, sin sangre.
- **Persistencia:** ninguna.

**Fuera de esta versión:** policía, armas, combate, misiones, interiores. El taxi y el autobús se conducen desde diciembre de 2026, pero sin pasajeros ni carreras.

**Recortable si hace falta:** bicicleta o patinete, peatones y daño visual, en ese orden propuesto. Las motos no se recortan.

## Controles
WASD mover y conducir; ratón, cámara; F entrar y salir; Mayús correr; Espacio saltar o freno de mano; H claxon; T adelantar una hora; I ver los FPS; Esc pausa y mapa.
