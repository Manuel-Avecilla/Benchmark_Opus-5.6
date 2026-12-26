# Documentación geográfica

## Sondeo inicial
Fuente: Overture Maps, versión 2026-12-16.0. Caja aproximada lon −5,945…−5,915 y lat 37,325…37,350 (unos 2,7 × 2,8 km). Es una caja de trabajo, **no el límite del juego**: incluye terreno exterior y corta parte del borde norte y sur.

### Núcleos localizados
Condequinto (norte), Montequinto (centro) y Olivar de Quintos (sur). También figura Residencial Sevilla-Golf, al noreste. Pertenencia y límites exactos: por contrastar con el usuario y con cartografía oficial.

### Viario
- 1.405 segmentos y unos 250 nombres distintos (con posibles variantes duplicadas).
- Ejes por longitud: A-376, Condes de Ybarra, Avenida Montequinto, Avenida de Europa, Avenida Madre Paula Montalt, Avenida San José de Calasanz.

### Edificios
3.504 huellas: 3.243 del Instituto Geográfico Nacional y 261 de OpenStreetMap.

| | Edificios | Superficie de huella |
|---|---|---|
| Con número de plantas | 3.143 (90 %) | aprox. 53 % |
| Sin número de plantas | 361 (10 %) | aprox. 47 % |

**Conclusión clave:** el 90 % engaña. Los 243 edificios de OSM sin plantas suman por sí solos cerca del 46 % de la superficie; suelen ser grandes, con muchos bloques de pisos entre ellos. Solo 2 edificios tienen altura en metros. Hay que obtener esas alturas de otra fuente (Catastro, LiDAR) antes de levantar volúmenes.

**Hipótesis:** las plantas del IGN son fiables. Falta contrastarlas con una muestra conocida.

### Referencias que ya constan con nombre
- **Comercio y servicios:** Edificio España, C.C. Cinequinto, Edificio Metroquinto, Mercado de Abastos, Oficina Municipal, Biblioteca Miguel Delibes, Centro de Salud, Hielotrón, Centro Municipal Acuático Deportivo.
- **Patrimonio:** Hacienda de Quinto, Torre del telégrafo óptico Quinta de las Monjas, Parroquia de Montequinto.
- **Educación:** CEIP Europa, Rafael Alberti, Gloria Fuertes, Ana María Matute, Poetas Andaluces, Ginés de los Ríos, Luis Cernuda; IES Hermanos Machado, Mariana de Pineda, María Galiana, Galileo Galilei; Escolapios, San Alberto Magno, Ramón Carande.
- **Plazas y parques:** plazas de Roma, Bólsena, Venecia y Parma; parques de Los Pinos, Miguel Hernández, Venecia, Cuatro Estaciones y de la Colina.
- **Metro línea 1:** Condequinto, Montequinto, Europa y Olivar de Quintos (según Wikipedia).

Que consten en los datos no garantiza que sigan abiertas ni que la lista esté completa.

## Resultados de la investigación

### Encaje con la ortofoto
![Datos sobre ortofoto](img/encaje_centro.jpg)

Centro de Montequinto, 700 × 700 m. Amarillo: ejes de calle. Cian: huellas con número de plantas. Rojo: huellas sin él. *Ortofoto PNOA, CC BY 4.0 scne.es; datos Overture y © colaboradores de OpenStreetMap.*

- Posición, orientación y forma coinciden a simple vista. La desviación aún no se ha medido.
- Hay dos niveles de detalle: donde la fuente es IGN cada casa es una huella; donde es OSM, una hilera entera es una sola pieza. Para reconocer las hileras habrá que dividirlas.
- En este recorte faltan plantas en 64 huellas, justo las manzanas grandes.

### Relieve
MDT de 5 m del IGN: de 19 a 96 m en el rectángulo analizado. Según el modelo global, Condequinto está a unos 28 m, el centro a 42 m y Olivar de Quintos a 72 m. Hay cuesta real y sostenida de norte a sur.

