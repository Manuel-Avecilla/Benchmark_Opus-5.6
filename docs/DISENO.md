# Documento de diseño y especificación técnica

## Simulador forestal incremental 3D para Android

**Versión:** 1.0\
**Estado:** Documento inicial de diseño\
**Plataforma objetivo:** Android\
**Orientación:** Horizontal\
**Modo de juego:** Un jugador, sin conexión como objetivo de diseño\
**Modelo comercial:** Gratuito, sin anuncios ni micropagos\
**Nombre provisional:** Lumber Simulator

------------------------------------------------------------------------

## 1. Resumen ejecutivo

El proyecto consiste en un videojuego 3D para móviles que combina
simulación forestal, progresión incremental, transporte físico de
recursos, procesamiento industrial y construcción modular.

El jugador comienza en una pequeña cabaña situada en un bosque. Dispone
de una herramienta básica y debe talar árboles, trocear la madera,
transportarla y venderla para conseguir dinero. Los beneficios permiten
adquirir herramientas más eficientes, vehículos, acceso a nuevas zonas
forestales, maquinaria y terrenos donde construir una fábrica
personalizada.

La característica diferenciadora del juego es la interacción física con
los recursos. Los troncos, ramas y otros materiales son objetos físicos
que pueden caer, rodar, colisionar, apilarse, transportarse y
procesarse. El jugador manipula manualmente los recursos y realiza todas
las tareas productivas.

El juego no incluye trabajadores, NPC productivos, experiencia, niveles,
producción fuera de pantalla ni ingresos pasivos. El progreso depende
del trabajo realizado por el jugador y de las herramientas e
instalaciones que vaya adquiriendo.

### 1.1. Pilares de diseño

1.  **Trabajo manual:** el jugador tala, recoge, transporta, carga y
    alimenta las máquinas.
2.  **Física satisfactoria:** los recursos son objetos con masa,
    colisiones y comportamiento físico.
3.  **Progresión tangible:** las mejoras permiten trabajar con árboles
    mayores y mover más recursos.
4.  **Exploración por zonas:** las regiones forestales se desbloquean
    progresivamente.
5.  **Construcción modular:** el jugador diseña y organiza su propia
    fábrica.
6.  **Procesamiento visible:** las máquinas transforman físicamente los
    materiales.
7.  **Estética sencilla y atractiva:** modelos simples, suaves y de
    pocos detalles, con iluminación cuidada.
8.  **Diseño móvil:** controles táctiles claros y rendimiento estable en
    dispositivos Android de gama media.

------------------------------------------------------------------------

## 2. Experiencia de juego

### 2.1. Ciclo principal

El ciclo de juego previsto es:

1.  Explorar una zona forestal.
2.  Localizar un árbol adecuado.
3.  Talarearlo con la herramienta equipada.
4.  Trocear el tronco y separar ramas aprovechables.
5.  Recoger, arrastrar o transportar las piezas.
6.  Cargar los recursos en un vehículo o llevarlos manualmente.
7.  Trasladarlos al punto de venta o a la fábrica.
8.  Venderlos directamente o procesarlos para aumentar su valor.
9.  Obtener dinero.
10. Comprar herramientas, vehículos, maquinaria, accesos o terrenos.
11. Repetir el ciclo con recursos de mayor valor y mayor escala.

El jugador conserva el control directo de todas las actividades. Las
máquinas automatizan únicamente el procesamiento y el transporte interno
una vez alimentadas y conectadas.

### 2.2. Progresión

No existe experiencia ni nivel del jugador. La progresión se basa en
dinero, compras y requisitos específicos.

Los avances pueden desbloquearse mediante una combinación de: - Pago de
acceso a una zona. - Compra de una herramienta o vehículo requerido. -
Cumplimiento de objetivos comerciales, como vender cierta cantidad de
madera. - Compra de planos o equipamiento.

La progresión debe ampliar las posibilidades del jugador sin eliminar la
necesidad de trabajar manualmente.

### 2.3. Sin final

El juego no tendrá una condición de victoria definitiva. El jugador
podrá continuar ampliando su explotación, adquiriendo terrenos,
mejorando su equipamiento y reorganizando su fábrica.

------------------------------------------------------------------------

## 3. Mundo y mapa

### 3.1. Estructura por zonas

