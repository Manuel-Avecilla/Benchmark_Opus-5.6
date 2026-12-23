# Riesgos y limitaciones

| ID | Riesgo | Impacto | Respuesta |
|---|---|---|---|
| R1 | Faltan alturas en edificios que suman cerca del 47 % de la huella | Alto: los bloques definen el perfil del barrio | Catastro o LiDAR |
| R2 | Catastro limita la IP compartida y CNIG exige verificación humana | Alto: son las fuentes de alturas (R1) | Descarga manual por el usuario; si no, altura estimada por tipología y marcada |
| R3 | Ninguna fuente abierta comprobada aporta aspecto de fachadas | Alto para reconocer edificios | Buscar imágenes abiertas (cobertura sin comprobar); si no hay, fachada por tipo marcada como aproximada. No habrá fotos del usuario |
| R4 | Licencia de Google incompatible con extraer modelos | Medio | No depender de Google |
| R5 | ODbL obliga a atribuir y puede obligar a compartir la base derivada | Medio | Conservar procedencia y publicar los datos derivados |
| R6 | Marca «GTA» y nombres comerciales reales | Medio si se publica | Comercios sin logotipos (D-012); nombre visible propio (D-020) |
| R7 | Datos desactualizados | Medio | Contrastar fuentes y fechas entre sí |
| R8 | Nadie con conocimiento local revisará el mapa | Alto: el parecido es el objetivo principal | Comprobación automática y comparación con imágenes abiertas |
| R9 | Tres familias de vehículo multiplican física, animación y pruebas | Medio: puede restar tiempo al mapa | Coches primero (D-014) |
| R10 | El entorno de desarrollo solo renderiza por software y no mide FPS reales | Medio | Contador de FPS integrado y prueba en el equipo del usuario |
| R11 | Pasos a distinto nivel (A-376, metro) que el relieve de 5 m no refleja | Medio: calles hundidas o puentes imposibles | Resuelto con tableros en `tools/decks.py`. El MDT no los recoge: gálibo y rampas son aproximados, y en el paso inferior se eleva la autovía en vez de excavar |
| R12 | Licencias de Catastro y LiDAR sin leer | Medio | Leerlas antes de incorporar datos |
| R13 | Assets libres de estilos distintos | Bajo | De momento no se usa ninguno (D-028) |