### OpenStreetMap completo (caja de trabajo)
| Dato | Presencia |
|---|---|
| Edificios con plantas | 19 de 263 |
| Vías de coche con nombre | 447 de 663 |
| Vías con carriles / con ancho | 111 / 0 |
| Con acera indicada | 19 |
| Pasos de peatones | 134 |
| Paradas de autobús / semáforos | 40 / 12 |
| Aparcamientos / piscinas / pistas | 34 / 65 / 53 |

Consecuencias: el ancho de calle y las aceras se medirán sobre ortofoto o se derivarán del tipo de vía y del hueco entre fachadas; el arbolado no consta y saldrá de LiDAR u ortofoto.

## Resultado de la fase 1
![Ortofoto y juego](img/comparacion_cenital.jpg)

El mismo recorte de 700 × 700 m: ortofoto PNOA (CC BY 4.0 scne.es) a la izquierda y vista cenital del juego a la derecha.

| Comprobación (`tools/verify.py`) | Resultado |
|---|---|
| Huellas de origen | 5.200, de ellas 4.873 dentro del límite jugable |
| Huellas mal cubiertas | 6, en el borde del rectángulo de trabajo |
| Cobertura media de las huellas | 99,35 % |
| Calles con nombre perdidas | 0 de 294 |
| Desfase con la ortofoto que mejor encaja | 0,5 m al este (resolución de la medida: 0,5 m) |
| Error de la malla de relieve (percentil 95) | 0,03 m respecto al MDT suavizado |
| Superficie jugable | 6,0 km² (8,0 desde la ampliación de los límites) |
| Árboles detectados | 14.599 |

**Qué es real:** trazado, huellas, relieve, nombres, piscinas, pistas, parques, cebras, paradas, semáforos, color de tejados y posición aproximada de los árboles.
**Qué es aproximado:** altura de 293 edificios, fachadas y su color, ancho de calle (por tipo de vía, recortado con el hueco entre fachadas).
**Qué es inventado:** farolas, vehículos aparcados, bancos, contenedores, plazas pintadas y especie de los árboles.

**Huellas desplazadas:** cuatro bloques de Cinequinto venían 7 m al este y 6 m al sur de su sitio y pisaban el carril. Se han movido con la ortofoto (`moved` en `tools/looks.json`).
**Ejes corregidos:** 331 nudos de calle de OSM se apartan entre 0,5 y 2,6 m cuando pasan tan cerca de una fachada que no caben calzada y acera.
**Ocupación de aparcamientos:** inventada. Bandas junto a la calle, 88 %; aparcamientos, 42 a 60 %; explanadas de tierra, 25 % y solo por los bordes.

### Edificios emblemáticos
![Edificio España y Mercado de Abastos](img/emblematicos.jpg)

Trazados a mano sobre la ortofoto: casetones, terrazas de dos colores, fuente y jardines del Edificio España; nave acristalada, terraza y conductos de Cinequinto; dos pabellones blancos con lucernario del Mercado. **Sus fachadas y la altura de esos volúmenes son aproximadas**: no se han encontrado imágenes ni descripciones abiertas.

### Calles y parcelas
![Calles](img/calles.jpg)

| Elemento | Origen | Cantidad |
|---|---|---|
| Vallas de pistas, colegios, deportivos y juegos | Perímetro real de OSM; tipo de valla supuesto | Pistas 5,4 km, juegos 0,7 km |
| Muretes delanteros | Deducidos: borde de acera con casa aislada detrás, o patio de adosado con menos de 4,5 m hasta la calzada | 42,7 km |
| Tapias entre vecinos y en solares | Deducidas: por el punto medio entre casas. **No son los linderos reales** (Catastro no es accesible desde aquí). También donde un aparcamiento linda con otra parcela | 79,6 km |
| Muros vistos en la ortofoto | Trazados uno a uno en `tools/walls.json` | Dos, junto a la piscina y los aparcamientos al sur de la avenida |
| Setos, malla del metro y quitamiedos de la A-376 | Su sitio sale de datos reales (piscinas, césped, vía, autovía); que exista en cada punto es supuesto | 12,7 km, 0,6 km y 7,4 km |
| Reja de comunidades con piscina y malla de solares vacíos | Contorno real de la manzana entre aceras; que esté cerrada es supuesto | Incluidas en los 16,3 km de reja y 24,4 km de malla totales |
| Cierre y césped de piscinas comunitarias | Piscina real de OSM; el jardín se supone a 8 m | 9,5 km, junto con los recintos |
| Acera hasta la fachada en hileras y bloques | Deducida y contrastada con la ortofoto | — |
| Tejados a cuatro aguas | Se ven en la ortofoto; pendiente supuesta | Chalés |
| Fuentes, hidrantes, aparcabicis, juegos | OSM | 5, 10, 1 y 13 |
| Especies de árbol, bancos, contenedores, plazas pintadas | **Inventados**, según el tipo de lugar | — |