El mundo estará dividido en zonas forestales independientes conectadas
mediante caminos, pasos o accesos definidos. No será un único mundo
abierto sin divisiones.

Cada zona tendrá: - Una identidad visual propia. - Una o varias especies
de árboles predominantes. - Rangos de tamaño de árbol característicos. -
Un valor económico asociado a sus recursos. - Un precio de desbloqueo. -
Posibles obstáculos naturales y caminos de acceso.

Las zonas más avanzadas albergarán árboles de mayor tamaño, especies más
valiosas y recursos que exijan mejores herramientas o métodos de
transporte.

### 3.2. Terrenos de construcción

Los terrenos edificables estarán distribuidos por diferentes zonas del
mapa. Cada parcela: - Se compra por separado. - Tiene un precio que
aumenta según la zona y el tipo de árbol que crece en ella. - Está
completamente nivelada. - Dispone de una cuadrícula de construcción. -
Tiene dimensiones y límites definidos.

La cabaña inicial no permite construir. La construcción solo se realiza
en parcelas adquiridas.

### 3.3. Límites naturales

El mapa se delimita mediante elementos naturales, como montañas,
acantilados y océano. El agua funciona como una barrera no transitable:
no se nada ni se interactúa físicamente con ella.

Los lagos y masas de agua pueden separar regiones y obligar al jugador a
rodearlas o pagar por un acceso alternativo.

### 3.4. Árboles y regeneración

Los árboles talados dejan un tocón. La regeneración será extremadamente
lenta y no debe convertirse en una fuente rápida de recursos.

El mundo no debe estar saturado de árboles. La distribución será
relativamente dispersa para incentivar la exploración y el
desplazamiento entre grupos de árboles.

### 3.5. Tiempo y clima

No se implementarán ciclos de día y noche ni cambios meteorológicos en
la primera versión. La iluminación será principalmente estética y
estable.

------------------------------------------------------------------------

## 4. Árboles, especies y tala

### 4.1. Variación individual

Cada árbol tendrá una especie y dimensiones generadas dentro de un
rango. Dos árboles de la misma especie podrán ser delgados, medianos o
gruesos.

Los árboles de zonas avanzadas tendrán rangos de tamaño mayores.

Datos conceptuales de cada árbol: - Identificador de especie. -
Altura. - Diámetro del tronco. - Forma general. - Número, tamaño y
distribución de ramas. - Resistencia de corte. - Masa estimada. - Valor
de la madera. - Material o tipo de madera resultante.

La variación debe ser controlada para que los árboles sean diferentes
sin producir formas absurdas o recursos imposibles de manipular.

### 4.2. Interacción de tala

La interacción depende de la herramienta:

**Hacha** - El jugador selecciona una zona del tronco. - Cada golpe
reduce el progreso del corte. - Una franja visual negra o roja muestra
el avance. - Al completarse el corte, el árbol se separa
automáticamente.

**Motosierra** - El jugador mantiene pulsada la zona que desea cortar. -
El progreso aumenta mientras mantiene la interacción. - La velocidad
depende de la herramienta y de las características del árbol.

No se simula la deformación ni el corte progresivo de la geometría con
cada golpe. El progreso se representa visualmente mediante una marca.

### 4.3. Tala del árbol completo

Cuando se completa el corte principal: - No se reproduce una caída
física ni una inclinación del árbol. - La copa y las hojas desaparecen
mediante un efecto de desvanecimiento. - El tronco y las ramas
aprovechables aparecen como objetos físicos. - El tocón permanece en el
terreno.

La transición debe ser visualmente satisfactoria y evitar que los
objetos aparezcan de forma brusca o se solapen incorrectamente.

### 4.4. Troceado de troncos

El jugador puede cortar un tronco en prácticamente cualquier punto,
seleccionando la ubicación de corte. Hay excepciones estructurales: las
uniones entre el tronco principal y las ramas tendrán puntos de
separación predefinidos para garantizar un corte limpio.

Cada corte genera piezas físicas independientes. Las piezas deben
conservar: - Su longitud y diámetro correspondientes. - Su masa
calculada o asignada. - Sus materiales y especie de origen. - Sus
superficies de corte. - Su comportamiento de colisión.

La geometría dinámica debe diseñarse con especial cuidado para evitar
mallas inválidas, huecos, normales incorrectas o colisiones demasiado
costosas.

### 4.5. Especies y valor

