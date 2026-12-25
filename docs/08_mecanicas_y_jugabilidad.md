# Mecánicas y jugabilidad

Aprobado en el bloque 2 (D-013) y priorizado en el bloque 6 (D-019).

- **Bucle de juego:** explorar a pie o en vehículo. Sin misiones, actividades ni progreso.
- **A pie:** caminar, correr, saltar. Colisión con el entorno. Una explosión o un atropello lo tiran al suelo.
- **Salud:** de 0 a 100; tras siete segundos sin daño se recupera sola. La quitan golpes, balas, atropellos, explosiones y choques. A cero, cámara lenta, rótulo «Eliminado» sobre rojo y, a los cinco segundos, vuelta a la calle junto al centro de salud o médico más próximo de los datos del mapa. Se conservan las armas y se pierde la búsqueda.
- **Choques:** por debajo de unos 25 km/h de golpe no pasa nada; a partir de ahí quitan vida según la fuerza. En coche, desde unos 70 km/h puede salir por el parabrisas, y hacia los 115 sale siempre; de una moto o una bici sale despedido con cualquier choque serio. Puede quedar eliminado.
- **Estamina:** de 0 a 100. Correr la agota en unos doce segundos; saltar y pedalear fuerte también gastan. Al agotarse hay que ir al paso hasta recuperar un 30 %; se recupera en unos seis segundos.
- **Dinero:** se empieza sin nada y se conserva al caer o al ser detenido, pero no al empezar una partida nueva. Cada vecino lleva entre 15 y 120 €, y los agentes y vigilantes, entre 60 y 150.
- **Robar por la espalda:** a menos de 1,7 m y por detrás, mantener E durante 1,1 segundos. Uno de cada cuatro se da cuenta y grita, y corriendo se enteran siempre: eso sube la búsqueda. Si lo ve un agente, también. No se puede robar dos veces a la misma persona ni a agentes.
- **Muertos:** sueltan lo que llevaban en fajos que se recogen al pasar, a pie o en coche, y duran 90 segundos.
- **Furgón blindado «Tunsagur»:** circula uno de vez en cuando por las calles anchas y sale en el radar. Las balas no abren las puertas: hace falta una explosión justo detrás (granada o cohete). Entonces suelta entre 2.400 y 4.000 € y se bajan dos vigilantes armados. Vale tres estrellas.
- **Autocaravanas:** seis, señaladas en el mapa; la más cercana, siempre en el borde del radar. Con el tiempo parado se elige con la rueda del ratón o W y S y se compra con clic. Precios en `src/actors/weapons.ts`: de 80 € (bate) a 5.000 € (lanzacohetes). Las granadas van por unidades, a 150 €.
- **Policía:** cinco estrellas según los puntos de cada delito (más caro si lo ve un agente o si la víctima lo es). Patrullas que llegan por las calles, persiguen, embisten, se bajan y sacan al jugador de un coche parado. Con 1★ llevan porra; con 2★, porra o pistola eléctrica; con 3★ (o si el jugador saca un arma de fuego), también pistola; después, escopeta, subfusil y fusil, y furgones desde 4★.
- **Persecución:** una patrulla a más de 105 m que ya no lo ve deja su puesto a otra que sale de una calle cercana, a ser posible por delante. Durante cuatro segundos la radio lo sigue situando y después se le busca hacia donde iba. Desde 3★, si va deprisa en coche, a veces hay un control: patrullas cruzadas más adelante, con los agentes fuera. Mientras dura suena la música, más apagada cuando le pierden la pista.
- **Conos de visión:** cada agente (45 m, 109°) y cada patrulla (64 m, 94°) solo ve lo que tiene delante y sin muros en medio; a menos de 4,5 y 7 m lo nota también por detrás. El radar los dibuja recortados por los edificios: azules, y rojos cuando lo tienen a la vista. Fuera de todos ellos las estrellas parpadean y una barra se va llenando; a los 22, 28, 35, 43 o 52 segundos, según las estrellas, se libra del todo. Disparar o causar una explosión a menos de 60 m de un agente delata la posición y reinicia la cuenta.
- **Aturdimiento:** la descarga de la pistola eléctrica policial tira al jugador al suelo 2,8 segundos (también de una moto o una bici, no de un coche); tres porrazos seguidos, dos segundos. Después hay 2,5 segundos de respiro.
- **Detención:** un agente al lado tarda 1,6 segundos en esposarlo si está en el suelo, o si se queda quieto sin atacar ante uno que lleva porra o pistola eléctrica. Una barra con unos grilletes lo avisa; levantarse y echar a correr la interrumpe. Al completarse, rótulo «Detenido» sobre azul y vuelta a la calle junto al punto de policía que recoge OpenStreetMap, al lado del centro de reciclaje. Se conservan las armas y se pierde la búsqueda.
- **Vecinos que se defienden:** cerca de la mitad de los golpeados a mano; los demás huyen. Lo dejan si están malheridos, si el jugador se aleja o si saca un arma de fuego.
- **Pájaros:** palomas que picotean en plazas, aceras y césped y echan a volar con el ruido o si alguien se acerca, y una bandada en el cielo. De noche no hay.
- **Vehículos:** veinte, todos conducibles: utilitario, berlina, familiar, todocamino, deportivo, descapotable, clásico, taxi, furgoneta, camioneta, camión, autobús, ciclomotor, escúter, moto, bicicleta, patinete eléctrico, coche patrulla, furgón policial y furgón blindado. Cada uno tiene su aceleración, velocidad, agarre, giro y peso (`src/actors/specs.ts`). Nombres y modelos inventados.
- **Reparto:** autobuses y camiones circulan por calles anchas y no aparcan en el barrio; bicicletas y patinetes esperan en la acera.
- **Robo:** se puede tomar cualquier vehículo. Los que circulan llevan las llaves puestas. Los coches aparcados están cerrados: sin ganzúa se rompe la ventanilla (0,6 s) y se hace el puente (2,4 s); con ella se abren sin romper nada (1,7 s) y el puente es más corto. A las motos solo se les hace el puente.
- **Alarmas:** las llevan siete de cada diez coches. Saltan al romper la ventanilla, con un golpe, un disparo o una explosión, y a veces al forzar el maletero. Duran 22 segundos o hasta arrancar, y cuestan una estrella si las provoca el robo.
- **Locales de comida:** PepePizza (calle Asís con Venecia) y PacoBurger (edificio Metroquinto), señalados en el radar y en el mapa. Se entra andando y se pide en el mostrador con E.