Los muretes ante adosados se quitaron una vez porque la ortofoto mostraba acera pública en algunas hileras. Las capturas nuevas enseñan patios en otras. Se ponen solo donde el hueco es estrecho; en una muestra de 12 puntos sin ese límite, unos 8 coincidían con un muro visible. El filtro quita los fallos vistos, pero puede quedar alguno.

### Aceras y aparcamientos
![Aceras y aparcamientos](img/aceras_y_aparcamientos.jpg)

![Personajes, muros y nubes](img/personajes_muros_nubes.jpg)

| Qué | Cómo | Medida |
|---|---|---|
| Acera ante la fachada | El asfalto se retira a 1,7 m de cualquier edificio, salvo el carril imprescindible | Fachada a menos de 1 m del asfalto en el 1,2 % de los puntos |
| Acera en avenidas, vías de servicio y recintos de aparcamiento | Antes no tenían | Acera en el 99,5 % de los bordes de calle (sin autovía ni vías de servicio) |
| Aparcamiento en batería | Detectado en la ortofoto por la alternancia de coches; faltan tramos bajo árboles o en sombra | 14,3 km |
| Plazas en recintos | Recinto real de OSM; filas supuestas, alineadas con sus viales | 11.521 plazas en total |
| Coches | **Inventados**, 8 de cada 9 plazas dentro del límite | 5.266 |

### Aspecto de las promociones
![Promociones](img/promociones.jpg)

El usuario aportó diez capturas de la vista 3D de Google. Se usaron solo **para mirar**: contar plantas, y anotar colores, tipo de terraza y elementos que faltaban. No se ha medido ni calcado geometría de ellas (D-003, D-037) y no están en el repositorio. Las anotaciones están en `tools/looks.json`.

| Qué | Cómo | Certeza |
|---|---|---|
| Plantas de 49 edificios | Contadas a ojo en las capturas | Puede fallar una planta, sobre todo en los que se ven de lejos |
| Color y tipo de fachada de 77 edificios y 14 grupos de casas | A ojo; el módulo de ventanas es genérico | El conjunto se parece; cada ventana no está en su sitio |
| Dos bloques al norte de Cinequinto que faltaban en la fuente | Huella trazada sobre la ortofoto | Terminados, por indicación del usuario; el hueco contiguo sigue en obras (D-142) |
| Parroquia, hacienda contigua y su nave | Huella y cúpula sobre la ortofoto; alturas a ojo | Portada y espadaña a ojo |
| Muros «MONTEQUINTO» | El del oeste se ve en la ortofoto; el del este queda bajo árboles | Posición del segundo aproximada |
| Pistas deportivas | Color medio de cada una en la ortofoto | Medido, con brillo y saturación ajustados |
| Palmeras de la avenida de Condequinto y olivos de la rotonda | Se ven en capturas y ortofoto; separación regular supuesta | Aproximado |

Errores que destaparon las capturas: los bloques verdiblancos de la entrada tenían 13 plantas y son de 4; siete torres verdes tenían 4 o 13 y son de unas 9; las torres rosadas tenían 10 y son de unas 14.

**Siguen genéricos:** los chalés sueltos de Olivar de Quintos y Condequinto (se ven en las capturas, pero cada uno es distinto) y Residencial Sevilla-Golf, sin capturas.