Las especies son un eje principal de progresión. Deben diferenciarse
por: - Apariencia. - Tamaño habitual. - Peso y densidad. - Resistencia
al corte. - Valor de venta. - Productos que pueden obtenerse al
procesarlas.

El tamaño individual también influye en la cantidad de material y el
valor resultante.

------------------------------------------------------------------------

## 5. Física e interacción con objetos

### 5.1. Principio general

Los recursos forestales son objetos físicos, no contadores abstractos.
Troncos, ramas, tablones y productos pueden caer, rodar, colisionar y
apilarse.

El jugador solo puede interactuar directamente con objetos relacionados
con la actividad forestal. No se pretende que todos los elementos
decorativos del mundo sean manipulables.

### 5.2. Sistema de agarre

La recogida está inspirada en la interacción de objetos de
*Astroneer*: - El jugador apunta o selecciona un objeto permitido. - El
objeto se eleva y queda suspendido delante del personaje. - Sigue la
posición objetivo del sistema de agarre. - El jugador puede soltarlo en
cualquier momento. - Al soltarlo, recupera su simulación física normal.

No se requiere una animación compleja de levantamiento. El efecto debe
ser claro, estable y satisfactorio.

### 5.3. Restricciones por tamaño

La interacción depende de las dimensiones y la masa del objeto:

  Categoría     Interacción prevista
  ------------- --------------------------------------------------
  Muy pequeño   Levantar y transportar
  Pequeño       Levantar y cargar en vehículos
  Mediano       Arrastrar o mover con dificultad
  Grande        Arrastrar con fuertes limitaciones
  Gigante       No manipulable manualmente o requiere maquinaria

Los límites exactos se definirán durante el prototipado. Deben evitarse
umbrales arbitrarios que permitan levantar objetos visualmente enormes.

### 5.4. Física de troncos y carga

Los troncos deben: - Tener gravedad y colisiones. - Rodar cuando su
forma y pendiente lo permitan. - Interactuar con el suelo, vehículos y
otros troncos. - Apilarse sin atravesarse. - Poder caer de vehículos en
movimiento. - Reaccionar al peso y a los movimientos del vehículo.

La física debe ser convincente y consistente, no necesariamente una
simulación científica perfecta.

### 5.5. Escalabilidad física

La prioridad elegida es permitir muchos objetos físicos simultáneos.
Para mantener el rendimiento en Android se utilizarán niveles de
simulación:

-   **Cercanos:** simulación física completa para los objetos
    relevantes.
-   **Intermedios:** colisiones y actualizaciones simplificadas cuando
    sea posible.
-   **Lejanos:** simulación reducida o suspendida si no afecta al estado
    del juego.
-   **Almacenados:** los recursos dentro de almacenes se representan
    mediante datos y no como cuerpos físicos activos.

La transición entre estados debe conservar la cantidad, especie,
dimensiones y valor de los recursos. El jugador no debe perder objetos
al entrar o salir de un almacén.

No se debe afirmar que existe una cantidad ilimitada de objetos físicos.
El objetivo es soportar grandes cantidades mediante optimización, con
límites prácticos determinados por las pruebas en dispositivos reales.

------------------------------------------------------------------------

## 6. Herramientas e inventario

### 6.1. Herramientas como objetos físicos

Las herramientas son objetos físicos del mundo. Se pueden recoger,
llevar, colocar en la espalda y soltar en la base.

El jugador puede transportar un máximo de dos herramientas. Las
herramientas depositadas permanecen en el mundo como objetos físicos,
salvo que se encuentren en un sistema de almacenamiento que las gestione
de forma optimizada.

### 6.2. Durabilidad

Las herramientas no tienen durabilidad. Nunca se rompen ni necesitan
reparación.

### 6.3. Estadísticas

Las herramientas pueden diferenciarse mediante: - Potencia: progreso
generado por golpe o unidad de tiempo. - Velocidad: rapidez de
ejecución. - Capacidad: diámetro o tamaño máximo de árbol que pueden
cortar. - Tipo de interacción: golpes, mantener pulsado u otra acción
específica.

Las herramientas de mayor nivel deben mejorar el rendimiento de forma
tangible, no limitarse a cambiar de apariencia.

### 6.4. Compra y equipamiento

Las herramientas se adquieren en tiendas físicas del mundo. Los
dependientes de las tiendas son personajes estáticos y no realizan
actividades productivas.

