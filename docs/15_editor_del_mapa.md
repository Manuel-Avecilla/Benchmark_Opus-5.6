# Editor del mapa

Modo desarrollador para pulir el mapa a mano. Se abre desde el menú inicial, en «Editor del mapa».

![El editor con una calle seleccionada](img/editor.jpg)

## Cómo se trabaja
1. Busca la zona: escribe el nombre de una calle arriba o muévete con el ratón.
2. Enciende «Foto aérea» y, si quieres calcar, marca «Ocultar edificios y árboles» y pulsa «Planta».
3. Edita. Lo que ves es lo que se juega: no hay que recompilar nada.
4. «Probar aquí» te deja en la calle en ese punto. En la pausa está «Volver al editor».
5. «Guardar fichero» descarga `edits.json`.

Los cambios se guardan solos en tu navegador, pero **solo en ese navegador**. Para que formen parte del juego, el fichero descargado tiene que sustituir a `public/edits.json` en el repositorio.

## Herramientas
| Tecla | Herramienta | Qué hace |
|---|---|---|
| 1 | Seleccionar | Mover, dar forma, cambiar de tipo, duplicar o borrar cualquier muro, árbol, mueble o zona. Los coches sueltos solo se borran. Un edificio abre su ficha |
| G | Borrar | Un clic quita lo que se marca en rojo: un muro entero o solo su tramo, un coche o toda su fila con las rayas, un árbol, un mueble o una zona. Arrastrando se pasa una goma del ancho que elijas, que corta los muros por donde toca |
| 2 | Calles | Mover la calle a un lado, anchura de la calzada, acera y aparcamiento de cada lado (A y B), sentido, quitar la calle o trazar una nueva. «Aplicar a toda la calle» copia las medidas a los demás tramos |
| B | Pincel | Pinta el suelo a mano, en línea recta, en rectángulo o solo su perímetro, con punta redonda o cuadrada: acera, asfalto, césped y los demás, con el modelo de baldosa que elijas. «Original» devuelve el suelo del mapa |
| 3 | Suelo | Pinta una zona, o una franja de ancho fijo, de acera, asfalto, césped, albero, plaza, carril bici… |
| 4 | Muros | Diecisiete cerramientos, con puertas y portones |
| 5 | Abrir hueco | Quita el trozo de muro entre dos clics |
| 6 | Aparcar | Fila en línea, en batería o en ángulo sobre un bordillo, o explanada entera |
| 7 | Árboles | Quince especies, de una en una o en hilera |
| 8 | Mobiliario | Contenedores, farolas, bancos, señales, juegos… |
| 9 | Marcas viales | Líneas y pasos de peatones |
| T | Edificios | Pone a un edificio, o a una sola pared, otra fachada, ventanas, bajo, terrazas, colores o cubierta de las que ya hay en el juego. También lo mueve, le da otra forma o lo recorta |
| 0 | Limpiar zona | Vacía lo que elijas dentro de un contorno, o lo devuelve al original |

## Pincel
- **Qué pinta:** a mano, línea, rectángulo lleno o perímetro. En las tres figuras se arrastra de un extremo al otro y se ven las medidas. Con Mayús, la línea sale a escuadra y el rectángulo, cuadrado.
- **Punta:** redonda o cuadrada. La cuadrada deja las esquinas en ángulo recto.
- **Lados según:** la punta cuadrada y los rectángulos se alinean con la calle más próxima o con la vista.

## Mover una calle
- Selecciona la calle y arrastra el rombo del centro, o usa el mando «Mover»: positivo hacia el lado A, negativo hacia el B, hasta 8 metros.
- **Todo el tramo / Solo aquí:** mueve la calle entera entre dos cruces, o solo unos 18 metros a cada lado del punto elegido.
- **Las aceras se ajustan / Van con ella:** la acera de un lado gana lo que pierde la del otro, o las dos conservan su ancho y se desplazan.
- Si la calle continúa tras el cruce, vuelve poco a poco a su sitio para enlazar. Si la continuación también se ha movido, se encuentran a medias.
- El tráfico, las marcas viales, los coches aparcados y el mobiliario y los árboles de la acera van con la calle, salvo en los cruces.