### Edificios de forma singular
![Antes y ahora](img/singulares.jpg)

El usuario aportó otras 25 capturas de zonas difíciles: estaciones de metro, institutos, pabellones, mercado. El uso es el mismo: solo **para mirar** plantas, colores y tipo de cubierta. Los datos están en `tools/sites.json`: 45 emplazamientos.

| Qué | De dónde sale | Certeza |
|---|---|---|
| Contorno de los edificios | Huella de la fuente, partida en piezas sobre la ortofoto | Buena |
| Metro Olivar de Quintos, Escolapios, guardería de Condequinto y nave de talleres junto a la oficina municipal | Trazados de nuevo sobre la ortofoto: la fuente los daba desplazados o incompletos | Buena |
| Pasarela del metro de Condequinto | Ejes de rampas, escaleras y tablero de OSM; altura libre de 6 m supuesta | Trazado bueno, altura aproximada |
| Alturas de cada pieza | Contadas por plantas a ojo | ±1 planta |
| Forma de cubierta (dos aguas, a un agua, bóveda, pirámides, lonas) | Tipo visto en ortofoto y capturas; pendiente a ojo | Aproximada |
| Fachadas | Material y color a ojo; huecos genéricos | El conjunto se parece; cada ventana no está en su sitio |
| Tres patios de manzana | La fuente los daba por macizos; abiertos según la ortofoto | Buena |

Las escaleras de la pasarela se recorren como una rampa y no tienen peldaños dibujados.

### Capturas a pie de calle
![Antes y ahora](img/pie_de_calle.jpg)

El usuario aportó 18 capturas de Street View. El uso es el mismo: solo **para mirar**. Lo que se ha añadido está en `tools/details.json`, `tools/sites.json` y `tools/looks.json`, colocado sobre la ortofoto.

| Qué | Certeza |
|---|---|
| Gasolinera de San José de Calasanz: edificio y marquesina separados | Planta buena (ortofoto), alturas a ojo |
| Pabellón de la clínica dental y la bodega, centro social y cultural, central telefónica, supermercado, marquesina azul del colegio Gloria Fuertes | Planta de la fuente; materiales y alturas a ojo |
| Instituto Mariana de Pineda: torre de ladrillo entre alas grises. La fuente daba por edificada la explanada de la esquina | Buena |
| Pantalla acústica de la A-376 | Trazado leído en la ortofoto; **principio, final y paños transparentes, aproximados** |
| Puerta del parque de Los Pinos | **Sitio aproximado** |
| Palmeras de la entrada y de la glorieta de Los Pinos | Las de la glorieta, en su sitio; las de la entrada, aproximadas |
| Hitos y separadores azules, cuadrícula amarilla, badenes | Aproximados |
| Bordillos amarillos, rebajes rojizos y baldosa de dos tonos | Reales donde hay captura; en el resto del barrio, **por analogía** |
| Murales | Inventados: solo se imita que los hay |

No se han recogido los aires acondicionados y toldos de cada vivienda, el poste de madera con cables de la avenida de Los Pinos ni la franja verde pintada de la avenida de Montequinto.

### Capturas casi cenitales
![Antes, ahora y ortofoto](img/cenital.jpg)

El usuario aportó 22 capturas más: 14 casi cenitales, una aérea de la gasolinera y siete a pie de calle. Sirvieron para ver **qué faltaba**; lo añadido sale de la ortofoto del PNOA, que sí permite trazar (`tools/aerial.py`, `tools/courts.py`).