------------------------------------------------------------------------

## 7. Vehículos y transporte

### 7.1. Conducción

Los controles serán sencillos y adaptados a pantalla táctil, pero la
respuesta física incluirá: - Suspensión. - Inercia. - Peso. -
Aceleración y frenado. - Reacción a irregularidades del terreno. -
Influencia de la carga sobre el comportamiento.

### 7.2. Carga física

La capacidad de transporte depende del espacio real disponible en el
vehículo. Los troncos se colocan manualmente y pueden apilarse.

Los objetos pueden desplazarse, caer o rodar durante la conducción,
especialmente al pasar por irregularidades o realizar maniobras.

### 7.3. Progresión de vehículos

Los vehículos avanzados permiten transportar: - Más volumen. - Troncos
de mayor tamaño. - Cargas más pesadas.

Podrán existir vehículos especializados y, en etapas avanzadas, sistemas
de carga como grúas o mecanismos específicos. Su implementación concreta
queda pendiente de priorización.

### 7.4. Daños

No habrá daños, desgaste ni reparaciones de vehículos.

------------------------------------------------------------------------

## 8. Economía y venta

### 8.1. Fuente de ingresos

El dinero se obtiene mediante la venta física de madera y productos
procesados. No hay ingresos pasivos ni generación de dinero mientras el
juego está cerrado.

### 8.2. Punto de venta

La venta se realiza en un punto específico del mundo. El jugador debe
transportar la madera y depositarla en el área correspondiente.

El sistema debe identificar los recursos aceptados y calcular su valor
de venta.

### 8.3. Valor de los recursos

El precio se determina mediante una combinación de: - Especie. -
Dimensiones o volumen. - Calidad. - Nivel de procesamiento. - Tipo de
producto final.

Los valores base deben ser comprensibles y equilibrados. No se ha
decidido todavía si los precios fluctúan; la primera implementación debe
utilizar precios fijos para facilitar el equilibrio.

### 8.4. Decisiones económicas

El jugador decide entre: - Vender troncos sin procesar. - Transformarlos
para aumentar su valor. - Utilizar madera refinada como material de
construcción. - Guardar materiales para utilizarlos más adelante.

------------------------------------------------------------------------

## 9. Procesamiento industrial

### 9.1. Principios

Las máquinas reciben materiales físicos y producen objetos físicos. El
jugador introduce manualmente la materia prima. A partir de ese momento,
la máquina realiza el proceso automáticamente.

No hay límite artificial de almacenamiento o cantidad total procesable,
pero cada máquina tiene una velocidad de procesamiento. La capacidad
práctica depende del flujo de entrada, salida y del rendimiento técnico
del juego.

### 9.2. Máquinas previstas

**Cortadora** - Recibe troncos. - Los transforma en tablones u otras
piezas de madera.

**Refinadora** - Recibe madera básica. - Produce madera refinada de
mayor valor.

**Trituradora** - Convierte ramas y madera apta en astillas.

**Prensa** - Transforma astillas en productos compactados.

**Clasificadora** - Separa productos según tipo o calidad.

**Cintas transportadoras** - Mueven materiales entre máquinas. - Deben
conectarse físicamente a entradas y salidas compatibles. - Permiten
crear cadenas de producción.

### 9.3. Flujo de materiales

Las máquinas deben tener entradas y salidas visibles. Por ejemplo: 1. El
jugador introduce un tronco en una cortadora. 2. La máquina procesa el
tronco. 3. Los tablones salen por una abertura. 4. Los tablones caen o
se depositan sobre una cinta. 5. La cinta los transporta a otra máquina
o a un punto de almacenamiento.

### 9.4. Electricidad y combustible

No se implementarán sistemas de electricidad, generadores, redes
eléctricas ni combustible para las máquinas en la primera versión.

### 9.5. Conexión de máquinas

La conexión entre máquinas debe ser funcional, no meramente decorativa.
Las cintas deben reconocer entradas y salidas y transportar materiales
compatibles.

------------------------------------------------------------------------

## 10. Construcción y terrenos

### 10.1. Parcelas

Cada parcela se compra individualmente. Está nivelada y dispone de una
cuadrícula para construir. La cabaña inicial queda excluida de este
sistema.

### 10.2. Construcción modular