| Comida | Precio | Salud al momento | Tope de salud | Tope de estamina | Duración |
|---|---|---|---|---|---|
| Pizza | 9 € | completa | +50 | +50 | 3 min |
| Hamburguesa | 7 € | +90 | +30 | +30 | 2 min |
| Refresco | 2 € | +10 | — | +50 | 1 min |

  Todas rellenan la estamina, y mientras dura el efecto se recupera antes. Las barras se alargan y debajo sale el tiempo que queda. Al acabar, lo que sobra baja poco a poco. Se pierde al caer o ser detenido.
- **Mercao:** supermercado junto a la avenida Enrique de Ribera. En la caja 1 se venden bocadillos (4 €: salud +60 al momento, topes +20, 2 min), manzanas (1 €: salud +25, tope de estamina +20, 1 min) y el refresco a 1 €.
- **Los Lili:** supermercado de la calle Numa. En la caja 1 se venden napolitanas de chocolate (2 €: salud +30 al momento, tope de salud +10 y de estamina +40, 90 s), manzanas y el refresco a 1 €. Se atraca como Mercao.
- **Menos:** supermercado de la calle Genciana. En la caja 1 se venden gazpacho (2 €: salud +30 al momento, tope de estamina +50, 90 s), manzanas y el refresco a 1 €. Se atraca como Mercao.
- **Damas Pizza:** pizzería de la avenida de Europa. Vende pizza, refresco y fichas de queso (5 €: salud +50 al momento, tope de salud +20 y de estamina +40, 2 min). Ofrece turnos de reparto como PepePizza y PacoBurger, con uniforme azul y moto blanca.
- **Atracos:** dentro de un local, con un arma de fuego o la pistola eléctrica, mantener el botón derecho apuntando a quien atiende. Levanta las manos y en 3,5 segundos suelta el dinero ante el mostrador; un tiro lo acelera. PepePizza da de 180 a 320 €, Damas Pizza de 200 a 340 €, PacoBurger de 220 a 380 € y Mercao, Los Lili y Menos de 500 a 850 €. Salta la alarma y son dos estrellas. Si se le deja de apuntar dos segundos, no da nada y avisa a la policía. Al salir, el local baja la persiana cinco minutos: no se puede entrar, comprar ni trabajar, en el mapa sale apagado y en la puerta se lee cuánto falta.
- **Banco Beibi:** en la esquina de la avenida de los Pinos. No vende nada. En la ventanilla se atraca como en los demás locales, pero da de 1.400 a 2.300 € y tres estrellas. Los cajeros automáticos, tres dentro y dos en la fachada, se revientan a tiros, con granada o con cohete: cinco balas de pistola y sueltan de 300 a 650 €. Suena la alarma y la policía se entera. Si es uno de dentro, todos levantan las manos y el banco cierra al salir el jugador. Queda destrozado cinco minutos y no lo arreglan con el jugador cerca. Ni la pistola eléctrica ni los golpes les hacen nada.
- **Banco La Caka:** en el chaflán de la glorieta Tácito. Funciona igual que Beibi y da lo mismo. Tiene dos cajeros dentro y cinco en la calle: dos en el chaflán, uno hacia la avenida de Montequinto y dos hacia la calle Graciano.
- **Reparto:** en el mostrador de PepePizza y PacoBurger, «Repartir a domicilio». El jugador se pone el uniforme, tiene la moto en la puerta y cuatro clientes señalados en el mapa, con el GPS hacia el siguiente. Se entrega a pie con E, en cualquier orden. La paga, 15 € por entrega y 3 € por cada 100 metros de ruta, se sabe antes de aceptar y llega al dejar la moto donde estaba. Se puede dejar en el mostrador, sin cobrar.
- **GPS:** con M se abre el mapa; un clic marca el destino, o el lugar señalado que haya debajo, y otro clic sobre la señal, o el botón derecho, lo quita. La ruta se pinta en el radar y encima sale la próxima maniobra con su distancia y su calle. Si te sales, se recalcula; al llegar, se borra con un aviso sonoro.
- **Ganzúa y maleteros:** se compra una vez, por 200 €, en las autocaravanas. Detrás de un coche sin conductor, mantener E 2,2 segundos. Uno de cada tres está vacío; los demás llevan de 20 a 180 €, y uno de cada diez, entre 300 y 700.
- **Daños:** abolladuras y humo; sin vida, el vehículo arde cinco segundos y explota. La explosión empuja, daña y puede encender a los de alrededor. Bicicletas y patinetes no explotan.
- **Armas:** puños, bate, pistola, subfusil, escopeta, fusil, lanzacohetes, granada, pistola eléctrica (9 m, un tiro, aturde 4,5 segundos) y porra (tumba 2,4 segundos), que hay que comprar (menos los puños), con cargador y reserva ilimitada, salvo las granadas. Se eligen en la rueda (Tab, a cámara lenta), con la rueda del ratón o con 1-9 y 0. Al volante solo pistola y subfusil.
- **Disparos:** los paran edificios, tapias, suelo y la parte de obra de las vallas; las rejas y mallas, no. En la cabeza hacen el triple. Se puede abatir a quien conduce.
- **Reacciones:** peatones que huyen y conductores que aceleran al oír disparos o explosiones.
- **Tráfico y peatones:** pocos, creados y retirados alrededor del jugador. Los peatones se apartan, huyen o caen abatidos (atropello mortal desde unos 45 km/h), sin sangre. Todos son adultos: no hay niños.
- **Persistencia:** ninguna.

**Fuera de esta versión:** misiones y más interiores que los dos locales de comida y el supermercado. El taxi y el autobús se conducen desde diciembre de 2026, pero sin pasajeros ni carreras.

**Recortable si hace falta:** bicicleta o patinete, peatones y daño visual, en ese orden propuesto. Las motos no se recortan.

## Controles
WASD mover y conducir; ratón, cámara; F entrar y salir; Mayús correr; Espacio saltar o freno de mano; clic disparar o golpear; clic derecho apuntar o atracar; Tab rueda de armas; R recargar; E comprar, pedir comida, trabajar, entregar o robar por la espalda; H claxon; T adelantar una hora; I ver los FPS; M mapa y destino del GPS; Esc pausa y mapa.
