# Requisitos técnicos

## Cerrados por el encargo
- 100 % navegador, 3D en tiempo real, solo ficheros estáticos.
- Sin backend, cuentas ni multijugador.
- Sin servicios externos necesarios en ejecución: los datos geográficos se procesan **antes** y se publican con el juego.
- Herramientas gratuitas y abiertas cuando sean viables; licencias comprobadas.
- El mapa no se carga completo de forma ineficiente.

## Aprobados en el bloque 4 (D-016)
- **Dispositivos:** ordenador con teclado y ratón. Sin móvil.
- **Navegadores:** Chrome, Edge y Firefox recientes. Safari, sin garantía.
- **Equipo mínimo:** gráfica integrada de los últimos 5 años, 8 GB de RAM.
- **Fluidez a 1080p:** objetivo 60 FPS, nunca por debajo de 30 en zonas densas. Se permite bajar la resolución interna.
- **Descarga inicial:** máximo 30 MB; el resto del mapa se carga al moverse.

## Distribución (D-020)
Solo en local por ahora. Se entrega como ficheros estáticos, así que publicarlo después no exige cambios. Un navegador no carga módulos desde `file://`: hará falta un servidor local de un solo comando.