El jugador podrá construir desde cero utilizando elementos
individuales: - Suelos. - Paredes. - Pilares. - Puertas. - Ventanas. -
Techos. - Escaleras. - Elementos decorativos.

También podrán existir estructuras prediseñadas que se colocan como
unidades completas. Ambos métodos deben convivir.

### 10.3. Coste

Los planos y elementos de construcción se desbloquean o compran. Las
estructuras requerirán madera refinada, de modo que el jugador debe
decidir si vende el material o lo utiliza para ampliar su fábrica.

### 10.4. Funcionalidad

Los edificios sirven principalmente para organizar y estructurar la
fábrica. No se les asignan bonificaciones económicas o productivas en la
primera versión, salvo que una función específica lo requiera.

------------------------------------------------------------------------

## 11. Almacenamiento y rendimiento

Los almacenes tienen una función importante de optimización. Permiten
guardar recursos sin mantener todos los objetos como cuerpos físicos
activos.

### 11.1. Funcionamiento esperado

-   El jugador deposita recursos en una zona de almacenamiento.
-   El juego registra los recursos y sus características relevantes.
-   Los objetos almacenados dejan de requerir simulación física
    continua.
-   Al retirarlos, se vuelven a materializar como objetos físicos.

### 11.2. Integridad de los recursos

El almacenamiento debe conservar: - Tipo de recurso. - Especie y
procedencia, cuando corresponda. - Dimensiones. - Cantidad. - Valor. -
Estado de procesamiento.

El sistema no debe duplicar ni eliminar recursos al guardar, cargar o
convertir objetos físicos en datos.

------------------------------------------------------------------------

## 12. Personajes, animación y narrativa

### 12.1. Personajes

Habrá pocos personajes. El jugador es el protagonista y no hay NPC que
trabajen, produzcan o acompañen al jugador.

Los dependientes de las tiendas permanecen quietos. No se requieren
diálogos.

### 12.2. Sonido

Los personajes pueden emitir murmullos y sonidos breves. El entorno debe
utilizar sonidos de herramientas, motores, madera, máquinas y objetos
físicos para reforzar la sensación de interacción.

### 12.3. Animaciones

Las animaciones deben ser fluidas y satisfactorias, especialmente: -
Tala con hacha. - Uso de motosierra. - Movimiento del personaje. -
Conducción. - Interacción con herramientas.

La recogida de troncos utiliza el sistema de suspensión delante del
jugador y no necesita una animación de levantamiento tradicional.

### 12.4. Inicio narrativo

El juego comienza con el jugador en una pequeña cabaña. Encuentra una
hacha vieja y empieza a talar árboles para obtener sus primeros
ingresos.

Una introducción visual breve enseña a: 1. Talar. 2. Recoger madera. 3.
Transportarla. 4. Venderla. 5. Comprar mejores herramientas.

La narrativa es mínima y el progreso económico constituye el hilo
conductor.

------------------------------------------------------------------------

## 13. Dirección artística

### 13.1. Referencias

La apariencia general toma como referencia la simplicidad geométrica y
las formas suaves de *Gang Beasts*, sin imitar su textura de plastilina.

### 13.2. Modelado

-   Modelos 3D de baja complejidad.
-   Siluetas claras y reconocibles.
-   Formas redondeadas y suaves.
-   Pocos detalles pequeños.
-   Texturas sencillas o superficies con materiales planos.
-   Diferenciación clara entre especies, herramientas y máquinas.

> **Desde la 0.8:** la referencia visual es *Gang Beasts*. Personajes de
> una sola masa blanda, sin cara y con los brazos colgando; objetos de
> pocas piezas gordas; colores lisos, sin texturas.

### 13.3. Iluminación

La iluminación tendrá prioridad estética. Se buscará: - Luz ambiental
agradable. - Sombras suaves. - Oclusión ambiental moderada. - Colores
cálidos y agradables. - Lectura visual clara de los objetos.

La calidad de iluminación deberá adaptarse al rendimiento de Android de
gama media.

### 13.4. Cámara

Cámara en tercera persona, elevada y con inclinación. No será
completamente cenital. Debe permitir observar al personaje, el terreno y
los objetos cercanos sin perder la sensación de profundidad.

La cámara debe facilitar la interacción con troncos, máquinas y
vehículos.

------------------------------------------------------------------------

## 14. Interfaz y controles

### 14.1. Orientación

El juego se desarrolla en horizontal.

### 14.2. Controles previstos

