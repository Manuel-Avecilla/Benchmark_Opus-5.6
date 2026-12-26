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
| 1 | Seleccionar | Mover, dar forma, cambiar de tipo, duplicar o borrar cualquier muro, árbol, mueble o zona. De un coche se puede quitar la plaza, solo el coche o la fila. Un edificio abre su ficha |
| G | Borrar | Un clic quita lo que se marca en rojo: un muro entero o solo su tramo, una plaza o toda su fila con las rayas, un árbol, un mueble o una zona; si lo activas, también calles y edificios. Arrastrando se pasa una goma del ancho que elijas, que corta los muros por donde toca |
| 2 | Calles | Mover la calle a un lado, anchura de la calzada, acera y aparcamiento de cada lado (A y B), sentido, girarla entera o por partes, cambiar dónde empieza y acaba, dividirla, unirla con otra, quitarla o trazar una nueva. «Aplicar a toda la calle» copia las medidas a los demás tramos |
| B | Pincel | Pinta el suelo a mano, en línea recta, en rectángulo o solo su perímetro, con punta redonda o cuadrada: acera, asfalto, césped, hierba, hierba seca y los demás, con el tono y el modelo de baldosa que elijas. «Original» devuelve el suelo del mapa |
| 3 | Suelo | Pinta una zona, o una franja de ancho fijo, de acera, asfalto, césped, albero, plaza, carril bici… |
| 4 | Muros | Diecisiete cerramientos, con puertas y portones, de 0,3 a 8 metros de alto |
| 5 | Abrir hueco | Quita el trozo de muro entre dos clics |
| 6 | Aparcar | Fila en línea, en batería o en ángulo sobre un bordillo, o explanada entera. «Quitar plazas» las quita de una en una |
| 7 | Árboles | Quince especies, de una en una o en hilera |
| 8 | Mobiliario | Contenedores, papeleras, farolas, bancos, señales, juegos… Con tamaño y altura a tu gusto |
| M | Figuras | Tu propio catálogo de objetos, escaparates y decoraciones, y el taller para crearlos |
| N | Pegatinas y vados | Alcantarillas, sumideros, baldosas y señales pintadas; bordillos rebajados y pasos de peatones elevados |
| 9 | Marcas viales | Líneas y pasos de peatones |
| T | Edificios | Pone a un edificio, o a una sola pared, otra fachada, ventanas, bajo, terrazas, colores o cubierta de las que ya hay en el juego. También cambia la forma del tejado, lo mueve, lo gira, lo eleva o lo baja, le da otra altura o forma, lo recorta o lo quita |
| 0 | Limpiar zona | Vacía lo que elijas dentro de un contorno, o lo devuelve al original |

## Pincel
- **Qué pinta:** a mano, línea, rectángulo lleno o perímetro. En las tres figuras se arrastra de un extremo al otro y se ven las medidas. Con Mayús, la línea sale a escuadra y el rectángulo, cuadrado.
- **Punta:** redonda o cuadrada. La cuadrada deja las esquinas en ángulo recto.
- **Lados según:** la punta cuadrada y los rectángulos se alinean con la calle más próxima o con la vista.

- **Tono:** cada suelo, sea descampado, agua, asfalto o cualquier otro, tiene varios tonos y «Otro» para elegir uno libre. Se recuerda para cada suelo hasta que pulses «Tono de serie». En un suelo ya puesto se cambia desde su ficha.
- **Hierba y hierba seca:** además del color del suelo, llevan matas que se ven de cerca.

## Mover una calle
- Selecciona la calle y arrastra el rombo del centro, o usa el mando «Mover»: positivo hacia el lado A, negativo hacia el B, hasta 8 metros.
- **Todo el tramo / Solo aquí:** mueve la calle entera entre dos cruces, o solo unos 18 metros a cada lado del punto elegido.
- **Las aceras se ajustan / Van con ella:** la acera de un lado gana lo que pierde la del otro, o las dos conservan su ancho y se desplazan.
- Si la calle continúa tras el cruce, vuelve poco a poco a su sitio para enlazar. Si la continuación también se ha movido, se encuentran a medias.
- El tráfico, las marcas viales, los coches aparcados y el mobiliario y los árboles de la acera van con la calle, salvo en los cruces.

## Girar una calle
![Parte de una calle girada](img/editor_giro.jpg)

- Haz clic en el punto que quieras usar de eje y arrastra el círculo con la flecha, o usa el mando «Girar».
- **Todo el tramo:** gira la calle entera entre dos cruces, hasta donde sus puntas se separan 20 metros de su sitio.
- **Solo aquí:** gira un trozo del largo que elijas, hasta 40°. La calle hace una curva para enlazar con el resto. Una calle puede tener varios giros.
- Las puntas siguen unidas a sus cruces. Una calle trazada por ti gira entera, sin límite.
- Las aceras, las marcas, los coches aparcados y el tráfico siguen la nueva dirección. Los edificios no se apartan.