| Qué | De dónde sale | Certeza |
|---|---|---|
| 1.012 piscinas de chalés | Detectadas por color en la ortofoto | Sitio y tamaño buenos; forma simplificada; alguna puede ser un toldo o faltar |
| Suelo de patios, colegios y urbanizaciones: césped, pavimento o tierra | Color de la ortofoto | Buena en conjunto; bajo las copas de los árboles y en sombra **se supone** lo que hay al lado |
| Terraza de 4,5 m alrededor de las casas | **Por analogía**: el barro cocido se confunde con tierra en la foto | Aproximada |
| Claros de albero de los parques | Color de la ortofoto | Buena |
| 13 pistas que no estaban en OSM; líneas, porterías, canastas y redes | Contorno de la ortofoto; marcas según el deporte | Contorno bueno; marcas genéricas |
| Naves junto a la avenida de los Pinos | La fuente las daba como un solo bloque; partidas en dos filas con patio | Planta buena, alturas a ojo |
| Mediana de la A-376 con adelfas | Ancho entre calzadas de OSM | Buena; cada mata, aproximada |
| Parroquia (portada al norte y cúpula clara), centro infantil de la esquina, mercado, verja amarilla de las torres burdeos | Planta de la fuente u ortofoto; fachadas a ojo | Aproximada |
| Isletas con hitos y pintura verde de la gasolinera | Ortofoto | Aproximadas |

No se han recogido el contenedor marrón de orgánica, los escalones de la parroquia, los edificios auxiliares de la gasolinera ni los carteles publicitarios.

### Método descartado
Se probó a medir alturas por la longitud de las sombras en la ortofoto. Solo distinguía torres de 9 plantas o más; entre 2 y 7 plantas el ruido superaba a la señal.

## Pendiente
Alturas de bloques y estado actual de los edificios emblemáticos (la búsqueda no aclaró si siguen en uso).

### Cuatro capturas aéreas: torres verdes, colegio, Edificio España y parroquia
![Antes y ahora](img/capturas_aereas.jpg)

Mismo uso: solo **para mirar**. Las posiciones salen de la ortofoto.

| Qué | Certeza |
|---|---|
| Torres junto al metro: nueve o cuatro plantas por cuerpo, medianeras verdes u oliva, color de cada cubierta | Plantas contadas en la captura; alturas a ojo |
| Edificio España: castilletes con patios de luces, espadañas sobre los pasajes, tenis, fuente con seto, filas de coches, arbolado | Posición buena; alturas a ojo |
| Parroquia (fachada a la plaza), mercado de ladrillo, parque con caucho y placita redonda, quiosco | Buena; el dibujo de las fachadas, aproximado |
| Colegio de la calle Los Pinos: pistas, cubierta y arbolado; aparcamiento de la biblioteca | Buena; la cubierta no sale en la captura (D-095) |
| Patios traseros y azoteas de las casas en hilera | **Por analogía** en todo el barrio |

### Pulido del mapa, paquete 1: diez vistas aéreas
![El juego desde la cámara de las diez capturas](img/pulido_1.jpg)

Mismo uso: solo **para mirar**. La cámara del juego se coloca donde estaba la de cada captura y se comparan las dos imágenes; las correcciones se trazan sobre la ortofoto (D-138).

| Qué | Certeza |
|---|---|
| Calzadas: eje y ancho de 50 calles; cuatro patios de la avenida de Europa pasan a peatonales | Medido sobre la ortofoto |
| Aparcamiento: 114 tramos en batería o en ángulo, aparcamientos del club, de la calle privada de chalés y de la torre de Condequinto | Lado, tramo y ángulo, buenos; el número exacto de plazas, aproximado |
| Pareados del oeste, casa por casa; hileras en ángulo con cada tramo de tejado | Posición buena; fachadas genéricas |
| Huertos, 18 pistas y patios de colegio, suelo y césped de los patios de manzana | Buena; el dibujo de los bancales, aproximado |
| Arbolado: olivar, chalés, metro, huertos | Posición buena; especie supuesta |
| Solar junto al colegio, que OSM da por pista y es tierra | Buena |
| Obra de la calle Rómulo | **Inventada** dentro del solar real (D-142) |

Queda sin afinar: plazas en el aparcamiento privado junto a la glorieta (vista 5), color de las cubiertas de algunos chalés nuevos (blancas y planas en la realidad) y vallas interiores entre parcelas de chalé.

### Pulido del mapa, paquete 2: diez vistas aéreas
![El juego antes y después desde la cámara de las capturas del segundo paquete](img/pulido_2.jpg)

Mismo método y mismo uso que el paquete 1.

