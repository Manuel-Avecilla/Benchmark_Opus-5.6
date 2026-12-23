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

## Pendiente
Presupuestos de triángulos, draw calls y memoria: se fijarán en la investigación y se validarán midiendo. Este entorno de desarrollo no tiene gráfica integrada real, así que los FPS finales habrá que medirlos en un equipo del usuario.