-   Joystick izquierdo: movimiento.
-   Zona derecha: control de cámara.
-   Botón contextual: interacción con objetos, máquinas y puntos de
    interés.
-   Acción de recoger/soltar.
-   Acción de corte o uso de herramienta.
-   Controles específicos de conducción al entrar en un vehículo.

La interfaz debe evitar demasiados botones permanentes. Las acciones
disponibles dependerán del objeto seleccionado y del contexto.

### 14.3. Diseño visual de la interfaz

El idioma inicial será español, pero la interfaz debe depender poco del
texto. Se priorizarán: - Iconos. - Dibujos explicativos. - Indicadores
visuales. - Símbolos de aceptar y cancelar. - Representaciones de
herramientas y recursos.

### 14.4. Accesibilidad e intuitividad

El jugador debe poder identificar qué puede hacer con un objeto mediante
señales visuales y controles contextuales, sin necesitar leer
instrucciones largas.

------------------------------------------------------------------------

## 15. Guardado y persistencia

El juego tendrá guardado automático.

Debe conservar: - Dinero. - Herramientas adquiridas. - Herramientas
depositadas. - Vehículos. - Zonas desbloqueadas. - Parcelas compradas. -
Construcciones. - Estado de máquinas. - Recursos almacenados. - Objetos
físicos relevantes que permanezcan en el mundo.

### 15.1. Persistencia de objetos

No es necesario guardar indefinidamente cada objeto irrelevante que haya
quedado en cualquier parte del mapa. Se deberá definir una política de
persistencia para los recursos sueltos.

Propuesta inicial: - Objetos importantes en la base: persistentes. -
Recursos dentro de almacenes: persistentes mediante datos. - Carga de
vehículos: persistente. - Recursos abandonados lejos de la base: pueden
desaparecer tras un periodo definido. - Estado de árboles y zonas:
persistente según las reglas de regeneración.

La política exacta debe comunicarse al jugador si puede provocar la
desaparición de recursos.

------------------------------------------------------------------------

## 16. Plataforma y requisitos de rendimiento

### 16.1. Plataforma inicial

-   Android.
-   Un jugador.
-   Orientación horizontal.
-   Objetivo de rendimiento: dispositivos de gama media.
-   Juego completamente gratuito.
-   Sin anuncios.
-   Sin micropagos.
-   Sin compras dentro de la aplicación.

La compatibilidad con iOS queda fuera del alcance inicial.

### 16.2. Prioridades de rendimiento

1.  Mantener controles fluidos.
2.  Evitar caídas graves de rendimiento durante la manipulación de
    troncos.
3.  Controlar el número de cuerpos físicos activos.
4.  Optimizar colisiones de troncos y ramas.
5.  Reducir el coste de objetos lejanos.
6.  Utilizar almacenes para suspender la física de recursos guardados.
7.  Reducir geometría y materiales innecesarios.
8.  Optimizar sombras e iluminación.

### 16.3. Física masiva: criterio de implementación

La intención es soportar muchos objetos físicos simultáneos, pero no
todos deben estar calculándose con máxima precisión todo el tiempo.

Se recomienda: - Colisionadores simples para objetos lejanos. -
Activación de física detallada cerca del jugador. - Agrupación o
simplificación de objetos cuando no sean manipulables. - Límites de
velocidad y estabilidad para evitar vibraciones. - Gestión cuidadosa de
pilas de troncos. - Pruebas de estrés con cantidades crecientes de
objetos.

No debe sacrificarse la estabilidad de la simulación por conseguir una
cifra elevada de objetos.

------------------------------------------------------------------------

## 17. Arquitectura técnica recomendada

La elección definitiva del motor debe validarse con prototipos. Para
este proyecto conviene evaluar especialmente Godot y Unity.

### 17.1. Criterios de elección

  Criterio                         Importancia
  -------------------------------- -------------------
  Exportación Android              Imprescindible
  Física 3D                        Muy alta
  Rendimiento con muchos objetos   Muy alta
  Herramientas de depuración       Alta
  Facilidad de uso con IA          Alta
  Coste de licencia                Debe ser gratuito
  Comunidad y documentación        Alta
  Construcción de UI táctil        Alta

### 17.2. Recomendación inicial

