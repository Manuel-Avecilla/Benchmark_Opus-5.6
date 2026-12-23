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

## Pendiente
Alturas de bloques, límite jugable exacto, desviación medida y estado actual de los edificios emblemáticos (la búsqueda no aclaró si siguen en uso).