| Qué | Certeza |
|---|---|
| Cubiertas por promoción: teja a dos aguas en todas las casas de una hilera, o azoteas; tono de cada barrio | Tipo de cubierta, bueno; el tono, a ojo sobre las capturas. Qué casa lleva la azotea de barro o encalada, inventado |
| Chalés modernos, de azotea clara y muros blancos | Se deduce del color de la cubierta en la ortofoto: alguno puede estar equivocado |
| Avenida de Europa al sur de la glorieta: carril bici central, pasos de peatones y terrizo asfaltado con coches | Buena; el número de plazas, aproximado |
| 21 pasos de peatones que OSM no trae | Buena |
| Aparcamiento en batería o en ángulo de las calles junto al metro de Montequinto y de las del centro; filas del aparcamiento del metro Olivar de Quinto y del privado de la avenida de Montequinto, rojo y verde | Lado y tramo, buenos; número de plazas, aproximado. En el metro Olivar de Quinto mandan las filas de la ortofoto: en la captura, más reciente, parecen distintas |
| Solares de tierra enteros, talud de la autovía y mediana con más arbusto que adelfa | Buena |
| Campos de labor en tierra rojiza | La ortofoto es de verano y los da en rastrojo; las capturas, recién arados |
| Pistas de los bloques de la calle Venecia, del colegio y del club; suelos de colores y juegos de agua del parque Cuatro Estaciones; toldos verdes de Los Pinos | Posición buena; alto de los toldos, a ojo |
| Naves del polígono de la avenida de Montequinto, partidas en frentes de 26 m | **Por analogía**: el reparto real entre naves no consta |

Queda sin afinar: marquesinas y vado de autobuses del metro Olivar de Quinto, buhardillas de las hileras de la calle Genciana y cubierta por tramos de los locales junto al parque Cuatro Estaciones.

#### Segundo repaso: muros y calzadas
Las mismas diez vistas, ampliadas trozo a trozo.

![Parcelas de Condequinto cerradas y muro del metro Olivar de Quinto](img/pulido_2_muros.jpg)

| Qué | Certeza |
|---|---|
| Parcela de cada chalé cerrada por completo: murete y reja a la calle con portón y puerta, tapia con los vecinos | **Lindero deducido**: el reparto real de parcelas está en el Catastro, sin acceso. Se reparte el suelo por la casa más cercana, con su piscina |
| Patio delantero con murete y puerta en las casas en hilera que tienen sitio | Que existe, bueno; el fondo, calculado dejando 1,9 m de acera |
| 262 pasos de peatones más | Buena: salen de la ortofoto, revisados uno a uno |
| Avenida de Montequinto: carril bici verde pintado en el centro de la calzada, donde había una mediana de acera | Buena |
| Ancho igual en toda la calle si tiene los mismos carriles | Media de lo medido; las calles medidas a mano no cambian |
| A-376: línea de arcén continua y cuñas rayadas en los ramales | Que existen, bueno; el dibujo del rayado, normalizado |
| Metro Olivar de Quinto: la vía en trinchera entre dos muros corridos con malla | Buena; alto del muro, a ojo |
| Una sola malla entre pistas pegadas | Buena |

### Pulido del mapa, paquete 3: diez vistas aéreas
![El juego antes y después desde la cámara de las capturas del tercer paquete](img/pulido_3.jpg)

Mismo método y mismo uso que los paquetes anteriores: las capturas solo se miran; todo lo dibujado sale de la ortofoto.