**Godot** es el candidato inicial por su naturaleza gratuita y de código
abierto, su flujo de trabajo accesible y la posibilidad de desarrollar
sin costes de licencia. Sin embargo, la física masiva y el corte
dinámico de troncos deben probarse antes de comprometerse con el motor.

**Unity** también merece una evaluación técnica, especialmente por su
ecosistema y herramientas, pero deben revisarse sus condiciones vigentes
y el alcance de su plan gratuito antes de adoptarlo.

No se debe elegir el motor solo por la facilidad de generar código con
IA. La prueba de física y rendimiento debe ser determinante.

### 17.3. Prototipos técnicos obligatorios

Antes de producir contenido a gran escala, crear prototipos
independientes para:

1.  Manipular un tronco mediante agarre suspendido.
2.  Apilar y transportar troncos en una camioneta.
3.  Simular una cantidad elevada de objetos físicos.
4.  Cortar un tronco en un punto seleccionado.
5.  Separar una rama por una unión predefinida.
6.  Introducir un tronco en una máquina y producir tablones.
7.  Transportar tablones mediante una cinta.
8.  Guardar y recuperar recursos desde un almacén.

El motor debe elegirse después de comprobar estos prototipos en un
dispositivo Android de gama media.

------------------------------------------------------------------------

## 18. Uso de inteligencia artificial y herramientas gratuitas

El desarrollo se realizará con asistencia de IA, intentando evitar
costes de software y servicios.

La IA puede ayudar a: - Diseñar y revisar la arquitectura. - Escribir
scripts. - Explicar errores. - Generar código de sistemas. - Crear
documentación. - Proponer modelos y recursos. - Crear iconos y elementos
de interfaz. - Diseñar materiales y referencias visuales. - Preparar
pruebas y listas de verificación.

No debe asumirse que una IA puede generar de forma fiable un sistema
complejo completo en una única instrucción. El trabajo se dividirá en
tareas pequeñas, comprobables y documentadas.

Los recursos generados o descargados deberán revisarse para comprobar: -
Licencia de uso. - Compatibilidad técnica. - Escala y orientación. -
Número de polígonos. - Calidad de colisiones. - Coherencia visual. -
Rendimiento en móvil.

El objetivo es que el juego pueda desarrollarse sin pagar licencias,
recursos o servicios, aunque el tiempo de desarrollo y las limitaciones
de los planes gratuitos de IA pueden variar.

------------------------------------------------------------------------

## 19. Alcance y prioridades de desarrollo

### 19.1. Prototipo mínimo

El primer prototipo jugable debe incluir: - Un personaje. - Una zona
pequeña de bosque. - Una especie de árbol. - Un hacha. - Tala mediante
golpes. - Aparición de tronco y ramas. - Corte del tronco en piezas. -
Sistema de agarre. - Física de los objetos. - Un punto de venta. -
Dinero y compra de una herramienta básica.

El objetivo es comprobar que el ciclo principal es divertido antes de
desarrollar el resto del juego.

### 19.2. Segundo prototipo

Añadir: - Motosierra. - Variación de tamaños de árboles. - Diferentes
especies. - Vehículo básico. - Carga física de troncos. - Transporte y
venta desde el vehículo.

### 19.3. Tercer prototipo

Añadir: - Una parcela comprable. - Cuadrícula de construcción. - Una
cortadora. - Una refinadora. - Cintas transportadoras. - Flujo físico de
madera entre máquinas.

### 19.4. Expansión de contenido

Después de validar los sistemas: - Nuevas zonas forestales. - Nuevas
especies. - Nuevas herramientas. - Más vehículos. - Más máquinas. - Más
materiales y productos. - Más planos y piezas de construcción. -
Parcelas de distintos tamaños y precios.

### 19.5. Prioridad de producción

La prioridad debe ser:

1.  Física e interacción.
2.  Tala y corte.
3.  Transporte.
4.  Economía.
5.  Procesamiento.
6.  Construcción.
7.  Expansión del mapa.
8.  Pulido visual y sonoro.

No se debe invertir mucho tiempo en crear un mapa enorme o numerosos
modelos antes de validar las mecánicas centrales.

------------------------------------------------------------------------

## 20. Riesgos técnicos y decisiones pendientes

### 20.1. Corte dinámico de madera

Cortar una malla 3D en cualquier punto es una tarea compleja. Puede ser
costosa y producir geometría y colisiones difíciles de gestionar.

