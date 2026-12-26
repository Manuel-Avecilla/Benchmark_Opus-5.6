# Control de calidad

## Fidelidad (propuesta)
1. **Geométrica, automática:** superponer el mapa generado a los datos de origen y medir desviaciones.
2. **Completitud, automática:** cada huella y calle de origen debe tener su equivalente en el juego.
3. **Reconocimiento, humana:** el usuario no hará esta revisión (bloque 1). Se sustituye por comparar capturas con imágenes abiertas del mismo punto, donde existan. Es una garantía más débil.

Tolerancias: se propondrán en la investigación, según la precisión de las fuentes.

## Regla de cierre
Nada se marca como terminado sin haberse implementado y comprobado en el navegador. Una escena 3D que funciona no equivale a una reconstrucción fiel.

## Pruebas automáticas
- `tools/verify.py`: huellas, calles, desfase y relieve frente a las fuentes, y que cada promoción y cada pieza de edificio singular esté en su sitio; aceras en los bordes de calle, muros que cortan un paso, cierres que pisan la calzada, extremos de muro sueltos y coches aparcados mal puestos.
  - Hoy termina sin error, justo en el máximo: 10 huellas cubiertas menos del 90 %. Hasta la ampliación de los límites fallaba con 13. Las que quedan son sobre todo macizos sustituidos a propósito por casas sueltas (D-140) o están fuera del límite. El Hielotrón no cuenta: está derribado.
  - `smoke.mjs` comprueba además los límites: golf y Hielotrón dentro, universidad fuera, contorno sin esquinas, ninguna calle abierta al salir y partida y policía en mitad del golf.
- `tests/editor.mjs` usa el editor con ratón y teclado: calles, aparcamiento, muros y huecos, suelo, goma, pincel y sus figuras, mover calles, fachadas, mover y recortar edificios, limpiar, deshacer hasta el mapa original, guardar y abrir el fichero, probar y recargar.
- `tests/obras.mjs` prueba el resto del editor: alto, giro, elevación y derribo de edificios, alto de muros, acortar, alargar, dividir y unir calles, plazas sueltas, hierba y tonos. Cada cambio se deshace y se comprueba que el mapa vuelve a ser el original.
- `tests/figuras.mjs` prueba tejados, giro de calles, bancos y papeleras, pegatinas, vados y pasos elevados con su altura, y el taller: crear, colocar, cambiar, exportar, importar y rechazar un fichero que no vale.
- `npm test`: cinco pruebas, `tests/smoke.mjs` (mapa y vehículos), `tests/action.mjs` (acción) y las tres del editor. La primera: intro de 30 segundos, comienzo junto al cartel, aparcamientos llenos, carga, caminar, muros, subir y bajar, conducir, límite del mapa, tráfico, peatones y cruce de puentes y de la pasarela del metro, por encima y por debajo; luces solo de noche, paso del tiempo, descampados con hierba y sin muros, vecinos distintos, los diecinueve vehículos (coger, acelerar, girar, frenar y bajar) y la interfaz (letra cargada, iconos presentes y sin emojis), las armas que matan, muros que cubren, vehículos que arden y explotan, conductor abatido, protagonista despedido y rueda de armas; mobiliario de las capturas y pantallas acústicas que cierran el paso; patios, piscinas y equipamiento de las pistas. La segunda: los cinco niveles de búsqueda, que la policía llega y ataca, que se la despista, muerte y reaparición, detención (y zafarse), aturdimiento, pistola eléctrica y porra, conos de visión, dinero, tienda, cerraduras y alarmas, choques, controles, bucle de la música, robo por la espalda, blindados, estamina, vecinos que se defienden, palomas, movimiento continuo a 144 Hz y que cada motor y cada arma suenan distinto sin saturar.

**Personas, medido en el navegador:** la suela queda a menos de 1,5 cm del suelo al estar de pie y al andar, y el pie apoyado retrocede entre el 102 y el 107 % (mediana) de lo que avanza el cuerpo.

**Sonido:** medido en un contexto fuera de línea (nivel, graves y duración), no escuchado.

**Sin comprobar:** FPS en equipo real, cómo suena de verdad y Firefox.
