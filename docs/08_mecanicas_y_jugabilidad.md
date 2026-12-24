# Mecánicas y jugabilidad

Aprobado en el bloque 2 (D-013) y priorizado en el bloque 6 (D-019).

- **Bucle de juego:** explorar a pie o en vehículo. Sin misiones, actividades ni progreso.
- **A pie:** caminar, correr, saltar. Colisión con el entorno. Una explosión o un atropello lo tiran al suelo.
- **Salud:** de 0 a 100; tras siete segundos sin daño se recupera sola. La quitan golpes, balas, atropellos y explosiones; chocar con el coche, no. A cero, cámara lenta, rótulo «Eliminado» sobre rojo y, a los cinco segundos, vuelta a la calle junto al centro de salud o médico más próximo de los datos del mapa. Se conservan las armas y se pierde la búsqueda.
- **Policía:** cinco estrellas según los puntos de cada delito (más caro si lo ve un agente o si la víctima lo es). Patrullas que llegan por las calles, persiguen, embisten, se bajan y sacan al jugador de un coche parado. Con 1★ llevan porra; con 2★, porra o pistola eléctrica; con 3★ (o si el jugador saca un arma de fuego), también pistola; después, escopeta, subfusil y fusil, y furgones desde 4★.
- **Conos de visión:** cada agente (42 m, 109°) y cada patrulla (58 m, 92°) solo ve lo que tiene delante y sin muros en medio; a menos de 4 y 6 m lo nota también por detrás. El radar los dibuja recortados por los edificios: azules, y rojos cuando lo tienen a la vista. Fuera de todos ellos las estrellas parpadean y una barra se va llenando; a los 14, 18, 22, 26 o 30 segundos, según las estrellas, se libra del todo. Disparar o causar una explosión a menos de 60 m de un agente delata la posición y reinicia la cuenta.
- **Aturdimiento:** la descarga de la pistola eléctrica policial tira al jugador al suelo 2,8 segundos (también de una moto o una bici, no de un coche); tres porrazos seguidos, dos segundos. Después hay 2,5 segundos de respiro.
- **Detención:** un agente al lado tarda 1,6 segundos en esposarlo si está en el suelo, o si se queda quieto sin atacar ante uno que lleva porra o pistola eléctrica. Una barra con unos grilletes lo avisa; levantarse y echar a correr la interrumpe. Al completarse, rótulo «Detenido» sobre azul y vuelta a la calle junto al punto de policía que recoge OpenStreetMap, al lado del centro de reciclaje. Se conservan las armas y se pierde la búsqueda.
- **Vecinos que se defienden:** cerca de la mitad de los golpeados a mano; los demás huyen. Lo dejan si están malheridos, si el jugador se aleja o si saca un arma de fuego.
- **Pájaros:** palomas que picotean en plazas, aceras y césped y echan a volar con el ruido o si alguien se acerca, y una bandada en el cielo. De noche no hay.
- **Vehículos:** diecinueve, todos conducibles: utilitario, berlina, familiar, todocamino, deportivo, descapotable, clásico, taxi, furgoneta, camioneta, camión, autobús, ciclomotor, escúter, moto, bicicleta, patinete eléctrico, coche patrulla y furgón policial. Cada uno tiene su aceleración, velocidad, agarre, giro y peso (`src/actors/specs.ts`). Nombres y modelos inventados.
- **Reparto:** autobuses y camiones circulan por calles anchas y no aparcan en el barrio; bicicletas y patinetes esperan en la acera.
- **Robo:** se puede tomar cualquier vehículo conducible, aparcado o en circulación.
- **Daños:** abolladuras y humo; sin vida, el vehículo arde cinco segundos y explota. La explosión empuja, daña y puede encender a los de alrededor. Bicicletas y patinetes no explotan.
- **Armas:** puños, bate, pistola, subfusil, escopeta, fusil, lanzacohetes, granada, pistola eléctrica (9 m, un tiro, aturde 4,5 segundos) y porra (tumba 2,4 segundos), todas disponibles desde el principio, con cargador y reserva ilimitada. Se eligen en la rueda (Tab, a cámara lenta), con la rueda del ratón o con 1-9 y 0. Al volante solo pistola y subfusil.
- **Disparos:** los paran edificios, tapias, suelo y la parte de obra de las vallas; las rejas y mallas, no. En la cabeza hacen el triple. Se puede abatir a quien conduce.
- **Reacciones:** peatones que huyen y conductores que aceleran al oír disparos o explosiones.
- **Tráfico y peatones:** pocos, creados y retirados alrededor del jugador. Los peatones se apartan, huyen o caen abatidos (atropello mortal desde unos 45 km/h), sin sangre. Todos son adultos: no hay niños.
- **Persistencia:** ninguna.

**Fuera de esta versión:** misiones, interiores. El taxi y el autobús se conducen desde diciembre de 2026, pero sin pasajeros ni carreras.

**Recortable si hace falta:** bicicleta o patinete, peatones y daño visual, en ese orden propuesto. Las motos no se recortan.

## Controles
WASD mover y conducir; ratón, cámara; F entrar y salir; Mayús correr; Espacio saltar o freno de mano; clic disparar o golpear; clic derecho apuntar; Tab rueda de armas; R recargar; H claxon; T adelantar una hora; I ver los FPS; Esc pausa y mapa.
