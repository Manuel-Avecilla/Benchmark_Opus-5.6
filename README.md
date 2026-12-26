# Quinto City (nombre provisional)

Montequinto (Dos Hermanas, Sevilla) en 3D y en el navegador, con el aire de los GTA de 2001. El mapa se genera a partir de datos geográficos reales.

![El protagonista en bici junto al cartel de Montequinto](docs/galeria/04_bici_cartel.jpg)

## Qué hay
- **El barrio:** calles, edificios, parques, comercios y mobiliario en su sitio, a escala real.
- **Veintitrés vehículos**, todos conducibles: coches, motos, autobús, camión, patrullas, bicicleta y patinete, cada uno con su motor y su claxon, y con abolladuras, fuego y explosiones.
- **Vida en la calle:** tráfico, peatones que pasean, se sientan o sacan al perro, palomas y ciclo de día y noche. Algunos vecinos se defienden si les pegas.
- **GPS:** abre el mapa con M, haz clic en tu destino y sigue la ruta del radar.
- **Comida:** entra andando en PepePizza, PacoBurger, Damas Pizza o los supermercados Mercao, Los Lili y Menos (en Genciana y en Condequinto) y pide en el mostrador o en la caja. La comida y el refresco suben tu salud y tu estamina durante un rato.
- **Atracos:** apunta a quien atiende un local, coge el dinero y huye: el local cierra cinco minutos.
- **Bancos Beibi y La Caka:** roba la ventanilla o revienta a tiros los cajeros automáticos, los de dentro y los de la calle.
- **Reparto:** trabaja para PepePizza, PacoBurger o Damas Pizza con su uniforme y su moto. Cobras al terminar las entregas y devolverla.
- **Armas:** diez, en una rueda de selección. Empiezas con las manos vacías: se compran en seis autocaravanas aparcadas en descampados a las afueras.
- **Coches cerrados:** se rompe la ventanilla y se hace el puente, con riesgo de alarma. Con la ganzúa se abren sin ruido y también se fuerzan los maleteros.
- **Choques:** quitan vida y, a gran velocidad, el conductor sale despedido.
- **Dinero:** roba carteras por la espalda, recoge lo que sueltan los muertos o revienta las puertas traseras de un furgón blindado de «Tunsagur».
- **Policía:** de una a cinco estrellas de búsqueda, con conos de visión en el radar: mantente fuera de ellos y te librarás. Pueden aturdirte y detenerte. Si te eliminan, vuelves junto a un centro de salud.
- **Editor del mapa:** mueve, cambia o quita a mano calles, aceras, aparcamientos, muros, árboles, mobiliario y edificios, gira calles, cambia tejados, crea tus propias figuras, pinta el suelo con un pincel y pruébalo al momento. [Guía](docs/15_editor_del_mapa.md).
- Mundo abierto para explorar, sin misiones. Todo funciona en el navegador, sin servidor ni cuentas.

| | |
|---|---|
| ![En moto por la Avenida Montequinto](docs/galeria/03_moto.jpg) | ![Un deportivo ante las torres rojas](docs/galeria/07_deportivo_torres.jpg) |
| ![Un vecino paseando al perro](docs/galeria/02_paseo_perro.jpg) | ![De noche por la Avenida de los Pinos](docs/galeria/10_noche.jpg) |

Láminas dibujadas a partir de escenas del propio juego; las diez están en [docs/galeria/](docs/galeria/).

## Jugar en local
Requiere [Node.js](https://nodejs.org) 22 o posterior y un navegador de escritorio reciente.

```bash
npm install
```
```bash
npm run dev
```
Abre la dirección que aparece en la terminal.

## Controles
| Tecla | Acción |
|---|---|
| W A S D | Moverse y conducir |
| Ratón | Cámara |
| F | Entrar o salir de un vehículo |
| Mayús | Correr o pedalear fuerte |
| Espacio | Saltar o freno de mano |
| Clic / clic derecho | Disparar o golpear / apuntar |
| E | Comprar, trabajar o entregar; robar por la espalda o forzar un maletero (mantener) |
| C | Cámara cercana, media o lejana |
| Tab / R | Rueda de armas / recargar |
| H | Claxon o timbre |
| T | Adelantar una hora |
| I | Ver los FPS |
| Esc | Pausa y mapa |

## Desarrollo
- `npm run build`: comprueba tipos y genera `dist/`.
- Cambios a mano del mapa: se hacen con el editor del menú y se guardan en `public/edits.json`.
- `npm test`: pruebas automáticas en Chromium; antes hay que ejecutar `npm run build` y tener Playwright instalado.
- Regenerar el mapa (opcional, `public/world/` ya está incluido): `pip install -r tools/requirements.txt`, `python3 tools/fetch.py`, `python3 tools/build.py`, `python3 tools/verify.py`.
- Regenerar las láminas (opcional): `node tools/galeria/capturar.mjs carpeta` y `python3 tools/galeria/entintar.py carpeta docs/galeria`.

La documentación del proyecto está en [docs/](docs/README.md).

## Licencias
- Código: ver [LICENSE](LICENSE).
- Datos del mapa (`public/world/`): [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). © colaboradores de OpenStreetMap, Overture Maps Foundation. Relieve y colores derivados de MDT y PNOA, CC BY 4.0 scne.es.
- Tipografías (`public/fonts/`): Bowlby One y Barlow Condensed, SIL Open Font License 1.1.

Proyecto sin relación con Rockstar Games ni Take-Two.