| Qué | Certeza |
|---|---|
| Metro: vías con traviesas y carriles, en una zanja corrida entre muros de hormigón con malla | Buena; alto del muro, a ojo |
| Aparcamientos de los metros Condequinto y Olivar de Quinto: firme de hormigón claro, filas, árboles y plazas verdes de recarga | Buena; el número de plazas, aproximado |
| Autovía a la altura de Condequinto: franja de tierra con arbustos entre la autovía y la vía de servicio, paseo de palmeras y seto de cipreses | Franja, paseo y seto, buenos; el punto exacto de cada arbusto, aproximado |
| Colegios Gloria Fuertes, Mariana de Pineda, Rafael Alberti y San Alberto Magno: tapias y setos del perímetro, pistas sin jaula, color de cada pista y zonas de tierra | Buena; alto de las tapias, a ojo |
| Isletas rayadas junto al Rafael Alberti y a las pistas de Condequinto; medianas de césped con palmeras | Buena; el dibujo del rayado, normalizado |
| Pistas de Condequinto: la grande celeste y las tres azules | Buena |
| Casas beis junto al Rafael Alberti a dos aguas; hileras rosadas y casas blancas de Condequinto | Tipo de cubierta, bueno; el tono, a ojo |
| Prolongación de la pantalla acústica junto a la calle Ramón Carande y camino de tierra al oeste del metro Olivar de Quinto | Buena |

La ortofoto es posterior a las capturas. Donde no coinciden se deja lo más reciente: la cubierta blanca sobre la pista de Los Pinos, las placas solares y la explanada de la parroquia, sin el jardín de arena.

Queda sin afinar: escalera sur de la pasarela de Condequinto, banda marrón del bloque curvo, líneas amarillas y huerto del Rafael Alberti, invernaderos y lindes de los campos al oeste del metro Olivar de Quinto, y lo que ya quedaba del paquete 2.

### Muros, vallas y filas de aparcamiento sin cortes
Antes a la izquierda y ahora a la derecha: calle Venecia en los dos sentidos, pista de Condequinto y torre con jardín cerrado.

![Calle Venecia, pista de Condequinto y torre con jardín cerrado, antes y después](img/muros_y_filas.jpg)

| Qué | Certeza |
|---|---|
| Colegios, centros deportivos, piscinas, pistas, parques con reja y comunidades con piscina: cierre continuo, con puerta de reja o de malla donde entra un camino | Que están cerrados, bueno; **el sitio de cada puerta sin camino en OSM es inventado** |
| Comunidades con piscina: su jardín llega hasta la acera, y la reja va por ese borde | Bueno: contrastado con la ortofoto en la calle Venecia y alrededores |
| Parcelas con la piscina junto a la calle: el muro pasa por fuera de la piscina | Buena |
| Una fila de coches vista en parte de una acera sigue por toda la calle donde cabe | Regla indicada por el usuario. Contrastada con la ortofoto en Venecia, Siena, Messina, Vía Salaria y San José de Calasanz. No se aplica en calles casi sin edificios: allí los alcorques se confunden con coches |
| Pantalla acústica de la A-376, retranqueada 2 o 3 m: pisaba la calzada | Buena, sobre la ortofoto |
| Contenedores repartidos por las calles: en la fila de aparcamiento o en el borde de la acera, ya no en el carril | **Inventado** el sitio de cada uno |

## Ampliación de los límites

![Mapa de pausa, golf, canal y calle cortada](img/limites.jpg)

| Qué | Certeza |
|---|---|
| Calles, greens, salidas, búnkeres, lagos y caminos del campo de golf | Buena: OSM, contrastado con la ortofoto |
| Banderas: 17, en los hoyos de OSM | Buena la posición; el color es inventado |
| Color de la hierba y la arena | Aproximado, a ojo sobre la ortofoto |
| Casa club, de una planta | **Sin medir.** La fuente no da altura |
| Marquesina del aparcamiento y puestos de prácticas | Planta real; altura aproximada |
| Especies de los árboles del golf y de la ribera | **Inventadas**, por el aspecto de la copa |
| Canal del Bajo Guadalquivir: eje de OSM y 17 m de agua | Buena. El contorno que trae OSM está marcado por sus autores como pendiente de corregir y no se usa. El color va algo más frío que el real para que no parezca un camino |
| Laguna al este del golf | Orilla trazada sobre la ortofoto: OSM la dibuja mucho mayor |
| Hielotrón: solera sin edificio | Buena: `building=ruins` y cero plantas en OSM; en la ortofoto solo queda el suelo. **Los cascotes son inventados** |
| Vallas de corte en las calles que salen del mapa | **Inventadas** |
