# Registro de decisiones

| ID | Decisión | Motivo | Estado |
|---|---|---|---|
| D-001 | Añadir `00_entrevista.md` a la estructura propuesta | Conservar preguntas y respuestas en un solo sitio | Tomada |
| D-002 | Procesar los datos geográficos antes de publicar, no en ejecución | Se deriva de «sin backend ni servicios externos» | Tomada |
| D-003 | No extraer ni calcar modelos de Google Earth | Políticas de uso; ver documento 06 | Tomada; no exige leer los términos completos, ver documento 06 |
| D-004 | Usar Overture para el sondeo inicial | Única fuente vectorial accesible al empezar el sondeo | Tomada; no fija la fuente final |
| D-005 | El mapa abarca el núcleo urbano completo: Montequinto, Condequinto y Olivar de Quintos | Elección del usuario (bloque 1, pregunta 1) | Aprobada |
| D-006 | Residencial Sevilla-Golf entra en el mapa | Usuario, pregunta 1b | Aprobada |
| D-007 | Límite del mundo con barrera invisible | Usuario, pregunta 2 | Aprobada |
| D-008 | Centro de Montequinto como zona prioritaria; cuatro edificios de comercio y ocio con modelo propio | Usuario, preguntas 3 y 4 | Aprobada |
| D-009 | Volumen real y fachada por tipo; en el centro, revisión manual donde haya imágenes abiertas | Usuario, preguntas 5 y 9 | Aprobada; cobertura de imágenes sin comprobar |
| D-010 | Época actual y relieve real | Usuario, preguntas 6 y 7 | Aprobada |
| D-011 | Metro solo exterior | Usuario, pregunta 8 | Aprobada |
| D-012 | Nombres reales, sin logotipos | Usuario, pregunta 10 | Aprobada |
| D-013 | Exploración pura con gamberrismo, sin policía, armas, interiores ni guardado | Usuario, bloque 2 | Aprobada |
| D-014 | Coches primero; motos y bicicleta después, en la misma versión | Usuario | Aprobada |
| D-015 | GTA III puro con luz de Sevilla, siempre de día (sustituido por D-052) y despejado; assets mixtos | Usuario, bloque 3 | Aprobada |
| D-016 | Objetivos de plataforma y rendimiento del bloque 4 | Usuario, bloque 4 | Aprobada |
| D-017 | Bruma ligera lejana en vez de niebla cercana | Usuario | Aprobada |
| D-018 | Cámara, controles, radar, ubicación, sonido, inicio e idioma del bloque 5 | Usuario, bloque 5 | Aprobada |
| D-019 | Recortables: bicicleta, peatones y daño visual; las motos se conservan | Usuario, bloque 6 | Aprobada |
| D-020 | Ejecución en local; nombre público propio, sin «GTA» | Usuario, bloque 6 | Aprobada; nombre pendiente |
| D-021 | Primero todo el mapa en básico y después el detalle | Usuario, bloque 6 | Aprobada |
| D-022 | Datos del mapa bajo ODbL; código con la licencia del repositorio | Usuario, bloque 6 | Aprobada |
| D-023 | Three.js, WebGL 2, TypeScript y Vite | Ver documento 09 | Aprobada |
| D-024 | Física propia; Rapier como plan B | Ver documento 09 | Aprobada |
| D-025 | Volúmenes de todo el mapa en memoria; detalle por sectores | Medición del documento 10 | Aprobada |
| D-026 | Plan de siete fases con los datos primero | Ver documento 11 | Aprobada |
| D-027 | Alturas sin dato: por tipología y por el bloque conocido parecido más cercano, marcadas como estimadas | Sin acceso a Catastro ni LiDAR | Tomada; se sustituirá con datos |
| D-028 | Vehículos y personajes modelados por código en lugar de bibliotecas libres | Las webs de assets no son accesibles desde el entorno. **Se aparta de D-015** | Provisional, a validar por el usuario |
| D-029 | «Quinto City» como nombre provisional | El usuario no ha elegido aún | Provisional |
| D-030 | Farolas y coches aparcados inventados | No constan en los datos y sin ellos la calle queda vacía | Tomada |
| D-031 | El Hielotrón queda fuera del mapa | Está fuera del límite acordado | Sustituida por D-164 |
| D-032 | Emblemáticos: se modela solo lo que se ve en la ortofoto (`tools/landmarks.json`) | No hay imágenes abiertas accesibles de las fachadas y no se inventan | Tomada |
| D-033 | Abolladuras en el vertex shader, por lado golpeado; humo desde el 50 % de daño | Sin geometría propia por coche ni draw calls extra salvo el humo | Tomada |
| D-034 | Bicicleta a 25 km/h, 38 con Mayús; sin daños. Aparcadas en la acera en posiciones inventadas | No hay datos de aparcabicis | Tomada |
| D-035 | Cerramientos deducidos solo donde la ortofoto los respalda | Fidelidad antes que relleno | Tomada |
| D-036 | Malla fina de chapa solo en coches abollados; vehículos visibles hasta 170 m | Ahorra unos 100.000 triángulos por fotograma | Tomada |
| D-037 | Las capturas de Google 3D aportadas por el usuario son solo referencia visual: ni se calcan ni se guardan en el repositorio | Coherente con D-003 | Tomada |
| D-038 | Aspecto por promoción en datos (`tools/looks.json`) y catálogo de fachadas en `src/world/looks.ts` | Corregir un edificio no exige tocar código | Tomada |
| D-039 | Edificios singulares como piezas en datos (`tools/sites.json`): cada una con altura, cubierta de perfil libre, fachada y, si hace falta, elevada sobre pilares | Un solo sistema cubre naves, bóvedas, marquesinas y cubiertas piramidales sin modelos a mano ni código por edificio | Tomada |
| D-040 | Las piezas parten la huella de la fuente; solo se traza de nuevo donde la ortofoto demuestra que está mal | Conserva la fidelidad geométrica (D-003) | Tomada |
| D-041 | Pasarela peatonal transitable, con barandillas calculadas sobre el contorno del conjunto | Es el paso real entre Condequinto y el metro | Tomada |
| D-042 | La acera manda sobre el asfalto junto a las fachadas; la calzada solo conserva el carril imprescindible | Con un ancho fijo por tipo de vía, los edificios se comían la acera | Tomada |
| D-043 | Bandas de aparcamiento en batería detectadas en la ortofoto (`tools/parking.py`) | Son muy visibles en el barrio y OSM apenas las recoge | Tomada |
| D-044 | Los coches de relleno son decorado instanciado y pasan a ser vehículos reales a menos de 16 m del jugador | Miles de coches sin coste de física, y se pueden conducir | Tomada |
| D-045 | Tapias entre parcelas por el punto medio entre casas | No hay parcelario accesible; se sustituirán si se consigue | Tomada |
| D-046 | Donde la calle no cabe se mueven los nudos del eje, no solo el asfalto | Calzada, cruces, cebras y tráfico siguen encajando entre sí | Tomada |
| D-047 | Personas en una sola malla con esqueleto propio, con los huesos en una textura | Articulaciones sin huecos y todas las personas en una llamada de dibujo; sin modelos externos | Tomada |
| D-048 | Marcha calculada desde la pisada: el pie se fija al suelo y la rodilla se resuelve | Los pies no patinan a ninguna velocidad | Tomada |
| D-049 | Nubes quietas pintadas en carteles sobre la cúpula del cielo | Una llamada de dibujo; petición del usuario | Tomada |
| D-050 | Un solo punto de partida, junto al cartel de entrada | Petición del usuario; sustituye a los cuatro anteriores | Tomada |
| D-051 | La música de la intro suena al abrir si el navegador lo permite; si no, con el primer clic o tecla, y sigue en el menú hasta empezar | Los navegadores bloquean el sonido sin interacción y no se puede evitar desde la página | Tomada |
| D-052 | Ciclo de día y noche de 24 minutos; T adelanta una hora | Petición del usuario; sustituye al «siempre de día» | Tomada |
| D-053 | De noche solo hay dos luces reales (faros propios y farola más cercana); el resto son halos y charcos de luz aditivos, y ventanas encendidas en el shader | Cientos de luces reales no caben en una gráfica integrada | Tomada |
| D-054 | Los descampados son una clase de suelo propia: tierra, hierba seca baja y sin mallas ni muros; solo lindan con ellos las rejas de colegios y deporte | Petición del usuario, contrastada con la ortofoto | Tomada |
| D-055 | Parques vallados según `tools/parks.json` | Ninguna fuente dice cuáles lo están: **la lista es una estimación** | A validar por el usuario |
| D-056 | Catorce especies de árbol y arbusto, una por calle; copas de hasta 3,7 m de radio | La especie real no consta; el tamaño sale de la ortofoto, recortado | Tomada |
| D-057 | Pavimento y asfalto variados por calle; papeleras, bolardos, terrazas, quioscos y reciclaje repartidos por reglas | No constan en los datos. Sí son reales la posición de los pasos de peatones y de las torres eléctricas | Tomada |
| D-058 | Vecinos generados por semilla sobre la misma malla: edad, estatura, ropa y complementos | Más variedad sin más llamadas de dibujo | Tomada |
| D-059 | Diecisiete vehículos conducibles, con taxi, autobús y camión | Petición del usuario; sustituye a la exclusión de autobús y taxi | Tomada |
| D-060 | Carrocerías generadas por secciones desde una ficha, con versión de cerca (interior y cristales) y de lejos | Mismo nivel que los personajes sin modelos externos ni licencias | Tomada |
| D-061 | Todos los modelos en `BatchedMesh`: detalle, cristales y lejanos, una llamada cada uno | Con diecisiete tipos, una llamada por tipo y pieza no cabría en el presupuesto. En navegadores sin multidibujo Three.js los dibuja uno a uno: **sin medir en Firefox** | Tomada |
| D-062 | Letra Bowlby One con contorno negro, iconos SVG y marcadores que solo aparecen al hacer falta | Petición del usuario; Pricedown no es de licencia abierta | Tomada |
| D-063 | Armas, peatones y conductores abatibles, y vehículos que explotan | Petición del usuario; sustituye a «solo gamberrismo, sin armas». Se mantiene «sin sangre» | Tomada |
| D-064 | Sin niños en la calle | Se puede disparar a cualquier peatón | Tomada |
| D-065 | Balas trazadas contra cajas, cápsulas y muros en planta con altura; sin motor de física | Reutiliza las colisiones existentes. Los edificios paran balas a cualquier altura, árboles y farolas no | Tomada |
| D-066 | Fogonazos y explosiones usan la luz de la farola más próxima | Una luz más encarecería todos los materiales | Tomada |
| D-067 | Lo leído en capturas a pie de calle va en datos (`tools/details.json`) y se coloca sobre la ortofoto | Las capturas de Street View son solo referencia visual, como en D-037: no se calcan ni se guardan | Tomada |
| D-068 | Bordillo amarillo en todas las esquinas, rebaje rojizo en los pasos y baldosa de dos tonos en buena parte de las calles | Se repiten en casi todas las capturas; extenderlo al resto del barrio es una **generalización** | Tomada |
| D-069 | Los murales de la A-376 son pinturas inventadas | Son obra de otras personas; solo se imita que las pantallas están pintadas | Tomada |
| D-070 | Los testeros de una promoción pueden ser las caras cortas y no solo las norte y sur | Hay bloques orientados de las dos maneras | Tomada |
| D-071 | Piscinas privadas y suelo de patios se detectan por color en la ortofoto | OSM no los tiene, y trazarlos a mano en todo el barrio no es viable. La licencia lo permite | Tomada |
| D-072 | Patios como clase de suelo propia, con baldosa neutra teñida del color real de la foto | Una textura con color propio volvía rojizas todas las terrazas | Tomada |
| D-073 | El asfalto se parte por calle y las vías rápidas no deciden el pavimento de las aceras vecinas | Evita bordes en dientes de sierra | Tomada |
| D-074 | Los polígonos de suelo se vuelcan al ráster de mayor a menor contorno | El hueco de un anillo de asfalto borraba el aparcamiento interior y salía hierba seca encima | Tomada |
| D-075 | Marquesinas con el lado largo paralelo a la calle, el panel detrás y abiertas hacia la calzada; comprobado en `npm test` | Es como están en la realidad; antes salían giradas | Tomada |
| D-076 | La galería se dibuja a partir de escenas posadas en el propio juego | Los sitios que se ven son los del mapa, y se puede regenerar cuando este mejore | Tomada |
| D-077 | La intro usa solo las diez láminas de la galería: abre la del cartel y el resto se baraja en cada visita | Petición del usuario; en 30 s solo caben cinco y en orden fijo algunas no se verían nunca | Tomada |
| D-078 | Policía de una a cinco estrellas, con patrullas que recorren las calles reales (la detención llegó en D-084) | Petición del usuario; sustituye a «sin policía» de D-013 | Tomada |
| D-079 | El jugador tiene salud y puede morir; reaparece junto al centro de salud o médico más próximo del mapa | Petición del usuario; los centros salen de los datos, no se inventan | Tomada |
| D-080 | Los choques al volante no quitan salud | Conducir a lo loco es parte del juego; el coche ya sufre el daño | Tomada |
| D-081 | Se dibuja una posición intermedia entre dos pasos de la física | En pantallas que no van a 60 Hz se repetían o saltaban posiciones | Tomada |
| D-082 | Los sonidos nuevos también se sintetizan | Ni descargas ni licencias que comprobar | Tomada |
| D-083 | El coche patrulla es una parodia del de la Policía Nacional: «Polisía Nasional», con una naranja en vez de escudo y sin marca | Petición del usuario, con foto de referencia; el escudo oficial y el logotipo no se copian | Tomada |
| D-084 | Detención, aturdimiento, pistola eléctrica y porra; los conos de visión se ven en el radar y la búsqueda se pierde entera al agotar el tiempo fuera de ellos | Petición del usuario, «como en el GTA» (el V los dibuja en el radar) | Tomada |
| D-085 | El detenido sale en el punto de policía de OpenStreetMap (nodo sin nombre, junto al centro de reciclaje) | Único dato real encontrado dentro del barrio; no se ha podido confirmar con otra fuente | Provisional |
| D-086 | El jugador empieza desarmado y compra las armas; precios, botines y probabilidades puestos a ojo | Petición del usuario; las cifras están por afinar jugando | Provisional |
| D-087 | El furgón blindado es una parodia: «Tunsagur», con un atún en vez del emblema de la marca | Petición del usuario, con foto de referencia; la marca y su logotipo no se copian | Tomada |
| D-088 | Dinero y armas se conservan al caer o ser detenido | Es lo que ya pasaba con las armas; pendiente de que lo confirme el usuario | Provisional |
| D-089 | Música solo en las persecuciones, a bajo volumen; sustituye al «sin música» de la entrevista | Petición del usuario, que aporta el tema | Tomada |
| D-090 | La policía es más dura en cantidad, vista y tiempo para librarse, pero sin pasarse: un primer ajuste no dejaba escapar nunca a un conductor simulado y se rebajó | Petición del usuario («un poco más difícil»); por afinar jugando | Provisional |
| D-091 | Las llaves solo están puestas en los vehículos que circulan; los aparcados piden romper la ventanilla o la ganzúa | Petición del usuario | Tomada |
| D-092 | Las hileras de casas de más de 18 m de fondo se parten en dos casas y un cuerpo de una planta con patios en medio | La fuente las da como un solo macizo; la captura del usuario enseña los patios. El corte exacto es por analogía | Tomada |
| D-093 | Azoteas con castillete, depósito o placas en las casas y chimeneas en los bloques, repartidos al azar | Las azoteas lisas eran lo que más se alejaba de las capturas aéreas. Su sitio es inventado | Tomada |
| D-094 | Filas de aparcamiento anotadas a mano (`rows` en `tools/details.json`) con prioridad sobre el reparto automático | En las explanadas grandes el reparto automático no acierta la orientación | Tomada |
| D-095 | La pista del colegio de la calle Los Pinos lleva cubierta blanca | Está en la ortofoto y no en la captura del usuario; se sigue la ortofoto. Por confirmar cuál es más reciente | Provisional |
| D-096 | Dos locales con interior, PepePizza y PacoBurger, en el sitio real de los dos restaurantes; se entra andando, sin pantalla de carga, y desde dentro se ve la calle. Rectifica el «sin interiores» de D-013 | Petición del usuario, con fotos. La distribución se inspira en ellas; las medidas de cada local son estimadas | Tomada |
| D-097 | Nombres, logotipos y lemas propios; los carteles con las marcas originales salen del mapa (`signs_out` en `tools/details.json`) | Petición del usuario | Tomada |
| D-098 | La comida sube durante un rato el tope de salud y de estamina y acelera su recuperación. Repetir renueva el tiempo, no suma más. Precios, cantidades y duración puestos a ojo | Petición del usuario; las cifras están por afinar jugando | Provisional |
| D-099 | Dentro de un local no se usan armas salvo que haya estrellas o se apunte con el botón derecho (D-103), y con estrellas no atienden. La policía puede entrar | Evita disparar al ir a pedir y que comer sea un refugio | Provisional |
| D-100 | Supermercado con interior, «Mercao», en el sitio real y con la puerta en la fachada sur. Logotipo propio: una berenjena con bigote en un carrito | Petición del usuario, con cuatro fotos; la distribución se inspira en ellas y el fondo de la sala es estimado | Tomada |
| D-101 | El destino del GPS se marca en el mapa grande, que se abre con M, y la ruta se ve en el radar, en el mapa y en un aviso con la próxima maniobra | Petición del usuario, «como en GTA»; con el ratón capturado no se puede pulsar en el radar | Tomada |
| D-102 | Al volante la ruta respeta los sentidos y, si no hay otra forma, los ignora; a pie no los tiene en cuenta. No hay prohibiciones de giro | El callejero de OpenStreetMap trae los sentidos; los giros prohibidos no se han extraído | Tomada |
| D-103 | Los tres locales se atracan apuntando a quien atiende con el botón derecho; se le puede ver ceder en una barra. Botín, dos estrellas y cinco minutos de cierre puestos a ojo | Petición del usuario; las cifras están por afinar jugando | Provisional |
| D-104 | El local atracado baja la persiana cuando el jugador sale y no queda nadie dentro; al caer o ser detenido sigue cerrado, y con partida nueva abre | Nadie se queda encerrado y no se puede burlar el cierre dejándose detener | Tomada |
| D-105 | Reparto para PepePizza y PacoBurger: cuatro entregas al azar en aceras de calles reales con nombre, a menos de 650 m. Se enseña la calle, nunca un número de portal | Petición del usuario; los números no están en los datos y sería inventarlos | Tomada |
| D-106 | Se cobra solo al devolver la moto. Dejarlo, caer, ser detenido, perder la moto o atracar al que paga acaba el turno sin cobrar; pasar tiempo o tener estrellas, no | Petición del usuario en lo del cobro; el resto, a criterio | Provisional |
| D-107 | Banco Beibi, parodia del BBVA, en su sitio real: esquina de la avenida de los Pinos con la calle lateral, según Overture, la ortofoto y dos fotos del usuario. Fachada según las fotos; logotipo, lemas e interior, inventados | Petición del usuario, que pidió inventar el interior | Tomada |
| D-108 | «Disparar a los cajeros» se toma por los cajeros automáticos: tres dentro y los dos de la fachada. A quien atiende la ventanilla se le roba apuntando, como en los demás locales | Es la lectura natural y caben las dos | Tomada |
| D-109 | Un cajero aguanta cinco balas de pistola, da de 300 a 650 € y se arregla en cinco minutos si el jugador está a más de 40 m. La ventanilla da de 1.400 a 2.300 € y tres estrellas | Cifras a ojo, por afinar jugando | Provisional |
| D-110 | El edificio en U del banco pasa a enfoscado crema con rejas y aparatos de aire; se añaden dos pasos de peatones que faltan en OSM y un naranjo, y el rótulo de Artimarket se corre al local de al lado | Fotos del usuario y ortofoto. El sitio exacto de Artimarket no consta | Provisional |
| D-111 | Segundo banco, La Caka, parodia de CaixaBank, en el chaflán de la glorieta Tácito. Las fuentes no lo sitúan ahí: se ha localizado cruzando las cuatro fotos del usuario con la ortofoto. Logotipo, lemas e interior, inventados | Petición del usuario | Tomada |
| D-112 | La sala es un rectángulo tras el chaflán, con la puerta en él; los escaparates de la avenida de Montequinto y de la calle Graciano son opacos, como el cristal negro de las fotos, aunque sus cajeros funcionan | Las esquinas no son rectas y deformarían los muebles | Tomada |
| D-113 | El edificio se traza de nuevo: chaflán de 20 m en vez de 13, ático retranqueado, ladrillo salmón y terrazas de acero. En la glorieta, tres setos en bola, medias esferas e hitos | Ortofoto y fotos del usuario; las alturas van contadas por plantas | Tomada |
| D-114 | Segundo supermercado, Los Lili, parodia de Lidl, en su sitio real: calle Numa con Madre Paula Montalt. Logotipo propio: dos hermanos que comparten bigote sobre una margarita. Interior y lemas, inventados | Petición del usuario, con cinco capturas | Tomada |
| D-115 | El límite jugable se amplía para que entren el supermercado, su aparcamiento y el final de la calle Numa: antes la barrera cortaba el aparcamiento por la mitad. El resto del polígono sigue fuera | Sin ello no se podría entrar | Ampliada por D-164 |
| D-116 | Ala baja, torre de paneles, cuatro marquesinas y plazas, trazadas sobre la ortofoto; alturas a ojo. Las barreras de la entrada se dejan levantadas | Bajadas cortarían el paso al coche | Tomada |
| D-117 | Damas Pizza, parodia de Domino's, en su sitio real: avenida de Europa, junto a la glorieta París. Logotipo propio: tablero de damas puesto de pico, con una dama coronada. Interior y lemas, inventados | Petición del usuario, con dos capturas | Tomada |
| D-118 | Ante el local, acera más estrecha, plazas en ángulo, zona amarilla de carga y poste de la parada, movidos o añadidos según las capturas y la ortofoto | OSM no recoge el aparcamiento y pone la parada ante el portal | Tomada |
| D-119 | Las paradas que OSM marca sin marquesina (`shelter=no`) son solo un poste, en todo el mapa | Dato real que no se usaba | Tomada |
| D-120 | Cada local de reparto tiene una moto aparcada cerca de la puerta. Se puede robar con un puente y se repone al alejarse | Se ve en las capturas | Tomada |
| D-121 | Menos, parodia de MAS, en su sitio real: calle Genciana, 20. Logotipo propio: carro vacío con un signo menos. Interior inventado, con bromas sobre el nombre: un lineal vacío, dos cajas cerradas, un jamón de menos | Petición del usuario, con cuatro capturas y sin fotos del interior | Tomada |
| D-122 | La nave se rehace con su huella alineada a la fachada. Chapado verde solo en los 28 m del supermercado; el resto, blanco. Placas solares, lucernarios y chimeneas, sobre la ortofoto; alturas a ojo | La ortofoto muestra más placas que las capturas aéreas: se sigue la ortofoto, que es la fuente del mapa | Tomada |
| D-123 | Alrededor se añaden las tres pistas de tenis y la de albero del club, el parque infantil, la terraza, los árboles y los coches en línea | OSM no los recoge y se ven en la ortofoto y en las capturas | Tomada |
| D-124 | El suelo bajo la nave se nivela a 76,38 m | El relieve suavizado subía medio metro dentro del local y la calle es llana | Tomada |
| D-125 | Se quitan los rótulos «MAS» de todo el mapa, también el de Condequinto, y el del punto de recarga, que caía sobre la fachada | Marca parodiada; el filtro va por nombre | Tomada |
| D-126 | Segundo Menos, en la curva del centro comercial de Condequinto, con el aspecto de la captura de septiembre de 2026: fachada blanca con jambas verde lima. Los carteles del costado norte salen de la de junio de 2024. Interior inventado y distinto: autocobro, taquillas, fruta en la entrada | Petición del usuario, con cuatro capturas; entre dos fechas se sigue la más reciente | Tomada |
| D-127 | Los 12 m del frente se hacen rectos, a menos de medio metro de la curva real. La sala (24 × 16 m) sigue por detrás de los locales vecinos | Los locales con interior necesitan un frente recto | Tomada |
| D-128 | El edificio pasa de lamas marrones a losas grises con ventana corrida, montantes y baranda de cables. Alturas a ojo. La academia, el buzón y el contenedor de ropa llevan nombres inventados | Capturas del usuario | Tomada |
| D-129 | Una corrección de sitio por nombre (`signs`) solo vale para el local que esté a menos de 200 m | Hay dos SanTomás y se movían los dos al mismo punto | Tomada |
| D-130 | Música de ambiente con el juego en pausa y el mapa abierto, que son la misma pantalla. Muy baja (unos 6 dB por debajo de la de persecución), con fundidos, sigue por donde iba y calla al cambiar de pestaña. Amplía D-089 | Petición del usuario, que aporta el tema | Tomada |
| D-131 | El desenfoque copia lo ya pintado y lo repite solo por los lados, dentro del mismo dibujado. Las viñetas son capas CSS | Conserva el suavizado de bordes y no cuesta nada a velocidad normal | Tomada |
| D-132 | La viñeta oscura sale con delitos de robar y forzar, no con disparos ni golpes. La azul, solo con descargas; la porra ya no la muestra | Petición del usuario | Tomada |
| D-133 | Noche con la mitad de luz ambiente, y farolas, faros y ventanas en ámbar. Las letras y escaparates conservan su color | Petición del usuario | Tomada |
| D-134 | La cámara sigue al coche salvo que el ratón se mueva de verdad (más de unos 8 px recientes), y solo mira atrás tras 0,9 s de marcha atrás. Con dos direcciones pisadas manda la última. En Chrome y Edge el ratón se lee sin aceleración | Un temblor de 1 px la dejaba clavada en las curvas y un trompo la giraba al revés | Tomada |
| D-135 | La cámara busca siempre la espalda con un muelle sin rebote (0,6 s a pie, 0,34 s en coche). El ratón la deja libre y vuelve a los 0,9 s (0,7 en coche). Apuntando, pegando o en el suelo no vuelve sola | Petición del usuario | Tomada |
| D-136 | A pie, el rumbo se fija al pisar las teclas y no gira con la cámara que vuelve sola | Con A, S o D pisadas andaría en círculos | Tomada |
| D-137 | Se descarta un salto suelto y grande del ratón en sentido contrario al giro. En Firefox para Linux no se pierde movimiento; en Windows no se ha podido medir | Defensa ante un fallo que se da solo en algunos equipos | Tomada |
| D-138 | Cada paquete de capturas se compara poniendo la cámara del juego en la misma posición y ángulo que la captura; lo que se corrige se traza sobre la ortofoto PNOA, nunca sobre la captura | Mantiene D-003 y D-037 y permite ver los fallos uno al lado del otro | Tomada |
| D-139 | En las zonas ya revisadas (`seen`) no se deduce aparcamiento en batería: solo vale lo anotado en `bays` y `rows`. Ancho y eje de 50 calles, corregidos con `sections` | La detección automática pintaba plazas donde no las hay | Tomada |
| D-140 | Los pareados que la fuente daba como un macizo se sustituyen por casas sueltas, en hileras trazadas sobre la ortofoto | Una promoción entera parecía un solo edificio | Tomada |
| D-141 | El color del suelo sale de la ortofoto por clases, sin contar sombras, tejados ni copas; los tejados de una promoción comparten color y tipo de cubierta | Petición del usuario: mapa más uniforme | Tomada |
| D-142 | Calle Rómulo: se conservan los tres edificios terminados y en el hueco hay una obra con dos grúas, valla, casetas y acopios. Sustituye a lo que se supuso del solar en `05`. Distribución inventada dentro del solar real | Petición del usuario | Tomada |
| D-143 | Árboles detectados por copas en la ortofoto, con el radio de cada una y especie supuesta por tamaño y entorno | Faltaba la mitad del arbolado, sobre todo en chalés y olivares | Tomada |
| D-144 | Los tejados a dos aguas se dibujan en todas las casas que los tienen: un índice cero se tomaba por «sin tejado» y muchas hileras salían planas. Los bloques en ángulo se parten en tramos (`bends` en `tools/looks.json`) | Fallo detectado al comparar con las capturas | Tomada |
| D-145 | Cada zona de `tools/looks.json` puede fijar su cubierta (`roof`): teja de un tono o azoteas. En las hileras de teja, la cumbrera sigue la calle y cada casa lleva dos faldones con sus hastiales, aunque su planta tenga entrantes; las medianeras se deducen de las casas vecinas | Una misma hilera mezclaba tejados, azoteas y colores | Tomada |
| D-146 | Un chalé aislado lleva azotea y muros blancos si su cubierta es clara y casi gris en la ortofoto; si no, teja | Regla única para todo el barrio en lugar de anotar casa por casa | Tomada |
| D-147 | Lo anotado en `bays` manda sobre lo detectado en esa acera, también fuera de las zonas revisadas (`seen`) | Permite corregir una calle suelta sin revisar toda la zona | Tomada |
| D-148 | Los campos de labor se dibujan arados, en tierra rojiza, y no en rastrojo como en la ortofoto; conservan el claroscuro de la foto | Es como se ven en las capturas del usuario | Tomada |
| D-149 | El color de una cubierta se mide sin los puntos en sombra, salvo que casi toda lo esté | Las torres vecinas oscurecían cubiertas rojas o blancas | Tomada |
| D-150 | Las parcelas se deducen repartiendo el suelo por la casa más cercana (`tools/parcels.py`) y se cierran enteras. Una tapia que no llega a otra, a una casa o al cierre se alarga o se quita | Los muros se cortaban en cada cruce y había manzanas sin ningún lindero | Tomada |
| D-151 | Portones y puertas son piezas dibujadas dentro del muro. El portón frena; la puerta de parcela deja pasar | Antes eran huecos cada 13 m. Así se puede entrar y salir a pie de cualquier parcela | Tomada |
| D-152 | El ancho de una calle es uno solo por nombre, sentido y carriles, salvo lo medido a mano | Cada tramo de OSM medía lo suyo y la calzada daba saltos | Tomada |
| D-153 | Los pasos de peatones se buscan en la ortofoto por su dibujo a franjas y se revisan a ojo antes de anotarlos | OSM trae pocos y faltaban en casi todos los cruces | Tomada |
| D-154 | Una mediana que en la calle es solo pintura (`flush` en `tools/details.json`) se dibuja sobre la calzada | La avenida de Montequinto salía partida en dos por una acera que no existe | Tomada |
| D-155 | El fondo de la parcela de un chalé no cuenta como descampado, aunque quede lejos de la casa | Le salía hierba seca de solar | Tomada |
| D-156 | La zanja del metro se dibuja de muro a muro con una sola geometría (`trench` en `tools/street.py`), que usan el suelo y los cierres; dentro no hay árboles | El balasto y el muro se calculaban por separado y no coincidían | Tomada |
| D-157 | Las pistas de un colegio no llevan jaula propia, salvo las de pádel y las anotadas | El colegio ya tiene su cierre; las mallas interiores no existen | Tomada |
| D-158 | El hormigón de un aparcamiento es un tipo de firme (`concrete` en `tools/details.json`), no una mancha pintada encima | Pintado encima se mezclaba con el asfalto y salían cuñas oscuras | Tomada |
| D-159 | Los recintos se cierran con una línea continua (`parcels.ring`) y sus pasos son puertas dibujadas que ceden al empujarlas. Sustituye a los huecos cada tantos metros | Quedaban muros abiertos en colegios, piscinas y comunidades | Tomada |
| D-160 | Un cierre que pisa la calzada se lleva al bordillo (`parcels.skirt`); solo se corta si la cruza de lado a lado | Los muros anotados a mano no comprobaban la calzada | Tomada |
| D-161 | La fila de aparcamiento se decide por calle y acera, no por tramo de OSM (`complete` en `tools/parking.py`): si ocupa al menos un 20 % de lo que cabe, se completa | Las filas se cortaban a mitad de calle y la calzada cambiaba de ancho | Tomada |
| D-162 | `tools/verify.py` mide además los metros de cierre sobre la calzada (máximo 5) y los extremos sueltos (máximo 3 %) | Que estos fallos no vuelvan sin avisar | Tomada |
| D-163 | Los contenedores inventados quitan el coche de su plaza al cargar el mapa (`src/world/furniture.ts`); si no caben en la fila ni en la acera, no se ponen | Los 427 estaban dentro del carril | Tomada |
| D-164 | El mapa se amplía al campo de golf, el Hielotrón y el polígono Fuentequintillo; el rectángulo de datos crece 400 m al norte y otros 400 al este | Petición del usuario | Aprobada |
| D-165 | El límite se traza a mano y se redondea con un radio de 70 m (`rounded` en `tools/config.py`); al norte sigue la orilla del canal | Petición del usuario: cortes limpios y sin esquinas | Tomada |
| D-166 | Las calles que salen del mapa acaban en una valla unos 6 m antes de la barrera, y el tráfico no entra en ellas. La A-376 sigue abierta, con su tráfico | Así se ve por qué no se puede seguir | Tomada |
| D-167 | Del Hielotrón se representa lo que hay hoy: la solera | Época actual (D-010) y no inventar | Tomada; pendiente de que el usuario la confirme |
| D-168 | El mapa de pausa se apaga poco a poco fuera del límite y no rotula calles de fuera | El corte era muy brusco | Tomada |
| D-169 | El editor aplica una capa de cambios en el navegador, al cargar y en vivo, sobre el mapa generado | Se ve al momento lo que se va a jugar, y volver a generar el mapa no borra lo hecho a mano | Tomada |
| D-170 | Los cambios van en `public/edits.json`; el borrador de cada navegador manda sobre él hasta que se guarda o se descarta | Sin servidor no se puede escribir en el proyecto desde la web | Tomada |
| D-171 | Las calles se editan por su sección (calzada, aparcamiento y acera de cada lado), y tráfico, coches, farolas y árboles se recolocan solos | Retocar a mano cada bordillo de una calle sería inviable | Tomada |
| D-172 | Foto aérea PNOA del IGN como fondo para calcar, pedida solo al encenderla | Datos abiertos (CC BY 4.0) que se pueden calcar; las capturas de Google no | Tomada |
| D-173 | Del edificio se edita el aspecto, no la planta ni la altura, que vienen medidas de las fuentes | El usuario pidió cambiar texturas usando las del juego | Sustituida por D-179 y D-181: la planta y la altura ya se editan |
| D-174 | El brazo de las farolas mira a la calzada; antes iba paralelo a la calle | Error visto al hacer el editor | Tomada |
| D-175 | Una pincelada se guarda como su recorrido y su radio, no como una rejilla de píxeles | Bordes limpios a cualquier ancho y un fichero pequeño | Tomada |
| D-176 | Cada cambio de suelo se recorta sobre el terreno del mapa, no sobre lo ya pintado, y se guardan los últimos pasos de cada sector | Repintar un sitio no lo trocea cada vez más ni obliga a rehacer las pinceladas anteriores | Tomada |
| D-177 | Las texturas elegidas se guardan por nombre, no por su número de capa | El número cambia si se añaden texturas en medio | Tomada |
| D-178 | Una calle movida se guarda como metros de separación respecto a su eje original, no como un eje nuevo | Los bordes se siguen midiendo sobre el mapa, y devolverla a su sitio da exactamente el original | Tomada |
| D-179 | De un edificio se guardan su planta en el sitio original y, aparte, lo que se ha movido. Las aceras se siguen midiendo contra su sitio original | Mover un edificio no altera la calle, y su aspecto se conserva | Tomada, a petición del usuario |
| D-180 | Al cambiar una planta, el tejado se recalcula en el navegador del mismo tipo y con la misma pendiente que el del mapa | No hay que volver a pasar las herramientas de Python | Tomada |
| D-181 | Del alto de un edificio se guarda la diferencia con el original, y un edificio quitado sigue en los datos marcado como tal | Se recupera tal como era, con el aspecto que se le hubiera puesto | Tomada, a petición del usuario |
| D-182 | No se puede quitar un edificio con local interior | El editor no toca los interiores y el local quedaría al aire | Tomada; el usuario puede cambiarla |
| D-183 | Alargar una calle crea un tramo nuevo; acortarla guarda los metros quitados en cada punta | El tramo original no se deforma y se puede volver atrás | Tomada |
| D-184 | Una plaza quitada se guarda como un rectángulo, sin tocar la fila | Las demás no se redistribuyen ni cambian de coche | Tomada |
| D-185 | Si se empieza a jugar o a editar antes de que acabe la intro, esta ya no abre el menú | Error visto en las pruebas | Tomada |
| D-186 | Un tejado puesto a mano se guarda como forma, alto, dirección y alero, y se calcula en el navegador | Se adapta si luego se cambia la planta del edificio | Tomada |
| D-187 | Un giro de calle se guarda como ángulo, punto y largo, y se suma al desplazamiento lateral | Quitarlo da exactamente el original, y las puntas siguen en sus cruces | Tomada |
| D-188 | Los vados y pasos elevados cambian la altura del suelo; las pegatinas solo se dibujan encima | Un vado se nota al andar y conducir; una alcantarilla no | Tomada |
| D-189 | Las figuras son listas de piezas simples en JSON, no modelos 3D importados | Se crean en el navegador, pesan poco y no traen problemas de licencia | Tomada |
| D-190 | Las figuras de serie están en `public/figuras.json`, con el formato que exporta el editor | Una figura del usuario pasa a ser del juego copiando un fichero | Tomada, a petición del usuario |
| D-191 | El giro de un edificio se guarda en grados alrededor del centro de su planta original, y la elevación, en metros | La planta sigue guardada donde la pone el mapa, así que deformar, recortar y cambiar el tejado funcionan igual con el edificio girado | Tomada, a petición del usuario |
