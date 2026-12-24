# Control de calidad

## Fidelidad (propuesta)
1. **Geométrica, automática:** superponer el mapa generado a los datos de origen y medir desviaciones.
2. **Completitud, automática:** cada huella y calle de origen debe tener su equivalente en el juego.
3. **Reconocimiento, humana:** el usuario no hará esta revisión (bloque 1). Se sustituye por comparar capturas con imágenes abiertas del mismo punto, donde existan. Es una garantía más débil.

Tolerancias: se propondrán en la investigación, según la precisión de las fuentes.

## Regla de cierre
Nada se marca como terminado sin haberse implementado y comprobado en el navegador. Una escena 3D que funciona no equivale a una reconstrucción fiel.

## Pruebas automáticas
- `tools/verify.py`: huellas, calles, desfase y relieve frente a las fuentes, y que cada promoción y cada pieza de edificio singular esté en su sitio; aceras en los bordes de calle, muros que cortan un paso y coches aparcados mal puestos.
- `npm test`: intro de 30 segundos, comienzo junto al cartel, aparcamientos llenos, carga, caminar, muros, subir y bajar, conducir, límite del mapa, tráfico, peatones y cruce de puentes y de la pasarela del metro, por encima y por debajo; luces solo de noche, paso del tiempo, descampados con hierba y sin muros, vecinos distintos, los diecisiete vehículos (coger, acelerar, girar, frenar y bajar) y la interfaz (letra cargada, iconos presentes y sin emojis), las ocho armas, muros que cubren, vehículos que arden y explotan, conductor abatido, protagonista despedido y rueda de armas; mobiliario de las capturas y pantallas acústicas que cierran el paso; patios, piscinas y equipamiento de las pistas.

**Personas, medido en el navegador:** la suela queda a menos de 1,5 cm del suelo al estar de pie y al andar, y el pie apoyado retrocede entre el 102 y el 107 % (mediana) de lo que avanza el cuerpo.

**Sin comprobar:** FPS en equipo real, sonido y Firefox.