## Edificios
![Cambio de fachada de un bloque](img/editor_fachadas.jpg)

- **Modelos:** la fachada completa de una promoción o de un edificio del juego. Quita lo que hubieras cambiado antes en ese edificio, salvo la cubierta.
- **Plantas altas, Planta baja y Terrazas:** 59 texturas. En un edificio de una planta solo hay «Fachada».
- **Solo esta pared:** afecta a las paredes del edificio que miran hacia el mismo lado que la elegida.
- **Copiar a otros:** cada clic pone el mismo aspecto a otro edificio, hasta pulsar Esc.
- **Aplicar a la promoción:** lo mismo, de una vez, a todas las casas que comparten estilo.

### Sitio y forma
![Recorte de un edificio](img/editor_forma.jpg)

- **Mover:** arrastra el edificio. Con Mayús va en la dirección de sus muros. Los áticos y volúmenes que tiene encima van con él.
- **Deformar:** arrastra un cuadrado para llevar una esquina, o un círculo para llevar la pared entera en paralelo. Con «Crean una esquina», los círculos añaden una. Supr borra la esquina elegida.
- **Recortar con una línea:** márcala punto a punto sobre la cubierta, de una pared a otra. Se quita el trozo pequeño, marcado en rojo; «Quedarse con el otro trozo» lo cambia.
- El tejado se rehace con la misma pendiente, los rótulos siguen a su fachada y, donde dos casas se separan, queda un muro ciego.
- «Devolver a su sitio y forma» respeta el aspecto que le hayas puesto; «Volver al original» lo quita todo.

## Controles
| Acción | Control |
|---|---|
| Moverse / girar / acercarse | Arrastrar el fondo o W A S D / botón derecho o Q E / rueda |
| Planta / foto aérea | P / F |
| Línea recta / sin ajustar | Mayús / Alt mientras trazas |
| Terminar / quitar el último punto / cancelar | Doble clic o Intro / Retroceso o clic derecho / Esc |
| Ancho del pincel y de la goma | + y −, o Mayús y rueda |
| Pincelada recta | Mayús al arrastrar, o Mayús y clic para seguir desde la última |
| Girar un mueble / borrar / duplicar | R / Supr / Ctrl+D |
| Deshacer / rehacer / guardar | Ctrl+Z / Ctrl+Y / Ctrl+S |

## Límites
- No se cambia la altura de los edificios ni el texto de sus rótulos, y no se pueden quitar.
- El editor no toca los interiores: si mueves o recortas un edificio que tiene uno, el interior se queda donde estaba y su entrada puede quedar tapada.
- Una línea de recorte no puede pasar por un patio.
- Mover un edificio o una calle no aparta lo que haya en su sitio nuevo: muros, mobiliario u otros edificios. Para eso están las demás herramientas.
- Pintar asfalto con el pincel no crea tráfico: para eso, traza una calle.
- No se editan los puentes, la pasarela, los carteles de entrada ni los locales con interior.
- Cada cambio de calle afecta al tramo entre dos cruces. En los cruces no se toca nada del lado por el que desemboca otra calle.
- En los datos no consta qué es cada pavimento con más detalle: el modelo de baldosa lo pone la calle más próxima.
- La foto aérea se pide al servicio público del IGN y necesita conexión. Es de otra fecha que el mapa en algunas zonas.
- Si se vuelve a generar el mapa con otros datos, puede haber cambios que no encuentren su elemento: el editor dice cuántos.

## Formato de `edits.json`
`v` es la versión, `drop` la lista de elementos quitados del mapa generado (por su clave, que contiene su posición) y `add` lo añadido. Coordenadas en metros locales, x al este y z al sur. Los tipos están en `src/map/edits.ts`.
