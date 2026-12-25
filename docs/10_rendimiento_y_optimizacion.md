# Rendimiento y optimización

## Objetivos aprobados
| Métrica | Valor |
|---|---|
| FPS objetivo / mínimo a 1080p | 60 / 30 |
| Tiempo por fotograma objetivo / máximo | 16,7 ms / 33,3 ms |
| Descarga inicial | 30 MB |
| Equipo de referencia | Gráfica integrada, 8 GB de RAM |

## Magnitud conocida
Unos 3.500 edificios y 1.400 segmentos de vía en la caja de trabajo. La carga la marcarán fachadas, vegetación, vehículos y sombras.

## Orden de recorte
Primero sombras, después distancia de visión; el detalle de edificios, lo último.

## Medición del mapa base
Los 5.262 edificios de la caja ampliada, como prismas simples:

| | Valor |
|---|---|
| Triángulos | 176.000 |
| Memoria de GPU estimada (16 B por vértice) | 5 MB |
| Huellas comprimidas | 0,2 MB |

**Conclusión:** los volúmenes de todo el mapa caben siempre en memoria. No hace falta cargar y descargar edificios: basta con cargar por sectores el **detalle** (fachadas, rótulos, mobiliario, vegetación, colisiones finas).

## Presupuestos propuestos (por validar midiendo)
| Recurso | Límite por fotograma |
|---|---|
| Triángulos visibles | 500.000 |
| Draw calls | 200 |
| Texturas en GPU | 128 MB |
| Vehículos en movimiento / peatones | 15 / 15 |

## Técnicas
Sectores de 200 m con geometría fusionada, volumen base lejano y detalle cercano, instancias para árboles y mobiliario, atlas de texturas pequeñas, luz fija precalculada por vértice, sombra dinámica solo junto al jugador y resolución interna adaptable.

## Medido en el juego
| | Valor |
|---|---|
| Datos del mapa completo | 16,9 MB |
| Código | 0,8 MB (0,22 MB comprimido) |
| Triángulos por fotograma, sombras incluidas (156 puntos en rejilla) | mediana 432.000; 95 % por debajo de 577.000; máximo 631.000 (un 8 % más de mediana que antes de los patios y las azoteas: 399.000). **Pasa del presupuesto de 500.000 en las zonas más densas** |
| Draw calls (156 puntos) | mediana 164; 95 % por debajo de 199; máximo 224 |
| Un coche de cerca / de lejos | 2.500 / 400 triángulos |
| Simulación (14 coches y 14 peatones) | 0,1-0,2 ms por paso |

Las marcas viales y los bordillos dejan de dibujarse a 250 m, y el suelo de los patios pasa por debajo de las casas en vez de recortarse.

Como el mapa entero pesa 17 MB, no se descargan sectores: se cargan todos al empezar y se dejan de dibujar por distancia. Simplifica D-025.

## Límite de este entorno
Solo hay renderizado por software (SwiftShader): puedo comprobar que todo funciona y contar triángulos y draw calls, pero **no medir FPS reales**. Hará falta probarlo en tu equipo.