**Mitigación:** limitar los cortes a troncos preparados para ser
divididos, utilizar geometría procedural controlada y mantener puntos de
corte especiales en las uniones de ramas.

### 20.2. Gran cantidad de cuerpos físicos

Muchos objetos dinámicos pueden consumir CPU y memoria, especialmente en
móviles.

**Mitigación:** física por proximidad, colisionadores simplificados,
suspensión de objetos almacenados y pruebas de estrés tempranas.

### 20.3. Apilamiento de troncos

Los troncos cilíndricos pueden rodar continuamente, vibrar o generar
pilas inestables.

**Mitigación:** ajustar masas, fricción, amortiguación, límites de
velocidad y geometría de colisión.

### 20.4. Procesamiento industrial

Una fábrica con muchas cintas y máquinas puede generar numerosas
operaciones físicas.

**Mitigación:** las cintas y máquinas pueden usar un sistema de
transporte guiado y optimizado, sin simular cada pequeño movimiento con
física completa cuando no aporte valor.

### 20.5. Alcance del proyecto

El proyecto es ambicioso para una persona que trabaja con IA y
herramientas gratuitas.

**Mitigación:** desarrollar sistemas aislados, probarlos en móvil y
ampliar el contenido solo cuando las mecánicas fundamentales sean
estables.

------------------------------------------------------------------------

## 21. Decisiones confirmadas y aspectos por concretar

### 21.1. Decisiones confirmadas

-   Simulador forestal 3D incremental.
-   Un jugador, sin trabajadores ni NPC productivos.
-   Todas las tareas principales son manuales.
-   Sin experiencia ni niveles.
-   Sin producción pasiva ni progreso offline.
-   Árboles de distintas especies y tamaños variables.
-   Tala con hacha mediante golpes y con motosierra manteniendo pulsado.
-   Cortes seleccionables en troncos, con uniones de ramas predefinidas.
-   Troncos y ramas como objetos físicos.
-   Recogida suspendida delante del jugador.
-   Inventario de dos herramientas.
-   Herramientas sin durabilidad.
-   Vehículos con física de conducción y carga.
-   Sin daños en vehículos.
-   Venta en un punto específico.
-   Máquinas con procesamiento automático tras introducir la materia
    prima.
-   Cintas transportadoras funcionales.
-   Sin electricidad ni combustible para máquinas.
-   Parcelas comprables, niveladas y con cuadrícula.
-   Construcción modular y estructuras prediseñadas.
-   Almacenes para reducir la carga física.
-   Mapa dividido en zonas.
-   Sin ciclo día/noche ni meteorología.
-   Sin final.
-   Android, horizontal, gama media.
-   Completamente gratuito, sin anuncios ni micropagos.

### 21.2. Decisiones que pueden resolverse durante el prototipado

-   Número de especies y zonas del lanzamiento inicial.
-   Dimensiones y rangos de tamaño de cada árbol.
-   Fórmula exacta de precio y volumen.
-   Velocidades de las máquinas.
-   Cantidad máxima práctica de objetos físicos.
-   Distancias a las que se simplifica la física.
-   Duración de permanencia de recursos abandonados.
-   Tamaños de parcelas y cuadrícula.
-   Modelos y catálogo de vehículos.
-   Diseño exacto de la cámara y sensibilidad táctil.
-   Motor definitivo y solución de corte dinámico.

------------------------------------------------------------------------

## 22. Criterio de éxito del proyecto

El juego se considerará satisfactorio cuando el jugador pueda:

1.  Talar un árbol y obtener recursos físicos.
2.  Trocear el tronco y separar ramas.
3.  Recoger y manipular las piezas de manera intuitiva.
4.  Cargar troncos en un vehículo y experimentar su comportamiento
    físico durante el transporte.
5.  Vender madera y conseguir dinero.
6.  Comprar nuevas herramientas y acceder a bosques más valiosos.
7.  Procesar madera mediante máquinas conectadas por cintas.
8.  Construir y organizar una fábrica propia.
9.  Guardar y recuperar recursos sin pérdidas.
10. Mantener una experiencia fluida y estable en un dispositivo Android
    de gama media.

**Principio final:** el progreso debe sentirse físicamente. El jugador
no solo debe ver que su negocio crece en una cifra de dinero: debe
observar cómo pasa de transportar pequeños troncos a gestionar grandes
cargas y una fábrica industrial construida por él mismo.