## Largo, división y unión de calles
![Calle con su principio y su final](img/editor_calles.jpg)

- **Principio y final:** son los dos círculos amarillos. Hacia dentro acortan la calle; hacia fuera, crean un tramo nuevo con las mismas medidas. En la ficha se puede escribir cuántos metros se quitan de cada punta y qué suelo queda en su lugar.
- **Dividir por aquí:** parte la calle por el punto donde hiciste clic. Cada parte se elige, se cambia o se quita por separado. «Juntar con la otra parte» lo deshace y conserva las medidas de la primera.
- **Unir:** pulsa «Unir dos calles» y haz clic en una y luego en la otra. Si se cruzan o casi se tocan, se crea un cruce; si no, un tramo nuevo entre las dos. El tráfico y el GPS lo usan.
- **Puntos del mapa:** azul, un cruce; aro rojo, una punta suelta; rombo amarillo, una división o unión hecha a mano, que se elige y se quita con Supr.

## Plazas de aparcamiento
![Plazas quitadas de una fila](img/editor_plazas.jpg)

En «Aparcar», elige «Quitar plazas». Un clic quita la plaza con su coche y sus rayas, y otro clic la devuelve. Arrastrando se quitan varias. Vale para las plazas del mapa y para las que hayas puesto tú.

## Edificios
![Cambio de fachada de un bloque](img/editor_fachadas.jpg)

- **Modelos:** la fachada completa de una promoción o de un edificio del juego. Quita lo que hubieras cambiado antes en ese edificio, salvo la cubierta.
- **Plantas altas, Planta baja y Terrazas:** 59 texturas. En un edificio de una planta solo hay «Fachada».
- **Solo esta pared:** afecta a las paredes del edificio que miran hacia el mismo lado que la elegida.
- **Copiar a otros:** cada clic pone el mismo aspecto a otro edificio, hasta pulsar Esc.
- **Aplicar a la promoción:** lo mismo, de una vez, a todas las casas que comparten estilo.

### Tejado
![Tejado a cuatro aguas](img/editor_tejado.jpg)

- **Forma:** azotea, a un agua, a dos aguas, a cuatro aguas, mansarda, bóveda o en sierra.
- **Alto:** con el mando o arrastrando el círculo de la cumbrera.
- **Dirección y sitio de la cumbrera:** hacia dónde cae el agua y si la cumbrera va centrada o a un lado. «Girar 90°» cambia de fachada.
- **Alero:** lo que sobresale del muro. En una azotea, en su lugar, el alto del pretil.
- El material y el color se eligen en «Cubierta».

### Alto, sitio y forma
![Recorte de un edificio](img/editor_forma.jpg)
![Edificio girado y elevado sobre pilares](img/editor_elevado.jpg)

- **Alto:** con el mando o de planta en planta. Lo que tenga encima sube o baja con él, y las ventanas se reparten de nuevo.
- **Girar:** con el mando, con R (15°) o arrastrando el círculo de la flecha. Gira sobre su centro. Con Mayús va de 15 en 15 grados y con Alt, sin ajustar.
- **Elevar o bajar:** con el mando o arrastrando el círculo de las dos flechas. Al elevarlo eliges qué queda debajo: un muro hasta el suelo, pilares o nada. Con pilares o sin nada se puede pasar por debajo. Al bajarlo se hunde en el terreno, y siempre asoma medio metro.
- **Quitar el edificio:** o Supr. Eliges qué suelo queda. Su planta sigue marcada con una línea discontinua: haz clic en ella y pulsa «Recuperar el edificio».
- **Mover:** arrastra el edificio. Con Mayús va en la dirección de sus muros. Los áticos y volúmenes que tiene encima van con él, también al girarlo y al elevarlo.
- **Deformar:** arrastra un cuadrado para llevar una esquina, o un círculo para llevar la pared entera en paralelo. Con «Crean una esquina», los círculos añaden una. Supr borra la esquina elegida.
- **Recortar con una línea:** márcala punto a punto sobre la cubierta, de una pared a otra. Se quita el trozo pequeño, marcado en rojo; «Quedarse con el otro trozo» lo cambia.
- El tejado se rehace con la misma pendiente, los rótulos siguen a su fachada y, donde dos casas se separan, queda un muro ciego.
- «Devolver a su sitio y forma» respeta el aspecto que le hayas puesto; «Volver al original» lo quita todo.

## Pegatinas, vados y pasos elevados
![Vado peatonal, paso elevado, banco y papelera](img/editor_vados.jpg)

- **Pegatinas:** se pegan al suelo y siguen su relieve. En una calle se orientan solas con el sentido de la marcha; R las gira. Tienen ancho y largo.
- **Vado:** haz clic junto a un bordillo. La acera baja hasta la calzada, con el bordillo pintado o no, baldosas de botones y, si quieres, una banda guía hacia dentro.
- **Paso elevado:** haz clic en una calle. La calzada sube 10 cm con una rampa a cada lado. Puede ser rojo, de asfalto o de adoquín, con las franjas pintadas o sin ellas.
- Se anda y se conduce por encima con esa altura.

## Figuras propias
![Taller de figuras](img/editor_taller.jpg)

1. En «Figuras», pulsa «Crear una figura».
2. Añade piezas: caja, cilindro, cono, esfera, cuña, prisma, tubo, aro, arco… En «Silueta» dibujas tú el contorno.
3. Mueve, gira y estira cada pieza con las flechas o escribiendo sus medidas. La persona gris sirve de escala y la flecha amarilla marca el frente.
4. Elige color, acabado (opaco, cristal o luz) y, si quieres, una de las texturas del juego.
5. Ponle nombre, elige si es un objeto, un escaparate o una decoración, si se puede atravesar y si se pega a las fachadas. Pulsa «Guardar figura».

Desde ese momento está en el catálogo. Al cambiar una figura cambian todas las que hayas colocado. Las que vienen con el juego también se pueden cambiar.

### Exportar, importar y añadirlas al juego
- **Exportar** guarda en un fichero la figura elegida; **Exportar todas**, el catálogo completo.
- **Importar** añade las de un fichero. Si una ya estaba, se actualiza.
- Las figuras creadas también van dentro de `edits.json`.
- **Para que vengan de serie:** guarda el fichero de «Exportar todas» como `public/figuras.json` en el repositorio.

## Controles
| Acción | Control |
|---|---|
| Moverse / girar / acercarse | Arrastrar el fondo o W A S D / botón derecho o Q E / rueda |
| Planta / foto aérea | P / F |
| Línea recta / sin ajustar | Mayús / Alt mientras trazas |
| Terminar / quitar el último punto / cancelar | Doble clic o Intro / Retroceso o clic derecho / Esc |
| Ancho del pincel y de la goma | + y −, o Mayús y rueda |
| Pincelada recta | Mayús al arrastrar, o Mayús y clic para seguir desde la última |
| Girar un mueble o un edificio / borrar / duplicar | R / Supr / Ctrl+D |
| Deshacer / rehacer / guardar | Ctrl+Z / Ctrl+Y / Ctrl+S |

## Límites
- No se cambia el texto de los rótulos. Un edificio con local interior no se puede quitar.
- Una calle no puede quedar en menos de 4 metros, ni dividirse a menos de esa distancia de una punta.
- Las plazas del mapa se reconocen por sus rayas. En las filas en línea, sin rayas entre plazas, solo se reconoce la que tiene coche.
- El editor no toca los interiores: si mueves, giras, elevas o recortas un edificio que tiene uno, el interior se queda donde estaba y su entrada puede quedar tapada.
- Una figura admite 150 piezas y 40 metros. No se pueden importar modelos de otros programas.
- Un vado necesita un bordillo cerca, y un paso elevado, una calle.
- Una línea de recorte no puede pasar por un patio.
- Mover un edificio o una calle no aparta lo que haya en su sitio nuevo: muros, mobiliario u otros edificios. Para eso están las demás herramientas.
- Pintar asfalto con el pincel no crea tráfico: para eso, traza una calle.
- No se editan los puentes, la pasarela, los carteles de entrada ni los locales con interior.
- Cada cambio de calle afecta al tramo entre dos cruces. En los cruces no se toca nada del lado por el que desemboca otra calle.
- En los datos no consta qué es cada pavimento con más detalle: el modelo de baldosa lo pone la calle más próxima.
- La foto aérea se pide al servicio público del IGN y necesita conexión. Es de otra fecha que el mapa en algunas zonas.
- Si se vuelve a generar el mapa con otros datos, puede haber cambios que no encuentren su elemento: el editor dice cuántos.

## Formato de `edits.json`
`v` es la versión, `drop` la lista de elementos quitados del mapa generado (por su clave, que contiene su posición) y `add` lo añadido. `figures` lleva las figuras propias, con el mismo formato que `public/figuras.json`. Coordenadas en metros locales, x al este y z al sur. Los tipos están en `src/map/edits.ts`.
